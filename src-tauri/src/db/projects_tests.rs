use super::*;
use crate::db::models::{Goal, Note, Project, Task};
use crate::db::queries;
use rusqlite::Connection;

#[test]
fn test_migration_v5_to_v6_migrates_action_plans_and_drops_table() {
    let mut conn = Connection::open_in_memory().expect("failed to open memory db");
    conn.execute_batch(
        r#"
        PRAGMA foreign_keys = ON;
        CREATE TABLE goals (
            id TEXT PRIMARY KEY,
            parent_id TEXT REFERENCES goals(id) ON DELETE CASCADE,
            title TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'active',
            target_date TEXT,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        );
        CREATE TABLE tasks (
            id TEXT PRIMARY KEY,
            parent_id TEXT REFERENCES tasks(id) ON DELETE CASCADE,
            goal_id TEXT REFERENCES goals(id) ON DELETE SET NULL,
            title TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'todo',
            priority INTEGER NOT NULL DEFAULT 3,
            due_date TEXT,
            estimated_minutes INTEGER,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        );
        CREATE TABLE action_plans (
            id TEXT PRIMARY KEY,
            parent_id TEXT REFERENCES action_plans(id) ON DELETE CASCADE,
            goal_id TEXT REFERENCES goals(id) ON DELETE SET NULL,
            task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
            title TEXT NOT NULL,
            content TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'draft',
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        );
        CREATE TABLE notes (
            id TEXT PRIMARY KEY,
            parent_id TEXT REFERENCES notes(id) ON DELETE CASCADE,
            goal_id TEXT REFERENCES goals(id) ON DELETE SET NULL,
            task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
            action_plan_id TEXT REFERENCES action_plans(id) ON DELETE SET NULL,
            title TEXT NOT NULL DEFAULT '',
            content TEXT NOT NULL DEFAULT '',
            is_pinned INTEGER NOT NULL DEFAULT 0,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            calendar_event_id TEXT,
            file_path TEXT,
            relative_path TEXT
        );
        INSERT INTO action_plans (id, parent_id, title, content, status, sort_order, created_at, updated_at)
        VALUES ('ap_root_1', NULL, 'Launch FocusHUD v3', 'Core roadmap', 'draft', 0, 1000, 1000);
        INSERT INTO action_plans (id, parent_id, title, content, status, sort_order, created_at, updated_at)
        VALUES ('ap_child_1', 'ap_root_1', 'Sub step', '', 'completed', 1, 1001, 1001);
        INSERT INTO action_plans (id, parent_id, title, content, status, sort_order, created_at, updated_at)
        VALUES ('ap_root_2', NULL, 'Launch FocusHUD v3', 'Duplicate title', 'completed', 2, 1002, 1002);
        INSERT INTO notes (id, action_plan_id, title, content, created_at, updated_at)
        VALUES ('note_1', 'ap_root_1', 'Linked Note', 'Details', 1005, 1005);
        PRAGMA user_version = 5;
        "#,
    )
    .unwrap();

    migrations::run_migrations(&mut conn).unwrap();

    let version: i32 = conn
        .query_row("PRAGMA user_version;", [], |row| row.get(0))
        .unwrap();
    assert_eq!(version, 6);

    // action_plans table must be dropped
    let ap_table_count: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='action_plans';",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(ap_table_count, 0);

    // Root action plans migrated to projects with unique slugs
    let projects = queries::get_all_projects(&conn).unwrap();
    assert_eq!(projects.len(), 2);
    let p1 = projects.iter().find(|p| p.id == "ap_root_1").unwrap();
    assert_eq!(p1.name, "Launch FocusHUD v3");
    assert_eq!(p1.slug, "launch-focushud-v3");
    assert_eq!(p1.status, "active");
    assert_eq!(p1.note_count, 1);

    let p2 = projects.iter().find(|p| p.id == "ap_root_2").unwrap();
    assert_eq!(p2.slug, "launch-focushud-v3-2");
    assert_eq!(p2.status, "completed");

    // Note remapped from action_plan_id to project_id
    let notes = queries::get_all_notes(&conn).unwrap();
    assert_eq!(notes.len(), 1);
    assert_eq!(notes[0].project_id, Some("ap_root_1".into()));
}

