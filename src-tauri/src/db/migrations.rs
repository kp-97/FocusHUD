use rusqlite::{Connection, Result};

pub fn run_migrations(conn: &mut Connection) -> Result<()> {
    conn.execute_batch("PRAGMA foreign_keys = ON;")?;

    let version: i32 = conn.query_row("PRAGMA user_version;", [], |row| row.get(0))?;

    if version < 1 {
        apply_migration_v1(conn)?;
    }

    if version < 2 {
        apply_migration_v2(conn)?;
    }

    if version < 3 {
        apply_migration_v3(conn)?;
    }

    if version < 4 {
        apply_migration_v4(conn)?;
    }

    if version < 5 {
        apply_migration_v5(conn)?;
    }

    if version < 6 {
        apply_migration_v6(conn)?;
    }

    Ok(())
}

fn apply_migration_v1(conn: &mut Connection) -> Result<()> {
    let tx = conn.transaction()?;

    tx.execute_batch(
        r#"
        -- 1. Goals (Infinitely Nested via parent_id)
        CREATE TABLE IF NOT EXISTS goals (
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

        -- 2. Tasks (Infinitely Nested, Optional goal_id)
        CREATE TABLE IF NOT EXISTS tasks (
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

        -- 3. Action Plans (Infinitely Nested, Optional goal_id / task_id)
        CREATE TABLE IF NOT EXISTS action_plans (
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

        -- 4. Notes (Infinitely Nested, Optional goal_id / task_id / action_plan_id)
        CREATE TABLE IF NOT EXISTS notes (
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
            updated_at INTEGER NOT NULL
        );

        -- Indexes
        CREATE INDEX IF NOT EXISTS idx_goals_parent ON goals(parent_id);
        CREATE INDEX IF NOT EXISTS idx_tasks_parent ON tasks(parent_id);
        CREATE INDEX IF NOT EXISTS idx_tasks_goal ON tasks(goal_id);
        CREATE INDEX IF NOT EXISTS idx_plans_parent ON action_plans(parent_id);
        CREATE INDEX IF NOT EXISTS idx_plans_goal ON action_plans(goal_id);
        CREATE INDEX IF NOT EXISTS idx_plans_task ON action_plans(task_id);
        CREATE INDEX IF NOT EXISTS idx_notes_parent ON notes(parent_id);
        CREATE INDEX IF NOT EXISTS idx_notes_goal ON notes(goal_id);
        CREATE INDEX IF NOT EXISTS idx_notes_task ON notes(task_id);
        CREATE INDEX IF NOT EXISTS idx_notes_action_plan ON notes(action_plan_id);
        CREATE INDEX IF NOT EXISTS idx_notes_pinned ON notes(is_pinned DESC, updated_at DESC);

        PRAGMA user_version = 1;
        "#,
    )?;

    tx.commit()?;
    Ok(())
}

fn apply_migration_v2(conn: &mut Connection) -> Result<()> {
    let tx = conn.transaction()?;

    tx.execute_batch(
        r#"
        -- 5. Calendar Events
        CREATE TABLE IF NOT EXISTS calendar_events (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            location TEXT NOT NULL DEFAULT '',
            date TEXT NOT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            is_all_day INTEGER NOT NULL DEFAULT 0,
            recurrence TEXT NOT NULL DEFAULT 'none',
            color TEXT NOT NULL DEFAULT '#00e5ff',
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_calendar_events_date ON calendar_events(date);

        -- Add calendar_event_id to notes table if not present
        ALTER TABLE notes ADD COLUMN calendar_event_id TEXT REFERENCES calendar_events(id) ON DELETE SET NULL;
        CREATE INDEX IF NOT EXISTS idx_notes_calendar_event ON notes(calendar_event_id);

        PRAGMA user_version = 2;
        "#,
    )?;

    tx.commit()?;
    Ok(())
}

fn apply_migration_v3(conn: &mut Connection) -> Result<()> {
    let has_recurrence: bool = {
        let mut stmt = conn.prepare("PRAGMA table_info(calendar_events);")?;
        let columns = stmt.query_map([], |row| row.get::<_, String>(1))?;
        let mut found = false;
        for col in columns {
            if col? == "recurrence" {
                found = true;
                break;
            }
        }
        found
    };

    let tx = conn.transaction()?;
    if !has_recurrence {
        tx.execute(
            "ALTER TABLE calendar_events ADD COLUMN recurrence TEXT NOT NULL DEFAULT 'none';",
            [],
        )?;
    }
    tx.execute("PRAGMA user_version = 3;", [])?;
    tx.commit()?;
    Ok(())
}

fn apply_migration_v4(conn: &mut Connection) -> Result<()> {
    let (has_notes_table, has_file_path): (bool, bool) = {
        let table_exists: bool = conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='notes';",
                [],
                |row| row.get::<_, i64>(0),
            )
            .map(|c| c > 0)
            .unwrap_or(false);

        if !table_exists {
            (false, false)
        } else {
            let mut stmt = conn.prepare("PRAGMA table_info(notes);")?;
            let columns = stmt.query_map([], |row| row.get::<_, String>(1))?;
            let mut found = false;
            for col in columns {
                if col? == "file_path" {
                    found = true;
                    break;
                }
            }
            (true, found)
        }
    };

    let tx = conn.transaction()?;
    if has_notes_table && !has_file_path {
        tx.execute("ALTER TABLE notes ADD COLUMN file_path TEXT;", [])?;
        tx.execute("ALTER TABLE notes ADD COLUMN relative_path TEXT;", [])?;
        tx.execute(
            "CREATE INDEX IF NOT EXISTS idx_notes_rel_path ON notes(relative_path);",
            [],
        )?;
    }

    tx.execute(
        "CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at INTEGER NOT NULL
        );",
        [],
    )?;
    tx.execute("PRAGMA user_version = 4;", [])?;

    tx.commit()?;
    Ok(())
}

fn apply_migration_v5(conn: &mut Connection) -> Result<()> {
    let tx = conn.transaction()?;

    tx.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS chat_sessions (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            provider TEXT NOT NULL,
            model TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS chat_messages (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
            role TEXT NOT NULL,
            content TEXT NOT NULL DEFAULT '',
            tool_calls TEXT,
            created_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_chat_messages_session ON chat_messages(session_id);
        "#,
    )?;

    tx.execute("PRAGMA user_version = 5;", [])?;
    tx.commit()?;
    Ok(())
}

fn table_exists(conn: &Connection, table_name: &str) -> Result<bool> {
    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name=?1;",
        [table_name],
        |row| row.get(0),
    )?;
    Ok(count > 0)
}

fn column_exists(conn: &Connection, table_name: &str, column_name: &str) -> Result<bool> {
    if !table_exists(conn, table_name)? {
        return Ok(false);
    }
    let pragma = format!("PRAGMA table_info({table_name});");
    let mut stmt = conn.prepare(&pragma)?;
    let columns = stmt.query_map([], |row| row.get::<_, String>(1))?;
    for col in columns {
        if col? == column_name {
            return Ok(true);
        }
    }
    Ok(false)
}

fn slugify_migration_name(name: &str) -> String {
    let mut slug = String::new();
    let mut last_dash = false;
    for ch in name.chars() {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch.to_ascii_lowercase());
            last_dash = false;
        } else if !last_dash && !slug.is_empty() {
            slug.push('-');
            last_dash = true;
        }
    }
    let trimmed = slug.trim_matches('-').to_string();
    if trimmed.is_empty() {
        "project".to_string()
    } else {
        trimmed
    }
}

