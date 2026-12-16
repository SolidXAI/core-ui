import { Fragment, useCallback, useEffect, useState } from "react";
import { AgentSignIn } from "../../../../../components/core/solid-agent/AgentSignIn";
import { checkedAgo } from "../../../../../components/core/solid-agent/AgentProviderDropdown";
import { fetchProviderModels, fetchProviderSettings, fetchProviderStatus, fetchProviderStatuses, saveProviderSettings, type ProviderSettingsInfo } from "../../../../../components/core/solid-agent/client/agentRest";
import type { AgentProviderInfo, ProviderModelInfo } from "../../../../../components/core/solid-agent/types";
import { useAgentAuth } from "../../../../../components/core/solid-agent/useAgentAuth";
import { useAgentAvailability } from "../../../../../components/core/solid-agent/useAgentAvailability";
import { Card, CardHeader, Skeleton } from "../agent-dashboard/ui";
import "../agent-dashboard/th-ui.css";
import "./providers.css";

type Tone = "ok" | "warn" | "err" | "off";

/** One line on how a provider stands, in the words the list and the detail both use. */
export function providerSummary(p: AgentProviderInfo): { tone: Tone; text: string } {
  if (p.enabled === false) return { tone: "off", text: "Turned off" };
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

function Models({ agentUrl, provider }: { agentUrl: string; provider: AgentProviderInfo }) {
  const [models, setModels] = useState<ProviderModelInfo[] | null | undefined>();
  useEffect(() => {
    let alive = true;
    setModels(undefined);
    fetchProviderModels(agentUrl, provider.id).then(data => { if (alive) setModels(data ? data.models : null); });
    return () => { alive = false; };
  }, [agentUrl, provider.id, provider.checked_at]);
  if (provider.id === "solidx") {
    return <p className="notice">Uses the agent's own reasoning model{provider.default_model ? <>: <strong>{provider.default_model}</strong></> : null}.</p>;
  }
  if (models === undefined) return <div className="prov-pad" role="status" aria-label="Loading models"><Skeleton height={12} /><br /><Skeleton height={12} width="60%" /></div>;
  if (models === null || !models.length) return <p className="notice">The agent could not list this provider's models.</p>;
  return <ul className="prov-models">{models.map(m =>
    <li key={m.id}><span>{m.name || m.id}</span>{m.is_default && <small>Default</small>}</li>)}</ul>;
}

/** On or off, which program to run and which login folder: saved on the AgentHub server. Empty means the default. */
function Settings({ agentUrl, providerId, onSaved }: { agentUrl: string; providerId: string; onSaved: () => void }) {
  const [saved, setSaved] = useState<ProviderSettingsInfo | null | undefined>();
  const [draft, setDraft] = useState({ enabled: true, program_path: "", config_dir: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    setSaved(undefined); setError("");
    fetchProviderSettings(agentUrl, providerId).then(data => {
      if (!alive) return;
      setSaved(data);
      if (data) setDraft({ enabled: data.enabled, program_path: data.program_path, config_dir: data.config_dir });
    });
    return () => { alive = false; };
  }, [agentUrl, providerId]);

  if (saved === undefined) return <div className="prov-pad" role="status" aria-label="Loading settings"><Skeleton height={12} /></div>;
  if (saved === null) return <p className="notice">The agent could not load this provider's settings.</p>;
  const changed = draft.enabled !== saved.enabled || draft.program_path.trim() !== saved.program_path || draft.config_dir.trim() !== saved.config_dir;
  const save = async (next = draft) => {
    setBusy(true); setError("");
    const result = await saveProviderSettings(agentUrl, providerId, next);
    setBusy(false);
    if (!result.settings) { setError(result.error ?? "The settings were not saved."); return; }
    setSaved(result.settings);
    setDraft({ enabled: result.settings.enabled, program_path: result.settings.program_path, config_dir: result.settings.config_dir });
    onSaved();
  };

  return <form className="prov-settings" onSubmit={e => { e.preventDefault(); void save(); }}>
    <label className="prov-toggle">
      <input type="checkbox" checked={draft.enabled} disabled={busy}
        onChange={e => { const next = { ...draft, enabled: e.target.checked }; setDraft(next); void save(next); }} />
      <span><strong>Use in chats</strong><small>Turned off, it stays listed here but chats cannot pick it.</small></span>
    </label>
    <label className="prov-field"><span>Program path <small>({saved.program_name})</small></span>
      <input className="thx-input" value={draft.program_path} disabled={busy} spellCheck={false}
        placeholder={saved.default_program || `Found automatically (${saved.program_name})`}
        onChange={e => setDraft({ ...draft, program_path: e.target.value })} />
      <small>Empty: {saved.default_program ? <code>{saved.default_program}</code> : "the one found on the AgentHub server"}.</small>
    </label>
    {saved.folder_choice && <label className="prov-field"><span>Login folder</span>
      <input className="thx-input" value={draft.config_dir} disabled={busy} spellCheck={false}
        placeholder={saved.default_config_dir} onChange={e => setDraft({ ...draft, config_dir: e.target.value })} />
      <small>Empty: <code>{saved.default_config_dir}</code>, kept apart so AgentHub chats stay out of your own app's history. Another folder holds another login.</small>
    </label>}
    {error && <p className="prov-message is-err" role="alert">{error}</p>}
    <div className="prov-actions">
      <button type="button" className="refresh" disabled={busy || !changed}
        onClick={() => { setDraft({ enabled: saved.enabled, program_path: saved.program_path, config_dir: saved.config_dir }); setError(""); }}>Undo</button>
      <button type="submit" className="refresh is-primary" disabled={busy || !changed}>{busy ? "Saving…" : "Save"}</button>
    </div>
  </form>;
}

function Detail({ agentUrl, provider, checking, onCheck, now }: {
  agentUrl: string; provider: AgentProviderInfo; checking: boolean; onCheck: () => void; now: number;
}) {
  const summary = providerSummary(provider);
  const native = provider.id === "solidx";
  const facts: Array<[string, React.ReactNode]> = [
    ["Status", <span className={`prov-pill is-${summary.tone}`}>{summary.text}</span>],
  ];
  if (provider.installed && !native) {
    facts.push(["Signed in", provider.auth?.status === "authenticated" ? (provider.auth.label || "Yes")
      : provider.auth?.status === "unauthenticated" ? "No" : "Not confirmed"]);
    facts.push(["Version", provider.version || "Unknown"]);
    if (provider.executable) facts.push(["Program", <code>{provider.executable}</code>]);
  }
  if (provider.config_dir) facts.push(["Login folder", <code>{provider.config_dir}</code>]);
  if (provider.checked_at) facts.push(["Last checked", <span title={new Date(provider.checked_at).toLocaleString()}>{checkedAgo(provider.checked_at, now).replace(/^Checked /, "")}</span>]);

  return <Card className="prov-detail">
    <CardHeader title={provider.name} sub={native ? "Built into the agent" : "Runs on the AgentHub server through ACP"}>
      {!native && <button type="button" className="refresh" onClick={onCheck} disabled={checking}>{checking ? "Checking…" : "Check again"}</button>}
    </CardHeader>
    {provider.message && <p className={`prov-message is-${summary.tone}`}><MessageText text={provider.message} /></p>}
    <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {!native && <>
      <h4 className="prov-sub">Settings</h4>
      <Settings agentUrl={agentUrl} providerId={provider.id} onSaved={onCheck} />
    </>}
    {provider.installed && provider.enabled !== false && <>
      <h4 className="prov-sub">Models</h4>
      <Models agentUrl={agentUrl} provider={provider} />
    </>}
  </Card>;
}

function ProvidersView({ agentUrl }: { agentUrl: string }) {
  const [providers, setProviders] = useState<AgentProviderInfo[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [checking, setChecking] = useState<string | null>(null);
  const [selected, setSelected] = useState("");
  const now = useNow();

  const load = useCallback(async (force: boolean) => {
    setRefreshing(true);
    const list = await fetchProviderStatuses(agentUrl, force);
    setRefreshing(false);
    if (!list) { setFailed(true); return; }
    setFailed(false);
    setProviders(list);
    setSelected(current => current && list.some(p => p.id === current) ? current : (list.find(p => p.id !== "solidx") ?? list[0])?.id ?? "");
  }, [agentUrl]);
  useEffect(() => { void load(false); }, [load]);

  const checkOne = async (id: string) => {
    setChecking(id);
    const fresh = await fetchProviderStatus(agentUrl, id);
    setChecking(null);
    if (fresh) setProviders(list => list?.map(p => p.id === id ? fresh : p) ?? list);
    else setFailed(true);
  };

  const newest = providers?.reduce((at, p) => (p.checked_at && p.checked_at > at ? p.checked_at : at), "") ?? "";
  const current = providers?.find(p => p.id === selected);
  const cliCount = providers?.filter(p => p.id !== "solidx").length ?? 0;

  return <>
    <div className="toolbar">
      <span className="prov-checked">{newest ? checkedAgo(newest, now) : ""}</span>
      <button type="button" className="refresh" onClick={() => void load(true)} disabled={refreshing}>{refreshing ? "Checking all…" : "Refresh all"}</button>
    </div>
    {failed && <p className="prov-message is-err" role="status">Could not reach the agent to check providers. Try again.</p>}
    {!providers ? (failed ? null : <div role="status" aria-label="Loading providers"><Skeleton height={220} /></div>) : <>
      {cliCount === 0 && <p className="prov-message is-warn">CLI providers (Claude, Codex, Copilot…) are turned on only when the agent runs with <code>ENV=dev</code>.</p>}
      <div className="prov-layout">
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
        {current && <Detail agentUrl={agentUrl} provider={current} checking={checking === current.id || refreshing} onCheck={() => void checkOne(current.id)} now={now} />}
      </div>
    </>}
  </>;
}

function Signed({ agentUrl }: { agentUrl: string }) {
  const auth = useAgentAuth(agentUrl);
  if (auth.status === "signedIn") return <ProvidersView agentUrl={agentUrl} />;
  return <Card className="prov-signin"><CardHeader title="Sign in to the agent" sub="The providers page asks the AgentHub server, so it needs your agent sign-in." />
    <AgentSignIn agentUrl={agentUrl} /></Card>;
}

export default function AgentProvidersPage() {
  const { ready, enabled, loadFailed, agentUrls, canUse } = useAgentAvailability();
  const hubUrl = agentUrls.agentHub;
  const problem = !ready ? null
    : loadFailed ? "The agent settings could not be loaded. Refresh the page to try again."
    : !hubUrl ? "No AgentHub server is set up. Set AgentHub Backend URL in Settings."
    : !enabled ? "Agent chat is turned off. Turn on SolidX Agent Enabled in Settings."
    : !canUse ? "You do not have access to the agent." : null;
  return <section className="agent-analytics agent-providers thx" aria-label="Agent providers" tabIndex={0}><div className="thx-page">
    <header><div><h1>Providers</h1><p>The coding agents AgentHub can chat through: whether each is installed and signed in.</p></div></header>
    {!ready ? <div role="status" aria-label="Loading"><Skeleton height={220} /></div>
      : problem ? <p className="prov-message is-warn">{problem}</p>
      : <Signed agentUrl={hubUrl!} />}
  </div></section>;
}
