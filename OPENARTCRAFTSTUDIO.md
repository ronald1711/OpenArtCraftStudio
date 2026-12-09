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