fn apply_migration_v6(conn: &mut Connection) -> Result<()> {
    let has_goals = table_exists(conn, "goals")?;
    let goals_has_project_id = column_exists(conn, "goals", "project_id")?;
    let has_tasks = table_exists(conn, "tasks")?;
    let tasks_has_project_id = column_exists(conn, "tasks", "project_id")?;
    let has_notes = table_exists(conn, "notes")?;
    let notes_has_project_id = column_exists(conn, "notes", "project_id")?;
    let notes_has_action_plan_id = column_exists(conn, "notes", "action_plan_id")?;
    let has_action_plans = table_exists(conn, "action_plans")?;

    // Disable foreign keys outside transaction while rebuilding notes and dropping action_plans
    conn.execute_batch("PRAGMA foreign_keys = OFF;")?;

    let migration_result: Result<()> = (|| {
        let tx = conn.transaction()?;

        tx.execute_batch(
            r#"
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                slug TEXT UNIQUE NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                folder_path TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'active',
                color TEXT,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_projects_slug ON projects(slug);
            CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
            "#,
        )?;

        if has_goals && !goals_has_project_id {
            tx.execute(
                "ALTER TABLE goals ADD COLUMN project_id TEXT REFERENCES projects(id) ON DELETE SET NULL;",
                [],
            )?;
            tx.execute(
                "CREATE INDEX IF NOT EXISTS idx_goals_project ON goals(project_id);",
                [],
            )?;
        }

        if has_tasks && !tasks_has_project_id {
            tx.execute(
                "ALTER TABLE tasks ADD COLUMN project_id TEXT REFERENCES projects(id) ON DELETE SET NULL;",
                [],
            )?;
            tx.execute(
                "CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);",
                [],
            )?;
        }

        if has_action_plans {
            let mut legacy_plans: Vec<(String, String, String, String, i64, i64)> = Vec::new();
            {
                let mut stmt = tx.prepare(
                    "SELECT id, title, content, status, created_at, updated_at
                     FROM action_plans
                     WHERE parent_id IS NULL
                     ORDER BY sort_order ASC, created_at ASC",
                )?;
                let rows = stmt.query_map([], |row| {
                    Ok((
                        row.get(0)?,
                        row.get(1)?,
                        row.get(2)?,
                        row.get(3)?,
                        row.get(4)?,
                        row.get(5)?,
                    ))
                })?;
                for row in rows {
                    legacy_plans.push(row?);
                }
            }

            let mut used_slugs = std::collections::HashSet::<String>::new();
            for (id, title, content, status, created_at, updated_at) in legacy_plans {
                let base_slug = slugify_migration_name(&title);
                let mut slug = base_slug.clone();
                let mut suffix = 2;
                while used_slugs.contains(&slug) {
                    slug = format!("{base_slug}-{suffix}");
                    suffix += 1;
                }
                used_slugs.insert(slug.clone());

                let mapped_status = if status == "completed" {
                    "completed"
                } else {
                    "active"
                };

                tx.execute(
                    "INSERT OR IGNORE INTO projects (id, name, slug, description, folder_path, status, color, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, '', ?5, '#00e5ff', ?6, ?7)",
                    rusqlite::params![id, title, slug, content, mapped_status, created_at, updated_at],
                )?;
            }
        }

        if has_notes {
            if notes_has_action_plan_id {
                // Rebuild notes table to drop the deprecated action_plan_id FK and add project_id FK
                tx.execute_batch(
                    r#"
                    CREATE TABLE notes_new (
                        id TEXT PRIMARY KEY,
                        parent_id TEXT REFERENCES notes(id) ON DELETE CASCADE,
                        goal_id TEXT REFERENCES goals(id) ON DELETE SET NULL,
                        task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
                        project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
                        title TEXT NOT NULL DEFAULT '',
                        content TEXT NOT NULL DEFAULT '',
                        is_pinned INTEGER NOT NULL DEFAULT 0,
                        sort_order INTEGER NOT NULL DEFAULT 0,
                        created_at INTEGER NOT NULL,
                        updated_at INTEGER NOT NULL,
                        calendar_event_id TEXT REFERENCES calendar_events(id) ON DELETE SET NULL,
                        file_path TEXT,
                        relative_path TEXT
                    );

                    INSERT INTO notes_new (
                        id, parent_id, goal_id, task_id, project_id, title, content,
                        is_pinned, sort_order, created_at, updated_at,
                        calendar_event_id, file_path, relative_path
                    )
                    SELECT
                        id,
                        parent_id,
                        goal_id,
                        task_id,
                        CASE
                            WHEN action_plan_id IS NOT NULL AND action_plan_id IN (SELECT id FROM projects)
                            THEN action_plan_id
                            ELSE NULL
                        END,
                        title,
                        content,
                        is_pinned,
                        sort_order,
                        created_at,
                        updated_at,
                        calendar_event_id,
                        file_path,
                        relative_path
                    FROM notes;

                    DROP TABLE notes;
                    ALTER TABLE notes_new RENAME TO notes;

                    CREATE INDEX IF NOT EXISTS idx_notes_parent ON notes(parent_id);
                    CREATE INDEX IF NOT EXISTS idx_notes_goal ON notes(goal_id);
                    CREATE INDEX IF NOT EXISTS idx_notes_task ON notes(task_id);
                    CREATE INDEX IF NOT EXISTS idx_notes_project ON notes(project_id);
                    CREATE INDEX IF NOT EXISTS idx_notes_pinned ON notes(is_pinned DESC, updated_at DESC);
                    CREATE INDEX IF NOT EXISTS idx_notes_calendar_event ON notes(calendar_event_id);
                    CREATE INDEX IF NOT EXISTS idx_notes_rel_path ON notes(relative_path);
                    "#,
                )?;
            } else if !notes_has_project_id {
                tx.execute(
                    "ALTER TABLE notes ADD COLUMN project_id TEXT REFERENCES projects(id) ON DELETE SET NULL;",
                    [],
                )?;
                tx.execute(
                    "CREATE INDEX IF NOT EXISTS idx_notes_project ON notes(project_id);",
                    [],
                )?;
            }
        }

        if has_action_plans {
            tx.execute_batch(
                r#"
                DROP INDEX IF EXISTS idx_plans_parent;
                DROP INDEX IF EXISTS idx_plans_goal;
                DROP INDEX IF EXISTS idx_plans_task;
                DROP TABLE IF EXISTS action_plans;
                "#,
            )?;
        }

        tx.execute("PRAGMA user_version = 6;", [])?;
        tx.commit()?;
        Ok(())
    })();

    let _ = conn.execute_batch("PRAGMA foreign_keys = ON;");
    migration_result
}
