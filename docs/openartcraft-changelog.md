# OpenArtCraftStudio changes

## 2026-12-09 — Dynamic image models and reference handling

### Added

- Live OpenRouter image catalog in the main Create Image controls, including compatible OpenRouter routes through 9router.
- Model search, favorite filtering, provider route labels and per-connection default models.
- Saved settings per connection/model, with unsupported saved values discarded after catalog changes.
- Capability-driven settings, including fractional resolutions such as 1.5K, optional seeds, raster output formats and model-specific reference limits.
- Fresh backend validation before queueing and transport of exact settings without legacy size defaults or global model overrides.
- Raster reference validation and JPEG orientation normalization for local OpenRouter uploads.

### Fixed

- Duplicate legacy image-count control for dynamic models.
- Pending reference cards left behind when upload throws.
- Excess reference images rejected explicitly when switching to a model with a lower limit.

### Validation

- Frontend production build and custom-protocol macOS build.
- Rust suite: 154 desktop tests and 11 OpenRouter client tests passed; two existing tests ignored.
- Frontend regression tests for retained and invalidated saved model settings.
- Native macOS checks: catalog loading, Seedream search and selection, 1K/1.5K/2K resolution choices, 14-reference limit, favorites, refresh and saved defaults/settings restored after reopening Create Image.
- Mocked HTTP transport checks for direct OpenRouter and gateway requests; no paid generation was performed for this update.

### Deployment notes

The configured 9router adapter needs its existing compatibility patch to forward exact image settings. Recheck this patch when upgrading 9router. The main menu shows the active provider connection; simultaneous cross-provider model selection is not implemented. Legacy task metadata may still use the compatibility model identifier, while requests and the cost ledger use the actual model ID.

## Earlier fork additions

Separate macOS app identity and original icon; configurable OpenRouter/9router image generation; local generation storage and reference-library selection; provider connection profiles and model discovery; provider-reported API cost tracking; theme-aware navigation and prompt-control overlap fixes. See the setup guide for details and limitations.
