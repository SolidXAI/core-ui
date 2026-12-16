import { Fragment, useCallback, useEffect, useState } from "react";
import { checkedAgo } from "../../../../../components/core/solid-agent/AgentProviderDropdown";
import type { AgentProviderInfo, ProviderModelInfo } from "../../../../../components/core/solid-agent/types";
import { Card, CardHeader, Skeleton } from "../agent-dashboard/ui";
import { checkProvider, listProviders, problem, providerModels, providerSettings, saveProviderSettings, type ProviderSettingsInfo } from "./providersApi";
import "../agent-dashboard/th-ui.css";
import "./providers.css";

type Tone = "ok" | "warn" | "err" | "off" | "busy";

/** How often the page asks again while AgentHub is still checking something in the background. */
const POLL_MS = 1500;

/** One line on how a provider stands, in the words the list and the detail both use. */
export function providerSummary(p: AgentProviderInfo): { tone: Tone; text: string } {
  if (p.enabled === false) return { tone: "off", text: "Turned off" };
  if (p.checking) return { tone: "busy", text: "Checking…" };
  if (!p.installed) return { tone: "err", text: "Not installed" };
  if (p.status === "ready") return { tone: "ok", text: "Ready" };
  if (p.auth?.status === "unauthenticated") return { tone: "err", text: "Not signed in" };
  if (p.status === "error") return { tone: "err", text: "Not working" };
  return { tone: "warn", text: "Needs attention" };
}

