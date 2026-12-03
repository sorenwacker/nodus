//! Trusted MCP clients: token hashes issued on user approval, so a known
//! client reconnects without re-prompting. Only the SHA-256 hash of a token
//! is stored; the token itself lives with the client.

use super::{DatabaseError, DbPool};

/// Store a newly issued token hash for an approved client
pub async fn trust(pool: &DbPool, token_hash: &str, label: &str) -> Result<(), DatabaseError> {
    let now = chrono::Utc::now().timestamp();
    sqlx::query(
        "INSERT OR REPLACE INTO mcp_trusted_clients (token_hash, label, created_at, last_used_at)
         VALUES (?, ?, ?, ?)",
    )
    .bind(token_hash)
    .bind(label)
    .bind(now)
    .bind(now)
    .execute(pool)
    .await?;
    Ok(())
}

/// A token unused this long no longer verifies
/// (PRODUCT_DESIGN.md > MCP connection trust)
const UNUSED_EXPIRY_SECONDS: i64 = 90 * 24 * 60 * 60;

/// Check a presented token hash; a match refreshes last_used_at. A token
/// unused for 90 days does not match.
pub async fn verify(pool: &DbPool, token_hash: &str) -> Result<bool, DatabaseError> {
    let now = chrono::Utc::now().timestamp();
    let result = sqlx::query(
        "UPDATE mcp_trusted_clients SET last_used_at = ? WHERE token_hash = ? AND last_used_at >= ?",
    )
    .bind(now)
    .bind(token_hash)
    .bind(now - UNUSED_EXPIRY_SECONDS)
    .execute(pool)
    .await?;
    Ok(result.rows_affected() > 0)
}

/// Revoke all trusted clients; returns how many were forgotten
pub async fn clear(pool: &DbPool) -> Result<u64, DatabaseError> {
    let result = sqlx::query("DELETE FROM mcp_trusted_clients")
        .execute(pool)
        .await?;
    Ok(result.rows_affected())
}

/// A trusted client as Settings lists it; the token hash stays in the database
#[derive(Debug, serde::Serialize, sqlx::FromRow)]
pub struct TrustedClient {
    pub id: i64,
    pub label: String,
    pub created_at: i64,
    pub last_used_at: i64,
}

/// Every trusted client, most recently approved first
pub async fn list(pool: &DbPool) -> Result<Vec<TrustedClient>, DatabaseError> {
    Ok(sqlx::query_as::<_, TrustedClient>(
        "SELECT rowid AS id, label, created_at, last_used_at FROM mcp_trusted_clients
         ORDER BY created_at DESC, rowid DESC",
    )
    .fetch_all(pool)
    .await?)
}

/// Revoke one trusted client; false when it was already gone
pub async fn forget(pool: &DbPool, id: i64) -> Result<bool, DatabaseError> {
    let result = sqlx::query("DELETE FROM mcp_trusted_clients WHERE rowid = ?")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::sqlite::SqlitePoolOptions;

    async fn memory_pool() -> DbPool {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("in-memory pool");
        crate::database::run_migrations(&pool)
            .await
            .expect("migrations");
        pool
    }

    #[tokio::test]
    async fn trusted_hash_verifies_and_unknown_does_not() {
        let pool = memory_pool().await;
        trust(&pool, "hash-a", "claude").await.unwrap();

        assert!(verify(&pool, "hash-a").await.unwrap());
        assert!(!verify(&pool, "hash-b").await.unwrap());
        assert_eq!(list(&pool).await.unwrap().len(), 1);
    }

    /// A token unused for 90 days no longer verifies
    /// (PRODUCT_DESIGN.md > MCP Server)
    #[tokio::test]
    async fn a_token_unused_for_90_days_expires() {
        let pool = memory_pool().await;
        trust(&pool, "old", "claude").await.unwrap();
        let long_ago = chrono::Utc::now().timestamp() - 91 * 24 * 60 * 60;
        sqlx::query("UPDATE mcp_trusted_clients SET last_used_at = ? WHERE token_hash = 'old'")
            .bind(long_ago)
            .execute(&pool)
            .await
            .unwrap();

        assert!(!verify(&pool, "old").await.unwrap());
    }

    /// Settings lists each client with its name and dates, never its token hash
    #[tokio::test]
    async fn lists_each_client_with_name_and_dates() {
        let pool = memory_pool().await;
        trust(&pool, "hash-a", "one").await.unwrap();
        trust(&pool, "hash-b", "two").await.unwrap();

        let clients = list(&pool).await.unwrap();
        let labels: Vec<&str> = clients.iter().map(|c| c.label.as_str()).collect();
        assert_eq!(labels.len(), 2);
        assert!(labels.contains(&"one") && labels.contains(&"two"));
        assert!(clients
            .iter()
            .all(|c| c.created_at > 0 && c.last_used_at > 0));
        let json = serde_json::to_string(&clients).unwrap();
        assert!(!json.contains("hash-a"), "the token hash reached the list");
    }

    /// Forgetting one client revokes its token and leaves the others
    #[tokio::test]
    async fn forgetting_one_client_leaves_the_others() {
        let pool = memory_pool().await;
        trust(&pool, "hash-a", "one").await.unwrap();
        trust(&pool, "hash-b", "two").await.unwrap();
        let one = list(&pool)
            .await
            .unwrap()
            .into_iter()
            .find(|c| c.label == "one")
            .unwrap();

        assert!(forget(&pool, one.id).await.unwrap());
        assert!(!verify(&pool, "hash-a").await.unwrap());
        assert!(verify(&pool, "hash-b").await.unwrap());
        assert!(!forget(&pool, one.id).await.unwrap());
    }

    #[tokio::test]
    async fn clear_revokes_all_trust() {
        let pool = memory_pool().await;
        trust(&pool, "hash-a", "one").await.unwrap();
        trust(&pool, "hash-b", "two").await.unwrap();

        assert_eq!(clear(&pool).await.unwrap(), 2);
        assert!(!verify(&pool, "hash-a").await.unwrap());
        assert!(list(&pool).await.unwrap().is_empty());
    }
}
