import React, { useEffect, useRef, useState } from "react";
import {
  Plug,
  Plus,
  Trash2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Terminal,
  Globe,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import {
  McpClientServerConfig,
  McpClientServerStatus,
  McpTransportType,
} from "../../types/mcp";
import {
  getMcpClientServers,
  getMcpClientStatuses,
  refreshMcpClientServers,
  saveMcpClientServers,
  testMcpClientServer,
} from "../../services/mcpService";

interface NewServerDraft {
  name: string;
  transport: McpTransportType;
  command: string;
  argsText: string;
  url: string;
  bearerToken: string;
}

const EMPTY_DRAFT: NewServerDraft = {
  name: "",
  transport: "stdio",
  command: "",
  argsText: "",
  url: "",
  bearerToken: "",
};

function createServerId(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  return `${slug || "mcp"}_${Math.random().toString(36).slice(2, 6)}`;
}

export const McpClientPanel: React.FC = () => {
  const [servers, setServers] = useState<McpClientServerConfig[]>([]);
  const [statuses, setStatuses] = useState<Record<string, McpClientServerStatus>>({});
  const [showAddForm, setShowAddForm] = useState(false);
  const [draft, setDraft] = useState<NewServerDraft>(EMPTY_DRAFT);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [isRefreshingAll, setIsRefreshingAll] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const mutatedRef = useRef(false);

  useEffect(() => {
    let active = true;
    Promise.all([getMcpClientServers(), getMcpClientStatuses()])
      .then(([list, sts]) => {
        if (!active || mutatedRef.current) return;
        setServers(list);
        const map: Record<string, McpClientServerStatus> = {};
        for (const st of sts) {
          map[st.id] = st;
        }
        setStatuses(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const persistServers = async (next: McpClientServerConfig[]) => {
    mutatedRef.current = true;
    setServers(next);
    const sts = await saveMcpClientServers(next);
    const map: Record<string, McpClientServerStatus> = {};
    for (const st of sts) {
      map[st.id] = st;
    }
    setStatuses(map);
  };

  const handleAddServer = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = draft.name.trim();
    if (!trimmedName) return;

    const newServer: McpClientServerConfig = {
      id: createServerId(trimmedName),
      name: trimmedName,
      enabled: true,
      transport: draft.transport,
      command: draft.transport === "stdio" ? draft.command.trim() || null : null,
      args:
        draft.transport === "stdio"
          ? draft.argsText
              .split(/\s+/)
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
      env: {},
      url: draft.transport === "sse" ? draft.url.trim() || null : null,
      bearerToken: draft.transport === "sse" ? draft.bearerToken.trim() || null : null,
    };

    const next = [...servers, newServer];
    await persistServers(next);
    setDraft(EMPTY_DRAFT);
    setShowAddForm(false);

    setTestingId(newServer.id);
    try {
      const st = await testMcpClientServer(newServer);
      setStatuses((prev) => ({ ...prev, [newServer.id]: st }));
    } finally {
      setTestingId(null);
    }
  };

  const handleToggleEnabled = async (id: string) => {
    const next = servers.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s));
    await persistServers(next);
  };

  const handleDeleteServer = async (id: string) => {
    const next = servers.filter((s) => s.id !== id);
    await persistServers(next);
  };

  const handleTestServer = async (server: McpClientServerConfig) => {
    setTestingId(server.id);
    try {
      const st = await testMcpClientServer(server);
      setStatuses((prev) => ({ ...prev, [server.id]: st }));
    } finally {
      setTestingId(null);
    }
  };

  const handleRefreshAll = async () => {
    setIsRefreshingAll(true);
    try {
      const sts = await refreshMcpClientServers();
      const map: Record<string, McpClientServerStatus> = {};
      for (const st of sts) {
        map[st.id] = st;
      }
      setStatuses(map);
    } finally {
      setIsRefreshingAll(false);
    }
  };

  return (
    <div className="bg-cyan-950/40 border border-cyan-500/20 rounded p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-cyan-300 font-bold uppercase tracking-wider flex items-center gap-1.5">
          <Plug className="w-3.5 h-3.5 text-cyan-400" />
          MCP SERVERS (EXTERNAL CLIENT TOOLS)
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleRefreshAll()}
            disabled={isRefreshingAll || servers.length === 0}
            className="px-2 py-1 rounded text-[10px] border border-cyan-500/30 bg-black/40 text-cyan-300 hover:border-cyan-400 flex items-center gap-1 cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className={`w-3 h-3 ${isRefreshingAll ? "animate-spin" : ""}`} />
            REFRESH
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="px-2.5 py-1 rounded text-[10px] border border-cyan-400/60 bg-cyan-900/40 text-cyan-100 hover:bg-cyan-800/50 flex items-center gap-1 font-bold cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            ADD SERVER
          </button>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-cyan-200/80">
        Connect FocusHUD&apos;s Tactical AI Assistant to external stdio or SSE/HTTP MCP servers.
        Discovered tools are automatically translated for Ollama, OpenAI, Anthropic, and Gemini.
      </p>

      {/* Add External Server Form */}
      {showAddForm && (
        <form
          onSubmit={(e) => void handleAddServer(e)}
          className="p-3 rounded bg-black/50 border border-cyan-500/30 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label htmlFor="mcp-client-name" className="text-[10px] text-cyan-300/80 uppercase">
                Server Name
              </label>
              <input
                id="mcp-client-name"
                type="text"
                required
                value={draft.name}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="e.g. GitHub, Filesystem, Notion"
                className="w-full bg-black/60 border border-cyan-500/30 rounded px-2 py-1.5 text-cyan-100 text-xs focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="mcp-client-transport" className="text-[10px] text-cyan-300/80 uppercase">
                Transport
              </label>
              <select
                id="mcp-client-transport"
                value={draft.transport}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    transport: e.target.value as McpTransportType,
                  }))
                }
                className="w-full bg-black/60 border border-cyan-500/30 rounded px-2 py-1.5 text-cyan-100 text-xs focus:border-cyan-400 focus:outline-none cursor-pointer"
              >
                <option value="stdio">Stdio (Local Process)</option>
                <option value="sse">SSE / Streamable HTTP (Endpoint)</option>
              </select>
            </div>
          </div>

          {draft.transport === "stdio" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="mcp-client-cmd" className="text-[10px] text-cyan-300/80 uppercase">
                  Command
                </label>
                <input
                  id="mcp-client-cmd"
                  type="text"
                  required
                  value={draft.command}
                  onChange={(e) => setDraft((prev) => ({ ...prev, command: e.target.value }))}
                  placeholder="e.g. npx, uvx, node"
                  className="w-full bg-black/60 border border-cyan-500/30 rounded px-2 py-1.5 text-cyan-100 text-xs focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="mcp-client-args" className="text-[10px] text-cyan-300/80 uppercase">
                  Arguments (Space-Separated)
                </label>
                <input
                  id="mcp-client-args"
                  type="text"
                  value={draft.argsText}
                  onChange={(e) => setDraft((prev) => ({ ...prev, argsText: e.target.value }))}
                  placeholder="-y @modelcontextprotocol/server-filesystem ."
                  className="w-full bg-black/60 border border-cyan-500/30 rounded px-2 py-1.5 text-cyan-100 text-xs focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="mcp-client-url" className="text-[10px] text-cyan-300/80 uppercase">
                  Endpoint URL
                </label>
                <input
                  id="mcp-client-url"
                  type="url"
                  required
                  value={draft.url}
                  onChange={(e) => setDraft((prev) => ({ ...prev, url: e.target.value }))}
                  placeholder="http://127.0.0.1:8080/mcp"
                  className="w-full bg-black/60 border border-cyan-500/30 rounded px-2 py-1.5 text-cyan-100 text-xs focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="mcp-client-token" className="text-[10px] text-cyan-300/80 uppercase">
                  Bearer Token (Optional)
                </label>
                <input
                  id="mcp-client-token"
                  type="password"
                  value={draft.bearerToken}
                  onChange={(e) => setDraft((prev) => ({ ...prev, bearerToken: e.target.value }))}
                  placeholder="Optional auth token"
                  className="w-full bg-black/60 border border-cyan-500/30 rounded px-2 py-1.5 text-cyan-100 text-xs focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setDraft(EMPTY_DRAFT);
              }}
              className="px-2.5 py-1 rounded text-[10px] border border-cyan-500/30 text-cyan-300/80 hover:text-cyan-100 cursor-pointer"
            >
              CANCEL
            </button>
            <button
              type="submit"
              className="px-3 py-1 rounded text-[10px] border border-cyan-400 bg-cyan-900/60 text-cyan-100 font-bold cursor-pointer"
            >
              REGISTER &amp; TEST
            </button>
          </div>
        </form>
      )}

      {/* Registered Servers List */}
      {servers.length === 0 ? (
        <div className="p-3 rounded bg-black/30 border border-cyan-500/15 text-center text-[11px] text-cyan-400/60">
          No external MCP servers registered. Click &ldquo;ADD SERVER&rdquo; to connect third-party tools.
        </div>
      ) : (
        <div className="space-y-2">
          {servers.map((srv) => {
            const st = statuses[srv.id];
            const isConnected = st?.connected ?? false;
            const tools = st?.tools ?? [];
            const isExpanded = expandedId === srv.id;

            return (
              <div
                key={srv.id}
                className="p-2.5 rounded bg-black/45 border border-cyan-500/20 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      aria-label={`Toggle ${srv.name}`}
                      checked={srv.enabled}
                      onChange={() => void handleToggleEnabled(srv.id)}
                      className="accent-cyan-400 w-3.5 h-3.5 cursor-pointer"
                    />
                    <span className="font-bold text-cyan-100 truncate">{srv.name}</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-950/70 border border-cyan-500/30 text-cyan-300 uppercase flex items-center gap-0.5">
                      {srv.transport === "stdio" ? (
                        <Terminal className="w-2.5 h-2.5" />
                      ) : (
                        <Globe className="w-2.5 h-2.5" />
                      )}
                      {srv.transport}
                    </span>
                    {isConnected ? (
                      <span className="text-[10px] text-emerald-300 flex items-center gap-0.5">
                        <CheckCircle2 className="w-3 h-3" /> {tools.length} tool(s)
                      </span>
                    ) : st?.lastError ? (
                      <span className="text-[10px] text-rose-300 flex items-center gap-0.5 truncate max-w-[180px]" title={st.lastError}>
                        <XCircle className="w-3 h-3 shrink-0" /> Error
                      </span>
                    ) : (
                      <span className="text-[10px] text-cyan-400/60">Idle</span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleTestServer(srv)}
                      disabled={testingId === srv.id}
                      className="px-2 py-0.5 rounded text-[10px] border border-cyan-500/40 text-cyan-200 hover:border-cyan-400 cursor-pointer"
                    >
                      {testingId === srv.id ? "TESTING..." : "TEST"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteServer(srv.id)}
                      aria-label={`Delete ${srv.name}`}
                      className="p-1 rounded text-rose-400/80 hover:text-rose-300 hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="text-[10px] font-mono text-cyan-400/70 truncate">
                  {srv.transport === "stdio"
                    ? `${srv.command ?? ""} ${srv.args.join(" ")}`.trim()
                    : srv.url ?? ""}
                </div>

                {st?.lastError && (
                  <div className="text-[10px] text-rose-300/90 bg-rose-950/30 border border-rose-500/20 rounded px-2 py-1">
                    {st.lastError}
                  </div>
                )}

                {tools.length > 0 && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : srv.id)}
                      className="text-[10px] text-cyan-300/80 hover:text-cyan-100 flex items-center gap-1 cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-3 h-3" />
                      ) : (
                        <ChevronRight className="w-3 h-3" />
                      )}
                      Discovered Tools ({tools.length})
                    </button>
                    {isExpanded && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {tools.map((tool) => (
                          <span
                            key={tool.name}
                            title={tool.description ?? tool.name}
                            className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-cyan-950/60 border border-cyan-500/25 text-cyan-200"
                          >
                            {tool.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
