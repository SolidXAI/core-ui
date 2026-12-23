import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy, ExternalLink, RefreshCw } from "lucide-react";
import { checkedAgo } from "../../../../../components/core/solid-agent/AgentProviderDropdown";
import type { AgentProviderInfo, ProviderModelInfo } from "../../../../../components/core/solid-agent/types";
import { SolidButton, SolidDialog, SolidDialogBody, SolidDialogClose, SolidDialogFooter, SolidDialogHeader, SolidDialogTitle,
  SolidInput, SolidMessage, SolidPanel, SolidSpinner, SolidSwitch, SolidTabGroup, SolidTag } from "../../../../../components/shad-cn-ui";
import { LlmEngineSetupPanel } from "./LlmEngineSetupPanel";
import { cancelProviderInstall, checkProvider, installRunning, listProviders, problem, providerInstall, providerModels, providerSettings,
  saveProviderSettings, startProviderInstall, type ProviderInstallInfo, type ProviderSettingsInfo } from "./providersApi";
import "./providers.css";

type Tone = "ok" | "warn" | "err" | "off" | "busy";

const TAG_TONE = { ok: "success", warn: "warn", err: "danger", off: "info", busy: "info" } as const;
const MESSAGE_SEVERITY = { ok: "success", warn: "warn", err: "error", off: "info", busy: "info" } as const;

/** A message box in a provider's tone. */
function Note({ tone, alert, children }: { tone: Tone; alert?: boolean; children: ReactNode }) {
  return <div role={alert ? "alert" : undefined}><SolidMessage severity={MESSAGE_SEVERITY[tone]}>{children}</SolidMessage></div>;
}

/** Shown while a part of the page loads. */
function Loading({ label }: { label: string }) {
  return <div className="prov-loading"><SolidSpinner size={18} label={label} /></div>;
}

/** How often the page asks again while AgentHub is still checking something in the background. */
const POLL_MS = 1500;
const MAX_MODELS_POLL_MS = 15_000;
const MAX_MODELS_WAIT_MS = 120_000;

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

/** The line under a provider's name in the list: how it is signed in, as T3 Code's "Authenticated · ChatGPT". */
export function providerSignIn(p: AgentProviderInfo): string {
  if (p.enabled === false) return "Turned off: chats cannot use it";
  if (p.checking) return "Checking…";
  if (!p.installed) return "Not installed";
  if (p.auth?.status === "authenticated") return p.auth.label ? `Signed in · ${p.auth.label}` : "Signed in";
  if (p.auth?.status === "unauthenticated") return "Not signed in";
  if (p.status === "error") return "Not working";
  return "Sign-in not confirmed";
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
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let delayMs = POLL_MS;
    let waitedMs = 0;
    setModels(undefined);
    setTimedOut(false);
    const ask = () => providerModels(provider.id).then(data => {
      if (!alive) return;
      if (data?.status === "checking") {
        if (waitedMs >= MAX_MODELS_WAIT_MS) {
          setTimedOut(true);
          return;
        }
        const wait = Math.min(delayMs, MAX_MODELS_WAIT_MS - waitedMs);
        waitedMs += wait;
        delayMs = Math.min(delayMs * 2, MAX_MODELS_POLL_MS);
        timer = setTimeout(ask, wait);  // being read behind: ask again with backoff up to 15s
      } else {
        setModels(data?.models ?? null);
      }
    }, () => { if (alive) setModels(null); });
    void ask();
    return () => { alive = false; clearTimeout(timer); };
  }, [provider.id, provider.checked_at]);
  if (timedOut) return <Note tone="warn">Still checking: try Check again later.</Note>;
  if (models === undefined) return <Loading label="Loading models" />;
  if (models === null || !models.length) return <Note tone="warn">AgentHub could not list this provider's models.</Note>;
  return <ul className="prov-models">{models.map(m =>
    <li key={m.id}><span>{m.name || m.id}</span>{m.is_default && <SolidTag tone="info">Default</SolidTag>}</li>)}</ul>;
}

