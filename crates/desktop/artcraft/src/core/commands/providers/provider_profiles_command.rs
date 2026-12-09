use std::sync::Mutex;
use serde::{Deserialize, Serialize};
use tauri::State;
use crate::core::state::data_dir::app_data_root::AppDataRoot;
use crate::core::state::provider_profiles::{self, Profile, ProfileView};
use super::gateway_config_command::GatewayConfig;

static MUTATION: Mutex<()> = Mutex::new(());

#[derive(Deserialize)]
pub struct ProfileChange {
  pub id: String,
  pub name: String,
  pub config: GatewayConfig,
  pub api_key: Option<String>,
}

#[derive(Serialize)]
pub struct ProfilesResponse {
  pub active_id: String,
  pub profiles: Vec<ProfileView>,
}

#[tauri::command]
pub fn provider_profiles_command(root: State<'_, AppDataRoot>, jobs: State<'_, crate::core::state::openrouter_jobs::OpenRouterJobs>, change: Option<ProfileChange>, activate: Option<String>) -> Result<ProfilesResponse, String> {
  let _lock = MUTATION.lock().map_err(|_| "Provider settings are busy")?;
  if (change.is_some() || activate.is_some()) && jobs.has_pending_requests() { return Err("Wait for queued and running generations before changing provider connections".into()); }
  let mut current = GatewayConfig::load(&root)?;
  let mut profiles = provider_profiles::load(root.path())?;
  if current.provider_id.is_empty() {
    current.provider_id = "existing-connection".into();
    let key = match std::fs::read_to_string(root.path().join("credentials/openrouter.api_key.txt")) {
      Ok(key) => key,
      Err(error) if error.kind() == std::io::ErrorKind::NotFound => String::new(),
      Err(_) => return Err("Cannot read the existing API key; connection was not migrated".into()),
    };
    if !profiles.iter().any(|p| p.id == current.provider_id) {
      profiles.push(Profile { id: current.provider_id.clone(), name: "Existing connection (9router / OpenRouter)".into(), config: current.clone(), api_key: key.trim().into() });
      provider_profiles::save(root.path(), &profiles)?;
    }
    current.save(&root)?;
  }
  if let Some(change) = change {
    provider_profiles::update(&mut profiles, change.config, &change.id, &change.name, change.api_key)?;
    provider_profiles::save(root.path(), &profiles)?;
    if current.provider_id == change.id {
      current = profiles.iter().find(|p| p.id == change.id).ok_or("Profile not found")?.config.clone();
      current.save(&root)?;
    }
  }
  if let Some(id) = activate {
    let profile = profiles.iter().find(|p| p.id == id).ok_or("Profile not found")?;
    if profile.api_key.is_empty() { return Err("Add this provider's API key before activating it".into()); }
    current = profile.config.clone();
    current.save(&root)?;
  }
  Ok(ProfilesResponse { active_id: current.provider_id, profiles: profiles.iter().map(Profile::view).collect() })
}
