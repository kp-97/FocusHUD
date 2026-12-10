# FocusHUD — Product Requirements Document (PRD)

| Field | Value |
| :--- | :--- |
| **Product Name** | FocusHUD |
| **Current Version** | `0.3.13` |
| **Status** | Living Document (Reflects Current Codebase) |
| **Platforms** | Windows 10/11 (Primary), macOS (Secondary / Cross-Platform) |
| **Related Docs** | [Architecture](ARCHITECTURE.md) · [Development Workflow](development-workflow.md) |

---

## 1. Product Vision & Overview

**FocusHUD** is a local-first, cyberpunk-inspired desktop productivity companion built with **Tauri v2 (Rust)** and **React 19 (TypeScript)**. Designed for ultrawide and multi-monitor workstations, it combines edge-pinned dual-dock sidebars, OS-level desktop work-area reservation, and a unified productivity & AI workspace so users can manage goals, projects, tasks, calendars, markdown notes, Pomodoro focus sessions, and an agentic AI assistant without losing sight of their primary applications.

### Core Value Proposition
- **Zero-Occlusion Workspace:** Reserves desktop work area around left/right docks so IDEs, browsers, and terminals snap cleanly into the center canvas.
- **Unified Local-First Command Center:** Consolidates planning (Goals, Projects, Tasks, Kanban, Calendar), knowledge (Markdown Notes synced to local disk), execution (Pomodoro Timer), hardware telemetry, and an agentic AI copilot in one fast native shell.
- **Extensible AI & Tooling:** Supports local (Ollama) and cloud (OpenAI, Anthropic, Gemini) models plus native **MCP (Model Context Protocol)** Server and Client capabilities.

---

## 2. Target Users & Personas

1. **Software Engineers & Power Users (Ultrawide / Multi-Monitor)**
   - Keep code editors and terminals in the center while docking tasks, notes, AI chat, and system telemetry on the peripheral edges.
2. **Solo Builders & Knowledge Workers**
   - Need structured hierarchy (Goals → Projects → Tasks → Notes) stored locally as inspectable SQLite data and plain Markdown files with zero cloud lock-in.
3. **AI-Assisted Workflow Operators**
   - Want a local desktop agent that can read/write tasks, goals, calendar events, notes, and Pomodoro state—and interoperate with external IDEs/agents via MCP.

---

## 3. Windowing & Workspace Modes

FocusHUD supports multiple windowing modes backed by a single React frontend dispatched via URL query parameters (`?dock=...`):

| Mode | Window Role | Behavior |
| :--- | :--- | :--- |
| **Full / Joint Mode** (`?dock=full`) | `main` window | Unified 3-column desktop workspace (Left Sidebar, Center/Dual View Container, Right Sidebar). Also used as the browser dev preview (`npm run dev`). Supports windowed, maximised, and immersive fullscreen states. |
| **Split / Dual-Dock Mode** (`?dock=left`, `?dock=right`) | `left-dock` & `right-dock` | Independent, frameless, always-on-top edge docks pinned to monitor left/right edges. Reserves OS desktop work area so external windows maximize into the center gap. |
| **Compact Icon Rail** | Right/Left Sidebar (`68px`) | Collapses docks into slim vertical HUD rails with navigation icons, mini circular Pomodoro gauge, system stats, and GPU/AI context meter. |
| **Settings Popout** (`?dock=settings`) | `settings` window | Frameless, draggable, resizable floating modal for configuring all application preferences. |
| **Snap Overlay** (`?dock=snap-overlay`) | `snap-overlay` window | Translucent top-bar layout selector and Snap Assist picker for snapping external Windows applications into center zones between the docks. |
| **System Tray Companion** | OS Tray Icon | Tray menu supporting `Open`, `Open Maximised`, `Open in Fullscreen (Immersive)`, double-click restore, and `Quit`. |

---

## 4. Functional Requirements

### 4.1 Desktop Docking, Snapping & Window Safety
- **Work Area Reservation:** On Windows, modify the primary monitor work area via Win32 `SystemParametersInfoW` (`SPI_SETWORKAREA`) and restore it cleanly on exit, tray minimize, or switch to Joint Mode.
- **Stationary Canvas Clipping:** Prevent Chromium WebView reflow lag during live edge-drag resizing via Win32 `SetWindowRgn` clipping and snap width presets (`68px`, `220px`, `280px`, `360px`).
- **Snap Layouts & Snap Assist (Windows):** Detect external window drags via Win32 event/keyboard hooks, render translucent snap zones in the center work area, fit snapped windows accounting for DWM invisible borders, reflow snapped windows when dock widths change, and offer Snap Assist candidate pickers for remaining empty zones.
- **Crash-Safe Watchdog (Windows):** Spawn an external sentinel process that monitors the main FocusHUD PID and automatically restores the desktop work area and native layout selector if FocusHUD terminates abruptly.
- **Cross-Platform Support:** Provide macOS window management and Accessibility API permission checks (`check_accessibility_permission`) alongside a graceful fallback implementation for other platforms.

