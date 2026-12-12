//! What is synced, and the triggers that record changes to it
//! (docs/content/PRODUCT_DESIGN.md > Sync between computers over SSH).
//!
//! The triggers are generated from [`SYNCED_TABLES`] and recreated at every
//! start, so they always match the list. Every writer - the editor, the agent,
//! the MCP server, undo, the vault watcher - is recorded without calling
//! anything.

use crate::database::{DatabaseError, DbPool};
use sha2::{Digest, Sha256};
// Every SQL string built here is made of the constant table and column names
// in SYNCED_TABLES; no value from outside reaches it
use sqlx::AssertSqlSafe;

/// A synced table. Every synced table has a TEXT `id` primary key.
pub struct SyncedTable {
    pub name: &'static str,
    /// The columns a sync carries, `id` excluded.
    pub columns: &'static [&'static str],
    /// Unique keys besides `id`: two rows that claim one keep the smaller id.
    pub uniques: &'static [&'static [&'static str]],
}

/// In the order a sync applies them, parents before children.
pub const SYNCED_TABLES: &[SyncedTable] = &[
    SyncedTable {
        name: "workspaces",
        columns: &["name", "color", "created_at", "updated_at"],
        uniques: &[],
    },
    SyncedTable {
        name: "nodes",
        columns: &[
            "title",
            "markdown_content",
            "node_type",
            "canvas_x",
            "canvas_y",
            "width",
            "height",
            "z_index",
            "color_theme",
            "is_collapsed",
            "tags",
            "workspace_id",
            "created_at",
            "updated_at",
            "deleted_at",
            "is_pinned",
            "border_style",
        ],
        uniques: &[],
    },
    SyncedTable {
        name: "storylines",
        columns: &[
            "title",
            "description",
            "workspace_id",
            "created_at",
            "updated_at",
            "color",
            "sort_order",
        ],
        uniques: &[],
    },
    SyncedTable {
        name: "edges",
        columns: &[
            "source_node_id",
            "target_node_id",
            "label",
            "link_type",
            "weight",
            "color",
            "storyline_id",
            "created_at",
            "directed",
        ],
        uniques: &[&["source_node_id", "target_node_id", "link_type"]],
    },
    SyncedTable {
        name: "storyline_nodes",
        columns: &["storyline_id", "node_id", "sequence_order"],
        // (storyline_id, sequence_order) is unique too; a position collision
        // moves a row rather than deleting it (apply.rs)
        uniques: &[&["storyline_id", "node_id"]],
    },
];

/// Entry key for an inserted row.
pub const ROW: &str = "*";
/// Entry key for a deleted row.
pub const TOMBSTONE: &str = "-";

/// The table named `name`, if it is synced.
pub fn synced_table(name: &str) -> Option<&'static SyncedTable> {
    SYNCED_TABLES.iter().find(|t| t.name == name)
}

/// What the two sides of a sync must agree on: the synced tables and columns.
/// Two versions of Nodus with the same fingerprint can sync.
pub fn fingerprint() -> String {
    let mut hasher = Sha256::new();
    for table in SYNCED_TABLES {
        hasher.update(table.name.as_bytes());
        hasher.update(b"(");
        hasher.update(table.columns.join(",").as_bytes());
        hasher.update(b")");
    }
    hex::encode(&hasher.finalize()[..8])
}

/// The clock a local change takes: the later of the wall time and the last
/// clock plus one. Wall time in milliseconds shifted left 16 bits leaves a
/// counter for changes within one millisecond.
pub(crate) const NEXT_CLOCK: &str =
    "clock = max(clock + 1, CAST(unixepoch('subsec') * 1000 AS INTEGER) * 65536), seq = seq + 1";

fn log_entry(table: &str, col: &str, guard: &str) -> String {
    format!(
        "INSERT INTO sync_log (tbl, row_id, col, clock, device, seq) \
         SELECT '{table}', {row}.id, '{col}', clock, device, seq FROM sync_state WHERE {guard} \
         ON CONFLICT (tbl, row_id, col) DO UPDATE SET clock = excluded.clock, \
         device = excluded.device, seq = excluded.seq;",
        row = if col == TOMBSTONE { "OLD" } else { "NEW" },
    )
}

