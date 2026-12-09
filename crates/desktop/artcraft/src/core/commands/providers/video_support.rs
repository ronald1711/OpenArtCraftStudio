//! OpenRouter video API: https://openrouter.ai/docs/guides/overview/multimodal/video-generation
//! Durable task records; POST is never retried automatically. Credentials stay in Rust.
use std::{
  path::{Path, PathBuf},
  io::Write,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use super::gateway_config_command::GatewayConfig;
use crate::core::state::{data_dir::app_data_root::AppDataRoot, provider_profiles};

pub static LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
#[derive(Clone, Serialize, Deserialize)]
pub struct VideoJob {
  pub id: String,
  pub model: String,
  pub prompt: String,
  pub status: String,
  pub created: String,
  pub error: Option<String>,
  pub asset_url: Option<String>,
  pub cost_usd: Option<f64>,
  pub config: GatewayConfig,
  pub remote_id: Option<String>,
  pub polling_url: Option<String>,
  pub connection_id: Option<String>,
}
#[derive(Deserialize)]
pub struct VideoRequest {
  pub model: String,
  pub prompt: String,
  pub parameters: Value,
  #[serde(default)]
  pub frames: Vec<Value>,
  #[serde(default)]
  pub references: Vec<Value>,
}

pub fn client() -> Result<reqwest::Client, String> {
  reqwest::Client::builder().timeout(std::time::Duration::from_secs(180)).redirect(reqwest::redirect::Policy::none()).build().map_err(|e| e.to_string())
}
pub async fn catalog() -> Result<Value, String> {
  let response = client()?.get("https://openrouter.ai/api/v1/videos/models").send().await.map_err(|_| "Cannot reach video catalog")?;
  read_json(response).await
}
pub fn key(root: &AppDataRoot, config: &GatewayConfig) -> Result<String, String> {
  let profiles = provider_profiles::load(root.path())?;
  if let Some(profile) = profiles.iter().find(|p| p.id == config.provider_id && p.config.endpoint == config.endpoint) {
    if !profile.api_key.is_empty() {
      return Ok(profile.api_key.clone());
    }
  }
  Err("Save this connection and its API key in Settings → Accounts first".into())
}
pub fn base(config: &GatewayConfig) -> Result<String, String> {
  config.validate()?;
  if config.endpoint.is_empty() {
    Ok("https://openrouter.ai/api/v1/videos".into())
  } else if config.model_prefix == "openrouter/" {
    Ok(config.endpoint.trim_end_matches("/images/generations").to_owned() + "/videos")
  } else {
    Err("Video catalog currently requires an OpenRouter connection or OpenRouter gateway route".into())
  }
}
pub fn checked_url(base: &str, link: &str) -> Result<String, String> {
  let trusted = url::Url::parse(base).map_err(|_| "Invalid video endpoint")?;
  let target = trusted.join(link).map_err(|_| "Invalid video URL")?;
  if target.origin() != trusted.origin() || !target.username().is_empty() || target.password().is_some() || !target.path().starts_with(&(trusted.path().trim_end_matches('/').to_owned() + "/")) {
    return Err("Rejected video URL outside the configured API origin/path".into());
  }
  Ok(target.to_string())
}
pub async fn read_json(mut response: reqwest::Response) -> Result<Value, String> {
  let status = response.status();
  let mut bytes = Vec::new();
  while let Some(chunk) = response.chunk().await.map_err(|_| "Cannot read provider response")? {
    if bytes.len() + chunk.len() > 8_000_000 {
      return Err("Provider response exceeds 8 MB".into());
    }
    bytes.extend_from_slice(&chunk);
  }
  let value: Value = serde_json::from_slice(&bytes).map_err(|_| format!("Provider returned non-JSON (HTTP {})", status.as_u16()))?;
  if !status.is_success() {
    return Err(format!("HTTP {}: {}", status.as_u16(), value.pointer("/error/message").and_then(Value::as_str).unwrap_or("Video request rejected").chars().take(500).collect::<String>()));
  }
  Ok(value)
}
pub fn validate(model: &Value, request: &VideoRequest) -> Result<(), String> {
  if request.prompt.trim().is_empty() {
    return Err("Enter a video prompt".into());
  }
  if model["required_input_modalities"].as_array().is_some_and(|v| v.iter().any(|v| v != "text" && v != "image")) {
    return Err("This model requires video or audio inputs that this generation panel does not support".into());
  }
  if model["supported_tasks"].as_array().is_some_and(|v| !v.iter().any(|v| v == "generate")) {
    return Err("Choose a video generation model, not an editing/upscaling model".into());
  }
  let caps = model["output_modalities"].as_array().and_then(|v| v.iter().find(|v| v["type"] == "video")).map(|v| &v["supported_parameters"]).ok_or("Missing video capabilities")?;
  for (k, v) in request.parameters.as_object().ok_or("Invalid settings")? {
    if !["resolution", "aspect_ratio", "duration", "quality", "size", "seed", "generate_audio"].contains(&k.as_str()) {
      return Err(format!("Unsupported setting {k}"));
    }
    let rule = caps.get(k).ok_or_else(|| format!("Model does not support {k}"))?;
    if let Some(values) = rule["values"].as_array() {
      if !values.contains(v) {
        return Err(format!("Unsupported {k} value"));
      }
    } else if k == "seed" {
      if v.as_u64().is_none() {
        return Err("Seed must be a nonnegative integer".into());
      }
    } else if k == "generate_audio" {
      if !v.is_boolean() {
        return Err("Audio setting must be on or off".into());
      }
    } else {
      return Err(format!("Unsupported rule for {k}"));
    }
  }
  if !request.references.is_empty() && !request.frames.is_empty() { return Err("Choose frames or references, not both".into()); }
  if request.references.len() > 12 { return Err("Maximum 12 references".into()); }
  let mut total = 0usize;
  for reference in &request.references {
    let kind = reference["type"].as_str().ok_or("Missing reference type")?;
    let modality = match kind { "image_url" => "image", "audio_url" => "audio", "video_url" => "video", _ => return Err("Unsupported reference type".into()) };
    if !model["input_modalities"].as_array().is_some_and(|v| v.iter().any(|m| m["type"] == modality)) { return Err(format!("Model does not accept {modality} inputs")); }
    let url = reference[kind]["url"].as_str().ok_or("Missing reference data")?;
    let prefixes: &[&str] = match modality { "image" => &["data:image/png;base64,", "data:image/jpeg;base64,", "data:image/webp;base64,"], "video" => &["data:video/mp4;base64,", "data:video/webm;base64,"], _ => &["data:audio/mpeg;base64,", "data:audio/wav;base64,", "data:audio/x-wav;base64,", "data:audio/mp4;base64,", "data:audio/ogg;base64,"] };
    total += url.len();
    if url.len() > 28_000_000 || !prefixes.iter().any(|p| url.starts_with(p)) { return Err("Invalid reference format or reference exceeds 20 MB".into()); }
  }
  if total > 84_000_000 { return Err("Reference material exceeds 60 MB total".into()); }
  if request.frames.len() > 2 {
    return Err("At most one first and one last frame are supported".into());
  }
  let mut roles = std::collections::HashSet::new();
  for frame in &request.frames {
    let role = frame["frame_type"].as_str().ok_or("Missing frame role")?;
    if !roles.insert(role) || !model["supported_frame_images"].as_array().is_some_and(|r| r.iter().any(|r| r == role)) {
      return Err("Unsupported or duplicate frame role".into());
    }
    let image = frame["url"].as_str().ok_or("Missing frame image")?;
    if image.len() > 28_000_000 || !["data:image/png;base64,", "data:image/jpeg;base64,", "data:image/webp;base64,"].iter().any(|prefix| image.starts_with(prefix)) {
      return Err("Frame must be a PNG, JPEG or WebP data image under 20 MB".into());
    }
  }
  if model["required_input_modalities"].as_array().is_some_and(|v| v.iter().any(|v| v == "image")) && request.frames.is_empty() && !request.references.iter().any(|r| r["type"] == "image_url") {
    return Err("This model requires an image".into());
  }
  Ok(())
}
fn directory(root: &Path) -> PathBuf {
  root.join("video_generations")
}
pub fn save(root: &Path, job: &VideoJob) -> Result<(), String> {
  let dir = directory(root);
  std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
  let mut tmp = tempfile::NamedTempFile::new_in(&dir).map_err(|e| e.to_string())?;
  tmp.write_all(&serde_json::to_vec(job).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
  tmp.persist(dir.join(format!("{}.json", job.id))).map_err(|e| e.to_string())?;
  Ok(())
}
pub fn list(root: &Path) -> Result<Vec<VideoJob>, String> {
  let dir = directory(root);
  if !dir.exists() {
    return Ok(vec![]);
  }
  let mut jobs = vec![];
  for entry in std::fs::read_dir(dir).map_err(|e| e.to_string())? {
    let path = entry.map_err(|e| e.to_string())?.path();
    if path.extension().and_then(|v| v.to_str()) == Some("json") {
      jobs.push(serde_json::from_slice::<VideoJob>(&std::fs::read(path).map_err(|e| e.to_string())?).map_err(|_| "Unreadable video task record")?);
    }
  }
  for job in &mut jobs {
    if job.status == "submitting" {
      job.status = "needs_attention".into();
      job.error = Some("Submission was interrupted. Check the provider dashboard before starting another generation.".into());
    }
  }
  jobs.sort_by(|a, b| b.created.cmp(&a.created));
  Ok(jobs)
}
pub async fn submit(root: &AppDataRoot, request: VideoRequest) -> Result<VideoJob, String> {
  let config = GatewayConfig::load(root)?;
  let api = base(&config)?;
  let secret = key(root, &config)?;
  let catalog = catalog().await?;
  let model = catalog["data"].as_array().and_then(|v| v.iter().find(|m| m["id"] == request.model)).ok_or("Video model not in catalog")?;
  validate(model, &request)?;
  let mut job = VideoJob { id: format!("video_{}", uuid_utils::uuid::generate_random_uuid()), model: request.model.clone(), prompt: request.prompt.clone(), status: "submitting".into(), created: chrono::Utc::now().to_rfc3339(), error: None, asset_url: None, cost_usd: None, config, remote_id: None, polling_url: None, connection_id: None };
  save(root.path(), &job)?;
  let mut body = request.parameters;
  body["model"] = json!(if job.config.endpoint.is_empty() { request.model } else { format!("openrouter/{}", request.model) });
  body["prompt"] = json!(request.prompt);
  if !request.frames.is_empty() {
    body["frame_images"] = json!(request.frames.iter().map(|f| json!({"type":"image_url","image_url":{"url":f["url"]},"frame_type":f["frame_type"]})).collect::<Vec<_>>());
  }
  if !request.references.is_empty() { body["input_references"] = json!(request.references); }
  let endpoint = if job.config.endpoint.is_empty() { api.clone() } else { format!("{api}/generations") };
  let result = async {
    let response = client()?.post(endpoint).bearer_auth(&secret).json(&body).send().await.map_err(|_| "Submission response was lost. Check the provider before retrying; the job may have started.")?;
    job.connection_id = response.headers().get("x-9router-connection-id").and_then(|v| v.to_str().ok()).map(str::to_owned);
    let value = read_json(response).await?;
    let id = value["id"].as_str().ok_or("Provider did not return a job ID; check the provider before retrying")?;
    if !id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-') || id.is_empty() {
      return Err("Invalid video job ID".into());
    }
    job.remote_id = Some(id.into());
    job.polling_url = Some(if job.config.endpoint.is_empty() { checked_url(&api, value["polling_url"].as_str().ok_or("Missing polling URL")?)? } else { format!("{api}/{id}?provider=openrouter") });
    job.status = "pending".into();
    Ok::<(), String>(())
  }
  .await;
  if let Err(error) = result {
    job.status = "needs_attention".into();
    job.error = Some(error);
  }
  save(root.path(), &job)?;
  Ok(job)
}
pub async fn refresh(root: &AppDataRoot, job: &mut VideoJob) -> Result<(), String> {
  let api = base(&job.config)?;
  let secret = key(root, &job.config)?;
  let polling = checked_url(&api, job.polling_url.as_deref().ok_or("No polling URL; inspect the provider dashboard")?)?;
  let client = client()?;
  let mut req = client.get(polling).bearer_auth(&secret);
  if let Some(id) = &job.connection_id {
    req = req.header("x-connection-id", id);
  }
  let value = read_json(req.send().await.map_err(|_| "Video status temporarily unavailable")?).await?;
  let status = value["status"].as_str().ok_or("Missing video status")?;
  job.error = None;
  if let Some(cost) = value.pointer("/usage/cost").and_then(Value::as_f64).filter(|c| c.is_finite() && *c >= 0.0) {
    job.cost_usd = Some(cost);
  }
  if status == "completed" {
    // Record remote completion before downloading; failed downloads can be retried without another POST.
    job.status = "downloading".into();
    save(root.path(), job)?;
    let link = if job.config.endpoint.is_empty() { checked_url(&api, value["unsigned_urls"][0].as_str().ok_or("Completed video has no download URL; retry status later")?)? } else { format!("{api}/{}~content~0?provider=openrouter", job.remote_id.as_deref().ok_or("Missing job ID")?) };
    let mut req = client.get(link).bearer_auth(&secret);
    if let Some(id) = &job.connection_id {
      req = req.header("x-connection-id", id);
    }
    let mut response = req.send().await.map_err(|_| "Video download interrupted; refresh to retry")?;
    if !response.status().is_success() {
      return Err(format!("Download returned HTTP {}; refresh to retry", response.status()));
    }
    let mut file = tempfile::NamedTempFile::new_in(directory(root.path())).map_err(|e| e.to_string())?;
    let mut length = 0usize;
    let mut header = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| "Download interrupted; refresh to retry")? {
      length += chunk.len();
      if length > 1_000_000_000 {
        return Err("Video exceeds the 1 GB local download limit".into());
      }
      if header.len() < 16 {
        header.extend(chunk.iter().take(16 - header.len()));
      }
      file.write_all(&chunk).map_err(|e| e.to_string())?;
    }
    if header.get(4..8) != Some(b"ftyp") {
      return Err("Provider did not return an MP4 video".into());
    }
    let path = directory(root.path()).join(format!("{}.mp4", job.id));
    file.persist(&path).map_err(|e| e.to_string())?;
    job.asset_url = Some(crate::core::utils::local_generations::asset_url(&path).map_err(|e| e.to_string())?.to_string());
    job.status = "completed".into();
  } else if ["failed", "cancelled", "expired"].contains(&status) {
    job.status = status.into();
    job.error = Some(value["error"].to_string().chars().take(500).collect());
  } else if ["pending", "queued", "processing", "running", "in_progress"].contains(&status) {
    job.status = status.into();
  } else {
    return Err(format!("Unknown video status: {status}"));
  }
  save(root.path(), job)?;
  Ok(())
}

