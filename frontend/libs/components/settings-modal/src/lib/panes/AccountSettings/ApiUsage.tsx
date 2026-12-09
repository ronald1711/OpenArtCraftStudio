import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { Button } from "@storyteller/ui-button";

type Entry = { job_id: string; timestamp: string; model: string; connection: string; images: number; cost_usd: number | null; status: string };
const money = (value: number) => new Intl.NumberFormat(undefined, { style: "currency", currency: "USD", minimumFractionDigits: 4, maximumFractionDigits: 6 }).format(value);

export const ApiUsage = () => {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    setBusy(true);
    try { setEntries(await invoke<Entry[]>("api_usage_command")); setError(""); }
    catch (error) { setError(String(error)); }
    finally { setBusy(false); }
  };
  useEffect(() => { void refresh(); const timer = setInterval(() => void refresh(), 15000); return () => clearInterval(timer); }, []);
  const known = entries.filter(entry => entry.cost_usd !== null);
  const total = known.reduce((sum, entry) => sum + entry.cost_usd!, 0);
  const now = new Date();
  const monthly = known.filter(entry => { const date = new Date(entry.timestamp); return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth(); }).reduce((sum, entry) => sum + entry.cost_usd!, 0);
  return <section className="flex flex-col gap-3" aria-label="API usage">
    <div className="flex items-center justify-between"><h3 className="font-semibold">API usage</h3><Button onClick={refresh} disabled={busy}>Refresh usage</Button></div>
    <p>Provider-reported costs for OpenRouter / Gateway generations made on this Mac since tracking was enabled. Amounts are in USD. Other apps, other providers and earlier generations are not included. This is not an invoice.</p>
    {error ? <p role="alert">{error}</p> : <>
      <p role="status">Known total: {money(total)} · This month: {money(monthly)} · Unknown cost: {entries.length - known.length} generation(s)</p>
      {entries.length === 0 ? <p>No recorded generations yet.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr><th>Date</th><th>Model / connection</th><th>Images</th><th>Reported cost</th></tr></thead>
        <tbody>{entries.slice(0, 30).map(entry => <tr key={entry.job_id} className="border-t border-ui-panel-border">
          <td className="py-2">{new Date(entry.timestamp).toLocaleString()}</td>
          <td className="py-2">{entry.model}<br /><span className="text-base-fg/70">{entry.connection} · {entry.status}</span></td>
          <td>{entry.images}</td><td>{entry.cost_usd === null ? "Unknown" : money(entry.cost_usd)}</td>
        </tr>)}</tbody>
      </table></div>}
    </>}
  </section>;
};