/// The three triggers of one table.
pub fn triggers(table: &SyncedTable) -> Vec<String> {
    let t = table.name;
    let recording = "(SELECT applying FROM sync_state) = 0";
    let changed = table
        .columns
        .iter()
        .map(|c| format!("OLD.{c} IS NOT NEW.{c}"))
        .collect::<Vec<_>>()
        .join(" OR ");
    let column_entries = table
        .columns
        .iter()
        .map(|c| log_entry(t, c, &format!("OLD.{c} IS NOT NEW.{c}")))
        .collect::<Vec<_>>()
        .join("\n");
    vec![
        format!(
            "CREATE TRIGGER sync_{t}_insert AFTER INSERT ON {t} WHEN {recording} BEGIN \
             UPDATE sync_state SET {NEXT_CLOCK}; {} END",
            log_entry(t, ROW, "1")
        ),
        format!(
            "CREATE TRIGGER sync_{t}_update AFTER UPDATE ON {t} WHEN {recording} AND ({changed}) BEGIN \
             UPDATE sync_state SET {NEXT_CLOCK}; {column_entries} END"
        ),
        format!(
            "CREATE TRIGGER sync_{t}_delete AFTER DELETE ON {t} WHEN {recording} BEGIN \
             UPDATE sync_state SET {NEXT_CLOCK}; {} END",
            log_entry(t, TOMBSTONE, "1")
        ),
    ]
}