/** The agent's message with its `commands` shown as code, so a sign-in command reads as one. */
function MessageText({ text }: { text: string }) {
  return <>{text.split(/(`[^`]+`)/).map((part, i) => part.length > 2 && part.startsWith("`") && part.endsWith("`")
    ? <code key={i}>{part.slice(1, -1)}</code> : <Fragment key={i}>{part}</Fragment>)}</>;
}

function useNow(everyMs = 30_000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), everyMs); return () => clearInterval(t); }, [everyMs]);
  return now;
}

function Models({ provider }: { provider: AgentProviderInfo }) {
  const [models, setModels] = useState<ProviderModelInfo[] | null | undefined>();
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setModels(undefined);
    const ask = () => providerModels(provider.id).then(data => {
      if (!alive) return;
      if (data?.status === "checking") timer = setTimeout(ask, POLL_MS);  // being read behind: ask again
      else setModels(data?.models ?? null);
    }, () => { if (alive) setModels(null); });
    void ask();
    return () => { alive = false; clearTimeout(timer); };
  }, [provider.id, provider.checked_at]);
  if (models === undefined) return <div className="prov-pad" role="status" aria-label="Loading models"><Skeleton height={12} /><br /><Skeleton height={12} width="60%" /></div>;
  if (models === null || !models.length) return <p className="notice">AgentHub could not list this provider's models.</p>;
  return <ul className="prov-models">{models.map(m =>
    <li key={m.id}><span>{m.name || m.id}</span>{m.is_default && <small>Default</small>}</li>)}</ul>;
}

/** On or off, which program to run and which login folder: saved on the AgentHub server. Empty means the default. */
function Settings({ providerId, onSaved }: { providerId: string; onSaved: () => void }) {
  const [saved, setSaved] = useState<ProviderSettingsInfo | null | undefined>();
  const [draft, setDraft] = useState({ enabled: true, program_path: "", config_dir: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    setSaved(undefined); setError("");
    providerSettings(providerId).then(data => {
      if (!alive) return;
      setSaved(data);
      setDraft({ enabled: data.enabled, program_path: data.program_path, config_dir: data.config_dir });
    }, () => { if (alive) setSaved(null); });
    return () => { alive = false; };
  }, [providerId]);

  if (saved === undefined) return <div className="prov-pad" role="status" aria-label="Loading settings"><Skeleton height={12} /></div>;
  if (saved === null) return <p className="notice">Could not load this provider's settings.</p>;
  const locked = busy || !saved.canEdit;
  const changed = draft.enabled !== saved.enabled || draft.program_path.trim() !== saved.program_path || draft.config_dir.trim() !== saved.config_dir;
  const save = async (next = draft) => {
    setBusy(true); setError("");
    try {
      const result = await saveProviderSettings(providerId, next);
      setSaved(result);
      setDraft({ enabled: result.enabled, program_path: result.program_path, config_dir: result.config_dir });
      onSaved();
    } catch (err) {
      setError(problem(err, "The settings were not saved."));
    } finally {
      setBusy(false);
    }
  };

  return <form className="prov-settings" onSubmit={e => { e.preventDefault(); void save(); }}>
    {!saved.canEdit && <p className="prov-message is-off">Only admins can change these settings.</p>}
    <label className="prov-toggle">
      <input type="checkbox" checked={draft.enabled} disabled={locked}
        onChange={e => { const next = { ...draft, enabled: e.target.checked }; setDraft(next); void save(next); }} />
      <span><strong>Use in chats</strong><small>Turned off, it stays listed here but chats cannot pick it.</small></span>
    </label>
    <label className="prov-field"><span>Program path <small>({saved.program_name})</small></span>
      <input className="thx-input" value={draft.program_path} disabled={locked} spellCheck={false}
        placeholder={saved.default_program || `Found automatically (${saved.program_name})`}
        onChange={e => setDraft({ ...draft, program_path: e.target.value })} />
      <small>Empty: {saved.default_program ? <code>{saved.default_program}</code> : "the one found on the AgentHub server"}.</small>
    </label>
    {saved.folder_choice && <label className="prov-field"><span>Login folder</span>
      <input className="thx-input" value={draft.config_dir} disabled={locked} spellCheck={false}
        placeholder={saved.default_config_dir} onChange={e => setDraft({ ...draft, config_dir: e.target.value })} />
      <small>Empty: <code>{saved.default_config_dir}</code>, kept apart so AgentHub chats stay out of your own app's history. Another folder holds another login.</small>
    </label>}
    {error && <p className="prov-message is-err" role="alert">{error}</p>}
    {saved.canEdit && <div className="prov-actions">
      <button type="button" className="refresh" disabled={busy || !changed}
        onClick={() => { setDraft({ enabled: saved.enabled, program_path: saved.program_path, config_dir: saved.config_dir }); setError(""); }}>Undo</button>
      <button type="submit" className="refresh is-primary" disabled={busy || !changed}>{busy ? "Saving…" : "Save"}</button>
    </div>}
  </form>;
}

function Detail({ provider, checking, onCheck, now }: { provider: AgentProviderInfo; checking: boolean; onCheck: () => void; now: number }) {
  const summary = providerSummary(provider);
  const facts: Array<[string, React.ReactNode]> = [
    ["Status", <span className={`prov-pill is-${summary.tone}`}>{summary.text}</span>],
  ];
  if (provider.installed) {
    facts.push(["Signed in", provider.auth?.status === "authenticated" ? (provider.auth.label || "Yes")
      : provider.auth?.status === "unauthenticated" ? "No" : "Not confirmed"]);
    facts.push(["Version", provider.version || "Unknown"]);
    if (provider.executable) facts.push(["Program", <code>{provider.executable}</code>]);
  }
  if (provider.config_dir) facts.push(["Login folder", <code>{provider.config_dir}</code>]);
  if (provider.checked_at) facts.push(["Last checked", <span title={new Date(provider.checked_at).toLocaleString()}>{checkedAgo(provider.checked_at, now).replace(/^Checked /, "")}</span>]);

  return <Card className="prov-detail">
    <CardHeader title={provider.name} sub="Runs on the AgentHub server through ACP">
      <button type="button" className="refresh" onClick={onCheck} disabled={checking}>{checking ? "Checking…" : "Check again"}</button>
    </CardHeader>
    {provider.message && <p className={`prov-message is-${summary.tone}`}><MessageText text={provider.message} /></p>}
    <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <h4 className="prov-sub">Settings</h4>
    <Settings providerId={provider.id} onSaved={onCheck} />
    {provider.installed && provider.enabled !== false && <>
      <h4 className="prov-sub">Models</h4>
      <Models provider={provider} />
    </>}
  </Card>;
}

export default function AgentProvidersPage() {
  const [providers, setProviders] = useState<AgentProviderInfo[] | null>(null);
  const [failure, setFailure] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [checking, setChecking] = useState<string | null>(null);
  const [selected, setSelected] = useState("");
  const now = useNow();

  // Answered at once with what AgentHub knows (as T3 Code); "Refresh all" (force) waits for every check.
  const load = useCallback(async (force: boolean) => {
    if (force) setRefreshing(true);
    try {
      const { providers: list } = await listProviders(force);
      setFailure("");
      setProviders(list);
      setSelected(current => current && list.some(p => p.id === current) ? current : list[0]?.id ?? "");
    } catch (err) {
      setFailure(problem(err, "Could not reach AgentHub to check providers."));
    } finally {
      if (force) setRefreshing(false);
    }
  }, []);
  useEffect(() => { void load(false); }, [load]);

  // While AgentHub checks some providers in the background, ask again until it has every answer.
  const stillChecking = providers?.some(p => p.checking) ?? false;
  useEffect(() => {
    if (!stillChecking || refreshing) return;
    const timer = setTimeout(() => void load(false), POLL_MS);
    return () => clearTimeout(timer);
  }, [providers, stillChecking, refreshing, load]);

  const checkOne = async (id: string) => {
    setChecking(id);
    try {
      const fresh = await checkProvider(id);
      setProviders(list => list?.map(p => p.id === id ? fresh : p) ?? list);
      setFailure("");
    } catch (err) {
      setFailure(problem(err, "Could not reach AgentHub to check this provider."));
    } finally {
      setChecking(null);
    }
  };

  const newest = providers?.reduce((at, p) => (p.checked_at && p.checked_at > at ? p.checked_at : at), "") ?? "";
  const current = providers?.find(p => p.id === selected);

  return <section className="agent-analytics agent-providers thx" aria-label="Agent providers" tabIndex={0}><div className="thx-page">
    <header><div><h1>Providers</h1><p>The coding agents AgentHub can chat through: whether each is installed and signed in.</p></div></header>
    <div className="toolbar">
      <span className="prov-checked">{newest ? checkedAgo(newest, now) : ""}</span>
      <button type="button" className="refresh" onClick={() => void load(true)} disabled={refreshing}>{refreshing ? "Checking all…" : "Refresh all"}</button>
    </div>
    {failure && <p className="prov-message is-err" role="status">{failure}</p>}
    {!providers ? (failure ? null : <div role="status" aria-label="Loading providers"><Skeleton height={220} /></div>)
      : !providers.length ? <p className="prov-message is-warn">CLI providers (Claude, Codex, Copilot…) are turned on only when AgentHub runs with <code>ENV=dev</code>.</p>
      : <div className="prov-layout">
        <Card className="prov-list">
          <ul role="listbox" aria-label="Providers">{providers.map(p => {
            const s = providerSummary(p);
            return <li key={p.id} role="option" aria-selected={p.id === selected}>
              <button type="button" className={p.id === selected ? "is-active" : ""} onClick={() => setSelected(p.id)}>
                <i className={`prov-dot is-${s.tone}`} aria-hidden />
                <span className="prov-name">{p.name}{p.version && <small>{p.version}</small>}</span>
                <span className="prov-state">{checking === p.id ? "Checking…" : s.text}</span>
              </button>
            </li>;
          })}</ul>
        </Card>
        {current && <Detail provider={current} checking={checking === current.id || refreshing} onCheck={() => void checkOne(current.id)} now={now} />}
      </div>}
  </div></section>;
}
