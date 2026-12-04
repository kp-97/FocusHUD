use super::db::{emit_db_change, with_conn};
use crate::db::models::Project;
use crate::db::queries::common::current_timestamp_ms;
use crate::db::queries::{
    delete_project as db_delete_project, generate_unique_slug, get_all_projects, get_project_by_id,
    insert_project, update_project as db_update_project,
};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use tauri::Manager;
use tauri_plugin_opener::OpenerExt;

static PROJECT_ID_COUNTER: AtomicU64 = AtomicU64::new(1);

pub fn get_default_projects_dir(app_handle: &tauri::AppHandle) -> Result<PathBuf, String> {
    let app_dir = match app_handle.path().local_data_dir() {
        Ok(base) => base.join("FocusHUD"),
        Err(_) => app_handle
            .path()
            .app_local_data_dir()
            .map_err(|e| format!("Failed to resolve app data directory: {e}"))?,
    };
    let projects_dir = app_dir.join("projects");
    fs::create_dir_all(&projects_dir)
        .map_err(|e| format!("Failed to create projects root directory: {e}"))?;
    Ok(projects_dir)
}

pub fn provision_project_workspace(folder_path: &Path) -> Result<(), String> {
    fs::create_dir_all(folder_path)
        .map_err(|e| format!("Failed to create project directory: {e}"))?;
    fs::create_dir_all(folder_path.join("artifacts"))
        .map_err(|e| format!("Failed to create project artifacts directory: {e}"))?;
    fs::create_dir_all(folder_path.join("assets"))
        .map_err(|e| format!("Failed to create project assets directory: {e}"))?;
    Ok(())
}

pub fn remove_project_workspace(folder_path: &Path) -> Result<(), String> {
    if !folder_path.exists() {
        return Ok(());
    }
    if let Err(trash_err) = trash::delete(folder_path) {
        fs::remove_dir_all(folder_path).map_err(|io_err| {
            format!("Failed to delete project folder (trash: {trash_err}, fallback: {io_err})")
        })?;
    }
    Ok(())
}

fn normalize_project_status(status: &str) -> Result<String, String> {
    match status.trim().to_lowercase().as_str() {
        "active" => Ok("active".to_string()),
        "completed" => Ok("completed".to_string()),
        "archived" => Ok("archived".to_string()),
        other => Err(format!(
            "Invalid project status '{other}'. Must be 'active', 'completed', or 'archived'."
        )),
    }
}

#[tauri::command]
pub fn create_project(
    app: tauri::AppHandle,
    state: tauri::State<'_, crate::db::DbState>,
    name: String,
    description: Option<String>,
    custom_folder_path: Option<String>,
    color: Option<String>,
) -> Result<Project, String> {
    let trimmed_name = name.trim().to_string();
    if trimmed_name.is_empty() {
        return Err("Project name cannot be empty.".to_string());
    }

    let slug = with_conn(&state, |conn| {
        generate_unique_slug(conn, &trimmed_name, None)
    })?;

    let target_dir = match custom_folder_path
        .as_deref()
        .map(str::trim)
        .filter(|p| !p.is_empty())
    {
        Some(custom) => PathBuf::from(custom),
        None => get_default_projects_dir(&app)?.join(&slug),
    };

    provision_project_workspace(&target_dir)?;

    let now = current_timestamp_ms();
    let seq = PROJECT_ID_COUNTER.fetch_add(1, Ordering::Relaxed);
    let id = format!("proj_{now}_{seq}");

    let project = Project {
        id: id.clone(),
        name: trimmed_name,
        slug,
        description: description.unwrap_or_default().trim().to_string(),
        folder_path: target_dir.to_string_lossy().to_string(),
        status: "active".to_string(),
        color: color.or_else(|| Some("#00e5ff".to_string())),
        created_at: now,
        updated_at: now,
        task_count: 0,
        goal_count: 0,
        note_count: 0,
        artifact_count: 0,
    };

    with_conn(&state, |conn| insert_project(conn, &project))?;
    emit_db_change(&app, "projects", "save", Some(id));
    Ok(project)
}

#[tauri::command]
pub fn get_projects(state: tauri::State<'_, crate::db::DbState>) -> Result<Vec<Project>, String> {
    with_conn(&state, get_all_projects)
}

