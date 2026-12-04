use super::common::current_timestamp_ms;
use crate::db::models::Project;
use rusqlite::{Connection, OptionalExtension, Result, params};
use std::path::Path;

pub fn slugify_project_name(name: &str) -> String {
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

pub fn generate_unique_slug(
    conn: &Connection,
    name: &str,
    exclude_id: Option<&str>,
) -> Result<String> {
    let base = slugify_project_name(name);
    let mut candidate = base.clone();
    let mut suffix = 2u32;

    loop {
        let count: i64 = match exclude_id {
            Some(id) => conn.query_row(
                "SELECT COUNT(*) FROM projects WHERE slug = ?1 AND id != ?2",
                params![candidate, id],
                |row| row.get(0),
            )?,
            None => conn.query_row(
                "SELECT COUNT(*) FROM projects WHERE slug = ?1",
                params![candidate],
                |row| row.get(0),
            )?,
        };

        if count == 0 {
            return Ok(candidate);
        }
        candidate = format!("{base}-{suffix}");
        suffix += 1;
    }
}

pub fn count_artifacts_in_dir(folder_path: &str) -> i64 {
    if folder_path.trim().is_empty() {
        return 0;
    }
    let artifacts_dir = Path::new(folder_path).join("artifacts");
    let entries = match std::fs::read_dir(&artifacts_dir) {
        Ok(entries) => entries,
        Err(_) => return 0,
    };

    entries
        .filter_map(|e| e.ok())
        .filter(|e| {
            let name = e.file_name().to_string_lossy().to_string();
            !name.starts_with('.') && e.path().is_file()
        })
        .count() as i64
}

fn map_project_row(row: &rusqlite::Row<'_>) -> Result<Project> {
    let folder_path: String = row.get(4)?;
    let artifact_count = count_artifacts_in_dir(&folder_path);
    Ok(Project {
        id: row.get(0)?,
        name: row.get(1)?,
        slug: row.get(2)?,
        description: row.get(3)?,
        folder_path,
        status: row.get(5)?,
        color: row.get(6)?,
        created_at: row.get(7)?,
        updated_at: row.get(8)?,
        task_count: row.get(9)?,
        goal_count: row.get(10)?,
        note_count: row.get(11)?,
        artifact_count,
    })
}

const PROJECT_SELECT_SQL: &str = "
    SELECT
        p.id,
        p.name,
        p.slug,
        p.description,
        p.folder_path,
        p.status,
        p.color,
        p.created_at,
        p.updated_at,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS task_count,
        (SELECT COUNT(*) FROM goals g WHERE g.project_id = p.id) AS goal_count,
        (SELECT COUNT(*) FROM notes n WHERE n.project_id = p.id) AS note_count
    FROM projects p
";

pub fn get_all_projects(conn: &Connection) -> Result<Vec<Project>> {
    let sql = format!(
        "{PROJECT_SELECT_SQL}
         ORDER BY
            CASE p.status
                WHEN 'active' THEN 0
                WHEN 'completed' THEN 1
                ELSE 2
            END,
            p.updated_at DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], map_project_row)?;

    let mut projects = Vec::new();
    for r in rows {
        projects.push(r?);
    }
    Ok(projects)
}

pub fn get_project_by_id(conn: &Connection, id: &str) -> Result<Option<Project>> {
    let sql = format!("{PROJECT_SELECT_SQL} WHERE p.id = ?1");
    conn.query_row(&sql, params![id], map_project_row)
        .optional()
}

pub fn insert_project(conn: &Connection, project: &Project) -> Result<()> {
    let now = current_timestamp_ms();
    let created_at = if project.created_at > 0 {
        project.created_at
    } else {
        now
    };
    let updated_at = if project.updated_at > 0 {
        project.updated_at
    } else {
        now
    };

    conn.execute(
        "INSERT INTO projects (id, name, slug, description, folder_path, status, color, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            project.id,
            project.name,
            project.slug,
            project.description,
            project.folder_path,
            project.status,
            project.color,
            created_at,
            updated_at,
        ],
    )?;
    Ok(())
}

pub fn update_project(conn: &Connection, project: &Project) -> Result<()> {
    let updated_at = current_timestamp_ms();
    conn.execute(
        "UPDATE projects
         SET name = ?2,
             slug = ?3,
             description = ?4,
             folder_path = ?5,
             status = ?6,
             color = ?7,
             updated_at = ?8
         WHERE id = ?1",
        params![
            project.id,
            project.name,
            project.slug,
            project.description,
            project.folder_path,
            project.status,
            project.color,
            updated_at,
        ],
    )?;
    Ok(())
}

pub fn delete_project(conn: &Connection, id: &str) -> Result<Option<String>> {
    let folder_path: Option<String> = conn
        .query_row(
            "SELECT folder_path FROM projects WHERE id = ?1",
            params![id],
            |row| row.get(0),
        )
        .optional()?;

    conn.execute("DELETE FROM projects WHERE id = ?1", params![id])?;
    Ok(folder_path)
}
