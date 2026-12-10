# FocusHUD — System Architecture

| Field | Value |
| :--- | :--- |
| **Version** | `0.3.13` |
| **Runtime** | Tauri v2 (Rust `edition = 2024`) + React 19 / TypeScript / Vite 8 |
| **Database** | Embedded SQLite (`rusqlite` bundled, schema `user_version = 6`) |
| **Related Docs** | [PRD](PRD.md) · [Development Workflow](development-workflow.md) |

---

## 1. High-Level System Overview

FocusHUD is a multi-window native desktop application with a thin, reactive **React 19** UI layer running across isolated WebViews and a stateful **Rust (Tauri v2)** backend that owns OS windowing, desktop work-area reservation, local persistence, filesystem watching, hardware telemetry, LLM streaming, and native MCP networking.

```mermaid
flowchart TD
    subgraph WebViews["Frontend: Tauri WebViews (React 19 + TypeScript)"]
        MainWin["main (?dock=full)<br/>FullLayoutApp"]
        LeftWin["left-dock (?dock=left)<br/>LeftDockApp"]
        RightWin["right-dock (?dock=right)<br/>RightDockApp"]
        SettingsWin["settings (?dock=settings)<br/>SettingsModalApp"]
        SnapWin["snap-overlay (?dock=snap-overlay)<br/>SnapOverlayApp"]
    end

    subgraph SyncBus["Cross-Window Browser Sync"]
        BC["BroadcastChannel API<br/>(layout, pomodoro, entity sync)"]
        LS["localStorage StorageEvent<br/>(theme, font, nav, widths)"]
    end

    subgraph RustCore["Backend: Tauri v2 Core (src-tauri/src)"]
        IPC["Command Handlers (commands/*)"]
        Platform["Platform & Docking<br/>(platform/*, dock, monitor/*)"]
        Snap["Snap Layouts & Assist<br/>(snap/*)"]
        Watchdog["Crash Sentinel<br/>(watchdog.rs)"]
        Diag["Diagnostics Worker<br/>(sysinfo + NVML)"]
        DB["SQLite Engine<br/>(db/*, rusqlite)"]
        Vault["Notes Vault & Watcher<br/>(notes_storage/*, notify)"]
        AI["AI Streaming & Tools<br/>(ai/*, reqwest)"]
        MCP["Native MCP Server & Client<br/>(mcp/*, tokio)"]
    end

    subgraph External["OS & External Services"]
        OS["Win32 / macOS APIs<br/>(WorkArea, SetWindowRgn, Hooks)"]
        Disk[("Local Disk<br/>(SQLite DB + .md Vault)")]
        LLMs["LLM Providers<br/>(Ollama, OpenAI, Anthropic, Gemini)"]
        ExtMCP["External MCP Clients / Servers<br/>(HTTP/SSE & stdio)"]
    end

    MainWin & LeftWin & RightWin & SettingsWin <--> BC
    MainWin & LeftWin & RightWin & SettingsWin -.-> LS
    WebViews <--> IPC

    IPC --> Platform & Snap & Diag & DB & Vault & AI & MCP
    Platform --> OS
    Platform -.-> Watchdog
    Snap --> OS
    DB --> Disk
    Vault --> Disk
    AI --> LLMs
    AI <--> MCP
    MCP <--> ExtMCP
```

---

## 2. Technology Stack & Repository Layout

### Stack Summary
- **Frontend:** React 19, TypeScript 6, Vite 8, Tailwind CSS v4, Lucide React, `@fontsource/*` (7 bundled fonts), Vitest + Testing Library + jsdom.
- **Backend:** Tauri v2 (`tray-icon`, `opener`, `updater`, `process`), `rusqlite` (bundled SQLite), `tokio` (async runtime), `reqwest` (`rustls-tls` streaming), `notify` (filesystem watcher), `sysinfo`, `rfd` (native file dialogs), `trash` (OS recycle bin).
- **Platform Native:** `windows-sys` + `nvml-wrapper` (Windows); `core-foundation` + `core-graphics` (macOS).

