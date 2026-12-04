/**
 * SQLite Database Service for FocusHUD
 * Connects to the Rust SQLite backend via Tauri IPC.
 * Supports real-time dual-window cache updates via Tauri events.
 */

import { isTauriEnvironment, invokeTauri, invokeTauriBool } from "./ipc";

export { isTauriEnvironment };

export interface DbGoal {
  id: string;
  parentId?: string | null;
  projectId?: string | null;
  title: string;
  description?: string;
  status: "active" | "completed" | "paused" | "archived" | string;
  targetDate?: string | null;
  sortOrder?: number;
  createdAt?: number;
  updatedAt?: number;
}

export interface DbTask {
  id: string;
  parentId?: string | null;
  goalId?: string | null;
  projectId?: string | null;
  title: string;
  description?: string;
  status: "todo" | "in_progress" | "done" | "blocked" | string;
  priority?: number;
  dueDate?: string | null;
  estimatedMinutes?: number | null;
  sortOrder?: number;
  createdAt?: number;
  updatedAt?: number;
}

export interface DbProject {
  id: string;
  name: string;
  slug: string;
  description?: string;
  folderPath: string;
  status: "active" | "completed" | "archived" | string;
  color?: string | null;
  createdAt?: number;
  updatedAt?: number;
  taskCount?: number;
  goalCount?: number;
  noteCount?: number;
  artifactCount?: number;
}

export interface CreateProjectInput {
  name: string;
  description?: string;
  customFolderPath?: string | null;
  color?: string | null;
}

export interface UpdateProjectInput {
  id: string;
  name?: string;
  description?: string;
  status?: "active" | "completed" | "archived";
  color?: string | null;
  folderPath?: string;
}

export interface DbNote {
  id: string;
  parentId?: string | null;
  goalId?: string | null;
  taskId?: string | null;
  projectId?: string | null;
  calendarEventId?: string | null;
  title: string;
  content: string;
  isPinned?: boolean;
  sortOrder?: number;
  createdAt?: number;
  updatedAt?: number;
  filePath?: string | null;
  relativePath?: string | null;
}

export interface NoteFolder {
  name: string;
  relativePath: string;
  children: NoteFolder[];
}

export interface DbCalendarEvent {
  id: string;
  title: string;
  description?: string;
  location?: string;
  date: string;
  startTime: string;
  endTime: string;
  isAllDay?: boolean;
  recurrence?: string;
  color?: string;
  createdAt?: number;
  updatedAt?: number;
}

export interface DbChangePayload {
  entity: "goals" | "tasks" | "projects" | "notes" | "calendar_events" | "all" | string;
  action: "save" | "delete" | "migrate" | string;
  id?: string | null;
}

export interface LegacyGoalNode {
  id: string;
  title: string;
  completed?: boolean;
  completedAt?: string;
  parentId?: string | null;
  children?: LegacyGoalNode[];
}

export interface LegacyTaskItem {
  id: string;
  title: string;
  completed?: boolean;
  completedAt?: string;
  goalId?: string | null;
  parentId?: string | null;
  status?: string;
  subtasks?: LegacyTaskItem[];
}

export interface LegacyActionPlanNode {
  id: string;
  title: string;
  completed?: boolean;
  completedAt?: string;
  parentId?: string | null;
  children?: LegacyActionPlanNode[];
}

export interface LegacyStorageData {
  goals?: LegacyGoalNode[];
  tasks?: LegacyTaskItem[];
  actionPlans?: LegacyActionPlanNode[];
}

// ========================================================
// Goals
// ========================================================

export async function fetchGoals(): Promise<DbGoal[]> {
  const res = await invokeTauri<DbGoal[]>("get_goals");
  return res ?? [];
}

export async function persistGoal(goal: DbGoal): Promise<DbGoal | null> {
  return invokeTauri<DbGoal>("save_goal", { goal });
}

export async function removeGoal(id: string): Promise<boolean> {
  return invokeTauriBool("delete_goal", { id });
}

export async function syncGoals(goals: DbGoal[]): Promise<boolean> {
  return invokeTauriBool("sync_goals", { goals });
}

// ========================================================
// Tasks
// ========================================================

export async function fetchTasks(): Promise<DbTask[]> {
  const res = await invokeTauri<DbTask[]>("get_tasks");
  return res ?? [];
}

export async function persistTask(task: DbTask): Promise<DbTask | null> {
  return invokeTauri<DbTask>("save_task", { task });
}

export async function removeTask(id: string): Promise<boolean> {
  return invokeTauriBool("delete_task", { id });
}

export async function syncTasks(tasks: DbTask[]): Promise<boolean> {
  return invokeTauriBool("sync_tasks", { tasks });
}

// ========================================================
// Projects
// ========================================================

export async function fetchProjects(): Promise<DbProject[]> {
  const res = await invokeTauri<DbProject[]>("get_projects");
  return res ?? [];
}

export async function fetchProject(id: string): Promise<DbProject | null> {
  return invokeTauri<DbProject>("get_project", { id });
}

