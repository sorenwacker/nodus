//! `nodus --sync-agent` as ssh starts it on the other computer
//! (docs/content/PRODUCT_DESIGN.md > Sync between computers over SSH > Transport).
//!
//! Standard output carries the sync protocol, so anything else the binary
//! printed there - a migration note, a log line - would break every sync. The
//! agent must also open the database where the app keeps it, not a new one.

use std::io::{Read, Write};
use std::process::{Command, Stdio};

fn frame(json: &str) -> Vec<u8> {
    let mut bytes = (json.len() as u32).to_be_bytes().to_vec();
    bytes.extend_from_slice(json.as_bytes());
    bytes
}

#[test]
fn the_agent_answers_on_standard_output_with_nothing_else_and_opens_the_apps_database() {
    let home = tempfile::tempdir().expect("home");
    let mut agent = Command::new(env!("CARGO_BIN_EXE_nodus"))
        .arg("--sync-agent")
        .env("HOME", home.path())
        .env_remove("XDG_DATA_HOME")
        .env("APPDATA", home.path())
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("start the agent");

    let hello = r#"{"type":"hello","device":"peer-device","fingerprint":"none","version":"0","applied_from_you":null}"#;
    let mut stdin = agent.stdin.take().expect("stdin");
    stdin.write_all(&frame(hello)).expect("hello");
    drop(stdin);

    let mut output = Vec::new();
    agent
        .stdout
        .take()
        .expect("stdout")
        .read_to_end(&mut output)
        .expect("read");
    agent.wait().expect("exit");

    assert!(output.len() > 4, "no answer");
    let length = u32::from_be_bytes(output[..4].try_into().expect("length")) as usize;
    assert_eq!(
        output.len(),
        4 + length,
        "something besides the answer reached standard output"
    );
    let answer: serde_json::Value = serde_json::from_slice(&output[4..]).expect("json");
    assert_eq!(answer["type"], "hello");
    assert_eq!(answer["applied_from_you"], 0);

    let database = if cfg!(target_os = "macos") {
        home.path()
            .join("Library/Application Support/app.nodus.desktop/nodus.db")
    } else if cfg!(windows) {
        home.path().join("app.nodus.desktop/nodus.db")
    } else {
        home.path().join(".local/share/app.nodus.desktop/nodus.db")
    };
    assert!(database.exists(), "{} was not created", database.display());
}
