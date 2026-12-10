use crate::ai::execute_tool;
use crate::mcp::types::{JsonRpcRequest, JsonRpcResponse, MCP_PROTOCOL_VERSION, McpToolSchema};
use rusqlite::Connection;
use serde_json::{Value, json};
use tauri::AppHandle;

/// Returns the core FocusHUD MCP Server tool schemas exposed to external MCP clients.
pub fn get_mcp_server_tools() -> Vec<McpToolSchema> {
    vec![
        McpToolSchema {
            name: "focus_get_diagnostics".to_string(),
            description: Some(
                "Retrieves real-time CPU, RAM, GPU load, VRAM, and GPU temperature telemetry from FocusHUD."
                    .to_string(),
            ),
            input_schema: json!({
                "type": "object",
                "properties": {}
            }),
        },
        McpToolSchema {
            name: "focus_get_workspace_summary".to_string(),
            description: Some(
                "Retrieves a summary of the current FocusHUD workspace including active timer status, pending tasks, active goals, and scheduled events."
                    .to_string(),
            ),
            input_schema: json!({
                "type": "object",
                "properties": {}
            }),
        },
        McpToolSchema {
            name: "focus_get_tasks".to_string(),
            description: Some(
                "Retrieves tasks from FocusHUD SQLite with optional status, priority, and limit filters."
                    .to_string(),
            ),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "status": {
                        "type": "string",
                        "description": "Filter by status: 'todo', 'in_progress', 'done', 'pending', or 'all' (default: 'pending')",
                        "enum": ["all", "pending", "todo", "in_progress", "done"]
                    },
                    "priority": {
                        "type": "integer",
                        "description": "Optional priority filter: 1 (Urgent), 2 (High), 3 (Medium), 4 (Low)"
                    },
                    "limit": {
                        "type": "integer",
                        "description": "Maximum number of tasks to return (default: 20)"
                    }
                }
            }),
        },
        McpToolSchema {
            name: "focus_create_task".to_string(),
            description: Some("Creates a new task in FocusHUD SQLite.".to_string()),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "title": { "type": "string", "description": "Title of the task" },
                    "description": { "type": "string", "description": "Optional details about the task" },
                    "priority": { "type": "integer", "description": "Priority: 1 (Urgent), 2 (High), 3 (Medium), 4 (Low)" },
                    "dueDate": { "type": "string", "description": "Due date in YYYY-MM-DD format" }
                },
                "required": ["title"]
            }),
        },
        McpToolSchema {
            name: "focus_update_task".to_string(),
            description: Some(
                "Updates an existing task's status, priority, due date, title, or description in FocusHUD SQLite."
                    .to_string(),
            ),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "id": { "type": "string", "description": "ID of the task to update" },
                    "title": { "type": "string", "description": "Updated title" },
                    "status": { "type": "string", "description": "Status: 'todo', 'in_progress', or 'done'" },
                    "priority": { "type": "integer", "description": "Priority: 1-4" },
                    "dueDate": { "type": "string", "description": "Due date in YYYY-MM-DD format" },
                    "description": { "type": "string", "description": "Updated description" }
                },
                "required": ["id"]
            }),
        },
        McpToolSchema {
            name: "focus_get_goals".to_string(),
            description: Some(
                "Retrieves strategic goals from FocusHUD SQLite with optional status filtering."
                    .to_string(),
            ),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "status": {
                        "type": "string",
                        "description": "Filter by status: 'active', 'completed', or 'all' (default: 'active')",
                        "enum": ["all", "active", "completed"]
                    }
                }
            }),
        },
        McpToolSchema {
            name: "focus_create_goal".to_string(),
            description: Some("Creates a new strategic goal in FocusHUD SQLite.".to_string()),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "title": { "type": "string", "description": "Title of the goal" },
                    "description": { "type": "string", "description": "Optional details about the goal" },
                    "targetDate": { "type": "string", "description": "Target completion date in YYYY-MM-DD format" }
                },
                "required": ["title"]
            }),
        },
        McpToolSchema {
            name: "focus_get_pomodoro_state".to_string(),
            description: Some(
                "Reads the current FocusHUD Pomodoro focus timer state (mode, remaining time, running status)."
                    .to_string(),
            ),
            input_schema: json!({
                "type": "object",
                "properties": {}
            }),
        },
        McpToolSchema {
            name: "focus_control_timer".to_string(),
            description: Some(
                "Triggers start, pause, reset, skip, or stop on the FocusHUD Pomodoro focus timer."
                    .to_string(),
            ),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "action": {
                        "type": "string",
                        "description": "Action: 'start', 'pause', 'reset', 'skip', or 'stop'",
                        "enum": ["start", "pause", "reset", "skip", "stop"]
                    },
                    "mode": {
                        "type": "string",
                        "description": "Optional timer mode: 'focus', 'short_break', or 'long_break'",
                        "enum": ["focus", "short_break", "long_break"]
                    },
                    "durationMinutes": {
                        "type": "integer",
                        "description": "Optional custom duration in minutes"
                    }
                },
                "required": ["action"]
            }),
        },
        McpToolSchema {
            name: "focus_get_calendar_events".to_string(),
            description: Some(
                "Retrieves scheduled calendar events from FocusHUD with optional date range or keyword filtering."
                    .to_string(),
            ),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "startDate": { "type": "string", "description": "Filter events on or after YYYY-MM-DD" },
                    "endDate": { "type": "string", "description": "Filter events on or before YYYY-MM-DD" },
                    "query": { "type": "string", "description": "Optional keyword search in event title or description" },
                    "includeTasks": { "type": "boolean", "description": "Include tasks appearing on calendar (default: true)" },
                    "limit": { "type": "integer", "description": "Max events to return (default: 30)" }
                }
            }),
        },
        McpToolSchema {
            name: "focus_create_calendar_event".to_string(),
            description: Some(
                "Creates and schedules a new calendar event in FocusHUD SQLite.".to_string(),
            ),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "title": { "type": "string", "description": "Event title" },
                    "date": { "type": "string", "description": "Event date in YYYY-MM-DD format" },
                    "startTime": { "type": "string", "description": "Start time in HH:mm 24-hour format" },
                    "endTime": { "type": "string", "description": "End time in HH:mm 24-hour format" },
                    "description": { "type": "string", "description": "Optional event details" },
                    "location": { "type": "string", "description": "Optional location or meeting link" },
                    "isAllDay": { "type": "boolean", "description": "Whether the event lasts all day" },
                    "recurrence": { "type": "string", "description": "'none', 'daily', 'weekly', 'monthly', or 'annually'" },
                    "color": { "type": "string", "description": "Hex color code (default: '#00e5ff')" }
                },
                "required": ["title", "date", "startTime", "endTime"]
            }),
        },
    ]
}

