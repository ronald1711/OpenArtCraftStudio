use crate::core::state::data_dir::app_data_root::AppDataRoot;
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Clone, Default, Deserialize, Serialize)]
pub struct GatewayConfig {
  #[serde(default)]
  pub provider_id: String,
  pub endpoint: String,
  pub model_prefix: String,
  pub model_override: String,
}

impl GatewayConfig {
  pub fn load(root: &AppDataRoot) -> Result<Self, String> {
    let path = root.path().join("gateway.json");
    if !path.exists() { return Ok(Self::default()); }
    let bytes = std::fs::read(path).map_err(|_| "Cannot read gateway settings")?;
    let config: Self = serde_json::from_slice(&bytes).map_err(|_| "Invalid gateway settings")?;
    config.validate()?;
    Ok(config)
  }
  pub fn save(&self, root: &AppDataRoot) -> Result<(), String> {
    use std::io::Write;
    self.validate()?;
    let mut file = tempfile::NamedTempFile::new_in(root.path()).map_err(|_| "Cannot create settings file")?;
    file.write_all(&serde_json::to_vec_pretty(self).map_err(|_| "Cannot encode settings")?).map_err(|_| "Cannot write settings")?;
    file.persist(root.path().join("gateway.json")).map_err(|_| "Cannot save settings")?;
    Ok(())
  }
  pub fn validate(&self) -> Result<(), String> {
    if self.endpoint.is_empty() { return Ok(()); }
    let url = url::Url::parse(&self.endpoint).map_err(|_| "Enter an absolute gateway URL")?;
    let local = matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
    if !(url.scheme() == "https" || (url.scheme() == "http" && local))
      || !url.username().is_empty() || url.password().is_some() || url.query().is_some()
      || url.fragment().is_some() || !url.path().ends_with("/images/generations") {
      return Err("Use HTTPS or a localhost SSH tunnel, ending in /images/generations; no credentials or query in the URL".into());
    }
    Ok(())
  }
}

#[tauri::command]
pub fn gateway_config_command(root: State<'_, AppDataRoot>, config: Option<GatewayConfig>) -> Result<GatewayConfig, String> {
  if let Some(config) = config {
    config.validate()?;
    let data = serde_json::to_vec_pretty(&config).map_err(|_| "Cannot encode gateway settings")?;
    let temp = root.path().join("gateway.json.tmp");
    std::fs::write(&temp, data).map_err(|_| "Cannot save gateway settings")?;
    std::fs::rename(temp, root.path().join("gateway.json")).map_err(|_| "Cannot save gateway settings")?;
    Ok(config)
  } else { GatewayConfig::load(&root) }
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn gateway_requires_tls_or_local_tunnel_and_rejects_embedded_secrets() {
    for endpoint in ["", "https://example.com/v1/images/generations", "http://127.0.0.1:20129/v1/images/generations"] {
      assert!(GatewayConfig { endpoint: endpoint.into(), ..Default::default() }.validate().is_ok());
    }
    for endpoint in ["http://example.com/v1/images/generations", "https://key@example.com/images/generations", "https://example.com/images/generations?key=secret", "https://example.com/chat/completions"] {
      assert!(GatewayConfig { endpoint: endpoint.into(), ..Default::default() }.validate().is_err());
    }
  }
}
