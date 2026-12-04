export interface NoteItem {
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

export interface GoalNode {
  id: string;
  title: string;
  completed: boolean;
  completedAt?: string;
  parentId?: string | null;
  projectId?: string | null;
  children?: GoalNode[];
}

export interface TaskItem {
  id: string;
  title: string;
  completed: boolean;
  completedAt?: string;
  dueDate?: string | null;
  goalId?: string | null;
  projectId?: string | null;
  parentId?: string | null;
  status: "todo" | "in_progress" | "done";
  subtasks?: TaskItem[];
}

export type ProjectStatus = "active" | "completed" | "archived";

export interface ProjectItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  folderPath: string;
  status: ProjectStatus;
  color?: string | null;
  createdAt: number;
  updatedAt: number;
  taskCount: number;
  goalCount: number;
  noteCount: number;
  artifactCount: number;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  location?: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm (24H internally)
  endTime: string; // HH:mm (24H internally)
  isAllDay?: boolean;
  recurrence?: string; // "none" | "daily" | "weekly" | "monthly" | "annually" | "weekday" | custom JSON
  color?: string;
  createdAt?: number;
  updatedAt?: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

