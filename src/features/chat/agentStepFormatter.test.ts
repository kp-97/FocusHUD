import { describe, it, expect } from "vitest";
import { DEFAULT_AI_TOOLS } from "../../types/ai";
import {
  formatLoopPhaseDescription,
  formatToolStepDescription,
  formatToolResultDetail,
  deriveAgentStepsFromToolCalls,
  parseToolArgs,
} from "./agentStepFormatter";

describe("agentStepFormatter", () => {
  describe("parseToolArgs", () => {
    it("parses valid JSON objects and returns empty object on malformed/empty input", () => {
      expect(parseToolArgs('{"query":"roadmap"}')).toEqual({ query: "roadmap" });
      expect(parseToolArgs("")).toEqual({});
      expect(parseToolArgs("{bad json")).toEqual({});
      expect(parseToolArgs("[1,2,3]")).toEqual({});
    });
  });

  describe("formatLoopPhaseDescription", () => {
    it("formats all agent loop phases in plain English", () => {
      expect(formatLoopPhaseDescription("thinking", 1)).toBe("Understanding your request");
      expect(formatLoopPhaseDescription("thinking", 2)).toBe(
        "Reviewing results and planning next step"
      );
      expect(formatLoopPhaseDescription("reviewing", 2)).toBe(
        "Reviewing results and planning next step"
      );
      expect(formatLoopPhaseDescription("synthesis")).toBe("Writing response");
      expect(formatLoopPhaseDescription("stopped")).toBe("Stopped by user");
      expect(formatLoopPhaseDescription("max_depth")).toBe(
        "Reached maximum step limit and wrapping up"
      );
      expect(formatLoopPhaseDescription("cycle")).toBe(
        "Detected repeated step and wrapping up"
      );
    });
  });

  describe("formatToolStepDescription", () => {
    it("provides tailored plain-English descriptions for all 21 built-in tools", () => {
      const cases: Array<[string, string | undefined, string]> = [
        ["get_current_time", "{}", "Checking the current date and time"],
        ["get_workspace_summary", "{}", "Reviewing your workspace overview"],
        ["get_tasks", '{"status":"pending","priority":1}', "Checking urgent pending tasks"],
        ["get_goals", '{"status":"active"}', "Checking your active goals"],
        ["get_pomodoro_status", "{}", "Checking the focus timer"],
        ["create_task", '{"title":"Finish report"}', 'Creating task "Finish report"'],
        ["update_task", '{"id":"t1","status":"done"}', "Marking task as done"],
        ["delete_task", '{"id":"t1"}', "Deleting a task"],
        ["create_goal", '{"title":"Launch v1"}', 'Creating goal "Launch v1"'],
        ["update_goal", '{"id":"g1","status":"completed"}', "Marking goal as completed"],
        ["delete_goal", '{"id":"g1"}', "Deleting a goal"],
        ["control_pomodoro", '{"action":"start","durationMinutes":25}', "Starting the focus timer (25m)"],
        ["search_notes", '{"query":"Q4 roadmap"}', 'Searching notes for "Q4 roadmap"'],
        ["read_note", '{"title":"Meeting Notes"}', 'Reading note "Meeting Notes"'],
        ["create_note", '{"title":"Design Doc"}', 'Creating note "Design Doc"'],
        ["update_note", '{"id":"n1","title":"Design Doc","append":true}', 'Appending to note "Design Doc"'],
        ["get_system_diagnostics", "{}", "Checking system performance stats"],
        [
          "get_calendar_events",
          '{"startDate":"2026-12-03","endDate":"2026-12-03"}',
          "Checking your calendar for 2026-12-03",
        ],
        [
          "create_calendar_event",
          '{"title":"Standup","date":"2026-12-03"}',
          'Scheduling "Standup" on 2026-12-03',
        ],
        ["update_calendar_event", '{"id":"e1","title":"Standup"}', 'Updating calendar event "Standup"'],
        ["delete_calendar_event", '{"id":"e1"}', "Deleting calendar event"],
      ];

      // Ensure every built-in tool in DEFAULT_AI_TOOLS is covered
      const testedNames = new Set(cases.map(([name]) => name));
      for (const tool of DEFAULT_AI_TOOLS) {
        expect(testedNames.has(tool.name)).toBe(true);
      }

      for (const [name, args, expected] of cases) {
        expect(formatToolStepDescription(name, args)).toBe(expected);
      }
    });

    it("handles calendar ranges, keywords, pomodoro actions, and malformed args safely", () => {
      expect(
        formatToolStepDescription(
          "get_calendar_events",
          '{"startDate":"2026-12-01","endDate":"2026-12-07","query":"sync"}'
        )
      ).toBe('Checking your calendar from 2026-12-01 to 2026-12-07 for "sync"');
      expect(formatToolStepDescription("control_pomodoro", '{"action":"pause"}')).toBe(
        "Pausing the focus timer"
      );
      expect(formatToolStepDescription("create_task", "not-valid-json")).toBe(
        "Creating a new task"
      );
    });

    it("humanizes unknown or future tool names cleanly", () => {
      expect(formatToolStepDescription("fetch_weather", "{}")).toBe("Running fetch weather");
      expect(formatToolStepDescription("syncCalendarItems", "{}")).toBe(
        "Running sync calendar items"
      );
      expect(formatToolStepDescription("", "{}")).toBe("Running tool");
    });
  });

  describe("formatToolResultDetail", () => {
    it("summarizes counts, empty results, and errors in plain English", () => {
      expect(
        formatToolResultDetail("get_tasks", JSON.stringify({ tasks: [{ id: 1 }, { id: 2 }] }))
      ).toBe("Found 2 tasks");
      expect(formatToolResultDetail("get_tasks", JSON.stringify({ tasks: [] }))).toBe(
        "No matching tasks found"
      );
      expect(
        formatToolResultDetail("search_notes", JSON.stringify({ notes: [{ id: "n1" }] }))
      ).toBe("Found 1 matching note");
      expect(
        formatToolResultDetail(
          "get_calendar_events",
          JSON.stringify({ events: [{ id: "e1" }], tasks: [{ id: "t1" }, { id: "t2" }] })
        )
      ).toBe("Found 1 event and 2 tasks");
      expect(
        formatToolResultDetail(
          "create_task",
          JSON.stringify({ status: "error", error: "Title is required" }),
          true
        )
      ).toBe("Could not complete step: Title is required");
    });
  });

  describe("deriveAgentStepsFromToolCalls", () => {
    it("converts legacy toolCalls into plain-English AgentSteps", () => {
      const steps = deriveAgentStepsFromToolCalls([
        {
          id: "tc_1",
          name: "search_notes",
          arguments: '{"query":"assignment 1"}',
          result: JSON.stringify({ notes: [{ id: "n1" }, { id: "n2" }] }),
          status: "success",
          durationMs: 142,
          step: 1,
        },
      ]);

      expect(steps).toHaveLength(1);
      expect(steps[0]).toMatchObject({
        iteration: 1,
        kind: "tool",
        description: 'Searching notes for "assignment 1"',
        detail: "Found 2 matching notes",
        status: "done",
        durationMs: 142,
        toolCallId: "tc_1",
      });
    });
  });
});
