import { invoke } from "@tauri-apps/api/core";
import { isTauriEnvironment } from "./dbService";
import {
  DEFAULT_MCP_SERVER_CONFIG,
  FOCUSHUD_MCP_EXPOSED_TOOLS,
  McpClientServerConfig,
  McpClientServerStatus,
  McpServerConfig,
  McpServerStatus,
  McpToolDefinition,
} from "../types/mcp";

const MCP_SERVER_STORAGE_KEY = "focushud_mcp_server_config";
const MCP_CLIENTS_STORAGE_KEY = "focushud_mcp_client_servers";

function mockStatusFromConfig(cfg: McpServerConfig): McpServerStatus {
  return {
    running: cfg.enabled,
    port: cfg.port,
    endpointUrl: `http://127.0.0.1:${cfg.port}/mcp`,
    sseUrl: `http://127.0.0.1:${cfg.port}/sse`,
    authEnabled: Boolean(cfg.bearerToken?.trim()),
    toolCount: FOCUSHUD_MCP_EXPOSED_TOOLS.length,
    lastError: null,
  };
}

export async function getMcpServerConfig(): Promise<McpServerConfig> {
  if (!isTauriEnvironment()) {
    try {
      const raw = localStorage.getItem(MCP_SERVER_STORAGE_KEY);
      if (raw) {
        return { ...DEFAULT_MCP_SERVER_CONFIG, ...JSON.parse(raw) };
      }
    } catch {}
    return { ...DEFAULT_MCP_SERVER_CONFIG };
  }
  return invoke<McpServerConfig>("get_mcp_server_config");
}

export async function saveMcpServerConfig(config: McpServerConfig): Promise<McpServerStatus> {
  if (!isTauriEnvironment()) {
    try {
      localStorage.setItem(MCP_SERVER_STORAGE_KEY, JSON.stringify(config));
    } catch {}
    return mockStatusFromConfig(config);
  }
  return invoke<McpServerStatus>("save_mcp_server_config", { config });
}

export async function getMcpServerStatus(): Promise<McpServerStatus> {
  if (!isTauriEnvironment()) {
    const cfg = await getMcpServerConfig();
    return mockStatusFromConfig(cfg);
  }
  return invoke<McpServerStatus>("get_mcp_server_status");
}

export async function startMcpServer(): Promise<McpServerStatus> {
  if (!isTauriEnvironment()) {
    const cfg = await getMcpServerConfig();
    return saveMcpServerConfig({ ...cfg, enabled: true });
  }
  return invoke<McpServerStatus>("start_mcp_server");
}

export async function stopMcpServer(): Promise<McpServerStatus> {
  if (!isTauriEnvironment()) {
    const cfg = await getMcpServerConfig();
    return saveMcpServerConfig({ ...cfg, enabled: false });
  }
  return invoke<McpServerStatus>("stop_mcp_server");
}

export async function getMcpClientServers(): Promise<McpClientServerConfig[]> {
  if (!isTauriEnvironment()) {
    try {
      const raw = localStorage.getItem(MCP_CLIENTS_STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as McpClientServerConfig[];
      }
    } catch {}
    return [];
  }
  return invoke<McpClientServerConfig[]>("get_mcp_client_servers");
}

export async function saveMcpClientServers(
  servers: McpClientServerConfig[]
): Promise<McpClientServerStatus[]> {
  if (!isTauriEnvironment()) {
    try {
      localStorage.setItem(MCP_CLIENTS_STORAGE_KEY, JSON.stringify(servers));
    } catch {}
    return servers.map((s) => ({
      id: s.id,
      name: s.name,
      enabled: s.enabled,
      transport: s.transport,
      connected: false,
      tools: [],
      lastError: null,
    }));
  }
  return invoke<McpClientServerStatus[]>("save_mcp_client_servers", { servers });
}

export async function getMcpClientStatuses(): Promise<McpClientServerStatus[]> {
  if (!isTauriEnvironment()) {
    const servers = await getMcpClientServers();
    return servers.map((s) => ({
      id: s.id,
      name: s.name,
      enabled: s.enabled,
      transport: s.transport,
      connected: false,
      tools: [],
      lastError: null,
    }));
  }
  return invoke<McpClientServerStatus[]>("get_mcp_client_statuses");
}

export async function testMcpClientServer(
  server: McpClientServerConfig
): Promise<McpClientServerStatus> {
  if (!isTauriEnvironment()) {
    return {
      id: server.id,
      name: server.name,
      enabled: server.enabled,
      transport: server.transport,
      connected: true,
      tools: [
        {
          name: "mock_remote_tool",
          description: "Simulated remote MCP tool in browser mode",
          inputSchema: { type: "object", properties: {} },
        },
      ],
      lastError: null,
    };
  }
  return invoke<McpClientServerStatus>("test_mcp_client_server", { server });
}

export async function refreshMcpClientServers(): Promise<McpClientServerStatus[]> {
  if (!isTauriEnvironment()) {
    const servers = await getMcpClientServers();
    return servers.map((s) => ({
      id: s.id,
      name: s.name,
      enabled: s.enabled,
      transport: s.transport,
      connected: s.enabled,
      tools: [],
      lastError: null,
    }));
  }
  return invoke<McpClientServerStatus[]>("refresh_mcp_client_servers");
}

export async function fetchActiveMcpTools(): Promise<McpToolDefinition[]> {
  if (!isTauriEnvironment()) {
    return [];
  }
  try {
    return await invoke<McpToolDefinition[]>("get_mcp_client_tools");
  } catch {
    return [];
  }
}