### 4.2 Productivity & Planning Suite
All views are registered via a pluggable `viewRegistry` and can be displayed in either the primary pane or dual-view split container:
- **Home Dashboard (`home`):** High-level workspace overview summarizing active focus state, goals, tasks, and quick navigation.
- **Goals (`goals`) & 3D Tree View (`tree3d`):**
  - Infinitely nestable goal hierarchy (`parent_id`), optional `project_id` association, status tracking (`active`, `completed`), target dates, and completion timestamps.
  - Interactive HTML5 Canvas 3D tree visualization (`Tree3DView`) with camera orbit/zoom controls for exploring hierarchical goals/tasks.
- **Projects (`projects`):**
  - First-class Project entities (superseding legacy Action Plans via automatic DB migration v6) with unique `slug`, `description`, `status` (`active`, `completed`, `archived`), accent `color`, and optional linked local filesystem `folder_path`.
  - Native folder picker (`pick_project_folder`) and OS file explorer opener (`open_project_folder`).
  - Aggregated counts of linked tasks, goals, notes, and artifacts per project card.
- **Tasks (`tasks`) & Kanban Board (`kanban`):**
  - Infinitely nestable tasks/subtasks (`parent_id`) with optional links to `goal_id` and `project_id`.
  - Status workflow (`todo`, `in_progress`, `done`), priority (`1`–`4`), due dates, and estimated minutes.
  - List/tree view (`TasksView`) and status-column Kanban board (`KanbanView`).
- **Calendar (`calendar`):**
  - Six views: **Day**, **4-Day**, **Week**, **Month**, **Year**, and **Schedule**.
  - Full event CRUD with title, description, location, date, 24h start/end times, all-day flag, color, and recurrence rules (`none`, `daily`, `weekly`, `monthly`, `annually`, `weekday`, or custom JSON recurrence).
  - Side-by-side overlap layout calculation for concurrent events and scheduled tasks.
  - Direct editing/deletion of due-dated tasks from the calendar grid, plus linked event notes (`EventNotesSection`).

### 4.3 Markdown Notes & Local Filesystem Vault
- **Local-First Markdown Storage:** Store notes as `.md` files in a user-configurable local directory (`get_notes_dir` / `set_notes_dir` / `pick_notes_dir`), indexed in SQLite for fast querying and cross-entity linking.
- **Bidirectional Sync & File Watcher:** Automatically migrate legacy SQLite-only notes to disk on startup, scan/index directory contents, and watch the notes folder (`notify` crate) for external edits, renames, or deletions.
- **Folder Management:** Nested folder tree (`FolderTree`) with create, rename, delete (to OS trash via `trash` crate), and move-note-to-folder operations.
- **Editor & Preview:** Markdown editor (`NoteEditor`) with formatting toolbar (`NoteFormattingToolbar`), caret preservation, spellcheck toggle, live Markdown preview (`MarkdownPreview`), pinned notes, and context linking (`NoteContextLinker`) to Goals, Tasks, Projects, or Calendar Events.

### 4.4 Focus Timer (Pomodoro HUD)
- **Cycle Engine:** Configurable focus, short break, and long break intervals with automatic 4-cycle progression.
- **Controls & Adjustments:** Dynamic idle (`START`) vs. running (`PAUSE` / `CANCEL`) controls, plus on-the-fly ±1 minute time adjustments with minimum-duration safeguards.
- **Tracking & Cues:** Daily accumulated focus time tracking (`XH YM`), synthesized audio notifications (`audioService`), and full synchronization across windows (`BroadcastChannel` + backend `sync_pomodoro_state` for AI/MCP visibility).
- **Compact Mini Rail:** Renders a slim vertical progress gauge and controls when the right dock is snapped to `68px`.

