use crate::ai::models::ToolDefinition;
use crate::db::init_db;
use crate::mcp::server::DbProvider;
use crate::mcp::{
    MCP_CLIENT_SERVERS_KEY, MCP_SERVER_CONFIG_KEY, McpClientServerConfig, McpClientServerStatus,
    McpServerConfig, McpServerStatus, McpState,
};
use std::sync::Arc;
use tauri::{AppHandle, State, command};

pub fn load_server_config_from_db(app: &AppHandle) -> McpServerConfig {
    let Ok(conn) = init_db(app) else {
        return McpServerConfig::default();
    };
    crate::db::queries::get_setting(&conn, MCP_SERVER_CONFIG_KEY)
        .ok()
        .flatten()
        .and_then(|raw| serde_json::from_str::<McpServerConfig>(&raw).ok())
        .unwrap_or_default()
}

pub fn load_client_servers_from_db(app: &AppHandle) -> Vec<McpClientServerConfig> {
    let Ok(conn) = init_db(app) else {
        return Vec::new();
    };
    crate::db::queries::get_setting(&conn, MCP_CLIENT_SERVERS_KEY)
        .ok()
        .flatten()
        .and_then(|raw| serde_json::from_str::<Vec<McpClientServerConfig>>(&raw).ok())
        .unwrap_or_default()
}

pub fn make_app_db_provider(app: AppHandle) -> DbProvider {
    Arc::new(move || init_db(&app).map_err(|e| e.to_string()))
}

#[command]
pub fn get_mcp_server_config(app: AppHandle) -> Result<McpServerConfig, String> {
    Ok(load_server_config_from_db(&app))
}

#[command]
pub async fn save_mcp_server_config(
    app: AppHandle,
    state: State<'_, McpState>,
    config: McpServerConfig,
) -> Result<McpServerStatus, String> {
    let conn = init_db(&app).map_err(|e| e.to_string())?;
    let serialized = serde_json::to_string(&config).map_err(|e| e.to_string())?;
    crate::db::queries::set_setting(&conn, MCP_SERVER_CONFIG_KEY, &serialized)
        .map_err(|e| e.to_string())?;

    if config.enabled {
        let provider = make_app_db_provider(app.clone());
        state
            .server
            .start_with_provider(config, provider, Some(app))
            .await
    } else {
        state.server.stop();
        Ok(state.server.status())
    }
}

#[command]
pub fn get_mcp_server_status(state: State<'_, McpState>) -> Result<McpServerStatus, String> {
    Ok(state.server.status())
}

#[command]
pub async fn start_mcp_server(
    app: AppHandle,
    state: State<'_, McpState>,
) -> Result<McpServerStatus, String> {
    let mut cfg = load_server_config_from_db(&app);
    cfg.enabled = true;
    let conn = init_db(&app).map_err(|e| e.to_string())?;
    if let Ok(serialized) = serde_json::to_string(&cfg) {
        let _ = crate::db::queries::set_setting(&conn, MCP_SERVER_CONFIG_KEY, &serialized);
    }
    let provider = make_app_db_provider(app.clone());
    state
        .server
        .start_with_provider(cfg, provider, Some(app))
        .await
}

#[command]
pub fn stop_mcp_server(
    app: AppHandle,
    state: State<'_, McpState>,
) -> Result<McpServerStatus, String> {
    let mut cfg = load_server_config_from_db(&app);
    cfg.enabled = false;
    if let Ok(conn) = init_db(&app) {
        if let Ok(serialized) = serde_json::to_string(&cfg) {
            let _ = crate::db::queries::set_setting(&conn, MCP_SERVER_CONFIG_KEY, &serialized);
        }
    }
    state.server.stop();
    Ok(state.server.status())
}

#[command]
pub fn get_mcp_client_servers(
    app: AppHandle,
    state: State<'_, McpState>,
) -> Result<Vec<McpClientServerConfig>, String> {
    let servers = load_client_servers_from_db(&app);
    state.client.set_configs(servers.clone());
    Ok(servers)
}

#[command]
pub fn save_mcp_client_servers(
    app: AppHandle,
    state: State<'_, McpState>,
    servers: Vec<McpClientServerConfig>,
) -> Result<Vec<McpClientServerStatus>, String> {
    let conn = init_db(&app).map_err(|e| e.to_string())?;
    let serialized = serde_json::to_string(&servers).map_err(|e| e.to_string())?;
    crate::db::queries::set_setting(&conn, MCP_CLIENT_SERVERS_KEY, &serialized)
        .map_err(|e| e.to_string())?;
    state.client.set_configs(servers);
    Ok(state.client.get_statuses())
}

#[command]
pub fn get_mcp_client_statuses(
    state: State<'_, McpState>,
) -> Result<Vec<McpClientServerStatus>, String> {
    Ok(state.client.get_statuses())
}

#[command]
pub async fn test_mcp_client_server(
    state: State<'_, McpState>,
    server: McpClientServerConfig,
) -> Result<McpClientServerStatus, String> {
    Ok(state.client.connect_and_discover(&server).await)
}

#[command]
pub async fn refresh_mcp_client_servers(
    app: AppHandle,
    state: State<'_, McpState>,
) -> Result<Vec<McpClientServerStatus>, String> {
    let servers = load_client_servers_from_db(&app);
    state.client.set_configs(servers);
    Ok(state.client.refresh_all().await)
}

#[command]
pub fn get_mcp_client_tools(state: State<'_, McpState>) -> Result<Vec<ToolDefinition>, String> {
    Ok(state.client.list_llm_tools())
}
