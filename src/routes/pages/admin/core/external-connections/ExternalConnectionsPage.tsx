import React from "react";
import qs from "qs";
import { ArrowLeft, BookOpen, Check, ChevronLeft, ChevronRight, Ellipsis, ExternalLink, FlaskConical, Globe, Info, KeyRound, Link2, LockKeyhole, Plus, RefreshCw, Search, ShieldCheck, Unplug } from "lucide-react";
import { useLocation, useNavigate, useParams } from "react-router";
import { userApi } from "../../../../../redux/api/userApi";
import { SolidDropdownMenu, SolidDropdownMenuContent, SolidDropdownMenuItem, SolidDropdownMenuSeparator, SolidDropdownMenuTrigger } from "../../../../../components/shad-cn-ui";
import { CardHead, EditorModal, EditorSelect, EditorTabs, EmptyState, SkeletonRows, Spinner, useLeaveGuard } from "../agent-hub/EditorKit";
import { externalConnectionReturnKey } from "../../../../../helpers/externalConnectionNavigation";
import { ProviderGuide, CopyValue, ExternalLinkLabel } from "./ProviderGuide";
import { loadExternalCollection, requestExternal } from "./externalConnectionApi";
import { API_KEY, OAUTH, actionInfo, actionMethod, credentialPayload, keyInputStarted, missingKeyInput, methodLabel, toggleMethod, type ApiKeyInfo, type AuthenticationType, type CredentialFields, findPreset, presetOptions, missingScopes, tenantEndpoints, type ProviderDefinition, connectionLifecycleActions, connectionSavePayload, controllerName, editorPath, endpointFields, formatDate, hubPath, menuContext, modelPath, newProvider, otherProvider, permissionNames, providerDraft, providerSavePayload, scopesOf, statusLabel, statuses, statusTone, validCode, type Connection, type ConnectionDraft, type ConnectionKind, type LifecycleAction, type Provider, type ProviderDraft, type ProviderOption } from "./externalConnectionData";
import { ExternalActivityCollection, useActivityAccess } from "./ExternalConnectionActivityPage";
import "./externalConnections.css";

