//! The conversation between the two sides of a sync
//! (docs/content/PRODUCT_DESIGN.md > Sync between computers over SSH).
//!
//! The side that starts the sync (`initiate`) and `nodus --sync-agent` on the
//! other computer (`serve`) exchange length-prefixed JSON messages:
//!
//! 1. Both introduce themselves: device id, fingerprint of the synced schema,
//!    version; the agent adds how far it has applied the initiator's changes.
//! 2. The initiator asks for the agent's changes since what it has applied,
//!    and applies them.
//! 3. It sends its own changes since what the agent has applied; the agent
//!    applies them and answers with the number of rows it changed.

use super::apply::apply;
use super::changes::{applied_seq, changes_since, device_id};
use super::schema::fingerprint;
use super::{Batch, Entry, SyncError, SyncReport};
use crate::database::DbPool;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};

/// The largest message accepted: a whole database's rows fit well within it.
const MAX_MESSAGE: u32 = 1 << 30;

#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Message {
    Hello {
        device: String,
        fingerprint: String,
        version: String,
        /// Sent by the agent: the highest of the initiator's sequence numbers
        /// it has applied.
        applied_from_you: Option<i64>,
    },
    Request {
        since: i64,
    },
    Changes {
        batch: Batch,
    },
    Done {
        applied: usize,
    },
    Error {
        message: String,
    },
}

pub async fn write_message<W: AsyncWrite + Unpin>(
    writer: &mut W,
    message: &Message,
) -> Result<(), SyncError> {
    let body = serde_json::to_vec(message).map_err(|e| SyncError::Protocol(e.to_string()))?;
    let length = u32::try_from(body.len())
        .ok()
        .filter(|l| *l <= MAX_MESSAGE)
        .ok_or_else(|| SyncError::Protocol("message too large".into()))?;
    writer.write_all(&length.to_be_bytes()).await?;
    writer.write_all(&body).await?;
    writer.flush().await?;
    Ok(())
}

pub async fn read_message<R: AsyncRead + Unpin>(reader: &mut R) -> Result<Message, SyncError> {
    let mut length = [0u8; 4];
    reader.read_exact(&mut length).await?;
    let length = u32::from_be_bytes(length);
    if length > MAX_MESSAGE {
        return Err(SyncError::Protocol(format!("a message of {length} bytes")));
    }
    let mut body = vec![0u8; length as usize];
    reader.read_exact(&mut body).await?;
    serde_json::from_slice(&body).map_err(|e| SyncError::Protocol(e.to_string()))
}

/// Whether two lists hold the same entries, in any order.
fn same_entries(a: &[Entry], b: &[Entry]) -> bool {
    let sorted = |entries: &[Entry]| {
        let mut entries = entries.to_vec();
        entries.sort_by(|x, y| x.col.cmp(&y.col));
        entries
    };
    a.len() == b.len() && sorted(a) == sorted(b)
}

fn own_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

/// Why two sides cannot sync, or `None` when they can.
fn refusal(
    own_device: &str,
    peer_device: &str,
    peer_fingerprint: &str,
    peer_version: &str,
) -> Option<String> {
    if peer_fingerprint != fingerprint() {
        return Some(format!(
            "The other computer runs Nodus {peer_version}, which syncs different data. Install Nodus {} there.",
            own_version()
        ));
    }
    if peer_device == own_device {
        return Some(
            "Both databases have the same device id: one is a copy of the other. Sync needs two separate databases."
                .into(),
        );
    }
    None
}

