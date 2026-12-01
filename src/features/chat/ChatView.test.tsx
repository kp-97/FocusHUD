import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { ChatView } from "./ChatView";
import * as aiService from "../../services/aiService";

vi.mock("../../components/ui/WaveformVisualizer", () => ({
  WaveformVisualizer: () => <div data-testid="waveform-mock" />,
}));

describe("ChatView Component", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  afterEach(async () => {
    const { chatCoordinator } = await import("./chatCoordinator");
    if (chatCoordinator.getActiveTurn()) {
      await chatCoordinator.stopTurn();
    }
    cleanup();
  });

  it("renders ChatView with header and initial message", async () => {
    render(<ChatView />);

    expect(screen.getByTestId("chat-view")).toBeInTheDocument();
    expect(screen.getByText(/AI AGENT CHAT/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/FocusHUD AI Agent initialized/i)).toBeInTheDocument();
    });
  });

  it("toggles streaming mode button", async () => {
    render(<ChatView />);

    const toggleBtn = screen.getByTitle(
      /Toggle between real-time streaming and complete message dispatch/i
    );
    expect(toggleBtn).toHaveTextContent("STREAM");

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveTextContent("COMPLETE");
  });

  it("opens and closes the session drawer", async () => {
    render(<ChatView />);

    const logsBtn = screen.getByRole("button", { name: /Chat Sessions History/i });
    fireEvent.click(logsBtn);

    expect(screen.getByText(/SESSION LOGS/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /NEW CHAT SESSION/i })).toBeInTheDocument();

    const closeBtn = screen.getByTitle(/Close Sessions/i);
    fireEvent.click(closeBtn);

    expect(screen.queryByText(/SESSION LOGS/i)).not.toBeInTheDocument();
  });

  it("allows user to type and send a prompt", async () => {
    const streamChatSpy = vi.spyOn(aiService, "streamChat").mockResolvedValue(undefined);

    render(<ChatView />);

    await waitFor(() => {
      expect(screen.getByText(/FocusHUD AI Agent initialized/i)).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText(/Ask tactical agent/i);
    fireEvent.change(input, { target: { value: "Review telemetry" } });

    const sendBtn = screen.getByRole("button", { name: /Send Command/i });
    fireEvent.click(sendBtn);

    expect(screen.getByText("Review telemetry")).toBeInTheDocument();
    await waitFor(() => {
      expect(streamChatSpy).toHaveBeenCalled();
    });
  });

  it("renders markdown formatting in messages", async () => {
    vi.spyOn(aiService, "fetchChatSessions").mockResolvedValue([
      {
        id: "sess_1",
        title: "Test Session",
        provider: "ollama",
        model: "llama3.2",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ]);
    vi.spyOn(aiService, "fetchChatMessages").mockResolvedValue([
      {
        id: "msg_md",
        sessionId: "sess_1",
        role: "assistant",
        content: "### **Task Management**\n* **Create Tasks:** Available tool\n`inline_code`",
        createdAt: Date.now(),
      },
    ]);

    render(<ChatView />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("Task Management");
      expect(screen.getByText("Create Tasks:")).toBeInTheDocument();
      expect(screen.getByText("inline_code")).toBeInTheDocument();
    });
  });

  it("allows starting a new conversation via header button", async () => {
    const persistSessionSpy = vi.spyOn(aiService, "persistChatSession").mockResolvedValue(undefined);

    render(<ChatView />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Start New Conversation/i })).toBeInTheDocument();
    });

    const newBtn = screen.getByRole("button", { name: /Start New Conversation/i });
    fireEvent.click(newBtn);

    await waitFor(() => {
      expect(persistSessionSpy).toHaveBeenCalled();
    });
  });

  it("allows deleting the current conversation with inline confirmation", async () => {
    const removeSessionSpy = vi.spyOn(aiService, "removeChatSession").mockResolvedValue(undefined);
    vi.spyOn(aiService, "fetchChatSessions").mockResolvedValue([
      {
        id: "sess_to_delete",
        title: "Deletable Session",
        provider: "ollama",
        model: "llama3.2",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ]);

    render(<ChatView />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Delete Current Conversation/i })).toBeInTheDocument();
    });

    const delBtn = screen.getByRole("button", { name: /Delete Current Conversation/i });
    fireEvent.click(delBtn);

    expect(screen.getByText("DEL?")).toBeInTheDocument();
    const yesBtn = screen.getByRole("button", { name: /Confirm Delete Conversation/i });
    fireEvent.click(yesBtn);

    await waitFor(() => {
      expect(removeSessionSpy).toHaveBeenCalledWith("sess_to_delete");
    });
  });

  it("renders stop button during generation and allows stopping", async () => {
    const { chatCoordinator } = await import("./chatCoordinator");
    const stopSpy = vi.spyOn(chatCoordinator, "stopTurn").mockResolvedValue(undefined);

    render(<ChatView />);

    await waitFor(() => {
      expect(screen.getByText(/FocusHUD AI Agent initialized/i)).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText(/Ask tactical agent/i);
    fireEvent.change(input, { target: { value: "Run heavy task" } });

    const sendBtn = screen.getByTestId("chat-send-button");
    fireEvent.click(sendBtn);

    await waitFor(() => {
      expect(screen.getByTestId("chat-stop-button")).toBeInTheDocument();
    });

    const stopBtn = screen.getByTestId("chat-stop-button");
    fireEvent.click(stopBtn);

    expect(stopSpy).toHaveBeenCalled();
  });

  it("queues messages when user sends while agent is generating", async () => {
    render(<ChatView />);

    await waitFor(() => {
      expect(screen.getByText(/FocusHUD AI Agent initialized/i)).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText(/Ask tactical agent/i);
    fireEvent.change(input, { target: { value: "First message" } });
    fireEvent.click(screen.getByTestId("chat-send-button"));

    await waitFor(() => {
      expect(screen.getByTestId("chat-stop-button")).toBeInTheDocument();
    });

    // While generating, queue a second message
    fireEvent.change(input, { target: { value: "Second queued message" } });
    expect(screen.getByTestId("chat-queue-button")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("chat-queue-button"));

    expect(screen.getByTestId("queued-messages-bar")).toBeInTheDocument();
    expect(screen.getByText(/QUEUED \(1\):/i)).toBeInTheDocument();
    expect(screen.getByText(/"Second queued message"/i)).toBeInTheDocument();
  });

  it("scrolls to user message when pressing Enter", async () => {
    vi.spyOn(aiService, "streamChat").mockResolvedValue(undefined);
    const scrollSpy = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollSpy;

    render(<ChatView />);

    await waitFor(() => {
      expect(screen.getByText(/FocusHUD AI Agent initialized/i)).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText(/Ask tactical agent/i);
    fireEvent.change(input, { target: { value: "Auto-scroll test message" } });
    fireEvent.keyDown(input, { key: "Enter", code: "Enter" });

    expect(screen.getByText("Auto-scroll test message")).toBeInTheDocument();

    await waitFor(() => {
      expect(scrollSpy).toHaveBeenCalled();
    });
  });

  it("displays active compaction indicator and updates status when clicking compact", async () => {
    vi.spyOn(aiService, "fetchChatSessions").mockResolvedValue([
      {
        id: "sess_compact",
        title: "Compaction Session",
        provider: "ollama",
        model: "llama3.2",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ]);
    vi.spyOn(aiService, "fetchChatMessages").mockResolvedValue([
      { id: "m1", sessionId: "sess_compact", role: "user", content: "Query 1", createdAt: 1 },
      { id: "m2", sessionId: "sess_compact", role: "assistant", content: "Reply 1", createdAt: 2 },
      { id: "m3", sessionId: "sess_compact", role: "user", content: "Query 2", createdAt: 3 },
      { id: "m4", sessionId: "sess_compact", role: "assistant", content: "Reply 2", createdAt: 4 },
    ]);

    render(<ChatView />);

    await waitFor(() => {
      expect(screen.getByTestId("chat-compact-button")).toBeInTheDocument();
    });

    const compactBtn = screen.getByTestId("chat-compact-button");
    expect(compactBtn).not.toBeDisabled();

    fireEvent.click(compactBtn);

    // Immediately shows active feedback indication
    expect(screen.getByTestId("compacting-banner")).toBeInTheDocument();
    expect(screen.getByTestId("compacting-spinner")).toBeInTheDocument();

    // After compaction resolves
    await waitFor(
      () => {
        expect(screen.getByText(/COMPACTED!/i)).toBeInTheDocument();
      },
      { timeout: 2000 }
    );
  });

  it("shows generating indicator in past chats list and restores Stop button when returning to generating chat", async () => {
    vi.spyOn(aiService, "streamChat").mockResolvedValue(undefined);
    vi.spyOn(aiService, "abortChatStream").mockResolvedValue(undefined);
    vi.spyOn(aiService, "persistChatMessage").mockResolvedValue(undefined);

    const sessions = [
      {
        id: "sess_a",
        title: "Active Research Chat",
        provider: "ollama",
        model: "llama3.2",
        createdAt: Date.now() - 1000,
        updatedAt: Date.now(),
      },
      {
        id: "sess_b",
        title: "Other Past Chat",
        provider: "ollama",
        model: "llama3.2",
        createdAt: Date.now() - 2000,
        updatedAt: Date.now() - 1000,
      },
    ];

    vi.spyOn(aiService, "fetchChatSessions").mockResolvedValue(sessions);
    vi.spyOn(aiService, "fetchChatMessages").mockImplementation(async (sessionId: string) => {
      if (sessionId === "sess_a") {
        return [
          { id: "m_a1", sessionId: "sess_a", role: "user", content: "Start analysis", createdAt: 1 },
        ];
      }
      return [
        { id: "m_b1", sessionId: "sess_b", role: "assistant", content: "Hello from Chat B", createdAt: 1 },
      ];
    });

    render(<ChatView />);

    await waitFor(() => {
      expect(screen.getByText("Start analysis")).toBeInTheDocument();
    });

    // Trigger generation in sess_a
    const input = screen.getByPlaceholderText(/Ask tactical agent/i);
    fireEvent.change(input, { target: { value: "Generate long report" } });
    fireEvent.click(screen.getByTestId("chat-send-button"));

    await waitFor(() => {
      expect(screen.getByTestId("chat-stop-button")).toBeInTheDocument();
    });

    // Open past chats drawer and verify generating indicator is shown on sess_a
    fireEvent.click(screen.getByRole("button", { name: /Chat Sessions History/i }));
    expect(screen.getByTestId("session-generating-indicator-sess_a")).toBeInTheDocument();
    expect(screen.queryByTestId("session-generating-indicator-sess_b")).not.toBeInTheDocument();

    // Switch to sess_b while sess_a is still generating
    fireEvent.click(screen.getByText("Other Past Chat"));

    await waitFor(() => {
      expect(screen.getByText("Hello from Chat B")).toBeInTheDocument();
    });

    // Stop button should not show in idle sess_b, while header shows background indicator
    expect(screen.queryByTestId("chat-stop-button")).not.toBeInTheDocument();
    expect(screen.getByTestId("background-generating-indicator")).toBeInTheDocument();

    // Open drawer again: sess_a should still display the responding indicator
    fireEvent.click(screen.getByRole("button", { name: /Chat Sessions History/i }));
    expect(screen.getByTestId("session-generating-indicator-sess_a")).toBeInTheDocument();

    // Return to sess_a without any new chunks arriving
    fireEvent.click(screen.getByText("Active Research Chat"));

    // Stop button and in-progress assistant message should be restored immediately
    await waitFor(() => {
      expect(screen.getByTestId("chat-stop-button")).toBeInTheDocument();
      expect(screen.getByText(/Generating response/i)).toBeInTheDocument();
    });
    expect(screen.queryByTestId("background-generating-indicator")).not.toBeInTheDocument();

    // Clicking Stop after returning aborts generation and clears the drawer indicator
    fireEvent.click(screen.getByTestId("chat-stop-button"));

    await waitFor(() => {
      expect(screen.queryByTestId("chat-stop-button")).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Chat Sessions History/i }));
    expect(screen.queryByTestId("session-generating-indicator-sess_a")).not.toBeInTheDocument();
  });
});
