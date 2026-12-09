import {
  useReferenceMentions,
  resolveReferenceMentions,
  ReferenceMentionPicker,
  type MentionSource,
} from "@storyteller/ui-promptbox";
import "./video-workspace.css";
import { GalleryModal, type GalleryItem } from "@storyteller/ui-gallery-modal";
import { useLocalGenerations } from "@storyteller/tauri-api";
import { localGenerationsToGalleryItems } from "@storyteller/ui-generation-list";
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useMemo, useRef, useState } from "react";

type Rule = { type: string; values?: (string | number)[] };
type Model = {
  id: string;
  name: string;
  input_modalities?: { type: string }[];
  description?: string;
  supported_frame_images?: string[];
  required_input_modalities?: string[];
  supported_tasks?: string[];
  output_modalities?: {
    type: string;
    supported_parameters: Record<string, Rule>;
  }[];
  pricing_skus?: Record<string, string>;
};
type Job = {
  id: string;
  model: string;
  prompt: string;
  status: string;
  error?: string;
  asset_url?: string;
  cost_usd?: number;
  created: string;
};
type Settings = Record<string, string | number | boolean>;
type Saved = {
  favorites: string[];
  defaults: Record<string, string>;
  settings: Record<string, Settings>;
};
const storage = "openartcraft-video-menu-v1";
function readSaved(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(storage) || "{}");
    return {
      favorites: v.favorites || [],
      defaults: v.defaults || {},
      settings: v.settings || {},
    };
  } catch {
    return { favorites: [], defaults: {}, settings: {} };
  }
}
const controls =
  "rounded border border-ui-controls-border bg-ui-controls p-2 text-base-fg";
export function videoRules(model?: Model) {
  return (
    model?.output_modalities?.find((m) => m.type === "video")
      ?.supported_parameters || {}
  );
}
export function sanitizeVideoSettings(model: Model, saved: Settings) {
  const caps = videoRules(model);
  return Object.fromEntries(
    Object.entries(saved || {}).filter(
      ([key, value]) =>
        caps[key] &&
        (caps[key].values
          ? caps[key].values!.includes(value as string | number)
          : key === "generate_audio"
            ? typeof value === "boolean"
            : key === "seed" &&
              typeof value === "number" &&
              Number.isSafeInteger(value) &&
              value >= 0),
    ),
  );
}

