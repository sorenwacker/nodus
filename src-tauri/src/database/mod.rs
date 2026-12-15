//! Database module for Nodus
//!
//! Uses LibSQL (SQLite fork) for local-first storage.
//! Stores metadata, canvas positions, and content for canvas-only nodes.
//! Content of file-backed nodes stays in their .md files; for those nodes
//! `markdown_content` is only a cache of the file contents.

use sqlx::{sqlite::SqlitePoolOptions, Pool, Sqlite};
use std::sync::OnceLock;
use tauri::{AppHandle, Manager};
use thiserror::Error;

pub mod edges;
pub mod fetched_papers;
pub mod mcp_trust;
pub mod models;
pub mod node_history;
pub mod nodes;
pub mod ontology_pending;
pub mod remove_frames;
pub mod wikilinks;

// Re-export submodules for backward compatibility
pub use models::storylines;
pub use models::themes;
pub use models::workspaces;

#[derive(Error, Debug)]
pub enum DatabaseError {
    #[error("SQLx error: {0}")]
    Sqlx(#[from] sqlx::Error),
    #[error("Migration error: {0}")]
    Migration(String),
    #[error("Path error: {0}")]
    Path(String),
}

pub type DbPool = Pool<Sqlite>;

static DB_POOL: OnceLock<DbPool> = OnceLock::new();

/// Initialize the database connection and run migrations
pub async fn initialize(app: &AppHandle) -> Result<(), DatabaseError> {
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| DatabaseError::Path(e.to_string()))?;

    std::fs::create_dir_all(&app_dir).map_err(|e| DatabaseError::Path(e.to_string()))?;

    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect_with(connect_options(&app_dir.join("nodus.db")))
        .await?;

    // Run migrations
    run_migrations(&pool).await?;

    DB_POOL
        .set(pool)
        .map_err(|_| DatabaseError::Migration("Database already initialized".into()))?;

    Ok(())
}

/// How long a write waits for another to finish before it fails. The app and
/// `nodus --sync-agent` share the database, and a first sync applies tens of
/// thousands of rows in one transaction, which takes several seconds; a shorter
/// wait would fail an edit made meanwhile
/// (PRODUCT_DESIGN.md > Sync between computers over SSH > Failure).
pub const BUSY_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(30);

/// How the app and the sync agent open the database file.
pub fn connect_options(path: &std::path::Path) -> sqlx::sqlite::SqliteConnectOptions {
    sqlx::sqlite::SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(true)
        .busy_timeout(BUSY_TIMEOUT)
}

/// Get database pool
pub fn get_pool() -> Result<&'static DbPool, DatabaseError> {
    DB_POOL
        .get()
        .ok_or_else(|| DatabaseError::Migration("Database not initialized".into()))
}

/// Run an ALTER TABLE ... ADD COLUMN migration, tolerating only the error
/// raised when the column already exists. Any other failure propagates.
async fn run_add_column_migration(pool: &DbPool, sql: &'static str) -> Result<(), DatabaseError> {
    if let Err(e) = sqlx::query(sql).execute(pool).await {
        if e.to_string().contains("duplicate column name") {
            return Ok(());
        }
        return Err(e.into());
    }
    Ok(())
}

/// There is no comment node type: a comment is a note with a comment header
/// (PRODUCT_DESIGN.md > Anchored nodes). Nodes that still carry the type become
/// notes with the dashed border the type used to draw, so they look as before.
/// Their text is not touched. Returns how many were converted.
async fn comment_type_to_dashed_notes(pool: &DbPool) -> Result<u64, DatabaseError> {
    let done = sqlx::query(
        "UPDATE nodes SET node_type = 'note', border_style = 'dashed' WHERE node_type = 'comment'",
    )
    .execute(pool)
    .await?;
    Ok(done.rows_affected())
}

