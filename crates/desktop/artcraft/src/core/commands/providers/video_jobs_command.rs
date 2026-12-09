use tauri::State;
use crate::core::state::data_dir::app_data_root::AppDataRoot;
use super::video_support::{self, VideoJob};
#[tauri::command]
pub async fn video_jobs_command(root: State<'_, AppDataRoot>, refresh: Option<bool>) -> Result<Vec<VideoJob>, String> {
  let _lock = video_support::LOCK.lock().await;
  let mut jobs = video_support::list(root.path())?;
  if refresh == Some(true) {
    for job in &mut jobs {
      if job.remote_id.is_some() && !["completed", "failed", "cancelled", "expired"].contains(&job.status.as_str()) {
        if let Err(error) = video_support::refresh(&root, job).await {
          job.error = Some(error);
          video_support::save(root.path(), job)?;
        }
      }
    }
  }
  Ok(jobs)
}
