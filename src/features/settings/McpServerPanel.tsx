import React, { useEffect, useRef, useState } from "react";
import {
  Radio,
  Copy,
  Check,
  Shield,
  Eye,
  EyeOff,
  Power,
  Wrench,
  ChevronDown,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import {
  DEFAULT_MCP_SERVER_CONFIG,
  FOCUSHUD_MCP_EXPOSED_TOOLS,
  McpServerConfig,
  McpServerStatus,
  McpSnippetTarget,
  buildMcpClientSnippet,
} from "../../types/mcp";
import {
  getMcpServerConfig,
  getMcpServerStatus,
  saveMcpServerConfig,
} from "../../services/mcpService";

const SNIPPET_TABS: Array<{ id: McpSnippetTarget; label: string; hint: string }> = [
  { id: "claude_desktop", label: "Claude Desktop", hint: "claude_desktop_config.json" },
  { id: "cursor", label: "Cursor", hint: ".cursor/mcp.json" },
  { id: "vscode", label: "VS Code / HTTP", hint: "mcp.json (Streamable HTTP)" },
];

function generateRandomToken(): string {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let out = "fh_";
  for (let i = 0; i < 28; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export const McpServerPanel: React.FC = () => {
  const [config, setConfig] = useState<McpServerConfig>(DEFAULT_MCP_SERVER_CONFIG);
  const [status, setStatus] = useState<McpServerStatus | null>(null);
  const [showToken, setShowToken] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [snippetTab, setSnippetTab] = useState<McpSnippetTarget>("claude_desktop");
  const [copied, setCopied] = useState(false);
  const [showTools, setShowTools] = useState(false);
  const mutatedRef = useRef(false);

  useEffect(() => {
    let active = true;
    Promise.all([getMcpServerConfig(), getMcpServerStatus()])
      .then(([cfg, st]) => {
        if (!active || mutatedRef.current) return;
        setConfig(cfg);
        setStatus(st);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const applyConfig = async (next: McpServerConfig) => {
    mutatedRef.current = true;
    setConfig(next);
    setIsApplying(true);
    setErrorMsg(null);
    try {
      const nextStatus = await saveMcpServerConfig(next);
      setStatus(nextStatus);
      if (nextStatus.lastError) {
        setErrorMsg(nextStatus.lastError);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsApplying(false);
    }
  };

  const handleToggleServer = () => {
    void applyConfig({ ...config, enabled: !config.enabled });
  };

  const handlePortChange = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    const port = Number.isFinite(parsed) && parsed >= 1024 && parsed <= 65535 ? parsed : config.port;
    setConfig((prev) => ({ ...prev, port }));
  };

  const snippet = buildMcpClientSnippet(snippetTab, status?.port ?? config.port, config.bearerToken);

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const isRunning = status?.running ?? false;

  return (
    <div className="bg-cyan-950/40 border border-cyan-500/20 rounded p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-cyan-300 font-bold uppercase tracking-wider flex items-center gap-1.5">
          <Radio className="w-3.5 h-3.5 text-cyan-400" />
          FOCUSHUD MCP SERVER (LOOPBACK 127.0.0.1)
        </span>

        <div className="flex items-center gap-2">
          <span
            className={`text-[10px] px-2 py-0.5 rounded border font-bold ${
              isRunning
                ? "border-emerald-500/50 bg-emerald-950/50 text-emerald-300"
                : "border-cyan-500/30 bg-black/40 text-cyan-400/70"
            }`}
          >
            {isRunning ? `ONLINE :${status?.port ?? config.port}` : "OFFLINE"}
          </span>
          <button
            type="button"
            onClick={handleToggleServer}
            disabled={isApplying}
            className={`px-2.5 py-1 rounded text-[10px] border font-bold flex items-center gap-1 transition cursor-pointer ${
              isRunning
                ? "border-rose-500/50 bg-rose-950/40 text-rose-200 hover:border-rose-400"
                : "border-cyan-400/70 bg-cyan-900/40 text-cyan-100 hover:bg-cyan-800/50"
            }`}
          >
            <Power className="w-3 h-3" />
            {isApplying ? "APPLYING..." : isRunning ? "STOP SERVER" : "START SERVER"}
          </button>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-cyan-200/80">
        Expose FocusHUD diagnostics, tasks, goals, calendar, and focus timer over local loopback{" "}
        <code className="text-cyan-300">127.0.0.1</code> so Claude Desktop, Cursor, or VS Code can
        orchestrate your workspace.
      </p>

      {errorMsg && (
        <div className="p-2 rounded bg-rose-950/40 border border-rose-500/40 text-rose-200 text-[11px]">
          {errorMsg}
        </div>
      )}

      {/* Port & Optional Bearer Token */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        <div className="space-y-1">
          <label htmlFor="mcp-server-port" className="text-[10px] text-cyan-300/80 uppercase">
            Loopback Port
          </label>
          <input
            id="mcp-server-port"
            type="number"
            min={1024}
            max={65535}
            value={config.port}
            onChange={(e) => handlePortChange(e.target.value)}
            className="w-full bg-black/60 border border-cyan-500/30 rounded px-2.5 py-1.5 text-cyan-100 text-xs focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div className="md:col-span-2 space-y-1">
          <div className="flex items-center justify-between">
            <label htmlFor="mcp-server-token" className="text-[10px] text-cyan-300/80 uppercase flex items-center gap-1">
              <Shield className="w-3 h-3 text-cyan-400" />
              Bearer Token (Optional)
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, bearerToken: generateRandomToken() }))}
                className="text-[10px] text-cyan-400/80 hover:text-cyan-200 flex items-center gap-0.5 cursor-pointer"
              >
                <RefreshCw className="w-2.5 h-2.5" /> GENERATE
              </button>
              <button
                type="button"
                onClick={() => setShowToken((prev) => !prev)}
                className="text-[10px] text-cyan-400/80 hover:text-cyan-200 flex items-center gap-0.5 cursor-pointer"
              >
                {showToken ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                {showToken ? "HIDE" : "SHOW"}
              </button>
            </div>
          </div>
          <div className="flex gap-1.5">
            <input
              id="mcp-server-token"
              type={showToken ? "text" : "password"}
              value={config.bearerToken ?? ""}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, bearerToken: e.target.value || null }))
              }
              placeholder="Leave empty for local-only unauthenticated access"
              className="flex-1 bg-black/60 border border-cyan-500/30 rounded px-2.5 py-1.5 text-cyan-100 text-xs focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void applyConfig(config)}
              disabled={isApplying}
              className="px-2.5 py-1 rounded text-[10px] border border-cyan-500/40 bg-cyan-950/50 text-cyan-200 hover:border-cyan-400 transition cursor-pointer"
            >
              APPLY
            </button>
          </div>
        </div>
      </div>

      {/* Exposed Tools Disclosure */}
      <div className="border-t border-cyan-500/20 pt-2">
        <button
          type="button"
          onClick={() => setShowTools((prev) => !prev)}
          className="text-[10px] text-cyan-300/90 hover:text-cyan-100 uppercase font-semibold flex items-center gap-1 cursor-pointer"
        >
          {showTools ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          <Wrench className="w-3 h-3 text-cyan-400" />
          Exposed FocusHUD MCP Tools ({FOCUSHUD_MCP_EXPOSED_TOOLS.length})
        </button>

        {showTools && (
          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {FOCUSHUD_MCP_EXPOSED_TOOLS.map((tool) => (
              <div
                key={tool.name}
                className="px-2 py-1 rounded bg-black/40 border border-cyan-500/15 flex flex-col"
              >
                <span className="text-[10px] font-mono text-cyan-200">{tool.name}</span>
                <span className="text-[9px] text-cyan-400/70">{tool.summary}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* One-Click Client Config Snippets */}
      <div className="border-t border-cyan-500/20 pt-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {SNIPPET_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSnippetTab(tab.id)}
                className={`px-2 py-0.5 rounded text-[10px] border transition cursor-pointer ${
                  snippetTab === tab.id
                    ? "border-cyan-400 bg-cyan-900/50 text-cyan-100 font-bold"
                    : "border-cyan-500/20 bg-black/40 text-cyan-300/70 hover:border-cyan-500/40"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void handleCopySnippet()}
            className="px-2 py-0.5 rounded text-[10px] border border-cyan-400/50 bg-cyan-950/60 text-cyan-200 hover:text-cyan-100 flex items-center gap-1 cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            {copied ? "COPIED!" : "COPY CONFIG"}
          </button>
        </div>

        <pre className="p-2.5 rounded bg-black/70 border border-cyan-500/20 text-[10px] font-mono text-cyan-200/90 overflow-x-auto select-text leading-relaxed">
          {snippet}
        </pre>
      </div>
    </div>
  );
};
