export type McpTransportType = "stdio" | "sse";

export interface McpToolSchema {
  name: string;
  description?: string | null;
  inputSchema: Record<string, unknown>;
}

export interface McpServerConfig {
  enabled: boolean;
  port: number;
  bearerToken?: string | null;
}

export interface McpServerStatus {
  running: boolean;
  port: number;
  endpointUrl: string;
  sseUrl: string;
  authEnabled: boolean;
  toolCount: number;
  lastError?: string | null;
}

export interface McpClientServerConfig {
  id: string;
  name: string;
  enabled: boolean;
  transport: McpTransportType;
  command?: string | null;
  args: string[];
  env: Record<string, string>;
  url?: string | null;
  bearerToken?: string | null;
}

export interface McpClientServerStatus {
  id: string;
  name: string;
  enabled: boolean;
  transport: string;
  connected: boolean;
  tools: McpToolSchema[];
  lastError?: string | null;
}

export interface McpToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export const DEFAULT_MCP_SERVER_PORT = 39281;

export const DEFAULT_MCP_SERVER_CONFIG: McpServerConfig = {
  enabled: false,
  port: DEFAULT_MCP_SERVER_PORT,
  bearerToken: null,
};

export const FOCUSHUD_MCP_EXPOSED_TOOLS: ReadonlyArray<{ name: string; summary: string }> = [
  { name: "focus_get_diagnostics", summary: "Real-time CPU, RAM, GPU load, VRAM & temp" },
  { name: "focus_get_workspace_summary", summary: "Active timer, pending tasks, goals & events" },
  { name: "focus_get_tasks", summary: "Query tasks with status/priority filters" },
  { name: "focus_create_task", summary: "Create a new task in FocusHUD SQLite" },
  { name: "focus_update_task", summary: "Update task status, priority, title or due date" },
  { name: "focus_get_goals", summary: "Retrieve strategic goals from FocusHUD" },
  { name: "focus_create_goal", summary: "Create a new strategic goal" },
  { name: "focus_get_pomodoro_state", summary: "Read current Pomodoro timer state" },
  { name: "focus_control_timer", summary: "Start, pause, reset, skip, or stop focus timer" },
  { name: "focus_get_calendar_events", summary: "Query scheduled calendar events" },
  { name: "focus_create_calendar_event", summary: "Schedule a new calendar event" },
];

export type McpSnippetTarget = "claude_desktop" | "cursor" | "vscode";

/**
 * Generates a ready-to-paste JSON configuration snippet for external MCP clients
 * pointing at FocusHUD's local loopback (`127.0.0.1`) MCP server.
 */
export function buildMcpClientSnippet(
  target: McpSnippetTarget,
  port: number,
  bearerToken?: string | null
): string {
  const endpointUrl = `http://127.0.0.1:${port}/mcp`;
  const sseUrl = `http://127.0.0.1:${port}/sse`;
  const cleanToken = bearerToken?.trim() || "";
  const headers = cleanToken ? { Authorization: `Bearer ${cleanToken}` } : undefined;

  if (target === "claude_desktop") {
    const args = ["-y", "mcp-remote", endpointUrl];
    if (cleanToken) {
      args.push("--header", `Authorization: Bearer ${cleanToken}`);
    }
    return JSON.stringify(
      {
        mcpServers: {
          focushud: {
            command: "npx",
            args,
          },
        },
      },
      null,
      2
    );
  }

  if (target === "cursor") {
    const entry: Record<string, unknown> = {
      url: sseUrl,
    };
    if (headers) {
      entry.headers = headers;
    }
    return JSON.stringify(
      {
        mcpServers: {
          focushud: entry,
        },
      },
      null,
      2
    );
  }

  // VS Code / Antigravity / Generic Streamable HTTP
  const serverEntry: Record<string, unknown> = {
    type: "http",
    url: endpointUrl,
  };
  if (headers) {
    serverEntry.headers = headers;
  }
  return JSON.stringify(
    {
      servers: {
        focushud: serverEntry,
      },
    },
    null,
    2
  );
}
