use serde::{Deserialize, Serialize};
use tauri::State;
use crate::core::state::data_dir::app_data_root::AppDataRoot;

const CATALOG_URL: &str = "https://raw.githubusercontent.com/foisalislambd/all-ai-provider-list/main/data/providers.json";
const MAX_BYTES: usize = 2_000_000;

#[derive(Clone, Deserialize, Serialize)]
pub struct CatalogProvider {
  pub name: String,
  pub slug: String,
  #[serde(default)]
  pub category: String,
  #[serde(default)]
  pub api_base_url: Option<String>,
  #[serde(default)]
  pub website: Option<String>,
  #[serde(default)]
  pub openai_compatible: bool,
}

#[derive(Deserialize, Serialize)]
pub struct Catalog {
  pub fetched_at: String,
  pub providers: Vec<CatalogProvider>,
}

#[tauri::command]
pub async fn provider_catalog_command(root: State<'_, AppDataRoot>, refresh: Option<bool>) -> Result<Catalog, String> {
  let cache = root.path().join("provider_catalog.json");
  if !refresh.unwrap_or(false) {
    if let Ok(bytes) = std::fs::read(&cache) {
      if let Ok(catalog) = serde_json::from_slice::<Catalog>(&bytes) { return Ok(catalog); }
    }
  }
  let client = reqwest::Client::builder().timeout(std::time::Duration::from_secs(20)).redirect(reqwest::redirect::Policy::none()).build().map_err(|_| "Cannot create catalog connection")?;
  let mut response = client.get(CATALOG_URL).send().await.map_err(|_| "Cannot fetch provider catalog; saved profiles remain available")?.error_for_status().map_err(|_| "Catalog server refused the request")?;
  let mut bytes = Vec::new();
  while let Some(chunk) = response.chunk().await.map_err(|_| "Catalog download failed")? {
    if bytes.len() + chunk.len() > MAX_BYTES { return Err("Provider catalog is too large".into()); }
    bytes.extend_from_slice(&chunk);
  }
  let mut providers: Vec<CatalogProvider> = serde_json::from_slice(&bytes).map_err(|_| "Unexpected provider catalog format")?;
  providers.retain(|p| !p.name.is_empty() && p.name.len() <= 200 && !p.slug.is_empty() && p.slug.len() <= 100 && p.slug.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_'));
  providers.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
  let catalog = Catalog { fetched_at: chrono::Utc::now().to_rfc3339(), providers };
  use std::io::Write;
  let mut temp = tempfile::NamedTempFile::new_in(root.path()).map_err(|_| "Cannot create catalog cache")?;
  temp.write_all(&serde_json::to_vec(&catalog).map_err(|_| "Cannot encode catalog")?).map_err(|_| "Cannot save catalog cache")?;
  temp.persist(cache).map_err(|_| "Cannot finish saving catalog")?;
  Ok(catalog)
}
