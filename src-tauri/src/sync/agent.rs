//! The other side of a sync: `nodus --sync-agent`
//! (docs/content/PRODUCT_DESIGN.md > Sync between computers over SSH > Transport).
//!
//! Started by `ssh` from the computer that syncs, without a window. It opens
//! this computer's database, answers over standard input and output, and exits
//! when the sync is complete. Nothing else may write to standard output.

use super::session::serve;
use crate::database;
use sqlx::sqlite::SqlitePoolOptions;
use std::path::{Path, PathBuf};

/// The command line argument that starts the agent.
pub const ARGUMENT: &str = "--sync-agent";

/// The app identifier in tauri.conf.json, which names the data folder.
pub const IDENTIFIER: &str = "app.nodus.desktop";

/// The folder the app keeps its database in, as Tauri's `app_data_dir`
/// resolves it, from the environment `var` reads.
pub fn data_dir(var: impl Fn(&str) -> Option<String>) -> Option<PathBuf> {
    let base = if cfg!(target_os = "macos") {
        PathBuf::from(var("HOME")?).join("Library/Application Support")
    } else if cfg!(windows) {
        PathBuf::from(var("APPDATA")?)
    } else {
        match var("XDG_DATA_HOME").filter(|d| Path::new(d).is_absolute()) {
            Some(dir) => PathBuf::from(dir),
            None => PathBuf::from(var("HOME")?).join(".local/share"),
        }
    };
    Some(base.join(IDENTIFIER))
}

/// Run the agent; returns the process exit code.
pub fn run() -> i32 {
    let runtime = match tokio::runtime::Runtime::new() {
        Ok(runtime) => runtime,
        Err(e) => {
            eprintln!("nodus --sync-agent: {e}");
            return 1;
        }
    };
    match runtime.block_on(serve_stdio()) {
        Ok(()) => 0,
        Err(e) => {
            eprintln!("nodus --sync-agent: {e}");
            1
        }
    }
}

async fn serve_stdio() -> Result<(), String> {
    let dir = data_dir(|name| std::env::var(name).ok()).ok_or("no home folder")?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    // Opened as the app opens it: Nodus may be open on this computer and writing
    let pool = SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(database::connect_options(&dir.join("nodus.db")))
        .await
        .map_err(|e| e.to_string())?;
    database::run_migrations(&pool)
        .await
        .map_err(|e| e.to_string())?;
    let mut input = tokio::io::stdin();
    let mut output = tokio::io::stdout();
    serve(&pool, &mut input, &mut output)
        .await
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_identifier_is_the_one_tauri_names_the_data_folder_by() {
        let config = include_str!("../../tauri.conf.json");
        let config: serde_json::Value = serde_json::from_str(config).expect("tauri.conf.json");
        assert_eq!(config["identifier"], IDENTIFIER);
    }

    #[test]
    fn the_data_folder_is_the_apps() {
        let env = |name: &str| match name {
            "HOME" => Some("/home/someone".to_string()),
            "APPDATA" => Some("C:\\Users\\someone\\AppData\\Roaming".to_string()),
            _ => None,
        };
        let dir = data_dir(env).expect("dir");
        if cfg!(target_os = "macos") {
            assert_eq!(
                dir,
                PathBuf::from("/home/someone/Library/Application Support/app.nodus.desktop")
            );
        } else if cfg!(target_os = "linux") {
            assert_eq!(
                dir,
                PathBuf::from("/home/someone/.local/share/app.nodus.desktop")
            );
        }
        assert!(dir.ends_with(IDENTIFIER));
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn xdg_data_home_moves_the_folder_on_linux() {
        let env = |name: &str| match name {
            "HOME" => Some("/home/someone".to_string()),
            "XDG_DATA_HOME" => Some("/data".to_string()),
            _ => None,
        };
        assert_eq!(
            data_dir(env).expect("dir"),
            PathBuf::from("/data/app.nodus.desktop")
        );
    }
}
