use crate::mcp::http_util::{is_authorized, read_http_request, write_http_response};
use crate::mcp::server_tools::{get_mcp_server_tools, handle_mcp_jsonrpc};
use crate::mcp::types::{JsonRpcRequest, JsonRpcResponse, McpServerConfig, McpServerStatus};
use rusqlite::Connection;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tauri::AppHandle;
use tokio::io::AsyncWriteExt;
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{mpsc, watch};

type SessionMap = Arc<Mutex<HashMap<String, mpsc::UnboundedSender<String>>>>;
static SESSION_SEQ: AtomicU64 = AtomicU64::new(1);

pub type DbProvider = Arc<dyn Fn() -> Result<Connection, String> + Send + Sync>;

struct RunningServer {
    port: u16,
    auth_enabled: bool,
    shutdown_tx: watch::Sender<bool>,
}

pub struct McpServerRuntime {
    running: Mutex<Option<RunningServer>>,
    last_error: Mutex<Option<String>>,
    last_config: Mutex<McpServerConfig>,
}

impl Default for McpServerRuntime {
    fn default() -> Self {
        Self::new()
    }
}

impl McpServerRuntime {
    pub fn new() -> Self {
        Self {
            running: Mutex::new(None),
            last_error: Mutex::new(None),
            last_config: Mutex::new(McpServerConfig::default()),
        }
    }

    pub async fn start_with_provider(
        &self,
        config: McpServerConfig,
        db_provider: DbProvider,
        app: Option<AppHandle>,
    ) -> Result<McpServerStatus, String> {
        self.stop();

        let bind_addr = format!("127.0.0.1:{}", config.port);
        let listener = match TcpListener::bind(&bind_addr).await {
            Ok(l) => l,
            Err(e) => {
                let err_msg = format!("Failed to bind MCP server on {bind_addr}: {e}");
                if let Ok(mut guard) = self.last_error.lock() {
                    *guard = Some(err_msg.clone());
                }
                return Err(err_msg);
            }
        };

        let actual_port = listener
            .local_addr()
            .map(|a| a.port())
            .unwrap_or(config.port);

        let token = config
            .bearer_token
            .as_ref()
            .map(|t| t.trim().to_string())
            .filter(|t| !t.is_empty());
        let auth_enabled = token.is_some();

        let (shutdown_tx, mut shutdown_rx) = watch::channel(false);
        let sessions: SessionMap = Arc::new(Mutex::new(HashMap::new()));

        let mut stored_config = config.clone();
        stored_config.port = actual_port;
        if let Ok(mut guard) = self.last_config.lock() {
            *guard = stored_config;
        }
        if let Ok(mut guard) = self.last_error.lock() {
            *guard = None;
        }
        if let Ok(mut guard) = self.running.lock() {
            *guard = Some(RunningServer {
                port: actual_port,
                auth_enabled,
                shutdown_tx,
            });
        }

        tokio::spawn(async move {
            loop {
                tokio::select! {
                    _ = shutdown_rx.changed() => {
                        if *shutdown_rx.borrow() {
                            break;
                        }
                    }
                    accept_res = listener.accept() => {
                        match accept_res {
                            Ok((stream, _peer)) => {
                                let db_prov = Arc::clone(&db_provider);
                                let app_clone = app.clone();
                                let token_clone = token.clone();
                                let sessions_clone = Arc::clone(&sessions);
                                let mut conn_shutdown = shutdown_rx.clone();
                                tokio::spawn(async move {
                                    let _ = handle_connection(
                                        stream,
                                        db_prov,
                                        app_clone,
                                        token_clone,
                                        sessions_clone,
                                        &mut conn_shutdown,
                                    ).await;
                                });
                            }
                            Err(_) => break,
                        }
                    }
                }
            }
        });

        Ok(self.status())
    }

    pub fn stop(&self) {
        if let Ok(mut guard) = self.running.lock() {
            if let Some(srv) = guard.take() {
                let _ = srv.shutdown_tx.send(true);
            }
        }
    }

