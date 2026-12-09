# OpenArtCraftStudio changes

## Reference mentions in Image and Video studio

- Attach references, then type or click `@image1`, `@video1`, or `@audio1`. Video frame mode also offers `@startframe` and `@endframe`.
- Reference chips show image previews. Aliases stay with their files across reorder/removal; missing or inactive references block submission with an explanation.
- Before sending, mentions become descriptions of the corresponding position in the provider request. Model support and interpretation still determine the result.


## 2026-12-09 — Image library reference button

- Added a visible library-reference button below the image reference deck in Image studio.
- Reuses the existing local/remote library picker and disables when no model reference slots remain.
- Frontend/native builds and bundle signature passed; installed Mac app successfully selected a local library image as Image 1. No paid generation.


## 2026-12-09 — Image studio layout

- Matched the Video studio layout with a three-step composer and separate image gallery/activity area.
- Model discovery and per-model output settings collapse on demand; references and prompt no longer float over generated images.
- Added an opt-in studio layout to the existing image prompt component, reusing generation, paste/drop, library, focus mode and validation handlers. Standard model controls remain available.
- Existing gallery actions, lightbox navigation and selection/download controls are retained.
- Validation: frontend/native builds and bundle signature passed; installed Mac app visually verified with two local gallery images, restored Seedream settings, collapsible controls and reference file picker. No paid generation.


## 2026-12-09 — Video studio layout

- Reorganized video creation into a compact composer and a separate results/activity area.
- Added three clear steps, collapsible model discovery/output settings, a segmented frame/reference selector, and media cards.
- Added an original empty-state illustration, a prominent generate action, visible keyboard focus and responsive single-column layout below 900px.
- Styling follows the existing light/dark theme tokens; generation and provider behavior are unchanged.
- Validation: production frontend/native builds and bundle signature passed. Installed Mac app visually checked in frame and reference modes, expanded settings, and selected a library image into the new reference card. No paid generation.


## 2026-12-09 — Video reference material

- Added separate Frames/Reference material modes inspired by public workflow descriptions, with original controls and existing provider connections.
- Added image, video and audio reference upload/library selection, numbered previews and removal; available types follow model input metadata.
- Local image generations and completed local videos are included in the picker.
- Added server-side reference format, modality, count and size validation, and blocked frame/reference combinations.
- Corrected frame serialization to the documented typed image wrapper.
- Frontend/native builds and four backend tests passed. Installed Mac app verified Reference material mode and a full-size local library image with preview/removal control. Audio/video submission and paid generation were not exercised.
- See [reference workflow and limitations](video-reference-ui.md).

## 2026-12-09 — Library video frames

- Added separate library pickers for first and last video frames, including local generations.
- Selected full-size images use the same format, size and decode checks as file uploads.
- One selection per frame; previews and removal remain available. No generation is started by choosing a frame.
- Validation: frontend and native builds passed; installed Mac app successfully loaded two different local library images into the first/last-frame previews for Veo 3.1 Fast. No paid video generation was submitted.

## 2026-12-09 — Provider video generation

- Added live video model discovery, search, favorites, per-connection default and saved capability-backed settings.
- Added text-to-video and first/last-frame generation through direct OpenRouter or the active 9router connection.
- Added durable submission records, status polling and local MP4 download/playback. Reopening the panel resumes known jobs; submission is never retried automatically.
- Added exact-origin/path checks for credentialed polling and downloads, reference-role validation and per-task reported costs.
- Added a pinned 9router binary-content adapter patch plus a no-network test script. Existing standard video tools remain available separately.
- Validation: Rust model/security/mock polling-and-download tests (3 passed), frontend settings test (1 passed), production frontend/native builds, mocked 9router binary transfer, and a real read-only gateway request for a nonexistent job returning the expected upstream 404. Native Mac verification covered 26 catalog models, Veo search, duration/frame controls, favorites/default restoration and switching to the existing video tools. No paid generation.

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
