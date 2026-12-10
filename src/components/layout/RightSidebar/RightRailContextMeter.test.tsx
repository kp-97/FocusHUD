import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { RightRailContextMeter } from "./RightRailContextMeter";

vi.mock("../../../services/aiService", () => ({
  fetchChatSessions: vi.fn().mockResolvedValue([{ id: "s1", title: "Session 1" }]),
  fetchChatMessages: vi.fn().mockResolvedValue([
    {
      id: "m1",
      sessionId: "s1",
      role: "user",
      content: "Hello AI",
      createdAt: Date.now(),
    },
    {
      id: "m2",
      sessionId: "s1",
      role: "assistant",
      content: "Hello human",
      createdAt: Date.now(),
    },
  ]),
  loadAiSettings: vi.fn().mockReturnValue({
    provider: "openai",
    model: "gpt-4o",
    systemPrompt: "You are tactical AI.",
  }),
}));

describe("RightRailContextMeter Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the compact CTX meter on the rail with all four proportional segments", async () => {
    render(<RightRailContextMeter />);

    await waitFor(() => {
      expect(screen.getByTestId("right-rail-context-meter")).toBeInTheDocument();
      expect(screen.getByText("CTX")).toBeInTheDocument();
    });

    const chatSeg = screen.getByTestId("mini-bar-chat");
    const toolsSeg = screen.getByTestId("mini-bar-tools");
    const systemSeg = screen.getByTestId("mini-bar-system");
    const freeSeg = screen.getByTestId("mini-bar-free");

    expect(chatSeg).toBeInTheDocument();
    expect(toolsSeg).toBeInTheDocument();
    expect(systemSeg).toBeInTheDocument();
    expect(freeSeg).toBeInTheDocument();

    // Free Window Space should dominate on a 128k context window with 2 short messages
    const freeWidth = parseFloat(freeSeg.style.width);
    expect(freeWidth).toBeGreaterThan(90);
    expect(freeSeg.getAttribute("title")).toContain("Free Window Space:");
  });

  it("opens details flyout with four-segment bar and Free Window Space legend", async () => {
    render(<RightRailContextMeter />);

    const meterBtn = await screen.findByTestId("right-rail-context-meter");
    fireEvent.click(meterBtn);

    expect(screen.getByTestId("context-meter-details")).toBeInTheDocument();
    expect(screen.getByText("CONTEXT TELEMETRY")).toBeInTheDocument();
    expect(screen.getByText("Chat Messages")).toBeInTheDocument();
    expect(screen.getByText("Tool Context & Schema")).toBeInTheDocument();
    expect(screen.getByText("System & Time Prompt")).toBeInTheDocument();
    expect(screen.getByText("Free Window Space")).toBeInTheDocument();

    const flyoutChat = screen.getByTestId("flyout-bar-chat");
    const flyoutTools = screen.getByTestId("flyout-bar-tools");
    const flyoutSystem = screen.getByTestId("flyout-bar-system");
    const flyoutFree = screen.getByTestId("flyout-bar-free");

    const sumWidths =
      parseFloat(flyoutChat.style.width) +
      parseFloat(flyoutTools.style.width) +
      parseFloat(flyoutSystem.style.width) +
      parseFloat(flyoutFree.style.width);
    expect(sumWidths).toBeCloseTo(100, 1);
  });
});
