//! Merging a peer's changes
//! (docs/content/PRODUCT_DESIGN.md > Sync between computers over SSH).
//!
//! Per column, the entry with the later clock wins, the device id deciding
//! between equal clocks, so both computers choose the same value. A row is
//! deleted when its tombstone is later than every other entry of it. Everything
//! a batch changes is applied in one transaction: a failure leaves the
//! database, and how far the peer's changes were applied, as they were.

use super::changes::{entries_of, values_of};
use super::schema::{synced_table, SyncedTable, NEXT_CLOCK, ROW, SYNCED_TABLES, TOMBSTONE};
use super::{Batch, Entry, RowChange, SyncError};
use crate::database::{node_history, DbPool};
use serde_json::{Map, Value};
use sqlx::{AssertSqlSafe, SqliteConnection};
use std::collections::BTreeMap;

type Values = Map<String, Value>;
type Stamp = (i64, String);

/// Apply `batch`, received from `peer`. Returns the number of rows whose local
/// state changed.
pub async fn apply(pool: &DbPool, peer: &str, batch: &Batch) -> Result<usize, SyncError> {
    if let Some(row) = batch.rows.iter().find(|r| synced_table(&r.table).is_none()) {
        return Err(SyncError::Protocol(format!(
            "{} is not a synced table",
            row.table
        )));
    }
    let mut tx = pool.begin().await?;
    // Rows arrive parents first, but a parent deleted here may still be
    // referenced; references are settled before the commit
    sqlx::query("PRAGMA defer_foreign_keys = ON")
        .execute(&mut *tx)
        .await?;
    let newest = batch
        .rows
        .iter()
        .flat_map(|r| r.entries.iter().map(|e| e.clock))
        .max()
        .unwrap_or(0);
    // Receiving a change raises the local clock to at least its clock, so a
    // later local change is later than everything seen
    sqlx::query("UPDATE sync_state SET clock = max(clock, ?), seq = seq + 1, applying = 1")
        .bind(newest)
        .execute(&mut *tx)
        .await?;
    let seq: i64 = sqlx::query_scalar("SELECT seq FROM sync_state")
        .fetch_one(&mut *tx)
        .await?;

    let mut changed = 0;
    let mut positions = Vec::new();
    for table in SYNCED_TABLES {
        // Rows this database has go first: one that moves off a unique key
        // frees it before a new row claims it
        let mut present = Vec::new();
        let mut new = Vec::new();
        for row in batch.rows.iter().filter(|r| r.table == table.name) {
            if values_of(&mut tx, table.name, &row.id).await?.is_some() {
                present.push(row);
            } else {
                new.push(row);
            }
        }
        for row in present.into_iter().chain(new) {
            if apply_row(&mut tx, table, row, seq, &mut positions).await? {
                changed += 1;
            }
        }
    }
    place_storyline_nodes(&mut tx, positions).await?;
    settle_references(&mut tx).await?;

    sqlx::query("UPDATE sync_state SET applying = 0")
        .execute(&mut *tx)
        .await?;
    sqlx::query(
        "INSERT INTO sync_peers (device, applied_seq) VALUES (?, ?) \
         ON CONFLICT (device) DO UPDATE SET applied_seq = max(applied_seq, excluded.applied_seq)",
    )
    .bind(peer)
    .bind(batch.up_to)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(changed)
}

fn stamps(entries: &[Entry]) -> BTreeMap<String, Stamp> {
    entries
        .iter()
        .map(|e| (e.col.clone(), (e.clock, e.device.clone())))
        .collect()
}

/// A column's clock: the later of its own entry and the row's.
fn column_stamp(entries: &BTreeMap<String, Stamp>, col: &str) -> Option<Stamp> {
    entries.get(col).max(entries.get(ROW)).cloned()
}

/// Whether the row exists by these entries: some entry is later than the
/// tombstone.
fn alive(entries: &BTreeMap<String, Stamp>) -> bool {
    let latest = entries
        .iter()
        .filter(|(col, _)| col.as_str() != TOMBSTONE)
        .map(|(_, stamp)| stamp)
        .max();
    match (latest, entries.get(TOMBSTONE)) {
        (None, _) => false,
        (Some(_), None) => true,
        (Some(latest), Some(tombstone)) => latest > tombstone,
    }
}

/// Switch the triggers on for a change this computer decides itself, such as
/// deleting the losing row of a collision, so it is recorded and sent on.
async fn recording(tx: &mut SqliteConnection, on: bool) -> Result<(), SyncError> {
    sqlx::query("UPDATE sync_state SET applying = ?")
        .bind(if on { 0 } else { 1 })
        .execute(&mut *tx)
        .await?;
    Ok(())
}