export function DynamicVideoModels() {
  const localImages = useLocalGenerations();
  const localItems = useMemo(
    () => localGenerationsToGalleryItems(localImages),
    [localImages],
  );
  const [inputMode, setInputMode] = useState("frames");
  const [libraryRole, setLibraryRole] = useState<string | null>(null);
  const [librarySelection, setLibrarySelection] = useState<string[]>([]);
  const [libraryBusy, setLibraryBusy] = useState(false);
  const [libraryError, setLibraryError] = useState("");

  const [models, setModels] = useState<Model[]>([]),
    [selected, setSelected] = useState(""),
    [scope, setScope] = useState(""),
    [provider, setProvider] = useState("");
  const [saved, setSaved] = useState<Saved>(readSaved),
    [params, setParams] = useState<Settings>({}),
    [query, setQuery] = useState(""),
    [favoritesOnly, setFavoritesOnly] = useState(false);
  const [prompt, setPrompt] = useState(""),
    [frames, setFrames] = useState<Record<string, string>>({}),
    [jobs, setJobs] = useState<Job[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false);
  const promptEditor = useRef<HTMLTextAreaElement>(null);
  const mentionSources: MentionSource[] = Object.entries(frames)
    .filter(([role]) =>
      inputMode === "references"
        ? role.startsWith("ref:")
        : !role.startsWith("ref:"),
    )
    .map(([role, url], i) => ({
      id: role,
      kind: (role.startsWith("ref:")
        ? role.split(":")[1]
        : role === "first_frame"
          ? "startframe"
          : "endframe") as MentionSource["kind"],
      preview:
        role.startsWith("ref:video:") || role.startsWith("ref:audio:")
          ? undefined
          : url,
      description: role.startsWith("ref:")
        ? `reference ${i + 1} (${role.split(":")[1]})`
        : role === "first_frame"
          ? "the start frame"
          : "the end frame",
    }));
  const mentions = useReferenceMentions(mentionSources);
  const selectedRef = useRef(selected),
    scopeRef = useRef(scope),
    savedRef = useRef(saved),
    polling = useRef(false),
    mounted = useRef(true);
  selectedRef.current = selected;
  savedRef.current = saved;
  useEffect(() => {
    try {
      localStorage.setItem(storage, JSON.stringify(saved));
    } catch {
      /* Keep working for this session. */
    }
  }, [saved]);
  async function load() {
    setLoading(true);
    try {
      const config = await invoke<{
        provider_id: string;
        endpoint: string;
        model_prefix: string;
      }>("gateway_config_command");
      if (config.endpoint && config.model_prefix !== "openrouter/")
        throw new Error(
          "Activate an OpenRouter connection in Settings → Accounts to use this video menu.",
        );
      const key = JSON.stringify([
        config.provider_id,
        config.endpoint,
        config.model_prefix,
      ]);
      const catalog = await invoke<{ data: Model[] }>("video_models_command");
      const rows = catalog.data.filter(
        (m) =>
          m.output_modalities?.some((m) => m.type === "video") &&
          (!m.supported_tasks || m.supported_tasks.includes("generate")) &&
          !m.required_input_modalities?.some(
            (t) => !["text", "image"].includes(t),
          ) &&
          (!m.required_input_modalities?.includes("image") ||
            m.supported_frame_images?.length),
      );
      if (!mounted.current) return;
      if (scopeRef.current !== key) setFrames({});
      const id =
        scopeRef.current === key
          ? selectedRef.current
          : savedRef.current.defaults[key] || "";
      const model = rows.find((m) => m.id === id);
      setModels(rows);
      setScope(key);
      scopeRef.current = key;
      setSelected(model ? id : "");
      setParams(
        model
          ? sanitizeVideoSettings(
              model,
              savedRef.current.settings[`${key}:${id}`],
            )
          : {},
      );
      setProvider(
        config.endpoint ? "OpenRouter via gateway" : "OpenRouter direct",
      );
      setError("");
    } catch (e) {
      if (mounted.current) {
        setError(String(e));
        setModels([]);
        setSelected("");
      }
    } finally {
      if (mounted.current) setLoading(false);
    }
  }
  async function refreshJobs(refresh = true) {
    if (polling.current) return;
    polling.current = true;
    try {
      const result = await invoke<Job[]>("video_jobs_command", { refresh });
      if (mounted.current) setJobs(result);
    } catch (e) {
      if (mounted.current) setError(String(e));
    } finally {
      polling.current = false;
    }
  }
  useEffect(() => {
    mounted.current = true;
    void load();
    void refreshJobs(false);
    const timer = setInterval(() => void refreshJobs(), 30000);
    const catalogTimer = setInterval(() => void load(), 300000);
    const focus = () => {
      void load();
      void refreshJobs();
    };
    window.addEventListener("focus", focus);
    return () => {
      mounted.current = false;
      clearInterval(timer);
      clearInterval(catalogTimer);
      window.removeEventListener("focus", focus);
    };
  }, []);
  const model = models.find((m) => m.id === selected),
    rules = videoRules(model),
    key = `${scope}:${selected}`;
  const filtered = models
    .filter(
      (m) =>
        (!favoritesOnly || saved.favorites.includes(`${scope}:${m.id}`)) &&
        `${m.name} ${m.id}`.toLowerCase().includes(query.toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(saved.favorites.includes(`${scope}:${b.id}`)) -
          Number(saved.favorites.includes(`${scope}:${a.id}`)) ||
        a.name.localeCompare(b.name),
    );
  const shown =
    model && !filtered.some((m) => m.id === selected)
      ? [model, ...filtered]
      : filtered;
  function update(
    keyName: string,
    value: string | number | boolean | undefined,
  ) {
    const next = { ...params };
    if (value === undefined) delete next[keyName];
    else next[keyName] = value;
    setParams(next);
    setSaved((old) => ({ ...old, settings: { ...old.settings, [key]: next } }));
  }
  async function frame(role: string, file?: File) {
    if (!file) {
      setFrames((old) => {
        const next = { ...old };
        delete next[role];
        return next;
      });
      return;
    }
    const targetModel = selectedRef.current;
    const kind = role.startsWith("ref:") ? role.split(":")[1] : "image";
    try {
      const allowed: Record<string, string[]> = {
        image: ["image/png", "image/jpeg", "image/webp"],
        video: ["video/mp4", "video/webm"],
        audio: [
          "audio/mpeg",
          "audio/wav",
          "audio/x-wav",
          "audio/mp4",
          "audio/ogg",
        ],
      };
      if (file.size > 20 * 1024 * 1024 || !allowed[kind]?.includes(file.type))
        throw new Error("Unsupported format or file larger than 20 MB.");
      if (kind === "image") {
        const bitmap = await createImageBitmap(file, {
          imageOrientation: "from-image",
        });
        bitmap.close();
      }
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read frame image"));
        reader.readAsDataURL(file);
      });
      if (selectedRef.current !== targetModel)
        throw new Error("Model changed; select the frame again.");
      setFrames((old) => ({ ...old, [role]: data }));
      return true;
    } catch (e) {
      setError(String(e));
      return false;
    }
  }
  async function useLibraryFrame(items: GalleryItem[]) {
    const item = items[0],
      role = libraryRole;
    if (!item || !role) return;
    setLibraryBusy(true);
    setLibraryError("");
    try {
      if (!item.fullImage) throw new Error("This image has no full-size file.");
      const response = await fetch(item.fullImage);
      if (!response.ok)
        throw new Error(
          "Cannot read the library image. Try downloading it and using Choose File.",
        );
      const blob = await response.blob();
      if (!(await frame(role, new File([blob], item.id, { type: blob.type }))))
        throw new Error(
          "Could not use this material. Check the format and the 20 MB file limit.",
        );
      setLibraryRole(null);
      setLibrarySelection([]);
    } catch (e) {
      setLibraryError(String(e));
    } finally {
      setLibraryBusy(false);
    }
  }

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await invoke<Job>("video_submit_command", {
        request: {
          model: selected,
          prompt: resolveReferenceMentions(prompt, mentions),
          parameters: params,
          references:
            inputMode === "references"
              ? Object.entries(frames)
                  .filter(([role]) => role.startsWith("ref:"))
                  .map(([role, url]) => ({
                    type: `${role.split(":")[1]}_url`,
                    [`${role.split(":")[1]}_url`]: { url },
                  }))
              : [],
          frames: (inputMode === "frames"
            ? Object.entries(frames).filter(
                ([role]) => !role.startsWith("ref:"),
              )
            : []
          ).map(([frame_type, url]) => ({
            frame_type,
            url,
          })),
        },
      });
      await refreshJobs(false);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="video-workspace text-base-fg">
      <header className="video-workspace-header">
        <div>
          <span className="video-eyebrow">CREATIVE WORKSPACE</span>
          <h1>Video studio</h1>
          <p>Bring your ideas to life, one scene at a time.</p>
        </div>
        <span className="video-provider">{provider}</span>
      </header>
      <div className="video-workspace-grid">
        <div className="video-composer">
          <h2 className="video-section-title">
            01 <span>Choose your model</span>
          </h2>
          <details className="video-discovery">
            <summary>
              Find a model <span>{models.length} available</span>
            </summary>
            <div className="flex flex-wrap items-center gap-2">
              <input
                className={controls}
                type="search"
                aria-label="Search video models"
                placeholder="Search name or model ID"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <label>
                <input
                  type="checkbox"
                  checked={favoritesOnly}
                  onChange={(e) => setFavoritesOnly(e.target.checked)}
                />{" "}
                Favorites only
              </label>
              <button
                className={controls}
                disabled={loading}
                onClick={() => void load()}
              >
                Refresh models
              </button>
              <span role="status">
                {loading
                  ? "Loading models…"
                  : `${models.length} generation models · ${filtered.length} matches`}
              </span>
            </div>
          </details>
          <label className="block">
            Model
            <select
              className={`${controls} mt-1 block w-full`}
              value={selected}
              onChange={(e) => {
                const m = models.find((m) => m.id === e.target.value);
                setSelected(e.target.value);
                setFrames({});
                setParams(
                  m
                    ? sanitizeVideoSettings(
                        m,
                        saved.settings[`${scope}:${m.id}`],
                      )
                    : {},
                );
              }}
            >
              <option value="">Choose a video model</option>
              {shown.map((m) => (
                <option key={m.id} value={m.id}>
                  {saved.favorites.includes(`${scope}:${m.id}`) ? "★ " : ""}
                  {m.name} · {provider}
                </option>
              ))}
            </select>
          </label>
          {model && (
            <>
              <div className="video-model-actions">
                <button
                  className={controls}
                  aria-pressed={saved.favorites.includes(key)}
                  onClick={() =>
                    setSaved((old) => ({
                      ...old,
                      favorites: old.favorites.includes(key)
                        ? old.favorites.filter((v) => v !== key)
                        : [...old.favorites, key],
                    }))
                  }
                >
                  {saved.favorites.includes(key) ? "★ Favorited" : "☆ Favorite"}
                </button>
                <button
                  className={controls}
                  onClick={() =>
                    setSaved((old) => ({
                      ...old,
                      defaults: {
                        ...old.defaults,
                        [scope]:
                          old.defaults[scope] === selected ? "" : selected,
                      },
                    }))
                  }
                >
                  {saved.defaults[scope] === selected
                    ? "Clear default"
                    : "Set as default"}
                </button>
              </div>
              <details className="video-settings">
                <summary>
                  Output settings{" "}
                  <span>
                    {[
                      params.duration ? `${params.duration}s` : "",
                      params.resolution,
                      params.aspect_ratio,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Provider defaults"}
                  </span>
                </summary>
                <div className="video-settings-grid">
                  {Object.entries(rules)
                    .filter(
                      ([k, r]) =>
                        [
                          "resolution",
                          "aspect_ratio",
                          "duration",
                          "quality",
                          "size",
                        ].includes(k) && r.values,
                    )
                    .map(([k, r]) => (
                      <label key={k}>
                        {k.replaceAll("_", " ")}
                        <select
                          className={`${controls} block`}
                          value={String(params[k] ?? "")}
                          onChange={(e) =>
                            update(
                              k,
                              e.target.value === ""
                                ? undefined
                                : r.values!.find(
                                    (v) => String(v) === e.target.value,
                                  ),
                            )
                          }
                        >
                          <option value="">Provider default</option>
                          {r.values!.map((v) => (
                            <option key={String(v)} value={String(v)}>
                              {String(v)}
                              {k === "duration" ? " seconds" : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  {rules.generate_audio && (
                    <label>
                      Audio
                      <select
                        className={`${controls} block`}
                        value={String(params.generate_audio ?? "")}
                        onChange={(e) =>
                          update(
                            "generate_audio",
                            e.target.value === ""
                              ? undefined
                              : e.target.value === "true",
                          )
                        }
                      >
                        <option value="">Provider default</option>
                        <option value="true">On</option>
                        <option value="false">Off</option>
                      </select>
                    </label>
                  )}
                  {rules.seed && (
                    <label>
                      Seed (optional)
                      <input
                        className={`${controls} block w-36`}
                        type="number"
                        min="0"
                        step="1"
                        value={String(params.seed ?? "")}
                        onChange={(e) =>
                          update(
                            "seed",
                            e.target.value ? Number(e.target.value) : undefined,
                          )
                        }
                      />
                    </label>
                  )}
                </div>
              </details>
              <h2 className="video-section-title">
                02 <span>Add your inspiration</span>
              </h2>
              <div className="video-inputs">
                <div className="video-reference-section">
                  <div
                    className="video-mode-switch"
                    role="group"
                    aria-label="Video input"
                  >
                    <button
                      type="button"
                      aria-pressed={inputMode === "frames"}
                      onClick={() => setInputMode("frames")}
                    >
                      Start / end frames
                    </button>
                    <button
                      type="button"
                      aria-pressed={inputMode === "references"}
                      onClick={() => setInputMode("references")}
                    >
                      Reference material
                    </button>
                  </div>
                  {inputMode === "references" && (
                    <>
                      <p className="video-hint">
                        Keep your character, product or style consistent across
                        scenes.
                      </p>
                      <details className="video-help">
                        <summary>Supported files & model guidance</summary>
                        <p>{model.description}</p>
                        <p>
                          Up to 12 references, 20 MB per file and 60 MB total.
                          Reference support varies by provider. Only the active
                          input mode is sent.
                        </p>
                      </details>
                      {["image", "video", "audio"]
                        .filter((kind) =>
                          model.input_modalities?.some((m) => m.type === kind),
                        )
                        .map((kind) => (
                          <div key={kind} className="video-reference-upload">
                            <label className="block">
                              Add {kind} reference
                              <input
                                type="file"
                                aria-label={`Upload ${kind} reference`}
                                accept={
                                  kind === "image"
                                    ? "image/png,image/jpeg,image/webp"
                                    : kind === "video"
                                      ? "video/mp4,video/webm"
                                      : "audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/ogg"
                                }
                                onChange={(e) => {
                                  if (e.target.files?.[0])
                                    void frame(
                                      `ref:${kind}:${crypto.randomUUID()}`,
                                      e.target.files[0],
                                    );
                                  e.target.value = "";
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              className={controls}
                              onClick={() => {
                                setLibraryRole(
                                  `ref:${kind}:${crypto.randomUUID()}`,
                                );
                                setLibrarySelection([]);
                                setLibraryError("");
                              }}
                            >
                              Choose {kind} reference from library
                            </button>
                          </div>
                        ))}
                      <div className="flex flex-wrap gap-3">
                        {Object.entries(frames)
                          .filter(([role]) => role.startsWith("ref:"))
                          .map(([role, url], i) => (
                            <div key={role} className="video-reference-card">
                              <p>
                                Reference {i + 1} · {role.split(":")[1]}
                              </p>
                              {role.startsWith("ref:image:") ? (
                                <img
                                  src={url}
                                  alt={`Reference ${i + 1}`}
                                  className="h-28 w-full object-contain"
                                />
                              ) : role.startsWith("ref:video:") ? (
                                <video src={url} controls className="w-full" />
                              ) : (
                                <audio src={url} controls className="w-full" />
                              )}
                              <button
                                type="button"
                                className={controls}
                                onClick={() => void frame(role)}
                              >
                                Remove reference {i + 1}
                              </button>
                            </div>
                          ))}
                      </div>
                    </>
                  )}
                </div>
                {inputMode === "frames" &&
                  model.supported_frame_images
                    ?.filter((r) => ["first_frame", "last_frame"].includes(r))
                    .map((role) => (
                      <div key={role} className="video-frame-card">
                        <strong>
                          {role === "first_frame" ? "Start frame" : "End frame"}
                        </strong>
                        {!frames[role] && (
                          <div
                            className="video-frame-placeholder"
                            aria-hidden="true"
                          >
                            ＋
                          </div>
                        )}
                        <input
                          className="block max-w-full"
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) =>
                            void frame(role, e.target.files?.[0])
                          }
                        />
                        <button
                          type="button"
                          className={controls}
                          onClick={() => {
                            setLibraryRole(role);
                            setLibrarySelection([]);
                            setLibraryError("");
                          }}
                        >
                          Choose {role === "first_frame" ? "first" : "last"}{" "}
                          frame from library
                        </button>
                        {frames[role] && (
                          <>
                            <img
                              src={frames[role]}
                              className="video-frame-preview"
                              alt={role}
                            />
                            <button
                              className={controls}
                              onClick={() => void frame(role)}
                            >
                              Remove frame
                            </button>
                          </>
                        )}
                      </div>
                    ))}
              </div>
              <h2 className="video-section-title">
                03 <span>Describe your scene</span>
              </h2>
              <label className="video-prompt-label">
                <span className="sr-only">Video prompt</span>
                <textarea
                  ref={promptEditor}
                  className={`${controls} mt-1 block min-h-28 w-full`}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Describe the action, camera movement and atmosphere…"
                />
              </label>
              <ReferenceMentionPicker
                mentions={mentions}
                prompt={prompt}
                onChange={setPrompt}
                editor={promptEditor}
              />
              <button
                className="video-generate"
                disabled={busy || !prompt.trim()}
                onClick={() => void submit()}
              >
                {busy ? "Submitting once…" : "Generate video"}
              </button>
              <p className="video-hint video-charge-note">
                API charges apply when you generate. Settings are saved for this
                model.
              </p>
            </>
          )}
          {error && (
            <p role="alert" className="rounded border p-3">
              {error}
            </p>
          )}
        </div>
        <aside className="video-results">
          <div className="video-results-header">
            <div>
              <span className="video-eyebrow">YOUR CREATIONS</span>
              <h2>Videos & activity</h2>
            </div>
            <button className={controls} onClick={() => void refreshJobs()}>
              Refresh status
            </button>
          </div>
          <p className="video-hint">
            Your clips are saved locally. Active jobs update automatically.
          </p>
          {jobs.length === 0 && (
            <div className="video-empty">
              <div className="video-empty-art" aria-hidden="true">
                <span>▶</span>
              </div>
              <h3>Your next scene starts here</h3>
              <p>
                Choose a model, add an image or reference, and describe what
                happens next.
              </p>
              <div className="video-empty-tags">
                <span>Character stories</span>
                <span>Product films</span>
                <span>Cinematic scenes</span>
              </div>
            </div>
          )}
          <div className="video-job-grid">
            {jobs.map((job) => (
              <article key={job.id} className="video-job-card">
                <h3>{job.model}</h3>
                <p role="status">
                  {job.status}
                  {job.cost_usd != null
                    ? ` · $${job.cost_usd.toFixed(4)}`
                    : " · cost unknown"}
                </p>
                {job.asset_url && (
                  <video
                    controls
                    preload="metadata"
                    src={job.asset_url}
                    className="w-full"
                  />
                )}
                <p className="whitespace-pre-wrap text-sm">{job.prompt}</p>
                {job.error && <p role="alert">{job.error}</p>}
                <p className="break-all text-xs">{job.id}</p>
              </article>
            ))}
          </div>
        </aside>
      </div>
      <GalleryModal
        key={libraryRole || "closed"}
        isOpen={libraryRole !== null}
        onClose={() => {
          if (!libraryBusy) setLibraryRole(null);
        }}
        mode="select"
        forceFilter={
          libraryRole?.startsWith("ref:video:")
            ? "video"
            : libraryRole?.startsWith("ref:audio:")
              ? "audio"
              : "image"
        }
        localItems={[
          ...localItems,
          ...jobs
            .filter((j) => j.asset_url)
            .map((j) => ({
              id: j.id,
              label: j.prompt,
              thumbnail: null,
              fullImage: j.asset_url!,
              createdAt: j.created,
              mediaClass: "video",
              modelId: j.model,
            })),
        ]}
        allowLocalSelection
        maxSelections={1}
        selectedItemIds={librarySelection}
        onSelectItem={(id) =>
          setLibrarySelection((old) => (old.includes(id) ? [] : [id]))
        }
        onUseSelected={(items) => void useLibraryFrame(items)}
        useSelectedLoading={libraryBusy}
      />
      {libraryError && (
        <div
          role="alert"
          className="fixed bottom-4 left-1/2 z-[10000] max-w-lg -translate-x-1/2 rounded border bg-ui-controls p-3 text-base-fg"
        >
          {libraryError}
        </div>
      )}
    </section>
  );
}
