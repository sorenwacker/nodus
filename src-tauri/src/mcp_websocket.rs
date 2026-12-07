//! MCP WebSocket Server
//!
//! Provides a WebSocket server for MCP (Model Context Protocol) clients
//! to interact with the currently open workspace in Nodus.

use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tauri::Emitter;
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{mpsc, Mutex, RwLock};
use tokio_tungstenite::tungstenite::Message;

/// Default port for MCP WebSocket server
const DEFAULT_PORT: u16 = 9742;

/// Connection state for approval workflow
#[derive(Debug, Clone, PartialEq)]
pub enum ConnectionState {
    PendingApproval,
    Approved,
    Rejected,
}

/// Represents a connected MCP client
#[derive(Debug)]
pub struct McpConnection {
    pub id: String,
    pub state: ConnectionState,
    pub sender: mpsc::UnboundedSender<Message>,
    /// Self-reported client name from `authenticate`, stored with its trust record
    pub label: String,
    /// Whether the approval prompt has been shown for this connection
    pub prompt_requested: bool,
    /// Random, fresh for this connection; the client proves it can read the
    /// server file by hashing it with the secret (PRODUCT_DESIGN.md > MCP Server)
    pub challenge: String,
    /// Whether the client has proven it runs under the user's account
    pub proven: bool,
}

impl McpConnection {
    fn send_text(&self, text: String) {
        let _ = self.sender.send(Message::Text(text.into()));
    }
}

/// Shared state for the MCP server
pub struct McpServerState {
    pub connections: RwLock<HashMap<String, McpConnection>>,
    pub running: RwLock<bool>,
    pub port: RwLock<Option<u16>>,
    /// Fresh for each start; a client checks the server knows it before
    /// sending its token (PRODUCT_DESIGN.md > Finding Nodus)
    secret: RwLock<Option<String>>,
    shutdown_tx: Mutex<Option<mpsc::Sender<()>>>,
}

impl McpServerState {
    pub fn new() -> Self {
        Self {
            connections: RwLock::new(HashMap::new()),
            running: RwLock::new(false),
            port: RwLock::new(None),
            secret: RwLock::new(None),
            shutdown_tx: Mutex::new(None),
        }
    }

    pub async fn is_running(&self) -> bool {
        *self.running.read().await
    }

    pub async fn get_port(&self) -> Option<u16> {
        *self.port.read().await
    }
}

impl Default for McpServerState {
    fn default() -> Self {
        Self::new()
    }
}

/// JSON-RPC 2.0 Request
#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct JsonRpcRequest {
    pub jsonrpc: String,
    pub id: Option<serde_json::Value>,
    pub method: String,
    #[serde(default)]
    pub params: serde_json::Value,
}

/// JSON-RPC 2.0 Response
#[derive(Debug, Serialize, Clone)]
pub struct JsonRpcResponse {
    pub jsonrpc: String,
    pub id: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub result: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<JsonRpcError>,
}

/// JSON-RPC 2.0 Error
#[derive(Debug, Serialize, Clone)]
pub struct JsonRpcError {
    pub code: i32,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data: Option<serde_json::Value>,
}

impl JsonRpcResponse {
    pub fn success(id: Option<serde_json::Value>, result: serde_json::Value) -> Self {
        Self {
            jsonrpc: "2.0".to_string(),
            id,
            result: Some(result),
            error: None,
        }
    }

    pub fn error(id: Option<serde_json::Value>, code: i32, message: &str) -> Self {
        Self {
            jsonrpc: "2.0".to_string(),
            id,
            result: None,
            error: Some(JsonRpcError {
                code,
                message: message.to_string(),
                data: None,
            }),
        }
    }
}

/// Standard JSON-RPC error codes
pub const PARSE_ERROR: i32 = -32700;
#[allow(dead_code)]
pub const INVALID_REQUEST: i32 = -32600;
#[allow(dead_code)]
pub const METHOD_NOT_FOUND: i32 = -32601;
#[allow(dead_code)]
pub const INVALID_PARAMS: i32 = -32602;
#[allow(dead_code)]
pub const INTERNAL_ERROR: i32 = -32603;
pub const NOT_APPROVED: i32 = -32001;