fn map_mcp_tool_to_internal(mcp_name: &str) -> Option<&'static str> {
    match mcp_name {
        "focus_get_diagnostics" => Some("get_system_diagnostics"),
        "focus_get_workspace_summary" => Some("get_workspace_summary"),
        "focus_get_tasks" => Some("get_tasks"),
        "focus_create_task" => Some("create_task"),
        "focus_update_task" => Some("update_task"),
        "focus_get_goals" => Some("get_goals"),
        "focus_create_goal" => Some("create_goal"),
        "focus_get_pomodoro_state" => Some("get_pomodoro_status"),
        "focus_control_timer" => Some("control_pomodoro"),
        "focus_get_calendar_events" => Some("get_calendar_events"),
        "focus_create_calendar_event" => Some("create_calendar_event"),
        _ => None,
    }
}

fn emit_side_effects(app: &AppHandle, internal_name: &str, result_str: &str) {
    let Ok(v) = serde_json::from_str::<Value>(result_str) else {
        return;
    };
    if v.get("status").and_then(|s| s.as_str()) != Some("success") {
        return;
    }

    match internal_name {
        "create_task" => {
            let id = v.get("taskId").and_then(|i| i.as_str()).map(String::from);
            crate::commands::db::emit_db_change(app, "tasks", "create", id);
            crate::commands::db::emit_db_change(app, "calendar_events", "update", None);
        }
        "update_task" => {
            let id = v.get("taskId").and_then(|i| i.as_str()).map(String::from);
            crate::commands::db::emit_db_change(app, "tasks", "update", id);
            crate::commands::db::emit_db_change(app, "calendar_events", "update", None);
        }
        "create_goal" => {
            let id = v.get("goalId").and_then(|i| i.as_str()).map(String::from);
            crate::commands::db::emit_db_change(app, "goals", "create", id);
        }
        "create_calendar_event" => {
            let id = v.get("eventId").and_then(|i| i.as_str()).map(String::from);
            crate::commands::db::emit_db_change(app, "calendar_events", "create", id);
        }
        "control_pomodoro" => {
            use tauri::Emitter;
            let _ = app.emit("focushud:pomodoro-control", &v);
        }
        _ => {}
    }
}

