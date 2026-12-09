import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { Button } from "@storyteller/ui-button";
import { Input } from "@storyteller/ui-input";

type ProviderModel = { id: string; name: string; image_support: boolean | null; catalog_only: boolean };
type Config = { provider_id: string; endpoint: string; model_prefix: string; model_override: string };
type Profile = { id: string; name: string; config: Config; has_key: boolean };
type Profiles = { active_id: string; profiles: Profile[] };
type Provider = { name: string; slug: string; category: string; api_base_url?: string; website?: string; openai_compatible: boolean };
type Catalog = { fetched_at: string; providers: Provider[] };
const emptyConfig: Config = { provider_id: "", endpoint: "", model_prefix: "", model_override: "" };

export const ProviderConnections = () => {
  const [saved, setSaved] = useState<Profiles>({ active_id: "", profiles: [] });
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<Profile | null>(null);
  const [key, setKey] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [models, setModels] = useState<ProviderModel[]>([]);
  const [modelStatus, setModelStatus] = useState("");
  const [modelSearch, setModelSearch] = useState("");
  const [modelRefresh, setModelRefresh] = useState(0);
  const [loadingModels, setLoadingModels] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setModels([]); setModelStatus(""); setModelSearch("");
    if (!draft) return;
    setLoadingModels(true);
    const timer = setTimeout(() => {
      invoke<ProviderModel[]>("provider_models_command", { config: { ...draft.config, provider_id: draft.id } })
        .then(data => { if (!cancelled) { setModels(data); setModelStatus(`${data.length} models received. Image support may be unknown. Catalog models are not verified against your gateway account.`); } })
        .catch(e => { if (!cancelled) setModelStatus(String(e)); })
        .finally(() => { if (!cancelled) setLoadingModels(false); });
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [draft?.id, draft?.config.endpoint, draft?.config.model_prefix, modelRefresh]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const loadCatalog = async (refresh = false) => {
    setLoadingCatalog(true);
    try { setCatalog(await invoke<Catalog>("provider_catalog_command", { refresh })); setCatalogError(""); }
    catch (e) { setCatalogError(String(e)); }
    finally { setLoadingCatalog(false); }
  };
  useEffect(() => {
    invoke<Profiles>("provider_profiles_command").then(data => { setSaved(data); setDraft(data.profiles.find(p => p.id === data.active_id) ?? null); }).catch(e => setStatus(String(e)));
    void loadCatalog();
  }, []);
  const edit = (profile: Profile) => { setDraft({ ...profile, config: { ...profile.config } }); setKey(""); setStatus(""); };
  const selectProvider = (provider: Provider) => {
    const existing = saved.profiles.find(p => p.id === provider.slug);
    if (existing) { edit(existing); return; }
    edit({ id: provider.slug, name: provider.name, has_key: false, config: { ...emptyConfig, provider_id: provider.slug } });
  };
  const field = (name: keyof Config, value: string) => setDraft(draft && { ...draft, config: { ...draft.config, [name]: value.trim() } });
  const active = saved.profiles.find(p => p.id === saved.active_id);
  const provider = catalog?.providers.find(p => p.slug === draft?.id);
  const matches = catalog?.providers.filter(p => `${p.name} ${p.slug} ${p.category}`.toLowerCase().includes(search.toLowerCase())) ?? [];
  const run = async (args: object, message: string) => {
    setBusy(true); setStatus("");
    try {
      const data = await invoke<Profiles>("provider_profiles_command", args);
      setSaved(data); setKey(""); setModelRefresh(n => n + 1);
      setDraft(previous => data.profiles.find(p => p.id === previous?.id) ?? previous);
      setStatus(message);
    } catch (e) { setStatus(String(e)); }
    finally { setBusy(false); }
  };
  return <section className="flex flex-col gap-4" aria-label="Provider connections">
    <h3 className="font-semibold">Provider connections</h3>
    <p role="status">Active: <strong>{active?.name ?? "Loading…"}</strong>{active?.config.model_override ? ` · ${active.config.model_override}` : ""}</p>
    <p>Choose “Configured provider” next to an image model to use the active connection. Each saved provider has its own API key. Saving a new profile does not activate it.</p>
    <label htmlFor="saved-provider">Saved connections</label>
    <select id="saved-provider" className="rounded border border-ui-controls-border bg-ui-controls p-2 text-base-fg" value={saved.profiles.some(p => p.id === draft?.id) ? draft!.id : ""} onChange={e => { const p = saved.profiles.find(p => p.id === e.target.value); if (p) edit(p); }}>
      <option value="" disabled>Select a saved connection</option>
      {saved.profiles.map(p => <option key={p.id} value={p.id}>{p.name}{p.id === saved.active_id ? " — active" : ""}{!p.has_key ? " — key required" : ""}</option>)}
    </select>
    <div className="flex items-center justify-between"><h4 className="font-semibold">Provider catalog</h4><Button disabled={loadingCatalog} onClick={() => loadCatalog(true)}>Refresh catalog</Button></div>
    <p>Source: foisalislambd/all-ai-provider-list. {catalog ? `${catalog.providers.length} providers, downloaded ${new Date(catalog.fetched_at).toLocaleDateString()}.` : "Loading catalog…"} Catalog entries and OpenAI chat compatibility do not guarantee image-generation support. Native APIs such as Anthropic Messages need a separate adapter and cannot generate images here.</p>
    {catalogError && <p role="alert">{catalogError}</p>}
    <label htmlFor="provider-search">Search providers</label>
    <Input id="provider-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="OpenRouter, OpenAI, Together…" />
    <select aria-label="Provider catalog results" size={5} value={draft?.id ?? ""} className="w-full rounded border border-ui-controls-border bg-ui-controls p-2 text-base-fg" onChange={e => { const p = catalog?.providers.find(p => p.slug === e.target.value); if (p) selectProvider(p); }}>
      {matches.map(p => <option key={p.slug} value={p.slug}>{p.name} · {p.category}</option>)}
    </select>
    <Button onClick={() => edit({ id: `custom-${Date.now()}`, name: "Custom image provider", config: { ...emptyConfig }, has_key: false })}>Add custom connection</Button>
    {draft && <form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); void run({ change: { id: draft.id, name: draft.name, config: draft.config, api_key: key || null } }, "Profile saved. Activate it when ready."); }}>
      <label htmlFor="provider-name">Connection name</label><Input id="provider-name" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
      {provider && <p>Catalog API base (unverified for images): {provider.api_base_url || "Not listed"}. Check the provider’s official image API documentation before entering a key.</p>}
      <label htmlFor="provider-endpoint">Image endpoint</label><Input id="provider-endpoint" value={draft.config.endpoint} onChange={e => field("endpoint", e.target.value)} placeholder="https://provider.example/v1/images/generations" />
      <p>{draft.id === "openrouter" ? "Leave empty for direct OpenRouter. Use your OpenRouter key." : "Enter the full OpenAI-compatible image endpoint ending in /images/generations. Catalog chat endpoints are not filled in automatically."}</p>
      <label htmlFor="provider-prefix">Model prefix</label><Input id="provider-prefix" value={draft.config.model_prefix} onChange={e => field("model_prefix", e.target.value)} placeholder="Optional; openrouter/ for 9router" />
      <div className="flex items-center justify-between"><label htmlFor="available-provider-model">Available models</label><Button type="button" disabled={loadingModels} onClick={() => setModelRefresh(n => n + 1)}>Refresh models</Button></div>
      <label htmlFor="model-search">Search models</label><Input id="model-search" value={modelSearch} onChange={e => setModelSearch(e.target.value)} placeholder="Filter by model name or ID" />
      <select id="available-provider-model" className="rounded border border-ui-controls-border bg-ui-controls p-2 text-base-fg" value={models.some(m => m.id === draft.config.model_override) ? draft.config.model_override : ""} onChange={e => field("model_override", e.target.value)} disabled={loadingModels || models.length === 0}>
        <option value="">Choose a model or enter an ID below</option>
        {models.filter(m => `${m.id} ${m.name}`.toLowerCase().includes(modelSearch.toLowerCase())).map(m => <option key={m.id} value={m.id} disabled={m.image_support === false}>{m.name} — {m.id}{m.image_support === true ? " · image output" : m.image_support === false ? " · no image output" : " · image support unknown"}{m.catalog_only ? " · public catalog" : ""}</option>)}
      </select>
      <p role="status" aria-live="polite">{loadingModels ? "Loading models…" : modelStatus}</p>
      <label htmlFor="provider-model">Provider image model ID</label><Input id="provider-model" value={draft.config.model_override} onChange={e => field("model_override", e.target.value)} placeholder="Exact image model ID; blank uses the image model selected in the app" />
      <p>This model ID overrides the model selector. The provider must support the requested size and options. Responses must contain base64 image data. Reference images require input_references support.</p>
      <label htmlFor="provider-key">API key for {draft.name}</label><Input id="provider-key" type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} placeholder={draft.has_key ? "Saved securely on this Mac; leave blank to keep" : "Paste this provider’s API key"} />
      <div className="flex gap-2"><Button type="submit" disabled={busy}>Save connection</Button><Button type="button" disabled={busy || !saved.profiles.some(p => p.id === draft.id && p.has_key)} onClick={() => run({ activate: draft.id }, "Provider activated. New generations use this connection.")}>Activate saved connection</Button></div>
      <p>Activation uses the saved settings; save edits first. Connections cannot change while image requests are queued or running.</p>
    </form>}
    <p role="status" aria-live="polite">{status}</p>
  </section>;
};