/// Start a sync with the agent at the other end of `reader` and `writer`.
pub async fn initiate<R, W>(
    pool: &DbPool,
    reader: &mut R,
    writer: &mut W,
) -> Result<SyncReport, SyncError>
where
    R: AsyncRead + Unpin,
    W: AsyncWrite + Unpin,
{
    let own = device_id(pool).await?;
    write_message(
        writer,
        &Message::Hello {
            device: own.clone(),
            fingerprint: fingerprint(),
            version: own_version(),
            applied_from_you: None,
        },
    )
    .await?;

    let (peer, peer_version, applied_from_us) = match read_message(reader).await? {
        Message::Hello {
            device,
            fingerprint,
            version,
            applied_from_you,
        } => {
            if let Some(reason) = refusal(&own, &device, &fingerprint, &version) {
                return Err(SyncError::Refused(reason));
            }
            (device, version, applied_from_you.unwrap_or(0))
        }
        Message::Error { message } => return Err(SyncError::Refused(message)),
        other => return Err(SyncError::Protocol(format!("{other:?}"))),
    };

    write_message(
        writer,
        &Message::Request {
            since: applied_seq(pool, &peer).await?,
        },
    )
    .await?;
    let incoming = match read_message(reader).await? {
        Message::Changes { batch } => batch,
        Message::Error { message } => return Err(SyncError::Refused(message)),
        other => return Err(SyncError::Protocol(format!("{other:?}"))),
    };
    apply(pool, &peer, &incoming).await?;

    let mut outgoing = changes_since(pool, applied_from_us, &peer).await?;
    // A row whose clocks are exactly those the agent just sent is in the
    // state the agent has: sending it back would double a first sync
    let received: HashMap<(&str, &str), &Vec<Entry>> = incoming
        .rows
        .iter()
        .map(|r| ((r.table.as_str(), r.id.as_str()), &r.entries))
        .collect();
    outgoing.rows.retain(|row| {
        received
            .get(&(row.table.as_str(), row.id.as_str()))
            .is_none_or(|entries| !same_entries(entries, &row.entries))
    });
    let sent = outgoing.rows.len();
    write_message(writer, &Message::Changes { batch: outgoing }).await?;
    match read_message(reader).await? {
        Message::Done { .. } => Ok(SyncReport {
            sent,
            received: incoming.rows.len(),
            peer_version,
        }),
        Message::Error { message } => Err(SyncError::Refused(message)),
        other => Err(SyncError::Protocol(format!("{other:?}"))),
    }
}

/// Answer a sync started by the other computer, until it is complete or the
/// connection closes.
pub async fn serve<R, W>(pool: &DbPool, reader: &mut R, writer: &mut W) -> Result<(), SyncError>
where
    R: AsyncRead + Unpin,
    W: AsyncWrite + Unpin,
{
    let own = device_id(pool).await?;
    let peer = match read_message(reader).await? {
        Message::Hello {
            device,
            fingerprint: peer_fingerprint,
            version,
            ..
        } => {
            write_message(
                writer,
                &Message::Hello {
                    device: own.clone(),
                    fingerprint: fingerprint(),
                    version: own_version(),
                    applied_from_you: Some(applied_seq(pool, &device).await?),
                },
            )
            .await?;
            // The initiator sees the same mismatch in this answer and stops
            if refusal(&own, &device, &peer_fingerprint, &version).is_some() {
                return Ok(());
            }
            device
        }
        other => return Err(SyncError::Protocol(format!("{other:?}"))),
    };

    let since = match read_message(reader).await? {
        Message::Request { since } => since,
        other => return Err(SyncError::Protocol(format!("{other:?}"))),
    };
    let reply = match changes_since(pool, since, &peer).await {
        Ok(batch) => Message::Changes { batch },
        Err(e) => Message::Error {
            message: e.to_string(),
        },
    };
    write_message(writer, &reply).await?;

    let incoming = match read_message(reader).await? {
        Message::Changes { batch } => batch,
        other => return Err(SyncError::Protocol(format!("{other:?}"))),
    };
    let reply = match apply(pool, &peer, &incoming).await {
        Ok(applied) => Message::Done { applied },
        Err(e) => Message::Error {
            message: e.to_string(),
        },
    };
    write_message(writer, &reply).await
}
