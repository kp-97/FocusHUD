use crate::ai::models::ToolDefinition;
use crate::mcp::client_sse::{call_tool_sse, list_tools_sse};
use crate::mcp::client_stdio::{call_tool_stdio, list_tools_stdio};
use crate::mcp::types::{
    McpClientServerConfig, McpClientServerStatus, McpToolSchema, qualify_mcp_tool_name,
};
use serde_json::{Value, json};
use std::collections::HashMap;
use std::sync::Mutex;

#[derive(Debug, Clone)]
struct ToolRoute {
    server_id: String,
    tool_name: String,
}

#[derive(Default)]
pub struct McpClientManager {
    configs: Mutex<Vec<McpClientServerConfig>>,
    statuses: Mutex<HashMap<String, McpClientServerStatus>>,
    routes: Mutex<HashMap<String, ToolRoute>>,
}

impl McpClientManager {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn set_configs(&self, servers: Vec<McpClientServerConfig>) {
        let valid_ids: std::collections::HashSet<String> =
            servers.iter().map(|s| s.id.clone()).collect();
        if let Ok(mut cfg_guard) = self.configs.lock() {
            *cfg_guard = servers;
        }
        if let Ok(mut st_guard) = self.statuses.lock() {
            st_guard.retain(|id, _| valid_ids.contains(id));
        }
        self.rebuild_routes();
    }

    pub fn get_configs(&self) -> Vec<McpClientServerConfig> {
        self.configs.lock().map(|g| g.clone()).unwrap_or_default()
    }

    pub fn get_statuses(&self) -> Vec<McpClientServerStatus> {
        let configs = self.get_configs();
        let map = self.statuses.lock().map(|g| g.clone()).unwrap_or_default();

        configs
            .into_iter()
            .map(|cfg| {
                if let Some(existing) = map.get(&cfg.id) {
                    let mut st = existing.clone();
                    st.name = cfg.name;
                    st.enabled = cfg.enabled;
                    st.transport = cfg.transport;
                    st
                } else {
                    McpClientServerStatus {
                        id: cfg.id,
                        name: cfg.name,
                        enabled: cfg.enabled,
                        transport: cfg.transport,
                        connected: false,
                        tools: Vec::new(),
                        last_error: None,
                    }
                }
            })
            .collect()
    }

    /// Connects to a single MCP server, fetches its tools via `tools/list`,
    /// updates cached status/routes, and returns the resulting status.
    pub async fn connect_and_discover(
        &self,
        config: &McpClientServerConfig,
    ) -> McpClientServerStatus {
        let transport = config.transport.trim().to_ascii_lowercase();
        let res = match transport.as_str() {
            "stdio" => list_tools_stdio(config).await,
            "sse" | "http" => list_tools_sse(config).await,
            other => Err(format!("Unsupported MCP transport: {other}")),
        };

        let status = match res {
            Ok(tools) => McpClientServerStatus {
                id: config.id.clone(),
                name: config.name.clone(),
                enabled: config.enabled,
                transport: config.transport.clone(),
                connected: true,
                tools,
                last_error: None,
            },
            Err(err) => McpClientServerStatus {
                id: config.id.clone(),
                name: config.name.clone(),
                enabled: config.enabled,
                transport: config.transport.clone(),
                connected: false,
                tools: Vec::new(),
                last_error: Some(err),
            },
        };

        if let Ok(mut st_guard) = self.statuses.lock() {
            st_guard.insert(config.id.clone(), status.clone());
        }
        self.rebuild_routes();
        status
    }

    /// Connects to all enabled MCP servers and refreshes their discovered tools.
    pub async fn refresh_all(&self) -> Vec<McpClientServerStatus> {
        let configs = self.get_configs();
        let mut results = Vec::with_capacity(configs.len());

        for cfg in &configs {
            if cfg.enabled {
                results.push(self.connect_and_discover(cfg).await);
            } else {
                let st = McpClientServerStatus {
                    id: cfg.id.clone(),
                    name: cfg.name.clone(),
                    enabled: false,
                    transport: cfg.transport.clone(),
                    connected: false,
                    tools: Vec::new(),
                    last_error: None,
                };
                if let Ok(mut st_guard) = self.statuses.lock() {
                    st_guard.insert(cfg.id.clone(), st.clone());
                }
                results.push(st);
            }
        }
        self.rebuild_routes();
        results
    }