/// Event emitted when a new connection requests approval
#[derive(Debug, Serialize, Clone)]
pub struct ConnectionRequestEvent {
    pub connection_id: String,
    /// Peer address so the user can identify who is asking for access
    pub peer_addr: Option<String>,
}

/// Event emitted when a message is received from an approved client
#[derive(Debug, Serialize, Clone)]
pub struct McpMessageEvent {
    pub connection_id: String,
    pub request: JsonRpcRequest,
}

/// Event emitted when a connection is closed
#[derive(Debug, Serialize, Clone)]
pub struct ConnectionClosedEvent {
    pub connection_id: String,
}

/// Start the MCP WebSocket server
pub async fn start_server(
    state: Arc<McpServerState>,
    app_handle: tauri::AppHandle,
) -> Result<u16, String> {
    // Check if already running
    if *state.running.read().await {
        return Err("Server already running".to_string());
    }

    // Try to bind to default port, then try alternatives
    let listener = find_available_port(DEFAULT_PORT).await?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();

    // Publish the port and a fresh secret where only the user's account can
    // read them, so clients find this server and can check it is this one
    // (PRODUCT_DESIGN.md > Finding Nodus)
    let secret = generate_trust_token();
    let dir = crate::mcp_server_file::default_dir()
        .ok_or("No home folder to publish the MCP server's port in")?;
    crate::mcp_server_file::write(&dir, port, &secret)
        .map_err(|e| format!("Could not publish the MCP server's port: {}", e))?;
    *state.secret.write().await = Some(secret);

    // Create shutdown channel
    let (shutdown_tx, mut shutdown_rx) = mpsc::channel::<()>(1);
    *state.shutdown_tx.lock().await = Some(shutdown_tx);
    *state.running.write().await = true;
    *state.port.write().await = Some(port);

    let state_clone = Arc::clone(&state);
    let app_handle_clone = app_handle.clone();

    tokio::spawn(async move {
        loop {
            tokio::select! {
                result = listener.accept() => {
                    match result {
                        Ok((stream, addr)) => {
                            let conn_id = uuid::Uuid::new_v4().to_string();
                            println!("[MCP] New connection from {}: {}", addr, conn_id);

                            let state_conn = Arc::clone(&state_clone);
                            let app_handle_conn = app_handle_clone.clone();
                            let conn_id_clone = conn_id.clone();

                            tokio::spawn(async move {
                                if let Err(e) = handle_connection(
                                    stream,
                                    conn_id_clone,
                                    state_conn,
                                    app_handle_conn,
                                ).await {
                                    eprintln!("[MCP] Connection error: {}", e);
                                }
                            });
                        }
                        Err(e) => {
                            eprintln!("[MCP] Accept error: {}", e);
                        }
                    }
                }
                _ = shutdown_rx.recv() => {
                    println!("[MCP] Server shutdown requested");
                    break;
                }
            }
        }

        // Cleanup: close every client connection, then drop them
        {
            let mut connections = state_clone.connections.write().await;
            for conn in connections.values() {
                let _ = conn.sender.send(Message::Close(None));
            }
            connections.clear();
        }
        // `stop_server` has already cleared `running` and `port`, so that a
        // caller sees the server gone the moment its stop returns
        println!("[MCP] Server stopped");
    });

    Ok(port)
}