/// True if the edges table's unique constraint covers (source, target, link_type),
/// i.e. migration 008 has been applied (or the table was created with 001 in its
/// current form).
/// Whether the edges table is already the shape 008 produces.
///
/// Both properties must hold. Checking only the unique constraint let a fresh
/// install skip 008, because 001 creates that constraint but cannot reference
/// `storylines` - 002 creates that table afterwards. A fresh database was left
/// with a bare `storyline_id TEXT` and no `idx_edges_storyline`, while an
/// upgraded one got the foreign key and the index, so the two behaved
/// differently on storyline deletion and on storyline-filtered queries.
async fn edges_matches_current_schema(pool: &DbPool) -> Result<bool, DatabaseError> {
    let mut has_multi_type_constraint = false;
    let unique_indexes: Vec<String> =
        sqlx::query_scalar("SELECT name FROM pragma_index_list('edges') WHERE \"unique\" = 1")
            .fetch_all(pool)
            .await?;
    for index in unique_indexes {
        let columns: Vec<String> =
            sqlx::query_scalar("SELECT name FROM pragma_index_info(?) ORDER BY seqno")
                .bind(&index)
                .fetch_all(pool)
                .await?;
        if columns == ["source_node_id", "target_node_id", "link_type"] {
            has_multi_type_constraint = true;
            break;
        }
    }

    let ddl: Option<String> =
        sqlx::query_scalar("SELECT sql FROM sqlite_master WHERE type='table' AND name='edges'")
            .fetch_optional(pool)
            .await?;
    let references_storylines = ddl
        .as_deref()
        .is_some_and(|sql| sql.contains("REFERENCES storylines"));

    Ok(has_multi_type_constraint && references_storylines)
}

