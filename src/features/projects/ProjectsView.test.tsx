import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ProjectsView } from "./ProjectsView";
import * as dbService from "../../services/dbService";
import type { ProjectItem } from "../../types/entities";

vi.mock("../../services/dbService", () => ({
  isTauriEnvironment: vi.fn().mockReturnValue(false),
  fetchProjects: vi.fn().mockResolvedValue([]),
  createProject: vi.fn(),
  updateProject: vi.fn(),
  deleteProject: vi.fn().mockResolvedValue(true),
  openProjectFolder: vi.fn().mockResolvedValue(true),
  pickProjectFolder: vi.fn().mockResolvedValue(null),
  onDbChange: vi.fn().mockResolvedValue(vi.fn()),
}));

describe("ProjectsView", () => {
  const sampleProjects: ProjectItem[] = [
    {
      id: "proj-1",
      name: "Neural HUD",
      slug: "neural-hud",
      description: "Core cockpit refactor",
      folderPath: "C:/FocusHUD/projects/neural-hud",
      status: "active",
      color: "#00e5ff",
      createdAt: 1000,
      updatedAt: 2000,
      taskCount: 5,
      goalCount: 2,
      noteCount: 3,
      artifactCount: 4,
    },
    {
      id: "proj-2",
      name: "Legacy Migration",
      slug: "legacy-migration",
      description: "Completed database upgrade",
      folderPath: "C:/FocusHUD/projects/legacy-migration",
      status: "completed",
      color: "#00e676",
      createdAt: 500,
      updatedAt: 1500,
      taskCount: 1,
      goalCount: 1,
      noteCount: 0,
      artifactCount: 2,
    },
  ];

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.mocked(dbService.isTauriEnvironment).mockReturnValue(false);
  });

  it("renders empty state when no projects exist and allows creating a project", async () => {
    render(<ProjectsView />);

    expect(screen.getByTestId("projects-header-title")).toHaveTextContent("PROJECTS");
    expect(screen.getByText("NO PROJECTS INITIALIZED")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("new-project-btn"));
    expect(screen.getByRole("dialog", { name: "New Project" })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Project Name/i), {
      target: { value: "Quantum Planner" },
    });
    fireEvent.change(screen.getByLabelText(/Description/i), {
      target: { value: "Next-gen scheduling engine" },
    });

    fireEvent.click(screen.getByRole("button", { name: /CREATE PROJECT/i }));

    await waitFor(() => {
      expect(screen.getByText("Quantum Planner")).toBeInTheDocument();
      expect(screen.getByText("/quantum-planner")).toBeInTheDocument();
    });
  });

  it("displays project counts, status badges, and filters by status and search query", () => {
    localStorage.setItem("focushud_projects", JSON.stringify(sampleProjects));

    render(<ProjectsView />);

    expect(screen.getByText("Neural HUD")).toBeInTheDocument();
    expect(screen.getByText("Legacy Migration")).toBeInTheDocument();
    expect(screen.getByTestId("project-status-proj-1")).toHaveTextContent("active");
    expect(screen.getByTestId("project-status-proj-2")).toHaveTextContent("completed");

    // Filter by completed
    fireEvent.click(screen.getByRole("button", { name: "completed" }));
    expect(screen.queryByText("Neural HUD")).not.toBeInTheDocument();
    expect(screen.getByText("Legacy Migration")).toBeInTheDocument();

    // Filter back to all and search
    fireEvent.click(screen.getByRole("button", { name: "all" }));
    fireEvent.change(screen.getByLabelText("Filter projects"), {
      target: { value: "neural" },
    });
    expect(screen.getByText("Neural HUD")).toBeInTheDocument();
    expect(screen.queryByText("Legacy Migration")).not.toBeInTheDocument();
  });

  it("invokes Tauri openProjectFolder and deleteProject with deleteFolder flag", async () => {
    vi.mocked(dbService.isTauriEnvironment).mockReturnValue(true);
    vi.mocked(dbService.fetchProjects).mockResolvedValueOnce(sampleProjects);

    render(<ProjectsView />);

    await waitFor(() => {
      expect(screen.getByText("Neural HUD")).toBeInTheDocument();
    });

    // Open project folder
    fireEvent.click(screen.getByLabelText("Open folder for Neural HUD"));
    expect(dbService.openProjectFolder).toHaveBeenCalledWith("proj-1");

    // Delete project with folder checkbox checked
    fireEvent.click(screen.getByLabelText("Delete Neural HUD"));
    const deleteFolderCheckbox = screen.getByLabelText(/Also delete project folder on disk/i);
    fireEvent.click(deleteFolderCheckbox);
    fireEvent.click(screen.getByRole("button", { name: "DELETE" }));

    await waitFor(() => {
      expect(dbService.deleteProject).toHaveBeenCalledWith("proj-1", true);
      expect(screen.queryByText("Neural HUD")).not.toBeInTheDocument();
    });
  });

  it("hides header title in compact mode", () => {
    render(<ProjectsView isCompact={true} />);
    expect(screen.queryByTestId("projects-header-title")).not.toBeInTheDocument();
  });
});
