//! Node CRUD operations

use super::{node_history, DatabaseError, DbPool};
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, sqlx::FromRow)]
pub struct Node {
    pub id: String,
    pub title: String,
    pub file_path: Option<String>,
    pub markdown_content: Option<String>,
    pub node_type: String,
    pub canvas_x: f64,
    pub canvas_y: f64,
    pub width: f64,
    pub height: f64,
    pub z_index: i32,
    pub color_theme: Option<String>,
    pub is_collapsed: bool,
    pub is_pinned: bool,
    /// Empty for a solid border, `dashed` for a dashed one (PRODUCT_DESIGN.md > Card border style)
    pub border_style: Option<String>,
    pub tags: Option<String>,
    pub workspace_id: Option<String>,
    pub checksum: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
    pub deleted_at: Option<i64>,
}

pub async fn get_all(pool: &DbPool) -> Result<Vec<Node>, DatabaseError> {
    let nodes = sqlx::query_as::<_, Node>(
        "SELECT * FROM nodes WHERE deleted_at IS NULL ORDER BY z_index, created_at",
    )
    .fetch_all(pool)
    .await?;
    Ok(nodes)
}

/// The file paths of a workspace's live nodes that have a file
pub async fn file_paths_in_workspace(
    pool: &DbPool,
    workspace_id: &str,
) -> Result<Vec<String>, DatabaseError> {
    let paths = sqlx::query_scalar::<_, String>(
        "SELECT file_path FROM nodes WHERE deleted_at IS NULL AND workspace_id = ? AND file_path IS NOT NULL",
    )
    .bind(workspace_id)
    .fetch_all(pool)
    .await?;
    Ok(paths)
}

/// Get all soft-deleted nodes for a workspace
pub async fn get_deleted(pool: &DbPool, workspace_id: &str) -> Result<Vec<Node>, DatabaseError> {
    let nodes = sqlx::query_as::<_, Node>(
        "SELECT * FROM nodes WHERE deleted_at IS NOT NULL AND workspace_id = ? ORDER BY deleted_at DESC",
    )
    .bind(workspace_id)
    .fetch_all(pool)
    .await?;
    Ok(nodes)
}

/// Restore nodes whose files still exist on disk
pub async fn restore_if_file_exists(
    pool: &DbPool,
    workspace_id: &str,
) -> Result<usize, DatabaseError> {
    // Get all deleted nodes with file paths
    let deleted_nodes = sqlx::query_as::<_, Node>(
        "SELECT * FROM nodes WHERE deleted_at IS NOT NULL AND workspace_id = ? AND file_path IS NOT NULL",
    )
    .bind(workspace_id)
    .fetch_all(pool)
    .await?;

    let mut restored = 0;
    for node in deleted_nodes {
        if let Some(ref path) = node.file_path {
            if std::path::Path::new(path).exists() {
                sqlx::query("UPDATE nodes SET deleted_at = NULL WHERE id = ?")
                    .bind(&node.id)
                    .execute(pool)
                    .await?;
                restored += 1;
            }
        }
    }
    Ok(restored)
}

pub async fn get_by_id(pool: &DbPool, id: &str) -> Result<Option<Node>, DatabaseError> {
    let node = sqlx::query_as::<_, Node>("SELECT * FROM nodes WHERE id = ? AND deleted_at IS NULL")
        .bind(id)
        .fetch_optional(pool)
        .await?;
    Ok(node)
}

pub async fn get_by_file_path(
    pool: &DbPool,
    file_path: &str,
) -> Result<Option<Node>, DatabaseError> {
    let node = sqlx::query_as::<_, Node>("SELECT * FROM nodes WHERE file_path = ?")
        .bind(file_path)
        .fetch_optional(pool)
        .await?;
    Ok(node)
}