### Directory Structure
```text
focus_hud/
├── src/                        # React 19 + TypeScript frontend
│   ├── App.tsx                 # Query-param window dispatcher
│   ├── components/
│   │   ├── layout/             # App shells (Full, Left, Right, Settings, Snap), Sidebars, ResizeHandle
│   │   └── ui/                 # Shared HUD primitives (HudBrackets, MarkdownPreview, WaveformVisualizer, Toast)
│   ├── features/               # Pluggable feature modules + viewRegistry.tsx
│   │   ├── home/               # HomeView
│   │   ├── chat/               # ChatView, agentLoop, chatCoordinator, chatCompactor, tokenCounter
│   │   ├── calendar/           # CalendarView + 6 sub-views (Day, 4-Day, Week, Month, Year, Schedule)
│   │   ├── goals/              # GoalsView
│   │   ├── tree3d/             # HTML5 Canvas 3D tree renderer & camera
│   │   ├── projects/           # ProjectsView, ProjectCard, ProjectFormModal
│   │   ├── tasks/              # TasksView
│   │   ├── kanban/             # KanbanView
│   │   ├── notes/              # NotesView, FolderTree, NoteEditor, NoteContextLinker
│   │   ├── pomodoro/           # PomodoroDial & themes
│   │   └── settings/           # SettingsModal & 7 domain tabs (Appearance, View, PaneLimits, Editor, Notes, AI/MCP, Updates)
│   ├── hooks/                  # useDockLayout, usePaneResizeHandlers, useWindowModeManager, useSyncEntity
│   ├── services/               # tauriBridge, ipc, dbService, dbAdapters, aiService, mcpService, audioService, updaterService
│   ├── stores/                 # entityStore, layoutStore, navStore, pomodoroStore, themeStore, fontStore, spellcheckStore
│   ├── styles/                 # themes.css, theme-nord.css, theme-overrides.css, fonts.css
│   ├── types/                  # Domain TypeScript interfaces (entities, ai, mcp, dock, diagnostics, navigation, theme, settings)
│   └── utils/                  # calendarFormatters, formatters, gpuContextCalculator, math, treeUtils
└── src-tauri/src/              # Rust backend
    ├── lib.rs                  # Tauri builder, command registration, startup setup(), tray icon
    ├── commands/               # Tauri IPC handlers (ai, db, dock, mcp, notes, projects, window)
    ├── db/                     # SQLite init, migrations (v1–v6), models, domain queries/*
    ├── notes_storage/          # Disk vault paths, file I/O, startup migration/sync, notify watcher
    ├── ai/                     # Multi-provider HTTP streaming, model discovery, tool schemas
    ├── mcp/                    # Local HTTP/SSE MCP Server + stdio/SSE MCP Client manager
    ├── platform/               # OS-specific windowing & docking (windows.rs, macos.rs, fallback.rs)
    ├── monitor/                # Monitor discovery, geometry, and work-area math
    ├── snap/                   # Windows Snap Layouts, WinEvent/keyboard hooks, DWM reflow, Snap Assist
    ├── dock.rs                 # Shared dock state & atomic window mode flags
    ├── diagnostics.rs          # 1 Hz background CPU/RAM/GPU telemetry worker
    └── watchdog.rs             # Out-of-process Windows crash sentinel for work-area restoration
```

---

## 3. Frontend Architecture

### 3.1 Multi-Window Dispatch & Entrypoints
Tauri defines five static WebView windows in `src-tauri/tauri.conf.json`, all loading `index.html` with a `?dock=` query parameter parsed in `src/App.tsx`:

| Window Label | Query Param | Root Component | Always On Top | Taskbar |
| :--- | :--- | :--- | :--- | :--- |
| `main` | `?dock=full` (or omitted) | `FullLayoutApp` | No | Shown |
| `left-dock` | `?dock=left` | `LeftDockApp` | Yes | Hidden |
| `right-dock` | `?dock=right` | `RightDockApp` | Yes | Hidden |
| `settings` | `?dock=settings` | `SettingsModalApp` | Yes | Hidden |
| `snap-overlay` | `?dock=snap-overlay` | `SnapOverlayApp` | Yes | Hidden |