#[cfg(test)]
mod tests {
  use super::*;
  #[test]
  fn validates_model_settings_audio_false_and_frame_requirements() {
    let model = json!({"supported_tasks":["generate"],"required_input_modalities":["text"],"supported_frame_images":["first_frame"],"output_modalities":[{"type":"video","supported_parameters":{"duration":{"values":[4,8]},"resolution":{"values":["720p"]},"seed":{"type":"integer"},"generate_audio":{"type":"boolean"}}}]});
    let mut request = VideoRequest { model: "test/model".into(), prompt: "test".into(), parameters: json!({"duration":4,"generate_audio":false}), frames: vec![], references: vec![] };
    assert!(validate(&model, &request).is_ok());
    request.parameters["duration"] = json!(7);
    assert!(validate(&model, &request).is_err());
    request.parameters = json!({"seed":-1});
    assert!(validate(&model, &request).is_err());
    request.parameters = json!({});
    request.frames = vec![json!({"frame_type":"last_frame","url":"data:image/png;base64,dGVzdA=="})];
    assert!(validate(&model, &request).is_err());
  }
  #[test]
  fn references_validate_modalities_limits_and_frame_conflicts() {
    let model = json!({"input_modalities":[{"type":"image"}],"required_input_modalities":["image"],"output_modalities":[{"type":"video","supported_parameters":{}}]});
    let image = json!({"type":"image_url","image_url":{"url":"data:image/png;base64,dGVzdA=="}});
    let mut request = VideoRequest { model: "test".into(), prompt: "test".into(), parameters: json!({}), frames: vec![], references: vec![image.clone()] };
    assert!(validate(&model, &request).is_ok());
    request.frames.push(json!({"frame_type":"first_frame","url":"data:image/png;base64,dGVzdA=="}));
    assert!(validate(&model, &request).is_err());
    request.frames.clear();
    request.references = vec![json!({"type":"video_url","video_url":{"url":"data:video/mp4;base64,dGVzdA=="}})];
    assert!(validate(&model, &request).is_err());
    request.references = vec![image; 13];
    assert!(validate(&model, &request).is_err());
    request.references = vec![json!({"type":"image_url","image_url":{"url":"https://example.com/image.png"}})];
    assert!(validate(&model, &request).is_err());
  }
  #[test]
  fn never_sends_credentials_to_foreign_or_unrelated_urls() {
    let base = "https://openrouter.ai/api/v1/videos";
    assert!(checked_url(base, "https://openrouter.ai/api/v1/videos/job/content?index=0").is_ok());
    for link in ["https://evil.example/api/v1/videos/job", "https://openrouter.ai.evil.example/api/v1/videos/job", "https://openrouter.ai/api/v1/chat/completions", "https://key@openrouter.ai/api/v1/videos/job", "https://openrouter.ai/api/v1/videos/../../keys"] {
      assert!(checked_url(base, link).is_err(), "{link}");
    }
  }
  #[tokio::test]
  async fn polling_downloads_and_restores_a_job_without_resubmitting() {
    use std::{net::TcpListener, io::Read};
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let address = listener.local_addr().unwrap();
    let server = std::thread::spawn(move || {
      for expected in ["GET /v1/videos/upstream-id?provider=openrouter", "GET /v1/videos/upstream-id~content~0?provider=openrouter"] {
        let (mut socket, _) = listener.accept().unwrap();
        let mut buf = [0u8; 8192];
        let size = socket.read(&mut buf).unwrap();
        let request = String::from_utf8_lossy(&buf[..size]);
        assert!(request.starts_with(expected));
        assert!(request.to_lowercase().contains("authorization: bearer test-only"));
        assert!(request.to_lowercase().contains("x-connection-id: test-account"));
        let bytes = if expected.contains("~content~") { b"\0\0\0\x10ftypisom\0\0\0\0".to_vec() } else { br#"{"status":"completed","usage":{"cost":0.25}}"#.to_vec() };
        write!(socket, "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", bytes.len()).unwrap();
        socket.write_all(&bytes).unwrap();
      }
    });
    let dir = tempfile::tempdir().unwrap();
    let root = AppDataRoot::create_existing(dir.path()).unwrap();
    let config = GatewayConfig { provider_id: "test".into(), endpoint: format!("http://{address}/v1/images/generations"), model_prefix: "openrouter/".into(), model_override: String::new() };
    provider_profiles::save(root.path(), &[provider_profiles::Profile { id: "test".into(), name: "Test".into(), config: config.clone(), api_key: "test-only".into() }]).unwrap();
    let mut job = VideoJob { id: "video_test".into(), model: "test/model".into(), prompt: "test".into(), status: "pending".into(), created: "2026-01-01".into(), error: None, asset_url: None, cost_usd: None, config, remote_id: Some("upstream-id".into()), polling_url: Some(format!("http://{address}/v1/videos/upstream-id?provider=openrouter")), connection_id: Some("test-account".into()) };
    save(root.path(), &job).unwrap();
    refresh(&root, &mut job).await.unwrap();
    server.join().unwrap();
    let restored = list(root.path()).unwrap();
    assert_eq!(restored[0].status, "completed");
    assert_eq!(restored[0].cost_usd, Some(0.25));
    assert!(restored[0].asset_url.is_some());
    assert_eq!(std::fs::read(directory(root.path()).join("video_test.mp4")).unwrap().len(), 16);
  }
}
