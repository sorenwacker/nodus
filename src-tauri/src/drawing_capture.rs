//! Exporting the canvas drawing as PNG or PDF
//!
//! The web view captures the print layer, which the interface shows over the
//! window, and the file is saved through the backend's save dialog
//! (PRODUCT_DESIGN.md > Exporting the canvas as PNG or PDF). macOS only: the
//! capture is WKWebView's; WebView2 and WebKitGTK are not connected.

use serde::Deserialize;

/// The region of the window to capture, in CSS pixels
#[derive(Debug, Clone, Copy, Deserialize)]
pub struct CaptureRect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

impl CaptureRect {
    /// The values come from the interface; a capture of nothing, or of a
    /// region that is not a number, is refused before WebKit sees it
    fn validated(self) -> Result<Self, String> {
        let finite = [self.x, self.y, self.width, self.height]
            .iter()
            .all(|v| v.is_finite());
        if !finite || self.width <= 0.0 || self.height <= 0.0 {
            return Err(format!("Not a region of the window: {self:?}"));
        }
        Ok(self)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum DrawingFormat {
    Png,
    Pdf,
}

impl DrawingFormat {
    fn parse(format: &str) -> Result<Self, String> {
        match format {
            "png" => Ok(Self::Png),
            "pdf" => Ok(Self::Pdf),
            other => Err(format!("Unknown drawing format: {other}")),
        }
    }

    fn extension(self) -> &'static str {
        match self {
            Self::Png => "png",
            Self::Pdf => "pdf",
        }
    }
}

/// The PNG's width in pixels is at most this, whatever the interface asks
const MAX_PIXELS: f64 = 8192.0;

/// Capture the region of the window as PNG or PDF, then ask where to save it.
///
/// Returns the path written, or `None` when the user cancelled.
#[tauri::command]
pub async fn export_drawing(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    rect: CaptureRect,
    pixel_width: f64,
    format: String,
) -> Result<Option<String>, String> {
    let format = DrawingFormat::parse(&format)?;
    let rect = rect.validated()?;
    if !pixel_width.is_finite() || pixel_width < 1.0 {
        return Err(format!("Not an image width: {pixel_width}"));
    }
    let data = capture(&window, rect, pixel_width.min(MAX_PIXELS), format).await?;
    let extension = format.extension();
    crate::commands::save_with_dialog(&app, &data, &format!("canvas.{extension}"), extension).await
}

#[cfg(target_os = "macos")]
async fn capture(
    window: &tauri::WebviewWindow,
    rect: CaptureRect,
    pixel_width: f64,
    format: DrawingFormat,
) -> Result<Vec<u8>, String> {
    use block2::RcBlock;
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSBitmapImageFileType, NSBitmapImageRep, NSImage};
    use objc2_core_foundation::{CGPoint, CGRect, CGSize};
    use objc2_foundation::{NSData, NSDictionary, NSError, NSNumber};
    use objc2_web_kit::{WKPDFConfiguration, WKSnapshotConfiguration, WKWebView};
    use std::sync::{Arc, Mutex};

    type Sender = tokio::sync::oneshot::Sender<Result<Vec<u8>, String>>;
    let (tx, rx) = tokio::sync::oneshot::channel();
    // The completion handler is a block that may in principle run more than
    // once; the result is sent the first time
    let tx: Arc<Mutex<Option<Sender>>> = Arc::new(Mutex::new(Some(tx)));
    fn send(tx: &Mutex<Option<Sender>>, result: Result<Vec<u8>, String>) {
        if let Some(tx) = tx.lock().ok().and_then(|mut slot| slot.take()) {
            let _ = tx.send(result);
        }
    }
    fn describe(error: *mut NSError, what: &str) -> String {
        // SAFETY: WebKit passes a valid NSError or null
        match unsafe { error.as_ref() } {
            Some(error) => format!("{what}: {}", error.localizedDescription()),
            None => format!("{what} produced nothing"),
        }
    }

    // The snapshot width is in points; the image has the screen's pixels per point
    let points_wide = pixel_width / window.scale_factor().map_err(|e| e.to_string())?;
    let region = CGRect::new(
        CGPoint::new(rect.x, rect.y),
        CGSize::new(rect.width, rect.height),
    );

