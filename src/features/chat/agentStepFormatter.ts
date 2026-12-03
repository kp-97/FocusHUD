import type { AgentStep, ToolCallItem } from "../../types/ai";

export type LoopPhase =
  | "thinking"
  | "reviewing"
  | "synthesis"
  | "stopped"
  | "max_depth"
  | "cycle";

const PRIORITY_LABELS: Record<number, string> = {
  1: "urgent",
  2: "high-priority",
  3: "medium-priority",
  4: "low-priority",
};

const TASK_STATUS_LABELS: Record<string, string> = {
  todo: "to-do",
  in_progress: "in-progress",
  done: "completed",
  pending: "pending",
  all: "all",
};

const POMODORO_MODE_LABELS: Record<string, string> = {
  focus: "focus",
  short_break: "short break",
  long_break: "long break",
};

/**
 * Safely parses raw JSON tool arguments into a plain record.
 */
export function parseToolArgs(rawArgs?: string): Record<string, unknown> {
  if (!rawArgs || !rawArgs.trim()) return {};
  try {
    const parsed = JSON.parse(rawArgs);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Ignore malformed JSON and fall back to empty args
  }
  return {};
}

function getStringArg(args: Record<string, unknown>, key: string): string | undefined {
  const val = args[key];
  if (typeof val === "string" && val.trim()) {
    return val.trim();
  }
  return undefined;
}

function getNumberArg(args: Record<string, unknown>, key: string): number | undefined {
  const val = args[key];
  if (typeof val === "number" && Number.isFinite(val)) {
    return val;
  }
  return undefined;
}

function truncateQuote(value: string, maxLen = 48): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

function humanizeToolName(name: string): string {
  const normalized = name
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase();
  return normalized ? `Running ${normalized}` : "Running tool";
}

/**
 * Converts an agent loop phase into a concise plain-English description.
 */
export function formatLoopPhaseDescription(phase: LoopPhase, iteration = 1): string {
  switch (phase) {
    case "thinking":
      return iteration > 1
        ? "Reviewing results and planning next step"
        : "Understanding your request";
    case "reviewing":
      return "Reviewing results and planning next step";
    case "synthesis":
      return "Writing response";
    case "stopped":
      return "Stopped by user";
    case "max_depth":
      return "Reached maximum step limit and wrapping up";
    case "cycle":
      return "Detected repeated step and wrapping up";
    default:
      return "Thinking";
  }
}

/**
 * Converts a tool call name and JSON arguments into a concise plain-English description.
 */
