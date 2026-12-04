use crate::ai::models::{StreamChunkEvent, ToolCallPayload, ToolDefinition};
use serde_json::{Value, json};
use std::collections::{BTreeMap, HashSet};
use std::sync::{LazyLock, Mutex};
use tauri::{AppHandle, Emitter};

static CANCELLED_SESSIONS: LazyLock<Mutex<HashSet<String>>> =
    LazyLock::new(|| Mutex::new(HashSet::new()));

pub fn cancel_stream(session_id: &str) {
    if let Ok(mut set) = CANCELLED_SESSIONS.lock() {
        set.insert(session_id.to_string());
    }
}

pub fn is_stream_cancelled(session_id: &str) -> bool {
    if let Ok(set) = CANCELLED_SESSIONS.lock() {
        set.contains(session_id)
    } else {
        false
    }
}

pub fn clear_cancelled_stream(session_id: &str) {
    if let Ok(mut set) = CANCELLED_SESSIONS.lock() {
        set.remove(session_id);
    }
}

#[derive(Default)]
pub struct PendingTool {
    pub id: String,
    pub name: String,
    pub arguments: String,
}

pub fn convert_tools(tools: &[ToolDefinition]) -> Vec<Value> {
    tools
        .iter()
        .map(|t| {
            json!({
                "type": "function",
                "function": {
                    "name": t.name,
                    "description": t.description,
                    "parameters": t.parameters
                }
            })
        })
        .collect()
}

/// Translates ToolDefinitions into Anthropic Messages API tool schema (`input_schema`).
pub fn convert_tools_anthropic(tools: &[ToolDefinition]) -> Vec<Value> {
    tools
        .iter()
        .map(|t| {
            let input_schema = if t.parameters.is_object() {
                t.parameters.clone()
            } else {
                json!({ "type": "object", "properties": {} })
            };
            json!({
                "name": t.name,
                "description": t.description,
                "input_schema": input_schema
            })
        })
        .collect()
}

/// Translates ToolDefinitions into Google Gemini `functionDeclarations` schema.
pub fn convert_tools_gemini(tools: &[ToolDefinition]) -> Vec<Value> {
    let declarations: Vec<Value> = tools
        .iter()
        .map(|t| {
            let mut decl = json!({
                "name": t.name,
                "description": t.description,
            });
            if t.parameters.is_object() {
                decl["parameters"] = t.parameters.clone();
            }
            decl
        })
        .collect();
    vec![json!({ "functionDeclarations": declarations })]
}

pub fn convert_message_param_to_json(msg: &crate::ai::models::ChatMessageParam) -> Value {
    let mut obj = json!({
        "role": msg.role,
    });
    if let Some(c) = &msg.content {
        obj["content"] = json!(c);
    } else {
        obj["content"] = Value::Null;
    }
    if let Some(tcs) = &msg.tool_calls {
        obj["tool_calls"] = json!(tcs);
    }
    if let Some(tcid) = &msg.tool_call_id {
        obj["tool_call_id"] = json!(tcid);
    }
    if let Some(n) = &msg.name {
        obj["name"] = json!(n);
    }
    obj
}

pub fn flush_pending_tools(
    app: &AppHandle,
    session_id: &str,
    pending: &mut BTreeMap<usize, PendingTool>,
) {
    for (idx, tool) in pending.iter() {
        let name = tool.name.trim();
        if !name.is_empty() {
            let call_id = if tool.id.is_empty() {
                format!("tc_{idx}")
            } else {
                tool.id.clone()
            };
            let args = if tool.arguments.trim().is_empty() {
                "{}".to_string()
            } else {
                tool.arguments.clone()
            };
            emit_tool_call(app, session_id, &call_id, name, &args);
        }
    }
    pending.clear();
}

pub fn emit_chunk(
    app: &AppHandle,
    s: &str,
    chunk_type: &str,
    delta: &str,
    tc: Option<ToolCallPayload>,
) {
    let _ = app.emit(
        "ai:stream-chunk",
        StreamChunkEvent {
            session_id: s.to_string(),
            chunk_type: chunk_type.to_string(),
            delta: delta.to_string(),
            tool_call: tc,
        },
    );
}

pub fn emit_text(app: &AppHandle, s: &str, delta: &str) {
    emit_chunk(app, s, "text", delta, None);
}

pub fn emit_tool_call(app: &AppHandle, s: &str, id: &str, name: &str, args: &str) {
    emit_chunk(
        app,
        s,
        "tool_call",
        "",
        Some(ToolCallPayload {
            id: id.to_string(),
            name: name.to_string(),
            arguments: args.to_string(),
        }),
    );
}

pub fn emit_done(app: &AppHandle, s: &str) {
    emit_chunk(app, s, "done", "", None);
}

pub fn emit_error(app: &AppHandle, s: &str, err: &str) {
    emit_chunk(app, s, "error", err, None);
}

/// Processes a single parsed Anthropic SSE JSON event. Returns `true` on `message_stop`.
pub fn process_anthropic_event(
    app: &AppHandle,
    session_id: &str,
    v: &Value,
    pending_tools: &mut BTreeMap<usize, PendingTool>,
) -> bool {
    let ev_type = v["type"].as_str().unwrap_or("");
    if ev_type == "content_block_start" && v["content_block"]["type"] == "tool_use" {
        let block_idx = v["index"].as_u64().unwrap_or(0) as usize;
        let entry = pending_tools.entry(block_idx).or_default();
        entry.id = v["content_block"]["id"].as_str().unwrap_or("").to_string();
        entry.name = v["content_block"]["name"]
            .as_str()
            .unwrap_or("")
            .to_string();
    } else if ev_type == "content_block_delta" {
        if let Some(text) = v["delta"]["text"].as_str() {
            emit_text(app, session_id, text);
        } else if let Some(pj) = v["delta"]["partial_json"].as_str() {
            let block_idx = v["index"].as_u64().unwrap_or(0) as usize;
            pending_tools
                .entry(block_idx)
                .or_default()
                .arguments
                .push_str(pj);
        }
    } else if ev_type == "message_stop" {
        flush_pending_tools(app, session_id, pending_tools);
        emit_done(app, session_id);
        return true;
    }
    false
}

/// Processes Gemini response parts, emitting both text deltas and `functionCall` tool calls.
pub fn process_gemini_parts(app: &AppHandle, session_id: &str, parts: &[Value]) {
    for (part_idx, part) in parts.iter().enumerate() {
        if let Some(text) = part["text"].as_str() {
            emit_text(app, session_id, text);
        }
        if let Some(fc) = part["functionCall"].as_object() {
            let name = fc.get("name").and_then(|n| n.as_str()).unwrap_or("");
            let args = fc
                .get("args")
                .map(|a| a.to_string())
                .unwrap_or_else(|| "{}".to_string());
            if !name.is_empty() {
                emit_tool_call(app, session_id, &format!("gem_{part_idx}"), name, &args);
            }
        }
    }
}
