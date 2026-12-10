import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { McpSection } from "./McpSection";

describe("McpSection", () => {
  beforeEach(() => {
    localStorage.clear();
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
  });

  it("renders FocusHUD MCP Server panel, toggles server, and switches config snippets", async () => {
    render(<McpSection />);

    expect(screen.getByText(/FOCUSHUD MCP SERVER/i)).toBeInTheDocument();
    expect(screen.getByText(/OFFLINE/i)).toBeInTheDocument();

    // Start MCP Server
    fireEvent.click(screen.getByRole("button", { name: /START SERVER/i }));
    await waitFor(() => {
      expect(screen.getByText(/ONLINE :39281/i)).toBeInTheDocument();
    });

    // Switch snippet to Cursor
    fireEvent.click(screen.getByRole("button", { name: /^Cursor$/i }));
    expect(screen.getByText(/http:\/\/127\.0\.0\.1:39281\/sse/)).toBeInTheDocument();

    // Copy snippet
    fireEvent.click(screen.getByRole("button", { name: /COPY CONFIG/i }));
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1);
    });

    // Expand exposed FocusHUD MCP tools
    fireEvent.click(screen.getByRole("button", { name: /Exposed FocusHUD MCP Tools/i }));
    expect(screen.getByText("focus_get_diagnostics")).toBeInTheDocument();
    expect(screen.getByText("focus_control_timer")).toBeInTheDocument();
  });

  it("registers, tests, toggles, and deletes an external MCP client server", async () => {
    render(<McpSection />);

    expect(screen.getByText(/MCP SERVERS \(EXTERNAL CLIENT TOOLS\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /ADD SERVER/i }));

    fireEvent.change(screen.getByLabelText(/Server Name/i), {
      target: { value: "Filesystem" },
    });
    fireEvent.change(screen.getByLabelText(/Command/i), {
      target: { value: "npx" },
    });
    fireEvent.change(screen.getByLabelText(/Arguments/i), {
      target: { value: "-y @modelcontextprotocol/server-filesystem ." },
    });

    fireEvent.click(screen.getByRole("button", { name: /REGISTER & TEST/i }));

    await waitFor(() => {
      expect(screen.getByText("Filesystem")).toBeInTheDocument();
      expect(screen.getByText(/1 tool\(s\)/i)).toBeInTheDocument();
    });

    // Toggle server off
    const toggle = screen.getByLabelText("Toggle Filesystem") as HTMLInputElement;
    expect(toggle.checked).toBe(true);
    fireEvent.click(toggle);
    await waitFor(() => {
      expect(toggle.checked).toBe(false);
    });

    // Delete server
    fireEvent.click(screen.getByLabelText("Delete Filesystem"));
    await waitFor(() => {
      expect(screen.queryByText("Filesystem")).not.toBeInTheDocument();
    });
  });
});
