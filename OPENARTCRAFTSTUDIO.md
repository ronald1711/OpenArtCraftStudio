# OpenArtCraftStudio

A personal macOS fork of ArtCraft with a configurable OpenRouter / OpenAI-compatible image gateway (including 9router). Based on Storytold ArtCraft. The OpenRouter implementation incorporates the original contributions from upstream PRs #2393 and #2562, with their commit authors preserved.

## Use

Open **Settings → Accounts → Image gateway**. Set an HTTPS image-generation endpoint, or an HTTP localhost endpoint forwarded over SSH, ending in `/images/generations`. Set a model prefix if your router requires it (for 9router OpenRouter: `openrouter/`). Add the gateway's API key in the OpenRouter API key field. Leave the endpoint blank to use OpenRouter directly.

In **Create Image**, select a supported model and choose **OpenRouter / Gateway** in the **Generation provider** list next to the model. For example, Nano Banana maps to `google/gemini-2.5-flash-image`. An optional model override in Settings replaces that mapping; the chosen upstream must support the requested image options.

Gateway generations are saved locally, even while signed into ArtCraft. Data lives in `~/OpenArtCraftStudio`, separate from the upstream app. Credentials must remain private and must never be committed. Provider billing still applies. The gateway supports text-to-image and reference images via `input_references`, with base64 image responses. The configured 9router uses a pinned compatibility patch to forward references to OpenRouter; stock 9router versions may omit this field. Direct OpenRouter supports references without that patch. Other gateways must support this request field. Replace the API key when switching between direct OpenRouter and a gateway. Other ArtCraft features retain their own account/provider requirements. This integration does not install an offline model.

The app has its own bundle identifier (`net.openartcraftstudio.desktop`). Upstream automatic installation is disabled so an update cannot replace the custom build. Build/install new versions from this fork manually.

## Build on macOS

Requires Rust, CMake, Node/npm and Xcode command-line tools.

```sh
cd frontend
npm ci --no-audit --no-fund
NX_DAEMON=false npx nx run artcraft:build
cd ..
SQLX_OFFLINE=true CARGO_PROFILE_DEV_DEBUG=0 cargo build -p artcraft --features tauri/custom-protocol
python3 scripts/package-macos-local.py ~/Applications/OpenArtCraftStudio.app
```

This produces an ad-hoc signed, unoptimized local build. The packaging script refuses to overwrite an existing app; move a previous custom build aside first. The original ArtCraft installation is not touched. This is not a notarized distribution release.

Tests:

```sh
SQLX_OFFLINE=true CARGO_PROFILE_DEV_DEBUG=0 cargo test -p openrouter_client
SQLX_OFFLINE=true CARGO_PROFILE_DEV_DEBUG=0 cargo test -p artcraft gateway_requires_tls
```

No keys, personal gateway configuration or generated images belong in the repository.

## API usage

Settings → Accounts → API usage shows provider-reported USD costs, a known total, a current-month total, unknown-cost counts, and the latest 30 generations. Tracking applies only to OpenRouter / Gateway jobs made by this app after the feature was installed. Earlier generations and usage in other apps/providers are excluded. Entries are stored locally under `~/OpenArtCraftStudio/api_usage`, without keys, prompts, or image data. Missing costs remain unknown, including failures; this is not an invoice. In a partially successful batch the reported cost covers returned images only.

## Branding

The original OpenArtCraftStudio icon is in `assets/branding`; its prompt and attribution are recorded there and in NOTICE. The macOS icon, app header and About panel use the new artwork.

## Provider catalog and connections

Settings → Accounts → Provider connections loads the provider directory from `foisalislambd/all-ai-provider-list` on GitHub, caches it on this Mac, and offers a manual refresh. Search by name, slug or category. The catalog is discovery metadata, not a guarantee of image API compatibility. Generic chat API URLs are deliberately not turned into image endpoints automatically.

Select a provider, enter its full compatible `/images/generations` endpoint, exact image model ID and its own API key. OpenRouter can use an empty endpoint for its native image API. Save a connection, then activate the saved connection. In Create Image choose **Configured provider**. The model override is the actual model sent, regardless of the model name shown by the base selector. The provider must support the requested options and base64 image responses; references additionally require `input_references`. Native non-compatible APIs require an adapter and are not implemented by importing their catalog entry.

The existing connection is migrated without changing its destination or key. Each profile has a separate secret in a private local file; key material is never returned to the frontend. A changed endpoint requires a new key. Profiles cannot be changed while queued or running image requests exist. Catalog refresh never changes saved connections. Usage rows identify the selected profile.

### Automatic model discovery

Selecting a provider or saved connection fetches its models automatically. Saved endpoint-bound keys stay in Rust; changing an endpoint never sends the old key to the new destination. Public catalog discovery sends no key. Save a new key/endpoint to retry authenticated discovery. Available models can be searched and selected, with manual model IDs still supported when a provider lacks a compatible models API. Selection fills the draft; save the connection to apply it.

The configured image endpoint's sibling `/models` is used for compatible APIs. Direct OpenRouter requests image-output models. 9router connections with the `openrouter/` prefix supplement the gateway's chat-only list with OpenRouter's public image catalog, preserving the routing prefix. Supplemental entries are labelled “public catalog”; they are not a guarantee of account access, pricing, or image-endpoint compatibility. Known text-only models are disabled; unknown capability is labelled explicitly. Refresh models reloads the list; stale responses from previously selected providers are ignored.

