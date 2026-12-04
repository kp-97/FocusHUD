import { useState } from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TasksView } from "./TasksView";
import type { TaskItem, GoalNode } from "../../types/entities";
import type { TreeNode3D } from "../tree3d";

let initialTasks: TaskItem[] = [];
let initialGoals: GoalNode[] = [];
const saveTasksSpy = vi.fn();

vi.mock("../../hooks/useSyncEntity", () => ({
  useSyncTasks: () => {
    const [tasks, setTasks] = useState<TaskItem[]>(initialTasks);
    const saveAndSet = (next: TaskItem[]) => {
      saveTasksSpy(next);
      setTasks(next);
    };
    return [tasks, saveAndSet] as const;
  },
  useSyncGoals: () => {
    const [goals] = useState<GoalNode[]>(initialGoals);
    return [goals, vi.fn()] as const;
  },
}));

vi.mock("../../stores/layoutStore", () => ({
  getTodayString: () => "2026-05-01",
}));

vi.mock("../tree3d", () => ({
  Tree3DView: ({ data, accentColor }: { data: TreeNode3D[]; accentColor?: string }) => (
    <div
      data-testid="mock-tree-3d"
      data-accent={accentColor}
      data-nodes={JSON.stringify(data)}
    />
  ),
}));

const sampleGoals: GoalNode[] = [
  {
    id: "goal-1",
    title: "LAUNCH V1",
    completed: false,
    children: [
      { id: "goal-1-sub", title: "QA & TESTING", completed: false },
    ],
  },
];

const sampleTasks: TaskItem[] = [
  {
    id: "task-1",
    title: "BUILD API",
    completed: false,
    goalId: "goal-1",
    status: "todo",
    subtasks: [
      {
        id: "sub-1",
        title: "ADD AUTH",
        completed: false,
        parentId: "task-1",
        status: "todo",
        subtasks: [],
      },
    ],
  },
  {
    id: "task-2",
    title: "BUY COFFEE",
    completed: true,
    completedAt: "2026-04-30",
    goalId: null,
    status: "done",
    subtasks: [],
  },
];