### 4.5 Tactical AI Assistant (`chat`)
- **Multi-Provider Support:** Configurable providers for **Ollama** (local default), **OpenAI**, **Anthropic**, and **Google Gemini**, including dynamic model discovery (`fetch_ai_models`), custom endpoints, API keys, temperature, and system prompt customization.
- **Streaming & Agentic Tool Loop:**
  - Real-time SSE/chunked streaming (`stream_chat_completion`) with cancellation (`abort_chat_stream`).
  - Iterative tool-calling loop (`agentLoop.ts`) exposing 20+ built-in workspace tools (`get_current_time`, `get_workspace_summary`, task/goal/note/calendar CRUD, `control_pomodoro`, `get_pomodoro_status`, `get_system_diagnostics`) plus dynamically discovered MCP client tools.
  - Plain-English agent step traces (`agentStepFormatter.ts`) showing thinking, tool execution, duration, and synthesis stages.
- **Context & Session Management:**
  - Persistent multi-session chat history in SQLite (`ChatSessionDrawer`).
  - Message queueing (`ChatQueueBar`) while a response is streaming.
  - Token counting (`tokenCounter.ts`), automatic or manual conversation compaction (`chatCompactor.ts`) based on time/threshold, and a GPU VRAM-aware context budget calculator (`gpuContextCalculator.ts`) visualized in the right rail (`RightRailContextMeter`).

### 4.6 Native Model Context Protocol (MCP)
- **Built-in MCP Server:** Local HTTP/SSE JSON-RPC server bound to `127.0.0.1` (configurable port, auto-start on boot, optional Bearer token authentication) exposing FocusHUD workspace tools to external AI clients (e.g., Claude Desktop, Cursor, IDEs).
- **Built-in MCP Client:** Connects to external MCP servers via **stdio** (child processes) or **SSE/HTTP**, with connection testing, health status reporting, tool discovery, and automatic merging of external tools into the FocusHUD AI Chat agent loop.

### 4.7 System Telemetry & Diagnostics
- **Background Polling Worker:** Dedicated Rust thread polling CPU utilization/brand/cores and RAM usage (`sysinfo`) every 1 second.
- **GPU Telemetry (Windows):** Optional NVIDIA GPU utilization, VRAM used/total, and temperature via `nvml-wrapper`.
- **HUD Visualizers:** Live `DiagnosticsCard`, `RightRailSystemStats`, and animated `WaveformVisualizer` (`cyan-electric`, `amber-crt`, `stealth-slate`).

### 4.8 Personalization, Settings & Auto-Updates
- **Settings Tabs:**
  - **Appearance:** 7 themes (`cyber`, `dark`, `light`, `pink`, `amber`, `nord`, `matrix`), waveform styles, and **Typography** (7 bundled `@fontsource` fonts: Inter, Roboto, Open Sans, Lato, Poppins, Montserrat, Merriweather applied globally).
  - **View Customization:** Reorder and toggle visibility of navigation rail items.
  - **Pane Limits:** Configure maximum left/right dock widths and reset remembered widths.
  - **Editor:** Toggle spellcheck globally across editors.
  - **Notes:** Configure and browse the local Markdown vault directory.
  - **AI & MCP:** Configure LLM providers, context/compaction rules, local MCP server, and external MCP client servers.
  - **Updates:** Check, download, and install signed updates from GitHub Releases via `tauri-plugin-updater` with in-app toast notifications (`UpdateNotificationToast`).

---

## 5. Non-Functional Requirements

| Category | Requirement |
| :--- | :--- |
| **Performance** | Zero-reflow dock dragging via Win32 region clipping; 1 Hz non-blocking background telemetry polling; responsive UI even with multi-window WebViews. |
| **Reliability & Safety** | Desktop work area must *always* be restored on exit, crash, or forced termination (guaranteed by the external Watchdog process on Windows). |
| **Local-First & Privacy** | All user data (SQLite DB + Markdown notes) stays on the local machine by default. No mandatory cloud account or telemetry phoning home. |
| **Cross-Window Consistency** | State changes (theme, layout, navigation, Pomodoro ticks, CRUD mutations) synchronize immediately across `main`, `left-dock`, `right-dock`, and `settings` WebViews. |
| **Maintainability & Quality** | Strict TypeScript (`tsc --noEmit`), Vitest unit/component tests, Rust `cargo fmt` + `cargo clippy -D warnings` + `cargo test`, CI matrix across Windows and macOS, and a `< 500 LOC` per-file modularity guideline. |

---

## 6. Roadmap & Upcoming Work

Active enhancement proposals and future user stories (including Default Joint Mode & Split Mode gating, Project Artifacts, OAuth + Local Vault Encryption, and Desktop/Phone Voice Chat) are tracked via the project's GitHub Issues.