/// Stop the MCP WebSocket server
pub async fn stop_server(state: Arc<McpServerState>) -> Result<(), String> {
    if !*state.running.read().await {
        return Err("Server not running".to_string());
    }

    // Cleared here, before returning. Leaving it to the task that observes the
    // shutdown message meant a status read straight afterwards still named the
    // old port as running, and a start issued straight afterwards - which is
    // what a toggle off and on does - was refused as "already running" by a
    // server that was already shutting down
    // (PRODUCT_DESIGN.md > Stopping the server).
    //
    // The listener itself is dropped when the task leaves its loop a moment
    // later. A restart that overlaps that moment simply binds the next free
    // port, which `find_available_port` already scans for.
    *state.running.write().await = false;
    *state.port.write().await = None;
    if let Some(secret) = state.secret.write().await.take() {
        if let Some(dir) = crate::mcp_server_file::default_dir() {
            crate::mcp_server_file::remove_if_ours(&dir, &secret);
        }
    }

    if let Some(tx) = state.shutdown_tx.lock().await.take() {
        let _ = tx.send(()).await;
    }

    Ok(())
}

/// Approve or reject a connection
pub async fn approve_connection(
    state: Arc<McpServerState>,
    connection_id: &str,
    approved: bool,
) -> Result<(), String> {
    let mut connections = state.connections.write().await;

    let conn = connections
        .get_mut(connection_id)
        .ok_or("Connection not found")?;

    if conn.state != ConnectionState::PendingApproval {
        return Err("Connection already processed".to_string());
    }

    if approved {
        conn.state = ConnectionState::Approved;
        // Issue a trust token so this client reconnects without re-prompting.
        // Only its hash is stored; the token goes to the client.
        let token = generate_trust_token();
        let mut payload = serde_json::json!({
            "status": "approved",
            "message": "Connection approved by user",
        });
        match crate::database::get_pool() {
            Ok(pool) => {
                let hash = crate::checksum::compute_string(&token);
                if let Err(e) = crate::database::mcp_trust::trust(pool, &hash, &conn.label).await {
                    eprintln!("[MCP] Failed to persist trust token: {}", e);
                } else {
                    payload["token"] = serde_json::json!(token);
                }
            }
            Err(e) => eprintln!("[MCP] No database for trust token: {}", e),
        }
        let response = JsonRpcResponse::success(None, payload);
        conn.send_text(serde_json::to_string(&response).unwrap());
        println!("[MCP] Connection {} approved", connection_id);
    } else {
        conn.state = ConnectionState::Rejected;
        // Send the rejection but keep the socket OPEN. Closing it makes the
        // client's auto-reconnect fire (every few seconds), which re-triggers
        // the approval prompt in a loop. Leaving it open in the Rejected state
        // is harmless - send_response refuses anything that is not Approved -
        // and the client gets a single rejection instead of a storm.
        let response = JsonRpcResponse::error(None, NOT_APPROVED, "Connection rejected by user");
        conn.send_text(serde_json::to_string(&response).unwrap());
        println!("[MCP] Connection {} rejected", connection_id);
    }

    Ok(())
}

/// Random 128-bit-plus token for persisted client trust
fn generate_trust_token() -> String {
    format!(
        "{}{}",
        uuid::Uuid::new_v4().simple(),
        uuid::Uuid::new_v4().simple()
    )
}

/// Whether a connection may show the approval prompt now: only a pending
/// client that has proven it runs under the user's account, and only once
fn may_prompt(conn: &McpConnection) -> bool {
    conn.state == ConnectionState::PendingApproval && conn.proven && !conn.prompt_requested
}

/// Whether the `client_proof` in an `authenticate` request answers this
/// connection's challenge (PRODUCT_DESIGN.md > MCP Server)
fn client_proven(secret: Option<&str>, conn: &McpConnection, params: &serde_json::Value) -> bool {
    let Some(secret) = secret else {
        return false;
    };
    params
        .get("client_proof")
        .and_then(|p| p.as_str())
        .is_some_and(|given| {
            crate::mcp_server_file::client_proof_matches(secret, &conn.challenge, given)
        })
}

/// Emit the approval prompt for a pending connection, once
async fn request_prompt(
    state: &Arc<McpServerState>,
    app_handle: &tauri::AppHandle,
    connection_id: &str,
    peer_addr: Option<String>,
) {
    let mut connections = state.connections.write().await;
    let Some(conn) = connections.get_mut(connection_id) else {
        return;
    };
    if !may_prompt(conn) {
        return;
    }
    conn.prompt_requested = true;
    drop(connections);
    let _ = app_handle.emit(
        "mcp-connection-request",
        ConnectionRequestEvent {
            connection_id: connection_id.to_string(),
            peer_addr,
        },
    );
}

