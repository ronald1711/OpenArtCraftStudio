# OpenArtCraftStudio

<img src="assets/branding/openartcraftstudio.png" alt="OpenArtCraftStudio icon" width="128" />

A personal macOS fork of [ArtCraft](https://github.com/storytold/artcraft), with image and video generation through your own OpenRouter API key or a compatible 9router gateway. It installs as a separate desktop app and keeps its data separate from ArtCraft.

## What this fork adds

- **Live video model menu:** search, favorites and saved settings for OpenRouter video generation; submit, resume status checks and save finished MP4 files locally. Supported first/last frames, audio and duration controls follow each model. See [video setup and scope](OPENARTCRAFTSTUDIO.md#dynamic-video-models).
- **Live image model menu:** discover models from OpenRouter's image catalog, search names or IDs, mark favorites and choose a default for each connection.
- **Model-specific settings:** resolution, aspect ratio, quality, output format, background, image count and seed appear only when advertised by the model. Settings are remembered per model and connection and checked again before generation.
- **Reference images:** use uploads or locally generated images from Select Image. The selected model controls reference limits. Local OpenRouter uploads validate raster files and normalize JPEG orientation.
- **Provider connections:** save separate endpoints and credentials, activate a connection, and discover its models. The provider directory is for discovery; not every listed provider has a compatible image API.
- **API usage:** view provider-reported USD costs in Settings → Accounts. Unknown costs stay unknown; this is not an invoice.
- **Independent Mac app:** custom icon, separate data directory and no automatic replacement by upstream ArtCraft updates.

## Getting started

1. [Build the macOS app](OPENARTCRAFTSTUDIO.md#build-on-macos). This repository currently provides a local, ad-hoc signed build workflow, not a notarized installer.
2. Open **Settings → Accounts** and configure your image connection. Leave the endpoint empty for direct OpenRouter, or enter a compatible gateway's full `/images/generations` endpoint and its own key.
3. For an OpenRouter route through 9router, use the `openrouter/` model prefix. See the [gateway compatibility notes](OPENARTCRAFTSTUDIO.md#live-image-model-menu).
4. Open **Create Image → Provider image model**, search for a model and choose its settings. **Favorite**, **Favorites only** and **Set as default** organize your menu.
5. Add your prompt and optional references, then generate. Results are saved locally; API charges depend on your provider.

The catalog refreshes when the app regains focus, every five minutes and through **Refresh models**. For example, Seedream 5.0 Pro is selectable when listed by the image catalog; its current capabilities determine the available settings. Catalog presence does not guarantee account access or a successful generation.

## Scope and limitations

- The dynamic capability menu currently supports the **active OpenRouter connection**, directly or through the configured 9router route. Other providers retain manual model configuration and supported model discovery.
- 9router requires a compatible image adapter. The deployment described in the guide uses a pinned patch for reference images and exact model settings; stock installations are not assumed compatible.
- Only raster-output models are offered in this menu. Chat models and models that only read images are not image generators.
- Other upstream tools, including the standard video interface and 3D tools, keep their own account/provider requirements. This fork does not make all upstream tools work through OpenRouter.
- API billing is separate from ChatGPT or Claude subscriptions. No offline model is installed by this integration.
- Data and credentials live under `~/OpenArtCraftStudio`. Never commit credentials, private endpoints or generated user content.

## Documentation and development

- [Setup, build instructions, API costs and technical limitations](OPENARTCRAFTSTUDIO.md)
- [Fork changes and validation](docs/openartcraft-changelog.md)
- [Upstream development setup](_docs/dev_setup.md)
- [Attribution](NOTICE), [MIT license](LICENSE-MIT) and [Apache 2.0 license](LICENSE-APACHE)

Implemented using the existing React/Tauri frontend and Rust provider clients. The model-menu improvements are independently implemented; this fork does not embed Open WebUI. Original upstream contributions and their authors remain in Git history.