    pub fn status(&self) -> McpServerStatus {
        let cfg = self
            .last_config
            .lock()
            .map(|g| g.clone())
            .unwrap_or_default();
        let last_error = self.last_error.lock().ok().and_then(|g| g.clone());
        let tool_count = get_mcp_server_tools().len();

        if let Ok(guard) = self.running.lock() {
            if let Some(srv) = guard.as_ref() {
                return McpServerStatus {
                    running: true,
                    port: srv.port,
                    endpoint_url: format!("http://127.0.0.1:{}/mcp", srv.port),
                    sse_url: format!("http://127.0.0.1:{}/sse", srv.port),
                    auth_enabled: srv.auth_enabled,
                    tool_count,
                    last_error: None,
                };
            }
        }

        McpServerStatus {
            running: false,
            port: cfg.port,
            endpoint_url: format!("http://127.0.0.1:{}/mcp", cfg.port),
            sse_url: format!("http://127.0.0.1:{}/sse", cfg.port),
            auth_enabled: cfg
                .bearer_token
                .as_deref()
                .map(|t| !t.trim().is_empty())
                .unwrap_or(false),
            tool_count,
            last_error,
        }
    }
}

async fn handle_connection(
    mut stream: TcpStream,
    db_provider: DbProvider,
    app: Option<AppHandle>,
    expected_token: Option<String>,
    sessions: SessionMap,
    shutdown_rx: &mut watch::Receiver<bool>,
) -> Result<(), String> {
    let req = read_http_request(&mut stream).await?;

    if req.method == "OPTIONS" {
        return write_http_response(&mut stream, "204 No Content", "text/plain", "").await;
    }

    if !is_authorized(&req.headers, expected_token.as_deref()) {
        let body = serde_json::json!({
            "error": "Unauthorized: invalid or missing Bearer token"
        })
        .to_string();
        return write_http_response(&mut stream, "401 Unauthorized", "application/json", &body)
            .await;
    }

    match (req.method.as_str(), req.path.as_str()) {
        ("GET", "/health") => {
            let body = serde_json::json!({
                "status": "ok",
                "server": "FocusHUD MCP",
                "version": env!("CARGO_PKG_VERSION"),
                "tools": get_mcp_server_tools().len()
            })
            .to_string();
            write_http_response(&mut stream, "200 OK", "application/json", &body).await
        }
        ("POST", "/mcp") | ("POST", "/") => {
            handle_streamable_http(&mut stream, &req.body, &db_provider, app.as_ref()).await
        }
        ("GET", "/sse") => handle_sse_stream(&mut stream, sessions, shutdown_rx).await,
        ("POST", "/messages") => {
            handle_sse_message(
                &mut stream,
                &req.query,
                &req.body,
                &db_provider,
                app.as_ref(),
                sessions,
            )
            .await
        }
        _ => {
            let body = serde_json::json!({ "error": "Not Found" }).to_string();
            write_http_response(&mut stream, "404 Not Found", "application/json", &body).await
        }
    }
}

async fn handle_streamable_http(
    stream: &mut TcpStream,
    body: &[u8],
    db_provider: &DbProvider,
    app: Option<&AppHandle>,
) -> Result<(), String> {
    let rpc_req: JsonRpcRequest = match serde_json::from_slice(body) {
        Ok(r) => r,
        Err(e) => {
            let err_resp = JsonRpcResponse::err(None, -32700, format!("Parse error: {e}"));
            let json_str = serde_json::to_string(&err_resp).unwrap_or_default();
            return write_http_response(stream, "400 Bad Request", "application/json", &json_str)
                .await;
        }
    };

    let conn = match (db_provider)() {
        Ok(c) => c,
        Err(e) => {
            let err_resp = JsonRpcResponse::err(rpc_req.id, -32603, format!("Database error: {e}"));
            let json_str = serde_json::to_string(&err_resp).unwrap_or_default();
            return write_http_response(
                stream,
                "500 Internal Server Error",
                "application/json",
                &json_str,
            )
            .await;
        }
    };

    match handle_mcp_jsonrpc(&conn, app, &rpc_req) {
        Some(rpc_resp) => {
            let json_str = serde_json::to_string(&rpc_resp).unwrap_or_default();
            write_http_response(stream, "200 OK", "application/json", &json_str).await
        }
        None => write_http_response(stream, "202 Accepted", "application/json", "").await,
    }
}

