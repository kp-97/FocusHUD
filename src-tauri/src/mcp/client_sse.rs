use crate::mcp::types::{
    JsonRpcResponse, MCP_PROTOCOL_VERSION, McpClientServerConfig, McpToolSchema,
};
use futures_util::StreamExt;
use reqwest::Client;
use serde_json::{Value, json};
use std::time::Duration;

const HTTP_TIMEOUT: Duration = Duration::from_secs(20);

fn build_client() -> Result<Client, String> {
    Client::builder()
        .timeout(HTTP_TIMEOUT)
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))
}

fn apply_auth(req: reqwest::RequestBuilder, bearer_token: Option<&str>) -> reqwest::RequestBuilder {
    if let Some(tok) = bearer_token.map(str::trim).filter(|t| !t.is_empty()) {
        req.header("Authorization", format!("Bearer {tok}"))
    } else {
        req
    }
}

fn parse_sse_jsonrpc(body: &str, expected_id: u64) -> Option<JsonRpcResponse> {
    for line in body.lines() {
        let trimmed = line.trim();
        if let Some(data) = trimmed.strip_prefix("data:") {
            let payload = data.trim();
            if let Ok(resp) = serde_json::from_str::<JsonRpcResponse>(payload) {
                if resp.id.as_ref().and_then(|v| v.as_u64()) == Some(expected_id) {
                    return Some(resp);
                }
            }
        }
    }
    None
}

async fn post_streamable_http(
    client: &Client,
    url: &str,
    bearer_token: Option<&str>,
    body: &Value,
    expected_id: u64,
) -> Result<JsonRpcResponse, String> {
    let req = apply_auth(
        client
            .post(url)
            .header("Content-Type", "application/json")
            .header("Accept", "application/json, text/event-stream"),
        bearer_token,
    )
    .json(body);

    let res = req
        .send()
        .await
        .map_err(|e| format!("MCP HTTP request to '{url}' failed: {e}"))?;

    let status = res.status();
    let content_type = res
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_ascii_lowercase();
    let text = res
        .text()
        .await
        .map_err(|e| format!("Failed reading MCP HTTP response: {e}"))?;

    if !status.is_success() {
        return Err(format!("MCP server returned HTTP {status}: {text}"));
    }

    if content_type.contains("text/event-stream") {
        parse_sse_jsonrpc(&text, expected_id)
            .ok_or_else(|| "No matching JSON-RPC response in SSE body".to_string())
    } else {
        serde_json::from_str::<JsonRpcResponse>(&text)
            .map_err(|e| format!("Invalid JSON-RPC response: {e}"))
    }
}

fn resolve_sse_message_url(base_sse_url: &str, endpoint_data: &str) -> String {
    let trimmed = endpoint_data.trim();
    if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        return trimmed.to_string();
    }
    if let Ok(parsed) = reqwest::Url::parse(base_sse_url) {
        if let Ok(joined) = parsed.join(trimmed) {
            return joined.to_string();
        }
    }
    trimmed.to_string()
}

