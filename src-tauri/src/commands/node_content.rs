//! Saving a node's text, and writing it back to its file in a synced vault
//! (features.md > Bi-directional Sync).

use super::HeldLocks;
use crate::database::{self, nodes::Node};

/// Update node content. Returns the new checksum if file was written.
/// `source` names the writer for the node's history; a restore says so, any
/// other caller leaves it out (docs/content/PRODUCT_DESIGN.md > Node history).
#[tauri::command]
pub async fn update_node_content(
    id: String,
    content: String,
    source: Option<String>,
    locks_state: tauri::State<'_, super::LocksState>,
) -> Result<Option<String>, String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    let source = database::node_history::history_source(source.as_deref());
    update_node_content_with_source(pool, &id, &content, source, &locks_state.0).await
}

pub(crate) async fn update_node_content_impl(
    pool: &database::DbPool,
    id: &str,
    content: &str,
    locks: &HeldLocks,
) -> Result<Option<String>, String> {
    update_node_content_with_source(pool, id, content, database::node_history::SOURCE_APP, locks)
        .await
}

async fn update_node_content_with_source(
    pool: &database::DbPool,
    id: &str,
    content: &str,
    source: &str,
    locks: &HeldLocks,
) -> Result<Option<String>, String> {
    // Write back to the backing file only while folder sync is active for it
    if let Some(node) = database::nodes::get_by_id(pool, id)
        .await
        .map_err(|e| e.to_string())?
    {
        if let Some(ref file_path) = node.file_path {
            let path = std::path::Path::new(file_path);
            if path.exists() && file_write_allowed(pool, &node, path).await {
                // Keep a frontmatter block already present in the file (e.g.
                // OKF metadata written at creation) instead of stripping it
                let existing = std::fs::read_to_string(path).unwrap_or_default();
                let to_write = super::okf::preserve_frontmatter(&existing, content);

                // Write to file with exclusive lock and get new checksum
                let checksum = super::file_locks::write_node_file(locks, id, path, &to_write)
                    .map_err(|e| e.to_string())?;

                // Update content and checksum in database
                database::nodes::update_content_and_checksum(pool, id, content, &checksum, source)
                    .await
                    .map_err(|e| e.to_string())?;

                return Ok(Some(checksum));
            }
        }
    }

    // Sync off, no file_path, or file doesn't exist - just update database
    database::nodes::update_content(pool, id, content, source)
        .await
        .map_err(|e| e.to_string())?;

    Ok(None)
}

/// A node's file may be rewritten only when a workspace with sync enabled
/// covers it: the node's own workspace, or - for nodes without a workspace -
/// any workspace whose vault contains the file.
pub(super) async fn file_write_allowed(
    pool: &database::DbPool,
    node: &Node,
    path: &std::path::Path,
) -> bool {
    let Ok(file) = path.canonicalize() else {
        return false;
    };

    let workspaces = match node.workspace_id.as_deref() {
        Some(ws_id) => match database::workspaces::get_by_id(pool, ws_id).await {
            Ok(Some(workspace)) => vec![workspace],
            _ => return false,
        },
        None => match database::workspaces::get_all(pool).await {
            Ok(workspaces) => workspaces,
            _ => return false,
        },
    };

    workspaces.iter().any(|workspace| {
        workspace.sync_enabled
            && workspace
                .vault_path
                .as_deref()
                .and_then(|vault| std::path::Path::new(vault).canonicalize().ok())
                .is_some_and(|vault| file.starts_with(&vault))
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::nodes::tests::{
        insert_file_node, insert_workspace, memory_pool, vault_with_file,
    };

    #[tokio::test]
    async fn sync_disabled_updates_database_only() {
        let pool = memory_pool().await;
        let (vault, file) = vault_with_file("original");
        insert_workspace(&pool, "ws", &vault.path().to_string_lossy(), false).await;
        insert_file_node(&pool, "n", &file, Some("ws")).await;

        let result = update_node_content_impl(&pool, "n", "changed", &HeldLocks::default())
            .await
            .unwrap();

        assert_eq!(result, None, "no checksum: file must not be written");
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "original");
        let node = database::nodes::get_by_id(&pool, "n")
            .await
            .unwrap()
            .unwrap();
        assert_eq!(node.markdown_content.as_deref(), Some("changed"));
    }

    #[tokio::test]
    async fn sync_enabled_writes_file_in_vault() {
        let pool = memory_pool().await;
        let (vault, file) = vault_with_file("original");
        insert_workspace(&pool, "ws", &vault.path().to_string_lossy(), true).await;
        insert_file_node(&pool, "n", &file, Some("ws")).await;

        let result = update_node_content_impl(&pool, "n", "changed", &HeldLocks::default())
            .await
            .unwrap();

        assert!(result.is_some(), "checksum expected: file must be written");
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "changed");
    }

    #[tokio::test]
    async fn sync_enabled_ignores_file_outside_vault() {
        let pool = memory_pool().await;
        let vault = tempfile::tempdir().unwrap();
        let (_outside_dir, file) = vault_with_file("original");
        insert_workspace(&pool, "ws", &vault.path().to_string_lossy(), true).await;
        insert_file_node(&pool, "n", &file, Some("ws")).await;

        let result = update_node_content_impl(&pool, "n", "changed", &HeldLocks::default())
            .await
            .unwrap();

        assert_eq!(result, None);
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "original");
    }

    #[tokio::test]
    async fn write_back_keeps_file_frontmatter() {
        let pool = memory_pool().await;
        let (vault, file) = vault_with_file("---\ntype: Note\n---\noriginal");
        insert_workspace(&pool, "ws", &vault.path().to_string_lossy(), true).await;
        insert_file_node(&pool, "n", &file, Some("ws")).await;

        update_node_content_impl(&pool, "n", "changed", &HeldLocks::default())
            .await
            .unwrap();

        assert_eq!(
            std::fs::read_to_string(&file).unwrap(),
            "---\ntype: Note\n---\nchanged"
        );
    }

    #[tokio::test]
    async fn workspaceless_node_in_synced_vault_writes_file() {
        let pool = memory_pool().await;
        let (vault, file) = vault_with_file("original");
        insert_workspace(&pool, "ws", &vault.path().to_string_lossy(), true).await;
        insert_file_node(&pool, "n", &file, None).await;

        let result = update_node_content_impl(&pool, "n", "changed", &HeldLocks::default())
            .await
            .unwrap();

        assert!(result.is_some());
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "changed");
    }

    /// Saving a note the editor has open writes its file: the editor's edit
    /// lock is this session's own, and a second lock from the same process
    /// was refused, so the save failed while the note was being edited.
    #[tokio::test]
    async fn saving_a_note_open_in_the_editor_writes_its_file() {
        let pool = memory_pool().await;
        let (vault, file) = vault_with_file("original");
        insert_workspace(&pool, "ws", &vault.path().to_string_lossy(), true).await;
        insert_file_node(&pool, "n", &file, Some("ws")).await;
        let locks = std::sync::Mutex::new(std::collections::HashMap::new());
        crate::commands::file_locks::acquire_edit_lock_impl(&pool, &locks, "n")
            .await
            .expect("edit lock");

        let saved = update_node_content_impl(&pool, "n", "changed", &locks).await;

        assert!(saved.expect("saved").is_some(), "the file was written");
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "changed");
        let node = database::nodes::get_by_id(&pool, "n")
            .await
            .unwrap()
            .unwrap();
        assert_eq!(node.markdown_content.as_deref(), Some("changed"));
        assert!(
            locks.lock().unwrap().contains_key("n"),
            "the editor keeps its lock"
        );
    }
}
