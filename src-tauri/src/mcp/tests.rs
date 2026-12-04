use crate::ai::streaming::{convert_tools, convert_tools_anthropic, convert_tools_gemini};
use crate::db::migrations::run_migrations;
use crate::mcp::client::{McpClientManager, format_mcp_call_result, translate_mcp_tool_to_llm};
use crate::mcp::server::{DbProvider, McpServerRuntime};
use crate::mcp::server_tools::{get_mcp_server_tools, handle_mcp_jsonrpc};
use crate::mcp::types::{
    JsonRpcRequest, McpClientServerConfig, McpServerConfig, McpToolSchema, is_mcp_tool_name,
    qualify_mcp_tool_name,
};
use rusqlite::Connection;
use serde_json::{Value, json};
use std::collections::HashMap;
use std::sync::Arc;

fn setup_memory_db() -> Connection {
    let mut conn = Connection::open_in_memory().unwrap();
    run_migrations(&mut conn).unwrap();
    conn
}

#[test]
fn test_mcp_server_tools_catalog_contains_all_required_tools() {
    let tools = get_mcp_server_tools();
    let names: Vec<&str> = tools.iter().map(|t| t.name.as_str()).collect();
    for required in [
        "focus_get_diagnostics",
        "focus_get_workspace_summary",
        "focus_get_tasks",
        "focus_create_task",
        "focus_update_task",
        "focus_get_goals",
        "focus_create_goal",
        "focus_get_pomodoro_state",
        "focus_control_timer",
        "focus_get_calendar_events",
        "focus_create_calendar_event",
    ] {
        assert!(
            names.contains(&required),
            "Missing required MCP tool: {required}"
        );
    }
}

#[test]
fn test_handle_mcp_jsonrpc_initialize_and_tools_list() {
    let conn = setup_memory_db();
    let init_req = JsonRpcRequest {
        jsonrpc: "2.0".to_string(),
        id: Some(json!(1)),
        method: "initialize".to_string(),
        params: Some(json!({})),
    };
    let resp = handle_mcp_jsonrpc(&conn, None, &init_req).unwrap();
    assert!(resp.error.is_none());
    let res = resp.result.unwrap();
    assert_eq!(res["serverInfo"]["name"], "FocusHUD");

    let list_req = JsonRpcRequest {
        jsonrpc: "2.0".to_string(),
        id: Some(json!(2)),
        method: "tools/list".to_string(),
        params: None,
    };
    let list_resp = handle_mcp_jsonrpc(&conn, None, &list_req).unwrap();
    let tools = list_resp.result.unwrap()["tools"].as_array().unwrap().len();
    assert_eq!(tools, 11);

    // Notification returns None
    let notif = JsonRpcRequest {
        jsonrpc: "2.0".to_string(),
        id: None,
        method: "notifications/initialized".to_string(),
        params: None,
    };
    assert!(handle_mcp_jsonrpc(&conn, None, &notif).is_none());
}