/// Delete a row and record its tombstone, and the tombstones of the rows its
/// deletion cascades to.
async fn delete_recorded(
    tx: &mut SqliteConnection,
    table: &str,
    id: &str,
) -> Result<(), SyncError> {
    let spec = synced_table(table).ok_or_else(|| SyncError::Protocol(table.to_string()))?;
    recording(tx, true).await?;
    sqlx::query(AssertSqlSafe(format!(
        "DELETE FROM {} WHERE id = ?",
        spec.name
    )))
    .bind(id)
    .execute(&mut *tx)
    .await?;
    recording(tx, false).await
}

/// Record a tombstone for a row that does not exist here, so the computer that
/// has it deletes it.
async fn tombstone(tx: &mut SqliteConnection, table: &str, id: &str) -> Result<(), SyncError> {
    sqlx::query(AssertSqlSafe(format!("UPDATE sync_state SET {NEXT_CLOCK}")))
        .execute(&mut *tx)
        .await?;
    sqlx::query(
        "INSERT INTO sync_log (tbl, row_id, col, clock, device, seq) \
         SELECT ?, ?, ?, clock, device, seq FROM sync_state WHERE 1 \
         ON CONFLICT (tbl, row_id, col) DO UPDATE SET clock = excluded.clock, \
         device = excluded.device, seq = excluded.seq",
    )
    .bind(table)
    .bind(id)
    .bind(TOMBSTONE)
    .execute(&mut *tx)
    .await?;
    Ok(())
}

/// Store the merged entries; an entry replaces a stored one only when later.
async fn store_entries(
    tx: &mut SqliteConnection,
    table: &str,
    id: &str,
    entries: &BTreeMap<String, Stamp>,
    seq: i64,
) -> Result<(), SyncError> {
    for (col, (clock, device)) in entries {
        sqlx::query(
            "INSERT INTO sync_log (tbl, row_id, col, clock, device, seq) VALUES (?, ?, ?, ?, ?, ?) \
             ON CONFLICT (tbl, row_id, col) DO UPDATE SET clock = excluded.clock, \
             device = excluded.device, seq = excluded.seq \
             WHERE (excluded.clock, excluded.device) > (sync_log.clock, sync_log.device)",
        )
        .bind(table)
        .bind(id)
        .bind(col)
        .bind(clock)
        .bind(device)
        .bind(seq)
        .execute(&mut *tx)
        .await?;
    }
    Ok(())
}

fn bind_value<'q>(
    query: sqlx::query::Query<'q, sqlx::Sqlite, sqlx::sqlite::SqliteArguments>,
    value: &Value,
) -> sqlx::query::Query<'q, sqlx::Sqlite, sqlx::sqlite::SqliteArguments> {
    match value {
        Value::Null => query.bind(None::<String>),
        Value::Bool(b) => query.bind(i64::from(*b)),
        Value::Number(n) => match n.as_i64() {
            Some(i) => query.bind(i),
            None => query.bind(n.as_f64().unwrap_or(0.0)),
        },
        Value::String(s) => query.bind(s.clone()),
        other => query.bind(other.to_string()),
    }
}

/// A storyline entry whose position a batch set, placed once every entry of
/// the batch is in: positions are unique per storyline, and a reorder moves
/// several at once.
struct Position {
    storyline: String,
    target: i64,
    id: String,
}

/// Apply one row. Returns whether the local state changed.
async fn apply_row(
    tx: &mut SqliteConnection,
    table: &SyncedTable,
    row: &RowChange,
    seq: i64,
    positions: &mut Vec<Position>,
) -> Result<bool, SyncError> {
    let local = stamps(&entries_of(tx, table.name, &row.id).await?);
    let remote = stamps(&row.entries);
    let mut merged = local.clone();
    for (col, stamp) in &remote {
        if merged.get(col).is_none_or(|l| stamp > l) {
            merged.insert(col.clone(), stamp.clone());
        }
    }

    let current = values_of(tx, table.name, &row.id).await?;
    let mut data_changed = false;
    if alive(&merged) {
        match (&current, &row.values) {
            (None, Some(values)) => {
                data_changed = insert_row(tx, table, &row.id, values, positions).await?;
            }
            (Some(current), Some(values)) => {
                let winners: Vec<&str> = table
                    .columns
                    .iter()
                    .copied()
                    .filter(|c| column_stamp(&remote, c) > column_stamp(&local, c))
                    .filter(|c| values.get(*c) != current.get(*c))
                    .collect();
                if !winners.is_empty() {
                    update_row(tx, table, &row.id, &winners, current, values, positions).await?;
                    data_changed = true;
                }
            }
            // Alive here by a later local entry, or absent on both sides
            _ => {}
        }
    } else if current.is_some() {
        delete_recorded(tx, table.name, &row.id).await?;
        data_changed = true;
    }

    let entries_changed = merged != local;
    if entries_changed {
        store_entries(tx, table.name, &row.id, &merged, seq).await?;
    }
    Ok(data_changed || entries_changed)
}

