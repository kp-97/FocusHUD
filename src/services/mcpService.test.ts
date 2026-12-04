import { describe, it, expect, beforeEach } from "vitest";
import {
  getMcpServerConfig,
  saveMcpServerConfig,
  getMcpClientServers,
  saveMcpClientServers,
  testMcpClientServer,
  fetchActiveMcpTools,
} from "./mcpService";
import type { McpClientServerConfig } from "../types/mcp";

describe("mcpService (browser fallback mode)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("persists and reloads MCP server configuration", async () => {
    const initial = await getMcpServerConfig();
    expect(initial.enabled).toBe(false);
    expect(initial.port).toBe(39281);

    const status = await saveMcpServerConfig({
      enabled: true,
      port: 40001,
      bearerToken: "tok_abc",
    });
    expect(status.running).toBe(true);
    expect(status.endpointUrl).toBe("http://127.0.0.1:40001/mcp");
    expect(status.authEnabled).toBe(true);
    expect(status.toolCount).toBe(11);

    const reloaded = await getMcpServerConfig();
    expect(reloaded.enabled).toBe(true);
    expect(reloaded.port).toBe(40001);
    expect(reloaded.bearerToken).toBe("tok_abc");
  });

  it("saves, loads, and tests external MCP client servers", async () => {
    const server: McpClientServerConfig = {
      id: "github_1",
      name: "GitHub MCP",
      enabled: true,
      transport: "stdio",
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-github"],
      env: {},
      url: null,
      bearerToken: null,
    };

    const statuses = await saveMcpClientServers([server]);
    expect(statuses).toHaveLength(1);
    expect(statuses[0].id).toBe("github_1");

    const loaded = await getMcpClientServers();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].name).toBe("GitHub MCP");

    const testRes = await testMcpClientServer(server);
    expect(testRes.connected).toBe(true);
    expect(testRes.tools.length).toBeGreaterThan(0);
  });

  it("returns empty MCP tools list in non-Tauri browser environment", async () => {
    const tools = await fetchActiveMcpTools();
    expect(tools).toEqual([]);
  });
});
