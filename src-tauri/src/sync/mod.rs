//! Sync between computers over SSH
//! (docs/content/PRODUCT_DESIGN.md > Sync between computers over SSH).
//!
//! - `schema`: what is synced, and the triggers that record every change
//! - `changes`: reading what changed since a peer last synced
//! - `apply`: merging a peer's changes, per column, by hybrid logical clock
//! - `session`: the conversation between the two sides
//! - `ssh`: running the other side through the system `ssh`
//! - `agent`: the other side, `nodus --sync-agent`

pub mod agent;
pub mod apply;
pub mod changes;
pub mod schema;
pub mod session;
pub mod ssh;

#[cfg(test)]
mod tests;

use serde::{Deserialize, Serialize};

/// One clock of a row: for a column, for the whole row (`*`) or for its
/// deletion (`-`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Entry {
    pub col: String,
    pub clock: i64,
    pub device: String,
}

/// A changed row as one side sends it: its clocks, and its values when it
/// still exists there.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct RowChange {
    pub table: String,
    pub id: String,
    pub entries: Vec<Entry>,
    pub values: Option<serde_json::Map<String, serde_json::Value>>,
}

/// The rows changed since a sequence number, and the sequence number they
/// reach.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Batch {
    pub rows: Vec<RowChange>,
    pub up_to: i64,
}

/// What a sync did, as the settings show it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct SyncReport {
    /// Rows sent to the other computer.
    pub sent: usize,
    /// Rows received from it.
    pub received: usize,
    /// The Nodus version the other computer runs.
    pub peer_version: String,
}

/// A failed sync, with a message for the settings.
#[derive(Debug, thiserror::Error)]
pub enum SyncError {
    #[error("{0}")]
    Database(#[from] crate::database::DatabaseError),
    #[error("{0}")]
    Sqlx(#[from] sqlx::Error),
    #[error("The connection to the other computer failed: {0}")]
    Io(#[from] std::io::Error),
    #[error("The other computer sent a message Nodus does not understand: {0}")]
    Protocol(String),
    #[error("{0}")]
    Refused(String),
}