/// Insert a received row. When it claims a unique key another row holds, the
/// row with the smaller id is kept. Returns whether the row was inserted.
async fn insert_row(
    tx: &mut SqliteConnection,
    table: &SyncedTable,
    id: &str,
    values: &Values,
    positions: &mut Vec<Position>,
) -> Result<bool, SyncError> {
    for other in collisions(tx, table, id, values).await? {
        if other.as_str() < id {
            tombstone(tx, table.name, id).await?;
            return Ok(false);
        }
        delete_recorded(tx, table.name, &other).await?;
    }

    let mut values = values.clone();
    defer_position(table, id, &mut values, positions);
    let columns = table.columns.join(", ");
    let marks = vec!["?"; table.columns.len()].join(", ");
    let sql = format!(
        "INSERT INTO {} (id, {columns}) VALUES (?, {marks})",
        table.name
    );
    let mut query = sqlx::query(AssertSqlSafe(sql)).bind(id.to_string());
    for column in table.columns {
        query = bind_value(query, values.get(*column).unwrap_or(&Value::Null));
    }
    query.execute(&mut *tx).await?;
    Ok(true)
}

/// Update the columns a received row wins. A node's title or text that is
/// replaced is kept in its history first. A unique-key collision is judged on
/// the row as the update leaves it: `values` for the columns it wins,
/// `current` for the others.
async fn update_row(
    tx: &mut SqliteConnection,
    table: &SyncedTable,
    id: &str,
    columns: &[&str],
    current: &Values,
    values: &Values,
    positions: &mut Vec<Position>,
) -> Result<(), SyncError> {
    if table.name == "nodes"
        && columns
            .iter()
            .any(|c| *c == "title" || *c == "markdown_content")
    {
        node_history::keep_replaced(
            tx,
            id,
            node_history::SOURCE_SYNC,
            chrono::Utc::now().timestamp(),
        )
        .await?;
    }
    let mut merged = current.clone();
    for column in columns {
        merged.insert(
            column.to_string(),
            values.get(*column).cloned().unwrap_or(Value::Null),
        );
    }
    for other in collisions(tx, table, id, &merged).await? {
        if other.as_str() < id {
            delete_recorded(tx, table.name, id).await?;
            return Ok(());
        }
        delete_recorded(tx, table.name, &other).await?;
    }

    if columns.contains(&"sequence_order") {
        defer_position(table, id, &mut merged, positions);
    }
    let set = columns
        .iter()
        .map(|c| format!("{c} = ?"))
        .collect::<Vec<_>>()
        .join(", ");
    let sql = format!("UPDATE {} SET {set} WHERE id = ?", table.name);
    let mut query = sqlx::query(AssertSqlSafe(sql));
    for column in columns {
        query = bind_value(query, merged.get(*column).unwrap_or(&Value::Null));
    }
    query.bind(id.to_string()).execute(&mut *tx).await?;
    Ok(())
}

/// Other rows holding a unique key that `values` claims. Every unique key of
/// a synced table is made of text columns.
async fn collisions(
    tx: &mut SqliteConnection,
    table: &SyncedTable,
    id: &str,
    values: &Values,
) -> Result<Vec<String>, SyncError> {
    let mut found = Vec::new();
    for key in table.uniques {
        let condition = key
            .iter()
            .map(|c| format!("{c} IS ?"))
            .collect::<Vec<_>>()
            .join(" AND ");
        let sql = format!(
            "SELECT id FROM {} WHERE {condition} AND id != ?",
            table.name
        );
        let mut query = sqlx::query_scalar::<_, String>(AssertSqlSafe(sql));
        for column in *key {
            query = query.bind(
                values
                    .get(*column)
                    .and_then(Value::as_str)
                    .map(str::to_string),
            );
        }
        found.extend(query.bind(id.to_string()).fetch_all(&mut *tx).await?);
    }
    Ok(found)
}

