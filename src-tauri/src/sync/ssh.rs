//! Running the other side of a sync through the system `ssh`
//! (docs/content/PRODUCT_DESIGN.md > Sync between computers over SSH > Transport).

use super::session::initiate;
use super::SyncReport;
use crate::database::DbPool;
use std::process::Stdio;
use tokio::io::AsyncReadExt;

/// The command that starts Nodus on the other computer when the settings name
/// none: a Linux package puts `nodus` on the `PATH`.
pub const DEFAULT_COMMAND: &str = "nodus";

/// Quote a word for the remote shell, which `ssh` hands the command to.
fn shell_quote(word: &str) -> String {
    format!("'{}'", word.replace('\'', "'\\''"))
}

/// Seconds `ssh` waits for the other computer to answer before the sync fails.
pub const CONNECT_TIMEOUT_SECS: u32 = 15;

/// The arguments for `ssh`. `BatchMode` makes a login that would ask for a
/// password fail instead of waiting; `ConnectTimeout` ends the wait for a
/// computer that is off; `--` keeps a host that begins with `-` from being
/// read as an option.
pub fn ssh_arguments(host: &str, command: Option<&str>) -> Result<Vec<String>, String> {
    let host = host.trim();
    if host.is_empty() {
        return Err("Enter the SSH host of the other computer.".into());
    }
    if host.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err(format!(
            "\"{host}\" is not an SSH host: it contains a space or a control character."
        ));
    }
    let command = command
        .map(str::trim)
        .filter(|c| !c.is_empty())
        .unwrap_or(DEFAULT_COMMAND);
    if command.chars().any(char::is_control) {
        return Err(
            "The command for Nodus on the other computer contains a control character.".into(),
        );
    }
    Ok(vec![
        "-o".into(),
        "BatchMode=yes".into(),
        "-o".into(),
        format!("ConnectTimeout={CONNECT_TIMEOUT_SECS}"),
        "--".into(),
        host.into(),
        format!("{} --sync-agent", shell_quote(command)),
    ])
}

/// Sync with Nodus on `host`. On failure the message says why, including what
/// `ssh` reported, such as a refused login or a command not found.
pub async fn sync_over_ssh(
    pool: &DbPool,
    host: &str,
    command: Option<&str>,
) -> Result<SyncReport, String> {
    let arguments = ssh_arguments(host, command)?;
    let mut child = tokio::process::Command::new("ssh")
        .args(&arguments)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .map_err(|e| format!("Could not run ssh: {e}"))?;
    let (Some(mut stdin), Some(mut stdout), Some(mut stderr)) =
        (child.stdin.take(), child.stdout.take(), child.stderr.take())
    else {
        return Err("Could not connect to ssh".into());
    };
    let reported = tokio::spawn(async move {
        let mut text = String::new();
        let _ = stderr.read_to_string(&mut text).await;
        text
    });

    let result = initiate(pool, &mut stdout, &mut stdin).await;
    drop(stdin);
    let _ = child.wait().await;
    let reported = reported.await.unwrap_or_default();

    result.map_err(|e| {
        let reported = reported.trim();
        if reported.is_empty() {
            e.to_string()
        } else {
            format!("{e}\n{}: {reported}", host.trim())
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_host_follows_a_double_dash_so_it_cannot_be_an_option() {
        let arguments = ssh_arguments("-oProxyCommand=evil", None).expect("arguments");
        let dash = arguments.iter().position(|a| a == "--").expect("--");
        assert_eq!(arguments[dash + 1], "-oProxyCommand=evil");
    }

    #[test]
    fn a_login_that_would_ask_for_a_password_fails_instead() {
        let arguments = ssh_arguments("y2", None).expect("arguments");
        assert_eq!(&arguments[..2], ["-o", "BatchMode=yes"]);
    }

    #[test]
    fn a_computer_that_does_not_answer_ends_the_sync() {
        let arguments = ssh_arguments("y2", None).expect("arguments");
        assert!(arguments.contains(&format!("ConnectTimeout={CONNECT_TIMEOUT_SECS}")));
    }

    #[test]
    fn the_remote_command_is_nodus_unless_another_is_named() {
        assert_eq!(
            ssh_arguments("y2", None)
                .expect("default")
                .last()
                .expect("command"),
            "'nodus' --sync-agent"
        );
        assert_eq!(
            ssh_arguments("y2", Some("/Applications/Nodus.app/Contents/MacOS/nodus"))
                .expect("path")
                .last()
                .expect("command"),
            "'/Applications/Nodus.app/Contents/MacOS/nodus' --sync-agent"
        );
    }

    #[test]
    fn the_remote_command_is_quoted_for_the_remote_shell() {
        let command = ssh_arguments("y2", Some("nodus; rm -rf ~")).expect("arguments");
        assert_eq!(
            command.last().expect("command"),
            "'nodus; rm -rf ~' --sync-agent"
        );
    }

    #[test]
    fn an_empty_host_or_one_with_spaces_is_refused() {
        assert!(ssh_arguments("  ", None).is_err());
        assert!(ssh_arguments("y2 -v", None).is_err());
    }
}