export function formatToolStepDescription(name: string, rawArgs?: string): string {
  const args = parseToolArgs(rawArgs);
  const normalizedName = name.trim().toLowerCase();

  switch (normalizedName) {
    case "get_current_time":
      return "Checking the current date and time";

    case "get_workspace_summary":
      return "Reviewing your workspace overview";

    case "get_tasks": {
      const status = getStringArg(args, "status")?.toLowerCase();
      const priority = getNumberArg(args, "priority");
      const priorityLabel = priority !== undefined ? PRIORITY_LABELS[priority] : undefined;
      const statusLabel = status ? TASK_STATUS_LABELS[status] : undefined;

      if (priorityLabel && statusLabel && statusLabel !== "all") {
        return `Checking ${priorityLabel} ${statusLabel} tasks`;
      }
      if (priorityLabel) {
        return `Checking ${priorityLabel} tasks`;
      }
      if (statusLabel === "all") {
        return "Checking all your tasks";
      }
      if (statusLabel) {
        return `Checking ${statusLabel} tasks`;
      }
      return "Checking your tasks";
    }

    case "create_task": {
      const title = getStringArg(args, "title");
      return title ? `Creating task "${truncateQuote(title)}"` : "Creating a new task";
    }

    case "update_task": {
      const title = getStringArg(args, "title");
      const status = getStringArg(args, "status")?.toLowerCase();
      if (status === "done") {
        return title ? `Marking task "${truncateQuote(title)}" as done` : "Marking task as done";
      }
      if (status === "in_progress") {
        return title
          ? `Marking task "${truncateQuote(title)}" as in progress`
          : "Marking task as in progress";
      }
      return title ? `Updating task "${truncateQuote(title)}"` : "Updating task";
    }

    case "delete_task":
      return "Deleting a task";

    case "get_goals": {
      const status = getStringArg(args, "status")?.toLowerCase();
      if (status === "completed") return "Checking your completed goals";
      if (status === "all") return "Checking all your goals";
      return "Checking your active goals";
    }

    case "create_goal": {
      const title = getStringArg(args, "title");
      return title ? `Creating goal "${truncateQuote(title)}"` : "Creating a new goal";
    }

    case "update_goal": {
      const title = getStringArg(args, "title");
      const status = getStringArg(args, "status")?.toLowerCase();
      if (status === "completed") {
        return title
          ? `Marking goal "${truncateQuote(title)}" as completed`
          : "Marking goal as completed";
      }
      return title ? `Updating goal "${truncateQuote(title)}"` : "Updating goal";
    }

    case "delete_goal":
      return "Deleting a goal";

    case "get_pomodoro_status":
      return "Checking the focus timer";

    case "control_pomodoro": {
      const action = getStringArg(args, "action")?.toLowerCase();
      const mode = getStringArg(args, "mode")?.toLowerCase();
      const duration = getNumberArg(args, "durationMinutes");
      const modeLabel = mode ? POMODORO_MODE_LABELS[mode] || mode : "focus";
      const durationSuffix = duration ? ` (${duration}m)` : "";

      switch (action) {
        case "start":
          return `Starting the ${modeLabel} timer${durationSuffix}`;
        case "pause":
          return "Pausing the focus timer";
        case "reset":
          return "Resetting the focus timer";
        case "skip":
          return "Skipping to the next timer phase";
        case "stop":
          return "Stopping the focus timer";
        default:
          return "Updating the focus timer";
      }
    }

    case "search_notes": {
      const query = getStringArg(args, "query");
      return query ? `Searching notes for "${truncateQuote(query)}"` : "Searching your notes";
    }

    case "read_note": {
      const title = getStringArg(args, "title");
      return title ? `Reading note "${truncateQuote(title)}"` : "Reading a note";
    }

    case "create_note": {
      const title = getStringArg(args, "title");
      return title ? `Creating note "${truncateQuote(title)}"` : "Creating a new note";
    }

    case "update_note": {
      const title = getStringArg(args, "title");
      const append = args.append === true;
      if (append) {
        return title ? `Appending to note "${truncateQuote(title)}"` : "Appending to a note";
      }
      return title ? `Updating note "${truncateQuote(title)}"` : "Updating a note";
    }

    case "get_system_diagnostics":
      return "Checking system performance stats";

    case "get_calendar_events": {
      const startDate = getStringArg(args, "startDate");
      const endDate = getStringArg(args, "endDate");
      const query = getStringArg(args, "query");

      let base = "Checking your calendar";
      if (startDate && endDate) {
        base =
          startDate === endDate
            ? `Checking your calendar for ${startDate}`
            : `Checking your calendar from ${startDate} to ${endDate}`;
      } else if (startDate) {
        base = `Checking your calendar from ${startDate}`;
      } else if (endDate) {
        base = `Checking your calendar through ${endDate}`;
      }

      return query ? `${base} for "${truncateQuote(query)}"` : base;
    }

    case "create_calendar_event": {
      const title = getStringArg(args, "title");
      const date = getStringArg(args, "date");
      if (title && date) {
        return `Scheduling "${truncateQuote(title)}" on ${date}`;
      }
      if (title) {
        return `Scheduling "${truncateQuote(title)}"`;
      }
      return "Scheduling a calendar event";
    }

    case "update_calendar_event": {
      const title = getStringArg(args, "title");
      return title
        ? `Updating calendar event "${truncateQuote(title)}"`
        : "Updating calendar event";
    }

    case "delete_calendar_event":
      return "Deleting calendar event";

    default:
      return humanizeToolName(name);
  }
}

function pluralize(count: number, singular: string, plural?: string): string {
  return count === 1 ? `1 ${singular}` : `${count} ${plural ?? `${singular}s`}`;
}