#[tauri::command]
pub fn get_project(
    state: tauri::State<'_, crate::db::DbState>,
    id: String,
) -> Result<Project, String> {
    let project = with_conn(&state, |conn| get_project_by_id(conn, &id))?;
    project.ok_or_else(|| format!("Project '{id}' not found."))
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn update_project(
    app: tauri::AppHandle,
    state: tauri::State<'_, crate::db::DbState>,
    id: String,
    name: Option<String>,
    description: Option<String>,
    status: Option<String>,
    color: Option<String>,
    folder_path: Option<String>,
) -> Result<Project, String> {
    let mut existing = with_conn(&state, |conn| get_project_by_id(conn, &id))?
        .ok_or_else(|| format!("Project '{id}' not found."))?;

    if let Some(new_name) = name {
        let trimmed = new_name.trim().to_string();
        if trimmed.is_empty() {
            return Err("Project name cannot be empty.".to_string());
        }
        if trimmed != existing.name {
            existing.slug = with_conn(&state, |conn| {
                generate_unique_slug(conn, &trimmed, Some(&id))
            })?;
            existing.name = trimmed;
        }
    }

    if let Some(new_desc) = description {
        existing.description = new_desc.trim().to_string();
    }

    if let Some(new_status) = status {
        existing.status = normalize_project_status(&new_status)?;
    }

    if let Some(new_color) = color {
        let trimmed = new_color.trim().to_string();
        existing.color = if trimmed.is_empty() {
            None
        } else {
            Some(trimmed)
        };
    }

    if let Some(new_folder) = folder_path {
        let trimmed = new_folder.trim().to_string();
        if !trimmed.is_empty() && trimmed != existing.folder_path {
            let path = PathBuf::from(&trimmed);
            provision_project_workspace(&path)?;
            existing.folder_path = trimmed;
        }
    }

    with_conn(&state, |conn| db_update_project(conn, &existing))?;
    let updated = with_conn(&state, |conn| get_project_by_id(conn, &id))?.unwrap_or(existing);

    emit_db_change(&app, "projects", "save", Some(id));
    Ok(updated)
}

#[tauri::command]
pub fn delete_project(
    app: tauri::AppHandle,
    state: tauri::State<'_, crate::db::DbState>,
    id: String,
    delete_folder: bool,
) -> Result<(), String> {
    let folder_path = with_conn(&state, |conn| db_delete_project(conn, &id))?;

    if delete_folder {
        if let Some(path_str) = folder_path {
            if !path_str.trim().is_empty() {
                remove_project_workspace(Path::new(&path_str))?;
            }
        }
    }

    emit_db_change(&app, "projects", "delete", Some(id));
    Ok(())
}

#[tauri::command]
pub fn open_project_folder(
    app: tauri::AppHandle,
    state: tauri::State<'_, crate::db::DbState>,
    id: String,
) -> Result<(), String> {
    let mut project = with_conn(&state, |conn| get_project_by_id(conn, &id))?
        .ok_or_else(|| format!("Project '{id}' not found."))?;

    let target_dir = if project.folder_path.trim().is_empty() {
        let dir = get_default_projects_dir(&app)?.join(&project.slug);
        project.folder_path = dir.to_string_lossy().to_string();
        with_conn(&state, |conn| db_update_project(conn, &project))?;
        dir
    } else {
        PathBuf::from(&project.folder_path)
    };

    provision_project_workspace(&target_dir)?;

    app.opener()
        .open_path(target_dir.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| format!("Failed to open project folder: {e}"))?;

    Ok(())
}

#[tauri::command]
pub fn pick_project_folder() -> Result<Option<String>, String> {
    let dialog = rfd::FileDialog::new().set_title("Select Project Workspace Folder");
    let folder = dialog.pick_folder();
    Ok(folder.map(|p| p.to_string_lossy().to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn create_temp_workspace(name: &str) -> PathBuf {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!("focushud_proj_{name}_{unique}"))
    }

    #[test]
    fn test_provision_and_remove_project_workspace() {
        let root = create_temp_workspace("provision");
        provision_project_workspace(&root).unwrap();

        assert!(root.is_dir());
        assert!(root.join("artifacts").is_dir());
        assert!(root.join("assets").is_dir());

        // Add sample artifact files and verify count
        fs::write(root.join("artifacts").join("plan.md"), "# Plan").unwrap();
        fs::write(root.join("artifacts").join("diagram.svg"), "<svg/>").unwrap();
        fs::write(root.join("artifacts").join(".hidden"), "ignore").unwrap();

        assert_eq!(
            crate::db::queries::count_artifacts_in_dir(&root.to_string_lossy()),
            2
        );

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn test_normalize_project_status() {
        assert_eq!(normalize_project_status("active").unwrap(), "active");
        assert_eq!(normalize_project_status("COMPLETED").unwrap(), "completed");
        assert_eq!(normalize_project_status(" archived ").unwrap(), "archived");
        assert!(normalize_project_status("invalid").is_err());
    }
}
