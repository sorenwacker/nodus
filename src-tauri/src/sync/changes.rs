//! Reading what changed since a peer last synced
//! (docs/content/PRODUCT_DESIGN.md > Sync between computers over SSH > Change log).

use super::schema::{synced_table, SYNCED_TABLES};
use super::{Batch, Entry, RowChange, SyncError};
use crate::database::DbPool;
use sqlx::{AssertSqlSafe, SqliteConnection};

/// This database's device id.
pub async fn device_id(pool: &DbPool) -> Result<String, SyncError> {
    Ok(sqlx::query_scalar("SELECT device FROM sync_state")
        .fetch_one(pool)
        .await?)
}

/// The highest sequence number of `peer` this database has applied, 0 when
/// it has never synced with it.
pub async fn applied_seq(pool: &DbPool, peer: &str) -> Result<i64, SyncError> {
    Ok(
        sqlx::query_scalar("SELECT applied_seq FROM sync_peers WHERE device = ?")
            .bind(peer)
            .fetch_optional(pool)
            .await?
            .unwrap_or(0),
    )
}

/// The entries of one row in the log.
pub(crate) async fn entries_of(
    conn: &mut SqliteConnection,
    table: &str,
    id: &str,
) -> Result<Vec<Entry>, SyncError> {
    let rows: Vec<(String, i64, String)> = sqlx::query_as(
        "SELECT col, clock, device FROM sync_log WHERE tbl = ? AND row_id = ? ORDER BY col",
    )
    .bind(table)
    .bind(id)
    .fetch_all(&mut *conn)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(col, clock, device)| Entry { col, clock, device })
        .collect())
}

/// The synced values of one row, `None` when the row does not exist.
pub(crate) async fn values_of(
    conn: &mut SqliteConnection,
    table: &str,
    id: &str,
) -> Result<Option<serde_json::Map<String, serde_json::Value>>, SyncError> {
    let Some(spec) = synced_table(table) else {
        return Err(SyncError::Protocol(format!(
            "{table} is not a synced table"
        )));
    };
    let pairs = spec
        .columns
        .iter()
        .map(|c| format!("'{c}', {c}"))
        .collect::<Vec<_>>()
        .join(", ");
    let json: Option<String> =
        // Table and column names come from SYNCED_TABLES, not from the caller
        sqlx::query_scalar(AssertSqlSafe(format!(
            "SELECT json_object({pairs}) FROM {} WHERE id = ?",
            spec.name
        )))
            .bind(id)
            .fetch_optional(&mut *conn)
            .await?;
    match json {
        None => Ok(None),
        Some(text) => match serde_json::from_str(&text) {
            Ok(serde_json::Value::Object(map)) => Ok(Some(map)),
            _ => Err(SyncError::Protocol(format!(
                "{table} {id} has no readable values"
            ))),
        },
    }
}

/// Every row with an entry newer than `since`, with all its entries and its
/// current values, parents before children. Read in one transaction, so the
/// sequence number returned covers exactly what was read. A row whose every
/// entry `peer` wrote is left out: `peer` holds those entries or later ones,
/// and sending them back would repeat every row it sent in its last sync.
pub async fn changes_since(pool: &DbPool, since: i64, peer: &str) -> Result<Batch, SyncError> {
    let mut tx = pool.begin().await?;
    let up_to: i64 = sqlx::query_scalar("SELECT seq FROM sync_state")
        .fetch_one(&mut *tx)
        .await?;
    let mut rows = Vec::new();
    for table in SYNCED_TABLES {
        let ids: Vec<String> = sqlx::query_scalar(
            "SELECT row_id FROM sync_log WHERE tbl = ? GROUP BY row_id \
             HAVING max(seq) > ? AND max(device <> ?) = 1 ORDER BY row_id",
        )
        .bind(table.name)
        .bind(since)
        .bind(peer)
        .fetch_all(&mut *tx)
        .await?;
        for id in ids {
            let entries = entries_of(&mut tx, table.name, &id).await?;
            let values = values_of(&mut tx, table.name, &id).await?;
            rows.push(RowChange {
                table: table.name.to_string(),
                id,
                entries,
                values,
            });
        }
    }
    tx.commit().await?;
    Ok(Batch { rows, up_to })
}
