//! Node commands for CRUD operations on graph nodes

use crate::database::{self, node_history::NodeVersion, nodes::Node};
use crate::import_helpers;
use crate::watcher::write_file_locked;
use serde::{Deserialize, Serialize};

// ============================================================================
// Node Commands
// ============================================================================

#[tauri::command]
pub async fn get_nodes() -> Result<Vec<Node>, String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    database::nodes::get_all(pool)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_node(id: String) -> Result<Option<Node>, String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    database::nodes::get_by_id(pool, &id)
        .await
        .map_err(|e| e.to_string())
}

#[derive(Debug, Deserialize)]
pub struct CreateNodeInput {
    pub title: String,
    pub file_path: Option<String>,
    pub markdown_content: Option<String>,
    pub node_type: Option<String>,
    pub canvas_x: f64,
    pub canvas_y: f64,
    pub width: Option<f64>,
    pub height: Option<f64>,
    pub tags: Option<Vec<String>>,
    pub workspace_id: Option<String>,
    pub color_theme: Option<String>,
    /// `solid` (or empty) or `dashed` (PRODUCT_DESIGN.md > Card border style)
    #[serde(default)]
    pub border_style: Option<String>,
}

#[tauri::command]
pub async fn create_node(input: CreateNodeInput) -> Result<Node, String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    create_node_impl(pool, input).await
}

pub(crate) async fn create_node_impl(
    pool: &database::DbPool,
    input: CreateNodeInput,
) -> Result<Node, String> {
    // Every later file operation on the node trusts the stored path, so it is
    // checked as `update_node_file_path` checks it
    // (PRODUCT_DESIGN.md > Validating caller-supplied paths)
    let input = CreateNodeInput {
        file_path: input.file_path.filter(|p| !p.is_empty()),
        ..input
    };
    if let Some(path) = &input.file_path {
        super::validate_path_in_vaults_of(pool, std::path::Path::new(path)).await?;
    }
    let node_type = input.node_type.unwrap_or_else(|| "note".to_string());
    if node_type == "comment" {
        return Err(COMMENT_IS_NOT_A_TYPE.to_string());
    }
    let border_style = border_style_of(input.border_style.as_deref())?;
    let now = chrono::Utc::now().timestamp();
    let node = Node {
        id: uuid::Uuid::new_v4().to_string(),
        title: input.title,
        file_path: input.file_path,
        markdown_content: input.markdown_content,
        node_type,
        canvas_x: input.canvas_x,
        canvas_y: input.canvas_y,
        width: input.width.unwrap_or(200.0),
        height: input.height.unwrap_or(120.0),
        z_index: 0,
        color_theme: input.color_theme,
        is_collapsed: false,
        is_pinned: false,
        border_style,
        tags: input.tags.map(|t| serde_json::to_string(&t).unwrap()),
        workspace_id: input.workspace_id,
        checksum: None,
        created_at: now,
        updated_at: now,
        deleted_at: None,
    };

    database::nodes::create(pool, &node)
        .await
        .map_err(|e| e.to_string())?;

    // Wikilinks in initial content must create edges just like a later
    // content edit would. Failure must not fail the creation: the node is
    // already inserted, and an error here would make the frontend fall back
    // to a duplicate local node.
    if let Some(ref content) = node.markdown_content {
        let links = import_helpers::extract_wikilinks(content);
        if !links.is_empty() {
            if let Err(e) = super::wikilinks::sync_wikilinks_for_node(pool, &node.id, &links).await
            {
                eprintln!("[CreateNode] wikilink sync failed for {}: {}", node.id, e);
            }
            let _ = database::edges::merge_bidirectional_wikilinks(pool).await;
        }
        super::wikilinks::set_synced_hash(
            pool,
            &node.id,
            &crate::checksum::compute_string(content),
        )
        .await;
    }

    // Links elsewhere that dangled until this node existed become edges now
    if let Err(e) = super::wikilinks::resolve_pending_links_to(pool, &node).await {
        eprintln!("[CreateNode] pending link resolution failed: {}", e);
    }

    Ok(node)
}