#[test]
fn test_project_crud_counts_and_fk_set_null() {
    let conn = init_memory_db().expect("init memory db failed");

    let slug1 = queries::generate_unique_slug(&conn, "Cyber Deck OS!", None).unwrap();
    assert_eq!(slug1, "cyber-deck-os");

    let proj = Project {
        id: "proj_alpha".into(),
        name: "Cyber Deck OS!".into(),
        slug: slug1,
        description: "Next-gen HUD".into(),
        folder_path: "".into(),
        status: "active".into(),
        color: Some("#00e5ff".into()),
        created_at: 100,
        updated_at: 100,
        task_count: 0,
        goal_count: 0,
        note_count: 0,
        artifact_count: 0,
    };
    queries::insert_project(&conn, &proj).unwrap();

    let slug2 = queries::generate_unique_slug(&conn, "Cyber Deck OS!", None).unwrap();
    assert_eq!(slug2, "cyber-deck-os-2");

    // Link a goal, task, and note to the project
    queries::upsert_goal(
        &conn,
        &Goal {
            id: "g_p1".into(),
            parent_id: None,
            project_id: Some("proj_alpha".into()),
            title: "Ship Alpha".into(),
            description: "".into(),
            status: "active".into(),
            target_date: None,
            sort_order: 0,
            created_at: 101,
            updated_at: 101,
        },
    )
    .unwrap();

    queries::upsert_task(
        &conn,
        &Task {
            id: "t_p1".into(),
            parent_id: None,
            goal_id: Some("g_p1".into()),
            project_id: Some("proj_alpha".into()),
            title: "Wire Backend".into(),
            description: "".into(),
            status: "todo".into(),
            priority: 2,
            due_date: None,
            estimated_minutes: None,
            sort_order: 0,
            created_at: 102,
            updated_at: 102,
        },
    )
    .unwrap();

    queries::upsert_note(
        &conn,
        &Note {
            id: "n_p1".into(),
            parent_id: None,
            goal_id: None,
            task_id: None,
            project_id: Some("proj_alpha".into()),
            calendar_event_id: None,
            title: "Project Spec".into(),
            content: "Specs".into(),
            is_pinned: false,
            sort_order: 0,
            created_at: 103,
            updated_at: 103,
            file_path: None,
            relative_path: None,
        },
    )
    .unwrap();

    let fetched = queries::get_project_by_id(&conn, "proj_alpha")
        .unwrap()
        .unwrap();
    assert_eq!(fetched.task_count, 1);
    assert_eq!(fetched.goal_count, 1);
    assert_eq!(fetched.note_count, 1);

    // Update project status & description
    let mut updated = fetched.clone();
    updated.status = "completed".into();
    updated.description = "Shipped!".into();
    queries::update_project(&conn, &updated).unwrap();

    let fetched_after = queries::get_project_by_id(&conn, "proj_alpha")
        .unwrap()
        .unwrap();
    assert_eq!(fetched_after.status, "completed");
    assert_eq!(fetched_after.description, "Shipped!");

    // Deleting project sets project_id = NULL on linked tasks, goals, notes
    queries::delete_project(&conn, "proj_alpha").unwrap();
    assert!(
        queries::get_project_by_id(&conn, "proj_alpha")
            .unwrap()
            .is_none()
    );
    assert_eq!(queries::get_all_goals(&conn).unwrap()[0].project_id, None);
    assert_eq!(queries::get_all_tasks(&conn).unwrap()[0].project_id, None);
    assert_eq!(queries::get_all_notes(&conn).unwrap()[0].project_id, None);
}
