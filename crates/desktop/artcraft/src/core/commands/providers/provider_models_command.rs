use serde::Serialize;
use serde_json::Value;
use tauri::State;
use crate::core::state::data_dir::app_data_root::AppDataRoot;
use crate::core::state::provider_profiles;
use super::gateway_config_command::GatewayConfig;
use super::provider_catalog_command::Catalog;

#[derive(Serialize)]
pub struct ProviderModel { pub id: String, pub name: String, pub image_support: Option<bool>, pub catalog_only: bool, pub supported_parameters: Value }

fn models_url(config: &GatewayConfig) -> Result<String, String> {
  config.validate()?;
  if config.endpoint.is_empty() { return Ok("https://openrouter.ai/api/v1/images/models".into()); }
  Ok(format!("{}/models", config.endpoint.trim_end_matches("/images/generations")))
}

fn parse_models(value: Value) -> Result<Vec<ProviderModel>, String> {
  let rows = value.get("data").and_then(Value::as_array).ok_or("Provider did not return a compatible model list; enter a model ID manually")?;
  let mut models = Vec::new();
  for row in rows {
    let Some(id) = row.get("id").and_then(Value::as_str).filter(|s| !s.is_empty() && s.len() <= 500) else { continue; };
    let outputs = row.pointer("/architecture/output_modalities").or_else(|| row.get("output_modalities")).and_then(Value::as_array);
    let image_support = outputs.map(|values| values.iter().any(|v| v.as_str() == Some("image")));
    models.push(ProviderModel { id: id.into(), name: row.get("name").and_then(Value::as_str).unwrap_or(id).chars().take(500).collect(), image_support, catalog_only: false, supported_parameters: row.get("supported_parameters").filter(|p| p.is_object()).cloned().unwrap_or(Value::Null) });
  }
  models.sort_by(|a,b| a.id.cmp(&b.id)); models.dedup_by(|a,b| a.id == b.id);
  Ok(models)
}

#[tauri::command]
pub async fn provider_models_command(root: State<'_, AppDataRoot>, config: GatewayConfig) -> Result<Vec<ProviderModel>, String> {
  // Only saved, endpoint-bound credentials are used. Catalog URLs never receive a key.
  let profiles = provider_profiles::load(root.path())?;
  let saved = profiles.iter().find(|p| p.id == config.provider_id && p.config.endpoint == config.endpoint);
  let (url, key) = if !config.endpoint.is_empty() || config.provider_id == "openrouter" || saved.is_some() {
    (models_url(&config)?, saved.map(|p| p.api_key.as_str()).filter(|k| !k.is_empty()))
  } else {
    let catalog: Catalog = serde_json::from_slice(&std::fs::read(root.path().join("provider_catalog.json")).map_err(|_| "Load the provider catalog first")?).map_err(|_| "Invalid provider catalog")?;
    let provider = catalog.providers.iter().find(|p| p.slug == config.provider_id).ok_or("Configure and save this provider's image endpoint first")?;
    if !provider.openai_compatible { return Err("This provider needs a native model-list adapter; enter its model ID manually".into()); }
    let base = provider.api_base_url.as_deref().ok_or("Configure this provider's image endpoint to fetch models")?;
    let mut url = url::Url::parse(base).map_err(|_| "Invalid catalog API base")?;
    if url.scheme() != "https" || !url.username().is_empty() || url.password().is_some() || url.query().is_some() || url.fragment().is_some() { return Err("Configure a valid HTTPS image endpoint first".into()); }
    url.set_path(&format!("{}/models", url.path().trim_end_matches('/')));
    (url.to_string(), None)
  };
  let client = reqwest::Client::builder().timeout(std::time::Duration::from_secs(20)).redirect(reqwest::redirect::Policy::none()).build().map_err(|_| "Cannot create model connection")?;
  let mut models = fetch_models(&client, &url, key).await?;
  // 9router's standard model list contains chat models only. Supplement its
  // OpenRouter route with the public image catalog, never with the gateway key.
  if !config.endpoint.is_empty() && config.model_prefix == "openrouter/" {
    let images = fetch_models(&client, "https://openrouter.ai/api/v1/images/models", None).await
      .map_err(|error| format!("Gateway reached, but its supplemental image catalog failed: {error}"))?;
    for mut model in images {
      model.id = format!("openrouter/{}", model.id); model.catalog_only = true;
      if !models.iter().any(|existing| existing.id == model.id) { models.push(model); }
    }
  }
  models.sort_by(|a,b| b.image_support.cmp(&a.image_support).then(a.id.cmp(&b.id)));
  Ok(models)
}

async fn fetch_models(client: &reqwest::Client, url: &str, key: Option<&str>) -> Result<Vec<ProviderModel>, String> {
  let mut request = client.get(url);
  if let Some(key) = key { request = request.bearer_auth(key); }
  let mut response = request.send().await.map_err(|_| "Could not reach the model API; check the endpoint and connection")?;
  if !response.status().is_success() { return Err(format!("Model API returned HTTP {}. Save this provider's endpoint and API key, then refresh; manual model IDs remain available.", response.status().as_u16())); }
  let mut bytes = Vec::new();
  while let Some(chunk) = response.chunk().await.map_err(|_| "Model download failed")? {
    if bytes.len() + chunk.len() > 8_000_000 { return Err("Model list exceeds 8 MB".into()); }
    bytes.extend_from_slice(&chunk);
  }
  parse_models(serde_json::from_slice(&bytes).map_err(|_| "Provider returned invalid model JSON")?)
}

#[cfg(test)]
mod tests {
  use super::*;
  #[test]
  fn discovery_preserves_gateway_prefix_and_distinguishes_image_output() {
    let result = parse_models(serde_json::json!({"data":[{"id":"openrouter/image-model","architecture":{"output_modalities":["image"]}},{"id":"vision-reader","architecture":{"input_modalities":["image"],"output_modalities":["text"]}},{"id":"unknown"},{"id":"unknown"}]})).unwrap();
    assert_eq!(result.len(),3);
    assert_eq!(result[0].id,"openrouter/image-model"); assert_eq!(result[0].image_support,Some(true));
    assert_eq!(result[1].image_support,None); assert_eq!(result[2].image_support,Some(false));
    let config = GatewayConfig { endpoint:"http://127.0.0.1:20129/v1/images/generations".into(), ..Default::default() };
    assert_eq!(models_url(&config).unwrap(),"http://127.0.0.1:20129/v1/models");
    assert!(parse_models(serde_json::json!({"error":"no"})).is_err());
  }
}
