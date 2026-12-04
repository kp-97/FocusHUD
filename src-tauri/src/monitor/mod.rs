//! Monitor subsystem module.
//!
//! Decomposed into:
//! - `geometry`: Pure mathematical functions for calculating display rectangles and dock bounds.
//! - `discovery`: Native display enumeration and Per-Monitor DPI v2 queries.
//! - `work_area`: Win32 work area reservation, snap layout suppression, and safe restoration.

pub mod discovery;
pub mod geometry;
pub mod work_area;

pub use discovery::*;
pub use geometry::*;
pub use work_area::*;

use serde::Serialize;

#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
pub struct ScreenMetrics {
    pub screen_width: i32,
    pub screen_height: i32,
    pub original_left: i32,
    pub original_top: i32,
    pub original_right: i32,
    pub original_bottom: i32,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_screen_metrics_serialization() {
        let metrics = ScreenMetrics {
            screen_width: 3440,
            screen_height: 1440,
            original_left: 0,
            original_top: 0,
            original_right: 3440,
            original_bottom: 1400,
        };
        let json = serde_json::to_string(&metrics).unwrap();
        assert!(json.contains("screen_width"));
        assert!(json.contains("3440"));
    }
}
