import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  isTauriEnvironment,
  fetchGoals,
  persistGoal,
  removeGoal,
  syncGoals,
  fetchTasks,
  persistTask,
  removeTask,
  syncTasks,
  fetchProjects,
  fetchProject,
  createProject,
  updateProject,
  deleteProject,
  openProjectFolder,
  pickProjectFolder,
  fetchNotes,
  persistNote,
  removeNote,
  syncNotes,
  fetchNotesDir,
  updateNotesDir,
  pickNotesDir,
  fetchNoteFolders,
  createNoteFolder,
  renameNoteFolder,
  deleteNoteFolder,
  moveNoteToFolder,
  readNoteFile,
  fetchCalendarEvents,
  saveCalendarEvent,
  deleteCalendarEvent,
  syncCalendarEvents,
  checkDbIsEmpty,
  migrateLegacyStorage,
  onDbChange,
  type DbGoal,
  type DbTask,
  type DbProject,
  type DbNote,
  type NoteFolder,
  type DbCalendarEvent,
  type DbChangePayload,
  type LegacyStorageData,
} from "./dbService";
import * as ipc from "./ipc";

const mockListen = vi.fn();

vi.mock("./ipc", () => ({
  isTauriEnvironment: vi.fn(),
  invokeTauri: vi.fn(),
  invokeTauriBool: vi.fn(),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: (...args: unknown[]) => mockListen(...args),
}));