/// Run database migrations
pub(crate) async fn run_migrations(pool: &DbPool) -> Result<(), DatabaseError> {
    // Create tables
    sqlx::query(include_str!("../../migrations/001_init.sql"))
        .execute(pool)
        .await?;

    // Storylines migration
    sqlx::query(include_str!("../../migrations/002_storylines.sql"))
        .execute(pool)
        .await?;

    // Add color column to storylines
    run_add_column_migration(
        pool,
        include_str!("../../migrations/003_storyline_color.sql"),
    )
    .await?;

    // Add color column to edges
    run_add_column_migration(pool, include_str!("../../migrations/004_edge_color.sql")).await?;

    // Add storyline_id column to edges
    run_add_column_migration(
        pool,
        include_str!("../../migrations/005_edge_storyline.sql"),
    )
    .await?;

    // Themes table
    sqlx::query(include_str!("../../migrations/006_themes.sql"))
        .execute(pool)
        .await?;

    // Seed built-in themes
    themes::seed_builtin_themes(pool).await?;

    // Add directed column to edges before the 008 rebuild so its values survive
    run_add_column_migration(
        pool,
        "ALTER TABLE edges ADD COLUMN directed INTEGER NOT NULL DEFAULT 1",
    )
    .await?;

    // Rebuild the edges table so the unique constraint covers link_type,
    // allowing multiple edges with different link_types between the same nodes.
    // SQLite cannot alter constraints in place; the guard must live in Rust
    // because RAISE() is only valid inside triggers.
    if !edges_matches_current_schema(pool).await? {
        let mut tx = pool.begin().await?;
        // A leftover edges_new means a previous rebuild was interrupted
        sqlx::query("DROP TABLE IF EXISTS edges_new")
            .execute(&mut *tx)
            .await?;
        sqlx::query(include_str!("../../migrations/008_edge_multi_type.sql"))
            .execute(&mut *tx)
            .await?;
        tx.commit().await?;
    }

    // Add sync_enabled to workspaces
    run_add_column_migration(
        pool,
        include_str!("../../migrations/009_workspace_sync.sql"),
    )
    .await?;

    // The frames table is kept, empty, as the target of a foreign key on the
    // nodes table (docs/design/remove-frames.md > Existing data)
    run_add_column_migration(
        pool,
        include_str!("../../migrations/010_frame_folder_path.sql"),
    )
    .await?;
    run_add_column_migration(pool, include_str!("../../migrations/011_frame_parent.sql")).await?;

    // Trusted MCP clients (persisted connection approval)
    sqlx::query(include_str!("../../migrations/012_mcp_trust.sql"))
        .execute(pool)
        .await?;

    // User-chosen storyline order in the overview and timelines
    run_add_column_migration(pool, "ALTER TABLE storylines ADD COLUMN sort_order INTEGER").await?;

    // Incremental wikilink sync: last-synced hash per node + pending links
    run_add_column_migration(
        pool,
        "ALTER TABLE nodes ADD COLUMN wikilink_synced_hash TEXT",
    )
    .await?;
    for statement in include_str!("../../migrations/013_wikilink_sync.sql").split(';') {
        let statement = statement.trim();
        if !statement.is_empty() {
            sqlx::query(statement).execute(pool).await?;
        }
    }

    // Ontology relations waiting for an end a later import brings in
    sqlx::query(include_str!(
        "../../migrations/014_ontology_pending_relations.sql"
    ))
    .execute(pool)
    .await?;

    // Pinned cards keep their position (PRODUCT_DESIGN.md > Pinned cards)
    run_add_column_migration(pool, include_str!("../../migrations/015_pinned_nodes.sql")).await?;
    // A dashed border is a card style (PRODUCT_DESIGN.md > Card border style)
    run_add_column_migration(
        pool,
        include_str!("../../migrations/017_card_border_style.sql"),
    )
    .await?;
    let converted = comment_type_to_dashed_notes(pool).await?;
    if converted > 0 {
        eprintln!("{converted} nodes of the former comment type are notes with a dashed border");
    }
    // Earlier versions of a node (docs/content/PRODUCT_DESIGN.md > Node history)
    sqlx::query(include_str!("../../migrations/016_node_history.sql"))
        .execute(pool)
        .await?;

    // Frames are removed; their titles become tags (docs/design/remove-frames.md)
    let (frames, tagged) = remove_frames::run(pool).await?;
    if frames > 0 {
        eprintln!("Removed {frames} frames; {tagged} nodes gained a tag from their frame's title");
    }

    // Papers fetched from Semantic Scholar were stored as notes
    // (docs/content/PRODUCT_DESIGN.md > Zotero takes citation nodes)
    let converted = fetched_papers::run(pool).await?;
    if converted > 0 {
        eprintln!("Converted {converted} fetched papers from notes to citation nodes");
    }

    // The change log for sync between computers, after every migration that
    // shapes the synced tables (PRODUCT_DESIGN.md > Sync between computers over SSH)
    for statement in include_str!("../../migrations/018_sync.sql").split(';') {
        // A piece that is only comments has nothing to run
        if statement
            .lines()
            .all(|l| l.trim().is_empty() || l.trim().starts_with("--"))
        {
            continue;
        }
        sqlx::query(statement).execute(pool).await?;
    }
    crate::sync::schema::install(pool).await?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::edges::Edge;

    async fn memory_pool() -> DbPool {
        // A single connection is required: each connection to `sqlite::memory:`
        // gets its own private database.
        SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("in-memory pool")
    }

    async fn insert_node(pool: &DbPool, id: &str) {
        sqlx::query("INSERT INTO nodes (id, title, created_at, updated_at) VALUES (?, ?, 0, 0)")
            .bind(id)
            .bind(id)
            .execute(pool)
            .await
            .expect("insert node");
    }

    fn edge(id: &str, source: &str, target: &str, link_type: &str, created_at: i64) -> Edge {
        Edge {
            id: id.to_string(),
            source_node_id: source.to_string(),
            target_node_id: target.to_string(),
            label: None,
            link_type: link_type.to_string(),
            weight: 1.0,
            color: None,
            storyline_id: None,
            created_at,
            directed: true,
        }
    }

    #[tokio::test]
    async fn a_node_of_the_former_comment_type_becomes_a_dashed_note_with_its_text_kept() {
        let pool = memory_pool().await;
        run_migrations(&pool).await.expect("migrations");
        sqlx::query("INSERT INTO nodes (id, title, markdown_content, node_type, created_at, updated_at) VALUES ('r1', 'R1', 'Risk text', 'comment', 0, 0)")
            .execute(&pool)
            .await
            .expect("insert comment");
        run_migrations(&pool).await.expect("upgrade");
        let (node_type, border, content): (String, Option<String>, Option<String>) =
            sqlx::query_as(
                "SELECT node_type, border_style, markdown_content FROM nodes WHERE id = 'r1'",
            )
            .fetch_one(&pool)
            .await
            .expect("node");
        assert_eq!(node_type, "note");
        assert_eq!(border.as_deref(), Some("dashed"));
        assert_eq!(content.as_deref(), Some("Risk text"));
    }

    #[tokio::test]
    async fn run_migrations_is_idempotent() {
        let pool = memory_pool().await;
        run_migrations(&pool).await.expect("first run");
        run_migrations(&pool).await.expect("second run");
    }

    /// A fresh database and an upgraded one must agree on the schema.
    ///
    /// 001 creates the 3-column unique constraint, so
    /// `edges_matches_current_schema` short-circuits 008 on a fresh install
    /// and the edges table keeps 001's bare `storyline_id TEXT`: no foreign key
    /// and no `idx_edges_storyline`. An upgraded database runs 008 and gets
    /// both. `run_migrations_is_idempotent` cannot see this because it only
    /// runs the fresh path twice.
    #[tokio::test]
    async fn a_fresh_database_has_the_same_edges_schema_as_an_upgraded_one() {
        let fresh = memory_pool().await;
        run_migrations(&fresh).await.expect("fresh migrations");

        let fresh_sql: String =
            sqlx::query_scalar("SELECT sql FROM sqlite_master WHERE type='table' AND name='edges'")
                .fetch_one(&fresh)
                .await
                .expect("edges table exists");

        assert!(
            fresh_sql.contains("REFERENCES storylines"),
            "a fresh edges table has no storyline foreign key:\n{}",
            fresh_sql
        );

        let indexes: Vec<String> = sqlx::query_scalar(
            "SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='edges'",
        )
        .fetch_all(&fresh)
        .await
        .expect("indexes readable");

        assert!(
            indexes.iter().any(|i| i == "idx_edges_storyline"),
            "a fresh database is missing idx_edges_storyline, so storyline-filtered \
             edge queries scan the table. Indexes present: {:?}",
            indexes
        );
    }

    /// Deleting a storyline must not leave edges pointing at it. SQLite
    /// enforces foreign keys per connection and defaults to off, so a
    /// declared `ON DELETE SET NULL` proves nothing on its own.
    /// Requiring the foreign key means 008 now runs against databases that
    /// previously skipped it, rebuilding their edges table. Every existing
    /// edge must survive that rebuild.
    #[tokio::test]
    async fn upgrading_a_fresh_shaped_database_keeps_its_edges() {
        let pool = memory_pool().await;

        // A database as 001 alone left it: the 3-column constraint present,
        // the storyline foreign key absent
        sqlx::query(include_str!("../../migrations/001_init.sql"))
            .execute(&pool)
            .await
            .expect("001 applied");
        sqlx::query(include_str!("../../migrations/002_storylines.sql"))
            .execute(&pool)
            .await
            .expect("002 applied");
        for id in ["n1", "n2"] {
            sqlx::query(
                "INSERT INTO nodes (id, title, created_at, updated_at) VALUES (?, 'n', 0, 0)",
            )
            .bind(id)
            .execute(&pool)
            .await
            .expect("node inserted");
        }
        sqlx::query(
            "INSERT INTO edges (id, source_node_id, target_node_id, label, link_type, storyline_id, created_at)
             VALUES ('e1', 'n1', 'n2', 'supports because', 'supports', NULL, 42)",
        )
        .execute(&pool)
        .await
        .expect("edge inserted");

        assert!(
            !edges_matches_current_schema(&pool).await.unwrap(),
            "this fixture is meant to need the upgrade"
        );

        run_migrations(&pool).await.expect("migrations");

        let (label, link_type, created_at): (String, String, i64) =
            sqlx::query_as("SELECT label, link_type, created_at FROM edges WHERE id = 'e1'")
                .fetch_one(&pool)
                .await
                .expect("the edge survived the rebuild");

        assert_eq!(label, "supports because");
        assert_eq!(link_type, "supports");
        assert_eq!(created_at, 42);
    }

    /// A database 001 created had no foreign key on `edges.storyline_id`, so
    /// deleting a storyline left its edges naming it. Copying such an edge
    /// into 008's table failed the new foreign key, which rolled back the
    /// migration and stopped Nodus and the sync agent from starting. An edge
    /// to a node deleted while foreign keys were off fails the same way; it
    /// is dropped, as ON DELETE CASCADE would have dropped it.
    #[tokio::test]
    async fn upgrading_keeps_an_edge_whose_storyline_was_deleted() {
        let pool = memory_pool().await;
        for migration in [
            include_str!("../../migrations/001_init.sql"),
            include_str!("../../migrations/002_storylines.sql"),
        ] {
            sqlx::query(migration)
                .execute(&pool)
                .await
                .expect("applied");
        }
        for statement in [
            "INSERT INTO nodes (id, title, created_at, updated_at) VALUES ('n1', 'n', 0, 0), ('n2', 'n', 0, 0)",
            "INSERT INTO storylines (id, title, created_at, updated_at) VALUES ('kept', 'k', 0, 0), ('gone', 'g', 0, 0)",
            "INSERT INTO edges (id, source_node_id, target_node_id, link_type, storyline_id, created_at)
             VALUES ('e-kept', 'n1', 'n2', 'related', 'kept', 0), ('e-gone', 'n2', 'n1', 'related', 'gone', 0)",
            "DELETE FROM storylines WHERE id = 'gone'",
            // An edge whose node was deleted while foreign keys were off
            "PRAGMA foreign_keys = OFF",
            "INSERT INTO edges (id, source_node_id, target_node_id, link_type, created_at)
             VALUES ('e-orphan', 'n1', 'missing', 'related', 0)",
            "PRAGMA foreign_keys = ON",
        ] {
            sqlx::query(statement).execute(&pool).await.expect(statement);
        }

        run_migrations(&pool).await.expect("migrations");

        let edges: Vec<(String, Option<String>)> =
            sqlx::query_as("SELECT id, storyline_id FROM edges ORDER BY id")
                .fetch_all(&pool)
                .await
                .expect("edges");
        assert_eq!(
            edges,
            [
                ("e-gone".to_string(), None),
                ("e-kept".to_string(), Some("kept".to_string()))
            ]
        );
    }

    #[tokio::test]
    async fn deleting_a_storyline_clears_the_edges_that_referenced_it() {
        let pool = memory_pool().await;
        run_migrations(&pool).await.expect("migrations");

        sqlx::query("INSERT INTO storylines (id, title, created_at, updated_at) VALUES ('s1', 'Argument', 0, 0)")
            .execute(&pool)
            .await
            .expect("storyline inserted");
        for id in ["n1", "n2"] {
            sqlx::query(
                "INSERT INTO nodes (id, title, created_at, updated_at) VALUES (?, 'n', 0, 0)",
            )
            .bind(id)
            .execute(&pool)
            .await
            .expect("node inserted");
        }
        sqlx::query(
            "INSERT INTO edges (id, source_node_id, target_node_id, storyline_id, created_at)
             VALUES ('e1', 'n1', 'n2', 's1', 0)",
        )
        .execute(&pool)
        .await
        .expect("edge inserted");

        sqlx::query("DELETE FROM storylines WHERE id = 's1'")
            .execute(&pool)
            .await
            .expect("storyline deleted");

        let dangling: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM edges WHERE storyline_id IS NOT NULL
             AND storyline_id NOT IN (SELECT id FROM storylines)",
        )
        .fetch_one(&pool)
        .await
        .expect("count readable");

        assert_eq!(
            dangling, 0,
            "an edge still points at the deleted storyline, so storyline-filtered \
             queries return edges whose storyline is gone"
        );
    }

    #[tokio::test]
    async fn migration_008_upgrades_legacy_edges_table() {
        let pool = memory_pool().await;

        // Simulate a database created before the 3-column unique constraint:
        // a nodes table with the columns 001's indexes reference, plus an
        // edges table with the old 2-column constraint.
        sqlx::query(
            "CREATE TABLE nodes (id TEXT PRIMARY KEY, title TEXT NOT NULL,
             file_path TEXT UNIQUE, node_type TEXT NOT NULL DEFAULT 'note',
             workspace_id TEXT, deleted_at INTEGER,
             created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)",
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query(
            "CREATE TABLE edges (
                id TEXT PRIMARY KEY,
                source_node_id TEXT NOT NULL,
                target_node_id TEXT NOT NULL,
                label TEXT,
                link_type TEXT NOT NULL DEFAULT 'related',
                weight REAL NOT NULL DEFAULT 1.0,
                created_at INTEGER NOT NULL,
                UNIQUE(source_node_id, target_node_id)
            )",
        )
        .execute(&pool)
        .await
        .unwrap();
        insert_node(&pool, "a").await;
        insert_node(&pool, "b").await;
        sqlx::query(
            "INSERT INTO edges (id, source_node_id, target_node_id, link_type, created_at)
             VALUES ('e1', 'a', 'b', 'related', 1)",
        )
        .execute(&pool)
        .await
        .unwrap();

        run_migrations(&pool)
            .await
            .expect("migrations on legacy schema");

        // The legacy row survived the table rebuild
        let all = edges::get_all(&pool).await.unwrap();
        assert_eq!(all.len(), 1, "legacy edge must survive migration");

        // A second link_type between the same pair is now allowed
        edges::create(&pool, &edge("e2", "a", "b", "cites", 2))
            .await
            .expect("second link_type between same node pair must be allowed");

        // A duplicate of the same link_type is still rejected
        assert!(
            edges::create(&pool, &edge("e3", "a", "b", "cites", 3))
                .await
                .is_err(),
            "same link_type between same pair must still violate the constraint"
        );
    }

    /// Asking for a link that is stored returns the stored link instead of
    /// failing on the unique constraint (PRODUCT_DESIGN.md > Creating a link
    /// that already exists).
    #[tokio::test]
    async fn create_or_get_returns_the_stored_edge_for_an_existing_link() {
        let pool = memory_pool().await;
        run_migrations(&pool).await.unwrap();
        insert_node(&pool, "a").await;
        insert_node(&pool, "b").await;

        let mut first = edge("e1", "a", "b", "related", 1);
        first.label = Some("kept".to_string());
        let stored = edges::create_or_get(&pool, &first)
            .await
            .expect("first create");
        assert_eq!(stored.id, "e1");

        let again = edges::create_or_get(&pool, &edge("e2", "a", "b", "related", 2))
            .await
            .expect("an existing link is not an error");
        assert_eq!(again.id, "e1", "the stored edge is returned");
        assert_eq!(
            again.label.as_deref(),
            Some("kept"),
            "the stored edge is not overwritten"
        );
        assert_eq!(edges::get_all(&pool).await.unwrap().len(), 1);

        let other_type = edges::create_or_get(&pool, &edge("e3", "a", "b", "cites", 3))
            .await
            .unwrap();
        assert_eq!(other_type.id, "e3", "another link type is a new edge");
        let reverse = edges::create_or_get(&pool, &edge("e4", "b", "a", "related", 4))
            .await
            .unwrap();
        assert_eq!(reverse.id, "e4", "the other direction is a new edge");
    }

    #[tokio::test]
    async fn deduplicate_preserves_distinct_link_types() {
        let pool = memory_pool().await;
        run_migrations(&pool).await.unwrap();
        insert_node(&pool, "a").await;
        insert_node(&pool, "b").await;

        edges::create(&pool, &edge("e1", "a", "b", "related", 1))
            .await
            .unwrap();
        edges::create(&pool, &edge("e2", "a", "b", "cites", 2))
            .await
            .unwrap();
        edges::create(&pool, &edge("e3", "a", "b", "supports", 3))
            .await
            .unwrap();

        let removed = edges::deduplicate(&pool).await.unwrap();
        assert_eq!(removed, 0, "distinct link_types are not duplicates");
        assert_eq!(edges::get_all(&pool).await.unwrap().len(), 3);
    }

    #[tokio::test]
    async fn storyline_reorder_persists_user_order() {
        let pool = memory_pool().await;
        run_migrations(&pool).await.unwrap();
        for (id, created) in [("s1", 1), ("s2", 2), ("s3", 3)] {
            let storyline = storylines::Storyline {
                id: id.into(),
                title: id.into(),
                description: None,
                color: None,
                workspace_id: None,
                created_at: created,
                updated_at: created,
            };
            storylines::create(&pool, &storyline).await.unwrap();
        }

        // Default order follows creation
        let before: Vec<String> = storylines::get_by_workspace(&pool, None)
            .await
            .unwrap()
            .into_iter()
            .map(|s| s.id)
            .collect();
        assert_eq!(before, ["s1", "s2", "s3"]);

        storylines::reorder(&pool, &["s3".into(), "s1".into(), "s2".into()])
            .await
            .unwrap();

        let after: Vec<String> = storylines::get_by_workspace(&pool, None)
            .await
            .unwrap()
            .into_iter()
            .map(|s| s.id)
            .collect();
        assert_eq!(after, ["s3", "s1", "s2"]);
    }

    #[tokio::test]
    async fn storyline_add_node_inserts_at_position() {
        let pool = memory_pool().await;
        run_migrations(&pool).await.unwrap();
        for id in ["n1", "n2", "n3", "n4"] {
            insert_node(&pool, id).await;
        }
        let storyline = storylines::Storyline {
            id: "s1".into(),
            title: "s1".into(),
            description: None,
            color: None,
            workspace_id: None,
            created_at: 0,
            updated_at: 0,
        };
        storylines::create(&pool, &storyline).await.unwrap();

        for id in ["n1", "n2", "n3"] {
            storylines::add_node(&pool, "s1", id, None).await.unwrap();
        }

        // Inserting at the front must shift n1..n3 without violating
        // UNIQUE(storyline_id, sequence_order)
        let inserted = storylines::add_node(&pool, "s1", "n4", Some(0))
            .await
            .expect("positional insert must not violate the unique constraint");
        assert_eq!(inserted.sequence_order, 0);

        let ordered: Vec<String> = storylines::get_nodes_with_data(&pool, "s1")
            .await
            .unwrap()
            .into_iter()
            .map(|n| n.id)
            .collect();
        assert_eq!(ordered, ["n4", "n1", "n2", "n3"]);
    }

    #[tokio::test]
    async fn storyline_add_node_duplicate_returns_existing_without_reordering() {
        let pool = memory_pool().await;
        run_migrations(&pool).await.unwrap();
        insert_node(&pool, "n1").await;
        insert_node(&pool, "n2").await;
        let storyline = storylines::Storyline {
            id: "s1".into(),
            title: "s1".into(),
            description: None,
            color: None,
            workspace_id: None,
            created_at: 0,
            updated_at: 0,
        };
        storylines::create(&pool, &storyline).await.unwrap();
        storylines::add_node(&pool, "s1", "n1", None).await.unwrap();
        storylines::add_node(&pool, "s1", "n2", None).await.unwrap();

        // Re-adding n1 at any position must return the existing membership
        // and leave the ordering untouched
        let existing = storylines::add_node(&pool, "s1", "n1", Some(0))
            .await
            .expect("duplicate add must not fail");
        assert_eq!(existing.sequence_order, 0);

        let ordered: Vec<String> = storylines::get_nodes_with_data(&pool, "s1")
            .await
            .unwrap()
            .into_iter()
            .map(|n| n.id)
            .collect();
        assert_eq!(ordered, ["n1", "n2"]);
    }

    #[tokio::test]
    async fn create_many_edges_rolls_back_on_error() {
        let pool = memory_pool().await;
        run_migrations(&pool).await.unwrap();
        insert_node(&pool, "a").await;
        insert_node(&pool, "b").await;

        let batch = vec![
            edge("e1", "a", "b", "related", 1),
            edge("e2", "a", "b", "cites", 2),
            // Violates UNIQUE(source, target, link_type) against e1
            edge("e3", "a", "b", "related", 3),
        ];
        assert!(edges::create_many(&pool, &batch).await.is_err());
        assert_eq!(
            edges::get_all(&pool).await.unwrap().len(),
            0,
            "failed batch insert must not leave partial data"
        );
    }

    #[tokio::test]
    async fn create_many_nodes_rolls_back_on_error() {
        let pool = memory_pool().await;
        run_migrations(&pool).await.unwrap();

        let node = |id: &str| nodes::Node {
            id: id.to_string(),
            title: id.to_string(),
            file_path: None,
            markdown_content: None,
            node_type: "note".into(),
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
            workspace_id: None,
            checksum: None,
            created_at: 0,
            updated_at: 0,
            deleted_at: None,
        };
        let batch = vec![node("a"), node("b"), node("a")];
        assert!(nodes::create_many(&pool, &batch).await.is_err());
        assert_eq!(
            nodes::get_all(&pool).await.unwrap().len(),
            0,
            "failed batch insert must not leave partial data"
        );
    }

    #[tokio::test]
    async fn get_by_workspace_excludes_edges_of_trashed_nodes() {
        let pool = memory_pool().await;
        run_migrations(&pool).await.unwrap();
        insert_node(&pool, "a").await;
        insert_node(&pool, "b").await;
        edges::create(&pool, &edge("e1", "a", "b", "wikilink", 1))
            .await
            .unwrap();

        assert_eq!(edges::get_by_workspace(&pool, None).await.unwrap().len(), 1);

        nodes::soft_delete(&pool, "b").await.unwrap();

        assert!(
            edges::get_by_workspace(&pool, None)
                .await
                .unwrap()
                .is_empty(),
            "edges of soft-deleted nodes must not be returned"
        );
    }

    #[tokio::test]
    async fn cleanup_orphans_removes_edges_of_trashed_nodes() {
        let pool = memory_pool().await;
        run_migrations(&pool).await.unwrap();
        insert_node(&pool, "a").await;
        insert_node(&pool, "b").await;
        insert_node(&pool, "c").await;
        edges::create(&pool, &edge("e1", "a", "b", "wikilink", 1))
            .await
            .unwrap();
        edges::create(&pool, &edge("e2", "a", "c", "related", 2))
            .await
            .unwrap();

        nodes::soft_delete(&pool, "b").await.unwrap();

        let removed = edges::cleanup_orphans(&pool).await.unwrap();
        assert_eq!(removed, 1, "only the edge to the trashed node is removed");

        let remaining = edges::get_all(&pool).await.unwrap();
        assert_eq!(remaining.len(), 1);
        assert_eq!(remaining[0].id, "e2");
    }
}
