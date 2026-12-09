#[tauri::command]
pub async fn install_update_command(confirmed: bool) -> Result<(), String> {
  let _ = confirmed;
  Err("OpenArtCraftStudio is a custom build. Install updates from your fork; upstream packages would replace the gateway integration.".into())
}
