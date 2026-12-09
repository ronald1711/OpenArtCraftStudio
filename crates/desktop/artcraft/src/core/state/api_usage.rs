use std::path::Path;
use serde::{Deserialize, Serialize};

#[derive(Clone, Deserialize, Serialize)]
pub struct ApiUsageEntry {
  pub job_id: String,
  pub timestamp: String,
  pub model: String,
  pub connection: String,
  pub images: usize,
  pub cost_usd: Option<f64>,
  pub status: String,
}

pub fn record(root: &Path, entry: &ApiUsageEntry) -> Result<(), String> {
  if !entry.job_id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-') || entry.job_id.is_empty() {
    return Err("Invalid usage identifier".into());
  }
  let dir = root.join("api_usage");
  std::fs::create_dir_all(&dir).map_err(|_| "Cannot create usage directory")?;
  let path = dir.join(format!("{}.json", entry.job_id));
  let temp = dir.join(format!("{}.tmp", entry.job_id));
  let bytes = serde_json::to_vec(entry).map_err(|_| "Cannot encode usage")?;
  std::fs::write(&temp, bytes).map_err(|_| "Cannot save usage")?;
  std::fs::rename(temp, path).map_err(|_| "Cannot finish saving usage")?;
  Ok(())
}

pub fn list(root: &Path) -> Result<Vec<ApiUsageEntry>, String> {
  let dir = root.join("api_usage");
  if !dir.exists() { return Ok(Vec::new()); }
  let mut entries = Vec::new();
  for file in std::fs::read_dir(dir).map_err(|_| "Cannot read usage directory")? {
    let path = file.map_err(|_| "Cannot read usage entry")?.path();
    if path.extension().and_then(|v| v.to_str()) != Some("json") { continue; }
    let bytes = std::fs::read(path).map_err(|_| "Cannot read usage entry")?;
    entries.push(serde_json::from_slice::<ApiUsageEntry>(&bytes).map_err(|_| "A usage entry is damaged; totals cannot be trusted")?);
  }
  entries.sort_by(|a, b| b.timestamp.cmp(&a.timestamp));
  Ok(entries)
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn retries_replace_usage_and_missing_cost_stays_unknown() {
    let dir = tempfile::tempdir().unwrap();
    let mut entry = ApiUsageEntry { job_id: "job_1".into(), timestamp: "2026-01-01T00:00:00Z".into(), model: "test".into(), connection: "gateway".into(), images: 1, cost_usd: None, status: "completed".into() };
    record(dir.path(), &entry).unwrap();
    assert_eq!(list(dir.path()).unwrap()[0].cost_usd, None);
    entry.cost_usd = Some(0.0);
    record(dir.path(), &entry).unwrap();
    let entries = list(dir.path()).unwrap();
    assert_eq!(entries.len(), 1);
    assert_eq!(entries[0].cost_usd, Some(0.0));
    entry.job_id = "../escape".into();
    assert!(record(dir.path(), &entry).is_err());
  }
}
