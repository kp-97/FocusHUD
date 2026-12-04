import React, { useState, useMemo } from "react";
import { FolderKanban, Plus, Search, X } from "lucide-react";
import type { ProjectItem, ProjectStatus } from "../../types/entities";
import { useSyncProjects } from "../../hooks/useSyncEntity";
import {
  createProject,
  updateProject,
  deleteProject,
  openProjectFolder,
  isTauriEnvironment,
} from "../../services/dbService";
import { dbProjectsToApp } from "../../services/dbAdapters";
import { ProjectCard } from "./ProjectCard";
import { ProjectFormModal, type ProjectFormValues } from "./ProjectFormModal";

export interface ProjectsViewProps {
  isCompact?: boolean;
  isLeftDock?: boolean;
}

type StatusFilter = "all" | ProjectStatus;

function slugifyLocal(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "project"
  );
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({ isCompact = false }) => {
  const [projects, saveAndSetProjects] = useSyncProjects();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectItem | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) {
        return false;
      }
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [projects, statusFilter, searchQuery]);

  const activeCount = useMemo(
    () => projects.filter((p) => p.status === "active").length,
    [projects]
  );

  const handleOpenCreateModal = () => {
    setEditingProject(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (project: ProjectItem) => {
    setEditingProject(project);
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (values: ProjectFormValues) => {
    setFeedbackError(null);
    if (editingProject) {
      if (isTauriEnvironment()) {
        const updated = await updateProject({
          id: editingProject.id,
          name: values.name,
          description: values.description,
          status: values.status,
          color: values.color,
          folderPath: values.customFolderPath || undefined,
        });
        if (updated) {
          const [mapped] = dbProjectsToApp([updated]);
          saveAndSetProjects(projects.map((p) => (p.id === mapped.id ? mapped : p)));
        }
      } else {
        const next = projects.map((p) =>
          p.id === editingProject.id
            ? {
                ...p,
                name: values.name,
                slug: slugifyLocal(values.name),
                description: values.description,
                status: values.status,
                color: values.color,
                folderPath: values.customFolderPath || p.folderPath,
                updatedAt: Date.now(),
              }
            : p
        );
        saveAndSetProjects(next);
      }
      return;
    }

    // Create new project
    if (isTauriEnvironment()) {
      const created = await createProject({
        name: values.name,
        description: values.description,
        customFolderPath: values.customFolderPath || null,
        color: values.color,
      });
      if (created) {
        const [mapped] = dbProjectsToApp([created]);
        saveAndSetProjects([mapped, ...projects]);
      }
    } else {
      const slug = slugifyLocal(values.name);
      const now = Date.now();
      const newProject: ProjectItem = {
        id: `proj_${now}`,
        name: values.name,
        slug,
        description: values.description,
        folderPath: values.customFolderPath || `projects/${slug}`,
        status: "active",
        color: values.color,
        createdAt: now,
        updatedAt: now,
        taskCount: 0,
        goalCount: 0,
        noteCount: 0,
        artifactCount: 0,
      };
      saveAndSetProjects([newProject, ...projects]);
    }
  };

  const handleChangeStatus = async (id: string, status: ProjectStatus) => {
    setFeedbackError(null);
    if (isTauriEnvironment()) {
      const updated = await updateProject({ id, status });
      if (updated) {
        const [mapped] = dbProjectsToApp([updated]);
        saveAndSetProjects(projects.map((p) => (p.id === id ? mapped : p)));
      }
    } else {
      saveAndSetProjects(
        projects.map((p) => (p.id === id ? { ...p, status, updatedAt: Date.now() } : p))
      );
    }
  };

  const handleDelete = async (id: string, deleteFolder: boolean) => {
    setFeedbackError(null);
    if (isTauriEnvironment()) {
      const ok = await deleteProject(id, deleteFolder);
      if (!ok) {
        setFeedbackError("Failed to delete project.");
        return;
      }
    }
    saveAndSetProjects(projects.filter((p) => p.id !== id));
  };

  const handleOpenFolder = async (id: string) => {
    setFeedbackError(null);
    if (isTauriEnvironment()) {
      const ok = await openProjectFolder(id);
      if (!ok) {
        setFeedbackError("Unable to open project workspace folder.");
      }
    }
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#03070d] text-cyan-200 font-hud select-none overflow-hidden">
      {/* Header */}
      <div
        className={`flex items-center justify-between ${
          isCompact ? "px-2 py-1.5" : "px-2.5 py-2"
        } border-b border-cyan-500/20 bg-black/40 shrink-0 gap-2`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <FolderKanban className="w-4 h-4 text-cyan-400 shrink-0" />
          {!isCompact && (
            <span
              data-testid="projects-header-title"
              className="font-orbitron font-bold text-xs tracking-widest text-cyan-200 uppercase truncate"
            >
              PROJECTS
            </span>
          )}
          <span className="text-[10px] font-mono text-cyan-400/70 bg-cyan-950/80 px-1.5 py-0.2 rounded border border-cyan-500/25">
            {activeCount} ACTIVE
          </span>
        </div>

        <button
          type="button"
          onClick={handleOpenCreateModal}
          data-testid="new-project-btn"
          className="hud-btn px-2 py-1 rounded text-[10px] font-tech tracking-wider uppercase flex items-center gap-1 text-cyan-200 border-cyan-500/40 hover:border-cyan-400 shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-cyan-400" />
          <span>NEW</span>
        </button>
      </div>

      {/* Search & Status Filter */}
      <div className="p-2 border-b border-cyan-500/20 bg-[#050b14] space-y-1.5 shrink-0">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-cyan-500/60 absolute left-2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter projects..."
            aria-label="Filter projects"
            className="w-full bg-black/70 border border-cyan-500/30 rounded pl-7 pr-7 py-1 text-xs text-cyan-200 font-tech placeholder:text-cyan-600/60 focus:outline-none focus:border-cyan-400 transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-2 text-cyan-500/60 hover:text-cyan-200 p-0.5 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 text-[10px] font-tech">
          {(["all", "active", "completed", "archived"] as StatusFilter[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-2 py-0.5 rounded uppercase transition cursor-pointer ${
                statusFilter === tab
                  ? "bg-cyan-500/20 text-cyan-100 font-bold border border-cyan-500/40"
                  : "text-cyan-400/60 hover:text-cyan-300"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Error Banner */}
      {feedbackError && (
        <div className="mx-2 mt-2 px-2.5 py-1.5 rounded bg-red-950/70 border border-red-500/50 text-red-200 text-[10px] font-tech flex items-center justify-between">
          <span>{feedbackError}</span>
          <button
            type="button"
            onClick={() => setFeedbackError(null)}
            className="text-red-300 hover:text-white cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Projects List */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-2">
        {filteredProjects.length === 0 ? (
          <div className="h-full min-h-[140px] flex flex-col items-center justify-center text-center p-4 text-cyan-500/50 space-y-2">
            <FolderKanban className="w-7 h-7 opacity-40 text-cyan-400" />
            <div className="space-y-0.5">
              <p className="text-xs font-tech uppercase tracking-wider text-cyan-300/70">
                {projects.length === 0 ? "NO PROJECTS INITIALIZED" : "NO MATCHING PROJECTS"}
              </p>
              <p className="text-[10px] text-cyan-500/60 max-w-[220px]">
                {projects.length === 0
                  ? "Create a project to organize tasks, goals, notes, and filesystem artifacts."
                  : "Try adjusting your search query or status filter."}
              </p>
            </div>
            {projects.length === 0 && (
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="mt-1 px-3 py-1 rounded bg-cyan-500/15 border border-cyan-400/50 hover:bg-cyan-500/25 text-[10px] font-tech font-bold uppercase tracking-wider text-cyan-200 transition cursor-pointer"
              >
                + INITIALIZE PROJECT
              </button>
            )}
          </div>
        ) : (
          filteredProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              isCompact={isCompact}
              onOpenFolder={handleOpenFolder}
              onEdit={handleOpenEditModal}
              onChangeStatus={handleChangeStatus}
              onDelete={handleDelete}
            />
          ))
        )}
      </div>

      {/* Create / Edit Modal */}
      <ProjectFormModal
        isOpen={isModalOpen}
        editingProject={editingProject}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleFormSubmit}
      />
    </div>
  );
};
