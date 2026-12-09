# OpenArtCraftStudio

A personal macOS fork of ArtCraft with a configurable OpenRouter / OpenAI-compatible image gateway (including 9router). Based on Storytold ArtCraft. The OpenRouter implementation incorporates the original contributions from upstream PRs #2393 and #2562, with their commit authors preserved.

## Use

Open **Settings → Accounts → Image gateway**. Set an HTTPS image-generation endpoint, or an HTTP localhost endpoint forwarded over SSH, ending in `/images/generations`. Set a model prefix if your router requires it (for 9router OpenRouter: `openrouter/`). Add the gateway's API key in the OpenRouter API key field. Leave the endpoint blank to use OpenRouter directly.

In **Create Image**, select a supported model and choose **OpenRouter / Gateway** in the **Generation provider** list next to the model. For example, Nano Banana maps to `google/gemini-2.5-flash-image`. An optional model override in Settings replaces that mapping; the chosen upstream must support the requested image options.

Gateway generations are saved locally, even while signed into ArtCraft. Data lives in `~/OpenArtCraftStudio`, separate from the upstream app. Credentials must remain private and must never be committed. Provider billing still applies. The gateway supports text-to-image with base64 image responses; reference images are rejected explicitly because the tested 9router image adapter does not forward them. Other ArtCraft features retain their own account/provider requirements. This integration does not install an offline model.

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