async fn run_legacy_sse_request(
    client: &Client,
    sse_url: &str,
    bearer_token: Option<&str>,
    method: &str,
    params: Value,
) -> Result<Value, String> {
    let res = apply_auth(
        client.get(sse_url).header("Accept", "text/event-stream"),
        bearer_token,
    )
    .send()
    .await
    .map_err(|e| format!("Failed to connect to SSE endpoint '{sse_url}': {e}"))?;

    if !res.status().is_success() {
        let status = res.status();
        let text = res.text().await.unwrap_or_default();
        return Err(format!("MCP SSE endpoint returned HTTP {status}: {text}"));
    }

    let mut stream = res.bytes_stream();
    let mut buffer = String::new();
    let mut current_event = String::new();
    let mut message_endpoint: Option<String> = None;

    // 1. Read until we receive `event: endpoint`
    let endpoint_timeout = tokio::time::timeout(Duration::from_secs(10), async {
        while let Some(chunk) = stream.next().await {
            let bytes = chunk.map_err(|e| format!("SSE stream error: {e}"))?;
            buffer.push_str(&String::from_utf8_lossy(&bytes));
            while let Some(idx) = buffer.find('\n') {
                let line = buffer[..idx].trim().to_string();
                buffer = buffer[idx + 1..].to_string();
                if let Some(ev) = line.strip_prefix("event:") {
                    current_event = ev.trim().to_string();
                } else if let Some(data) = line.strip_prefix("data:") {
                    if current_event == "endpoint" || message_endpoint.is_none() {
                        let data_trimmed = data.trim();
                        if !data_trimmed.is_empty() && !data_trimmed.starts_with('{') {
                            message_endpoint = Some(resolve_sse_message_url(sse_url, data_trimmed));
                            return Ok::<(), String>(());
                        }
                    }
                }
            }
        }
        Err("SSE stream closed before sending endpoint event".to_string())
    })
    .await
    .map_err(|_| "Timed out waiting for MCP SSE endpoint event".to_string())?;
    endpoint_timeout?;

    let post_url = message_endpoint
        .ok_or_else(|| "MCP SSE server did not provide a message endpoint".to_string())?;

    // 2. Send initialize + target request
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
    let _ = apply_auth(client.post(&post_url), bearer_token)
        .json(&init_req)
        .send()
        .await
        .map_err(|e| format!("Failed sending SSE initialize: {e}"))?;

    let target_req = json!({
        "jsonrpc": "2.0",
        "id": 2,
        "method": method,
        "params": params
    });
    let post_res = apply_auth(client.post(&post_url), bearer_token)
        .json(&target_req)
        .send()
        .await
        .map_err(|e| format!("Failed sending SSE {method}: {e}"))?;
    if !post_res.status().is_success() {
        let st = post_res.status();
        let txt = post_res.text().await.unwrap_or_default();
        return Err(format!("MCP SSE message POST returned HTTP {st}: {txt}"));
    }

    // 3. Read SSE stream for id=2 response
    let resp = tokio::time::timeout(Duration::from_secs(15), async {
        while let Some(chunk) = stream.next().await {
            let bytes = chunk.map_err(|e| format!("SSE read error: {e}"))?;
            buffer.push_str(&String::from_utf8_lossy(&bytes));
            while let Some(idx) = buffer.find('\n') {
                let line = buffer[..idx].trim().to_string();
                buffer = buffer[idx + 1..].to_string();
                if let Some(data) = line.strip_prefix("data:") {
                    if let Ok(rpc) = serde_json::from_str::<JsonRpcResponse>(data.trim()) {
                        if rpc.id.as_ref().and_then(|v| v.as_u64()) == Some(2) {
                            return Ok::<JsonRpcResponse, String>(rpc);
                        }
                    }
                }
            }
        }
        Err("SSE stream closed before returning tool response".to_string())
    })
    .await
    .map_err(|_| format!("Timed out waiting for MCP SSE response to {method}"))??;

    if let Some(err) = resp.error {
        return Err(format!(
            "MCP {method} failed ({}): {}",
            err.code, err.message
        ));
    }
    Ok(resp.result.unwrap_or_else(|| json!({})))
}

async fn run_sse_or_http_request(
    config: &McpClientServerConfig,
    method: &str,
    params: Value,
) -> Result<Value, String> {
    let url = config
        .url
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "SSE/HTTP MCP server requires a non-empty URL".to_string())?;
    let client = build_client()?;
    let token = config.bearer_token.as_deref();

    if url.trim_end_matches('/').ends_with("/sse") {
        return run_legacy_sse_request(&client, url, token, method, params).await;
    }

    // Try Streamable HTTP JSON-RPC first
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
    match post_streamable_http(&client, url, token, &init_req, 1).await {
        Ok(init_resp) => {
            if let Some(err) = init_resp.error {
                return Err(format!(
                    "MCP initialize failed ({}): {}",
                    err.code, err.message
                ));
            }
            let target_req = json!({
                "jsonrpc": "2.0",
                "id": 2,
                "method": method,
                "params": params
            });
            let resp = post_streamable_http(&client, url, token, &target_req, 2).await?;
            if let Some(err) = resp.error {
                return Err(format!(
                    "MCP {method} failed ({}): {}",
                    err.code, err.message
                ));
            }
            Ok(resp.result.unwrap_or_else(|| json!({})))
        }
        Err(first_err) => {
            // Fallback to legacy SSE if the server doesn't accept POST
            if first_err.contains("405") || first_err.contains("404") {
                run_legacy_sse_request(&client, url, token, method, params).await
            } else {
                Err(first_err)
            }
        }
    }
}

pub async fn list_tools_sse(config: &McpClientServerConfig) -> Result<Vec<McpToolSchema>, String> {
    let result = run_sse_or_http_request(config, "tools/list", json!({})).await?;
    let tools_val = result.get("tools").cloned().unwrap_or_else(|| json!([]));
    serde_json::from_value::<Vec<McpToolSchema>>(tools_val)
        .map_err(|e| format!("Failed to parse tools/list response: {e}"))
}

pub async fn call_tool_sse(
    config: &McpClientServerConfig,
    tool_name: &str,
    arguments: Value,
) -> Result<Value, String> {
    run_sse_or_http_request(
        config,
        "tools/call",
        json!({
            "name": tool_name,
            "arguments": arguments
        }),
    )
    .await
}
