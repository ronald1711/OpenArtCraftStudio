use serde::Deserialize;
use serde_json::Value;

#[derive(Debug, Deserialize)]
pub struct DynamicImage { pub model: String, pub parameters: Value }

pub async fn validate(request: &DynamicImage, references: usize) -> Result<(), String> {
  let slug = request.model.strip_prefix("openrouter/").unwrap_or(&request.model);
  let client = reqwest::Client::builder().timeout(std::time::Duration::from_secs(20)).redirect(reqwest::redirect::Policy::none()).build().map_err(|_| "Cannot load image capabilities")?;
  let catalog: Value = client.get("https://openrouter.ai/api/v1/images/models").send().await.map_err(|_| "Cannot validate image model capabilities")?.error_for_status().map_err(|_| "Image catalog unavailable")?.json().await.map_err(|_| "Invalid image catalog")?;
  let model = catalog["data"].as_array().and_then(|rows| rows.iter().find(|row| row["id"].as_str() == Some(slug))).ok_or("Model is no longer in the image catalog")?;
  validate_parameters(&model["supported_parameters"], &request.parameters, references)
}

fn validate_parameters(capabilities: &Value, parameters: &Value, references: usize) -> Result<(), String> {
  let parameters = parameters.as_object().ok_or("Expected image settings")?;
  for (key, value) in parameters {
    if !["resolution", "aspect_ratio", "quality", "output_format", "background", "n", "seed"].contains(&key.as_str()) { return Err(format!("Unsupported image setting: {key}")); }
    let rule = capabilities.get(key).ok_or_else(|| format!("Model does not support {key}"))?;
    if let Some(values) = rule["values"].as_array() {
      if !values.contains(value) { return Err(format!("Invalid {key} for this model")); }
    } else if key == "seed" {
      if value.as_u64().is_none() { return Err("Seed must be a nonnegative integer".into()); }
    } else {
      let number = value.as_u64().ok_or("Expected an integer image count")?;
      if number < rule["min"].as_u64().unwrap_or(1) || number > rule["max"].as_u64().unwrap_or(1) { return Err("Image count outside model limits".into()); }
    }
  }
  let max = capabilities["input_references"]["max"].as_u64().unwrap_or(0) as usize;
  let min = capabilities["input_references"]["min"].as_u64().unwrap_or(0) as usize;
  if references < min || references > max { return Err(format!("This model requires {min}–{max} references")); }
  Ok(())
}

#[cfg(test)]
mod tests {
  use super::*;
  #[test]
  fn validates_exact_model_options_and_reference_limits() {
    let caps=serde_json::json!({"resolution":{"values":["1K","1.5K","2K"]},"n":{"min":1,"max":1},"input_references":{"min":0,"max":14}});
    assert!(validate_parameters(&caps,&serde_json::json!({"resolution":"1.5K","n":1}),14).is_ok());
    for options in [serde_json::json!({"resolution":"4K"}),serde_json::json!({"n":2}),serde_json::json!({"model":"other"})] { assert!(validate_parameters(&caps,&options,0).is_err()); }
    assert!(validate_parameters(&caps,&serde_json::json!({}),15).is_err());
  }
}