### Local images as references

The reference deck's Library / Select Image picker includes locally kept generations. It reads a selected image through the app's asset protocol and uses the existing reference-file upload flow, rather than treating a local ID as a cloud media token. Other library consumers retain their previous local-selection restrictions.

### Live image model menu

Create Image now offers a search field and native model select list of live image models for the configured OpenRouter connection or 9router OpenRouter route. It refreshes on focus and every five minutes, with a manual refresh button. The authoritative source is `/api/v1/images/models`, not the generic chat model catalog. Settings are generated from each model's typed capability descriptors: resolution, aspect ratio, quality, raster output format, background, image count (up to 10), and optional seed. Reference limits follow that same model descriptor. Vector-only outputs are excluded because this app's local image storage supports raster images.

Favorites, defaults and settings are stored locally per connection and model. Favorites sort first and can be filtered; model names show their provider route. Changing models restores that model's saved options, dropping values no longer present in the current capability descriptor. Unsupported controls are absent; leaving an option empty uses the provider default. A fresh server-side capability check validates options and reference counts before queueing. The dynamic slug and options are carried per request; the legacy global model override cannot replace them. The legacy model enum is used only as a queue compatibility identifier; the actual transmitted model and cost ledger use the dynamic slug; older task metadata still uses the compatibility identifier. Existing standard model menus remain available by selecting “Use standard model menu”.

9router's pinned OpenRouter image adapter additionally forwards an allowlist of exact dynamic options when `_openartcraft_image_options` is present, strips that internal marker and avoids inserting a legacy pixel size. This patch is maintained at `~/9router/patches/references/route.js` on amdserver; backups named `route.before-dynamic-*.js` are retained there. Re-evaluate the patch on any 9router image upgrade. Tests cover exact fractional resolution/aspect-ratio transport and the legacy adapter path. No paid generation is needed for these transport tests.

The menu uses ordinary keyboard-accessible inputs and native selects, wraps to the available width, and announces catalog status. It is an independent implementation; no Open WebUI code or assets were copied. The current menu exposes the active connection, not multiple simultaneously active provider profiles.

Local OpenRouter reference uploads validate raster signatures and successful decoding, reject files over 50 MB or 40 megapixels, and normalize JPEG orientation into the pixels before upload. PNG, GIF and WebP retain their bytes. Upload exceptions remove the pending card and show an actionable error. Model switches reject excessive references before enqueueing; backend validation also checks required minimums. Existing structured provider errors preserve provider messages.

## Dynamic video models

Open **Create Video** for the provider video panel. **Standard video tools** switches back to the existing upstream interface. The active OpenRouter profile is reused, either direct or through its 9router route. Search by model name/ID, filter favorites, choose a per-connection default and set duration, resolution, aspect ratio, size, audio and seed when advertised. Settings are remembered per model/connection and revalidated against the live `/api/v1/videos/models` catalog before submitting. First/last frame uploads are offered only for advertised frame roles (PNG/JPEG/WebP, at most 20 MB each). Each role also has a **Choose first/last frame from library** button. Select one image and click **Use selected**; locally generated images are included. The full-size file is read and validated, rather than passing a library ID as a video reference. First and last frames are chosen independently.

The panel supports text-to-video and frame-based image-to-video generation. Models requiring audio or video inputs, models used only for editing/upscaling, and image-required models without supported frame roles are excluded. General reference-to-video, editing, extension and audio uploads are not implemented in this panel. Provider-specific combinations of otherwise valid options can still be rejected by the upstream service.

Each click submits once. Local task records under `~/OpenArtCraftStudio/video_generations/` retain the provider job ID, original connection and gateway account identifier. Status is refreshed every 30 seconds while the video page is open; reopening resumes polling existing jobs, not submission. An interrupted submission whose response was lost is shown as needing attention: inspect the provider dashboard before creating another job. Download errors remain retryable without another generation charge. Do not delete the original profile/key while its jobs are pending.

Completed MP4 files (up to 1 GB each) are saved beside their task records and played in **Local videos and tasks** on the video page. They are separate from the upstream cloud library and image gallery. Provider-reported video cost appears on each task card; absent costs remain unknown. The existing Settings API ledger still covers image jobs. Only the first output of each video job is downloaded.

API credentials are attached only to the exact configured API origin and video path; redirects are refused. Direct OpenRouter uses the returned authenticated content URL. For 9router, `scripts/patch-9router-video-content.py INPUT_CHUNK OUTPUT_CHUNK` adds an authenticated binary-content route to the pinned video adapter, with `scripts/test-9router-video-content.cjs OUTPUT_CHUNK` as a no-network transport check. The deployed patched chunk is mounted read-only at `/app/.next/server/chunks/9562.js`; the source is `~/9router/patches/video-content.js` on amdserver. The patch refuses unexpected source anchors. Review and regenerate it when upgrading 9router; do not assume chunk names are stable.

Validation includes model-option/frame checks, credential-origin rejection and a mock HTTP lifecycle that restores a completed local task after polling/downloading without issuing a POST. No paid video generation was used for this update.

### Video reference material

Choose **Video input → Reference material** to add image, video or audio references from upload or the library. See [workflow and model/provider limitations](docs/video-reference-ui.md). Only the active input mode is submitted; frames and references are not mixed.