/// Recreate the triggers from [`SYNCED_TABLES`] over the tables migration 018
/// creates, and give every row without an entry a row entry, so the first sync carries
/// everything and a row written while no trigger existed is not left out.
pub async fn install(pool: &DbPool) -> Result<(), DatabaseError> {
    let mut tx = pool.begin().await?;
    for table in SYNCED_TABLES {
        for kind in ["insert", "update", "delete"] {
            sqlx::query(AssertSqlSafe(format!(
                "DROP TRIGGER IF EXISTS sync_{}_{kind}",
                table.name
            )))
            .execute(&mut *tx)
            .await?;
        }
        for trigger in triggers(table) {
            sqlx::query(AssertSqlSafe(trigger))
                .execute(&mut *tx)
                .await?;
        }
    }

    sqlx::query(AssertSqlSafe(format!("UPDATE sync_state SET {NEXT_CLOCK}")))
        .execute(&mut *tx)
        .await?;
    for table in SYNCED_TABLES {
        sqlx::query(AssertSqlSafe(format!(
            "INSERT INTO sync_log (tbl, row_id, col, clock, device, seq) \
             SELECT '{t}', t.id, '{ROW}', s.clock, s.device, s.seq FROM {t} t, sync_state s \
             WHERE NOT EXISTS (SELECT 1 FROM sync_log l WHERE l.tbl = '{t}' AND l.row_id = t.id)",
            t = table.name
        )))
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database;
    use sqlx::sqlite::SqlitePoolOptions;

    /// Columns of synced tables that each computer keeps for itself
    /// (PRODUCT_DESIGN.md > Sync between computers over SSH > What is synced).
    const LOCAL_COLUMNS: &[(&str, &str)] = &[
        ("workspaces", "vault_path"),
        ("workspaces", "sync_enabled"),
        ("nodes", "file_path"),
        ("nodes", "checksum"),
        ("nodes", "wikilink_synced_hash"),
    ];

    /// Columns whose foreign key points at a table that is not synced: the
    /// row they name would not exist on the other computer, so they stay local.
    async fn references_unsynced_table(pool: &DbPool, table: &str, column: &str) -> bool {
        let target: Option<String> = sqlx::query_scalar(
            "SELECT \"table\" FROM pragma_foreign_key_list(?) WHERE \"from\" = ?",
        )
        .bind(table)
        .bind(column)
        .fetch_optional(pool)
        .await
        .expect("foreign keys");
        target.is_some_and(|t| synced_table(&t).is_none())
    }

    async fn pool() -> DbPool {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        database::run_migrations(&pool).await.expect("migrations");
        pool
    }

    async fn entries(pool: &DbPool, table: &str, id: &str) -> Vec<(String, i64)> {
        sqlx::query_as("SELECT col, clock FROM sync_log WHERE tbl = ? AND row_id = ? ORDER BY col")
            .bind(table)
            .bind(id)
            .fetch_all(pool)
            .await
            .expect("entries")
    }

    async fn insert_node(pool: &DbPool, id: &str) {
        sqlx::query("INSERT INTO nodes (id, title, created_at, updated_at) VALUES (?, ?, 0, 0)")
            .bind(id)
            .bind(id)
            .execute(pool)
            .await
            .expect("insert node");
    }

    #[tokio::test]
    async fn every_column_of_a_synced_table_is_either_synced_or_kept_local() {
        // A column a later migration adds must be decided on: synced, or
        // kept on each computer. Left unclassified it would silently not sync.
        let pool = pool().await;
        for table in SYNCED_TABLES {
            let columns: Vec<String> = sqlx::query_scalar("SELECT name FROM pragma_table_info(?)")
                .bind(table.name)
                .fetch_all(&pool)
                .await
                .expect("columns");
            for column in columns {
                let synced = table.columns.contains(&column.as_str());
                let unsynced_reference =
                    references_unsynced_table(&pool, table.name, &column).await;
                assert!(
                    !(synced && unsynced_reference),
                    "{}.{column} is synced but refers to a table that is not",
                    table.name
                );
                let classified = column == "id"
                    || synced
                    || unsynced_reference
                    || LOCAL_COLUMNS.contains(&(table.name, column.as_str()));
                assert!(
                    classified,
                    "{}.{column} is neither synced nor local",
                    table.name
                );
            }
            for column in table.columns {
                assert!(
                    sqlx::query_scalar::<_, String>(
                        "SELECT name FROM pragma_table_info(?) WHERE name = ?"
                    )
                    .bind(table.name)
                    .bind(column)
                    .fetch_optional(&pool)
                    .await
                    .expect("column")
                    .is_some(),
                    "{}.{column} is synced but does not exist",
                    table.name
                );
            }
        }
    }

    #[tokio::test]
    async fn inserting_updating_and_deleting_a_row_are_recorded() {
        let pool = pool().await;
        insert_node(&pool, "n1").await;
        let inserted = entries(&pool, "nodes", "n1").await;
        assert_eq!(
            inserted.iter().map(|e| e.0.as_str()).collect::<Vec<_>>(),
            vec![ROW]
        );

        sqlx::query("UPDATE nodes SET title = 'renamed' WHERE id = 'n1'")
            .execute(&pool)
            .await
            .expect("update");
        let updated = entries(&pool, "nodes", "n1").await;
        let row_clock = updated.iter().find(|e| e.0 == ROW).expect("row").1;
        let title_clock = updated.iter().find(|e| e.0 == "title").expect("title").1;
        assert!(title_clock > row_clock);
        assert!(
            !updated.iter().any(|e| e.0 == "canvas_x"),
            "an unchanged column is not recorded"
        );

        sqlx::query("DELETE FROM nodes WHERE id = 'n1'")
            .execute(&pool)
            .await
            .expect("delete");
        assert!(entries(&pool, "nodes", "n1")
            .await
            .iter()
            .any(|e| e.0 == TOMBSTONE));
    }

    #[tokio::test]
    async fn a_row_deleted_by_a_cascade_is_recorded() {
        let pool = pool().await;
        insert_node(&pool, "a").await;
        insert_node(&pool, "b").await;
        sqlx::query("INSERT INTO edges (id, source_node_id, target_node_id, created_at) VALUES ('e', 'a', 'b', 0)")
            .execute(&pool)
            .await
            .expect("edge");
        sqlx::query("DELETE FROM nodes WHERE id = 'a'")
            .execute(&pool)
            .await
            .expect("delete");
        assert!(entries(&pool, "edges", "e")
            .await
            .iter()
            .any(|e| e.0 == TOMBSTONE));
    }

    #[tokio::test]
    async fn a_change_while_applying_is_not_recorded() {
        let pool = pool().await;
        sqlx::query("UPDATE sync_state SET applying = 1")
            .execute(&pool)
            .await
            .expect("applying");
        insert_node(&pool, "n1").await;
        assert!(entries(&pool, "nodes", "n1").await.is_empty());
    }

    #[tokio::test]
    async fn a_local_change_takes_a_later_clock_even_when_the_wall_clock_is_behind() {
        let pool = pool().await;
        let ahead: i64 = 4_000_000_000_000 * 65536;
        sqlx::query("UPDATE sync_state SET clock = ?")
            .bind(ahead)
            .execute(&pool)
            .await
            .expect("clock");
        insert_node(&pool, "n1").await;
        assert_eq!(entries(&pool, "nodes", "n1").await[0].1, ahead + 1);
    }

    #[tokio::test]
    async fn rows_written_before_the_log_existed_get_a_row_entry() {
        let pool = pool().await;
        sqlx::query("DROP TRIGGER sync_nodes_insert")
            .execute(&pool)
            .await
            .expect("drop");
        insert_node(&pool, "old").await;
        assert!(entries(&pool, "nodes", "old").await.is_empty());
        install(&pool).await.expect("install");
        assert_eq!(entries(&pool, "nodes", "old").await.len(), 1);
        // Installing again adds nothing
        install(&pool).await.expect("install again");
        assert_eq!(entries(&pool, "nodes", "old").await.len(), 1);
    }

    #[test]
    fn the_fingerprint_is_stable_and_short() {
        assert_eq!(fingerprint(), fingerprint());
        assert_eq!(fingerprint().len(), 16);
    }
}
