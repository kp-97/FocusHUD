import { useState, useEffect, useCallback } from "react";
import {
  onDbChange,
  isTauriEnvironment,
  fetchGoals,
  fetchTasks,
  fetchProjects,
  fetchCalendarEvents,
  fetchNotes,
  DbGoal,
  DbTask,
  DbProject,
  DbCalendarEvent,
  DbNote,
} from "../services/dbService";
import { GoalNode, TaskItem, ProjectItem, CalendarEvent, NoteItem } from "../types/hud";
import {
  loadGoals,
  saveGoals,
  loadTasks,
  saveTasks,
  loadProjects,
  saveProjects,
  loadEvents,
  saveEvents,
  loadNotes,
  saveNotes,
} from "../stores/entityStore";
import {
  dbGoalsToTree,
  dbTasksToTree,
  dbProjectsToApp,
  dbEventsToApp,
  dbNotesToApp,
} from "../services/dbAdapters";

export interface SyncEntityOptions<TApp, TDb> {
  entity: "goals" | "tasks" | "projects" | "notes" | "calendar_events";
  loadInitial: () => TApp;
  fetchDb: () => Promise<TDb[]>;
  adapter: (db: TDb[]) => TApp;
  saveFn?: (items: TApp) => void;
  mergeFn?: (prev: TApp, incoming: TApp) => TApp;
}

export function useSyncEntity<TApp, TDb>({
  entity,
  loadInitial,
  fetchDb,
  adapter,
  saveFn,
  mergeFn,
}: SyncEntityOptions<TApp, TDb>): [
  TApp,
  (next: TApp) => void,
  React.Dispatch<React.SetStateAction<TApp>>
] {
  const [data, setData] = useState<TApp>(loadInitial);

  useEffect(() => {
    let active = true;

    if (isTauriEnvironment()) {
      fetchDb().then((dbItems) => {
        if (
          active &&
          dbItems &&
          (!Array.isArray(dbItems) ||
            dbItems.length > 0 ||
            entity === "notes" ||
            entity === "projects")
        ) {
          const adapted = adapter(dbItems);
          setData((prev) => (mergeFn ? mergeFn(prev, adapted) : adapted));
        }
      });
    }

    const unlistenPromise = onDbChange((payload) => {
      if (payload.entity === entity || payload.entity === "all") {
        fetchDb().then((dbItems) => {
          if (active && dbItems) {
            const adapted = adapter(dbItems);
            setData((prev) => (mergeFn ? mergeFn(prev, adapted) : adapted));
          }
        });
      }
    });

    return () => {
      active = false;
      unlistenPromise.then((unlisten) => unlisten && unlisten());
    };
  }, [entity, fetchDb, adapter, mergeFn]);

  const saveAndSet = useCallback(
    (next: TApp) => {
      setData(next);
      if (saveFn) {
        saveFn(next);
      }
    },
    [saveFn]
  );

  return [data, saveAndSet, setData];
}

/**
 * Hook for Goals state synchronized with SQLite and cross-window events.
 */
export function useSyncGoals(): [
  GoalNode[],
  (next: GoalNode[]) => void,
  React.Dispatch<React.SetStateAction<GoalNode[]>>
] {
  return useSyncEntity<GoalNode[], DbGoal>({
    entity: "goals",
    loadInitial: loadGoals,
    fetchDb: fetchGoals,
    adapter: dbGoalsToTree,
    saveFn: saveGoals,
  });
}

/**
 * Hook for Tasks state synchronized with SQLite and cross-window events.
 */
export function useSyncTasks(): [
  TaskItem[],
  (next: TaskItem[]) => void,
  React.Dispatch<React.SetStateAction<TaskItem[]>>
] {
  return useSyncEntity<TaskItem[], DbTask>({
    entity: "tasks",
    loadInitial: loadTasks,
    fetchDb: fetchTasks,
    adapter: dbTasksToTree,
    saveFn: saveTasks,
  });
}

/**
 * Hook for Projects state synchronized with SQLite and cross-window events.
 */
export function useSyncProjects(): [
  ProjectItem[],
  (next: ProjectItem[]) => void,
  React.Dispatch<React.SetStateAction<ProjectItem[]>>
] {
  return useSyncEntity<ProjectItem[], DbProject>({
    entity: "projects",
    loadInitial: loadProjects,
    fetchDb: fetchProjects,
    adapter: dbProjectsToApp,
    saveFn: saveProjects,
  });
}

/**
 * Hook for Calendar Events state synchronized with SQLite and cross-window events.
 */
export function useSyncCalendarEvents(): [
  CalendarEvent[],
  (next: CalendarEvent[]) => void,
  React.Dispatch<React.SetStateAction<CalendarEvent[]>>
] {
  return useSyncEntity<CalendarEvent[], DbCalendarEvent>({
    entity: "calendar_events",
    loadInitial: loadEvents,
    fetchDb: fetchCalendarEvents,
    adapter: dbEventsToApp,
    saveFn: saveEvents,
  });
}

/**
 * Hook for Notes state synchronized with SQLite and cross-window events.
 */
export function useSyncNotes(): [
  NoteItem[],
  (next: NoteItem[]) => void,
  React.Dispatch<React.SetStateAction<NoteItem[]>>
] {
  return useSyncEntity<NoteItem[], DbNote>({
    entity: "notes",
    loadInitial: loadNotes,
    fetchDb: fetchNotes,
    adapter: dbNotesToApp,
    saveFn: saveNotes,
    mergeFn: (prevNotes, incomingNotes) => {
      return incomingNotes.map((inc) => {
        const existing = prevNotes.find((p) => p.id === inc.id);
        if (existing && (existing.content !== inc.content || existing.title !== inc.title)) {
          if ((existing.updatedAt || 0) >= (inc.updatedAt || 0)) {
            return {
              ...inc,
              title: existing.title,
              content: existing.content,
              updatedAt: existing.updatedAt,
            };
          }
        }
        return inc;
      });
    },
  });
}

