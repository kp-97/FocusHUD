pub mod client;
pub mod client_sse;
pub mod client_stdio;
pub mod http_util;
pub mod server;
pub mod server_tools;
pub mod types;

#[cfg(test)]
mod tests;

pub use client::McpClientManager;
pub use server::McpServerRuntime;
pub use types::{
    DEFAULT_MCP_SERVER_PORT, MCP_CLIENT_SERVERS_KEY, MCP_SERVER_CONFIG_KEY, McpClientServerConfig,
    McpClientServerStatus, McpServerConfig, McpServerStatus, McpToolSchema, is_mcp_tool_name,
};

pub struct McpState {
    pub server: McpServerRuntime,
    pub client: McpClientManager,
}

impl Default for McpState {
    fn default() -> Self {
        Self::new()
    }
}

impl McpState {
    pub fn new() -> Self {
        Self {
            server: McpServerRuntime::new(),
            client: McpClientManager::new(),
        }
    }
}
