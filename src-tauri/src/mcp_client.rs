//! The MCP client that ships with the app (PRODUCT_DESIGN.md > MCP Server >
//! Connecting a client).
//!
//! A packaged build carries the client as one bundled file. It is copied to
//! `~/.nodus/mcp/` so the path an AI assistant is configured with stays valid:
//! the AppImage mounts the app at a new path on every launch, and an update or
//! a moved app changes the resource's path too.

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::Manager;

/// The copy's file name in `~/.nodus/mcp/`
pub const FILE_NAME: &str = "nodus-mcp-server.mjs";
/// Where `tauri.bundle.conf.json` places the bundled client in the resources
pub const RESOURCE: &str = "mcp/nodus-mcp-server.mjs";
/// How long the login shell may take to report Node's path
const SHELL_TIMEOUT: Duration = Duration::from_secs(5);

/// Copy the bundled client into `dir`, replacing a copy that differs, and
/// return the copy's path.
pub fn install(bundled: &Path, dir: &Path) -> std::io::Result<PathBuf> {
    let content = std::fs::read(bundled)?;
    let copy = dir.join(FILE_NAME);
    if std::fs::read(&copy).ok().as_deref() != Some(content.as_slice()) {
        std::fs::create_dir_all(dir)?;
        // Written beside it and renamed, so an assistant starting the client
        // meanwhile never reads half a file
        let temp = dir.join(format!("{FILE_NAME}.tmp"));
        std::fs::write(&temp, &content)?;
        std::fs::rename(&temp, &copy)?;
    }
    Ok(copy)
}

/// Node's path from what a login shell printed for `command -v node`. Shell
/// start-up files may print before it, so the last line is the answer; it
/// counts only as an absolute path to an existing file.
pub fn node_from_shell_output(output: &str) -> Option<PathBuf> {
    let line = output.lines().map(str::trim).rfind(|l| !l.is_empty())?;
    let path = PathBuf::from(line);
    (path.is_absolute() && path.is_file()).then_some(path)
}

/// The bundled client in a packaged build's resources
fn bundled_client(app: &tauri::AppHandle) -> Option<PathBuf> {
    let path = app.path().resource_dir().ok()?.join(RESOURCE);
    path.is_file().then_some(path)
}

/// Copy the bundled client to `~/.nodus/mcp/`. None in a build without it.
pub fn install_for_app(app: &tauri::AppHandle) -> Option<PathBuf> {
    let bundled = bundled_client(app)?;
    let dir = crate::mcp_server_file::default_dir()?.join("mcp");
    match install(&bundled, &dir) {
        Ok(path) => Some(path),
        Err(e) => {
            eprintln!(
                "[MCP] Could not copy the MCP client to {}: {e}",
                dir.display()
            );
            None
        }
    }
}

/// A development build has no bundled client; it uses the package's own build
#[cfg(debug_assertions)]
fn development_client() -> Option<PathBuf> {
    let path =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../packages/nodus-mcp-server/dist/index.js");
    path.canonicalize().ok()
}

#[cfg(not(debug_assertions))]
fn development_client() -> Option<PathBuf> {
    None
}

/// Node's absolute path as the user's shell finds it. An app started from the
/// desktop does not inherit the terminal's `PATH`, so a Node installed by nvm,
/// fnm or Volta is found only through a login shell.
async fn find_node() -> Option<PathBuf> {
    #[cfg(unix)]
    let mut command = {
        let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/sh".to_string());
        let mut c = tokio::process::Command::new(shell);
        c.args(["-lc", "command -v node"]);
        c
    };
    #[cfg(windows)]
    let mut command = {
        let mut c = tokio::process::Command::new("where");
        c.arg("node");
        c
    };
    command
        .stdin(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .kill_on_drop(true);
    let output = tokio::time::timeout(SHELL_TIMEOUT, command.output())
        .await
        .ok()?
        .ok()?;
    let text = String::from_utf8_lossy(&output.stdout);
    // `where` lists every match, the one it would run first
    #[cfg(windows)]
    let text = text.lines().next().unwrap_or_default().to_string();
    node_from_shell_output(&text)
}

#[derive(Serialize)]
pub struct McpClientSetup {
    /// The client to configure an assistant with; None when this build has none
    pub client_path: Option<String>,
    /// Node's absolute path; None when it was not found
    pub node_path: Option<String>,
}

/// What Settings > Integrations needs to show the setup for this machine
#[tauri::command]
pub async fn mcp_client_setup(app: tauri::AppHandle) -> McpClientSetup {
    let client = install_for_app(&app).or_else(development_client);
    McpClientSetup {
        client_path: client.map(|p| p.display().to_string()),
        node_path: find_node().await.map(|p| p.display().to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn copies_the_client_into_a_new_directory() {
        let tmp = tempfile::tempdir().unwrap();
        let bundled = tmp.path().join("bundled.mjs");
        std::fs::write(&bundled, "client v2").unwrap();
        let dir = tmp.path().join(".nodus/mcp");

        let copy = install(&bundled, &dir).unwrap();

        assert_eq!(copy, dir.join(FILE_NAME));
        assert_eq!(std::fs::read_to_string(&copy).unwrap(), "client v2");
    }

    #[test]
    fn replaces_a_copy_from_an_older_version() {
        let tmp = tempfile::tempdir().unwrap();
        let bundled = tmp.path().join("bundled.mjs");
        std::fs::write(&bundled, "client v2").unwrap();
        std::fs::write(tmp.path().join(FILE_NAME), "client v1").unwrap();

        let copy = install(&bundled, tmp.path()).unwrap();

        assert_eq!(std::fs::read_to_string(copy).unwrap(), "client v2");
    }

    #[test]
    fn fails_when_the_bundled_client_is_missing() {
        let tmp = tempfile::tempdir().unwrap();
        assert!(install(&tmp.path().join("missing.mjs"), tmp.path()).is_err());
    }

    #[test]
    fn takes_node_from_the_last_line_the_shell_printed() {
        let tmp = tempfile::tempdir().unwrap();
        let node = tmp.path().join("node");
        std::fs::write(&node, "").unwrap();
        let output = format!("Welcome back\n{}\n", node.display());

        assert_eq!(node_from_shell_output(&output), Some(node));
    }

    #[test]
    fn rejects_a_name_or_a_missing_file_as_node() {
        assert_eq!(node_from_shell_output("node\n"), None);
        assert_eq!(node_from_shell_output("/no/such/dir/node\n"), None);
        assert_eq!(node_from_shell_output(""), None);
    }
}