/** On or off, which program to run and which login folder: saved on the AgentHub server. Empty means the default. */
function Settings({ providerId, onSaved }: { providerId: string; onSaved: () => void }) {
  const [saved, setSaved] = useState<ProviderSettingsInfo | null | undefined>();
  const [draft, setDraft] = useState({ program_path: "", config_dir: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    setSaved(undefined); setError("");
    providerSettings(providerId).then(data => {
      if (!alive) return;
      setSaved(data);
      setDraft({ program_path: data.program_path, config_dir: data.config_dir });
    }, () => { if (alive) setSaved(null); });
    return () => { alive = false; };
  }, [providerId]);

  if (saved === undefined) return <Loading label="Loading settings" />;
  if (saved === null) return <Note tone="err">Could not load this provider's settings.</Note>;
  const locked = busy || !saved.canEdit;
  const changed = draft.program_path.trim() !== saved.program_path || draft.config_dir.trim() !== saved.config_dir;
  const save = async () => {
    setBusy(true); setError("");
    try {
      const result = await saveProviderSettings(providerId,
        saved.folder_choice ? draft : { program_path: draft.program_path });
      setSaved(result);
      setDraft({ program_path: result.program_path, config_dir: result.config_dir });
      onSaved();
    } catch (err) {
      setError(problem(err, "The settings were not saved."));
    } finally {
      setBusy(false);
    }
  };

  return <form className="prov-settings" onSubmit={e => { e.preventDefault(); void save(); }}>
    {!saved.canEdit && <Note tone="off">Only admins can change these settings.</Note>}
    <label className="prov-field"><span className="form-field-label">Program path <small>({saved.program_name})</small></span>
      <SolidInput className="prov-mono" value={draft.program_path} disabled={locked} spellCheck={false}
        placeholder="Default"
        onChange={e => setDraft({ ...draft, program_path: e.target.value })} />
      <small>{saved.default_program
        ? <>Leave empty to use <code>{saved.default_program}</code> (found automatically).</>
        : <>Leave empty to use the <code>{saved.program_name}</code> found on the AgentHub server.</>}</small>
    </label>
    {saved.folder_choice && <label className="prov-field"><span className="form-field-label">Login folder</span>
      <SolidInput className="prov-mono" value={draft.config_dir} disabled={locked} spellCheck={false}
        placeholder="Default" onChange={e => setDraft({ ...draft, config_dir: e.target.value })} />
      <small>Leave empty to use <code>{saved.default_config_dir}</code>, the login {saved.program_name} already has on this machine. Choose another folder to keep AgentHub's login and chats separate (sign in there once).</small>
    </label>}
    {error && <Note tone="err" alert>{error}</Note>}
    {saved.canEdit && <div className="prov-actions">
      <SolidButton type="button" variant="outline" size="sm" disabled={busy || !changed}
        onClick={() => { setDraft({ program_path: saved.program_path, config_dir: saved.config_dir }); setError(""); }}>Undo</SolidButton>
      <SolidButton type="submit" variant="primary" size="sm" disabled={busy || !changed} loading={busy}>{busy ? "Saving…" : "Save"}</SolidButton>
    </div>}
  </form>;
}

function CopyCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);
  return <div className="prov-command">
    <code>{command}</code>
    <SolidButton type="button" variant="outline" size="sm" leftIcon={copied ? <Check size={14} /> : <Copy size={14} />} onClick={() => {
      void navigator.clipboard?.writeText(command).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
    }}>{copied ? "Copied" : "Copy"}</SolidButton>
  </div>;
}

/**
 * How to install the provider's CLI. Claude and Codex: an Install button that has AgentHub run the vendor's own
 * script on its server (admins only), as T3 Code does. The others: the vendor's command to copy, and its docs.
 */
