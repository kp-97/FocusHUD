import { describe, it, expect } from "vitest";
import {
  buildMcpClientSnippet,
  FOCUSHUD_MCP_EXPOSED_TOOLS,
  DEFAULT_MCP_SERVER_PORT,
} from "./mcp";

describe("MCP Types & Snippet Generation", () => {
  it("lists all 11 required FocusHUD MCP Server tools", () => {
    const names = FOCUSHUD_MCP_EXPOSED_TOOLS.map((t) => t.name);
    expect(names).toEqual(
      expect.arrayContaining([
        "focus_get_diagnostics",
        "focus_get_workspace_summary",
        "focus_get_tasks",
        "focus_create_task",
        "focus_update_task",
        "focus_get_goals",
        "focus_create_goal",
        "focus_get_pomodoro_state",
        "focus_control_timer",
        "focus_get_calendar_events",
        "focus_create_calendar_event",
      ])
    );
    expect(names).toHaveLength(11);
  });

  it("generates Claude Desktop snippet bound to 127.0.0.1 without token", () => {
    const raw = buildMcpClientSnippet("claude_desktop", DEFAULT_MCP_SERVER_PORT);
    const parsed = JSON.parse(raw);
    expect(parsed.mcpServers.focushud.command).toBe("npx");
    expect(parsed.mcpServers.focushud.args).toEqual([
      "-y",
      "mcp-remote",
      `http://127.0.0.1:${DEFAULT_MCP_SERVER_PORT}/mcp`,
    ]);
  });

  it("includes Authorization header in Claude Desktop snippet when bearer token is provided", () => {
    const raw = buildMcpClientSnippet("claude_desktop", 41234, "fh_secret123");
    const parsed = JSON.parse(raw);
    expect(parsed.mcpServers.focushud.args).toContain("--header");
    expect(parsed.mcpServers.focushud.args).toContain("Authorization: Bearer fh_secret123");
  });

  it("generates Cursor SSE snippet with optional bearer token header", () => {
    const raw = buildMcpClientSnippet("cursor", 39281, "my-token");
    const parsed = JSON.parse(raw);
    expect(parsed.mcpServers.focushud.url).toBe("http://127.0.0.1:39281/sse");
    expect(parsed.mcpServers.focushud.headers).toEqual({
      Authorization: "Bearer my-token",
    });
  });

  it("generates VS Code / Streamable HTTP snippet without headers when token is empty", () => {
    const raw = buildMcpClientSnippet("vscode", 39281, "   ");
    const parsed = JSON.parse(raw);
    expect(parsed.servers.focushud.type).toBe("http");
    expect(parsed.servers.focushud.url).toBe("http://127.0.0.1:39281/mcp");
    expect(parsed.servers.focushud.headers).toBeUndefined();
  });
});