async fn handle_sse_stream(
    stream: &mut TcpStream,
    sessions: SessionMap,
    shutdown_rx: &mut watch::Receiver<bool>,
) -> Result<(), String> {
    let seq = SESSION_SEQ.fetch_add(1, Ordering::Relaxed);
    let session_id = format!("sess_{seq}");
    let (tx, mut rx) = mpsc::unbounded_channel::<String>();

    if let Ok(mut map) = sessions.lock() {
        map.insert(session_id.clone(), tx);
    }

    let headers = "HTTP/1.1 200 OK\r\n\
        Content-Type: text/event-stream\r\n\
        Cache-Control: no-cache\r\n\
        Connection: keep-alive\r\n\
        Access-Control-Allow-Origin: *\r\n\r\n";
    stream
        .write_all(headers.as_bytes())
        .await
        .map_err(|e| e.to_string())?;

    let endpoint_event = format!("event: endpoint\ndata: /messages?sessionId={session_id}\n\n");
    stream
        .write_all(endpoint_event.as_bytes())
        .await
        .map_err(|e| e.to_string())?;

    let mut keepalive = tokio::time::interval(std::time::Duration::from_secs(20));

    loop {
        tokio::select! {
            _ = shutdown_rx.changed() => {
                if *shutdown_rx.borrow() {
                    break;
                }
            }
            _ = keepalive.tick() => {
                if stream.write_all(b": keepalive\n\n").await.is_err() {
                    break;
                }
            }
            maybe_msg = rx.recv() => {
                match maybe_msg {
                    Some(msg) => {
                        let frame = format!("event: message\ndata: {msg}\n\n");
                        if stream.write_all(frame.as_bytes()).await.is_err() {
                            break;
                        }
                    }
                    None => break,
                }
            }
        }
    }

    if let Ok(mut map) = sessions.lock() {
        map.remove(&session_id);
    }
    Ok(())
}

async fn handle_sse_message(
    stream: &mut TcpStream,
    query: &HashMap<String, String>,
    body: &[u8],
    db_provider: &DbProvider,
    app: Option<&AppHandle>,
    sessions: SessionMap,
) -> Result<(), String> {
    let Some(session_id) = query.get("sessionId") else {
        let body = serde_json::json!({ "error": "Missing sessionId query parameter" }).to_string();
        return write_http_response(stream, "400 Bad Request", "application/json", &body).await;
    };

    let sender = sessions
        .lock()
        .ok()
        .and_then(|map| map.get(session_id).cloned());
    let Some(tx) = sender else {
        let body = serde_json::json!({ "error": "Unknown or expired SSE sessionId" }).to_string();
        return write_http_response(stream, "404 Not Found", "application/json", &body).await;
    };

    let rpc_req: JsonRpcRequest = match serde_json::from_slice(body) {
        Ok(r) => r,
        Err(e) => {
            let err_resp = JsonRpcResponse::err(None, -32700, format!("Parse error: {e}"));
            let _ = tx.send(serde_json::to_string(&err_resp).unwrap_or_default());
            return write_http_response(stream, "400 Bad Request", "application/json", "").await;
        }
    };

    let conn = match (db_provider)() {
        Ok(c) => c,
        Err(e) => {
            let err_resp = JsonRpcResponse::err(rpc_req.id, -32603, format!("Database error: {e}"));
            let _ = tx.send(serde_json::to_string(&err_resp).unwrap_or_default());
            return write_http_response(
                stream,
                "500 Internal Server Error",
                "application/json",
                "",
            )
            .await;
        }
    };

    if let Some(rpc_resp) = handle_mcp_jsonrpc(&conn, app, &rpc_req) {
        let _ = tx.send(serde_json::to_string(&rpc_resp).unwrap_or_default());
    }

    write_http_response(stream, "202 Accepted", "application/json", "").await
}
