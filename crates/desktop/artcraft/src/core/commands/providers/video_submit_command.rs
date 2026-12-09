use tauri::State;
use crate::core::state::data_dir::app_data_root::AppDataRoot;
use super::video_support::{self, VideoJob, VideoRequest};
#[tauri::command]
pub async fn video_submit_command(root: State<'_, AppDataRoot>, request: VideoRequest) -> Result<VideoJob, String> {
  let _lock = video_support::LOCK.lock().await;
  video_support::submit(&root, request).await
}
