use super::common::current_timestamp_ms;
use rusqlite::{Connection, OptionalExtension, Result, params};

pub const SETTING_SPLIT_MODE_ENABLED: &str = "split_mode_enabled";
pub const SETTING_STARTUP_WINDOW_MODE: &str = "startup_window_mode";

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SplitModeSettings {
    pub split_mode_enabled: bool,
    pub startup_window_mode: String,
}

impl Default for SplitModeSettings {
    fn default() -> Self {
        Self {
            split_mode_enabled: false,
            startup_window_mode: "joint".to_string(),
        }
    }
}

pub fn normalize_startup_window_mode(mode: &str) -> &'static str {
    if mode == "split" { "split" } else { "joint" }
}

pub fn resolve_boot_window_state(
    split_mode_enabled: bool,
    startup_window_mode: &str,
) -> &'static str {
    if split_mode_enabled && startup_window_mode == "split" {
        "split"
    } else {
        "maximised"
    }
}

pub fn get_setting(conn: &Connection, key: &str) -> Result<Option<String>> {
    conn.query_row(
        "SELECT value FROM app_settings WHERE key = ?1",
        params![key],
        |row| row.get(0),
    )
    .optional()
}

pub fn set_setting(conn: &Connection, key: &str, value: &str) -> Result<()> {
    let now = current_timestamp_ms();
    conn.execute(
        "INSERT INTO app_settings (key, value, updated_at)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = excluded.updated_at",
        params![key, value, now],
    )?;
    Ok(())
}

pub fn get_split_mode_settings_from_conn(conn: &Connection) -> SplitModeSettings {
    let split_mode_enabled = get_setting(conn, SETTING_SPLIT_MODE_ENABLED)
        .ok()
        .flatten()
        .map(|v| v == "true")
        .unwrap_or(false);
    let startup_window_mode = get_setting(conn, SETTING_STARTUP_WINDOW_MODE)
        .ok()
        .flatten()
        .map(|v| normalize_startup_window_mode(&v).to_string())
        .unwrap_or_else(|| "joint".to_string());

    SplitModeSettings {
        split_mode_enabled,
        startup_window_mode,
    }
}

pub fn save_split_mode_settings_to_conn(
    conn: &Connection,
    split_mode_enabled: bool,
    startup_window_mode: &str,
) -> Result<SplitModeSettings> {
    let normalized_mode = normalize_startup_window_mode(startup_window_mode);
    set_setting(
        conn,
        SETTING_SPLIT_MODE_ENABLED,
        if split_mode_enabled { "true" } else { "false" },
    )?;
    set_setting(conn, SETTING_STARTUP_WINDOW_MODE, normalized_mode)?;

    Ok(SplitModeSettings {
        split_mode_enabled,
        startup_window_mode: normalized_mode.to_string(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn create_test_conn() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute(
            "CREATE TABLE app_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            )",
            [],
        )
        .unwrap();
        conn
    }

    #[test]
    fn test_resolve_boot_window_state_matrix() {
        assert_eq!(resolve_boot_window_state(false, "joint"), "maximised");
        assert_eq!(resolve_boot_window_state(false, "split"), "maximised");
        assert_eq!(resolve_boot_window_state(false, "unknown"), "maximised");
        assert_eq!(resolve_boot_window_state(true, "joint"), "maximised");
        assert_eq!(resolve_boot_window_state(true, "split"), "split");
        assert_eq!(resolve_boot_window_state(true, "unknown"), "maximised");
    }

    #[test]
    fn test_split_mode_settings_defaults_and_persistence() {
        let conn = create_test_conn();

        let defaults = get_split_mode_settings_from_conn(&conn);
        assert_eq!(
            defaults,
            SplitModeSettings {
                split_mode_enabled: false,
                startup_window_mode: "joint".to_string(),
            }
        );

        let saved = save_split_mode_settings_to_conn(&conn, true, "split").unwrap();
        assert_eq!(
            saved,
            SplitModeSettings {
                split_mode_enabled: true,
                startup_window_mode: "split".to_string(),
            }
        );
        assert_eq!(get_split_mode_settings_from_conn(&conn), saved);

        let normalized = save_split_mode_settings_to_conn(&conn, false, "invalid").unwrap();
        assert_eq!(
            normalized,
            SplitModeSettings {
                split_mode_enabled: false,
                startup_window_mode: "joint".to_string(),
            }
        );
        assert_eq!(get_split_mode_settings_from_conn(&conn), normalized);
    }
}
