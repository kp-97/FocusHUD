/**
 * Entity Data Store for FocusHUD
 * Manages seed/mock entities, localStorage caching, and SQLite synchronization triggers.
 */

import type { GoalNode, TaskItem, ProjectItem, CalendarEvent, NoteItem } from "../types/entities";
import { isTauriEnvironment, syncGoals, syncTasks, syncNotes, syncCalendarEvents } from "../services/dbService";
import { treeToGoalsFlat, treeToTasksFlat, appEventsToDb } from "../services/dbAdapters";
import { getTodayDateString } from "../utils/formatters";

export const getTodayString = getTodayDateString;

const loadEntity = <T>(key: string, fallback: T): T => {
  const raw = localStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

// Initial Goals
export const DEFAULT_GOALS: GoalNode[] = [
  {
    id: "g1",
    title: "LAUNCH FOCUS-HUD V2",
    completed: false,
    children: [
      {
        id: "g1-1",
        title: "MULTI-DOCK WINDOW CLIPPING",
        completed: true,
        completedAt: getTodayString(),
        children: [
          { id: "g1-1-1", title: "STATIONARY CANVAS HWND", completed: true, completedAt: getTodayString() },
          { id: "g1-1-2", title: "SETWINDOWRGN BLIT ENGINE", completed: true, completedAt: getTodayString() },
        ],
      },
      {
        id: "g1-2",
        title: "SCI-FI HUD INTERACTIVE VIEWS",
        completed: false,
        children: [
          { id: "g1-2-1", title: "3D TREE HIERARCHY ENGINE", completed: true, completedAt: getTodayString() },
          { id: "g1-2-2", title: "DUAL-SPLIT HOME VIEW", completed: false },
        ],
      },
    ],
  },
  {
    id: "g2",
    title: "INTEGRATE LOCAL LLM AGENT",
    completed: false,
    children: [
      { id: "g2-1", title: "STREAMING BUFFER PROTOCOL", completed: true, completedAt: getTodayString() },
      { id: "g2-2", title: "VOICE AGENT JARVIS INTEGRATION", completed: false },
    ],
  },
];

export const loadGoals = (): GoalNode[] => loadEntity("focushud_goals", DEFAULT_GOALS);

export const saveGoals = (goals: GoalNode[]) => {
  localStorage.setItem("focushud_goals", JSON.stringify(goals));
  if (isTauriEnvironment()) {
    syncGoals(treeToGoalsFlat(goals)).catch(() => {});
  }
};

// Initial Tasks
export const DEFAULT_TASKS: TaskItem[] = [
  {
    id: "t1",
    title: "VERIFY 120FPS DOCK RESIZE DRAG",
    completed: true,
    completedAt: getTodayString(),
    goalId: "g1",
    status: "done",
    subtasks: [
      { id: "t1-1", title: "TEST ZERO-HWND-RESIZE PIPELINE", completed: true, completedAt: getTodayString(), status: "done" },
    ],
  },
  {
    id: "t2",
    title: "IMPLEMENT 3D GOALS PROJECTION",
    completed: true,
    completedAt: getTodayString(),
    goalId: "g1",
    status: "done",
    subtasks: [
      { id: "t2-1", title: "3D CANVAS MATRIX ENGINE", completed: true, completedAt: getTodayString(), status: "done" },
      { id: "t2-2", title: "CYBERPUNK WIREFRAME GLOW", completed: true, completedAt: getTodayString(), status: "done" },
    ],
  },
  {
    id: "t3",
    title: "SPLIT HOME VIEW DUAL SLOTS",
    completed: false,
    dueDate: getTodayString(),
    goalId: "g1",
    status: "in_progress",
    subtasks: [
      { id: "t3-1", title: "TOP SLOT CUSTOM SELECTOR", completed: false, status: "todo" },
      { id: "t3-2", title: "BOTTOM SLOT CUSTOM SELECTOR", completed: false, status: "todo" },
    ],
  },
  {
    id: "t4",
    title: "CONFIGURE CALENDAR HORIZONTAL WEEK SCROLL",
    completed: false,
    dueDate: getTodayString(),
    goalId: null,
    status: "todo",
  },
  {
    id: "t5",
    title: "AUDIT NVML TELEMETRY EFFICIENCY",
    completed: false,
    goalId: null,
    status: "todo",
  },
];

export const loadTasks = (): TaskItem[] => loadEntity("focushud_tasks", DEFAULT_TASKS);

export const saveTasks = (tasks: TaskItem[]) => {
  localStorage.setItem("focushud_tasks", JSON.stringify(tasks));
  if (isTauriEnvironment()) {
    syncTasks(treeToTasksFlat(tasks)).catch(() => {});
  }
};

// Initial Projects (browser-mode fallback when SQLite is unavailable)
export const DEFAULT_PROJECTS: ProjectItem[] = [];

export const loadProjects = (): ProjectItem[] =>
  loadEntity("focushud_projects", DEFAULT_PROJECTS);

export const saveProjects = (projects: ProjectItem[]) => {
  localStorage.setItem("focushud_projects", JSON.stringify(projects));
};

// Initial Calendar Events
export const DEFAULT_EVENTS: CalendarEvent[] = [
  { id: "e1", title: "DEEP FOCUS BLOCK", date: getTodayString(), startTime: "09:00", endTime: "11:30", color: "#00e5ff" },
  { id: "e2", title: "SYSTEM ARCHITECTURE REVIEW", date: getTodayString(), startTime: "13:00", endTime: "14:00", color: "#ff9100" },
  { id: "e3", title: "AI MODEL BENCHMARKING", date: getTodayString(), startTime: "15:30", endTime: "17:00", color: "#00e676" },
];

export const loadEvents = (): CalendarEvent[] => loadEntity("focushud_events", DEFAULT_EVENTS);

export const saveEvents = (events: CalendarEvent[]) => {
  localStorage.setItem("focushud_events", JSON.stringify(events));
  if (isTauriEnvironment()) {
    syncCalendarEvents(appEventsToDb(events)).catch(() => {});
  }
};

// Initial Notes
export const DEFAULT_NOTES: NoteItem[] = [
  {
    id: "note_scratchpad_welcome",
    title: "SCRATCHPAD & QUICK NOTES",
    content: "# Welcome to FocusHUD Notes\n\nFast, accessible notepad directly within your HUD overlay.\n\n- [ ] Review daily priorities\n- [ ] Capture thoughts without switching context\n\n### Keyboard Shortcuts\n- **Ctrl+N**: Create a new note\n- **Ctrl+F**: Search notes\n- **Ctrl+Delete**: Delete selected note\n\nNotes auto-save as you type and synchronize seamlessly across docks.",
    isPinned: true,
    sortOrder: 0,
    createdAt: Date.now() - 3600000,
    updatedAt: Date.now(),
  },
];

export const loadNotes = (): NoteItem[] => loadEntity("focushud_notes", DEFAULT_NOTES);

export const saveNotes = (notes: NoteItem[]) => {
  localStorage.setItem("focushud_notes", JSON.stringify(notes));
  if (isTauriEnvironment()) {
    try {
      const res = syncNotes(notes);
      if (res && typeof (res as Promise<boolean>).catch === "function") {
        (res as Promise<boolean>).catch(() => {});
      }
    } catch {}
  }
};

