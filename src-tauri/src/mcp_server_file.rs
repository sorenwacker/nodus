//! Where MCP clients find Nodus: `~/.nodus/mcp-server.json` holds the port the
//! server listens on and a secret fresh for each start. Only the user's account
//! can read it, so a client that proves the server knows the secret knows it is
//! talking to this Nodus rather than to whatever holds a port
//! (PRODUCT_DESIGN.md > Finding Nodus).

use std::path::{Path, PathBuf};

const FILE_NAME: &str = "mcp-server.json";

/// `~/.nodus`, beside the client's own token file
pub fn default_dir() -> Option<PathBuf> {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(|home| PathBuf::from(home).join(".nodus"))
}

/// Write the port and secret, readable only by the user's account.
pub fn write(dir: &Path, port: u16, secret: &str) -> std::io::Result<PathBuf> {
    create_private_dir(dir)?;
    let path = dir.join(FILE_NAME);
    let content = serde_json::json!({ "port": port, "secret": secret }).to_string();
    // Written to a private temporary file and renamed, so the secret is never
    // readable by others, not even for a moment
    let temp = dir.join(format!("{}.tmp", FILE_NAME));
    write_private(&temp, content.as_bytes())?;
    std::fs::rename(&temp, &path)?;
    Ok(path)
}

#[cfg(unix)]
fn create_private_dir(dir: &Path) -> std::io::Result<()> {
    use std::os::unix::fs::DirBuilderExt;
    if dir.is_dir() {
        return Ok(());
    }
    std::fs::DirBuilder::new()
        .recursive(true)
        .mode(0o700)
        .create(dir)
}

#[cfg(not(unix))]
fn create_private_dir(dir: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)
}

#[cfg(unix)]
fn write_private(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    use std::io::Write;
    use std::os::unix::fs::OpenOptionsExt;
    let _ = std::fs::remove_file(path);
    let mut file = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(path)?;
    file.write_all(bytes)
}

#[cfg(not(unix))]
fn write_private(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    // On Windows the user's profile folder is private to the account
    std::fs::write(path, bytes)
}

/// Remove the file if it still names this server; a newer start owns it otherwise.
pub fn remove_if_ours(dir: &Path, secret: &str) {
    let path = dir.join(FILE_NAME);
    let ours = std::fs::read_to_string(&path)
        .ok()
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
        .is_some_and(|content| content["secret"] == secret);
    if ours {
        let _ = std::fs::remove_file(path);
    }
}

/// The answer to a client's nonce: SHA-256 of `<secret>:<nonce>`, hex-encoded.
pub fn proof(secret: &str, nonce: &str) -> String {
    crate::checksum::compute_string(&format!("{}:{}", secret, nonce))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The same vector the client's test asserts, so both compute one proof
    #[test]
    fn proof_is_the_sha256_of_secret_and_nonce() {
        assert_eq!(
            proof("abc", "xyz"),
            "1282c93310045f22506caec3c92f2680c6cb35118b3108629ad860117c562168"
        );
    }

    #[test]
    fn writes_port_and_secret() {
        let dir = tempfile::tempdir().unwrap();
        let path = write(dir.path(), 9743, "s3cret").unwrap();
        let content: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(content["port"], 9743);
        assert_eq!(content["secret"], "s3cret");
    }

    /// Another account on the machine must not read the secret
    #[cfg(unix)]
    #[test]
    fn only_the_user_can_read_it() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().unwrap();
        let path = write(dir.path(), 9743, "s3cret").unwrap();
        let mode = std::fs::metadata(&path).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode, 0o600);
    }

    #[test]
    fn removes_only_its_own_file() {
        let dir = tempfile::tempdir().unwrap();
        let path = write(dir.path(), 9743, "first").unwrap();
        remove_if_ours(dir.path(), "second");
        assert!(path.exists(), "a newer start's file stays");
        remove_if_ours(dir.path(), "first");
        assert!(!path.exists());
    }
}
