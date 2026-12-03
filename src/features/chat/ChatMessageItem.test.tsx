import { render, screen, act, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { ChatMessageItem } from "./ChatMessageItem";
import type { ChatMessageItem as ChatMessageType } from "../../types/ai";

describe("ChatMessageItem", () => {
  it("renders user message without AI duration badge", () => {
    const userMsg: ChatMessageType = {
      id: "u_1",
      sessionId: "sess_1",
      role: "user",
      content: "Can you analyze this project?",
      createdAt: 1700000000000,
    };

    render(<ChatMessageItem message={userMsg} />);
    expect(screen.getByText("OPERATOR")).toBeInTheDocument();
    expect(screen.getByText("Can you analyze this project?")).toBeInTheDocument();
    expect(screen.queryByTestId("message-elapsed-time")).not.toBeInTheDocument();
  });

  it("renders collapsible plain-English steps for completed messages and derives steps from legacy toolCalls", () => {
    const assistantMsg: ChatMessageType = {
      id: "a_1",
      sessionId: "sess_1",
      role: "assistant",
      content: "Analysis complete.",
      createdAt: 1700000000000,
      durationMs: 3450,
      toolCalls: [
        {
          id: "tc_1",
          name: "search_notes",
          arguments: '{"query":"assignment 1"}',
          result: JSON.stringify({ notes: [{ id: "n1" }, { id: "n2" }] }),
          status: "success",
          durationMs: 142,
          step: 1,
        },
        {
          id: "tc_2",
          name: "get_tasks",
          arguments: '{"status":"all"}',
          result: JSON.stringify({ tasks: [] }),
          status: "success",
          durationMs: 85,
          step: 2,
        },
      ],
    };

    render(<ChatMessageItem message={assistantMsg} />);

    // Header info
    expect(screen.getByText("TACTICAL AI")).toBeInTheDocument();
    const totalTimeEl = screen.getByTestId("message-elapsed-time");
    expect(totalTimeEl).toBeInTheDocument();
    expect(totalTimeEl).toHaveTextContent("3.5s");

    // Collapsed summary shown by default on completed messages
    expect(screen.getByTestId("agent-steps-summary")).toHaveTextContent("Completed 2 steps · 3.5s");
    expect(screen.queryByTestId("agent-steps-list")).not.toBeInTheDocument();

    // Expand steps accordion
    fireEvent.click(screen.getByTestId("agent-steps-toggle"));
    expect(screen.getByTestId("agent-steps-list")).toBeInTheDocument();

    // Plain-English descriptions, details, step badges, and durations
    expect(screen.getByTestId("agent-step-0")).toHaveTextContent('Searching notes for "assignment 1"');
    expect(screen.getByTestId("agent-step-detail-0")).toHaveTextContent("Found 2 matching notes");
    expect(screen.getByTestId("tool-step-0")).toHaveTextContent("STEP 1");
    expect(screen.getByTestId("tool-duration-0")).toHaveTextContent("142ms");

    expect(screen.getByTestId("agent-step-1")).toHaveTextContent("Checking all your tasks");
    expect(screen.getByTestId("agent-step-detail-1")).toHaveTextContent("No matching tasks found");
    expect(screen.getByTestId("tool-step-1")).toHaveTextContent("STEP 2");
    expect(screen.getByTestId("tool-duration-1")).toHaveTextContent("85ms");

    // Optional technical details toggle
    expect(screen.queryByTestId("agent-step-tech-0")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("agent-step-tech-toggle-0"));
    expect(screen.getByTestId("agent-step-tech-0")).toHaveTextContent("search_notes");
    expect(screen.getByTestId("agent-step-tech-0")).toHaveTextContent('{"query":"assignment 1"}');
  });

  it("renders expanded live plain-English steps and error states while generating", () => {
    const liveMsg: ChatMessageType = {
      id: "a_live",
      sessionId: "sess_1",
      role: "assistant",
      content: "",
      createdAt: 1700000000000,
      agentSteps: [
        {
          id: "step_1_1",
          iteration: 1,
          kind: "thinking",
          description: "Understanding your request",
          status: "done",
          durationMs: 120,
        },
        {
          id: "step_1_2",
          iteration: 1,
          kind: "tool",
          description: "Checking your calendar for 2026-12-03",
          detail: "Could not complete step: Database locked",
          status: "error",
          durationMs: 55,
        },
        {
          id: "step_2_3",
          iteration: 2,
          kind: "thinking",
          description: "Reviewing results and planning next step",
          status: "running",
        },
      ],
    };

    render(<ChatMessageItem message={liveMsg} isGenerating={true} />);

    // Expanded automatically while generating
    expect(screen.getByTestId("agent-steps-list")).toBeInTheDocument();
    expect(screen.getByTestId("agent-steps-summary")).toHaveTextContent(
      "Reviewing results and planning next step…"
    );
    expect(screen.getByTestId("agent-step-0")).toHaveTextContent("Understanding your request");
    expect(screen.getByTestId("agent-step-1")).toHaveTextContent(
      "Checking your calendar for 2026-12-03"
    );
    expect(screen.getByTestId("agent-step-detail-1")).toHaveTextContent(
      "Could not complete step: Database locked"
    );
    expect(screen.getByTestId("agent-step-2")).toHaveTextContent(
      "Reviewing results and planning next step"
    );
  });

  it("renders live elapsed duration ticker when isGenerating is true", () => {
    vi.useFakeTimers();
    const now = Date.now();
    vi.setSystemTime(now);

    const assistantMsg: ChatMessageType = {
      id: "a_2",
      sessionId: "sess_1",
      role: "assistant",
      content: "",
      createdAt: now,
    };

    render(<ChatMessageItem message={assistantMsg} isGenerating={true} />);

    const totalTimeEl = screen.getByTestId("message-elapsed-time");
    expect(totalTimeEl).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1500);
    });

    expect(totalTimeEl).toHaveTextContent("1.5s");
    vi.useRealTimers();
  });
});
