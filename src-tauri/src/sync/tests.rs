//! Two (or three) databases syncing through an in-process pipe
//! (docs/content/PRODUCT_DESIGN.md > Sync between computers over SSH).

use super::apply::apply;
use super::changes::{applied_seq, device_id};
use super::session::{initiate, serve};
use super::{Batch, Entry, RowChange, SyncReport};
use crate::database::{self, DbPool};
use sqlx::sqlite::SqlitePoolOptions;

async fn computer() -> DbPool {
    let pool = SqlitePoolOptions::new()
        .max_connections(1)
        .connect("sqlite::memory:")
        .await
        .expect("pool");
    database::run_migrations(&pool).await.expect("migrations");
    pool
}

/// Sync `a` (initiating) with `b` (the agent). Each side owns its end of the
/// pipe and closes it when done, as a process exiting closes its pipes, so a
/// side that stops early ends the other instead of leaving it waiting.
async fn sync(a: &DbPool, b: &DbPool) -> Result<SyncReport, String> {
    let (a_end, b_end) = tokio::io::duplex(64 * 1024);
    let initiator = async move {
        let (mut read, mut write) = tokio::io::split(a_end);
        initiate(a, &mut read, &mut write).await
    };
    let agent = async move {
        let (mut read, mut write) = tokio::io::split(b_end);
        serve(b, &mut read, &mut write).await
    };
    let (report, _served) = tokio::join!(initiator, agent);
    report.map_err(|e| e.to_string())
}

/// Make the next change on `pool` take clock `at + 1`, ahead of the wall time,
/// so tests decide which change is later.
async fn clock(pool: &DbPool, at: i64) {
    sqlx::query("UPDATE sync_state SET clock = ?")
        .bind(at)
        .execute(pool)
        .await
        .expect("clock");
}

const T1: i64 = 300_000_000_000_000_000;
const T2: i64 = 300_000_000_000_001_000;

async fn exec(pool: &DbPool, sql: &'static str) {
    sqlx::query(sql).execute(pool).await.expect(sql);
}

async fn node(pool: &DbPool, id: &str, title: &str) {
    sqlx::query(
        "INSERT INTO nodes (id, title, markdown_content, created_at, updated_at) VALUES (?, ?, 'text', 0, 0)",
    )
    .bind(id)
    .bind(title)
    .execute(pool)
    .await
    .expect("node");
}