    /// Translates all discovered tools from enabled & connected external MCP servers
    /// into FocusHUD `ToolDefinition` schemas ready for Ollama, OpenAI, Anthropic, and Gemini.
    pub fn list_llm_tools(&self) -> Vec<ToolDefinition> {
        let configs = self.get_configs();
        let statuses = self.statuses.lock().map(|g| g.clone()).unwrap_or_default();

        let mut defs = Vec::new();
        for cfg in configs {
            if !cfg.enabled {
                continue;
            }
            if let Some(st) = statuses.get(&cfg.id) {
                if !st.connected {
                    continue;
                }
                for tool in &st.tools {
                    defs.push(translate_mcp_tool_to_llm(&cfg, tool));
                }
            }
        }
        defs
    }

    /// Routes an LLM tool invocation (`mcp__<server>__<tool>`) to the owning external MCP server
    /// via `tools/call` and formats the MCP content blocks for the LLM.
    pub async fn call_remote_tool(
        &self,
        qualified_name: &str,
        arguments_json: &str,
    ) -> Result<String, String> {
        let route = self
            .routes
            .lock()
            .ok()
            .and_then(|map| map.get(qualified_name).cloned())
            .ok_or_else(|| format!("Unknown or disconnected MCP tool: {qualified_name}"))?;

        let server_cfg = self
            .get_configs()
            .into_iter()
            .find(|c| c.id == route.server_id && c.enabled)
            .ok_or_else(|| {
                format!(
                    "MCP server '{}' is not enabled or configured",
                    route.server_id
                )
            })?;

        let args_val: Value = if arguments_json.trim().is_empty() {
            json!({})
        } else {
            serde_json::from_str(arguments_json).unwrap_or_else(|_| json!({}))
        };

        let transport = server_cfg.transport.trim().to_ascii_lowercase();
        let raw_result = match transport.as_str() {
            "stdio" => call_tool_stdio(&server_cfg, &route.tool_name, args_val).await?,
            "sse" | "http" => call_tool_sse(&server_cfg, &route.tool_name, args_val).await?,
            other => return Err(format!("Unsupported MCP transport: {other}")),
        };

        Ok(format_mcp_call_result(&raw_result))
    }

    fn rebuild_routes(&self) {
        let configs = self.get_configs();
        let statuses = self.statuses.lock().map(|g| g.clone()).unwrap_or_default();

        let mut new_routes = HashMap::new();
        for cfg in configs {
            if !cfg.enabled {
                continue;
            }
            if let Some(st) = statuses.get(&cfg.id) {
                if !st.connected {
                    continue;
                }
                for tool in &st.tools {
                    let qname = qualify_mcp_tool_name(&cfg.id, &tool.name);
                    new_routes.insert(
                        qname,
                        ToolRoute {
                            server_id: cfg.id.clone(),
                            tool_name: tool.name.clone(),
                        },
                    );
                }
            }
        }

        if let Ok(mut guard) = self.routes.lock() {
            *guard = new_routes;
        }
    }
}

pub fn translate_mcp_tool_to_llm(
    server: &McpClientServerConfig,
    tool: &McpToolSchema,
) -> ToolDefinition {
    let qualified = qualify_mcp_tool_name(&server.id, &tool.name);
    let desc = match tool.description.as_deref().map(str::trim) {
        Some(d) if !d.is_empty() => format!("[MCP: {}] {d}", server.name),
        _ => format!("[MCP: {}] Tool {}", server.name, tool.name),
    };
    let parameters = if tool.input_schema.is_object() {
        tool.input_schema.clone()
    } else {
        json!({ "type": "object", "properties": {} })
    };

    ToolDefinition {
        name: qualified,
        description: desc,
        parameters,
    }
}

pub fn format_mcp_call_result(result: &Value) -> String {
    let is_error = result
        .get("isError")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);

    if let Some(content) = result.get("content").and_then(|c| c.as_array()) {
        let texts: Vec<String> = content
            .iter()
            .map(|item| {
                if let Some(text) = item.get("text").and_then(|t| t.as_str()) {
                    text.to_string()
                } else if let Some(data) = item.get("data").and_then(|d| d.as_str()) {
                    let mime = item
                        .get("mimeType")
                        .and_then(|m| m.as_str())
                        .unwrap_or("application/octet-stream");
                    format!("[{mime} data: {} bytes]", data.len())
                } else {
                    item.to_string()
                }
            })
            .collect();

        if !texts.is_empty() {
            let joined = texts.join("\n");
            if is_error {
                return json!({ "status": "error", "error": joined }).to_string();
            }
            return joined;
        }
    }

    if is_error {
        json!({ "status": "error", "error": result.to_string() }).to_string()
    } else {
        result.to_string()
    }
}
