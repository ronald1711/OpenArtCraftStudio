import { validSettings } from "./dynamicImageSettings";
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { ImageModel, IMAGE_MODELS } from "@storyteller/model-list";
import { GenerationProvider } from "@storyteller/api-enums";

type Rule = { type: string; values?: string[]; min?: number; max?: number };
type Entry = {
  id: string;
  name: string;
  image_support: boolean | null;
  supported_parameters: Record<string, Rule> | null;
  catalog_only: boolean;
};
type Config = {
  provider_id: string;
  endpoint: string;
  model_prefix: string;
  model_override: string;
};
const STORAGE_KEY = "openartcraft-image-menu-v1";
type Preferences = {
  favorites: string[];
  defaults: Record<string, string>;
  settings: Record<string, Record<string, string | number>>;
};
function readPreferences(): Preferences {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      favorites: Array.isArray(value.favorites)
        ? value.favorites.filter((id: unknown) => typeof id === "string")
        : [],
      defaults:
        value.defaults && typeof value.defaults === "object"
          ? value.defaults
          : {},
      settings:
        value.settings && typeof value.settings === "object"
          ? value.settings
          : {},
    };
  } catch {
    return { favorites: [], defaults: {}, settings: {} };
  }
}
export type DynamicImage = {
  model: string;
  parameters: Record<string, string | number>;
};

