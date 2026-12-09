use crate::core::state::api_usage::{self, ApiUsageEntry};
use crate::core::state::data_dir::app_data_root::AppDataRoot;
use tauri::State;

#[tauri::command]
pub fn api_usage_command(root: State<'_, AppDataRoot>) -> Result<Vec<ApiUsageEntry>, String> {
  api_usage::list(root.path())
}
