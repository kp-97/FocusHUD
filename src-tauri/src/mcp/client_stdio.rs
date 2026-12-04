use crate::mcp::types::{
    JsonRpcResponse, MCP_PROTOCOL_VERSION, McpClientServerConfig, McpToolSchema,
};
use serde_json::{Value, json};
use std::process::Stdio;
use std::time::Duration;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, Command};

const STDIO_HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(15);
const STDIO_CALL_TIMEOUT: Duration = Duration::from_secs(30);

fn spawn_mcp_process(config: &McpClientServerConfig) -> Result<Child, String> {
    let command = config
        .command
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Stdio MCP server requires a non-empty command".to_string())?;

    let mut cmd = Command::new(command);
    cmd.args(&config.args)
        .envs(&config.env)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true);

    #[cfg(target_os = "windows")]
    {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    cmd.spawn()
        .map_err(|e| format!("Failed to spawn MCP server '{command}': {e}"))
}

async fn send_json_line<W: AsyncWriteExt + Unpin>(
    writer: &mut W,
    msg: &Value,
) -> Result<(), String> {
    let mut line = serde_json::to_string(msg).map_err(|e| format!("Serialize error: {e}"))?;
    line.push('\n');
    writer
        .write_all(line.as_bytes())
        .await
        .map_err(|e| format!("Failed writing to MCP stdio stdin: {e}"))?;
    writer
        .flush()
        .await
        .map_err(|e| format!("Failed flushing MCP stdio stdin: {e}"))
}

async fn read_rpc_response<R: AsyncBufReadExt + Unpin>(
    reader: &mut R,
    expected_id: u64,
) -> Result<JsonRpcResponse, String> {
    let mut line = String::new();
    loop {
        line.clear();
        let n = reader
            .read_line(&mut line)
            .await
            .map_err(|e| format!("Failed reading MCP stdio stdout: {e}"))?;
        if n == 0 {
            return Err("MCP stdio server closed stdout unexpectedly".to_string());
        }
        let trimmed = line.trim();
        if trimmed.is_empty() || !trimmed.starts_with('{') {
            continue;
        }
        if let Ok(resp) = serde_json::from_str::<JsonRpcResponse>(trimmed) {
            if resp.id.as_ref().and_then(|v| v.as_u64()) == Some(expected_id) {
                return Ok(resp);
            }
        }
    }
}

async fn run_stdio_session(
    config: &McpClientServerConfig,
    method: &str,
    params: Value,
    timeout: Duration,
) -> Result<Value, String> {
    let mut child = spawn_mcp_process(config)?;
    let mut stdin = child
        .stdin
        .take()
        .ok_or_else(|| "Failed to capture MCP server stdin".to_string())?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Failed to capture MCP server stdout".to_string())?;
    let mut reader = BufReader::new(stdout);

    let fut = async {
        // 1. Initialize handshake
        let init_req = json!({
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": MCP_PROTOCOL_VERSION,
                "capabilities": {},
                "clientInfo": {
                    "name": "FocusHUD",
                    "version": env!("CARGO_PKG_VERSION")
                }
            }
        });
        send_json_line(&mut stdin, &init_req).await?;
        let init_resp = read_rpc_response(&mut reader, 1).await?;
        if let Some(err) = init_resp.error {
            return Err(format!(
                "MCP initialize failed ({}): {}",
                err.code, err.message
            ));
        }

        // 2. Send initialized notification
        let init_notif = json!({
            "jsonrpc": "2.0",
            "method": "notifications/initialized"
        });
        send_json_line(&mut stdin, &init_notif).await?;

        // 3. Send target request
        let target_req = json!({
            "jsonrpc": "2.0",
            "id": 2,
            "method": method,
            "params": params
        });
        send_json_line(&mut stdin, &target_req).await?;
        let resp = read_rpc_response(&mut reader, 2).await?;
        if let Some(err) = resp.error {
            return Err(format!(
                "MCP {method} failed ({}): {}",
                err.code, err.message
            ));
        }

        Ok(resp.result.unwrap_or_else(|| json!({})))
    };

    let result = tokio::time::timeout(timeout, fut)
        .await
        .map_err(|_| format!("MCP stdio server '{}' timed out on {method}", config.name))?;

    let _ = child.kill().await;
    result
}

pub async fn list_tools_stdio(
    config: &McpClientServerConfig,
) -> Result<Vec<McpToolSchema>, String> {
    let result =
        run_stdio_session(config, "tools/list", json!({}), STDIO_HANDSHAKE_TIMEOUT).await?;
    let tools_val = result.get("tools").cloned().unwrap_or_else(|| json!([]));
    serde_json::from_value::<Vec<McpToolSchema>>(tools_val)
        .map_err(|e| format!("Failed to parse tools/list response: {e}"))
}

pub async fn call_tool_stdio(
    config: &McpClientServerConfig,
    tool_name: &str,
    arguments: Value,
) -> Result<Value, String> {
    run_stdio_session(
        config,
        "tools/call",
        json!({
            "name": tool_name,
            "arguments": arguments
        }),
        STDIO_CALL_TIMEOUT,
    )
    .await
}