When running `npm run dev` in a standard browser (no Tauri runtime), `src/services/tauriBridge.ts` detects the absence of `__TAURI_INTERNALS__` and falls back to `localStorage` / browser-safe stubs so the full 3-column UI remains usable for rapid UI development.

### 3.2 Pluggable View Registry
`src/features/viewRegistry.tsx` decouples layout shells from feature views via a `Map<NavViewId, ViewDefinition>` registry (`home`, `chat`, `calendar`, `goals`, `tasks`, `notes`, `projects`, `timer`, `kanban`). Sidebars and the `JointDualViewContainer` render active views dynamically through `<ViewSlot viewId={...} />`.

### 3.3 State Management & Cross-Window Synchronization
Because each Tauri WebView runs in an isolated JavaScript context, frontend state synchronizes across windows through three mechanisms:
1. **HTML5 `BroadcastChannel`:**
   - `focushud_layout_actions` (`layoutStore.ts`): active nav selection, dual-view toggles, pane width updates, nav order changes.
   - `focushud_pomodoro` (`pomodoroSync.ts`): timer ticks, mode switches (`focus` / `short_break` / `long_break`), start/pause/cancel events.
   - `focushud_entity_sync` (`useSyncEntity.ts`): real-time cache invalidation/refresh after CRUD mutations on goals, tasks, projects, notes, or calendar events.
2. **`localStorage` + `storage` Events:** Persists UI preferences (theme, font, spellcheck, pane width limits, nav visibility) and propagates updates across WebViews.
3. **Tauri Backend Events:** Pushes backend-originated updates (`tray-window-state`, streaming AI chunks, notes filesystem watcher events, snap overlay state) directly into WebViews.

---

## 4. Backend Architecture (`src-tauri`)

### 4.1 Startup & Lifecycle Sequence (`src-tauri/src/lib.rs`)
1. `platform::init_dpi_awareness()` — enables per-monitor HiDPI awareness before window creation.
2. `diagnostics::start_diagnostics_worker()` — starts the 1 Hz background telemetry thread.
3. `setup()` hook:
   - Initializes SQLite (`db::init_db`) and runs idempotent migrations up to `user_version = 6`.
   - Resolves the configured Notes directory, migrates any legacy SQLite-only notes to `.md` files, indexes disk contents, and starts the `notify` filesystem watcher (`NotesWatcherState`).
   - Initializes `McpState` (loads MCP client/server configs from `app_settings`, auto-starts the local MCP server if enabled, and refreshes enabled MCP client connections asynchronously).
   - Configures native dock windows (`platform::configure_dock_windows`) and installs window snapping hooks (`platform::init_window_snapping`).
   - Registers the OS system tray menu and icons.
4. `on_window_event(Destroyed)` — synchronously restores the OS work area (`platform::restore_work_area_sync`) and signals the Watchdog sentinel (`platform::signal_watchdog_clean_exit`).

### 4.2 Docking, Work Area Reservation & Stationary Clipping
- **Work Area Reservation (`monitor/work_area.rs`, `platform/windows.rs`):** Adjusts the primary display work area (`SPI_SETWORKAREA`) inward by the left and right dock widths so maximized external applications occupy only the center region.
- **Stationary Canvas Clipping:** Dock WebViews are sized to a wide stationary canvas and clipped visually/interactively using Win32 `SetWindowRgn` during live drag-resizing (`set_dock_drag_mode`, `set_dock_popout_mode`), avoiding costly WebView layout thrashing while dragging.
- **Crash-Safe Watchdog (`watchdog.rs`):** On Windows, FocusHUD spawns a lightweight sentinel instance of its own executable passing the original `RECT` and a session-scoped Win32 named event (`Local\FocusHUD_Exit_<pid>`). If FocusHUD crashes or is force-killed without signaling the event, the sentinel immediately restores the original work area and native Windows Snap Bar setting.