/// A storyline entry's received position is written as a temporary negative
/// one and placed after the batch (`place_storyline_nodes`).
fn defer_position(
    table: &SyncedTable,
    id: &str,
    values: &mut Values,
    positions: &mut Vec<Position>,
) {
    if table.name != "storyline_nodes" {
        return;
    }
    let (Some(Value::String(storyline)), Some(target)) = (
        values.get("storyline_id").cloned(),
        values.get("sequence_order").and_then(Value::as_i64),
    ) else {
        return;
    };
    let temporary = -1 - positions.len() as i64;
    values.insert("sequence_order".into(), Value::from(temporary));
    positions.push(Position {
        storyline,
        target,
        id: id.to_string(),
    });
}

/// Put each received storyline entry at its position. When another entry holds
/// it, the one with the smaller id keeps it and the other moves to the end, a
/// change recorded and sent on, so both computers end in the same order.
async fn place_storyline_nodes(
    tx: &mut SqliteConnection,
    mut positions: Vec<Position>,
) -> Result<(), SyncError> {
    positions.sort_by(|a, b| (&a.storyline, a.target, &a.id).cmp(&(&b.storyline, b.target, &b.id)));
    for position in positions {
        let exists: Option<String> =
            sqlx::query_scalar("SELECT id FROM storyline_nodes WHERE id = ?")
                .bind(&position.id)
                .fetch_optional(&mut *tx)
                .await?;
        if exists.is_none() {
            continue;
        }
        let occupant: Option<String> = sqlx::query_scalar(
            "SELECT id FROM storyline_nodes WHERE storyline_id = ? AND sequence_order = ?",
        )
        .bind(&position.storyline)
        .bind(position.target)
        .fetch_optional(&mut *tx)
        .await?;
        match occupant {
            Some(other) if other == position.id => {}
            Some(other) if other < position.id => {
                move_to_end(tx, &position.storyline, &position.id).await?;
            }
            Some(other) => {
                move_to_end(tx, &position.storyline, &other).await?;
                set_position(tx, &position.id, position.target).await?;
            }
            None => set_position(tx, &position.id, position.target).await?,
        }
    }
    Ok(())
}

async fn set_position(tx: &mut SqliteConnection, id: &str, position: i64) -> Result<(), SyncError> {
    sqlx::query("UPDATE storyline_nodes SET sequence_order = ? WHERE id = ?")
        .bind(position)
        .bind(id)
        .execute(&mut *tx)
        .await?;
    Ok(())
}

async fn move_to_end(
    tx: &mut SqliteConnection,
    storyline: &str,
    id: &str,
) -> Result<(), SyncError> {
    recording(tx, true).await?;
    sqlx::query(
        "UPDATE storyline_nodes SET sequence_order = \
         (SELECT max(0, coalesce(max(sequence_order), -1) + 1) FROM storyline_nodes WHERE storyline_id = ?) \
         WHERE id = ?",
    )
    .bind(storyline)
    .bind(id)
    .execute(&mut *tx)
    .await?;
    recording(tx, false).await
}

/// Settle rows whose parent is gone, as the foreign key would on deletion: a
/// cascading key deletes the row, a key set to null is set to null. Either is
/// recorded and sent on.
async fn settle_references(tx: &mut SqliteConnection) -> Result<(), SyncError> {
    // A cascade can leave a further row without its parent; the depth of the
    // schema bounds the rounds
    for _ in 0..8 {
        let violations: Vec<(String, Option<i64>, String, i64)> =
            sqlx::query_as("PRAGMA foreign_key_check")
                .fetch_all(&mut *tx)
                .await?;
        if violations.is_empty() {
            return Ok(());
        }
        for (table, rowid, _parent, key) in violations {
            let (Some(spec), Some(rowid)) = (synced_table(&table), rowid) else {
                continue;
            };
            let (from, on_delete): (String, String) = sqlx::query_as(
                "SELECT \"from\", on_delete FROM pragma_foreign_key_list(?) WHERE id = ?",
            )
            .bind(spec.name)
            .bind(key)
            .fetch_one(&mut *tx)
            .await?;
            let Some(id) = sqlx::query_scalar::<_, String>(AssertSqlSafe(format!(
                "SELECT id FROM {} WHERE rowid = ?",
                spec.name
            )))
            .bind(rowid)
            .fetch_optional(&mut *tx)
            .await?
            else {
                continue;
            };
            if on_delete == "SET NULL" && spec.columns.contains(&from.as_str()) {
                recording(tx, true).await?;
                sqlx::query(AssertSqlSafe(format!(
                    "UPDATE {} SET {from} = NULL WHERE id = ?",
                    spec.name
                )))
                .bind(&id)
                .execute(&mut *tx)
                .await?;
                recording(tx, false).await?;
            } else {
                delete_recorded(tx, spec.name, &id).await?;
            }
        }
    }
    Err(SyncError::Refused(
        "Rows that refer to deleted rows could not be settled".into(),
    ))
}