/// Send a response to a specific connection
pub async fn send_response(
    state: Arc<McpServerState>,
    connection_id: &str,
    response: &str,
) -> Result<(), String> {
    let connections = state.connections.read().await;

    let conn = connections
        .get(connection_id)
        .ok_or("Connection not found")?;

    if conn.state != ConnectionState::Approved {
        return Err("Connection not approved".to_string());
    }

    conn.sender
        .send(Message::Text(response.to_string().into()))
        .map_err(|e| e.to_string())
}

/// Get list of pending connections
pub async fn get_pending_connections(state: Arc<McpServerState>) -> Vec<String> {
    state
        .connections
        .read()
        .await
        .iter()
        .filter(|(_, c)| c.state == ConnectionState::PendingApproval)
        .map(|(id, _)| id.clone())
        .collect()
}

/// Answer a client's `prove_server` nonce with the proof of the secret, and
/// send the connection's challenge for the client's own proof. Allowed before
/// approval: it reveals nothing about the secret (PRODUCT_DESIGN.md > Finding Nodus).
fn prove_response(
    id: Option<serde_json::Value>,
    secret: Option<&str>,
    challenge: &str,
    params: &serde_json::Value,
) -> JsonRpcResponse {
    let Some(nonce) = params
        .get("nonce")
        .and_then(|n| n.as_str())
        .filter(|n| (16..=256).contains(&n.len()))
    else {
        return JsonRpcResponse::error(
            id,
            INVALID_PARAMS,
            "nonce of 16 to 256 characters required",
        );
    };
    match secret {
        Some(secret) => JsonRpcResponse::success(
            id,
            serde_json::json!({
                "proof": crate::mcp_server_file::proof(secret, nonce),
                "challenge": challenge,
            }),
        ),
        None => JsonRpcResponse::error(id, INTERNAL_ERROR, "Server secret not set"),
    }
}

/// Find an available port starting from the default
async fn find_available_port(start_port: u16) -> Result<TcpListener, String> {
    for port in start_port..start_port + 100 {
        if let Ok(listener) = TcpListener::bind(format!("127.0.0.1:{}", port)).await {
            return Ok(listener);
        }
    }
    Err("No available port found".to_string())
}

/// Reject handshakes carrying an Origin header: those come from browsers,
/// and a malicious web page must not be able to reach the local MCP server.
/// Native MCP clients do not send Origin.
// The large Err variant is imposed by tungstenite's Callback trait
// (ErrorResponse = http::Response<Option<String>>), so it cannot be boxed
#[allow(clippy::result_large_err)]
fn reject_browser_origin(
    request: &tokio_tungstenite::tungstenite::handshake::server::Request,
    response: tokio_tungstenite::tungstenite::handshake::server::Response,
) -> Result<
    tokio_tungstenite::tungstenite::handshake::server::Response,
    tokio_tungstenite::tungstenite::handshake::server::ErrorResponse,
> {
    if request.headers().contains_key("origin") {
        let mut forbidden = tokio_tungstenite::tungstenite::handshake::server::ErrorResponse::new(
            Some("Browser connections are not allowed".to_string()),
        );
        *forbidden.status_mut() = tokio_tungstenite::tungstenite::http::StatusCode::FORBIDDEN;
        return Err(forbidden);
    }
    Ok(response)
}