describe("dbService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(ipc.isTauriEnvironment).mockReturnValue(false);
  });

  it("re-exports isTauriEnvironment from ipc", () => {
    expect(isTauriEnvironment).toBe(ipc.isTauriEnvironment);
  });

  describe("Goals CRUD", () => {
    const sampleGoal: DbGoal = {
      id: "goal-1",
      title: "Ship v1.0",
      status: "active",
      description: "Launch release",
    };

    it("fetchGoals returns goals from get_goals and falls back to [] when null", async () => {
      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce([sampleGoal]);
      expect(await fetchGoals()).toEqual([sampleGoal]);
      expect(ipc.invokeTauri).toHaveBeenCalledWith("get_goals");

      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(null);
      expect(await fetchGoals()).toEqual([]);
    });

    it("persistGoal invokes save_goal and returns result or null", async () => {
      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(sampleGoal);
      expect(await persistGoal(sampleGoal)).toEqual(sampleGoal);
      expect(ipc.invokeTauri).toHaveBeenCalledWith("save_goal", { goal: sampleGoal });

      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(null);
      expect(await persistGoal(sampleGoal)).toBeNull();
    });

    it("removeGoal invokes delete_goal via invokeTauriBool", async () => {
      vi.mocked(ipc.invokeTauriBool).mockResolvedValueOnce(true);
      expect(await removeGoal("goal-1")).toBe(true);
      expect(ipc.invokeTauriBool).toHaveBeenCalledWith("delete_goal", { id: "goal-1" });
    });

    it("syncGoals invokes sync_goals via invokeTauriBool", async () => {
      vi.mocked(ipc.invokeTauriBool).mockResolvedValueOnce(true);
      expect(await syncGoals([sampleGoal])).toBe(true);
      expect(ipc.invokeTauriBool).toHaveBeenCalledWith("sync_goals", { goals: [sampleGoal] });
    });
  });

  describe("Tasks CRUD", () => {
    const sampleTask: DbTask = {
      id: "task-1",
      title: "Write unit tests",
      status: "todo",
      goalId: "goal-1",
    };

    it("fetchTasks returns tasks from get_tasks and falls back to [] when null", async () => {
      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce([sampleTask]);
      expect(await fetchTasks()).toEqual([sampleTask]);
      expect(ipc.invokeTauri).toHaveBeenCalledWith("get_tasks");

      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(null);
      expect(await fetchTasks()).toEqual([]);
    });

    it("persistTask invokes save_task", async () => {
      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(sampleTask);
      expect(await persistTask(sampleTask)).toEqual(sampleTask);
      expect(ipc.invokeTauri).toHaveBeenCalledWith("save_task", { task: sampleTask });
    });

    it("removeTask invokes delete_task via invokeTauriBool", async () => {
      vi.mocked(ipc.invokeTauriBool).mockResolvedValueOnce(false);
      expect(await removeTask("task-1")).toBe(false);
      expect(ipc.invokeTauriBool).toHaveBeenCalledWith("delete_task", { id: "task-1" });
    });

    it("syncTasks invokes sync_tasks via invokeTauriBool", async () => {
      vi.mocked(ipc.invokeTauriBool).mockResolvedValueOnce(true);
      expect(await syncTasks([sampleTask])).toBe(true);
      expect(ipc.invokeTauriBool).toHaveBeenCalledWith("sync_tasks", { tasks: [sampleTask] });
    });
  });

  describe("Projects CRUD", () => {
    const sampleProject: DbProject = {
      id: "proj-1",
      name: "FocusHUD v3",
      slug: "focushud-v3",
      description: "Next gen workspace",
      folderPath: "C:/FocusHUD/projects/focushud-v3",
      status: "active",
      color: "#00e5ff",
      taskCount: 3,
      goalCount: 1,
      noteCount: 2,
      artifactCount: 4,
    };

    it("fetchProjects returns projects from get_projects and falls back to [] when null", async () => {
      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce([sampleProject]);
      expect(await fetchProjects()).toEqual([sampleProject]);
      expect(ipc.invokeTauri).toHaveBeenCalledWith("get_projects");

      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(null);
      expect(await fetchProjects()).toEqual([]);
    });

    it("fetchProject invokes get_project", async () => {
      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(sampleProject);
      expect(await fetchProject("proj-1")).toEqual(sampleProject);
      expect(ipc.invokeTauri).toHaveBeenCalledWith("get_project", { id: "proj-1" });
    });

    it("createProject invokes create_project with normalized optional fields", async () => {
      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(sampleProject);
      expect(
        await createProject({
          name: "FocusHUD v3",
          description: "Next gen workspace",
          color: "#00e5ff",
        })
      ).toEqual(sampleProject);
      expect(ipc.invokeTauri).toHaveBeenCalledWith("create_project", {
        name: "FocusHUD v3",
        description: "Next gen workspace",
        customFolderPath: null,
        color: "#00e5ff",
      });
    });

    it("updateProject invokes update_project", async () => {
      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(sampleProject);
      expect(await updateProject({ id: "proj-1", status: "completed" })).toEqual(sampleProject);
      expect(ipc.invokeTauri).toHaveBeenCalledWith("update_project", {
        id: "proj-1",
        name: null,
        description: null,
        status: "completed",
        color: null,
        folderPath: null,
      });
    });

    it("deleteProject, openProjectFolder, and pickProjectFolder invoke expected commands", async () => {
      vi.mocked(ipc.invokeTauriBool).mockResolvedValueOnce(true);
      expect(await deleteProject("proj-1", true)).toBe(true);
      expect(ipc.invokeTauriBool).toHaveBeenCalledWith("delete_project", {
        id: "proj-1",
        deleteFolder: true,
      });

      vi.mocked(ipc.invokeTauriBool).mockResolvedValueOnce(true);
      expect(await openProjectFolder("proj-1")).toBe(true);
      expect(ipc.invokeTauriBool).toHaveBeenCalledWith("open_project_folder", { id: "proj-1" });

      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce("D:/Projects/Custom");
      expect(await pickProjectFolder()).toBe("D:/Projects/Custom");
      expect(ipc.invokeTauri).toHaveBeenCalledWith("pick_project_folder");
    });
  });

  describe("Notes & Folders CRUD", () => {
    const sampleNote: DbNote = {
      id: "note-1",
      title: "Design Doc",
      content: "# Architecture",
      isPinned: true,
    };

    const sampleFolders: NoteFolder[] = [
      { name: "Work", relativePath: "Work", children: [] },
    ];

    it("fetchNotes returns notes from get_notes and falls back to [] when null", async () => {
      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce([sampleNote]);
      expect(await fetchNotes()).toEqual([sampleNote]);
      expect(ipc.invokeTauri).toHaveBeenCalledWith("get_notes");

      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(null);
      expect(await fetchNotes()).toEqual([]);
    });

    it("persistNote, removeNote, and syncNotes forward expected commands and payloads", async () => {
      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(sampleNote);
      expect(await persistNote(sampleNote)).toEqual(sampleNote);
      expect(ipc.invokeTauri).toHaveBeenCalledWith("save_note", { note: sampleNote });

      vi.mocked(ipc.invokeTauriBool).mockResolvedValueOnce(true);
      expect(await removeNote("note-1")).toBe(true);
      expect(ipc.invokeTauriBool).toHaveBeenCalledWith("delete_note", { id: "note-1" });

      vi.mocked(ipc.invokeTauriBool).mockResolvedValueOnce(true);
      expect(await syncNotes([sampleNote])).toBe(true);
      expect(ipc.invokeTauriBool).toHaveBeenCalledWith("sync_notes", { notes: [sampleNote] });
    });

    it("fetchNotesDir returns path or empty string fallback when null", async () => {
      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce("C:/Notes");
      expect(await fetchNotesDir()).toBe("C:/Notes");
      expect(ipc.invokeTauri).toHaveBeenCalledWith("get_notes_dir");

      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(null);
      expect(await fetchNotesDir()).toBe("");
    });

    it("updateNotesDir and pickNotesDir forward expected commands and fallbacks", async () => {
      vi.mocked(ipc.invokeTauriBool).mockResolvedValueOnce(true);
      expect(await updateNotesDir("D:/Notes", true)).toBe(true);
      expect(ipc.invokeTauriBool).toHaveBeenCalledWith("set_notes_dir", {
        path: "D:/Notes",
        migrateExisting: true,
      });

      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce("D:/Picked");
      expect(await pickNotesDir()).toBe("D:/Picked");
      expect(ipc.invokeTauri).toHaveBeenCalledWith("pick_notes_dir");

      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(null);
      expect(await pickNotesDir()).toBeNull();
    });

    it("folder helpers and file operations forward expected commands", async () => {
      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(sampleFolders);
      expect(await fetchNoteFolders()).toEqual(sampleFolders);
      expect(ipc.invokeTauri).toHaveBeenCalledWith("list_note_folders");

      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(null);
      expect(await fetchNoteFolders()).toEqual([]);

      vi.mocked(ipc.invokeTauriBool).mockResolvedValueOnce(true);
      expect(await createNoteFolder("Work/Specs")).toBe(true);
      expect(ipc.invokeTauriBool).toHaveBeenCalledWith("create_note_folder", {
        relativePath: "Work/Specs",
      });

      vi.mocked(ipc.invokeTauriBool).mockResolvedValueOnce(true);
      expect(await renameNoteFolder("Work/Old", "Work/New")).toBe(true);
      expect(ipc.invokeTauriBool).toHaveBeenCalledWith("rename_note_folder", {
        oldPath: "Work/Old",
        newPath: "Work/New",
      });

      vi.mocked(ipc.invokeTauriBool).mockResolvedValueOnce(true);
      expect(await deleteNoteFolder("Work/New")).toBe(true);
      expect(ipc.invokeTauriBool).toHaveBeenCalledWith("delete_note_folder", {
        relativePath: "Work/New",
      });

      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(sampleNote);
      expect(await moveNoteToFolder("note-1", "Work")).toEqual(sampleNote);
      expect(ipc.invokeTauri).toHaveBeenCalledWith("move_note_to_folder", {
        noteId: "note-1",
        targetFolder: "Work",
      });

      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce("# Content");
      expect(await readNoteFile("C:/Notes/design.md")).toBe("# Content");
      expect(ipc.invokeTauri).toHaveBeenCalledWith("read_note_file", {
        filePath: "C:/Notes/design.md",
      });
    });
  });

  describe("Calendar Events CRUD", () => {
    const sampleEvent: DbCalendarEvent = {
      id: "evt-1",
      title: "Standup",
      date: "2026-05-01",
      startTime: "09:00",
      endTime: "09:30",
    };

    it("fetchCalendarEvents returns events and falls back to [] when null", async () => {
      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce([sampleEvent]);
      expect(await fetchCalendarEvents()).toEqual([sampleEvent]);
      expect(ipc.invokeTauri).toHaveBeenCalledWith("get_calendar_events");

      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(null);
      expect(await fetchCalendarEvents()).toEqual([]);
    });

    it("saveCalendarEvent, deleteCalendarEvent, and syncCalendarEvents invoke boolean commands", async () => {
      vi.mocked(ipc.invokeTauriBool).mockResolvedValueOnce(true);
      expect(await saveCalendarEvent(sampleEvent)).toBe(true);
      expect(ipc.invokeTauriBool).toHaveBeenCalledWith("save_calendar_event", {
        event: sampleEvent,
      });

      vi.mocked(ipc.invokeTauriBool).mockResolvedValueOnce(true);
      expect(await deleteCalendarEvent("evt-1")).toBe(true);
      expect(ipc.invokeTauriBool).toHaveBeenCalledWith("delete_calendar_event", { id: "evt-1" });

      vi.mocked(ipc.invokeTauriBool).mockResolvedValueOnce(true);
      expect(await syncCalendarEvents([sampleEvent])).toBe(true);
      expect(ipc.invokeTauriBool).toHaveBeenCalledWith("sync_calendar_events", {
        events: [sampleEvent],
      });
    });
  });

  describe("State & Migration", () => {
    it("checkDbIsEmpty returns boolean result and falls back to false when null", async () => {
      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(true);
      expect(await checkDbIsEmpty()).toBe(true);
      expect(ipc.invokeTauri).toHaveBeenCalledWith("check_db_is_empty");

      vi.mocked(ipc.invokeTauri).mockResolvedValueOnce(null);
      expect(await checkDbIsEmpty()).toBe(false);
    });

    it("migrateLegacyStorage invokes migrate_legacy_data with payload", async () => {
      const legacyData: LegacyStorageData = {
        goals: [{ id: "g1", title: "Goal 1" }],
        tasks: [{ id: "t1", title: "Task 1" }],
        actionPlans: [{ id: "p1", title: "Plan 1" }],
      };
      vi.mocked(ipc.invokeTauriBool).mockResolvedValueOnce(true);

      expect(await migrateLegacyStorage(legacyData)).toBe(true);
      expect(ipc.invokeTauriBool).toHaveBeenCalledWith("migrate_legacy_data", { data: legacyData });
    });
  });

  describe("onDbChange", () => {
    it("listens to DOM focushud:db-change events in non-Tauri mode and cleans up", async () => {
      vi.mocked(ipc.isTauriEnvironment).mockReturnValue(false);
      const callback = vi.fn();

      const unsub = await onDbChange(callback);
      expect(unsub).toBeTypeOf("function");

      const payload: DbChangePayload = { entity: "tasks", action: "save", id: "task-1" };
      window.dispatchEvent(new CustomEvent("focushud:db-change", { detail: payload }));
      expect(callback).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledWith(payload);

      // Ignores events without detail
      window.dispatchEvent(new CustomEvent("focushud:db-change"));
      expect(callback).toHaveBeenCalledTimes(1);

      unsub?.();
      window.dispatchEvent(new CustomEvent("focushud:db-change", { detail: payload }));
      expect(callback).toHaveBeenCalledTimes(1);
      expect(mockListen).not.toHaveBeenCalled();
    });

    it("registers Tauri db-change listener in Tauri mode and calls unlisten on cleanup", async () => {
      vi.mocked(ipc.isTauriEnvironment).mockReturnValue(true);
      const mockUnlisten = vi.fn();
      mockListen.mockResolvedValueOnce(mockUnlisten);

      const callback = vi.fn();
      const unsub = await onDbChange(callback);

      expect(mockListen).toHaveBeenCalledWith("db-change", expect.any(Function));
      const capturedHandler = mockListen.mock.calls[0][1] as (event: {
        payload: DbChangePayload;
      }) => void;
      const tauriPayload: DbChangePayload = { entity: "goals", action: "delete", id: "g-2" };
      capturedHandler({ payload: tauriPayload });
      expect(callback).toHaveBeenCalledWith(tauriPayload);

      unsub?.();
      expect(mockUnlisten).toHaveBeenCalledTimes(1);
    });

    it("falls back to DOM-only cleanup if Tauri event listen throws", async () => {
      vi.mocked(ipc.isTauriEnvironment).mockReturnValue(true);
      mockListen.mockRejectedValueOnce(new Error("event bridge unavailable"));

      const callback = vi.fn();
      const unsub = await onDbChange(callback);
      expect(unsub).toBeTypeOf("function");

      const payload: DbChangePayload = { entity: "notes", action: "save", id: "n-1" };
      window.dispatchEvent(new CustomEvent("focushud:db-change", { detail: payload }));
      expect(callback).toHaveBeenCalledWith(payload);

      unsub?.();
      window.dispatchEvent(new CustomEvent("focushud:db-change", { detail: payload }));
      expect(callback).toHaveBeenCalledTimes(1);
    });
  });
});
