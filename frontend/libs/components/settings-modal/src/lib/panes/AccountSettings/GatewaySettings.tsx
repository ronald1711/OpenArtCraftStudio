import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { Button } from "@storyteller/ui-button";
import { Input } from "@storyteller/ui-input";

type Config = { endpoint: string; model_prefix: string; model_override: string };
export const GatewaySettings = () => {
  const [config, setConfig] = useState<Config>({ endpoint: "", model_prefix: "", model_override: "" });
  const [busy, setBusy] = useState(true);
  const [status, setStatus] = useState("");
  useEffect(() => {
    invoke<Config>("gateway_config_command").then(setConfig).catch(() => setStatus("Cannot load gateway settings")).finally(() => setBusy(false));
  }, []);
  return <form className="flex flex-col gap-3" onSubmit={async e => {
    e.preventDefault(); setBusy(true); setStatus("");
    try { setConfig(await invoke<Config>("gateway_config_command", { config })); setStatus("Gateway settings saved. Applies to new jobs."); }
    catch (error) { setStatus(String(error)); } finally { setBusy(false); }
  }}>
    <h3 className="font-semibold">Image gateway</h3>
    <p>Select OpenRouter / Gateway next to the image model. For direct OpenRouter access, leave the endpoint blank and enter your OpenRouter API key below. For 9router or another compatible gateway, enter its endpoint and its own API key. Replace the key when switching connections.</p>
    <label htmlFor="gateway-endpoint">Image endpoint</label>
    <Input id="gateway-endpoint" value={config.endpoint} placeholder="http://127.0.0.1:20129/v1/images/generations" onChange={e => setConfig({...config, endpoint: e.target.value.trim()})} />
    <label htmlFor="gateway-prefix">Model prefix</label>
    <Input id="gateway-prefix" value={config.model_prefix} placeholder="openrouter/" onChange={e => setConfig({...config, model_prefix: e.target.value.trim()})} />
    <label htmlFor="gateway-model">Optional model override</label>
    <Input id="gateway-model" value={config.model_override} placeholder="Leave blank to use the selected image model" onChange={e => setConfig({...config, model_override: e.target.value.trim()})} />
    <p>Reference images are sent using input_references. Direct OpenRouter and the configured 9router support this; other gateways must forward this field. Use the Reference button or drag an image into the prompt. An override replaces the selected model; its provider must support the requested options. Provider charges apply.</p>
    <Button type="submit" disabled={busy}>Save gateway</Button>
    <p role="status" aria-live="polite">{status}</p>
  </form>;
};