#[test]
fn test_handle_mcp_jsonrpc_core_tool_calls() {
    let conn = setup_memory_db();

    // 1. Create task
    let create_task_req = JsonRpcRequest {
        jsonrpc: "2.0".to_string(),
        id: Some(json!(1)),
        method: "tools/call".to_string(),
        params: Some(json!({
            "name": "focus_create_task",
            "arguments": { "title": "MCP Created Task", "priority": 1 }
        })),
    };
    let resp = handle_mcp_jsonrpc(&conn, None, &create_task_req).unwrap();
    let text = resp.result.unwrap()["content"][0]["text"]
        .as_str()
        .unwrap()
        .to_string();
    let parsed: Value = serde_json::from_str(&text).unwrap();
    assert_eq!(parsed["status"], "success");
    let task_id = parsed["taskId"].as_str().unwrap().to_string();

    // 2. Update task
    let update_req = JsonRpcRequest {
        jsonrpc: "2.0".to_string(),
        id: Some(json!(2)),
        method: "tools/call".to_string(),
        params: Some(json!({
            "name": "focus_update_task",
            "arguments": { "id": task_id, "status": "in_progress" }
        })),
    };
    let upd_resp = handle_mcp_jsonrpc(&conn, None, &update_req).unwrap();
    assert_eq!(upd_resp.result.unwrap()["isError"], false);

    // 3. Create goal & fetch goals
    let create_goal_req = JsonRpcRequest {
        jsonrpc: "2.0".to_string(),
        id: Some(json!(3)),
        method: "tools/call".to_string(),
        params: Some(json!({
            "name": "focus_create_goal",
            "arguments": { "title": "Ship Native MCP" }
        })),
    };
    assert_eq!(
        handle_mcp_jsonrpc(&conn, None, &create_goal_req)
            .unwrap()
            .result
            .unwrap()["isError"],
        false
    );

    // 4. Create calendar event & fetch events
    let create_ev_req = JsonRpcRequest {
        jsonrpc: "2.0".to_string(),
        id: Some(json!(4)),
        method: "tools/call".to_string(),
        params: Some(json!({
            "name": "focus_create_calendar_event",
            "arguments": {
                "title": "MCP Architecture Review",
                "date": "2026-12-10",
                "startTime": "10:00",
                "endTime": "11:00"
            }
        })),
    };
    assert_eq!(
        handle_mcp_jsonrpc(&conn, None, &create_ev_req)
            .unwrap()
            .result
            .unwrap()["isError"],
        false
    );

    // 5. Diagnostics, workspace summary, pomodoro state & timer control
    for (tool_name, args) in [
        ("focus_get_diagnostics", json!({})),
        ("focus_get_workspace_summary", json!({})),
        ("focus_get_tasks", json!({ "status": "all" })),
        ("focus_get_goals", json!({ "status": "all" })),
        ("focus_get_pomodoro_state", json!({})),
        ("focus_control_timer", json!({ "action": "start" })),
        ("focus_get_calendar_events", json!({})),
    ] {
        let req = JsonRpcRequest {
            jsonrpc: "2.0".to_string(),
            id: Some(json!(10)),
            method: "tools/call".to_string(),
            params: Some(json!({ "name": tool_name, "arguments": args })),
        };
        let r = handle_mcp_jsonrpc(&conn, None, &req).unwrap();
        assert!(r.error.is_none(), "Tool {tool_name} returned RPC error");
        assert_eq!(
            r.result.unwrap()["isError"],
            false,
            "Tool {tool_name} failed"
        );
    }
}

#[test]
fn test_tool_name_qualification_and_provider_translation() {
    let qualified = qualify_mcp_tool_name("github-mcp", "create_issue");
    assert_eq!(qualified, "mcp__github-mcp__create_issue");
    assert!(is_mcp_tool_name(&qualified));
    assert!(!is_mcp_tool_name("get_tasks"));

    let server_cfg = McpClientServerConfig {
        id: "fs".to_string(),
        name: "Filesystem".to_string(),
        enabled: true,
        transport: "stdio".to_string(),
        command: Some("npx".to_string()),
        args: vec![],
        env: HashMap::new(),
        url: None,
        bearer_token: None,
    };
    let schema = McpToolSchema {
        name: "read_file".to_string(),
        description: Some("Reads a file".to_string()),
        input_schema: json!({
            "type": "object",
            "properties": { "path": { "type": "string" } },
            "required": ["path"]
        }),
    };

    let tool_def = translate_mcp_tool_to_llm(&server_cfg, &schema);
    assert_eq!(tool_def.name, "mcp__fs__read_file");
    assert!(tool_def.description.contains("[MCP: Filesystem]"));

    // Verify translation to all 4 provider formats (OpenAI/Ollama, Anthropic, Gemini)
    let openai_tools = convert_tools(&[tool_def.clone()]);
    assert_eq!(openai_tools[0]["function"]["name"], "mcp__fs__read_file");

    let anthropic_tools = convert_tools_anthropic(&[tool_def.clone()]);
    assert_eq!(anthropic_tools[0]["name"], "mcp__fs__read_file");
    assert_eq!(anthropic_tools[0]["input_schema"]["type"], "object");

    let gemini_tools = convert_tools_gemini(&[tool_def]);
    assert_eq!(
        gemini_tools[0]["functionDeclarations"][0]["name"],
        "mcp__fs__read_file"
    );

    let formatted = format_mcp_call_result(&json!({
        "content": [{ "type": "text", "text": "hello world" }],
        "isError": false
    }));
    assert_eq!(formatted, "hello world");
}