/// Create a node from a vault file (used during sync)
#[tauri::command]
pub async fn update_node_position(id: String, x: f64, y: f64) -> Result<(), String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    database::nodes::update_position(pool, &id, x, y)
        .await
        .map_err(|e| e.to_string())
}

/// Refusal for the former comment type (PRODUCT_DESIGN.md > Anchored nodes)
const COMMENT_IS_NOT_A_TYPE: &str =
    "comment is not a node type: a comment is a note with a comment header; use border_style dashed to set a card apart";

/// A border style as stored: `None` for solid, `Some("dashed")` for dashed;
/// anything else is refused (PRODUCT_DESIGN.md > Card border style)
pub(crate) fn border_style_of(style: Option<&str>) -> Result<Option<String>, String> {
    match style.map(str::trim) {
        None | Some("") | Some("solid") => Ok(None),
        Some("dashed") => Ok(Some("dashed".to_string())),
        Some(other) => Err(format!("Unknown border style: {other} (solid or dashed)")),
    }
}

/// Give a card a solid or dashed border (PRODUCT_DESIGN.md > Card border style)
#[tauri::command]
pub async fn update_node_border_style(id: String, style: Option<String>) -> Result<(), String> {
    let style = border_style_of(style.as_deref())?;
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    database::nodes::update_border_style(pool, &id, style.as_deref())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_node_pinned(id: String, pinned: bool) -> Result<(), String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    database::nodes::update_pinned(pool, &id, pinned)
        .await
        .map_err(|e| e.to_string())
}

/// Update node content from file (database only, no write-back to file).
/// Used when syncing external file changes to prevent infinite loops.
#[tauri::command]
pub async fn update_node_content_from_file(
    id: String,
    content: String,
    checksum: String,
) -> Result<(), String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    database::nodes::update_content_and_checksum(
        pool,
        &id,
        &content,
        &checksum,
        database::node_history::SOURCE_FILE,
    )
    .await
    .map_err(|e| e.to_string())
}

/// Earlier versions of a node, newest first
/// (docs/content/PRODUCT_DESIGN.md > Node history).
#[tauri::command]
pub async fn get_node_history(id: String) -> Result<Vec<NodeVersion>, String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    database::node_history::list(pool, &id)
        .await
        .map_err(|e| e.to_string())
}

/// Update node content. Returns the new checksum if file was written.
/// `source` names the writer for the node's history; a restore says so, any
/// other caller leaves it out (docs/content/PRODUCT_DESIGN.md > Node history).
#[tauri::command]
pub async fn update_node_content(
    id: String,
    content: String,
    source: Option<String>,
) -> Result<Option<String>, String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    let source = database::node_history::history_source(source.as_deref());
    update_node_content_with_source(pool, &id, &content, source).await
}

pub(crate) async fn update_node_content_impl(
    pool: &database::DbPool,
    id: &str,
    content: &str,
) -> Result<Option<String>, String> {
    update_node_content_with_source(pool, id, content, database::node_history::SOURCE_APP).await
}

