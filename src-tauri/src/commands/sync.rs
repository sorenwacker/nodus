//! Sync between computers over SSH, started from Settings
//! (docs/content/PRODUCT_DESIGN.md > Sync between computers over SSH).
//!
//! The host comes from the settings the user typed it into. No MCP or agent
//! tool reaches this command, so no tool call can make Nodus log in elsewhere.

use crate::database;
use crate::sync::{ssh, SyncReport};

/// Sync with Nodus on `host`, started on it with `command` (`nodus` when none).
#[tauri::command]
pub async fn sync_now(host: String, command: Option<String>) -> Result<SyncReport, String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    ssh::sync_over_ssh(pool, &host, command.as_deref()).await
}
