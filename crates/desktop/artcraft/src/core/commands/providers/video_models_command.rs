use serde_json::Value;
#[tauri::command]
pub async fn video_models_command() -> Result<Value, String> {
  super::video_support::catalog().await
}