async fn update_node_content_with_source(
    pool: &database::DbPool,
    id: &str,
    content: &str,
    source: &str,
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
                let checksum = write_file_locked(path, &to_write).map_err(|e| e.to_string())?;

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
async fn file_write_allowed(pool: &database::DbPool, node: &Node, path: &std::path::Path) -> bool {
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

/// Rename a node. Returns the new path of its vault file when the file was
/// renamed with it (features.md > Bi-directional Sync), and the notes whose
/// links to it were rewritten (features.md > Wikilink Edges).
#[tauri::command]
pub async fn update_node_title(
    id: String,
    title: String,
    source: Option<String>,
    watcher_state: tauri::State<'_, super::WatcherState>,
) -> Result<TitleUpdate, String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    let source = database::node_history::history_source(source.as_deref());
    let before_rename = |old: &std::path::Path, new: &std::path::Path| {
        if let Some(watcher) = watcher_state.0.lock().unwrap().as_ref() {
            watcher.remap_path(old, new);
        }
    };
    let old_title = database::nodes::get_by_id(pool, &id)
        .await
        .map_err(|e| e.to_string())?
        .map(|n| n.title);
    let file_path = update_node_title_impl(pool, &id, &title, source, &before_rename).await?;
    let relinked = match old_title {
        Some(old) if old != title => relink_after_rename(pool, &id, &old, &title).await?,
        _ => Vec::new(),
    };
    Ok(TitleUpdate {
        file_path,
        relinked,
    })
}

/// What a rename changed: the node's new file path, and the notes whose
/// links to it were rewritten
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TitleUpdate {
    file_path: Option<String>,
    relinked: Vec<RelinkedNote>,
}

#[derive(Serialize, Debug)]
pub struct RelinkedNote {
    pub id: String,
    pub content: String,
}

/// Rewrite the links to a renamed node in every note with a wikilink edge to
/// it, through the ordinary content write so files and locks are honoured
/// (features.md > Wikilink Edges).
pub(crate) async fn relink_after_rename(
    pool: &database::DbPool,
    id: &str,
    old_title: &str,
    new_title: &str,
) -> Result<Vec<RelinkedNote>, String> {
    let edges = database::edges::get_edges_for_node(pool, id)
        .await
        .map_err(|e| e.to_string())?;
    let mut relinked = Vec::new();
    for edge in edges
        .iter()
        .filter(|e| e.link_type == "wikilink" && e.target_node_id == id)
    {
        let Some(source) = database::nodes::get_by_id(pool, &edge.source_node_id)
            .await
            .map_err(|e| e.to_string())?
        else {
            continue;
        };
        let content = source.markdown_content.unwrap_or_default();
        let rewritten = import_helpers::rename_wikilinks(&content, old_title, new_title);
        if rewritten != content {
            update_node_content_impl(pool, &source.id, &rewritten).await?;
            relinked.push(RelinkedNote {
                id: source.id,
                content: rewritten,
            });
        }
    }
    Ok(relinked)
}

pub(crate) async fn update_node_title_impl(
    pool: &database::DbPool,
    id: &str,
    title: &str,
    source: &str,
    before_rename: &(dyn Fn(&std::path::Path, &std::path::Path) + Sync),
) -> Result<Option<String>, String> {
    database::nodes::update_title(pool, id, title, source)
        .await
        .map_err(|e| e.to_string())?;

    let Some(node) = database::nodes::get_by_id(pool, id)
        .await
        .map_err(|e| e.to_string())?
    else {
        return Ok(None);
    };

    let renamed = rename_synced_file(pool, &node, before_rename).await?;

    // The new title may satisfy links elsewhere that dangled until now
    if let Err(e) = super::wikilinks::resolve_pending_links_to(pool, &node).await {
        eprintln!("[UpdateTitle] pending link resolution failed: {}", e);
    }
    Ok(renamed)
}

/// Move a node's vault file to the name its new title maps to. Nothing moves
/// when sync is off for the file, when the name is already the current one,
/// or when another file holds the target name; the node then keeps its path.
async fn rename_synced_file(
    pool: &database::DbPool,
    node: &Node,
    before_rename: &(dyn Fn(&std::path::Path, &std::path::Path) + Sync),
) -> Result<Option<String>, String> {
    let Some(ref file_path) = node.file_path else {
        return Ok(None);
    };
    let path = std::path::Path::new(file_path);
    if !path.exists() || !file_write_allowed(pool, node, path).await {
        return Ok(None);
    }
    let new_name = super::node_files::file_name_for_title(&node.title);
    if path
        .file_name()
        .is_some_and(|current| current == new_name.as_str())
    {
        return Ok(None);
    }
    let new_path = path.with_file_name(&new_name);
    if new_path.exists() {
        return Ok(None);
    }

    before_rename(path, &new_path);
    std::fs::rename(path, &new_path).map_err(|e| e.to_string())?;

    // The content did not change, so the checksum travels with the file
    let checksum = match node.checksum.clone() {
        Some(checksum) => checksum,
        None => crate::checksum::compute_file(&new_path).map_err(|e| e.to_string())?,
    };
    let new_path_str = new_path.to_string_lossy().to_string();
    database::nodes::update_file_path(pool, &node.id, &new_path_str, &checksum)
        .await
        .map_err(|e| e.to_string())?;
    Ok(Some(new_path_str))
}

#[tauri::command]
pub async fn update_node_size(id: String, width: f64, height: f64) -> Result<(), String> {
    println!(
        "[update_node_size] id={}, width={}, height={}",
        id, width, height
    );
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    database::nodes::update_size(pool, &id, width, height)
        .await
        .map_err(|e| {
            eprintln!("[update_node_size] ERROR: {}", e);
            e.to_string()
        })?;
    println!("[update_node_size] Success for {}", id);
    Ok(())
}

#[tauri::command]
pub async fn update_node_color(id: String, color: Option<String>) -> Result<(), String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    database::nodes::update_color(pool, &id, color.as_deref())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_node_workspace(id: String, workspace_id: Option<String>) -> Result<(), String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    database::nodes::update_workspace(pool, &id, workspace_id.as_deref())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_node_tags(id: String, tags: Vec<String>) -> Result<(), String> {
    let pool = database::get_pool().map_err(|e| e.to_string())?;
    database::nodes::update_tags(pool, &id, &tags)
        .await
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    use crate::database::DbPool;
    use sqlx::sqlite::SqlitePoolOptions;

    async fn memory_pool() -> DbPool {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("in-memory pool");
        database::run_migrations(&pool).await.expect("migrations");
        pool
    }

    #[test]
    fn a_border_style_is_solid_or_dashed() {
        assert_eq!(border_style_of(None), Ok(None));
        assert_eq!(border_style_of(Some("solid")), Ok(None));
        assert_eq!(border_style_of(Some("")), Ok(None));
        assert_eq!(
            border_style_of(Some("dashed")),
            Ok(Some("dashed".to_string()))
        );
        assert!(border_style_of(Some("dotted")).is_err());
    }

    #[tokio::test]
    async fn comment_is_refused_as_a_node_type_and_a_dashed_border_is_stored() {
        let pool = memory_pool().await;
        let refused = create_node_impl(
            &pool,
            CreateNodeInput {
                node_type: Some("comment".to_string()),
                ..create_input("C", None)
            },
        )
        .await;
        assert!(refused.unwrap_err().contains("comment is not a node type"));

        let created = create_node_impl(
            &pool,
            CreateNodeInput {
                border_style: Some("dashed".to_string()),
                ..create_input("D", None)
            },
        )
        .await
        .unwrap();
        let stored = database::nodes::get_by_id(&pool, &created.id)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(stored.border_style.as_deref(), Some("dashed"));
    }

    async fn insert_workspace(pool: &DbPool, id: &str, vault_path: &str, sync_enabled: bool) {
        let workspace = database::workspaces::Workspace {
            id: id.to_string(),
            name: id.to_string(),
            color: None,
            vault_path: Some(vault_path.to_string()),
            sync_enabled,
            created_at: 0,
            updated_at: 0,
        };
        database::workspaces::create(pool, &workspace)
            .await
            .expect("insert workspace");
    }

    async fn insert_file_node(
        pool: &DbPool,
        id: &str,
        file_path: &str,
        workspace_id: Option<&str>,
    ) {
        let node = Node {
            id: id.to_string(),
            title: id.to_string(),
            file_path: Some(file_path.to_string()),
            markdown_content: Some("original".to_string()),
            node_type: "note".to_string(),
            canvas_x: 0.0,
            canvas_y: 0.0,
            width: 200.0,
            height: 120.0,
            z_index: 0,
            color_theme: None,
            is_collapsed: false,
            is_pinned: false,
            border_style: None,
            tags: None,
            workspace_id: workspace_id.map(|w| w.to_string()),
            checksum: None,
            created_at: 0,
            updated_at: 0,
            deleted_at: None,
        };
        database::nodes::create(pool, &node)
            .await
            .expect("insert node");
    }

    fn vault_with_file(content: &str) -> (tempfile::TempDir, String) {
        let vault = tempfile::tempdir().unwrap();
        let file = vault.path().join("note.md");
        std::fs::write(&file, content).unwrap();
        (vault, file.to_string_lossy().to_string())
    }

    fn create_input(title: &str, content: Option<&str>) -> CreateNodeInput {
        CreateNodeInput {
            title: title.to_string(),
            file_path: None,
            markdown_content: content.map(|c| c.to_string()),
            node_type: None,
            canvas_x: 0.0,
            canvas_y: 0.0,
            width: None,
            height: None,
            tags: None,
            workspace_id: None,
            color_theme: None,
            border_style: None,
        }
    }

    /// A stored path is trusted by every later file operation on the node, so
    /// creating a node checks it as `update_node_file_path` does
    /// (PRODUCT_DESIGN.md > Validating caller-supplied paths).
    #[tokio::test]
    async fn create_node_refuses_a_file_outside_every_vault() {
        let pool = memory_pool().await;
        let (vault, _inside) = vault_with_file("in the vault");
        insert_workspace(&pool, "w1", vault.path().to_str().unwrap(), true).await;
        let elsewhere = tempfile::tempdir().unwrap();
        let outside = elsewhere.path().join("private.txt");
        std::fs::write(&outside, "not a note").unwrap();

        let mut input = create_input("stray", None);
        input.file_path = Some(outside.to_string_lossy().to_string());

        assert!(create_node_impl(&pool, input).await.is_err());
    }

    #[tokio::test]
    async fn create_node_keeps_a_file_inside_a_vault() {
        let pool = memory_pool().await;
        let (vault, inside) = vault_with_file("in the vault");
        insert_workspace(&pool, "w1", vault.path().to_str().unwrap(), true).await;

        let mut input = create_input("note", None);
        input.file_path = Some(inside.clone());

        let node = create_node_impl(&pool, input).await.expect("created");
        assert_eq!(node.file_path, Some(inside));
    }

    #[tokio::test]
    async fn create_node_with_wikilink_content_creates_edges() {
        let pool = memory_pool().await;
        sqlx::query(
            "INSERT INTO nodes (id, title, created_at, updated_at) VALUES ('b', 'beta', 0, 0)",
        )
        .execute(&pool)
        .await
        .unwrap();

        let node = create_node_impl(&pool, create_input("alpha", Some("see [[beta]]")))
            .await
            .unwrap();

        let edges = database::edges::get_all(&pool).await.unwrap();
        assert_eq!(edges.len(), 1, "initial content must create wikilink edges");
        assert_eq!(edges[0].source_node_id, node.id);
        assert_eq!(edges[0].target_node_id, "b");
        assert_eq!(edges[0].link_type, "wikilink");
    }

    #[tokio::test]
    async fn create_node_without_links_creates_no_edges() {
        let pool = memory_pool().await;
        sqlx::query(
            "INSERT INTO nodes (id, title, created_at, updated_at) VALUES ('b', 'beta', 0, 0)",
        )
        .execute(&pool)
        .await
        .unwrap();

        create_node_impl(&pool, create_input("alpha", Some("plain text")))
            .await
            .unwrap();
        create_node_impl(&pool, create_input("gamma", None))
            .await
            .unwrap();

        assert!(database::edges::get_all(&pool).await.unwrap().is_empty());
    }

    #[tokio::test]
    async fn create_node_skips_wikilink_edge_for_already_connected_pair() {
        let pool = memory_pool().await;
        sqlx::query(
            "INSERT INTO nodes (id, title, created_at, updated_at) VALUES ('b', 'beta', 0, 0)",
        )
        .execute(&pool)
        .await
        .unwrap();

        let node = create_node_impl(
            &pool,
            create_input("alpha", Some("see [[beta]] and [[beta]]")),
        )
        .await
        .unwrap();

        let edges = database::edges::get_all(&pool).await.unwrap();
        assert_eq!(
            edges.len(),
            1,
            "duplicate links must not create parallel edges"
        );
        assert_eq!(edges[0].source_node_id, node.id);
    }

    #[tokio::test]
    async fn sync_disabled_updates_database_only() {
        let pool = memory_pool().await;
        let (vault, file) = vault_with_file("original");
        insert_workspace(&pool, "ws", &vault.path().to_string_lossy(), false).await;
        insert_file_node(&pool, "n", &file, Some("ws")).await;

        let result = update_node_content_impl(&pool, "n", "changed")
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

        let result = update_node_content_impl(&pool, "n", "changed")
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

        let result = update_node_content_impl(&pool, "n", "changed")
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

        update_node_content_impl(&pool, "n", "changed")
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

        let result = update_node_content_impl(&pool, "n", "changed")
            .await
            .unwrap();

        assert!(result.is_some());
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "changed");
    }

    /// Renaming rewrites the links to the node in the notes linking to it
    /// (features.md > Wikilink Edges).
    #[tokio::test]
    async fn renaming_rewrites_the_links_in_linking_notes() {
        let pool = memory_pool().await;
        let (vault, file) = vault_with_file("see [[target]] and [[target|it]]");
        insert_workspace(&pool, "ws", &vault.path().to_string_lossy(), true).await;
        insert_file_node(&pool, "source", &file, Some("ws")).await;
        database::nodes::update_content(
            &pool,
            "source",
            "see [[target]] and [[target|it]]",
            database::node_history::SOURCE_APP,
        )
        .await
        .unwrap();
        insert_file_node(&pool, "target", "/nonexistent/target.md", Some("ws")).await;
        insert_file_node(&pool, "bystander", "/nonexistent/b.md", Some("ws")).await;
        super::super::wikilinks::sync_wikilinks_for_node(&pool, "source", &["target".to_string()])
            .await
            .unwrap();

        database::nodes::update_title(
            &pool,
            "target",
            "Renamed",
            database::node_history::SOURCE_APP,
        )
        .await
        .unwrap();
        let relinked = relink_after_rename(&pool, "target", "target", "Renamed")
            .await
            .unwrap();

        let expected = "see [[Renamed]] and [[Renamed|it]]";
        assert_eq!(relinked.len(), 1);
        assert_eq!(relinked[0].id, "source");
        assert_eq!(relinked[0].content, expected);
        assert_eq!(
            std::fs::read_to_string(&file).unwrap(),
            expected,
            "the file follows"
        );
        let source = database::nodes::get_by_id(&pool, "source")
            .await
            .unwrap()
            .unwrap();
        assert_eq!(source.markdown_content.as_deref(), Some(expected));
    }

    #[tokio::test]
    async fn renaming_a_node_renames_its_synced_file() {
        let pool = memory_pool().await;
        let (vault, file) = vault_with_file("---\ntype: Note\n---\noriginal");
        insert_workspace(&pool, "ws", &vault.path().to_string_lossy(), true).await;
        insert_file_node(&pool, "n", &file, Some("ws")).await;

        let renamed = update_node_title_impl(
            &pool,
            "n",
            "New Title",
            database::node_history::SOURCE_APP,
            &|_, _| {},
        )
        .await
        .unwrap();

        let expected = vault.path().join("New Title.md");
        let expected_str = expected.to_string_lossy().to_string();
        assert_eq!(renamed, Some(expected_str.clone()));
        assert!(
            !std::path::Path::new(&file).exists(),
            "the old file is gone"
        );
        assert_eq!(
            std::fs::read_to_string(&expected).unwrap(),
            "---\ntype: Note\n---\noriginal",
            "content and frontmatter travel unchanged"
        );
        let node = database::nodes::get_by_id(&pool, "n")
            .await
            .unwrap()
            .unwrap();
        assert_eq!(node.title, "New Title");
        assert_eq!(node.file_path, Some(expected_str));
    }

    #[tokio::test]
    async fn renaming_with_sync_off_leaves_the_file_where_it_is() {
        let pool = memory_pool().await;
        let (vault, file) = vault_with_file("original");
        insert_workspace(&pool, "ws", &vault.path().to_string_lossy(), false).await;
        insert_file_node(&pool, "n", &file, Some("ws")).await;

        let renamed = update_node_title_impl(
            &pool,
            "n",
            "New Title",
            database::node_history::SOURCE_APP,
            &|_, _| {},
        )
        .await
        .unwrap();

        assert_eq!(renamed, None);
        assert!(std::path::Path::new(&file).exists());
        let node = database::nodes::get_by_id(&pool, "n")
            .await
            .unwrap()
            .unwrap();
        assert_eq!(node.title, "New Title");
        assert_eq!(node.file_path, Some(file));
    }

    #[tokio::test]
    async fn renaming_keeps_the_file_when_the_target_name_is_taken() {
        let pool = memory_pool().await;
        let (vault, file) = vault_with_file("original");
        let taken = vault.path().join("Taken.md");
        std::fs::write(&taken, "someone else").unwrap();
        insert_workspace(&pool, "ws", &vault.path().to_string_lossy(), true).await;
        insert_file_node(&pool, "n", &file, Some("ws")).await;

        let renamed = update_node_title_impl(
            &pool,
            "n",
            "Taken",
            database::node_history::SOURCE_APP,
            &|_, _| {},
        )
        .await
        .unwrap();

        assert_eq!(renamed, None);
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "original");
        assert_eq!(std::fs::read_to_string(&taken).unwrap(), "someone else");
        let node = database::nodes::get_by_id(&pool, "n")
            .await
            .unwrap()
            .unwrap();
        assert_eq!(node.title, "Taken");
        assert_eq!(node.file_path, Some(file));
    }

    #[tokio::test]
    async fn renaming_tells_the_caller_the_paths_before_the_file_moves() {
        use std::sync::{Arc, Mutex};
        let pool = memory_pool().await;
        let (vault, file) = vault_with_file("original");
        insert_workspace(&pool, "ws", &vault.path().to_string_lossy(), true).await;
        insert_file_node(&pool, "n", &file, Some("ws")).await;
        // (old path, new path, old existed, new existed) at the moment of the call
        type Seen = Option<(std::path::PathBuf, std::path::PathBuf, bool, bool)>;
        let seen: Arc<Mutex<Seen>> = Arc::new(Mutex::new(None));
        let record = seen.clone();

        update_node_title_impl(
            &pool,
            "n",
            "Moved",
            database::node_history::SOURCE_APP,
            &move |old, new| {
                *record.lock().unwrap() = Some((
                    old.to_path_buf(),
                    new.to_path_buf(),
                    old.exists(),
                    new.exists(),
                ));
            },
        )
        .await
        .unwrap();

        let (old, new, old_existed, new_existed) = seen.lock().unwrap().clone().unwrap();
        assert_eq!(old, std::path::PathBuf::from(&file));
        assert_eq!(new, vault.path().join("Moved.md"));
        assert!(
            old_existed && !new_existed,
            "the callback runs before the move"
        );
    }

    #[tokio::test]
    async fn renaming_to_the_current_file_name_moves_nothing() {
        let pool = memory_pool().await;
        let (vault, file) = vault_with_file("original");
        insert_workspace(&pool, "ws", &vault.path().to_string_lossy(), true).await;
        insert_file_node(&pool, "n", &file, Some("ws")).await;

        let renamed = update_node_title_impl(
            &pool,
            "n",
            "note",
            database::node_history::SOURCE_APP,
            &|_, _| panic!("no move expected"),
        )
        .await
        .unwrap();

        assert_eq!(renamed, None);
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "original");
    }
}
