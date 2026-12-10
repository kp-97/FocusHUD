use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub name: String,
    pub slug: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub folder_path: String,
    #[serde(default = "default_project_status")]
    pub status: String,
    #[serde(default)]
    pub color: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
    #[serde(default)]
    pub task_count: i64,
    #[serde(default)]
    pub goal_count: i64,
    #[serde(default)]
    pub note_count: i64,
    #[serde(default)]
    pub artifact_count: i64,
}

fn default_project_status() -> String {
    "active".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Goal {
    pub id: String,
    pub parent_id: Option<String>,
    #[serde(default)]
    pub project_id: Option<String>,
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default = "default_goal_status")]
    pub status: String,
    pub target_date: Option<String>,
    #[serde(default)]
    pub sort_order: i32,
    pub created_at: i64,
    pub updated_at: i64,
}

fn default_goal_status() -> String {
    "active".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub parent_id: Option<String>,
    pub goal_id: Option<String>,
    #[serde(default)]
    pub project_id: Option<String>,
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default = "default_task_status")]
    pub status: String,
    #[serde(default = "default_task_priority")]
    pub priority: i32,
    pub due_date: Option<String>,
    pub estimated_minutes: Option<i32>,
    #[serde(default)]
    pub sort_order: i32,
    pub created_at: i64,
    pub updated_at: i64,
}

fn default_task_status() -> String {
    "todo".to_string()
}

fn default_task_priority() -> i32 {
    3
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub id: String,
    pub parent_id: Option<String>,
    pub goal_id: Option<String>,
    pub task_id: Option<String>,
    #[serde(default)]
    pub project_id: Option<String>,
    pub calendar_event_id: Option<String>,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub content: String,
    #[serde(default)]
    pub is_pinned: bool,
    #[serde(default)]
    pub sort_order: i32,
    pub created_at: i64,
    pub updated_at: i64,
    #[serde(default)]
    pub file_path: Option<String>,
    #[serde(default)]
    pub relative_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CalendarEvent {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub location: String,
    pub date: String,
    pub start_time: String,
    pub end_time: String,
    #[serde(default)]
    pub is_all_day: bool,
    #[serde(default)]
    pub recurrence: Option<String>,
    #[serde(default = "default_event_color")]
    pub color: String,
    pub created_at: i64,
    pub updated_at: i64,
}

fn default_event_color() -> String {
    "#00e5ff".to_string()
}

/// DTO for cross-dock real-time cache event broadcast
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DbChangePayload {
    pub entity: String, // "goals", "tasks", "projects", "notes"
    pub action: String, // "create", "update", "delete", "migrate"
    pub id: Option<String>,
}

/// DTOs for importing legacy v0.1.x localStorage data
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LegacyGoalNode {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub completed: bool,
    pub completed_at: Option<String>,
    pub parent_id: Option<String>,
    pub children: Option<Vec<LegacyGoalNode>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LegacyTaskItem {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub completed: bool,
    pub completed_at: Option<String>,
    pub goal_id: Option<String>,
    pub parent_id: Option<String>,
    pub status: Option<String>,
    pub subtasks: Option<Vec<LegacyTaskItem>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LegacyActionPlanNode {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub completed: bool,
    pub completed_at: Option<String>,
    pub parent_id: Option<String>,
    pub children: Option<Vec<LegacyActionPlanNode>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LegacyStorageData {
    pub goals: Option<Vec<LegacyGoalNode>>,
    pub tasks: Option<Vec<LegacyTaskItem>>,
    pub action_plans: Option<Vec<LegacyActionPlanNode>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ChatSession {
    pub id: String,
    pub title: String,
    pub provider: String,
    pub model: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ChatMessageDb {
    pub id: String,
    pub session_id: String,
    pub role: String,
    pub content: String,
    pub tool_calls: Option<String>,
    pub created_at: i64,
}
