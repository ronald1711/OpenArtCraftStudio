# Video reference material

## Interface rationale

Public Higgsfield help articles describe a model-first workflow, separate Frames/References modes, media previews, and duration/resolution controls. These interaction ideas inform our own implementation; no proprietary source, assets or interface copy is used. Our existing React/Tauri interface is retained for compatibility with the installed fork.

Sources consulted 2026-12-09:
- https://higgsfield.ai/blog/happy-wan-on-higgsfield
- https://higgsfield.ai/creator-hub/help-center/getting-started/how-do-i-create-my-first-generation
- https://openrouter.ai/docs/api/api-reference/video-generation/submit-a-video-generation-request

## Use

In Video studio choose a model, then under Add your inspiration choose Reference material. Add images, video or audio using a file upload or the corresponding library button. Locally generated images and downloaded local video jobs are included. Each selected item has a numbered preview and removal button. Describe its purpose in the prompt.

Frames and references are separate modes: only the active mode's media are submitted. Switching mode retains the inactive selection; switching model clears it. Some providers reject combinations or silently prioritize frames, so the app does not combine them.

The catalog identifies input modalities, but does not publish a universal reference-support flag or uniform limits. The interface displays this limitation and the model description. Provider validation remains authoritative; a listed input type does not guarantee reference-to-video support. Audio-required avatar models and editing/extension tasks remain excluded from this generation panel.

Local application limits are 12 reference files, 20 MB each, 60 MB total. Images: PNG/JPEG/WebP; video: MP4/WebM; audio: MP3/WAV/M4A/Ogg. Files are encoded locally and sent only on Generate. No external reference URLs or library identifiers are sent. The library retrieves the full file, not its preview. Controls use native labeled input/select/button semantics and the existing keyboard-accessible library dialog.

## Provider contract

References use `input_references` with typed `image_url`, `video_url` or `audio_url` objects. Frame requests use the documented `image_url` wrapper and `frame_type`. Existing polling, job persistence, error reporting and download behavior are shared.

## Video studio layout

A compact left composer contains model selection, inspiration and prompt. Model search and output settings expand on demand. A separate results panel shows local jobs, playback and costs; an empty-state card explains the next step. At widths below 900px the panels stack. The frame/reference control is a labeled group of pressed-state buttons, reachable by keyboard. Original CSS artwork and theme tokens provide visual structure without using Higgsfield assets.


## Mentioning references in the prompt

Attach files first. Click a reference chip below the prompt, or type `@` to filter the chips. `@image1`, `@video1`, and `@audio1` refer to their attached media; in frame mode use `@startframe` and `@endframe`. Example: “Animate the person in @image1 using the movement in @video1.” Image studio also supports image mentions.

Aliases remain bound to the selected file when the list is reordered. Removing a mentioned file (or switching to a mode where it is inactive) blocks submission until the mention is removed or corrected. The app translates mentions into descriptions of the actual attachment positions; these are not provider-native handles and model adherence is not guaranteed. No additional generation request is made for this translation.