### 4.3 Snap Layouts & Snap Assist (`snap/*`)
On Windows, `snap/` implements a custom center-zone window manager that complements the dual docks:
- **`hooks.rs` & `keyboard.rs`:** WinEvent and keyboard hooks detect when external windows are dragged near the top edge of the center work area or moved via shortcuts.
- **`layout.rs`:** Computes top-bar layout templates, hit-testing, and logical/physical zone rectangles.
- **`win32.rs` & `reflow.rs`:** Measures DWM extended frame bounds (`fit_window_to_visible_rect`) to snap external windows accurately and dynamically reflows already-snapped windows when dock widths change.
- **`assist.rs`:** Enumerates eligible candidate windows (`enumerate_snap_assist_candidates`) and drives the translucent `snap-overlay` WebView (`Hidden` → `Pill` → `Expanded` → `Assist`).

---

## 5. Data Persistence & Storage Architecture

### 5.1 Relational Schema (SQLite, `user_version = 6`)
All structured workspace state is stored in an embedded SQLite database with `PRAGMA foreign_keys = ON`.

```mermaid
erDiagram
    projects {
        TEXT id PK
        TEXT name
        TEXT slug UK
        TEXT description
        TEXT folder_path
        TEXT status
        TEXT color
        INTEGER created_at
        INTEGER updated_at
    }
    goals {
        TEXT id PK
        TEXT parent_id FK
        TEXT project_id FK
        TEXT title
        TEXT description
        TEXT status
        TEXT target_date
        INTEGER sort_order
    }
    tasks {
        TEXT id PK
        TEXT parent_id FK
        TEXT goal_id FK
        TEXT project_id FK
        TEXT title
        TEXT status
        INTEGER priority
        TEXT due_date
        INTEGER estimated_minutes
    }
    calendar_events {
        TEXT id PK
        TEXT title
        TEXT date
        TEXT start_time
        TEXT end_time
        INTEGER is_all_day
        TEXT recurrence
        TEXT color
    }
    notes {
        TEXT id PK
        TEXT parent_id FK
        TEXT goal_id FK
        TEXT task_id FK
        TEXT project_id FK
        TEXT calendar_event_id FK
        TEXT title
        TEXT content
        INTEGER is_pinned
        TEXT file_path
        TEXT relative_path
    }
    chat_sessions {
        TEXT id PK
        TEXT title
        TEXT provider
        TEXT model
        INTEGER created_at
        INTEGER updated_at
    }
    chat_messages {
        TEXT id PK
        TEXT session_id FK
        TEXT role
        TEXT content
        TEXT tool_calls
        INTEGER created_at
    }
    app_settings {
        TEXT key PK
        TEXT value
        INTEGER updated_at
    }

    projects ||--o{ goals : "groups"
    projects ||--o{ tasks : "groups"
    projects ||--o{ notes : "links"
    goals ||--o{ goals : "sub-goals"
    goals ||--o{ tasks : "owns"
    goals ||--o{ notes : "links"
    tasks ||--o{ tasks : "subtasks"
    tasks ||--o{ notes : "links"
    calendar_events ||--o{ notes : "links"
    notes ||--o{ notes : "nested"
    chat_sessions ||--o{ chat_messages : "contains"
```

> [!NOTE]
> Migration `v6` (`src-tauri/src/db/migrations.rs`) automatically migrated legacy top-level `action_plans` rows into `projects`, rebuilt `notes` to replace `action_plan_id` with `project_id`, and dropped the deprecated `action_plans` table.

### 5.2 Hybrid Notes Storage (`notes_storage/*`)
- **Source of Truth on Disk:** Notes are written as standard `.md` files inside the user's configured Notes folder (`paths.rs`, `file_io.rs`).
- **SQLite Index:** `notes.file_path` and `notes.relative_path` map disk files to SQLite rows, preserving metadata (`is_pinned`, `goal_id`, `task_id`, `project_id`, `calendar_event_id`).
- **Live Sync (`watcher.rs`):** A `notify` watcher monitors the notes folder for external edits/creations/deletions, updates the SQLite index, and notifies open WebViews. Folder deletion uses the `trash` crate to move files safely to the OS recycle bin.

---

## 6. AI Agentic Runtime & Native MCP Architecture