/// Handle a single WebSocket connection
async fn handle_connection(
    stream: TcpStream,
    connection_id: String,
    state: Arc<McpServerState>,
    app_handle: tauri::AppHandle,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let peer_addr = stream.peer_addr().ok();

    let ws_stream = tokio_tungstenite::accept_hdr_async(stream, reject_browser_origin).await?;
    let (mut ws_sender, mut ws_receiver) = ws_stream.split();

    // Create channel for sending messages to this connection
    let (tx, mut rx) = mpsc::unbounded_channel::<Message>();

    // All connections start pending. A client first proves it can read the
    // server file; then a valid trust token approves it silently, and
    // without one it gets the approval prompt
    println!("[MCP] New connection {} pending", connection_id);

    // Register connection
    {
        let mut connections = state.connections.write().await;
        connections.insert(
            connection_id.clone(),
            McpConnection {
                id: connection_id.clone(),
                state: ConnectionState::PendingApproval,
                sender: tx,
                label: String::new(),
                prompt_requested: false,
                challenge: generate_trust_token(),
                proven: false,
            },
        );
    }

    // No prompt is shown until the client has proven it runs under the
    // user's account; a client that never proves it is never shown
    let peer_addr_str = peer_addr.map(|a| a.to_string());

    // Spawn task to forward outgoing messages
    let conn_id_out = connection_id.clone();
    let outgoing = tokio::spawn(async move {
        while let Some(msg) = rx.recv().await {
            let closing = matches!(msg, Message::Close(_));
            if ws_sender.send(msg).await.is_err() || closing {
                break;
            }
        }
        println!("[MCP] Outgoing handler closed for {}", conn_id_out);
    });

    // Handle incoming messages
    while let Some(msg) = ws_receiver.next().await {
        match msg {
            Ok(Message::Text(text)) => {
                let text_str: String = text.to_string();
                // Parse JSON-RPC request
                match serde_json::from_str::<JsonRpcRequest>(&text_str) {
                    Ok(request) => {
                        // Check connection state
                        let is_approved = {
                            let connections = state.connections.read().await;
                            connections
                                .get(&connection_id)
                                .map(|c| c.state == ConnectionState::Approved)
                                .unwrap_or(false)
                        };

                        if !is_approved {
                            // Before approval, a client may authenticate with
                            // a previously issued trust token or check status;
                            // anything else surfaces the approval prompt
                            let proven = if request.method == "authenticate" {
                                let secret = state.secret.read().await.clone();
                                let mut connections = state.connections.write().await;
                                connections.get_mut(&connection_id).is_some_and(|conn| {
                                    conn.proven = conn.proven
                                        || client_proven(secret.as_deref(), conn, &request.params);
                                    conn.proven
                                })
                            } else {
                                false
                            };
                            let response = if request.method == "authenticate" && !proven {
                                // Refused without a prompt: whoever cannot
                                // read the server file cannot ask the user.
                                // The socket stays open, as on a rejection,
                                // so the client does not reconnect in a loop.
                                if let Some(conn) =
                                    state.connections.write().await.get_mut(&connection_id)
                                {
                                    conn.state = ConnectionState::Rejected;
                                }
                                println!(
                                    "[MCP] Connection {} refused: no client proof",
                                    connection_id
                                );
                                JsonRpcResponse::error(
                                    None,
                                    NOT_APPROVED,
                                    "Nodus refused this connection: the client did not prove it runs under this user's account. Update nodus-mcp-server.",
                                )
                            } else if request.method == "authenticate" {
                                let token = request.params.get("token").and_then(|t| t.as_str());
                                let label = request
                                    .params
                                    .get("label")
                                    .and_then(|l| l.as_str())
                                    .unwrap_or("MCP client")
                                    .to_string();
                                let trusted = match token {
                                    Some(token) => {
                                        let hash = crate::checksum::compute_string(token);
                                        match crate::database::get_pool() {
                                            Ok(pool) => {
                                                crate::database::mcp_trust::verify(pool, &hash)
                                                    .await
                                                    .unwrap_or(false)
                                            }
                                            Err(_) => false,
                                        }
                                    }
                                    None => false,
                                };
                                let mut connections = state.connections.write().await;
                                if let Some(conn) = connections.get_mut(&connection_id) {
                                    conn.label = label;
                                    if trusted {
                                        conn.state = ConnectionState::Approved;
                                    }
                                }
                                drop(connections);
                                if trusted {
                                    println!(
                                        "[MCP] Connection {} trusted via token",
                                        connection_id
                                    );
                                    JsonRpcResponse::success(
                                        request.id.clone(),
                                        serde_json::json!({"status": "approved", "message": "Trusted client"}),
                                    )
                                } else {
                                    request_prompt(
                                        &state,
                                        &app_handle,
                                        &connection_id,
                                        peer_addr_str.clone(),
                                    )
                                    .await;
                                    JsonRpcResponse::success(
                                        request.id.clone(),
                                        serde_json::json!({"status": "pending_approval"}),
                                    )
                                }
                            } else if request.method == "prove_server" {
                                let secret = state.secret.read().await.clone();
                                let challenge = state
                                    .connections
                                    .read()
                                    .await
                                    .get(&connection_id)
                                    .map(|c| c.challenge.clone())
                                    .unwrap_or_default();
                                prove_response(
                                    request.id.clone(),
                                    secret.as_deref(),
                                    &challenge,
                                    &request.params,
                                )
                            } else if request.method == "get_status" {
                                JsonRpcResponse::success(
                                    request.id.clone(),
                                    serde_json::json!({"status": "pending_approval"}),
                                )
                            } else {
                                request_prompt(
                                    &state,
                                    &app_handle,
                                    &connection_id,
                                    peer_addr_str.clone(),
                                )
                                .await;
                                JsonRpcResponse::error(
                                    request.id.clone(),
                                    NOT_APPROVED,
                                    "Connection pending approval",
                                )
                            };
                            if let Some(c) = state.connections.read().await.get(&connection_id) {
                                c.send_text(serde_json::to_string(&response).unwrap());
                            }
                            continue;
                        }

                        // Forward to frontend for handling
                        let _ = app_handle.emit(
                            "mcp-message",
                            McpMessageEvent {
                                connection_id: connection_id.clone(),
                                request,
                            },
                        );
                    }
                    Err(e) => {
                        // Send parse error
                        let response = JsonRpcResponse::error(
                            None,
                            PARSE_ERROR,
                            &format!("Parse error: {}", e),
                        );
                        if let Some(c) = state.connections.read().await.get(&connection_id) {
                            c.send_text(serde_json::to_string(&response).unwrap());
                        }
                    }
                }
            }
            Ok(Message::Close(_)) => {
                println!("[MCP] Connection {} closed by client", connection_id);
                break;
            }
            Ok(Message::Ping(data)) => {
                // Respond with a Pong control frame; a text frame here would
                // corrupt the JSON-RPC stream
                if let Some(c) = state.connections.read().await.get(&connection_id) {
                    let _ = c.sender.send(Message::Pong(data));
                }
            }
            Err(e) => {
                eprintln!("[MCP] WebSocket error for {}: {}", connection_id, e);
                break;
            }
            _ => {}
        }
    }

    // Cleanup
    outgoing.abort();
    state.connections.write().await.remove(&connection_id);

    // Emit disconnection event
    let _ = app_handle.emit(
        "mcp-connection-closed",
        ConnectionClosedEvent {
            connection_id: connection_id.clone(),
        },
    );

    println!("[MCP] Connection {} cleaned up", connection_id);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Stopping reports success when the server has stopped, not when it has
    /// been asked to. The command sent on the shutdown channel and returned,
    /// while the flags saying whether a server runs, and on which port, were
    /// cleared later by the task that observes that message. A status read
    /// straight afterwards still named the old port as running, and a start
    /// issued straight afterwards was refused as "already running" by a server
    /// that was already shutting down
    /// (PRODUCT_DESIGN.md > Stopping the server).
    #[tokio::test]
    async fn stopping_clears_the_state_before_it_returns() {
        let state = Arc::new(McpServerState::new());
        let (tx, _rx) = mpsc::channel::<()>(1);
        *state.running.write().await = true;
        *state.port.write().await = Some(9742);
        *state.shutdown_tx.lock().await = Some(tx);

        stop_server(Arc::clone(&state)).await.unwrap();

        assert!(
            !state.is_running().await,
            "a status read straight after stopping still reported a running server"
        );
        assert_eq!(
            state.get_port().await,
            None,
            "the old port was still reported after stopping"
        );
    }

    /// A second stop has nothing to stop, and says so rather than pretending.
    #[tokio::test]
    async fn stopping_twice_reports_that_nothing_is_running() {
        let state = Arc::new(McpServerState::new());
        let (tx, _rx) = mpsc::channel::<()>(1);
        *state.running.write().await = true;
        *state.shutdown_tx.lock().await = Some(tx);

        stop_server(Arc::clone(&state)).await.unwrap();

        assert!(stop_server(Arc::clone(&state)).await.is_err());
    }

    #[test]
    fn proves_the_secret_for_a_nonce_and_sends_the_challenge() {
        let nonce = "n".repeat(32);
        let response = prove_response(
            Some(serde_json::json!("prove_server")),
            Some("abc"),
            "the-challenge",
            &serde_json::json!({ "nonce": nonce }),
        );
        let result = response.result.unwrap();
        assert_eq!(
            result["proof"],
            crate::mcp_server_file::proof("abc", &nonce)
        );
        assert_eq!(result["challenge"], "the-challenge");
    }

    #[test]
    fn refuses_a_nonce_too_short_to_matter() {
        let response = prove_response(
            None,
            Some("abc"),
            "the-challenge",
            &serde_json::json!({ "nonce": "x" }),
        );
        assert!(response.error.is_some());
    }

    /// The client proof's `client:` prefix cannot occur in a server proof
    /// only while the secret is hexadecimal (PRODUCT_DESIGN.md > MCP Server)
    #[test]
    fn secrets_and_challenges_are_hexadecimal() {
        let token = generate_trust_token();
        assert_eq!(token.len(), 64);
        assert!(token.chars().all(|c| c.is_ascii_hexdigit()));
    }

    fn connection(proven: bool) -> McpConnection {
        let (sender, _receiver) = mpsc::unbounded_channel();
        McpConnection {
            id: "c".to_string(),
            state: ConnectionState::PendingApproval,
            sender,
            label: String::new(),
            prompt_requested: false,
            challenge: generate_trust_token(),
            proven,
        }
    }

    /// A client that has not proven it runs under the user's account never
    /// reaches the approval prompt (PRODUCT_DESIGN.md > MCP Server)
    #[test]
    fn only_a_proven_client_reaches_the_prompt() {
        assert!(!may_prompt(&connection(false)));
        assert!(may_prompt(&connection(true)));

        let mut asked = connection(true);
        asked.prompt_requested = true;
        assert!(!may_prompt(&asked), "the prompt was shown twice");
    }

    #[test]
    fn judges_the_client_proof_against_its_own_challenge() {
        let conn = connection(false);
        let right = crate::mcp_server_file::client_proof("abc", &conn.challenge);
        assert!(client_proven(
            Some("abc"),
            &conn,
            &serde_json::json!({ "client_proof": right })
        ));
        assert!(!client_proven(Some("abc"), &conn, &serde_json::json!({})));
        assert!(!client_proven(
            Some("abc"),
            &conn,
            &serde_json::json!({ "client_proof": crate::mcp_server_file::client_proof("abc", "other") })
        ));
        assert!(!client_proven(
            None,
            &conn,
            &serde_json::json!({ "client_proof": right })
        ));
    }

    #[test]
    fn test_json_rpc_response_success() {
        let response =
            JsonRpcResponse::success(Some(serde_json::json!(1)), serde_json::json!({"ok": true}));
        let json = serde_json::to_string(&response).unwrap();
        assert!(json.contains("\"result\""));
        assert!(!json.contains("\"error\""));
    }

    #[test]
    fn test_json_rpc_response_error() {
        let response =
            JsonRpcResponse::error(Some(serde_json::json!(1)), -32600, "Invalid request");
        let json = serde_json::to_string(&response).unwrap();
        assert!(json.contains("\"error\""));
        assert!(!json.contains("\"result\""));
    }
}