async fn title(pool: &DbPool, id: &str) -> Option<String> {
    sqlx::query_scalar("SELECT title FROM nodes WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await
        .expect("title")
}

async fn count(pool: &DbPool, sql: &'static str) -> i64 {
    sqlx::query_scalar(sql).fetch_one(pool).await.expect(sql)
}

#[tokio::test]
async fn a_node_made_on_either_computer_appears_on_both() {
    let (a, b) = (computer().await, computer().await);
    node(&a, "from-a", "A").await;
    node(&b, "from-b", "B").await;

    let report = sync(&a, &b).await.expect("sync");

    assert_eq!(title(&b, "from-a").await.as_deref(), Some("A"));
    assert_eq!(title(&a, "from-b").await.as_deref(), Some("B"));
    assert_eq!((report.received, report.sent), (1, 1));
}

#[tokio::test]
async fn a_sync_does_not_send_back_what_it_just_received() {
    let (a, b) = (computer().await, computer().await);
    node(&b, "n1", "one").await;
    node(&b, "n2", "two").await;
    let report = sync(&a, &b).await.expect("sync");
    assert_eq!((report.received, report.sent), (2, 0));
}

#[tokio::test]
async fn the_later_title_wins_on_both_and_the_replaced_one_is_kept_in_history() {
    let (a, b) = (computer().await, computer().await);
    node(&a, "n", "first").await;
    sync(&a, &b).await.expect("first sync");

    clock(&b, T1).await;
    exec(&b, "UPDATE nodes SET title = 'from b' WHERE id = 'n'").await;
    clock(&a, T2).await;
    exec(&a, "UPDATE nodes SET title = 'from a' WHERE id = 'n'").await;
    sync(&a, &b).await.expect("sync");

    assert_eq!(title(&a, "n").await.as_deref(), Some("from a"));
    assert_eq!(title(&b, "n").await.as_deref(), Some("from a"));
    let kept: Vec<(String, String)> =
        sqlx::query_as("SELECT title, source FROM node_history WHERE node_id = 'n'")
            .fetch_all(&b)
            .await
            .expect("history");
    assert!(
        kept.contains(&("from b".to_string(), "sync".to_string())),
        "{kept:?}"
    );
}

#[tokio::test]
async fn changes_to_different_columns_on_each_computer_are_both_kept() {
    let (a, b) = (computer().await, computer().await);
    node(&a, "n", "title").await;
    sync(&a, &b).await.expect("first sync");

    exec(&a, "UPDATE nodes SET canvas_x = 500.5 WHERE id = 'n'").await;
    exec(
        &b,
        "UPDATE nodes SET markdown_content = 'edited on b' WHERE id = 'n'",
    )
    .await;
    sync(&a, &b).await.expect("sync");

    for pool in [&a, &b] {
        let (x, content): (f64, String) =
            sqlx::query_as("SELECT canvas_x, markdown_content FROM nodes WHERE id = 'n'")
                .fetch_one(pool)
                .await
                .expect("node");
        assert_eq!(x, 500.5);
        assert_eq!(content, "edited on b");
    }
}

#[tokio::test]
async fn a_deletion_later_than_an_edit_deletes_the_row_on_both() {
    let (a, b) = (computer().await, computer().await);
    node(&a, "n", "title").await;
    sync(&a, &b).await.expect("first sync");

    clock(&b, T1).await;
    exec(&b, "UPDATE nodes SET title = 'edited' WHERE id = 'n'").await;
    clock(&a, T2).await;
    exec(&a, "DELETE FROM nodes WHERE id = 'n'").await;
    sync(&a, &b).await.expect("sync");

    assert_eq!(title(&a, "n").await, None);
    assert_eq!(title(&b, "n").await, None);
}

#[tokio::test]
async fn an_edit_later_than_a_deletion_brings_the_row_back() {
    let (a, b) = (computer().await, computer().await);
    node(&a, "n", "title").await;
    sync(&a, &b).await.expect("first sync");

    clock(&a, T1).await;
    exec(&a, "DELETE FROM nodes WHERE id = 'n'").await;
    clock(&b, T2).await;
    exec(&b, "UPDATE nodes SET title = 'edited after' WHERE id = 'n'").await;
    sync(&a, &b).await.expect("sync");

    assert_eq!(title(&a, "n").await.as_deref(), Some("edited after"));
    assert_eq!(title(&b, "n").await.as_deref(), Some("edited after"));
}

#[tokio::test]
async fn the_same_edge_drawn_on_both_computers_keeps_the_smaller_id_on_both() {
    let (a, b) = (computer().await, computer().await);
    node(&a, "x", "X").await;
    node(&a, "y", "Y").await;
    sync(&a, &b).await.expect("first sync");

    exec(&a, "INSERT INTO edges (id, source_node_id, target_node_id, link_type, created_at) VALUES ('edge-2', 'x', 'y', 'supports', 0)").await;
    exec(&b, "INSERT INTO edges (id, source_node_id, target_node_id, link_type, created_at) VALUES ('edge-1', 'x', 'y', 'supports', 0)").await;
    sync(&a, &b).await.expect("sync");
    sync(&a, &b).await.expect("second sync");

    for pool in [&a, &b] {
        let ids: Vec<String> = sqlx::query_scalar("SELECT id FROM edges ORDER BY id")
            .fetch_all(pool)
            .await
            .expect("edges");
        assert_eq!(ids, vec!["edge-1".to_string()]);
    }
}

async fn edges(pool: &DbPool) -> Vec<(String, String, String, Option<String>)> {
    sqlx::query_as("SELECT id, target_node_id, link_type, label FROM edges ORDER BY id")
        .fetch_all(pool)
        .await
        .expect("edges")
}

fn edge(
    id: &str,
    target: &str,
    link_type: &str,
    label: Option<&str>,
) -> (String, String, String, Option<String>) {
    (
        id.into(),
        target.into(),
        link_type.into(),
        label.map(Into::into),
    )
}

/// B moves e1 off (x, y, related) and draws e0 there; A edits e1's label.
/// Judged on A's values, e1 seemed to claim e0's key on B, and e0 seemed to
/// claim e1's on A, so the sync deleted one edge although none collided.
#[tokio::test]
async fn an_edge_edited_on_both_computers_is_judged_on_its_merged_key() {
    let (a, b) = (computer().await, computer().await);
    node(&a, "x", "X").await;
    node(&a, "y", "Y").await;
    exec(&a, "INSERT INTO edges (id, source_node_id, target_node_id, link_type, created_at) VALUES ('e1', 'x', 'y', 'related', 0)").await;
    sync(&a, &b).await.expect("first sync");

    clock(&b, T1).await;
    exec(
        &b,
        "UPDATE edges SET link_type = 'supports' WHERE id = 'e1'",
    )
    .await;
    exec(&b, "INSERT INTO edges (id, source_node_id, target_node_id, link_type, created_at) VALUES ('e0', 'x', 'y', 'related', 0)").await;
    clock(&a, T2).await;
    exec(&a, "UPDATE edges SET label = 'because' WHERE id = 'e1'").await;
    sync(&b, &a).await.expect("sync");

    let expected = vec![
        edge("e0", "y", "related", None),
        edge("e1", "y", "supports", Some("because")),
    ];
    assert_eq!(edges(&a).await, expected);
    assert_eq!(edges(&b).await, expected);
}

/// B points e1 at z, where e3 already has link type supports; A changes e1's
/// link type to supports. The merged key (x, z, supports) is e3's, so the
/// smaller id is kept. Judged on A's values, (x, y, supports), the collision
/// went unseen and the update failed on the unique index at every sync.
#[tokio::test]
async fn a_key_only_the_merge_produces_is_a_collision() {
    let (a, b) = (computer().await, computer().await);
    for id in ["x", "y", "z"] {
        node(&a, id, id).await;
    }
    exec(&a, "INSERT INTO edges (id, source_node_id, target_node_id, link_type, created_at) VALUES ('e1', 'x', 'y', 'related', 0)").await;
    sync(&a, &b).await.expect("first sync");

    clock(&b, T1).await;
    exec(&b, "INSERT INTO edges (id, source_node_id, target_node_id, link_type, created_at) VALUES ('e3', 'x', 'z', 'supports', 0)").await;
    exec(&b, "UPDATE edges SET target_node_id = 'z' WHERE id = 'e1'").await;
    clock(&a, T2).await;
    exec(
        &a,
        "UPDATE edges SET link_type = 'supports' WHERE id = 'e1'",
    )
    .await;
    sync(&b, &a).await.expect("sync");

    let expected = vec![edge("e1", "z", "supports", None)];
    assert_eq!(edges(&a).await, expected);
    assert_eq!(edges(&b).await, expected);
}

#[tokio::test]
async fn a_node_added_to_a_workspace_deleted_on_the_other_computer_survives_without_it() {
    let (a, b) = (computer().await, computer().await);
    exec(
        &a,
        "INSERT INTO workspaces (id, name, created_at, updated_at) VALUES ('w', 'W', 0, 0)",
    )
    .await;
    sync(&a, &b).await.expect("first sync");

    exec(&a, "DELETE FROM workspaces WHERE id = 'w'").await;
    exec(&b, "INSERT INTO nodes (id, title, workspace_id, created_at, updated_at) VALUES ('n', 'N', 'w', 0, 0)").await;
    sync(&a, &b).await.expect("sync");
    sync(&a, &b).await.expect("second sync");

    for pool in [&a, &b] {
        let workspace: Option<Option<String>> =
            sqlx::query_scalar("SELECT workspace_id FROM nodes WHERE id = 'n'")
                .fetch_optional(pool)
                .await
                .expect("node");
        assert_eq!(workspace, Some(None));
        assert_eq!(count(pool, "SELECT count(*) FROM workspaces").await, 0);
    }
}

#[tokio::test]
async fn an_edge_to_a_node_deleted_on_the_other_computer_is_deleted_on_both() {
    let (a, b) = (computer().await, computer().await);
    node(&a, "x", "X").await;
    node(&a, "y", "Y").await;
    sync(&a, &b).await.expect("first sync");

    exec(&a, "DELETE FROM nodes WHERE id = 'y'").await;
    exec(&b, "INSERT INTO edges (id, source_node_id, target_node_id, created_at) VALUES ('e', 'x', 'y', 0)").await;
    sync(&a, &b).await.expect("sync");
    sync(&a, &b).await.expect("second sync");

    assert_eq!(count(&a, "SELECT count(*) FROM edges").await, 0);
    assert_eq!(count(&b, "SELECT count(*) FROM edges").await, 0);
    assert_eq!(title(&b, "y").await, None);
}

#[tokio::test]
async fn two_nodes_claiming_one_storyline_position_end_in_the_same_order_on_both() {
    let (a, b) = (computer().await, computer().await);
    node(&a, "p", "P").await;
    node(&a, "q", "Q").await;
    exec(
        &a,
        "INSERT INTO storylines (id, title, created_at, updated_at) VALUES ('s', 'S', 0, 0)",
    )
    .await;
    sync(&a, &b).await.expect("first sync");

    exec(&a, "INSERT INTO storyline_nodes (id, storyline_id, node_id, sequence_order) VALUES ('sn-b', 's', 'p', 0)").await;
    exec(&b, "INSERT INTO storyline_nodes (id, storyline_id, node_id, sequence_order) VALUES ('sn-a', 's', 'q', 0)").await;
    sync(&a, &b).await.expect("sync");
    sync(&a, &b).await.expect("second sync");

    for pool in [&a, &b] {
        let order: Vec<String> = sqlx::query_scalar(
            "SELECT id FROM storyline_nodes WHERE storyline_id = 's' ORDER BY sequence_order",
        )
        .fetch_all(pool)
        .await
        .expect("order");
        assert_eq!(order, vec!["sn-a".to_string(), "sn-b".to_string()]);
    }
}

#[tokio::test]
async fn once_both_computers_agree_a_sync_carries_nothing() {
    let (a, b) = (computer().await, computer().await);
    node(&a, "from-a", "A").await;
    node(&b, "from-b", "B").await;
    sync(&a, &b).await.expect("first");

    let quiet = sync(&a, &b).await.expect("second");
    assert_eq!((quiet.sent, quiet.received), (0, 0));
}

#[tokio::test]
async fn a_position_arrives_with_every_digit() {
    let (a, b) = (computer().await, computer().await);
    node(&a, "n", "N").await;
    exec(
        &a,
        "UPDATE nodes SET canvas_x = 278.3299211913263, height = 227.4073155396875, canvas_y = 1439.1764831232663 WHERE id = 'n'",
    )
    .await;
    sync(&a, &b).await.expect("sync");

    // json_object would shorten the first two; serde_json's default parser
    // reads the third one bit off
    let read = "SELECT canvas_x, height, canvas_y FROM nodes WHERE id = 'n'";
    let sent: (f64, f64, f64) = sqlx::query_as(read).fetch_one(&a).await.expect("a");
    let arrived: (f64, f64, f64) = sqlx::query_as(read).fetch_one(&b).await.expect("b");
    assert_eq!(arrived, sent);
}

#[tokio::test]
async fn a_change_reaches_a_third_computer_through_the_second() {
    let (a, b, c) = (computer().await, computer().await, computer().await);
    node(&a, "n", "from a").await;
    sync(&a, &b).await.expect("a with b");
    sync(&c, &b).await.expect("c with b");
    assert_eq!(title(&c, "n").await.as_deref(), Some("from a"));
}

#[tokio::test]
async fn columns_each_computer_keeps_for_itself_are_not_carried() {
    let (a, b) = (computer().await, computer().await);
    exec(&a, "INSERT INTO workspaces (id, name, vault_path, created_at, updated_at) VALUES ('w', 'W', '/home/someone/vault', 0, 0)").await;
    exec(&a, "INSERT INTO nodes (id, title, file_path, created_at, updated_at) VALUES ('n', 'N', '/home/someone/vault/n.md', 0, 0)").await;
    sync(&a, &b).await.expect("sync");

    let vault: Option<String> =
        sqlx::query_scalar("SELECT vault_path FROM workspaces WHERE id = 'w'")
            .fetch_one(&b)
            .await
            .expect("workspace");
    let file: Option<String> = sqlx::query_scalar("SELECT file_path FROM nodes WHERE id = 'n'")
        .fetch_one(&b)
        .await
        .expect("node");
    assert_eq!((vault, file), (None, None));
}

#[tokio::test]
async fn a_copy_of_the_same_database_is_refused() {
    let (a, b) = (computer().await, computer().await);
    let device = device_id(&a).await.expect("device");
    sqlx::query("UPDATE sync_state SET device = ?")
        .bind(&device)
        .execute(&b)
        .await
        .expect("copy device");
    let error = sync(&a, &b).await.expect_err("refused");
    assert!(error.contains("same device id"), "{error}");
}

#[tokio::test]
async fn a_batch_that_fails_to_apply_changes_nothing() {
    let a = computer().await;
    let good = RowChange {
        table: "nodes".into(),
        id: "new".into(),
        entries: vec![Entry {
            col: "*".into(),
            clock: T1,
            device: "peer".into(),
        }],
        values: Some(
            serde_json::json!({"title": "New", "created_at": 0, "updated_at": 0})
                .as_object()
                .cloned()
                .expect("object"),
        ),
    };
    let bad = RowChange {
        table: "not_a_table".into(),
        ..good.clone()
    };
    let batch = Batch {
        rows: vec![good, bad],
        up_to: 7,
    };
    assert!(apply(&a, "peer", &batch).await.is_err());
    assert_eq!(title(&a, "new").await, None);
    assert_eq!(applied_seq(&a, "peer").await.expect("seq"), 0);
}

/// The timing PRODUCT_DESIGN.md > Sync between computers over SSH > Failure
/// quotes: a first sync of a real database into an empty one, then two more,
/// and whether every synced row came across unchanged. Run by hand with
/// `NODUS_SYNC_MEASURE_DB` naming a copy of a database; the copy is copied
/// again, so it is not changed.
#[tokio::test]
#[ignore]
async fn measure_first_sync_of_a_real_database() {
    let Ok(source) = std::env::var("NODUS_SYNC_MEASURE_DB") else {
        return;
    };
    let dir = tempfile::tempdir().expect("dir");
    let copy = dir.path().join("nodus.db");
    std::fs::copy(&source, &copy).expect("copy");
    let options = sqlx::sqlite::SqliteConnectOptions::new().filename(&copy);
    let big = SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(options)
        .await
        .expect("open");
    let started = std::time::Instant::now();
    database::run_migrations(&big).await.expect("migrations");
    eprintln!("install on the real database: {:?}", started.elapsed());
    let log: i64 = count(&big, "SELECT count(*) FROM sync_log").await;
    eprintln!("log entries: {log}");

    let empty = computer().await;
    let started = std::time::Instant::now();
    let report = sync(&empty, &big).await.expect("first sync, received");
    eprintln!(
        "first sync into an empty database: {:?} {report:?}",
        started.elapsed()
    );

    let started = std::time::Instant::now();
    let report = sync(&empty, &big).await.expect("second");
    eprintln!("second sync: {:?} {report:?}", started.elapsed());
    let started = std::time::Instant::now();
    let report = sync(&empty, &big).await.expect("third");
    eprintln!("third sync: {:?} {report:?}", started.elapsed());
    let nodes: i64 = count(&empty, "SELECT count(*) FROM nodes").await;
    let edges: i64 = count(&empty, "SELECT count(*) FROM edges").await;
    eprintln!("nodes {nodes}, edges {edges}");
    for table in super::schema::SYNCED_TABLES {
        // quote() keeps every digit of a REAL; json_object would round it
        let quoted = table
            .columns
            .iter()
            .map(|c| format!("quote({c})"))
            .collect::<Vec<_>>()
            .join(" || ',' || ");
        let sql = format!("SELECT group_concat(id || ':' || {quoted}, char(10)) FROM (SELECT * FROM {} ORDER BY id)", table.name);
        let left: Option<String> = sqlx::query_scalar(sqlx::AssertSqlSafe(sql.clone()))
            .fetch_one(&big)
            .await
            .expect("left");
        let right: Option<String> = sqlx::query_scalar(sqlx::AssertSqlSafe(sql))
            .fetch_one(&empty)
            .await
            .expect("right");
        eprintln!("{}: identical = {}", table.name, left == right);
    }
}