### 6.1 Agentic Chat Loop & Context Management
- **Frontend Orchestration (`src/features/chat/`):**
  - `chatCoordinator.ts` manages session state, message queueing (`ChatQueueBar`), and context injection.
  - `agentLoop.ts` drives iterative LLM streaming + tool execution cycles and emits structured `AgentStep` records formatted in plain English (`agentStepFormatter.ts`).
  - `tokenCounter.ts`, `chatCompactor.ts`, and `gpuContextCalculator.ts` track token usage against model/VRAM limits and automatically compact long conversations.
- **Backend Streaming (`src-tauri/src/ai/`):**
  - `providers.rs` & `streaming.rs` normalize request/response formats across **Ollama**, **OpenAI**, **Anthropic**, and **Google Gemini** using `reqwest` + `futures-util`, emitting incremental `StreamChunkPayload` events (`text`, `tool_call`, `done`, `error`) to the frontend.
  - `commands/ai.rs` executes built-in workspace tools (`execute_ai_tool`) against SQLite/Pomodoro/Diagnostics or routes prefixed MCP tool calls (`mcp__<server>__<tool>`) to `McpClientManager`.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as ChatView / agentLoop.ts
    participant RustAI as Rust AI & Commands
    participant LLM as LLM Provider (Ollama/Cloud)
    participant Local as SQLite / Notes / Pomodoro
    participant MCP as External MCP Server

    User->>UI: Send prompt
    UI->>RustAI: stream_chat_completion (messages + built-in & MCP tools)
    RustAI->>LLM: Streaming HTTP request
    LLM-->>RustAI: Stream text & tool_call chunks
    RustAI-->>UI: Tauri stream events (rendered as AgentSteps)
    alt Built-in Workspace Tool
        UI->>RustAI: execute_ai_tool(name, args)
        RustAI->>Local: Read/Write SQLite, Disk, or Pomodoro
        Local-->>RustAI: Result JSON
    else External MCP Tool
        UI->>RustAI: execute_ai_tool(mcp__server__tool, args)
        RustAI->>MCP: JSON-RPC tools/call (stdio or SSE)
        MCP-->>RustAI: Tool result
    end
    RustAI-->>UI: Tool output
    UI->>RustAI: Next agent iteration with tool result
    RustAI->>LLM: Final synthesis stream
    LLM-->>UI: Final assistant response (persisted to SQLite)
```

### 6.2 Native MCP Server & Client (`src-tauri/src/mcp/`)
- **MCP Server (`server.rs`, `server_tools.rs`):**
  - Binds strictly to loopback (`127.0.0.1:<port>`) over Tokio `TcpListener`.
  - Supports SSE/HTTP JSON-RPC sessions with optional Bearer token authentication (`http_util.rs`).
  - Exposes FocusHUD workspace tools to external AI agents via a `DbProvider` closure.
- **MCP Client (`client.rs`, `client_stdio.rs`, `client_sse.rs`):**
  - Manages multiple user-configured external MCP servers over **stdio** (spawned child processes) or **SSE/HTTP**.
  - Discovers remote tool schemas (`tools/list`), tracks per-server health/status, and routes `tools/call` requests from FocusHUD's agent loop.

---

## 7. Security, CI/CD & Release Architecture

- **Network Exposure:** All local services (MCP Server) bind strictly to `127.0.0.1` with optional Bearer token authorization. API keys and settings are stored locally in `app_settings` (full vault encryption at rest is planned under issue `#128`).
- **Verification Gate (`npm run test:ci`):** Runs TypeScript typechecking, Vitest unit tests, `cargo fmt --check`, `cargo clippy -- -D warnings`, and `cargo test`.
- **CI/CD & Auto-Update (`.github/workflows/`):**
  - `ci.yml`: Runs frontend + Rust checks across Windows and macOS runners with path filtering and concurrency cancellation.
  - `cut-release.yml` → `tag-on-release-merge.yml` → `release.yml`: Automates SemVer bumping (`scripts/bump-version.js`), Git tagging, and signed Tauri artifact builds (`latest.json` + installers) consumed by `tauri-plugin-updater`.