/**
 * Produces an optional concise plain-English outcome summary from a tool's raw result string.
 */
export function formatToolResultDetail(
  name: string,
  result?: string,
  isError = false
): string | undefined {
  if (!result || !result.trim()) {
    return isError ? "Could not complete step" : undefined;
  }

  let data: Record<string, unknown> | null = null;
  try {
    const parsed = JSON.parse(result);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      data = parsed as Record<string, unknown>;
    }
  } catch {
    return isError ? `Could not complete step: ${truncateQuote(result, 80)}` : undefined;
  }

  if (!data) {
    return isError ? "Could not complete step" : undefined;
  }

  if (isError || data.status === "error" || typeof data.error === "string") {
    const reason =
      (typeof data.error === "string" && data.error.trim()) ||
      (typeof data.message === "string" && data.message.trim()) ||
      undefined;
    return reason
      ? `Could not complete step: ${truncateQuote(reason, 80)}`
      : "Could not complete step";
  }

  const normalizedName = name.trim().toLowerCase();

  if (normalizedName === "get_tasks" && Array.isArray(data.tasks)) {
    return data.tasks.length === 0
      ? "No matching tasks found"
      : `Found ${pluralize(data.tasks.length, "task")}`;
  }

  if (normalizedName === "get_goals" && Array.isArray(data.goals)) {
    return data.goals.length === 0
      ? "No matching goals found"
      : `Found ${pluralize(data.goals.length, "goal")}`;
  }

  if (normalizedName === "search_notes" && Array.isArray(data.notes)) {
    return data.notes.length === 0
      ? "No matching notes found"
      : `Found ${pluralize(data.notes.length, "matching note")}`;
  }

  if (normalizedName === "get_calendar_events" && Array.isArray(data.events)) {
    const eventCount = data.events.length;
    const taskCount = Array.isArray(data.tasks) ? data.tasks.length : 0;
    if (eventCount === 0 && taskCount === 0) {
      return "No scheduled events found";
    }
    if (eventCount > 0 && taskCount > 0) {
      return `Found ${pluralize(eventCount, "event")} and ${pluralize(taskCount, "task")}`;
    }
    if (eventCount > 0) {
      return `Found ${pluralize(eventCount, "event")}`;
    }
    return `Found ${pluralize(taskCount, "calendar task")}`;
  }

  if (normalizedName === "get_current_time" && typeof data.formatted === "string") {
    return data.formatted;
  }

  if (normalizedName === "read_note" && data.note && typeof data.note === "object") {
    const noteTitle = (data.note as Record<string, unknown>).title;
    return typeof noteTitle === "string" && noteTitle.trim()
      ? `Loaded "${truncateQuote(noteTitle)}"`
      : "Loaded note";
  }

  if (typeof data.message === "string" && data.message.trim()) {
    return truncateQuote(data.message, 80);
  }

  if (normalizedName.startsWith("create_")) return "Created successfully";
  if (normalizedName.startsWith("update_")) return "Updated successfully";
  if (normalizedName.startsWith("delete_")) return "Deleted successfully";

  return undefined;
}

/**
 * Backwards-compatible helper: derives plain-English AgentSteps from legacy persisted
 * messages that only have `toolCalls` and no `agentSteps`.
 */
export function deriveAgentStepsFromToolCalls(toolCalls?: ToolCallItem[]): AgentStep[] {
  if (!toolCalls || toolCalls.length === 0) return [];
  return toolCalls.map((tc, idx) => {
    const status: AgentStep["status"] =
      tc.status === "error"
        ? "error"
        : tc.status === "executing" || tc.status === "pending"
          ? "running"
          : "done";

    return {
      id: `derived_${tc.id || idx}`,
      iteration: tc.step ?? 1,
      kind: "tool",
      description: formatToolStepDescription(tc.name, tc.arguments),
      detail: formatToolResultDetail(tc.name, tc.result, status === "error"),
      status,
      durationMs: tc.durationMs,
      toolCallId: tc.id,
    };
  });
}
