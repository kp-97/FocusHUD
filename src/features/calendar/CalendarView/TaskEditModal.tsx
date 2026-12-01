import React, { useState, useEffect } from "react";
import { X, Trash2, Calendar, CheckSquare, Flag } from "lucide-react";
import type { TaskItem } from "../../../types/entities";
import { getTodayString } from "../../../stores/layoutStore";

export interface TaskEditModalProps {
  task: TaskItem;
  onSave: (updatedTask: TaskItem) => void;
  onDelete: (taskId: string) => void;
  onClose: () => void;
}

export const TaskEditModal: React.FC<TaskEditModalProps> = ({
  task,
  onSave,
  onDelete,
  onClose,
}) => {
  const [title, setTitle] = useState(task.title);
  const [dueDate, setDueDate] = useState(task.dueDate || "");
  const [status, setStatus] = useState<TaskItem["status"]>(
    task.status || (task.completed ? "done" : "todo")
  );
  const [completed, setCompleted] = useState<boolean>(Boolean(task.completed));

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handleStatusChange = (nextStatus: TaskItem["status"]) => {
    setStatus(nextStatus);
    setCompleted(nextStatus === "done");
  };

  const handleCompletedToggle = (nextCompleted: boolean) => {
    setCompleted(nextCompleted);
    setStatus(nextCompleted ? "done" : status === "done" ? "todo" : status);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const updatedTask: TaskItem = {
      ...task,
      title: title.trim(),
      dueDate: dueDate.trim() ? dueDate.trim() : null,
      status,
      completed,
      completedAt: completed ? task.completedAt || getTodayString() : undefined,
    };

    onSave(updatedTask);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 select-none"
      onClick={onClose}
      data-testid="task-edit-modal-backdrop"
    >
      <div
        className="w-full max-w-md bg-[#050e18] border border-amber-500/40 rounded-lg shadow-[0_0_24px_rgba(255,145,0,0.2)] overflow-hidden text-cyan-200 font-hud"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Edit Calendar Task"
        data-testid="task-edit-modal"
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#03070d] border-b border-amber-500/30">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-amber-300 font-tech">
            <CheckSquare className="w-4 h-4 text-amber-400" />
            <span>Edit Task</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onDelete(task.id)}
              data-testid="task-delete-btn"
              title="Delete Task"
              aria-label="Delete Task"
              className="p-1 rounded text-red-400/80 hover:text-red-300 hover:bg-red-950/50 transition cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              data-testid="task-close-btn"
              title="Close"
              aria-label="Close Task Modal"
              className="p-1 rounded text-cyan-400/70 hover:text-cyan-100 hover:bg-cyan-500/10 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 flex flex-col gap-3">
          {/* Title Input */}
          <div>
            <input
              type="text"
              autoFocus
              required
              data-testid="task-title-input"
              placeholder="Task title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-transparent border-b border-amber-500/40 focus:border-amber-400 pb-1.5 text-sm font-semibold text-cyan-100 placeholder:text-cyan-500/40 outline-none"
            />
          </div>

          {/* Due Date Row */}
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-amber-400 shrink-0" />
            <label htmlFor="calendar-task-due-date" className="text-[11px] text-cyan-400/80 w-16 shrink-0">
              Due Date
            </label>
            <input
              id="calendar-task-due-date"
              type="date"
              data-testid="task-due-date-input"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="flex-1 bg-[#03070d] border border-cyan-500/30 rounded px-2 py-1 text-xs text-cyan-200 outline-none focus:border-amber-400"
            />
            {dueDate && (
              <button
                type="button"
                onClick={() => setDueDate("")}
                data-testid="task-clear-due-date-btn"
                className="text-[10px] text-cyan-400/70 hover:text-amber-300 px-1.5 py-0.5 rounded border border-cyan-500/20 hover:border-amber-400/40 transition cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Status Row */}
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-amber-400 shrink-0" />
            <label htmlFor="calendar-task-status" className="text-[11px] text-cyan-400/80 w-16 shrink-0">
              Status
            </label>
            <select
              id="calendar-task-status"
              data-testid="task-status-select"
              value={status}
              onChange={(e) => handleStatusChange(e.target.value as TaskItem["status"])}
              className="flex-1 bg-[#03070d] border border-cyan-500/30 rounded px-2 py-1 text-xs text-cyan-200 outline-none focus:border-amber-400"
            >
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="done">Done</option>
            </select>
          </div>

          {/* Completed Checkbox Row */}
          <label className="flex items-center gap-2 pl-6 text-xs text-cyan-200/90 cursor-pointer">
            <input
              type="checkbox"
              data-testid="task-completed-checkbox"
              checked={completed}
              onChange={(e) => handleCompletedToggle(e.target.checked)}
              className="w-3.5 h-3.5 accent-amber-400 rounded cursor-pointer"
            />
            <span>Mark as completed</span>
          </label>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2 border-t border-cyan-500/20 pt-3 mt-1">
            <button
              type="button"
              onClick={onClose}
              data-testid="task-cancel-btn"
              className="px-3 py-1 rounded-full text-xs text-cyan-400/80 hover:text-cyan-100 hover:bg-cyan-500/10 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="task-save-btn"
              className="px-4 py-1 rounded-full text-xs font-semibold bg-amber-500/30 text-amber-100 border border-amber-400 hover:bg-amber-500/50 shadow-[0_0_12px_rgba(255,145,0,0.3)] transition cursor-pointer"
            >
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