type RecordData = Provider | Connection;
type Can = (kind: ConnectionKind, method: string) => boolean;
const permissionQuery = qs.stringify({ permissionNames }, { encodeValuesOnly: true });
const PAGE_SIZE = 12;
function useAccess() {
  const query = userApi.useCheckIfPermissionExistsQuery(permissionQuery, { refetchOnMountOrArgChange: true });
  const allowed: string[] = Array.isArray(query.data?.data) ? query.data.data : [];
  return { admin: allowed.includes("external-connection:shared:create"), can: (kind: ConnectionKind, method: string) => allowed.includes(`${controllerName(kind)}.${method}`) };
}
function useLoad<T>(loader: (signal: AbortSignal) => Promise<T>) {
  const [data, setData] = React.useState<T>();
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [version, setVersion] = React.useState(0);
  const reload = React.useCallback(() => setVersion(v => v + 1), []);
  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    loader(controller.signal).then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(e => { if (!controller.signal.aborted) { setData(undefined); setError(e instanceof Error ? e.message : "Unable to load records."); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [loader, version]);
  return { data, loading, error, reload };
}
function Pill({ status }: { status: string }) {
  return <span className={`agent-hub__pill agent-hub__pill--${statusTone(status)}`}>{statusLabel(status)}</span>;
}
const recordStatus = (record: RecordData): string => "code" in record ? record.isActive ? "active" : "inactive" : record.status;
function ProviderIcon({ kind, code }: { kind: ConnectionKind; code?: string }) {
  return <span className="agent-hub__icon-tile agent-hub__icon-tile--accent" aria-hidden="true">{code === "google" ? <span className="ext-google-icon">G</span> : kind === "provider" ? <Globe size={18}/> : <Link2 size={18}/>}</span>;
}
function ScopeTags({ scopes }: { scopes?: string | null }) {
  const names = scopesOf(scopes);
  return names.length ? <div className="ext-scopes">{names.map(s => <span key={s} className="agent-hub__tag" title={s}>{s}</span>)}</div> : <span className="agent-hub__hint">No scopes granted</span>;
}
type KeyEntry = { secret: string; setSecret: (v: string) => void; fields: CredentialFields; setFields: (v: CredentialFields) => void; expires: string; setExpires: (v: string) => void; allowed: boolean };
type Operation = { record: RecordData; action: LifecycleAction; returnTo: string };
function ActionDialog({ operation, close, completed }: { operation: Operation; close: () => void; completed: (message: string) => void }) {
  const { record, action, returnTo } = operation;
  const [secret, setSecret] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [resources, setResources] = React.useState<{id: string; name: string; url: string}[] | null>(null);
  const connection = "code" in record ? undefined : record;
  const info = actionInfo(action, connection);
  const [fields, setFields] = React.useState<CredentialFields>(connection?.credentialFields ?? {});
  const [expires, setExpires] = React.useState("");
  const run = async () => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const result = action === "rotate"
        ? await requestExternal<any>(`external-connection-provider/${record.id}`, "PATCH", { clientSecret: secret })
        : action === "credential" ? await requestExternal<any>(`external-connection/${record.id}/credential`, "POST", credentialPayload(secret, expires, fields))
        : await requestExternal<any>(`external-connection/${record.id}/${action}`, "POST");
      setSecret("");
      if (action === "authorize") {
        const target = new URL(result.authorizationUrl);
        if (target.protocol !== "https:" || target.username || target.password) throw new Error("Invalid authorization URL.");
        sessionStorage.setItem(externalConnectionReturnKey, returnTo);
        window.location.assign(target.href);
        return;
      }
      const failed = result.ok === false || ["error", "expired"].includes(result.status);
      if (!failed && action === "test" && record && !("code" in record) && record.provider?.code === "atlassian" && record.authenticationType !== API_KEY) {
        setResources(Array.isArray(result.resources) ? result.resources : []);
        completed("Connection tested successfully.");
        return;
      }
      completed(failed ? "Operation unsuccessful. Check the updated connection status." : action === "credential" ? "Key verified and saved." : action === "revoke" && connection?.authenticationType === API_KEY ? "Disconnected. Delete the key at the provider if you no longer need it." : action === "revoke" && result.remoteRevoked === false ? "Local credentials removed. The provider grant was not revoked remotely." : action === "rotate" ? "Client secret rotated." : action === "test" ? ("Connection tested successfully." + (Array.isArray(result.resources) && result.resources.length ? " Accessible sites: " + result.resources.map((r: any) => r.name + " (" + r.id + ")").join(", ") : "")) : action === "refresh" ? "Access token refreshed." : "Connection revoked.");
      close();
    } catch (e) { setError(e instanceof Error ? e.message : "Operation unsuccessful."); }
    finally { setBusy(false); }
  };
  return <EditorModal open title={info.title} onClose={() => { if (!busy) close(); }} footer={<>
    <button type="button" className="agent-hub__btn" disabled={busy} onClick={close}>{resources ? "Close" : "Cancel"}</button>
    {!resources && <button type="button" className={`agent-hub__btn agent-hub__btn--${action === "revoke" ? "danger" : "primary"}`} disabled={busy || (action === "rotate" && !secret) || (action === "credential" && missingKeyInput(connection?.apiKey, secret, fields).length > 0)} onClick={() => void run()}>{busy && <Spinner/>}{action === "credential" ? "Save and verify" : info.title}</button>}
  </>}>
    <div className="ext-dialog-body"><strong>{record.name}</strong><p>{info.description}</p>
      {action === "rotate" && <label className="agent-ed__field"><span className="agent-ed__label">New client secret</span><input type="password" autoComplete="new-password" className="agent-ed__input" value={secret} disabled={busy} onChange={e => setSecret(e.target.value)} /></label>}
      {action === "credential" && <KeyFields info={connection?.apiKey} stored={connection?.credentialFields} fields={fields} setFields={setFields} secret={secret} setSecret={setSecret} expires={expires} setExpires={setExpires} disabled={busy}/>}
      {resources && <section className="ext-guide-body"><h3>Accessible Atlassian sites</h3>
        {!resources.length && <p>No Jira or Confluence sites were returned for this grant.</p>}
        {resources.map((site, index) => <div key={site.id + index} className="agent-ed__callout"><div><strong>{site.name}</strong><CopyValue label="cloud ID" value={site.id}/><CopyValue label="site URL" value={site.url}/></div></div>)}
      </section>}
      {error && <div className="agent-ed__callout is-err" role="alert">{error}</div>}
    </div>
  </EditorModal>;
}
const actionIcons = { authorize: Link2, credential: KeyRound, test: FlaskConical, refresh: RefreshCw, revoke: Unplug, rotate: KeyRound };
function ActionMenu({ kind, record, can, onOpenRecord, onAction, onReload, disabled = false, card = false }: {
  kind: ConnectionKind; record: RecordData; can: Can; onOpenRecord?: () => void; onAction: (action: LifecycleAction, detail?: Connection) => void;
  onReload?: () => void; disabled?: boolean; card?: boolean;
}) {
  const [detail, setDetail] = React.useState<Connection>();
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [detailError, setDetailError] = React.useState(false);
  const generation = React.useRef(0);
  const menuRecord = kind === "connection" ? (card ? detail ?? (record as Connection) : record as Connection) : undefined;
  const actions: LifecycleAction[] = kind === "provider" ? (can(kind, "partialUpdate") && (record as Provider).clientId ? ["rotate"] : []) :
    (card && (detailLoading || detailError) ? [] : connectionLifecycleActions(menuRecord)).filter(a => can(kind, actionMethod(a)));
  const opened = async (open: boolean) => {
    if (!card || kind !== "connection" || !can(kind, "findOne")) return;
    const token = ++generation.current;
    if (!open) return;
    setDetail(undefined); setDetailLoading(true); setDetailError(false);
    try { const row = await requestExternal<Connection>(`external-connection/${record.id}`); if (token === generation.current) setDetail(row); }
    catch { if (token === generation.current) setDetailError(true); }
    finally { if (token === generation.current) setDetailLoading(false); }
  };
  if (!onOpenRecord && !onReload && !actions.length && !(card && kind === "connection" && can(kind, "findOne"))) return null;
  return <SolidDropdownMenu onOpenChange={open => void opened(open)}>
    <SolidDropdownMenuTrigger asChild><button type="button" className="agent-ed__icon-btn" title="More actions" aria-label={`More actions for ${record.name}`} disabled={disabled}><Ellipsis size={18}/></button></SolidDropdownMenuTrigger>
    <SolidDropdownMenuContent align="end" className="agent-hub agent-ed__menu">
      {onOpenRecord && <SolidDropdownMenuItem onSelect={onOpenRecord}><ExternalLink size={14}/> Open details</SolidDropdownMenuItem>}
      {onReload && <SolidDropdownMenuItem onSelect={onReload}><RefreshCw size={14}/> Reload record</SolidDropdownMenuItem>}
      {(onOpenRecord || onReload) && actions.length > 0 && <SolidDropdownMenuSeparator/>}
      {actions.map(action => { const Icon = actionIcons[action]; return <SolidDropdownMenuItem key={action} className={action === "revoke" ? "is-danger" : undefined} onSelect={() => onAction(action, detail)}><Icon size={14}/> {action === "authorize" ? recordStatus(record) === "pending" ? "Connect" : "Reconnect" : actionInfo(action, menuRecord).title}</SolidDropdownMenuItem>; })}
      {card && detailLoading && <SolidDropdownMenuItem disabled>Loading credential status…</SolidDropdownMenuItem>}
      {card && detailError && <SolidDropdownMenuItem disabled>Open details to check status</SolidDropdownMenuItem>}
    </SolidDropdownMenuContent>
  </SolidDropdownMenu>;
}
function CollectionCard({ kind, record, can, open, action }: { kind: ConnectionKind; record: RecordData; can: Can; open: () => void; action: (action: LifecycleAction, detail?: Connection) => void }) {
  const p = kind === "provider" ? record as Provider : undefined;
  const c = kind === "connection" ? record as Connection : undefined;
  return <article className="agent-hub__card ext-collection-card">
    <div className="agent-hub-card__top">
      <ProviderIcon kind={kind} code={p?.code || c?.provider?.code}/>
      <div className="agent-hub-card__heading">
        <button type="button" className="ext-card-title" onClick={open} disabled={!can(kind, "findOne")} title={record.name}>{record.name}</button>
        <div className="agent-hub-card__tags"><Pill status={recordStatus(record)}/><span className="agent-hub__tag">{p ? p.code : c?.ownershipType === "shared" ? "Shared" : "Personal"}</span></div>
      </div>
      <ActionMenu kind={kind} record={record} can={can} onOpenRecord={can(kind, "findOne") ? open : undefined} onAction={action} card/>
    </div>
    <p className="agent-hub__meta agent-hub-card__desc">{p ? p.description || (p.authenticationTypes ?? [OAUTH]).map(t => methodLabel(t)).join(" and ") : c?.externalAccountName || (c?.status === "pending" ? c.authenticationType === API_KEY ? "Awaiting key" : "Awaiting authorization" : "No linked account")}</p>
    <div className="agent-hub__divider"/>
    <div className="agent-hub-card__foot"><span className="agent-hub__hint">{p ? (p.authenticationTypes ?? [OAUTH]).map(t => methodLabel(t)).join(" · ") : c?.provider?.name || "Provider"}</span><span className="agent-hub__hint">{p ? p.scopes ? `${scopesOf(p.scopes).length} scopes` : "" : c?.lastConnectedAt ? formatDate(c.lastConnectedAt) : "Not connected yet"}</span></div>
    {can(kind, "findOne") && <button type="button" className="ext-card-hit" tabIndex={-1} aria-label={`Open ${record.name}`} onClick={open}/>}
  </article>;
}
export function ExternalConnectionsHub({ kind }: { kind: ConnectionKind }) {
  const navigate = useNavigate(), location = useLocation();
  const { can } = useAccess();
  const loader = React.useCallback((signal: AbortSignal) => loadExternalCollection<RecordData>(kind, signal), [kind]);
  const list = useLoad(loader);
  const [search, setSearch] = React.useState(""), [filter, setFilter] = React.useState("all"), [page, setPage] = React.useState(0);
  const [operation, setOperation] = React.useState<Operation | null>(null);
  const [notice, setNotice] = React.useState("");
  const rows = list.data ?? [];
  const matching = rows.filter(r => [r.name, "code" in r ? r.code : r.provider?.name, "code" in r ? r.description : r.externalAccountName].some(v => v?.toLowerCase().includes(search.trim().toLowerCase())));
  const filtered = matching.filter(r => filter === "all" || recordStatus(r) === filter);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)), current = Math.min(page, pages - 1);
  const provider = kind === "provider";
  const query = menuContext(location.search);
  const open = (recordId: number | "new") => {
    sessionStorage.setItem("fromViewUrl", location.pathname + location.search);
    navigate(editorPath(kind, recordId) + query);
  };
  const filters = ["all", ...(provider ? ["active", "inactive"] : statuses)];
  return <main className="agent-hub-page-scroll ext-hub-scroll"><div className="agent-hub agent-hub-page ext-hub">
    <header className="agent-hub-page__head"><div><h1 className="agent-hub-page__title">{provider ? "Connection Providers" : "Connections"}</h1><p className="agent-hub__meta">{provider ? "Configure external services and choose how connections sign in to them." : "Manage authorized accounts and their access to external services."}</p></div>
      {can(kind, "create") && <button type="button" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm" onClick={() => open("new")}><Plus size={15}/>{provider ? "New provider" : "New connection"}</button>}
    </header>
    {notice && <div className="agent-ed__callout" role="status">{notice}</div>}
    <div className="agent-hub-page__toolbar">
      <div className="agent-hub__seg ext-filters" aria-label="Filter by status">{filters.map(s => <button type="button" aria-pressed={filter === s} key={s} onClick={() => { setFilter(s); setPage(0); }}>{statusLabel(s)} <span>{s === "all" ? matching.length : matching.filter(r => recordStatus(r) === s).length}</span></button>)}</div>
      <div className="agent-hub__row"><label className="agent-hub-page__search"><Search size={14}/><input aria-label="Search records" placeholder={provider ? "Search providers…" : "Search connections…"} value={search} onChange={e => { setSearch(e.target.value); setPage(0); }}/></label>
        <button type="button" className="agent-hub__btn agent-hub__btn--sm" aria-label="Refresh collection" disabled={list.loading} onClick={list.reload}><RefreshCw size={14}/></button></div>
    </div>
    {list.loading ? <SkeletonRows count={4} label="Loading records"/> : list.error ? <EmptyState alert title="Unable to load records" icon={<Link2 size={20}/>} action={<button type="button" className="agent-hub__btn" onClick={list.reload}>Retry</button>}>{list.error}</EmptyState>
      : filtered.length ? <><div className="agent-hub-page__grid">{filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE).map(record => <CollectionCard key={record.id} kind={kind} record={record} can={can} open={() => open(record.id)} action={(action, detail) => setOperation({ record: detail ?? record, action, returnTo: editorPath(kind, record.id) + query })}/>)}</div>
      <div className="agent-hub-page__pager"><span className="agent-hub__hint">{current * PAGE_SIZE + 1}–{Math.min((current + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}</span><div className="agent-hub__row"><button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={current === 0} onClick={() => setPage(current - 1)}><ChevronLeft size={14}/> Previous</button><button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>Next <ChevronRight size={14}/></button></div></div></>
      : <EmptyState title={rows.length ? "No matching records" : provider ? "No providers configured" : "No connections yet"} icon={provider ? <Globe size={22}/> : <Link2 size={22}/>} action={rows.length ? <button type="button" className="agent-hub__btn" onClick={() => { setSearch(""); setFilter("all"); setPage(0); }}>Clear filters</button> : can(kind, "create") ? <button type="button" className="agent-hub__btn agent-hub__btn--primary" onClick={() => open("new")}><Plus size={14}/>{provider ? "Create provider" : "Create connection"}</button> : undefined}>{rows.length ? "Try a different search or status." : provider ? "Create your first provider to allow connections." : "Select an active provider and connect an external account."}</EmptyState>}
    {operation && <ActionDialog key={`${operation.record.id}-${operation.action}`} operation={operation} close={() => setOperation(null)} completed={message => { setNotice(message); list.reload(); }}/>}
  </div></main>;
}

function Section({ title, sub, icon, children }: { title: string; sub?: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return <section className="agent-hub__card ext-section"><CardHead title={title} sub={sub} icon={icon}/><div className="ext-section-body">{children}</div></section>;
}
function InputField({ label, value, change, required, disabled, type = "text", textarea = false, mono = false, placeholder }: { placeholder?: string; label: string; value: string; change: (value: string) => void; required?: boolean; disabled?: boolean; type?: string; textarea?: boolean; mono?: boolean }) {
  const id = React.useId();
  return <label className="agent-ed__field" htmlFor={id}><span className="agent-ed__label">{label}{required && <b> *</b>}</span>
    {textarea ? <textarea id={id} className={`agent-ed__input${mono ? " agent-ed__input--mono" : ""}`} rows={3} value={value} onChange={e => change(e.target.value)} disabled={disabled} required={required}/>
      : <input id={id} className={`agent-ed__input${mono ? " agent-ed__input--mono" : ""}`} type={type} placeholder={placeholder} value={value} onChange={e => change(e.target.value)} disabled={disabled} required={required} autoComplete={type === "password" ? "new-password" : "off"}/>}
  </label>;
}
/** The key goes to Core once and is never read back. */
function KeyFields({ info, stored, fields, setFields, secret, setSecret, expires, setExpires, disabled }: { info?: ApiKeyInfo | null; stored?: CredentialFields | null; fields: CredentialFields; setFields: (v: CredentialFields) => void; secret: string; setSecret: (v: string) => void; expires: string; setExpires: (v: string) => void; disabled: boolean }) {
  return <>
    {info?.fields?.map(f => { const locked = Boolean(f.fixed && stored?.[f.name]); return <React.Fragment key={f.name}>
      <InputField label={f.label} placeholder={f.placeholder} value={fields[f.name] ?? ""} change={value => setFields({ ...fields, [f.name]: value })} disabled={disabled || locked}/>
      {f.fixed && <span className="agent-hub__hint">{locked ? "To use a different one, create a new connection." : "This cannot be changed after the key is verified."}</span>}
    </React.Fragment>; })}
    <InputField label={info?.label ?? "API key or token"} type="password" mono value={secret} change={setSecret} disabled={disabled}/>
    {info && <span className="agent-hub__hint">{info.guide.text} <ExternalLinkLabel href={info.guide.url}>{info.guide.linkLabel}</ExternalLinkLabel></span>}
    <InputField label="Expires on (optional)" type="date" value={expires} change={setExpires} disabled={disabled}/>
  </>;
}
function SharedKeyNote() {
  return <div className="agent-ed__callout is-warn"><Info size={16}/><span>Everyone allowed to use this connection acts as the account that owns the key. Use a dedicated account with only the access you need, not someone's personal account.</span></div>;
}
function useCallbackUri(code: string, enabled: boolean) {
  const [state, setState] = React.useState({ code: "", url: "", loading: false, error: "" });
  React.useEffect(() => {
    if (!enabled || !validCode(code)) { setState({ code, url: "", loading: false, error: enabled ? "" : "Callback URL requires administrator permission." }); return; }
    const controller = new AbortController();
    setState({ code, url: "", loading: true, error: "" });
    const timer = window.setTimeout(() => {
      requestExternal<{ callbackUrl: string }>(`external-connection-provider/callback-url?code=${encodeURIComponent(code)}`, "GET", undefined, controller.signal)
        .then(x => { if (!controller.signal.aborted) setState({ code, url: x.callbackUrl, loading: false, error: "" }); })
        .catch(() => { if (!controller.signal.aborted) setState({ code, url: "", loading: false, error: "Callback URL unavailable. Check backend callback configuration." }); });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [code, enabled]);
  return state.code === code ? state : { url: "", loading: enabled && validCode(code), error: "" };
}
function ProviderFields({ record, draft, setDraft, existing, disabled, mayCallback, definitions }: { record?: Provider; definitions: ProviderDefinition[]; draft: ProviderDraft; setDraft: (draft: ProviderDraft) => void; existing: boolean; disabled: boolean; mayCallback: boolean }) {
  const [preset, setPreset] = React.useState<string>(findPreset(definitions, draft.code) ? draft.code : "other");
  const [pendingPreset, setPendingPreset] = React.useState<string | null>(null);
  const selected = existing ? (findPreset(definitions, draft.code) ? draft.code : "other") : preset;
  const definition = findPreset(definitions, selected);
  const update = (key: keyof ProviderDraft, value: string | boolean) => setDraft({ ...draft, [key]: value });
  const oauth = draft.authenticationTypes.includes(OAUTH);
  const uri = useCallbackUri(draft.code, mayCallback && oauth);
  const locked = existing || disabled;
  const methods: AuthenticationType[] = definition?.apiKey ? [OAUTH, API_KEY] : [OAUTH];
  // A provider created without an OAuth client cannot gain one later.
  const noClient = existing && !record?.clientId;
  const stopping = (record?.authenticationTypes ?? []).filter(t => !draft.authenticationTypes.includes(t) && record?.connectionCounts?.[t]);
  const applyPreset = (value: string) => { setPreset(value); setDraft(newProvider(findPreset(definitions, value))); setPendingPreset(null); };
  const choose = (value: string) => {
    if (value === preset) return;
    if (JSON.stringify(draft) !== JSON.stringify(newProvider(findPreset(definitions, preset)))) setPendingPreset(value);
    else applyPreset(value);
  };
  return <div className="ext-editor-columns">
    <div className="ext-editor-fields">
      <Section title="Provider" icon={<Globe size={16}/>} sub="Choose the service and how connections sign in to it.">
        <div className="agent-ed__field"><span className="agent-ed__label">Provider type <b>*</b></span><EditorSelect label="Provider type" value={selected} options={presetOptions(definitions)} onChange={choose} disabled={locked}/>
          <span className="agent-hub__hint">{existing ? "This cannot be changed after the provider is created." : "Choose this first. It fills in the rest of the form."}</span></div>
        {selected === "other" && <><InputField label="Identifier" required mono placeholder="my-service" value={draft.code} change={v => update("code", v)} disabled={locked}/>
          <span className="agent-hub__hint">Lowercase letters, numbers and dashes. It becomes part of the callback URL.</span></>}
        <InputField label="Name" required value={draft.name} change={v => update("name", v)} disabled={disabled}/>
        <InputField label="Slug (permission key)" mono value={draft.slug ?? ""} change={v => update("slug", v)} disabled={disabled || existing}/>
        <InputField label="Description" textarea value={draft.description} change={v => update("description", v)} disabled={disabled}/>
        <fieldset className="agent-ed__field ext-methods"><legend className="agent-ed__label">Allowed connection methods <b>*</b></legend>
          {methods.length === 1 ? <span className="agent-hub__tag ext-auth-tag">{methodLabel(OAUTH)}</span> : methods.map(type => <label key={type} className="ext-active">
            <input type="checkbox" checked={draft.authenticationTypes.includes(type)} disabled={disabled || (type === OAUTH && noClient)} onChange={() => setDraft({ ...draft, authenticationTypes: toggleMethod(draft.authenticationTypes, type) })}/>
            <span><strong>{methodLabel(type, definition?.apiKey)}</strong><br/><span className="agent-hub__hint">{type === API_KEY ? "Each connection stores its own key. No OAuth app is needed." : noClient ? "Create a separate provider to use OAuth." : "People sign in at the provider and approve access."}</span></span></label>)}
          {!draft.authenticationTypes.length && <span className="agent-ed__error" role="alert">Choose at least one method.</span>}
        </fieldset>
        {stopping.map(type => <div key={type} className="agent-ed__callout is-warn" role="alert"><Info size={16}/><span>Saving stops {record!.connectionCounts![type]} connection{record!.connectionCounts![type] === 1 ? "" : "s"} using {methodLabel(type, definition?.apiKey)} immediately. Turning the method on again restores them.</span></div>)}
        <fieldset className="agent-ed__field ext-methods ext-provider-status"><legend className="agent-ed__label">Provider status</legend>
          <label className="ext-active"><input type="checkbox" checked={draft.isActive} disabled={disabled} onChange={e => update("isActive", e.target.checked)}/><span><strong>Active</strong><br/><span className="agent-hub__hint">Available when creating new connections.</span></span></label>
        </fieldset>
      </Section>
      {oauth && <Section title="OAuth client" icon={<KeyRound size={16}/>} sub="Credentials from the provider developer console.">
        <InputField label="Client ID" required mono value={draft.clientId} change={v => update("clientId", v)} disabled={locked}/>
        {existing ? <div className="agent-ed__callout"><LockKeyhole size={16}/><span>Client secret stored securely. Use Rotate client secret in the action menu to change it.</span></div> : <InputField label="Client secret" type="password" required value={draft.clientSecret} change={v => update("clientSecret", v)} disabled={disabled}/>}
        <InputField label="Scopes" required textarea mono value={draft.scopes} change={v => update("scopes", v)} disabled={locked}/>
        <span className="agent-hub__hint">Space-separated permissions. Required: {(findPreset(definitions, selected)?.requiredScopes ?? ["openid"]).join(", ") || "provider-specific permissions"}.</span>
        <div className="agent-ed__field"><span className="agent-ed__label">Callback URI</span>{uri.url ? <CopyValue value={uri.url} label="callback URL"/> : <span role="status" className="agent-hub__hint">{uri.loading ? "Loading callback URL…" : uri.error || "Enter a valid identifier."}</span>}</div>
      </Section>}
      <Section title="Endpoints" icon={<Link2 size={16}/>} sub="Approved HTTPS endpoints.">
        {oauth && definition?.configuration?.endpointMode === "tenant" && <InputField label={definition.configuration.tenantLabel || "Tenant"} mono value={draft.authorizationUrl.split("/")[3] || definition.configuration.tenantDefault || ""} disabled={locked} change={tenant => setDraft({ ...draft, ...tenantEndpoints(definition, tenant) })}/>}
        {endpointFields.filter(([key]) => oauth || key === "baseUrl").map(([key, label]) => <InputField key={key} label={label} type="url" mono required={key !== "revocationUrl"} value={draft[key]} change={v => update(key, v)} disabled={locked || (definition && definition.configuration?.endpointMode !== "editable")}/>)}
      </Section>
      {existing && <div className="agent-ed__callout"><ShieldCheck size={16}/><span>Provider type, client identity, endpoints and scopes are immutable once saved.</span></div>}
    </div>
    <ProviderGuide preset={findPreset(definitions, selected)} draft={draft} callback={uri.url} callbackLoading={uri.loading} callbackError={uri.error}/>
    {pendingPreset && <EditorModal open title="Switch provider type?" onClose={() => setPendingPreset(null)} footer={<><button type="button" className="agent-hub__btn" onClick={() => setPendingPreset(null)}>Cancel</button><button type="button" className="agent-hub__btn agent-hub__btn--primary" onClick={() => applyPreset(pendingPreset)}>Switch provider</button></>}><p>This replaces the unsaved configuration, including credentials and endpoints, with the selected provider defaults.</p></EditorModal>}
  </div>;
}
function ConnectionFields({ onKeyInfo, draft, setDraft, record, disabled, admin, keyEntry }: { onKeyInfo: (info?: ApiKeyInfo | null) => void; keyEntry: KeyEntry; draft: ConnectionDraft; setDraft: (draft: ConnectionDraft) => void; record?: Connection; disabled: boolean; admin: boolean }) {
  const optionsLoader = React.useCallback((signal: AbortSignal) => record?.id ? Promise.resolve([] as ProviderOption[]) : loadExternalCollection<ProviderOption>("provider", signal, true), [record?.id]);
  const options = useLoad(optionsLoader);
  const existing = Boolean(record?.id);
  const chosen = options.data?.find(p => String(p.id) === draft.providerId);
  React.useEffect(() => onKeyInfo(chosen?.apiKey), [chosen, onKeyInfo]);
  const methods = chosen?.authenticationTypes ?? (chosen ? [OAUTH] : []);
  const usesKey = (record?.authenticationType ?? draft.authenticationType) === API_KEY;
  const choose = (providerId: string) => {
    const types = options.data?.find(p => String(p.id) === providerId)?.authenticationTypes ?? [OAUTH];
    keyEntry.setSecret(""); keyEntry.setFields({});
    setDraft({ ...draft, providerId, authenticationType: types.length === 1 ? types[0] : "" });
  };
  return <div className="ext-editor-columns"><div className="ext-editor-fields">
    <Section title="Connection" icon={<Link2 size={16}/>} sub="Name a managed connection and select its provider.">
      <InputField label="Name" required value={draft.name} change={name => setDraft({ ...draft, name })} disabled={disabled}/>
      <InputField label="Slug (permission key)" mono value={draft.slug ?? ""} change={slug => setDraft({ ...draft, slug })} disabled={disabled || existing}/>
      {existing ? <div className="agent-ed__field"><span className="agent-ed__label">Provider</span><span>{record?.provider?.name || "—"}</span></div> : <div className="agent-ed__field"><span className="agent-ed__label">Provider <b>*</b></span>
        <EditorSelect label="Provider" value={draft.providerId} disabled={disabled || options.loading || Boolean(options.error)} options={[{value:"", label:"Select an active provider"}, ...(options.data ?? []).map(p => ({ value: String(p.id), label: `${p.name} (${p.code})` }))]} onChange={choose}/>
        {options.loading && <span className="agent-hub__hint">Loading active providers…</span>}{options.error && <span className="agent-ed__error" role="alert">{options.error} <button className="agent-ed__link" type="button" onClick={options.reload}>Retry</button></span>}
        {!options.loading && !options.error && !options.data?.length && <span className="agent-hub__hint">No active providers. Ask an administrator to configure one.</span>}
      </div>}
      {existing ? <div className="agent-ed__field"><span className="agent-ed__label">Connection method</span><span>{methodLabel(record?.authenticationType ?? OAUTH, record?.apiKey)}</span></div>
        : methods.length > 1 ? <div className="agent-ed__field"><span className="agent-ed__label">Connection method <b>*</b></span>
          <EditorSelect label="Connection method" value={draft.authenticationType} disabled={disabled} options={[{ value: "", label: "Choose how to connect" }, ...methods.map(t => ({ value: t, label: methodLabel(t, chosen?.apiKey) }))]} onChange={v => { keyEntry.setSecret(""); keyEntry.setFields({}); setDraft({ ...draft, authenticationType: v as AuthenticationType }); }}/>
          <span className="agent-hub__hint">This cannot be changed after the connection is created.</span></div>
        : chosen && <div className="agent-ed__field"><span className="agent-ed__label">Connection method</span><span>{methodLabel(methods[0], chosen.apiKey)}</span></div>}
      <div className="agent-ed__field"><span className="agent-ed__label">Ownership</span><EditorSelect label="Ownership" value={draft.ownershipType} disabled={disabled || existing} options={[{value:"personal",label:"Personal"},{value:"shared",label:"Shared",disabled:!admin}]} onChange={v => setDraft({ ...draft, ownershipType: v as ConnectionDraft["ownershipType"] })}/><span className="agent-hub__hint">Personal connections belong to their creator. Shared connections require the shared creation permission.</span></div>
      {usesKey && draft.ownershipType === "shared" && <SharedKeyNote/>}
    </Section>
    {!existing && usesKey && keyEntry.allowed && <Section title="Key" icon={<KeyRound size={16}/>} sub="Checked with the provider before it is saved.">
      <KeyFields info={chosen?.apiKey} {...keyEntry} disabled={disabled}/>
      <span className="agent-hub__hint">You can also leave this empty and enter the key later.</span>
    </Section>}
    {record && <Section title="Connection status" sub="Live status from the managed credential record." icon={<ShieldCheck size={16}/>}>
      <div className="ext-status-head"><Pill status={record.status}/><span className="agent-hub__hint">{record.hasCredential ? "Credentials stored securely" : "No active credentials"}</span></div>
      <dl className="ext-details">{(record.apiKey?.fields ?? []).map(f => <React.Fragment key={f.name}><dt>{f.label}</dt><dd>{record.credentialFields?.[f.name] || "—"}</dd></React.Fragment>)}<dt>External account</dt><dd>{record.externalAccountName || "—"}</dd><dt>Account ID</dt><dd>{record.externalAccountId ? <CopyValue value={record.externalAccountId} label="external account ID"/> : "—"}</dd><dt>Last connected</dt><dd>{formatDate(record.lastConnectedAt)}</dd><dt>{usesKey ? "Key expires" : "Access token expires"}</dt><dd>{record.hasCredential && !record.accessTokenExpiresAt ? usesKey ? "No expiry date entered" : "Provider did not specify expiry" : formatDate(record.accessTokenExpiresAt)}</dd></dl>
      <div className="agent-ed__field"><span className="agent-ed__label">Granted scopes</span>{usesKey ? <span className="agent-hub__hint">Set at the provider. It refuses anything the key does not allow.</span> : <ScopeTags scopes={record.grantedScopes}/>}</div>
      {record.lastError && <div className="agent-ed__callout is-err" role="alert">{record.lastError}</div>}
    </Section>}
  </div><aside className="agent-hub__card ext-guide"><CardHead icon={<BookOpen size={16}/>} title="Manage this connection" sub="Authorize, verify and maintain access."/><div className="ext-guide-body">
    {usesKey ? <>
      <section className="ext-connection-guide"><h3><KeyRound size={16}/> Enter or replace the key</h3><p>SolidX checks the key with the provider before saving it. A key that fails the check never replaces a working one. To switch to a different external account, disconnect first.</p></section>
      <section className="ext-connection-guide"><h3><FlaskConical size={16}/> Test connection</h3><p>Check that the stored key still works and belongs to the same account.</p></section>
      <section className="ext-connection-guide"><h3><Unplug size={16}/> Disconnect</h3><p>This removes the key from SolidX only. Delete the key at the provider to stop it working everywhere.</p></section>
      <div className="agent-ed__callout"><LockKeyhole size={16}/><span>Keys are encrypted on the server and never shown again.</span></div>
    </> : <>
    <section className="ext-connection-guide"><h3><Link2 size={16}/> Connect your account</h3><p>Save the connection first, then choose Connect from the ellipsis menu. Approve the requested permissions at the provider. SolidX returns you to this record.</p></section>
    <section className="ext-connection-guide"><h3><FlaskConical size={16}/> Test connection</h3><p>Verify the stored grant against the provider's account endpoint. This does not expose the credential.</p></section>
    <section className="ext-connection-guide"><h3><RefreshCw size={16}/> Refresh or reconnect</h3><p>{record?.hasCredential && record.canRefresh === false ? "This grant has no refresh token. Reconnect when it expires, or disconnect first to authorize again." : "Refresh obtains a new access token when supported. If the grant expires or is revoked, reconnect to authorize again."}</p></section>
    <section className="ext-connection-guide"><h3><Unplug size={16}/> Revoke access</h3><p>{record?.remoteRevocationSupported === false ? "Disconnect locally removes SolidX credentials. To revoke remote access, remove the app in the provider account settings." : "Revoke removes stored credentials and, when the provider supports it, revokes the remote grant. The connection record is retained."}</p></section>
    <div className="agent-ed__callout"><LockKeyhole size={16}/><span>Access and refresh tokens are encrypted on the server and are never shown in this interface.</span></div>
    </>}
  </div></aside></div>;
}

/** Remount per record to prevent stale drafts or credentials crossing routes. */
export function ExternalConnectionEditor({ kind }: { kind: ConnectionKind }) {
  const { id } = useParams();
  return <ExternalConnectionEditorBody key={`${kind}-${id}`} kind={kind} id={id ?? "new"}/>;
}
function ExternalConnectionEditorBody({ kind, id }: { kind: ConnectionKind; id: string }) {
  const navigate = useNavigate(), location = useLocation();
  const { admin, can } = useAccess();
  const provider = kind === "provider", isNew = id === "new";
  const loader = React.useCallback((signal: AbortSignal) => isNew ? Promise.resolve(null) : requestExternal<RecordData>(`${modelPath(kind)}/${encodeURIComponent(id)}`, "GET", undefined, signal), [kind, id, isNew]);
  const loaded = useLoad(loader);
  const definitionsLoader = React.useCallback((signal: AbortSignal) => provider ? requestExternal<ProviderDefinition[]>("external-connection-provider/definitions", "GET", undefined, signal) : Promise.resolve([] as ProviderDefinition[]), [provider]);
  const definitions = useLoad(definitionsLoader);
  const [p, setP] = React.useState<ProviderDraft>(otherProvider);
  const [c, setC] = React.useState<ConnectionDraft>({name:"",providerId:"",authenticationType:"",ownershipType:"personal"});
  const [secret, setSecret] = React.useState(""), [expires, setExpires] = React.useState(""), [fields, setFields] = React.useState<CredentialFields>({});
  const [baseline, setBaseline] = React.useState("");
  const [busy, setBusy] = React.useState(false), [error, setError] = React.useState<string>((location.state as { externalError?: string } | null)?.externalError ?? ""), [notice, setNotice] = React.useState("");
  const [operation, setOperation] = React.useState<Operation | null>(null);
  const [keyInfo, setKeyInfo] = React.useState<ApiKeyInfo | null | undefined>();
  const [discard, setDiscard] = React.useState<(() => void) | null>(null);
  const query = menuContext(location.search);
  const record = loaded.data ?? undefined;
  const connection = !provider && record ? record as Connection : undefined;
  const activityAccess = useActivityAccess(connection);
  const [tab, setTab] = React.useState("details");
  const showTabs = Boolean(connection?.slug && activityAccess.allowed);
  const activityTab = showTabs && tab === "activity";
  const snapshot = JSON.stringify(provider ? p : c);
  React.useEffect(() => {
    if (loaded.loading || loaded.error || definitions.loading || definitions.error || !definitions.data) return;
    if (provider) { const draft = record ? providerDraft(record as Provider) : newProvider(findPreset(definitions.data, "google") ?? definitions.data[0]); setP(draft); setBaseline(JSON.stringify(draft)); }
    else { const item = record as Connection | undefined; const draft: ConnectionDraft = {name:item?.name ?? "", slug:item?.slug ?? "", providerId:item ? String(item.providerId) : "", authenticationType:item?.authenticationType ?? "", ownershipType:item?.ownershipType ?? "personal"}; setC(draft); setBaseline(JSON.stringify(draft)); }
  }, [loaded.loading, loaded.error, definitions.loading, definitions.error, definitions.data, record, provider]);
  const dirty = Boolean(baseline) && snapshot !== baseline;
  const canSave = can(kind, isNew ? "create" : "update");
  const ready = !loaded.loading && !loaded.error && !definitions.loading && !definitions.error && Boolean(baseline) && (isNew || Boolean(record));
  useLeaveGuard(dirty && !busy, leave => setDiscard(() => leave));
  const back = () => { const leave = () => navigate(hubPath(kind) + query); if (dirty) setDiscard(() => leave); else leave(); };
  const withKey = !provider && isNew && c.authenticationType === API_KEY && keyInputStarted(secret, fields);
  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canSave || busy || !ready) return;
    setError(""); setNotice("");
    if (provider && !p.authenticationTypes.length) { setError("Choose at least one connection method."); return; }
    if (provider && isNew && (!validCode(p.code) || p.authenticationTypes.includes(OAUTH) && missingScopes(definitions.data ?? [], p.code, p.scopes).length > 0)) { setError("Use a lowercase identifier and include the required provider scopes."); return; }
    if (!provider && isNew && !/^\d+$/.test(c.providerId)) { setError("Select an active provider."); return; }
    if (!provider && isNew && !c.authenticationType) { setError("Choose a connection method."); return; }
    const missing = withKey ? missingKeyInput(keyInfo, secret, fields) : [];
    if (missing.length) { setError(`Enter the ${missing.join(" and ")}, or leave the key section empty.`); return; }
    setBusy(true);
    try {
      const payload = provider ? providerSavePayload(p, isNew) : connectionSavePayload(c, isNew);
      const saved = await requestExternal<RecordData>(modelPath(kind) + (isNew ? "" : `/${id}`), isNew ? "POST" : "PUT", payload);
      if (provider) setP(old => ({...old,clientSecret:""}));
      // The connection now exists, so a key that fails the check is reported there and can be entered again.
      let externalError: string | undefined;
      if (withKey) {
        try { await requestExternal(`external-connection/${saved.id}/credential`, "POST", credentialPayload(secret, expires, fields)); }
        catch (e) { externalError = `The connection was created, but its key was not saved. ${e instanceof Error ? e.message : ""}`; }
        setSecret("");
      }
      setBaseline(snapshot); setNotice("Saved successfully.");
      if (isNew) navigate(editorPath(kind,saved.id) + query,{replace:true,state:{externalError}});
      else loaded.reload();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save."); }
    finally { setBusy(false); }
  };
  const status = record ? recordStatus(record) : "draft";
  const title = (provider ? p.name : c.name) || (provider ? "New provider" : "New connection");
  return <main className="agent-editor agent-hub ext-editor"><div className="agent-ed__main">
    <header className="agent-ed__top ext-editor-header"><button className="agent-ed__icon-btn" type="button" aria-label="Back to collection" onClick={back} disabled={busy}><ArrowLeft size={16}/></button>
      <span className="agent-ed__avatar" aria-hidden="true">{provider ? <Globe size={16}/> : <Link2 size={16}/>}</span><div className="agent-ed__identity"><h1 title={title}>{title}</h1>{record && <Pill status={status}/>}</div>
      <div className="agent-ed__actions">{dirty && <span className="agent-ed__saved">Unsaved changes</span>}{!dirty && notice === "Saved successfully." && <span className="agent-ed__saved" role="status"><Check size={13}/> Saved</span>}
        {!activityTab && canSave && ready && <button type="submit" form="external-connection-editor" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm" disabled={busy || (!isNew && !dirty)}>{busy && <Spinner/>}{withKey ? "Save and verify" : "Save"}</button>}
        {!activityTab && record && ready && <ActionMenu kind={kind} record={record} can={can} disabled={busy || dirty} onReload={loaded.reload} onAction={action => setOperation({record,action,returnTo:editorPath(kind,record.id)+query})}/>}
      </div></header>
    {showTabs && <div className="agent-ed__subtabs ext-editor-subtabs"><EditorTabs label="Connection sections" value={tab} onChange={setTab} tabs={[{value:"details",label:"Details"},{value:"activity",label:"Activity"}]}/></div>}
    <div className="agent-ed__body ext-editor-scroll">
      {loaded.loading || definitions.loading || (!baseline && !loaded.error && !definitions.error) ? <SkeletonRows label="Loading record"/> : loaded.error || definitions.error || !ready ? <EmptyState alert icon={<Link2 size={20}/>} title="This record could not be loaded" action={<button type="button" className="agent-hub__btn" onClick={() => { loaded.reload(); definitions.reload(); }}>Retry</button>}>{loaded.error || definitions.error || "Record unavailable."}</EmptyState> : activityTab ? <div className="ext-editor-content" role="tabpanel"><ExternalActivityCollection connectionSlug={connection!.slug!}/></div> : <form id="external-connection-editor" onSubmit={save} className="ext-editor-content">
        {error && <div className="agent-ed__callout is-err" role="alert">{error}</div>}
        {notice && notice !== "Saved successfully." && <div className={`agent-ed__callout${notice.startsWith("Operation unsuccessful") ? " is-err" : ""}`} role="status">{notice}</div>}
        {provider ? <ProviderFields record={record as Provider | undefined} definitions={definitions.data ?? []} key={record?.id ?? "new"} draft={p} setDraft={setP} existing={!isNew} disabled={busy || !canSave} mayCallback={can("provider","callbackUrl")}/> : <ConnectionFields draft={c} onKeyInfo={setKeyInfo} setDraft={setC} record={record as Connection | undefined} disabled={busy || !canSave} admin={admin} keyEntry={{ secret, setSecret, fields, setFields, expires, setExpires, allowed: can("connection", "setCredential") }}/>}
      </form>}
    </div>
    {discard && <EditorModal open title="Discard unsaved changes?" onClose={() => setDiscard(null)} footer={<><button type="button" className="agent-hub__btn" onClick={() => setDiscard(null)}>Keep editing</button><button type="button" className="agent-hub__btn agent-hub__btn--danger" onClick={() => { const leave=discard; setDiscard(null); leave(); }}>Discard</button></>}><p>Your unsaved edits will be lost.</p></EditorModal>}
    {operation && <ActionDialog operation={operation} close={() => setOperation(null)} completed={message => { setError(""); setNotice(message); loaded.reload(); }}/>}
  </div></main>;
}