function Install({ provider, onDone }: { provider: AgentProviderInfo; onDone: () => void }) {
  const [info, setInfo] = useState<ProviderInstallInfo | null | undefined>();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const running = installRunning(info);

  useEffect(() => {
    let alive = true;
    setInfo(undefined); setConfirming(false); setError("");
    providerInstall(provider.id).then(data => { if (alive) setInfo(data); }, () => { if (alive) setInfo(null); });
    return () => { alive = false; };
  }, [provider.id]);

  // While it runs, follow it; once it ends, check the provider again to show the new CLI. ``onDone`` is read from a
  // ref: the page passes a new function on every render, and depending on it would restart the timer each time.
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  useEffect(() => {
    if (!running) return;
    let alive = true;  // an answer arriving after a provider switch (or after leaving the page) is dropped
    const timer = setTimeout(() => {
      providerInstall(provider.id).then(next => {
        if (!alive) return;
        setInfo(next);
        if (!installRunning(next)) onDoneRef.current();
      }, () => undefined);
    }, POLL_MS);
    return () => { alive = false; clearTimeout(timer); };
  }, [info, running, provider.id]);

  if (info === undefined) return <Loading label="Loading install" />;
  if (info === null) return <Note tone="err">Could not load how to install this provider.</Note>;
  if (provider.installed && info.phase === "idle") return null;

  const start = async () => {
    setConfirming(false); setError("");
    try { setInfo(await startProviderInstall(provider.id)); }
    catch (err) { setError(problem(err, "The install did not start.")); }
  };
  const stop = async () => {
    try { setInfo(await cancelProviderInstall(provider.id)); onDone(); }
    catch (err) { setError(problem(err, "The install could not be stopped.")); }
  };
  const tone = info.phase === "succeeded" ? "ok" : info.phase === "failed" ? "err" : running ? "busy" : "off";

  return <div className="prov-settings">
    {info.phase !== "idle" && <Note tone={tone}>{info.message}</Note>}
    {info.button && info.canInstall && !running && !provider.installed && <div className="prov-actions is-start">
      <SolidButton type="button" variant="primary" size="sm" onClick={() => setConfirming(true)}>
        {info.phase === "failed" ? "Try again" : `Install ${provider.name}`}</SolidButton>
    </div>}
    <SolidDialog open={confirming} onOpenChange={open => { if (!open) setConfirming(false); }}>
      <SolidDialogHeader>
        <SolidDialogTitle>{`Install ${provider.name}?`}</SolidDialogTitle>
        <SolidDialogClose aria-label="Close" />
      </SolidDialogHeader>
      <SolidDialogBody>{info.method === "registry"
        ? <p className="prov-dialog-text">AgentHub will download {provider.name} from the ACP Registry into its own tools folder
            (<code>~/.agenthub/tools</code>) on its server. Nothing is installed system-wide.</p>
        : <div className="prov-dialog-text"><p>AgentHub will run {provider.name}'s own installer on its server:</p><code>{info.command}</code></div>}
      </SolidDialogBody>
      <SolidDialogFooter>
        <SolidButton type="button" variant="outline" onClick={() => setConfirming(false)}>Cancel</SolidButton>
        <SolidButton type="button" variant="primary" onClick={() => void start()}>Install</SolidButton>
      </SolidDialogFooter>
    </SolidDialog>
    {running && info.canInstall && <div className="prov-actions is-start">
      <SolidButton type="button" variant="outline" size="sm" onClick={() => void stop()}>Stop</SolidButton>
    </div>}
    {!provider.installed && !running && (!info.button || !info.canInstall) && <>
      {info.command
        ? <><p className="prov-hint">{info.button ? "Only admins can install from here. To install it yourself, run this on the AgentHub server:" : "Run this on the AgentHub server, then press Check again:"}</p>
            <CopyCommand command={info.command} /></>
        : <p className="prov-hint">Follow {provider.name}'s own install instructions on the AgentHub server, then press Check again.</p>}
    </>}
    {!provider.installed && info.docs_url && <a className="prov-link" href={info.docs_url} target="_blank" rel="noreferrer noopener">
      {provider.name} install docs <ExternalLink size={12} aria-hidden /></a>}
    {error && <Note tone="err" alert>{error}</Note>}
  </div>;
}

type DetailTab = "overview" | "settings" | "models";

/** The page's two parts: the coding agents AgentHub runs through ACP, and the LLM providers' API keys (LLM Engine Setup). */
type PageTab = "acp" | "keys";

function Detail({ provider, checking, onCheck, now, tab, onTab }: {
  provider: AgentProviderInfo; checking: boolean; onCheck: () => void; now: number; tab: DetailTab; onTab: (tab: DetailTab) => void;
}) {
  const summary = providerSummary(provider);
  const facts: Array<[string, React.ReactNode]> = [
    ["Status", <SolidTag tone={TAG_TONE[summary.tone]} className={summary.tone === "off" ? "prov-tag-off" : undefined}>{summary.text}</SolidTag>],
  ];
  if (provider.installed) {
    facts.push(["Signed in", provider.auth?.status === "authenticated" ? (provider.auth.label || "Yes")
      : provider.auth?.status === "unauthenticated" ? "No" : "Not confirmed"]);
    facts.push(["Version", provider.version || "Unknown"]);
    if (provider.executable) facts.push(["Program", <code>{provider.executable}</code>]);
  }
  if (provider.config_dir) facts.push(["Login folder", <code>{provider.config_dir}</code>]);
  // Models exist only for a provider that is installed and on; otherwise its tab is not offered.
  const hasModels = provider.installed && provider.enabled !== false;
  const shown: DetailTab = tab === "models" && !hasModels ? "overview" : tab;
  if (provider.checked_at) facts.push(["Last checked", <span title={new Date(provider.checked_at).toLocaleString()}>{checkedAgo(provider.checked_at, now).replace(/^Checked /, "")}</span>]);

  return <SolidPanel className="prov-detail" header={<div className="prov-detail-head">
      <div><h2>{provider.name}</h2><p>Runs on the AgentHub server through ACP</p></div>
      <SolidButton type="button" variant="outline" size="sm" leftIcon={<RefreshCw size={14} />} onClick={onCheck}
        disabled={checking} loading={checking}>{checking ? "Checking…" : "Check again"}</SolidButton>
    </div>}>
    {provider.message && <Note tone={summary.tone}><MessageText text={provider.message} /></Note>}
    {/* A SolidX notebook, as SolidX forms: what it is, how it runs, what it offers. */}
    <SolidTabGroup className="prov-tabs" value={shown} onValueChange={value => onTab(value as DetailTab)} tabs={[
      { value: "overview", label: "Overview", content: <div className="prov-tab">
          <dl className="prov-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <Install provider={provider} onDone={onCheck} />
        </div> },
      { value: "settings", label: "Settings", content: <div className="prov-tab"><Settings providerId={provider.id} onSaved={onCheck} /></div> },
      ...(hasModels ? [{ value: "models", label: "Models", content: <div className="prov-tab"><Models provider={provider} /></div> }] : []),
    ]} />
  </SolidPanel>;
}

export default function AgentProvidersPage() {
  const [providers, setProviders] = useState<AgentProviderInfo[] | null>(null);
  const [failure, setFailure] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [checking, setChecking] = useState<string | null>(null);
  const [selected, setSelected] = useState("");
  const [canEdit, setCanEdit] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);
  const switchingRef = useRef(new Set<string>());
  const [tab, setTab] = useState<DetailTab>("overview");  // kept when another provider is chosen, to compare them
  const [page, setPage] = useState<PageTab>("keys");
  const now = useNow();

  // Answered at once with what AgentHub knows (as T3 Code); "Refresh all" (force) waits for every check.
  const load = useCallback(async (force: boolean) => {
    if (force) setRefreshing(true);
    try {
      const { providers: list, canEdit: admin } = await listProviders(force);
      setFailure("");
      setProviders(prev => {
        const saving = switchingRef.current;
        if (!saving.size || !prev) return list;
        const localEnabled = new Map(prev.map(p => [p.id, p.enabled]));
        return list.map(p => (saving.has(p.id) && localEnabled.has(p.id) ? { ...p, enabled: localEnabled.get(p.id) } : p));
      });
      setCanEdit(admin);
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

  // The switch saves at once; the provider is then checked again (turned on) or left alone (turned off).
  const turn = async (id: string, on: boolean) => {
    switchingRef.current.add(id);
    setSwitching(id);
    setProviders(list => list?.map(p => p.id === id ? { ...p, enabled: on } : p) ?? list);
    try {
      try {
        await saveProviderSettings(id, { enabled: on });
        setFailure("");
      } catch (err) {  // not saved: put the switch back
        setProviders(list => list?.map(p => p.id === id ? { ...p, enabled: !on } : p) ?? list);
        setFailure(problem(err, on ? "The provider was not turned on." : "The provider was not turned off."));
        return;
      }
      try {  // saved: a failed re-check must not flip the switch back
        const fresh = await checkProvider(id);
        setProviders(list => list?.map(p => p.id === id ? fresh : p) ?? list);
      } catch (err) {
        setFailure(problem(err, "Saved, but AgentHub could not check this provider again."));
      }
    } finally {
      switchingRef.current.delete(id);
      setSwitching(null);
    }
  };

  const newest = providers?.reduce((at, p) => (p.checked_at && p.checked_at > at ? p.checked_at : at), "") ?? "";
  const current = providers?.find(p => p.id === selected);

  const acp = <>
    {failure && <Note tone="err">{failure}</Note>}
    {!providers ? (failure ? null : <Loading label="Loading providers" />)
      : !providers.length ? <Note tone="warn">CLI providers (Claude, Codex, Copilot…) are turned on only when AgentHub runs with <code>ENV=dev</code>.</Note>
      : <div className="prov-layout">
        <SolidPanel className="prov-list" header={<span className="prov-list-head">{providers.length} {providers.length === 1 ? "provider" : "providers"}</span>}>
          <ul role="listbox" aria-label="Providers">{providers.map(p => {
            const s = providerSummary(p);
            const on = p.enabled !== false;
            return <li key={p.id} role="option" aria-selected={p.id === selected} className={p.id === selected ? "is-active" : ""}>
              <button type="button" className="prov-pick" onClick={() => setSelected(p.id)}>
                <i className={`prov-dot is-${s.tone}`} aria-hidden />
                <span className="prov-name">
                  <span>{p.name}{p.version && <small>{p.version}</small>}</span>
                  <span className="prov-state">{checking === p.id ? "Checking…" : providerSignIn(p)}</span>
                </span>
              </button>
              <label className="prov-switch">
                <span className="solid-sr-only">{`${on ? "Turn off" : "Turn on"} ${p.name}${canEdit ? "" : " (admins only)"}`}</span>
                <SolidSwitch checked={on} disabled={!canEdit || switching === p.id} onChange={next => void turn(p.id, next)} />
              </label>
            </li>;
          })}</ul>
        </SolidPanel>
        {current && <Detail provider={current} checking={checking === current.id || refreshing} onCheck={() => void checkOne(current.id)} now={now}
          tab={tab} onTab={setTab} />}
      </div>}
  </>;

  // A section, not <main>: the admin layout already has the page's one <main>.
  return <section className="agent-providers" aria-label="Agent providers">
    <header className="page-header solid-list-toolbar prov-toolbar">
      <div>
        <h1 className="m-0 view-title">Providers</h1>
        <p className="prov-subtitle">
          {page === "acp"
            ? "The coding agents AgentHub can chat through: whether each is installed and signed in on the AgentHub server. Turning one on or off applies to every AgentHub worker; installs, sign-ins and paths are on the AgentHub server."
            : "The LLM providers and API keys SolidX uses for its own models (the native agent and the code builder), and which model each role uses."}
        </p>
      </div>
      {page === "acp" && <div className="solid-list-toolbar-actions prov-toolbar-actions">
        {newest && <span className="prov-checked">{checkedAgo(newest, now)}</span>}
        <SolidButton type="button" variant="secondary" size="sm" leftIcon={<RefreshCw size={14} />} onClick={() => void load(true)}
          disabled={refreshing} loading={refreshing}>{refreshing ? "Checking all…" : "Refresh all"}</SolidButton>
      </div>}
    </header>
    <SolidTabGroup className="prov-pages" value={page} onValueChange={value => setPage(value as PageTab)} tabs={[
      { value: "keys", label: "API keys", content: <div className="prov-page"><LlmEngineSetupPanel /></div> },
      { value: "acp", label: "ACP providers", content: <div className="prov-page">{acp}</div> },
    ]} />
  </section>;
}
