import type { GoalNode, TaskItem, ProjectItem, ProjectStatus, CalendarEvent, NoteItem } from "../types/entities";
import type { DbGoal, DbTask, DbProject, DbCalendarEvent, DbNote } from "./dbService";

// ========================================================
// Goals Tree <-> Flat DB Conversion
// ========================================================

export function dbGoalsToTree(flat: DbGoal[]): GoalNode[] {
  const map = new Map<string, GoalNode>();
  const roots: GoalNode[] = [];

  for (const g of flat) {
    map.set(g.id, {
      id: g.id,
      title: g.title,
      completed: g.status === "completed",
      parentId: g.parentId ?? undefined,
      projectId: g.projectId ?? null,
      children: [],
    });
  }

  for (const g of flat) {
    const node = map.get(g.id)!;
    if (g.parentId && map.has(g.parentId)) {
      map.get(g.parentId)!.children!.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

export function treeToGoalsFlat(nodes: GoalNode[], parentId: string | null = null): DbGoal[] {
  const flat: DbGoal[] = [];

  nodes.forEach((node, index) => {
    const pid = node.parentId ?? parentId;
    flat.push({
      id: node.id,
      parentId: pid,
      projectId: node.projectId ?? null,
      title: node.title,
      description: "",
      status: node.completed ? "completed" : "active",
      sortOrder: index,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    if (node.children && node.children.length > 0) {
      flat.push(...treeToGoalsFlat(node.children, node.id));
    }
  });

  return flat;
}

// ========================================================
// Tasks Tree <-> Flat DB Conversion
// ========================================================

export function dbTasksToTree(flat: DbTask[]): TaskItem[] {
  const map = new Map<string, TaskItem>();
  const roots: TaskItem[] = [];

  for (const t of flat) {
    const status =
      t.status === "done" || t.status === "in_progress" || t.status === "todo"
        ? t.status
        : "todo";

    map.set(t.id, {
      id: t.id,
      title: t.title,
      completed: t.status === "done",
      dueDate: t.dueDate ?? null,
      goalId: t.goalId ?? null,
      projectId: t.projectId ?? null,
      parentId: t.parentId ?? undefined,
      status,
      subtasks: [],
    });
  }

  for (const t of flat) {
    const item = map.get(t.id)!;
    if (t.parentId && map.has(t.parentId)) {
      map.get(t.parentId)!.subtasks!.push(item);
    } else {
      roots.push(item);
    }
  }

  return roots;
}

export function treeToTasksFlat(items: TaskItem[], parentId: string | null = null): DbTask[] {
  const flat: DbTask[] = [];

  items.forEach((item, index) => {
    const pid = item.parentId ?? parentId;
    flat.push({
      id: item.id,
      parentId: pid,
      goalId: item.goalId ?? null,
      projectId: item.projectId ?? null,
      title: item.title,
      description: "",
      status: item.completed ? "done" : item.status || "todo",
      priority: 3,
      dueDate: item.dueDate ?? null,
      sortOrder: index,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    if (item.subtasks && item.subtasks.length > 0) {
      flat.push(...treeToTasksFlat(item.subtasks, item.id));
    }
  });

  return flat;
}

// ========================================================
// Projects DB Conversion
// ========================================================

export function dbProjectsToApp(flat: DbProject[]): ProjectItem[] {
  return flat.map((p) => {
    const status: ProjectStatus =
      p.status === "completed" || p.status === "archived" ? p.status : "active";
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      description: p.description ?? "",
      folderPath: p.folderPath,
      status,
      color: p.color ?? "#00e5ff",
      createdAt: p.createdAt ?? Date.now(),
      updatedAt: p.updatedAt ?? Date.now(),
      taskCount: p.taskCount ?? 0,
      goalCount: p.goalCount ?? 0,
      noteCount: p.noteCount ?? 0,
      artifactCount: p.artifactCount ?? 0,
    };
  });
}

// ========================================================
// Calendar Events DB Conversion
// ========================================================

export function dbEventsToApp(flat: DbCalendarEvent[]): CalendarEvent[] {
  return flat.map((e) => ({
    id: e.id,
    title: e.title,
    description: e.description || "",
    location: e.location || "",
    date: e.date,
    startTime: e.startTime,
    endTime: e.endTime,
    isAllDay: !!e.isAllDay,
    recurrence: e.recurrence || "none",
    color: e.color || "#00e5ff",
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
  }));
}

export function appEventsToDb(events: CalendarEvent[]): DbCalendarEvent[] {
  return events.map((e) => ({
    id: e.id,
    title: e.title,
    description: e.description || "",
    location: e.location || "",
    date: e.date,
    startTime: e.startTime,
    endTime: e.endTime,
    isAllDay: !!e.isAllDay,
    recurrence: e.recurrence || "none",
    color: e.color || "#00e5ff",
    createdAt: e.createdAt || Date.now(),
    updatedAt: e.updatedAt || Date.now(),
  }));
}

// ========================================================
// Notes DB Conversion
// ========================================================

export function dbNotesToApp(flat: DbNote[]): NoteItem[] {
  return flat.map((n) => ({
    id: n.id,
    parentId: n.parentId,
    goalId: n.goalId,
    taskId: n.taskId,
    projectId: n.projectId,
    calendarEventId: n.calendarEventId,
    title: n.title,
    content: n.content,
    isPinned: n.isPinned,
    sortOrder: n.sortOrder,
    createdAt: n.createdAt,
    updatedAt: n.updatedAt,
  }));
}

export function appNotesToDb(notes: NoteItem[]): DbNote[] {
  return notes.map((n) => ({
    id: n.id,
    parentId: n.parentId ?? null,
    goalId: n.goalId ?? null,
    taskId: n.taskId ?? null,
    projectId: n.projectId ?? null,
    calendarEventId: n.calendarEventId ?? null,
    title: n.title,
    content: n.content,
    isPinned: !!n.isPinned,
    sortOrder: n.sortOrder ?? 0,
    createdAt: n.createdAt || Date.now(),
    updatedAt: n.updatedAt || Date.now(),
  }));
}