export async function createProject(input: CreateProjectInput): Promise<DbProject | null> {
  return invokeTauri<DbProject>("create_project", {
    name: input.name,
    description: input.description ?? null,
    customFolderPath: input.customFolderPath ?? null,
    color: input.color ?? null,
  });
}

export async function updateProject(input: UpdateProjectInput): Promise<DbProject | null> {
  return invokeTauri<DbProject>("update_project", {
    id: input.id,
    name: input.name ?? null,
    description: input.description ?? null,
    status: input.status ?? null,
    color: input.color ?? null,
    folderPath: input.folderPath ?? null,
  });
}

export async function deleteProject(id: string, deleteFolder = false): Promise<boolean> {
  return invokeTauriBool("delete_project", { id, deleteFolder });
}

export async function openProjectFolder(id: string): Promise<boolean> {
  return invokeTauriBool("open_project_folder", { id });
}

export async function pickProjectFolder(): Promise<string | null> {
  const res = await invokeTauri<string | null>("pick_project_folder");
  return res ?? null;
}

// ========================================================
// Notes
// ========================================================

export async function fetchNotes(): Promise<DbNote[]> {
  const res = await invokeTauri<DbNote[]>("get_notes");
  return res ?? [];
}

export async function persistNote(note: DbNote): Promise<DbNote | null> {
  return invokeTauri<DbNote>("save_note", { note });
}

export async function removeNote(id: string): Promise<boolean> {
  return invokeTauriBool("delete_note", { id });
}

export async function syncNotes(notes: DbNote[]): Promise<boolean> {
  return invokeTauriBool("sync_notes", { notes });
}

export async function fetchNotesDir(): Promise<string> {
  const res = await invokeTauri<string>("get_notes_dir");
  return res ?? "";
}

export async function updateNotesDir(path: string, migrateExisting: boolean): Promise<boolean> {
  return invokeTauriBool("set_notes_dir", { path, migrateExisting });
}

export async function pickNotesDir(): Promise<string | null> {
  const res = await invokeTauri<string | null>("pick_notes_dir");
  return res ?? null;
}

export async function fetchNoteFolders(): Promise<NoteFolder[]> {
  const res = await invokeTauri<NoteFolder[]>("list_note_folders");
  return res ?? [];
}

export async function createNoteFolder(relativePath: string): Promise<boolean> {
  return invokeTauriBool("create_note_folder", { relativePath });
}

export async function renameNoteFolder(oldPath: string, newPath: string): Promise<boolean> {
  return invokeTauriBool("rename_note_folder", { oldPath, newPath });
}

export async function deleteNoteFolder(relativePath: string): Promise<boolean> {
  return invokeTauriBool("delete_note_folder", { relativePath });
}

export async function moveNoteToFolder(noteId: string, targetFolder: string): Promise<DbNote | null> {
  return invokeTauri<DbNote>("move_note_to_folder", { noteId, targetFolder });
}

export async function readNoteFile(filePath: string): Promise<string | null> {
  return invokeTauri<string>("read_note_file", { filePath });
}

// ========================================================
// Calendar Events API
// ========================================================

export async function fetchCalendarEvents(): Promise<DbCalendarEvent[]> {
  const res = await invokeTauri<DbCalendarEvent[]>("get_calendar_events");
  return res ?? [];
}

export async function saveCalendarEvent(event: DbCalendarEvent): Promise<boolean> {
  return invokeTauriBool("save_calendar_event", { event });
}

export async function deleteCalendarEvent(id: string): Promise<boolean> {
  return invokeTauriBool("delete_calendar_event", { id });
}

export async function syncCalendarEvents(events: DbCalendarEvent[]): Promise<boolean> {
  return invokeTauriBool("sync_calendar_events", { events });
}

// ========================================================
// State & Migration
// ========================================================

export async function checkDbIsEmpty(): Promise<boolean> {
  const res = await invokeTauri<boolean>("check_db_is_empty");
  return res ?? false;
}

export async function migrateLegacyStorage(data: LegacyStorageData): Promise<boolean> {
  return invokeTauriBool("migrate_legacy_data", { data });
}

// ========================================================
// Real-Time Cross-Window Synchronization Listener
// ========================================================

export async function onDbChange(
  callback: (payload: DbChangePayload) => void
): Promise<(() => void) | null> {
  const domHandler = (e: Event) => {
    const detail = (e as CustomEvent<DbChangePayload>).detail;
    if (detail) {
      callback(detail);
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("focushud:db-change", domHandler);
  }

  if (!isTauriEnvironment()) {
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("focushud:db-change", domHandler);
      }
    };
  }

  try {
    const { listen } = await import("@tauri-apps/api/event");
    const unlisten = await listen<DbChangePayload>("db-change", (event) => {
      callback(event.payload);
    });
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("focushud:db-change", domHandler);
      }
      unlisten();
    };
  } catch {
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("focushud:db-change", domHandler);
      }
    };
  }
}
