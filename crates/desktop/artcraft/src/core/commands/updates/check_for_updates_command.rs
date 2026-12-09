use crate::updates::UpdateInfo;
use crate::version::ARTCRAFT_VERSION;

#[tauri::command]
pub async fn check_for_updates_command() -> Result<UpdateInfo, String> {
  Ok(UpdateInfo {
    current_version: ARTCRAFT_VERSION.to_string(),
    maybe_available_version: None,
    can_install: false,
    tasks_running: false,
    releases_url: "https://github.com/ronald1711/OpenArtCraftStudio/releases".into(),
  })
}