/// Hard delete a node (completely remove from database)
pub async fn hard_delete(pool: &DbPool, id: &str) -> Result<(), DatabaseError> {
    sqlx::query("DELETE FROM nodes WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn create(pool: &DbPool, node: &Node) -> Result<(), DatabaseError> {
    create_many(pool, std::slice::from_ref(node)).await
}

/// Insert a batch of nodes in a single transaction; on any failure nothing is inserted
pub async fn create_many(pool: &DbPool, nodes: &[Node]) -> Result<(), DatabaseError> {
    let mut tx = pool.begin().await?;
    for node in nodes {
        sqlx::query(
            r#"
            INSERT INTO nodes (id, title, file_path, markdown_content, node_type,
                canvas_x, canvas_y, width, height, z_index,
                color_theme, is_collapsed, tags, workspace_id, checksum,
                created_at, updated_at, border_style)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#,
        )
        .bind(&node.id)
        .bind(&node.title)
        .bind(&node.file_path)
        .bind(&node.markdown_content)
        .bind(&node.node_type)
        .bind(node.canvas_x)
        .bind(node.canvas_y)
        .bind(node.width)
        .bind(node.height)
        .bind(node.z_index)
        .bind(&node.color_theme)
        .bind(node.is_collapsed)
        .bind(&node.tags)
        .bind(&node.workspace_id)
        .bind(&node.checksum)
        .bind(node.created_at)
        .bind(node.updated_at)
        .bind(&node.border_style)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    Ok(())
}

pub async fn update_position(pool: &DbPool, id: &str, x: f64, y: f64) -> Result<(), DatabaseError> {
    let now = chrono::Utc::now().timestamp();
    sqlx::query("UPDATE nodes SET canvas_x = ?, canvas_y = ?, updated_at = ? WHERE id = ?")
        .bind(x)
        .bind(y)
        .bind(now)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn soft_delete(pool: &DbPool, id: &str) -> Result<(), DatabaseError> {
    let now = chrono::Utc::now().timestamp();
    sqlx::query("UPDATE nodes SET deleted_at = ? WHERE id = ?")
        .bind(now)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

/// Batch soft delete multiple nodes in a single transaction
pub async fn soft_delete_many(pool: &DbPool, ids: &[String]) -> Result<(), DatabaseError> {
    if ids.is_empty() {
        return Ok(());
    }
    let now = chrono::Utc::now().timestamp();
    // Build placeholders for IN clause
    let placeholders: Vec<&str> = ids.iter().map(|_| "?").collect();
    let query = format!(
        "UPDATE nodes SET deleted_at = ? WHERE id IN ({})",
        placeholders.join(", ")
    );
    // Only `?` placeholders are interpolated; the ids are bound
    let mut q = sqlx::query(sqlx::AssertSqlSafe(query)).bind(now);
    for id in ids {
        q = q.bind(id);
    }
    q.execute(pool).await?;
    Ok(())
}

/// Get multiple nodes by IDs (for batch operations)
pub async fn get_many_by_ids(pool: &DbPool, ids: &[String]) -> Result<Vec<Node>, DatabaseError> {
    if ids.is_empty() {
        return Ok(Vec::new());
    }
    let placeholders: Vec<&str> = ids.iter().map(|_| "?").collect();
    let query = format!(
        "SELECT * FROM nodes WHERE id IN ({}) AND deleted_at IS NULL",
        placeholders.join(", ")
    );
    // Only `?` placeholders are interpolated; the ids are bound
    let mut q = sqlx::query_as::<_, Node>(sqlx::AssertSqlSafe(query));
    for id in ids {
        q = q.bind(id);
    }
    let nodes = q.fetch_all(pool).await?;
    Ok(nodes)
}

pub async fn restore(pool: &DbPool, id: &str) -> Result<(), DatabaseError> {
    sqlx::query("UPDATE nodes SET deleted_at = NULL WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

/// Pin or unpin a card: a pinned card keeps its position through layouts,
/// physics and drags (PRODUCT_DESIGN.md > Pinned cards)
pub async fn update_pinned(pool: &DbPool, id: &str, pinned: bool) -> Result<(), DatabaseError> {
    sqlx::query("UPDATE nodes SET is_pinned = ? WHERE id = ?")
        .bind(pinned)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

/// Set a card's border style: `None` for solid, `Some("dashed")` for dashed
/// (PRODUCT_DESIGN.md > Card border style)
pub async fn update_border_style(
    pool: &DbPool,
    id: &str,
    style: Option<&str>,
) -> Result<(), DatabaseError> {
    sqlx::query("UPDATE nodes SET border_style = ? WHERE id = ?")
        .bind(style)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

/// Replace a node's content. `source` names the writer for the node's history
/// (`node_history::SOURCE_APP` or `SOURCE_FILE`), which keeps the text replaced.
pub async fn update_content(
    pool: &DbPool,
    id: &str,
    content: &str,
    source: &str,
) -> Result<(), DatabaseError> {
    let change = node_history::Change {
        content: Some(content),
        ..Default::default()
    };
    node_history::record_before_write(pool, id, source, change).await?;
    let now = chrono::Utc::now().timestamp();
    sqlx::query("UPDATE nodes SET markdown_content = ?, updated_at = ? WHERE id = ?")
        .bind(content)
        .bind(now)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn update_file_path(
    pool: &DbPool,
    id: &str,
    file_path: &str,
    checksum: &str,
) -> Result<(), DatabaseError> {
    let now = chrono::Utc::now().timestamp();
    sqlx::query("UPDATE nodes SET file_path = ?, checksum = ?, updated_at = ? WHERE id = ?")
        .bind(file_path)
        .bind(checksum)
        .bind(now)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

/// Rename a node; `source` as in [`update_content`].
pub async fn update_title(
    pool: &DbPool,
    id: &str,
    title: &str,
    source: &str,
) -> Result<(), DatabaseError> {
    let change = node_history::Change {
        title: Some(title),
        ..Default::default()
    };
    node_history::record_before_write(pool, id, source, change).await?;
    let now = chrono::Utc::now().timestamp();
    sqlx::query("UPDATE nodes SET title = ?, updated_at = ? WHERE id = ?")
        .bind(title)
        .bind(now)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

/// Link a node to a file: its path, the content it holds and the checksum of
/// that content, from one read, in one write
/// (PRODUCT_DESIGN.md > Importing a vault).
pub async fn link_to_file(
    pool: &DbPool,
    id: &str,
    file_path: &str,
    content: &str,
    checksum: &str,
) -> Result<(), DatabaseError> {
    let now = chrono::Utc::now().timestamp();
    sqlx::query(
        "UPDATE nodes SET file_path = ?, markdown_content = ?, checksum = ?, updated_at = ? WHERE id = ?",
    )
    .bind(file_path)
    .bind(content)
    .bind(checksum)
    .bind(now)
    .bind(id)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn update_file_path_only(
    pool: &DbPool,
    id: &str,
    file_path: Option<&str>,
) -> Result<(), DatabaseError> {
    let now = chrono::Utc::now().timestamp();
    sqlx::query("UPDATE nodes SET file_path = ?, checksum = NULL, updated_at = ? WHERE id = ?")
        .bind(file_path)
        .bind(now)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn update_size(
    pool: &DbPool,
    id: &str,
    width: f64,
    height: f64,
) -> Result<(), DatabaseError> {
    let now = chrono::Utc::now().timestamp();
    sqlx::query("UPDATE nodes SET width = ?, height = ?, updated_at = ? WHERE id = ?")
        .bind(width)
        .bind(height)
        .bind(now)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

/// Replace a node's content together with the checksum of the file holding
/// it; `source` as in [`update_content`].
pub async fn update_content_and_checksum(
    pool: &DbPool,
    id: &str,
    content: &str,
    checksum: &str,
    source: &str,
) -> Result<(), DatabaseError> {
    let change = node_history::Change {
        content: Some(content),
        ..Default::default()
    };
    node_history::record_before_write(pool, id, source, change).await?;
    let now = chrono::Utc::now().timestamp();
    sqlx::query("UPDATE nodes SET markdown_content = ?, checksum = ?, updated_at = ? WHERE id = ?")
        .bind(content)
        .bind(checksum)
        .bind(now)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn update_color(
    pool: &DbPool,
    id: &str,
    color: Option<&str>,
) -> Result<(), DatabaseError> {
    let now = chrono::Utc::now().timestamp();
    sqlx::query("UPDATE nodes SET color_theme = ?, updated_at = ? WHERE id = ?")
        .bind(color)
        .bind(now)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn update_workspace(
    pool: &DbPool,
    id: &str,
    workspace_id: Option<&str>,
) -> Result<(), DatabaseError> {
    let now = chrono::Utc::now().timestamp();
    sqlx::query("UPDATE nodes SET workspace_id = ?, updated_at = ? WHERE id = ?")
        .bind(workspace_id)
        .bind(now)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn update_tags(pool: &DbPool, id: &str, tags: &[String]) -> Result<(), DatabaseError> {
    let now = chrono::Utc::now().timestamp();
    let tags_json =
        serde_json::to_string(tags).map_err(|e| DatabaseError::Migration(e.to_string()))?;
    sqlx::query("UPDATE nodes SET tags = ?, updated_at = ? WHERE id = ?")
        .bind(&tags_json)
        .bind(now)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}
