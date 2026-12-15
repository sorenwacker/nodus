#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod checksum;
mod chosen_folders;
mod commands;
mod database;
mod drawing_capture;
mod dropped_paths;
mod import_helpers;
mod layout_config;
mod mcp_client;
mod mcp_server_file;
mod mcp_websocket;
mod ontology;
mod pdf;
mod sync;
mod themes;
mod typst_render;
mod watcher;

use std::sync::{Arc, Mutex};
#[cfg(target_os = "macos")]
use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::Manager;

#[tauri::command]
async fn render_typst_math(math: String, display_mode: bool) -> Result<String, String> {
    // Typst compilation is CPU-heavy; a synchronous command would block the
    // main thread and freeze the UI
    tauri::async_runtime::spawn_blocking(move || {
        typst_render::render_math_to_svg(&math, display_mode)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Open the system print dialog for the window's page: the canvas print
/// layer is all that shows when printing (PRODUCT_DESIGN.md > Printing the
/// canvas)
#[tauri::command]
fn print_page(window: tauri::WebviewWindow) -> Result<(), String> {
    window.print().map_err(|e| e.to_string())
}

#[tauri::command]
async fn compile_typst_pdf(source: String) -> Result<Vec<u8>, String> {
    tauri::async_runtime::spawn_blocking(move || typst_render::compile_to_pdf(&source))
        .await
        .map_err(|e| e.to_string())?
}

// MCP Server state wrapper
pub struct McpState(pub Arc<mcp_websocket::McpServerState>);

#[tauri::command]
async fn start_mcp_server(
    state: tauri::State<'_, McpState>,
    app_handle: tauri::AppHandle,
) -> Result<u16, String> {
    // Keeps the client an assistant runs the same version as the app
    // (PRODUCT_DESIGN.md > MCP Server > Connecting a client)
    mcp_client::install_for_app(&app_handle);
    mcp_websocket::start_server(Arc::clone(&state.0), app_handle).await
}

#[tauri::command]
async fn stop_mcp_server(state: tauri::State<'_, McpState>) -> Result<(), String> {
    mcp_websocket::stop_server(Arc::clone(&state.0)).await
}

#[tauri::command]
async fn approve_mcp_connection(
    state: tauri::State<'_, McpState>,
    connection_id: String,
    approved: bool,
) -> Result<(), String> {
    mcp_websocket::approve_connection(Arc::clone(&state.0), &connection_id, approved).await
}

#[tauri::command]
async fn list_mcp_trusted_clients() -> Result<Vec<database::mcp_trust::TrustedClient>, String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    database::mcp_trust::list(pool)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn forget_mcp_trusted_client(id: i64) -> Result<bool, String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    database::mcp_trust::forget(pool, id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn forget_mcp_trusted_clients() -> Result<u64, String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    database::mcp_trust::clear(pool)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn send_mcp_response(
    state: tauri::State<'_, McpState>,
    connection_id: String,
    response: String,
) -> Result<(), String> {
    mcp_websocket::send_response(Arc::clone(&state.0), &connection_id, &response).await
}

#[tauri::command]
async fn get_mcp_status(state: tauri::State<'_, McpState>) -> Result<serde_json::Value, String> {
    let running = state.0.is_running().await;
    let port = state.0.get_port().await;
    let pending = mcp_websocket::get_pending_connections(Arc::clone(&state.0)).await;

    Ok(serde_json::json!({
        "running": running,
        "port": port,
        "pending_connections": pending.len()
    }))
}

fn main() {
    // Started by ssh from another computer to sync with this one, without a
    // window (PRODUCT_DESIGN.md > Sync between computers over SSH)
    if std::env::args().any(|a| a == sync::agent::ARGUMENT) {
        std::process::exit(sync::agent::run());
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        // Desktop-only: the updater replaces the installed binary, and
        // process restarts it once the user accepts
        .manage(commands::WatcherState(Mutex::new(None)))
        .manage(commands::LocksState(Mutex::new(
            std::collections::HashMap::new(),
        )))
        .manage(McpState(Arc::new(mcp_websocket::McpServerState::new())))
        // The drop event as the system delivers it is the only trustworthy
        // record of what the user chose: a path supplied by the interface could
        // be one a caller invented
        // (PRODUCT_DESIGN.md > Reading files the user dropped)
        .on_window_event(|_window, event| {
            if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                dropped_paths::grant(paths);
            }
        })
        .setup(|app| {
            // Initialize database - must complete before app starts. A failure
            // here must abort startup: without a database every command fails
            // and the app would launch in a silently broken state.
            let app_handle = app.handle().clone();
            tauri::async_runtime::block_on(async move { database::initialize(&app_handle).await })
                .map_err(|e| format!("Failed to initialize database: {}", e))?;

            // Before the canvas loads its edges: links that join two
            // workspaces are resolved again in their own (features.md >
            // Wikilink Edges). A failure leaves them as they were.
            if let Ok(pool) = database::get_pool() {
                match tauri::async_runtime::block_on(commands::correct_cross_workspace_links(pool)) {
                    Ok(0) => {}
                    Ok(n) => println!("[Wikilinks] Resolved again in their own workspace: {n} notes"),
                    Err(e) => eprintln!("[Wikilinks] Correcting cross-workspace links failed: {e}"),
                }
            }

            // Build macOS menu
            #[cfg(target_os = "macos")]
            {
                let handle = app.handle();

                let app_menu = SubmenuBuilder::new(handle, "Nodus")
                    .item(&PredefinedMenuItem::about(
                        handle,
                        Some("About Nodus"),
                        None,
                    )?)
                    .separator()
                    .item(
                        &MenuItemBuilder::with_id("settings", "Settings...")
                            .accelerator("CmdOrCtrl+,")
                            .build(handle)?,
                    )
                    .separator()
                    .item(&PredefinedMenuItem::hide(handle, Some("Hide Nodus"))?)
                    .item(&PredefinedMenuItem::hide_others(handle, None)?)
                    .item(&PredefinedMenuItem::show_all(handle, None)?)
                    .separator()
                    .item(&PredefinedMenuItem::quit(handle, Some("Quit Nodus"))?)
                    .build()?;

                let edit_menu = SubmenuBuilder::new(handle, "Edit")
                    .item(&PredefinedMenuItem::undo(handle, None)?)
                    .item(&PredefinedMenuItem::redo(handle, None)?)
                    .separator()
                    .item(&PredefinedMenuItem::cut(handle, None)?)
                    .item(&PredefinedMenuItem::copy(handle, None)?)
                    .item(&PredefinedMenuItem::paste(handle, None)?)
                    .item(&PredefinedMenuItem::select_all(handle, None)?)
                    .build()?;

                let view_menu = SubmenuBuilder::new(handle, "View")
                    .item(
                        &MenuItemBuilder::with_id("zoom_in", "Zoom In")
                            .accelerator("CmdOrCtrl+=")
                            .build(handle)?,
                    )
                    .item(
                        &MenuItemBuilder::with_id("zoom_out", "Zoom Out")
                            .accelerator("CmdOrCtrl+-")
                            .build(handle)?,
                    )
                    .item(
                        &MenuItemBuilder::with_id("zoom_reset", "Actual Size")
                            .accelerator("CmdOrCtrl+0")
                            .build(handle)?,
                    )
                    .separator()
                    .item(&PredefinedMenuItem::fullscreen(handle, None)?)
                    .build()?;

                let help_menu = SubmenuBuilder::new(handle, "Help")
                    .item(&MenuItemBuilder::with_id("website", "Nodus Website").build(handle)?)
                    .item(&MenuItemBuilder::with_id("docs", "Documentation").build(handle)?)
                    .build()?;

                let menu = MenuBuilder::new(handle)
                    .item(&app_menu)
                    .item(&edit_menu)
                    .item(&view_menu)
                    .item(&help_menu)
                    .build()?;

                app.set_menu(menu)?;
            }

            // On macOS, WebKit treats a window that another window covers as an
            // invisible one: it stops the page's animation frames, throttles its
            // timers and, since the window is not the active one either, lets
            // the web process take an App Nap. Coming back to Nodus after a
            // while in another app then meant a second or two of lag on the
            // first scroll or hover while the process woke and the canvas
            // repainted (PRODUCT_DESIGN.md > The window behind another window).
            // Both switches are WebKit's own, reached by key-value coding the
            // way wry reaches `developerExtrasEnabled`: a key without the
            // leading underscore resolves to the private `_set<Key>:` setter.
            #[cfg(target_os = "macos")]
            {
                use objc2_foundation::{ns_string, NSNumber, NSObjectNSKeyValueCoding};
                use objc2_web_kit::WKWebView;
                if let Some(window) = app.get_webview_window("main") {
                    let attached = window.with_webview(|webview| {
                        // SAFETY: on macOS `inner()` is the WKWebView this window
                        // wraps, and `with_webview` runs on the main thread while
                        // the window, and so the view, is alive.
                        let view = unsafe { &*(webview.inner() as *const WKWebView) };
                        let no = NSNumber::numberWithBool(false);
                        unsafe {
                            // A covered window counts as visible, so nothing is
                            // throttled while Nodus sits behind another app
                            view.setValue_forKey(Some(&no), ns_string!("windowOcclusionDetectionEnabled"));
                            // And the web process never naps on account of the
                            // page being hidden - minimised or on another Space
                            view.configuration().preferences().setValue_forKey(
                                Some(&no),
                                ns_string!("pageVisibilityBasedProcessSuppressionEnabled"),
                            );
                        }
                    });
                    if let Err(e) = attached {
                        eprintln!("[macos] keeping the web view awake failed: {e}");
                    }
                }
            }

            // A touchpad pinch scales the whole interface: WebKit treats it as a
            // viewport page-scale gesture, which pushed the toolbar and the
            // canvas controls outside the window with no way back - the
            // shortcuts that would reset a zoom belong to the canvas font
            // scale, and once the chrome has gone there is no non-canvas
            // surface left to gesture over.
            //
            // Page-scale is internal to WebKit. It is not the zoom-level
            // property, so webkit2gtk cannot pin it, and it is not a DOM
            // default action, so preventDefault cannot stop it - both were
            // tried and neither fires. What can be reached is the gesture
            // itself: GTK offers a widget its `event` signal before the
            // widget's own handler runs, so consuming the pinch there means
            // WebKit never sees one. Zooming on this canvas is the canvas's
            // own gesture (PRODUCT_DESIGN.md > Canvas rendering).
            #[cfg(target_os = "linux")]
            {
                use gtk::glib;
                use gtk::prelude::*;
                if let Some(window) = app.get_webview_window("main") {
                    let for_eval = window.clone();
                    let attached = window.with_webview(move |webview| {
                        let view = webview.inner();
                        view.add_events(gdk::EventMask::TOUCHPAD_GESTURE_MASK);
                        view.connect_event(move |_, event| {
                            if event.event_type() != gdk::EventType::TouchpadPinch {
                                return glib::Propagation::Proceed;
                            }
                            // Consumed, then handed to the canvas so a pinch
                            // still zooms - just the canvas, not the page. The
                            // gesture reports a cumulative scale, which the
                            // canvas turns into a ratio (useCanvasZoom).
                            if let Some(pinch) = event.downcast_ref::<gdk::EventTouchpadPinch>() {
                                let (x, y) = pinch.position();
                                let scale = pinch.scale();
                                // Every value is interpolated into JavaScript
                                // source, and Rust writes a non-finite float as
                                // `inf` - not a JavaScript literal but an
                                // undefined identifier, so the whole call would
                                // throw a ReferenceError instead of zooming.
                                if scale.is_finite() && x.is_finite() && y.is_finite() {
                                    let _ = for_eval.eval(format!(
                                        "window.__NODUS_PINCH_ZOOM&&window.__NODUS_PINCH_ZOOM({scale},{x},{y})"
                                    ));
                                }
                            }
                            glib::Propagation::Stop
                        });
                    });
                    if let Err(e) = attached {
                        eprintln!("[pinch] guard failed to attach: {e}");
                    }
                }
            }

            Ok(())
        })
        .on_menu_event(|app, event| {
            let window = app.get_webview_window("main").unwrap();
            match event.id().as_ref() {
                "settings" => {
                    let _ = window.eval("window.__NODUS_OPEN_SETTINGS?.()");
                }
                "zoom_in" => {
                    let _ = window.eval("window.__NODUS_ZOOM_IN?.()");
                }
                "zoom_out" => {
                    let _ = window.eval("window.__NODUS_ZOOM_OUT?.()");
                }
                "zoom_reset" => {
                    let _ = window.eval("window.__NODUS_ZOOM_RESET?.()");
                }
                "website" => {
                    // window.open inside the webview does not reach the system
                    // browser under wry; use the opener plugin instead
                    use tauri_plugin_opener::OpenerExt;
                    let _ = app.opener().open_url("https://nodus.app", None::<&str>);
                }
                "docs" => {
                    use tauri_plugin_opener::OpenerExt;
                    let _ = app
                        .opener()
                        .open_url("https://nodus.app/docs", None::<&str>);
                }
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![
            print_page,
            drawing_capture::export_drawing,
            commands::check_for_newer_release,
            commands::sync_now,
            commands::get_api_keys,
            commands::set_api_key,
            commands::get_nodes,
            commands::get_node,
            commands::create_node,
            commands::delete_node,
            commands::delete_nodes,
            commands::restore_node,
            commands::get_deleted_nodes,
            commands::restore_nodes_with_files,
            commands::update_node_position,
            commands::update_node_pinned,
            commands::update_node_border_style,
            commands::update_node_content,
            commands::update_node_content_from_file,
            commands::get_node_history,
            commands::update_node_title,
            commands::update_node_file_path,
            commands::update_node_size,
            commands::get_edges,
            commands::create_edge,
            commands::delete_edge,
            commands::update_edge_color,
            commands::update_edge_label,
            commands::update_edge_link_type,
            commands::update_edge_storyline,
            commands::update_edge_directed,
            commands::restore_edge,
            commands::watch_vault,
            commands::stop_watching,
            commands::sync_missing_files,
            commands::link_nodes_to_files,
            commands::import_vault,
            commands::create_workspace,
            commands::get_workspaces,
            commands::delete_workspace,
            commands::rename_workspace,
            commands::set_workspace_sync,
            commands::set_workspace_vault_path,
            commands::get_workspace,
            commands::create_node_from_file,
            commands::sync_node_wikilinks,
            commands::sync_all_wikilinks,
            commands::export_nodes_to_files,
            commands::export_okf_bundle,
            commands::survey_okf_backfill,
            commands::apply_okf_backfill,
            commands::deduplicate_edges,
            commands::merge_bidirectional_edges,
            commands::cleanup_orphan_edges,
            commands::debug_get_all_edges,
            commands::read_file_content,
            commands::read_file_with_checksum,
            commands::http_request,
            commands::save_export_file,
            commands::http_stream_request,
            commands::extract_pdf_text,
            commands::extract_pdf_annotations,
            commands::refresh_workspace,
            commands::update_node_color,
            commands::update_node_workspace,
            commands::update_node_tags,
            commands::check_file_available,
            commands::acquire_edit_lock,
            commands::release_edit_lock,
            commands::get_locked_nodes,
            commands::create_storyline,
            commands::get_storylines,
            commands::reorder_storylines,
            commands::get_storyline,
            commands::update_storyline,
            commands::delete_storyline,
            commands::add_node_to_storyline,
            commands::remove_node_from_storyline,
            commands::reorder_storyline_nodes,
            commands::get_storyline_nodes,
            commands::web_search,
            commands::fetch_url,
            commands::get_themes,
            commands::get_theme,
            commands::create_theme,
            commands::update_theme,
            commands::delete_theme,
            commands::validate_theme_yaml,
            commands::import_ontology,
            render_typst_math,
            compile_typst_pdf,
            commands::pick_folder,
            start_mcp_server,
            stop_mcp_server,
            approve_mcp_connection,
            list_mcp_trusted_clients,
            forget_mcp_trusted_client,
            forget_mcp_trusted_clients,
            send_mcp_response,
            get_mcp_status,
            mcp_client::mcp_client_setup,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