export function useDynamicImageModels() {
  const [models, setModels] = useState<Entry[]>([]);
  const [selected, setSelected] = useState("");
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const [parameters, setParameters] = useState<Record<string, string | number>>(
    {},
  );
  const [preferences, setPreferences] = useState(readPreferences);
  const preferencesRef = useRef(preferences);
  const [connection, setConnection] = useState("");
  const connectionRef = useRef("");
  const [providerLabel, setProviderLabel] = useState("");
  const [query, setQuery] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  useEffect(() => {
    preferencesRef.current = preferences;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      /* Session preferences still work when storage is unavailable. */
    }
  }, [preferences]);
  const [status, setStatus] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let loading = false;
    async function load() {
      if (loading) return;
      loading = true;
      try {
        const config = await invoke<Config>("gateway_config_command");
        const scope = JSON.stringify([
          config.provider_id,
          config.endpoint,
          config.model_prefix,
        ]);
        if (cancelled) return;
        const changed = connectionRef.current !== scope;
        connectionRef.current = scope;
        setConnection(scope);
        setProviderLabel(
          config.endpoint ? "OpenRouter via gateway" : "OpenRouter direct",
        );
        if (changed) {
          setModels([]);
          setSelected("");
          setParameters({});
        }
        if (config.endpoint && config.model_prefix !== "openrouter/") {
          if (!cancelled) {
            setModels([]);
            setStatus(
              "This connection does not advertise verified image settings. Use its manual model configuration.",
            );
          }
          return;
        }
        const rows = await invoke<Entry[]>("provider_models_command", {
          config,
        });
        if (!cancelled) {
          const images = rows.filter(
            (m) =>
              m.image_support === true &&
              m.supported_parameters &&
              Object.keys(m.supported_parameters).length > 0 &&
              (!m.supported_parameters.output_format?.values ||
                m.supported_parameters.output_format.values.some((v) =>
                  ["png", "jpeg", "webp", "gif"].includes(v),
                )),
          );
          setModels(images);
          setStatus(
            `${images.length} image models · settings supplied by OpenRouter`,
          );
          const id = changed
            ? preferencesRef.current.defaults[scope] || ""
            : selectedRef.current;
          const chosen = images.find((m) => m.id === id);
          setSelected(chosen ? id : "");
          setParameters(
            chosen
              ? validSettings(
                  chosen,
                  preferencesRef.current.settings[`${scope}:${id}`],
                )
              : {},
          );
        }
      } catch (e) {
        if (!cancelled) setStatus(String(e));
      } finally {
        loading = false;
      }
    }
    void load();
    const focus = () => {
      void load();
    };
    window.addEventListener("focus", focus);
    const timer = setInterval(focus, 300000);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", focus);
      clearInterval(timer);
    };
  }, [refresh]);
  const entry = models.find((m) => m.id === selected);
  const model = useMemo(() => {
    if (!entry) return undefined;
    const base = IMAGE_MODELS.find((m) => m.tauriId === "nano_banana")!;
    return new ImageModel({
      ...base,
      id: `dynamic:${entry.id}`,
      fullName: entry.name,
      selectorName: entry.name,
      providers: [GenerationProvider.OpenRouter],
      canUseImagePrompt:
        (entry.supported_parameters?.input_references?.max ?? 0) > 0,
      maxImagePromptCount:
        entry.supported_parameters?.input_references?.max ?? 0,
      maxGenerationCount: 1,
      defaultGenerationCount: 1,
      predefinedGenerationCounts: [1],
      canChangeResolution: false,
      canChangeAspectRatio: false,
      resolutions: [],
      aspectRatios: [],
      qualityOptions: [],
    });
  }, [entry]);
  const choose = (id: string) => {
    setSelected(id);
    const chosen = models.find((m) => m.id === id);
    setParameters(
      chosen
        ? validSettings(chosen, preferences.settings[`${connection}:${id}`])
        : {},
    );
  };
  const updateParameters = (
    update: (
      old: Record<string, string | number>,
    ) => Record<string, string | number>,
  ) => {
    const next = update(parameters);
    setParameters(next);
    setPreferences((old) => ({
      ...old,
      settings: { ...old.settings, [`${connection}:${selected}`]: next },
    }));
  };
  const favoriteKey = `${connection}:${selected}`;
  const filtered = models
    .filter(
      (m) =>
        (!favoritesOnly ||
          preferences.favorites.includes(`${connection}:${m.id}`)) &&
        `${m.name} ${m.id} ${providerLabel}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(preferences.favorites.includes(`${connection}:${b.id}`)) -
          Number(preferences.favorites.includes(`${connection}:${a.id}`)) ||
        a.name.localeCompare(b.name),
    );
  const displayed =
    entry && !filtered.some((m) => m.id === entry.id)
      ? [entry, ...filtered]
      : filtered;
  const request: DynamicImage | undefined = entry
    ? { model: entry.id, parameters }
    : undefined;
  const picker = (
    <div className="image-model-picker text-base-fg">
      <details className="video-discovery">
        <summary>Find a model</summary>
        <div className="image-model-search">
          <input
            aria-label="Search image models"
            type="search"
            placeholder="Search name or model ID…"
            className="w-56 max-w-full rounded border border-ui-controls-border bg-ui-controls p-2"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <label className="flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              checked={favoritesOnly}
              onChange={(e) => setFavoritesOnly(e.target.checked)}
            />
            Favorites only
          </label>
        </div>
      </details>
      <label htmlFor="live-image-model">Model</label>
      <select
        id="live-image-model"
        className="w-full rounded border border-ui-controls-border bg-ui-controls p-2"
        value={selected}
        onChange={(e) => choose(e.target.value)}
      >
        <option value="">Use standard model menu</option>
        {displayed.map((m) => (
          <option key={m.id} value={m.id}>
            {preferences.favorites.includes(`${connection}:${m.id}`)
              ? "★ "
              : ""}
            {m.name} · {providerLabel}
          </option>
        ))}
      </select>
      {entry && (
        <>
          <button
            type="button"
            className="rounded border border-ui-controls-border p-2"
            aria-pressed={preferences.favorites.includes(favoriteKey)}
            onClick={() =>
              setPreferences((old) => ({
                ...old,
                favorites: old.favorites.includes(favoriteKey)
                  ? old.favorites.filter((id) => id !== favoriteKey)
                  : [...old.favorites, favoriteKey],
              }))
            }
          >
            {preferences.favorites.includes(favoriteKey)
              ? "★ Favorited"
              : "☆ Favorite"}
          </button>
          <button
            type="button"
            className="rounded border border-ui-controls-border p-2"
            onClick={() =>
              setPreferences((old) => ({
                ...old,
                defaults: {
                  ...old.defaults,
                  [connection]:
                    old.defaults[connection] === selected ? "" : selected,
                },
              }))
            }
          >
            {preferences.defaults[connection] === selected
              ? "Clear default"
              : "Set as default"}
          </button>
        </>
      )}
      <button
        type="button"
        className="rounded border border-ui-controls-border p-2"
        onClick={() => setRefresh((n) => n + 1)}
      >
        Refresh models
      </button>
      <span role="status" className="text-xs">
        {status}
        {query || favoritesOnly ? ` · ${filtered.length} matches` : ""}
      </span>
      {entry && (
        <details className="video-settings">
          <summary>Output settings</summary>
          <div className="video-settings-grid">
            {Object.entries(entry.supported_parameters ?? {})
              .filter(
                ([key, rule]) =>
                  [
                    "resolution",
                    "aspect_ratio",
                    "quality",
                    "output_format",
                    "background",
                  ].includes(key) && rule.values,
              )
              .map(([key, rule]) => (
                <label key={key} className="flex flex-col text-xs">
                  {key.replaceAll("_", " ")}
                  <select
                    className="rounded border border-ui-controls-border bg-ui-controls p-2"
                    value={parameters[key] ?? ""}
                    onChange={(e) =>
                      updateParameters((old) => {
                        const next = { ...old };
                        if (e.target.value) next[key] = e.target.value;
                        else delete next[key];
                        return next;
                      })
                    }
                  >
                    <option value="">Provider default</option>
                    {rule
                      .values!.filter(
                        (v) =>
                          key !== "output_format" ||
                          ["png", "jpeg", "webp", "gif"].includes(v),
                      )
                      .map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                  </select>
                </label>
              ))}
            {entry.supported_parameters?.n && (
              <label className="flex flex-col text-xs">
                Images
                <select
                  className="rounded border border-ui-controls-border bg-ui-controls p-2"
                  value={parameters.n ?? entry.supported_parameters.n.min ?? 1}
                  onChange={(e) =>
                    updateParameters((old) => ({
                      ...old,
                      n: Number(e.target.value),
                    }))
                  }
                >
                  {Array.from(
                    {
                      length: Math.max(
                        0,
                        Math.min(entry.supported_parameters.n.max ?? 1, 10) -
                          (entry.supported_parameters.n.min ?? 1) +
                          1,
                      ),
                    },
                    (_, i) => i + (entry.supported_parameters?.n?.min ?? 1),
                  ).map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            )}
            {entry.supported_parameters?.seed && (
              <label className="flex flex-col text-xs">
                Seed (optional)
                <input
                  type="number"
                  min="0"
                  step="1"
                  className="w-32 rounded border border-ui-controls-border bg-ui-controls p-2"
                  value={parameters.seed ?? ""}
                  onChange={(e) =>
                    updateParameters((old) => {
                      const next = { ...old };
                      if (e.target.value) next.seed = Number(e.target.value);
                      else delete next.seed;
                      return next;
                    })
                  }
                />
              </label>
            )}
            <p className="w-full break-all text-xs">
              {providerLabel} · {entry.id}. Settings are remembered for this
              connection and model.
            </p>
            <p className="w-full text-xs">
              References:{" "}
              {entry.supported_parameters?.input_references?.min ?? 0}–
              {entry.supported_parameters?.input_references?.max ?? 0}.
              Availability and costs depend on your provider account.
            </p>
          </div>
        </details>
      )}
    </div>
  );
  return { model, request, picker };
}