    window
        .with_webview(move |webview| {
            // SAFETY: on macOS `inner()` is the WKWebView this window wraps,
            // and `with_webview` runs on the main thread while it is alive.
            let view = unsafe { &*(webview.inner() as *const WKWebView) };
            let Some(mtm) = MainThreadMarker::new() else {
                send(
                    &tx,
                    Err("The capture did not run on the main thread".into()),
                );
                return;
            };
            match format {
                DrawingFormat::Png => {
                    let config = unsafe { WKSnapshotConfiguration::new(mtm) };
                    unsafe {
                        config.setRect(region);
                        config.setSnapshotWidth(Some(&NSNumber::new_f64(points_wide)));
                        // Painted after the layer shown for the capture is on screen
                        config.setAfterScreenUpdates(true);
                    }
                    let tx = Arc::clone(&tx);
                    let done = RcBlock::new(move |image: *mut NSImage, error: *mut NSError| {
                        // SAFETY: WebKit passes a valid NSImage or null
                        let result = match unsafe { image.as_ref() } {
                            Some(image) => image
                                .TIFFRepresentation()
                                .and_then(|tiff| NSBitmapImageRep::imageRepWithData(&tiff))
                                .and_then(|bitmap| unsafe {
                                    bitmap.representationUsingType_properties(
                                        NSBitmapImageFileType::PNG,
                                        &NSDictionary::new(),
                                    )
                                })
                                .map(|png: objc2::rc::Retained<NSData>| png.to_vec())
                                .ok_or_else(|| {
                                    "The snapshot could not be encoded as PNG".to_string()
                                }),
                            None => Err(describe(error, "The snapshot")),
                        };
                        send(&tx, result);
                    });
                    unsafe {
                        view.takeSnapshotWithConfiguration_completionHandler(Some(&config), &done)
                    };
                }
                DrawingFormat::Pdf => {
                    let config = unsafe { WKPDFConfiguration::new(mtm) };
                    unsafe { config.setRect(region) };
                    let tx = Arc::clone(&tx);
                    let done = RcBlock::new(move |data: *mut NSData, error: *mut NSError| {
                        // SAFETY: WebKit passes valid NSData or null
                        let result = match unsafe { data.as_ref() } {
                            Some(data) => Ok(data.to_vec()),
                            None => Err(describe(error, "The PDF capture")),
                        };
                        send(&tx, result);
                    });
                    unsafe {
                        view.createPDFWithConfiguration_completionHandler(Some(&config), &done)
                    };
                }
            }
        })
        .map_err(|e| e.to_string())?;

    rx.await
        .map_err(|_| "The capture ended without a result".to_string())?
}

#[cfg(not(target_os = "macos"))]
async fn capture(
    _window: &tauri::WebviewWindow,
    _rect: CaptureRect,
    _pixel_width: f64,
    _format: DrawingFormat,
) -> Result<Vec<u8>, String> {
    Err("Exporting the canvas as PNG or PDF is available on macOS only".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_are_png_and_pdf_only() {
        assert_eq!(
            DrawingFormat::parse("png").map(DrawingFormat::extension),
            Ok("png")
        );
        assert_eq!(
            DrawingFormat::parse("pdf").map(DrawingFormat::extension),
            Ok("pdf")
        );
        assert!(DrawingFormat::parse("svg").is_err());
    }

    #[test]
    fn a_region_must_be_finite_and_have_an_area() {
        let rect = |x, y, width, height| CaptureRect {
            x,
            y,
            width,
            height,
        };
        assert!(rect(0.0, 10.0, 800.0, 600.0).validated().is_ok());
        assert!(rect(0.0, 0.0, 0.0, 600.0).validated().is_err());
        assert!(rect(0.0, 0.0, 800.0, -1.0).validated().is_err());
        assert!(rect(f64::NAN, 0.0, 800.0, 600.0).validated().is_err());
        assert!(rect(0.0, 0.0, f64::INFINITY, 600.0).validated().is_err());
    }
}