describe("TasksView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    initialTasks = sampleTasks.map((t) => ({
      ...t,
      subtasks: t.subtasks ? t.subtasks.map((st) => ({ ...st })) : [],
    }));
    initialGoals = sampleGoals;
  });

  it("renders initial task inventory, goal badge, filter tabs, and 3D tree for selected task", () => {
    render(<TasksView />);

    expect(screen.getByText("TASK INVENTORY")).toBeInTheDocument();
    expect(screen.getByText("BUILD API")).toBeInTheDocument();
    expect(screen.getByText("BUY COFFEE")).toBeInTheDocument();
    expect(screen.getByText("LAUNCH V1", { selector: "span" })).toBeInTheDocument();

    // First task is selected by default
    expect(screen.getByText("SUBTASKS: BUILD API")).toBeInTheDocument();

    const tree = screen.getByTestId("mock-tree-3d");
    expect(tree).toHaveAttribute("data-accent", "#ffb300");
    const parsedNodes = JSON.parse(tree.getAttribute("data-nodes") || "[]") as TreeNode3D[];
    expect(parsedNodes).toHaveLength(1);
    expect(parsedNodes[0].id).toBe("task-1");
    expect(parsedNodes[0].children?.[0].title).toBe("ADD AUTH");
  });

  it("renders empty state when there are no tasks", () => {
    initialTasks = [];
    render(<TasksView />);

    expect(screen.getByText("NO MATCHING TASKS FOUND")).toBeInTheDocument();
    expect(screen.getByText("TASK HIERARCHY TREE")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /subtask/i })).not.toBeInTheDocument();
  });

  it("respects isCompact and show3D props", () => {
    render(<TasksView isCompact={true} show3D={false} />);

    expect(screen.queryByText("TASK INVENTORY")).not.toBeInTheDocument();
    expect(screen.queryByTestId("mock-tree-3d")).not.toBeInTheDocument();
    expect(screen.getByText("BUILD API")).toBeInTheDocument();
  });

  it("creates a new task with uppercased title and selected goal, ignoring blank input", () => {
    render(<TasksView />);

    const input = screen.getByPlaceholderText("+ New task title...");
    const goalSelect = screen.getByRole("combobox") as HTMLSelectElement;
    const form = input.closest("form")!;

    // Blank submission does nothing
    fireEvent.submit(form);
    expect(saveTasksSpy).not.toHaveBeenCalled();

    // Select nested child goal (flattened into goalMap) and submit new task
    fireEvent.change(goalSelect, { target: { value: "goal-1-sub" } });
    fireEvent.change(input, { target: { value: "  write unit tests  " } });
    fireEvent.submit(form);

    expect(saveTasksSpy).toHaveBeenCalledTimes(1);
    const savedTasks = saveTasksSpy.mock.calls[0][0] as TaskItem[];
    expect(savedTasks).toHaveLength(3);
    expect(savedTasks[2]).toMatchObject({
      title: "WRITE UNIT TESTS",
      completed: false,
      goalId: "goal-1-sub",
      status: "todo",
      subtasks: [],
    });
    expect(screen.getByText("WRITE UNIT TESTS")).toBeInTheDocument();
    expect(input).toHaveValue("");
  });

  it("creates an ungrouped task when goal selector is left as none", () => {
    initialTasks = [];
    render(<TasksView />);

    const input = screen.getByPlaceholderText("+ New task title...");
    fireEvent.change(input, { target: { value: "solo task" } });
    fireEvent.submit(input.closest("form")!);

    const savedTasks = saveTasksSpy.mock.calls[0][0] as TaskItem[];
    expect(savedTasks[0].goalId).toBeNull();
    // Auto-selects the newly created task when nothing was selected
    expect(screen.getByText("SUBTASKS: SOLO TASK")).toBeInTheDocument();
  });

  it("toggles task completion status and completedAt date", () => {
    render(<TasksView />);

    // Find checkbox button inside the first task row
    const taskTitleEl = screen.getByText("BUILD API");
    const taskRow = taskTitleEl.closest("div.cursor-pointer")!;
    const checkboxBtn = taskRow.querySelector("button")!;

    fireEvent.click(checkboxBtn);

    expect(saveTasksSpy).toHaveBeenCalledTimes(1);
    const afterComplete = saveTasksSpy.mock.calls[0][0] as TaskItem[];
    expect(afterComplete[0]).toMatchObject({
      id: "task-1",
      completed: true,
      completedAt: "2026-05-01",
      status: "done",
    });

    // Toggle back to incomplete
    fireEvent.click(checkboxBtn);
    const afterUncomplete = saveTasksSpy.mock.calls[1][0] as TaskItem[];
    expect(afterUncomplete[0]).toMatchObject({
      id: "task-1",
      completed: false,
      completedAt: undefined,
      status: "todo",
    });
  });

  it("filters tasks by search query and category tabs (all, grouped, ungrouped)", () => {
    render(<TasksView />);

    const groupedBtn = screen.getByRole("button", { name: "grouped" });
    const ungroupedBtn = screen.getByRole("button", { name: "ungrouped" });
    const allBtn = screen.getByRole("button", { name: "all" });

    fireEvent.click(groupedBtn);
    expect(screen.getByText("BUILD API")).toBeInTheDocument();
    expect(screen.queryByText("BUY COFFEE")).not.toBeInTheDocument();

    fireEvent.click(ungroupedBtn);
    expect(screen.queryByText("BUILD API")).not.toBeInTheDocument();
    expect(screen.getByText("BUY COFFEE")).toBeInTheDocument();

    fireEvent.click(allBtn);
    expect(screen.getByText("BUILD API")).toBeInTheDocument();
    expect(screen.getByText("BUY COFFEE")).toBeInTheDocument();

    // Case-insensitive search
    const searchInput = screen.getByPlaceholderText("Search tasks...");
    fireEvent.change(searchInput, { target: { value: "coffee" } });
    expect(screen.queryByText("BUILD API")).not.toBeInTheDocument();
    expect(screen.getByText("BUY COFFEE")).toBeInTheDocument();

    // No match
    fireEvent.change(searchInput, { target: { value: "nonexistent" } });
    expect(screen.getByText("NO MATCHING TASKS FOUND")).toBeInTheDocument();
  });

  it("switches selected task on row click and adds a subtask via the bottom breakdown panel", () => {
    render(<TasksView />);

    // Select second task
    fireEvent.click(screen.getByText("BUY COFFEE"));
    expect(screen.getByText("SUBTASKS: BUY COFFEE")).toBeInTheDocument();

    // Open subtask input and add subtask via Enter
    fireEvent.click(screen.getByRole("button", { name: /^SUBTASK$/i }));
    const subInput = screen.getByPlaceholderText("New subtask title...");
    fireEvent.change(subInput, { target: { value: "grind beans" } });
    fireEvent.keyDown(subInput, { key: "Enter" });

    expect(saveTasksSpy).toHaveBeenCalledTimes(1);
    const updatedTasks = saveTasksSpy.mock.calls[0][0] as TaskItem[];
    expect(updatedTasks[1].subtasks).toHaveLength(1);
    expect(updatedTasks[1].subtasks?.[0]).toMatchObject({
      title: "GRIND BEANS",
      parentId: "task-2",
      completed: false,
      status: "todo",
    });
    // Subtask input closes after adding
    expect(screen.queryByPlaceholderText("New subtask title...")).not.toBeInTheDocument();
  });

  it("deletes a task and clears selection if the deleted task was selected", () => {
    render(<TasksView />);

    expect(screen.getByText("SUBTASKS: BUILD API")).toBeInTheDocument();

    const deleteButtons = screen.getAllByTitle("Delete task");
    fireEvent.click(deleteButtons[0]);

    expect(saveTasksSpy).toHaveBeenCalledTimes(1);
    const remaining = saveTasksSpy.mock.calls[0][0] as TaskItem[];
    expect(remaining.map((t) => t.id)).toEqual(["task-2"]);
    expect(screen.queryByText("BUILD API")).not.toBeInTheDocument();
    // Selection cleared -> bottom header falls back to general hierarchy tree
    expect(screen.getByText("TASK HIERARCHY TREE")).toBeInTheDocument();
  });
});
