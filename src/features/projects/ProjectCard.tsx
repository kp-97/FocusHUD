import React, { useState } from "react";
import {
  FolderOpen,
  CheckSquare,
  Target,
  FileText,
  Layers,
  Pencil,
  Trash2,
  CheckCircle2,
  Archive,
  RotateCcw,
} from "lucide-react";
import type { ProjectItem, ProjectStatus } from "../../types/entities";

export interface ProjectCardProps {
  project: ProjectItem;
  isCompact?: boolean;
  onOpenFolder: (id: string) => void;
  onEdit: (project: ProjectItem) => void;
  onChangeStatus: (id: string, status: ProjectStatus) => void;
  onDelete: (id: string, deleteFolder: boolean) => void;
}

const STATUS_BADGE_STYLES: Record<ProjectStatus, string> = {
  active: "bg-cyan-500/15 border-cyan-400/50 text-cyan-300",
  completed: "bg-emerald-500/15 border-emerald-400/50 text-emerald-300",
  archived: "bg-amber-500/15 border-amber-400/40 text-amber-300/80",
};

export const ProjectCard: React.FC<ProjectCardProps> = ({
  project,
  isCompact = false,
  onOpenFolder,
  onEdit,
  onChangeStatus,
  onDelete,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteFolderToo, setDeleteFolderToo] = useState(false);

  const accentColor = project.color || "#00e5ff";

  return (
    <div
      data-testid={`project-card-${project.id}`}
      className="group relative rounded bg-[#050b14]/90 border border-cyan-500/25 hover:border-cyan-400/60 transition-all overflow-hidden shadow-[0_0_10px_rgba(0,229,255,0.05)]"
    >
      {/* Left Accent Strip */}
      <div
        className="absolute left-0 top-0 bottom-0 w-1"
        style={{ backgroundColor: accentColor }}
      />

      <div className={isCompact ? "pl-3 pr-2 py-2 space-y-1.5" : "pl-3.5 pr-2.5 py-2.5 space-y-2"}>
        {/* Top Row: Name + Status Badge + Actions */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{
                  backgroundColor: accentColor,
                  boxShadow: `0 0 6px ${accentColor}`,
                }}
              />
              <h3 className="text-xs font-bold tracking-wider text-cyan-100 uppercase truncate">
                {project.name}
              </h3>
              <span
                data-testid={`project-status-${project.id}`}
                className={`px-1.5 py-0.2 rounded border text-[9px] font-tech uppercase tracking-wider shrink-0 ${
                  STATUS_BADGE_STYLES[project.status] || STATUS_BADGE_STYLES.active
                }`}
              >
                {project.status}
              </span>
            </div>
            <div className="text-[9px] font-mono text-cyan-500/60 truncate mt-0.5">
              /{project.slug}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onOpenFolder(project.id)}
              title={project.folderPath ? `Open folder: ${project.folderPath}` : "Open project folder"}
              aria-label={`Open folder for ${project.name}`}
              className="p-1 rounded border border-cyan-500/30 text-cyan-300 hover:text-cyan-100 hover:border-cyan-400 hover:bg-cyan-500/15 transition cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onEdit(project)}
              title="Edit project"
              aria-label={`Edit ${project.name}`}
              className="p-1 rounded border border-cyan-500/20 text-cyan-400/70 hover:text-cyan-100 hover:border-cyan-400 transition cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
            </button>

            {project.status === "active" ? (
              <button
                type="button"
                onClick={() => onChangeStatus(project.id, "completed")}
                title="Mark project completed"
                aria-label={`Complete ${project.name}`}
                className="p-1 rounded border border-cyan-500/20 text-cyan-400/70 hover:text-emerald-300 hover:border-emerald-400/60 transition cursor-pointer"
              >
                <CheckCircle2 className="w-3 h-3" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onChangeStatus(project.id, "active")}
                title="Reactivate project"
                aria-label={`Reactivate ${project.name}`}
                className="p-1 rounded border border-cyan-500/20 text-cyan-400/70 hover:text-cyan-200 hover:border-cyan-400 transition cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}

            {project.status !== "archived" && (
              <button
                type="button"
                onClick={() => onChangeStatus(project.id, "archived")}
                title="Archive project"
                aria-label={`Archive ${project.name}`}
                className="p-1 rounded border border-cyan-500/20 text-cyan-400/70 hover:text-amber-300 hover:border-amber-400/60 transition cursor-pointer"
              >
                <Archive className="w-3 h-3" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setConfirmDelete((prev) => !prev);
                setDeleteFolderToo(false);
              }}
              title="Delete project"
              aria-label={`Delete ${project.name}`}
              className="p-1 rounded border border-cyan-500/20 text-cyan-500/60 hover:text-red-400 hover:border-red-400/60 transition cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Description */}
        {project.description && !isCompact && (
          <p className="text-[11px] text-cyan-300/75 leading-snug line-clamp-2">
            {project.description}
          </p>
        )}

        {/* Metrics Row: Tasks, Goals, Notes, Artifacts */}
        <div className="flex items-center flex-wrap gap-1.5 text-[10px] font-tech">
          <span
            title="Associated Tasks"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/50 border border-cyan-500/20 text-cyan-300"
          >
            <CheckSquare className="w-3 h-3 text-amber-400" />
            <span>{project.taskCount}</span>
            <span className="text-cyan-500/60">TASKS</span>
          </span>

          <span
            title="Associated Goals"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/50 border border-cyan-500/20 text-cyan-300"
          >
            <Target className="w-3 h-3 text-cyan-400" />
            <span>{project.goalCount}</span>
            <span className="text-cyan-500/60">GOALS</span>
          </span>

          <span
            title="Associated Notes"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/50 border border-cyan-500/20 text-cyan-300"
          >
            <FileText className="w-3 h-3 text-emerald-400" />
            <span>{project.noteCount}</span>
            <span className="text-cyan-500/60">NOTES</span>
          </span>

          <span
            title="Workspace Artifacts"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/50 border border-cyan-500/20 text-cyan-300"
          >
            <Layers className="w-3 h-3 text-purple-400" />
            <span>{project.artifactCount}</span>
            <span className="text-cyan-500/60">ARTIFACTS</span>
          </span>
        </div>

        {/* Workspace Folder Path Quick Link */}
        {project.folderPath && !isCompact && (
          <button
            type="button"
            onClick={() => onOpenFolder(project.id)}
            className="w-full text-left flex items-center gap-1.5 px-1.5 py-1 rounded bg-black/40 border border-cyan-500/15 hover:border-cyan-400/40 text-[9px] font-mono text-cyan-400/70 hover:text-cyan-200 transition cursor-pointer truncate"
          >
            <FolderOpen className="w-3 h-3 shrink-0 text-cyan-400/80" />
            <span className="truncate">{project.folderPath}</span>
          </button>
        )}

        {/* Inline Delete Confirmation */}
        {confirmDelete && (
          <div className="p-2 rounded bg-red-950/70 border border-red-500/50 space-y-1.5 text-[10px] font-tech text-red-200">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold uppercase tracking-wider">CONFIRM DELETE?</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onDelete(project.id, deleteFolderToo);
                    setConfirmDelete(false);
                  }}
                  className="px-2 py-0.5 rounded bg-red-600/80 hover:bg-red-500 text-white font-bold uppercase cursor-pointer"
                >
                  DELETE
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-0.5 rounded border border-cyan-500/40 text-cyan-200 hover:bg-cyan-500/20 uppercase cursor-pointer"
                >
                  CANCEL
                </button>
              </div>
            </div>
            <label className="flex items-center gap-1.5 text-[9px] text-red-200/80 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={deleteFolderToo}
                onChange={(e) => setDeleteFolderToo(e.target.checked)}
                className="accent-red-500 cursor-pointer"
              />
              <span>Also delete project folder on disk</span>
            </label>
          </div>
        )}
      </div>
    </div>
  );
};
