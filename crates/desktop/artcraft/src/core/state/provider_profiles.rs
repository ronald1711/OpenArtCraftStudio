use std::io::Write;
use std::path::Path;
use serde::{Deserialize, Serialize};
use crate::core::commands::providers::gateway_config_command::GatewayConfig;

#[derive(Clone, Deserialize, Serialize)]
pub struct Profile {
  pub id: String,
  pub name: String,
  pub config: GatewayConfig,
  pub api_key: String,
}

#[derive(Serialize)]
pub struct ProfileView {
  pub id: String,
  pub name: String,
  pub config: GatewayConfig,
  pub has_key: bool,
}

impl Profile {
  pub fn view(&self) -> ProfileView {
    ProfileView { id: self.id.clone(), name: self.name.clone(), config: self.config.clone(), has_key: !self.api_key.is_empty() }
  }
}

pub fn load(root: &Path) -> Result<Vec<Profile>, String> {
  let path = root.join("credentials/provider_profiles.json");
  if !path.exists() { return Ok(Vec::new()); }
  serde_json::from_slice(&std::fs::read(path).map_err(|_| "Cannot read provider profiles")?).map_err(|_| "Invalid provider profiles".into())
}

pub fn save(root: &Path, profiles: &[Profile]) -> Result<(), String> {
  let dir = root.join("credentials");
  std::fs::create_dir_all(&dir).map_err(|_| "Cannot create credentials directory")?;
  let mut file = tempfile::NamedTempFile::new_in(&dir).map_err(|_| "Cannot create provider profile file")?;
  file.write_all(&serde_json::to_vec(profiles).map_err(|_| "Cannot encode profiles")?).map_err(|_| "Cannot save profiles")?;
  file.persist(dir.join("provider_profiles.json")).map_err(|_| "Cannot commit profiles")?;
  Ok(())
}

pub fn key_for(root: &Path, config: &GatewayConfig) -> Result<Option<String>, String> {
  let profile = load(root)?.into_iter().find(|p| p.id == config.provider_id).ok_or("Selected provider profile is missing")?;
  if profile.config.endpoint != config.endpoint { return Err("The endpoint changed: save a provider profile with the correct key before generating".into()); }
  Ok((!profile.api_key.is_empty()).then_some(profile.api_key))
}

pub fn update(profiles: &mut Vec<Profile>, mut config: GatewayConfig, id: &str, name: &str, new_key: Option<String>) -> Result<(), String> {
  if id.is_empty() || id.len() > 100 || !id.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_') { return Err("Invalid profile identifier".into()); }
  if name.trim().is_empty() || name.len() > 200 { return Err("Enter a provider name".into()); }
  config.validate()?;
  if config.endpoint.is_empty() && id != "openrouter" && id != "existing-connection" {
    return Err("Enter a compatible image-generation endpoint for this provider; an empty endpoint is reserved for direct OpenRouter".into());
  }
  config.provider_id = id.to_owned();
  let previous = profiles.iter().find(|p| p.id == id);
  let key = match new_key {
    Some(key) if !key.trim().is_empty() => key.trim().to_owned(),
    _ => {
      if previous.is_some_and(|p| p.config.endpoint != config.endpoint) { return Err("Enter the correct API key when changing the endpoint; saved keys are not reused for a different endpoint".into()); }
      previous.map(|p| p.api_key.clone()).unwrap_or_default()
    }
  };
  profiles.retain(|p| p.id != id);
  profiles.push(Profile { id: id.into(), name: name.into(), config, api_key: key });
  Ok(())
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn switching_profiles_never_reuses_another_providers_key() {
    let root = tempfile::tempdir().unwrap();
    let mut profiles = Vec::new();
    let a = GatewayConfig { endpoint: "https://a.example/v1/images/generations".into(), ..Default::default() };
    let b = GatewayConfig { endpoint: "https://b.example/v1/images/generations".into(), ..Default::default() };
    update(&mut profiles, a.clone(), "a", "A", Some("key-a".into())).unwrap();
    update(&mut profiles, b.clone(), "b", "B", None).unwrap();
    save(root.path(), &profiles).unwrap();
    assert_eq!(key_for(root.path(), &profiles[0].config).unwrap().as_deref(), Some("key-a"));
    assert_eq!(key_for(root.path(), &profiles[1].config).unwrap(), None);
    assert!(update(&mut profiles, b, "a", "A", None).is_err());
    let mut changed = profiles[0].config.clone(); changed.endpoint = "https://changed.example/images/generations".into();
    assert!(key_for(root.path(), &changed).is_err());
    let serialized = serde_json::to_string(&profiles[0].view()).unwrap();
    assert!(!serialized.contains("key-a"));
  }
}