pub fn execute_mcp_server_tool(
    conn: &Connection,
    app: Option<&AppHandle>,
    name: &str,
    arguments: &Value,
) -> Result<Value, String> {
    let internal_name = map_mcp_tool_to_internal(name)
        .ok_or_else(|| format!("Unknown FocusHUD MCP tool: {name}"))?;

    let args_str = if arguments.is_null() {
        "{}".to_string()
    } else {
        arguments.to_string()
    };

    match execute_tool(conn, internal_name, &args_str) {
        Ok(result_str) => {
            if let Some(handle) = app {
                emit_side_effects(handle, internal_name, &result_str);
            }
            Ok(json!({
                "content": [{
                    "type": "text",
                    "text": result_str
                }],
                "isError": false
            }))
        }
        Err(err) => Ok(json!({
            "content": [{
                "type": "text",
                "text": err
            }],
            "isError": true
        })),
    }
}

/// Handles a single MCP JSON-RPC 2.0 request.
/// Returns `None` for notifications that expect no JSON-RPC response body.
pub fn handle_mcp_jsonrpc(
    conn: &Connection,
    app: Option<&AppHandle>,
    req: &JsonRpcRequest,
) -> Option<JsonRpcResponse> {
    match req.method.as_str() {
        "initialize" => Some(JsonRpcResponse::ok(
            req.id.clone(),
            json!({
                "protocolVersion": MCP_PROTOCOL_VERSION,
                "capabilities": {
                    "tools": { "listChanged": false }
                },
                "serverInfo": {
                    "name": "FocusHUD",
                    "version": env!("CARGO_PKG_VERSION")
                }
            }),
        )),
        "notifications/initialized" | "notifications/cancelled" => None,
        "ping" => Some(JsonRpcResponse::ok(req.id.clone(), json!({}))),
        "tools/list" => {
            let tools = get_mcp_server_tools();
            Some(JsonRpcResponse::ok(
                req.id.clone(),
                json!({ "tools": tools }),
            ))
        }
        "tools/call" => {
            let params = req.params.as_ref().cloned().unwrap_or_else(|| json!({}));
            let Some(tool_name) = params.get("name").and_then(|v| v.as_str()) else {
                return Some(JsonRpcResponse::err(
                    req.id.clone(),
                    -32602,
                    "Missing required parameter 'name' in tools/call",
                ));
            };
            let arguments = params
                .get("arguments")
                .cloned()
                .unwrap_or_else(|| json!({}));
            match execute_mcp_server_tool(conn, app, tool_name, &arguments) {
                Ok(result) => Some(JsonRpcResponse::ok(req.id.clone(), result)),
                Err(msg) => Some(JsonRpcResponse::err(req.id.clone(), -32602, msg)),
            }
        }
        _ => {
            if req.id.is_none() {
                None
            } else {
                Some(JsonRpcResponse::err(
                    req.id.clone(),
                    -32601,
                    format!("Method not found: {}", req.method),
                ))
            }
        }
    }
}
