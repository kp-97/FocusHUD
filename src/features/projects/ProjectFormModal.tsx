import React, { useState, useEffect } from "react";
import { X, FolderSearch, FolderKanban } from "lucide-react";
import type { ProjectItem, ProjectStatus } from "../../types/entities";
import { isTauriEnvironment, pickProjectFolder } from "../../services/dbService";

export interface ProjectFormValues {
  name: string;
  description: string;
  customFolderPath: string;
  color: string;
  status: ProjectStatus;
}

export interface ProjectFormModalProps {
  isOpen: boolean;
  editingProject: ProjectItem | null;
  onClose: () => void;
  onSubmit: (values: ProjectFormValues) => Promise<void> | void;
}

const COLOR_PRESETS = [
  "#00e5ff",
  "#ff9100",
  "#00e676",
  "#d500f9",
  "#ff1744",
  "#ffd600",
];

export const ProjectFormModal: React.FC<ProjectFormModalProps> = ({
  isOpen,
  editingProject,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [customFolderPath, setCustomFolderPath] = useState("");
  const [color, setColor] = useState("#00e5ff");
  const [status, setStatus] = useState<ProjectStatus>("active");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingProject) {
      setName(editingProject.name);
      setDescription(editingProject.description || "");
      setCustomFolderPath(editingProject.folderPath || "");
      setColor(editingProject.color || "#00e5ff");
      setStatus(editingProject.status);
    } else {
      setName("");
      setDescription("");
      setCustomFolderPath("");
      setColor("#00e5ff");
      setStatus("active");
    }
    setError(null);
  }, [isOpen, editingProject]);

  if (!isOpen) return null;

  const handleBrowseFolder = async () => {
    if (!isTauriEnvironment()) return;
    const picked = await pickProjectFolder();
    if (picked) {
      setCustomFolderPath(picked);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Project name is required.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        name: trimmedName,
        description: description.trim(),
        customFolderPath: customFolderPath.trim(),
        color,
        status,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save project.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-3"
      role="dialog"
      aria-modal="true"
      aria-label={editingProject ? "Edit Project" : "New Project"}
    >
      <div className="w-full max-w-md rounded bg-[#050b14] border border-cyan-500/50 shadow-[0_0_24px_rgba(0,229,255,0.2)] overflow-hidden text-cyan-200 font-hud">
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-cyan-500/30 bg-black/50">
          <div className="flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-cyan-400" />
            <span className="font-tech text-xs font-bold uppercase tracking-widest text-cyan-200">
              {editingProject ? "EDIT PROJECT" : "INITIALIZE PROJECT"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded text-cyan-400/70 hover:text-cyan-100 hover:bg-cyan-500/20 transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-3 space-y-3">
          {error && (
            <div className="px-2.5 py-1.5 rounded bg-red-950/70 border border-red-500/50 text-red-200 text-[11px] font-tech">
              {error}
            </div>
          )}

          {/* Project Name */}
          <div className="space-y-1">
            <label
              htmlFor="project-name-input"
              className="block text-[10px] font-tech uppercase tracking-wider text-cyan-400"
            >
              Project Name *
            </label>
            <input
              id="project-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Neural HUD Refactor"
              autoFocus
              className="w-full bg-black/70 border border-cyan-500/35 rounded px-2.5 py-1.5 text-xs text-cyan-100 placeholder:text-cyan-700/60 focus:outline-none focus:border-cyan-400"
            />
          </div>

          {/* Description */}
          <div className="space-y-1">
            <label
              htmlFor="project-desc-input"
              className="block text-[10px] font-tech uppercase tracking-wider text-cyan-400"
            >
              Description
            </label>
            <textarea
              id="project-desc-input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Scope, milestones, and deliverables..."
              className="w-full bg-black/70 border border-cyan-500/35 rounded px-2.5 py-1.5 text-xs text-cyan-100 placeholder:text-cyan-700/60 focus:outline-none focus:border-cyan-400 resize-none"
            />
          </div>

          {/* Status (editing only) */}
          {editingProject && (
            <div className="space-y-1">
              <label
                htmlFor="project-status-select"
                className="block text-[10px] font-tech uppercase tracking-wider text-cyan-400"
              >
                Status
              </label>
              <select
                id="project-status-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="w-full bg-black/80 border border-cyan-500/35 rounded px-2.5 py-1.5 text-xs text-cyan-100 font-tech uppercase focus:outline-none focus:border-cyan-400"
              >
                <option value="active">ACTIVE</option>
                <option value="completed">COMPLETED</option>
                <option value="archived">ARCHIVED</option>
              </select>
            </div>
          )}

          {/* Accent Color */}
          <div className="space-y-1">
            <span className="block text-[10px] font-tech uppercase tracking-wider text-cyan-400">
              Accent Color
            </span>
            <div className="flex items-center gap-2">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setColor(preset)}
                  aria-label={`Select color ${preset}`}
                  className={`w-5 h-5 rounded-full transition cursor-pointer ${
                    color === preset ? "ring-2 ring-white scale-110" : "opacity-75 hover:opacity-100"
                  }`}
                  style={{
                    backgroundColor: preset,
                    boxShadow: color === preset ? `0 0 10px ${preset}` : undefined,
                  }}
                />
              ))}
            </div>
          </div>

          {/* Custom Workspace Folder */}
          <div className="space-y-1">
            <label
              htmlFor="project-folder-input"
              className="block text-[10px] font-tech uppercase tracking-wider text-cyan-400"
            >
              Workspace Directory (Optional)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="project-folder-input"
                type="text"
                value={customFolderPath}
                onChange={(e) => setCustomFolderPath(e.target.value)}
                placeholder="Auto: <AppData>/projects/<slug>/"
                className="flex-1 bg-black/70 border border-cyan-500/35 rounded px-2.5 py-1.5 text-[11px] font-mono text-cyan-100 placeholder:text-cyan-700/60 focus:outline-none focus:border-cyan-400"
              />
              {isTauriEnvironment() && (
                <button
                  type="button"
                  onClick={handleBrowseFolder}
                  title="Browse folder"
                  className="p-1.5 rounded border border-cyan-500/40 text-cyan-300 hover:text-cyan-100 hover:border-cyan-400 hover:bg-cyan-500/15 transition cursor-pointer"
                >
                  <FolderSearch className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <p className="text-[9px] font-mono text-cyan-500/60">
              Auto-provisions artifacts/ and assets/ subfolders on creation.
            </p>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-cyan-500/20">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1 rounded border border-cyan-500/30 text-[10px] font-tech uppercase tracking-wider text-cyan-400 hover:text-cyan-200 hover:border-cyan-400 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-3 py-1 rounded bg-cyan-500/25 border border-cyan-400 text-[10px] font-tech font-bold uppercase tracking-wider text-cyan-100 hover:bg-cyan-500/35 disabled:opacity-50 transition cursor-pointer"
            >
              {submitting ? "SAVING..." : editingProject ? "SAVE CHANGES" : "CREATE PROJECT"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