#[tokio::test]
async fn test_loopback_mcp_server_auth_and_client_roundtrip() {
    let db_path = std::env::temp_dir().join(format!("focushud_mcp_test_{}.db", std::process::id()));
    let _ = std::fs::remove_file(&db_path);
    {
        let mut conn = Connection::open(&db_path).unwrap();
        run_migrations(&mut conn).unwrap();
    }

    let db_path_clone = db_path.clone();
    let provider: DbProvider = Arc::new(move || {
        Connection::open(&db_path_clone).map_err(|e| format!("Failed opening test db: {e}"))
    });

    let runtime = McpServerRuntime::new();
    let status = runtime
        .start_with_provider(
            McpServerConfig {
                enabled: true,
                port: 0, // Ephemeral loopback port
                bearer_token: Some("secret-hud-token".to_string()),
            },
            provider,
            None,
        )
        .await
        .unwrap();

    assert!(status.running);
    assert!(status.auth_enabled);
    assert!(status.endpoint_url.starts_with("http://127.0.0.1:"));

    // 1. Unauthorized request must fail with 401
    let http = reqwest::Client::new();
    let unauth = http
        .post(&status.endpoint_url)
        .json(&json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/list" }))
        .send()
        .await
        .unwrap();
    assert_eq!(unauth.status().as_u16(), 401);

    // 2. End-to-end McpClientManager connecting to our loopback MCP Server (Streamable HTTP)
    let client_mgr = McpClientManager::new();
    let remote_cfg = McpClientServerConfig {
        id: "local_hud".to_string(),
        name: "Local FocusHUD".to_string(),
        enabled: true,
        transport: "sse".to_string(),
        command: None,
        args: vec![],
        env: HashMap::new(),
        url: Some(status.endpoint_url.clone()),
        bearer_token: Some("secret-hud-token".to_string()),
    };
    client_mgr.set_configs(vec![remote_cfg.clone()]);

    let discovered = client_mgr.connect_and_discover(&remote_cfg).await;
    assert!(
        discovered.connected,
        "Expected connection success: {:?}",
        discovered.last_error
    );
    assert_eq!(discovered.tools.len(), 11);

    let llm_tools = client_mgr.list_llm_tools();
    assert!(
        llm_tools
            .iter()
            .any(|t| t.name == "mcp__local_hud__focus_create_task")
    );

    let call_out = client_mgr
        .call_remote_tool(
            "mcp__local_hud__focus_create_task",
            r#"{"title": "Roundtrip MCP Task", "priority": 2}"#,
        )
        .await
        .unwrap();
    assert!(call_out.contains("success"));

    // 3. Also test Legacy SSE endpoint discovery & call
    let sse_cfg = McpClientServerConfig {
        id: "local_sse".to_string(),
        name: "Local SSE".to_string(),
        enabled: true,
        transport: "sse".to_string(),
        command: None,
        args: vec![],
        env: HashMap::new(),
        url: Some(status.sse_url.clone()),
        bearer_token: Some("secret-hud-token".to_string()),
    };
    let sse_discovered = client_mgr.connect_and_discover(&sse_cfg).await;
    assert!(
        sse_discovered.connected,
        "SSE failed: {:?}",
        sse_discovered.last_error
    );
    assert_eq!(sse_discovered.tools.len(), 11);

    runtime.stop();
    let _ = std::fs::remove_file(&db_path);
}
