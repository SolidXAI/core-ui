import React from "react";
import qs from "qs";
import { BookOpen, Bot, ChevronDown, ChevronRight, CircleHelp, Dot, ListChecks, MessagesSquare, Search, Server, TriangleAlert, User, Wrench } from "lucide-react";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { SolidDialog, SolidDialogDescription, SolidDialogHeader, SolidDialogTitle } from "../../../../../components/shad-cn-ui";
import { SolidAgentMarkdown } from "../../../../../components/core/solid-agent/SolidAgentMarkdown";
import { getAgentEventFailure } from "../../../../../components/core/extension/solid-core/agentEvent/list/AgentEventOutcomeListWidget";
import { eventTimeShift } from "../../../../../components/core/extension/solid-core/agentToolRegistry/agentEventTime";
import { SectionHead } from "./AgentEditorParts";
import { BackLink, EmptyState, Pager, RefreshButton, Reveal, Segmented, SkeletonRows } from "./EditorKit";
import { compactNumber, describeEvent, duration, joinToolCalls, jobStatus, KEY_EVENT_TYPES, processStatus, sessionStatus, type AgentEventRecord, type EventKind, type SessionTone } from "./agentEditorData";
import { displayNameOf } from "./displayName";

/** What an agent has done and is doing: its sessions, jobs and processes. */

const sessionApi = createSolidEntityApi("agentSession");
const eventApi = createSolidEntityApi("agentEvent");
const jobApi = createSolidEntityApi("agentJob");
const processApi = createSolidEntityApi("agentProcess");
const FRESH = { refetchOnMountOrArgChange: true };
const PAGE_SIZE = 25;
const EVENT_PAGE_SIZE = 50;
const SESSION_FIELDS = ["id", "sessionId", "trigger", "status", "turnCount", "totalInputTokens", "totalOutputTokens", "totalCost", "startedAt", "endedAt", "error"];
const EventFormView = React.lazy(() => import("../../../../../components/core/form/SolidFormView"));

const TRIGGERS: Record<string, string> = { interactive: "Chat", api: "API", webhook: "Webhook", mcp: "MCP" };
const triggerLabel = (value: unknown) => {
  const trigger = String(value ?? "");
  return TRIGGERS[trigger] ?? (trigger.startsWith("embed:") ? "Web chat" : trigger || "Unknown");
};
const RUNNERS: Record<string, string> = { local: "This server", docker: "Docker", ecs: "AWS ECS" };
const timeOf = (value: unknown) => value ? Date.parse(String(value)) : NaN;
const startedAt = (value: unknown) => {
  const date = new Date(timeOf(value));
  if (Number.isNaN(date.getTime())) return "Unknown";
  const today = date.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(undefined, today ? { hour: "2-digit", minute: "2-digit" } : { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
};
const between = (from: unknown, to: unknown) => duration((to ? timeOf(to) : Date.now()) - timeOf(from));
const tokensOf = (session: any) => compactNumber(Number(session.totalInputTokens ?? 0) + Number(session.totalOutputTokens ?? 0));
const joined = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" · ");
const toolLabel = (name: string) => name ? displayNameOf({ name }) : "";
const shortId = (session: any) => String(session.sessionId ?? `#${session.id}`).split("-")[0];

function StatusPill({ status }: { status: { label: string; tone: SessionTone } }) {
  return <span className={`agent-hub__pill agent-ed__pill--${status.tone}`}>{status.label}</span>;
}

/** What each session is about: the first message of it. */
function useFirstMessages(sessionIds: number[]): Map<number, string> {
  const { data } = eventApi.useGetSolidEntitiesQuery(qs.stringify({
    offset: 0, limit: 200, sort: ["id:asc"], populate: ["session"],
    filters: { $and: [{ session: { id: { $in: sessionIds } } }, { eventType: { $eq: "UserMessage" } }, { turnNumber: { $eq: 1 } }] },
  }), { skip: !sessionIds.length, ...FRESH });
  return React.useMemo(() => {
    const messages = new Map<number, string>();
    for (const event of (data?.records ?? []) as any[]) {
      const text = String(event.content ?? "").trim();
      if (text && event.session?.id && !messages.has(event.session.id)) messages.set(event.session.id, text);
    }
    return messages;
  }, [data]);
}

/** Sessions of an agent, or only those that ran in one process. */
function SessionList({ agentId, processId, head, empty, onOpen }: { agentId: number; processId?: number; head: (refresh: React.ReactNode) => React.ReactNode; empty: React.ReactNode; onOpen: (session: any) => void }) {
  const [offset, setOffset] = React.useState(0);
  const { currentData, isFetching, isError, refetch } = sessionApi.useGetSolidEntitiesQuery(qs.stringify({
    offset, limit: PAGE_SIZE, sort: ["startedAt:desc", "id:desc"], filters: { agent: { id: { $eq: agentId } }, ...(processId ? { process: { id: { $eq: processId } } } : {}) }, fields: SESSION_FIELDS,
  }), FRESH);
  const sessions: any[] = currentData?.records ?? [];
  const messages = useFirstMessages(sessions.map((session) => session.id));
  return <>
    {head(<RefreshButton what="sessions" busy={isFetching} onClick={() => void refetch()} />)}
    {isError ? <EmptyState alert icon={<MessagesSquare size={20} />} title="Sessions could not be loaded" action={<button type="button" className="agent-hub__btn" onClick={() => void refetch()}>Try again</button>} />
      : isFetching && !currentData ? <SkeletonRows label="Loading sessions" count={5} />
      : !sessions.length ? empty
      : <div className="agent-hub__card agent-ed__table-wrap"><table className="agent-ed__table">
        <thead><tr><th scope="col">Session</th><th scope="col">Status</th><th scope="col" className="is-number">Turns</th><th scope="col" className="is-number">Tokens</th><th scope="col" className="is-number">Cost</th><th scope="col">Started</th><th aria-label="Open" /></tr></thead>
        <tbody>{sessions.map((session) => {
          const message = messages.get(session.id);
          return <tr key={session.id} onClick={() => onOpen({ ...session, message })}>
            <td className="agent-ed__session"><button type="button" className="agent-ed__session-open" title={message}>{message ?? `Session ${shortId(session)}`}</button>
              <span className="agent-hub__hint">{triggerLabel(session.trigger)}{message && <> · <span className="agent-hub__mono">{shortId(session)}</span></>}</span></td>
            <td><StatusPill status={sessionStatus(session.status, Boolean(session.endedAt))} /></td>
            <td className="is-number">{session.turnCount ?? 0}</td>
            <td className="is-number">{tokensOf(session)}</td>
            <td className="is-number">${Number(session.totalCost ?? 0).toFixed(2)}</td>
            <td className="agent-hub__hint">{startedAt(session.startedAt)}</td><td><ChevronRight className="agent-ed__row-go" size={15} aria-hidden="true" /></td></tr>;
        })}</tbody></table>
        <Pager offset={offset} pageSize={PAGE_SIZE} total={Number(currentData?.meta?.totalRecords ?? sessions.length)} busy={isFetching} onChange={setOffset} />
      </div>}
  </>;
}

export function AgentSessions({ agentId, agentName }: { agentId: number; agentName: string }) {
  const [open, setOpen] = React.useState<any | null>(null);
  if (open) return <SessionDetail session={open} backLabel="All sessions" onBack={() => setOpen(null)} />;
  return <SessionList agentId={agentId} onOpen={setOpen} head={(refresh) => <SectionHead title="Sessions" meta={`Every conversation and run of ${agentName}.`}>{refresh}</SectionHead>}
    empty={<EmptyState icon={<MessagesSquare size={20} />} title="No sessions yet">Every conversation and run of this agent shows up here.</EmptyState>} />;
}

const EVENT_ICONS: Record<EventKind, React.ReactNode> = {
  user: <User size={14} />, reply: <Bot size={14} />, tool: <Wrench size={14} />, skill: <BookOpen size={14} />, question: <CircleHelp size={14} />, error: <TriangleAlert size={14} />, other: <Dot size={16} />,
};
/** Markdown without its marks, for a preview of one or two lines. */
const plain = (value: string) => value.replace(/\*\*|`|^#{1,6} /gm, "");
/** Indents JSON; anything else stays as it is. */
const pretty = (value: string) => { try { return JSON.stringify(JSON.parse(value), null, 2); } catch { return value; } };

function EventRow({ event, shift, onOpenRecord }: { event: AgentEventRecord; shift: number; onOpenRecord: (id: number) => void }) {
  const [open, setOpen] = React.useState(false);
  const { kind, title, text } = describeEvent(event, toolLabel);
  const failure = getAgentEventFailure(event);
  const time = timeOf(event.createdAt);
  const waiting = /ToolCalling$/.test(event.eventType ?? "");
  const tokens = Number(event.inputTokens ?? 0) + Number(event.outputTokens ?? 0);
  const facts = joined(event.durationMs != null && duration(event.durationMs), tokens > 0 && `${compactNumber(tokens)} tokens`, Number(event.cost) > 0 && `$${Number(event.cost).toFixed(4)}`);
  return <li className={`agent-ed__event is-${failure ? "error" : kind}`}>
    <button type="button" className="agent-ed__event-head" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className="agent-ed__event-icon" aria-hidden="true">{failure ? <TriangleAlert size={14} /> : EVENT_ICONS[kind]}</span>
      <span className="agent-ed__event-copy"><span className="agent-ed__event-title">{title}{failure && kind === "tool" && <span className="agent-hub__tag agent-ed__tag--error">Failed</span>}</span>
        {text && !open && <span className="agent-ed__event-text">{failure && kind === "tool" ? failure.message : kind === "user" || kind === "reply" ? plain(text) : text}</span>}</span>
      <span className="agent-ed__event-meta">{facts && <span>{facts}</span>}{Number.isFinite(time) && <time dateTime={new Date(time + shift).toISOString()}>{new Date(time + shift).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</time>}
        <ChevronDown size={14} aria-hidden="true" /></span>
    </button>
    <Reveal open={open}><div className="agent-ed__event-body">
      {failure && <div className="agent-ed__callout is-err"><span className="agent-ed__row-copy">{failure.message}{failure.guidance && <span>{failure.guidance}</span>}</span></div>}
      {event.toolArguments && <EventBlock label="Asked for" text={pretty(event.toolArguments)} />}
      {event.toolOutput && <EventBlock label="Got back" text={pretty(event.toolOutput)} />}
      {!event.toolArguments && !event.toolOutput && text && !(failure && failure.message === text) && (kind === "user" || kind === "reply" ? <SolidAgentMarkdown text={text} /> : <p>{text}</p>)}
      {waiting && !event.toolOutput && <p className="agent-hub__hint">No result was recorded for this call yet.</p>}
      <button type="button" className="agent-ed__link" onClick={() => onOpenRecord(event.id)}>Open the full record</button>
    </div></Reveal>
  </li>;
}

function EventBlock({ label, text }: { label: string; text: string }) {
  return <div className="agent-ed__event-block"><span className="agent-hub__label">{label}</span><pre>{text}</pre></div>;
}

/** One session as a timeline: what was asked, which tools ran, what came back. */
function SessionDetail({ session: opened, backLabel, onBack }: { session: any; backLabel: string; onBack: () => void }) {
  const [view, setView] = React.useState<"key" | "all">("key");
  const [search, setSearch] = React.useState("");
  const [query, setQuery] = React.useState("");
  const [offset, setOffset] = React.useState(0);
  const [recordId, setRecordId] = React.useState<number | null>(null);
  React.useEffect(() => {
    const timer = window.setTimeout(() => { setQuery(search.trim()); setOffset(0); }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  const latest = sessionApi.useGetSolidEntitiesQuery(qs.stringify({ offset: 0, limit: 1, filters: { id: { $eq: opened.id } }, fields: SESSION_FIELDS }), FRESH);
  const session = { ...opened, ...latest.currentData?.records?.[0] };
  const conditions: object[] = [{ session: { id: { $eq: opened.id } } }];
  if (view === "key") conditions.push({ eventType: { $in: KEY_EVENT_TYPES } });
  if (query) conditions.push({ $or: ["eventType", "toolName", "content", "toolArguments", "toolOutput"].map((field) => ({ [field]: { $containsi: query } })) });
  const result = eventApi.useGetSolidEntitiesQuery(qs.stringify({
    offset, limit: EVENT_PAGE_SIZE, sort: ["createdAt:asc", "id:asc"], filters: { $and: conditions },
    fields: ["id", "createdAt", "eventType", "toolName", "content", "toolArguments", "toolOutput", "toolReturncode", "durationMs", "cost", "inputTokens", "outputTokens", "eventData"],
  }), FRESH);
  const records = (result.currentData?.records ?? []) as AgentEventRecord[];
  const shift = React.useMemo(() => eventTimeShift(records as any), [records]);
  const events = view === "key" ? joinToolCalls(records) : records;
  const refresh = () => { void latest.refetch(); void result.refetch(); };
  const facts: [string, React.ReactNode][] = [
    ["Started", startedAt(session.startedAt)], ["Took", session.endedAt ? between(session.startedAt, session.endedAt) : "Still open"], ["Turns", session.turnCount ?? 0], ["Tokens", tokensOf(session)], ["Cost", `$${Number(session.totalCost ?? 0).toFixed(2)}`], ["Came from", triggerLabel(session.trigger)],
  ];
  return <>
    <BackLink label={backLabel} onClick={onBack} />
    <section className="agent-hub__card" aria-label="Session">
      <div className="agent-ed__activity-head"><div className="agent-ed__row-copy"><h2 className="agent-ed__h3 agent-ed__clamp">{opened.message ?? `Session ${shortId(session)}`}</h2>
        <span className="agent-hub__hint agent-hub__mono">{session.sessionId ?? `#${session.id}`}</span></div>
        <StatusPill status={sessionStatus(session.status, Boolean(session.endedAt))} /></div>
      <dl className="agent-ed__facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </section>
    {session.error && <div className="agent-ed__callout is-err" role="alert">{session.error}</div>}
    <div className="agent-ed__activity-bar">
      <Segmented label="Events shown" value={view} options={[{ value: "key", label: "Key steps" }, { value: "all", label: "Everything" }]} onChange={(next) => { setView(next); setOffset(0); }} />
      <div className="agent-hub__row"><div className="agent-ed__search"><Search size={14} aria-hidden="true" /><input className="agent-ed__input" value={search} placeholder="Search this session" aria-label="Search this session" onChange={(event) => setSearch(event.target.value)} /></div>
        <RefreshButton what="session" busy={result.isFetching} onClick={refresh} /></div>
    </div>
    {result.isError ? <EmptyState alert icon={<MessagesSquare size={20} />} title="This session could not be loaded" action={<button type="button" className="agent-hub__btn" onClick={refresh}>Try again</button>} />
      : result.isFetching && !result.currentData ? <SkeletonRows label="Loading the session" count={5} />
      : !events.length ? <EmptyState icon={query ? <Search size={20} /> : <MessagesSquare size={20} />} title={query ? `Nothing matches "${query}"` : view === "key" ? "No key steps yet" : "Nothing recorded yet"}
        action={view === "key" ? <button type="button" className="agent-hub__btn" onClick={() => { setView("all"); setOffset(0); }}>Show everything</button> : undefined} />
      : <div className="agent-hub__card"><ol className="agent-ed__events">{events.map((event) => <EventRow key={event.id} event={event} shift={shift} onOpenRecord={setRecordId} />)}</ol>
        <Pager offset={offset} pageSize={EVENT_PAGE_SIZE} total={Number(result.currentData?.meta?.totalRecords ?? 0)} busy={result.isFetching} onChange={setOffset} /></div>}
    <SolidDialog open={recordId != null} onOpenChange={(open) => { if (!open) setRecordId(null); }} className="solid-dialog solid-inline-relation-dialog" style={{ width: "min(70rem, 95vw)" }} showHeader={false}>
      <SolidDialogHeader className="solid-sr-only"><SolidDialogTitle>Event #{recordId}</SolidDialogTitle><SolidDialogDescription>Everything recorded for this event.</SolidDialogDescription></SolidDialogHeader>
      {recordId != null && <React.Suspense fallback={<SkeletonRows label="Loading event" />}>
        <EventFormView key={recordId} moduleName="solid-core" modelName="agentEvent" id={String(recordId)} embeded viewMode="view" handlePopupClose={() => setRecordId(null)} />
      </React.Suspense>}
    </SolidDialog>
  </>;
}

const JOB_KINDS: Record<string, string> = { message: "Message", start: "New session", resume: "Continue after an answer", recover: "Retry after an interruption" };

/** Work queued for an agent. A row unfolds to the whole message and what came of it. */
export function AgentJobs({ agentId, agentName }: { agentId: number; agentName: string }) {
  const [offset, setOffset] = React.useState(0);
  const [openId, setOpenId] = React.useState<number | null>(null);
  const { currentData, isFetching, isError, refetch } = jobApi.useGetSolidEntitiesQuery(qs.stringify({
    offset, limit: PAGE_SIZE, sort: ["queuedAt:desc", "id:desc"], filters: { agent: { id: { $eq: agentId } } },
    fields: ["id", "status", "kind", "input", "result", "error", "attempts", "queuedAt", "startedAt", "finishedAt"],
  }), FRESH);
  const jobs: any[] = currentData?.records ?? [];
  return <>
    <SectionHead title="Jobs" meta={`Background work queued for ${agentName}.`}><RefreshButton what="jobs" busy={isFetching} onClick={() => void refetch()} /></SectionHead>
    {isError ? <EmptyState alert icon={<ListChecks size={20} />} title="Jobs could not be loaded" action={<button type="button" className="agent-hub__btn" onClick={() => void refetch()}>Try again</button>} />
      : isFetching && !currentData ? <SkeletonRows label="Loading jobs" />
      : !jobs.length ? <EmptyState icon={<ListChecks size={20} />} title="No jobs yet">Work the agent does in the background shows up here.</EmptyState>
      : <div className="agent-hub__card agent-ed__rows">{jobs.map((job) => {
        const kind = JOB_KINDS[job.kind] ?? String(job.kind ?? "Job");
        const input = String(job.input ?? "").trim();
        const open = openId === job.id;
        const details = [input && ["Message", input], job.result && ["Result", pretty(String(job.result))], job.error && ["Error", String(job.error)]].filter(Boolean) as [string, string][];
        return <div className="agent-ed__row-group" key={job.id}>
          <button type="button" className="agent-ed__row agent-ed__row--button" aria-expanded={open} onClick={() => setOpenId(open ? null : job.id)}>
            <span className="agent-ed__row-copy"><span className="agent-ed__name agent-ed__clip">{input || kind}</span>
              <span className="agent-hub__hint">{joined(input && kind, `Queued ${startedAt(job.queuedAt)}`, job.startedAt && job.finishedAt && `took ${between(job.startedAt, job.finishedAt)}`, Number(job.attempts) > 1 && `${job.attempts} attempts`)}</span></span>
            <StatusPill status={jobStatus(job.status)} /><ChevronDown className="agent-ed__row-chevron" size={15} aria-hidden="true" /></button>
          <Reveal open={open}><div className="agent-ed__event-body agent-ed__job-body">
            {details.map(([label, text]) => <EventBlock key={label} label={label} text={text} />)}
            <span className="agent-hub__hint">Job #{job.id}</span></div></Reveal>
        </div>;
      })}
        <Pager offset={offset} pageSize={PAGE_SIZE} total={Number(currentData?.meta?.totalRecords ?? jobs.length)} busy={isFetching} onChange={setOffset} /></div>}
  </>;
}

/** The processes an agent runs in. Opening one shows the sessions it handled. */
export function AgentProcesses({ agentId, agentName }: { agentId: number; agentName: string }) {
  const [offset, setOffset] = React.useState(0);
  const [open, setOpen] = React.useState<any | null>(null);
  const [session, setSession] = React.useState<any | null>(null);
  const { currentData, isFetching, isError, refetch } = processApi.useGetSolidEntitiesQuery(qs.stringify({
    offset, limit: PAGE_SIZE, sort: ["startedAt:desc", "id:desc"], filters: { agent: { id: { $eq: agentId } } },
    fields: ["id", "processId", "status", "runner", "startedAt", "stoppedAt", "openSessions", "maxSessions", "configVersion"],
  }), FRESH);
  const processes: any[] = currentData?.records ?? [];
  const isLive = (process: any) => ["ready", "starting", "draining"].includes(process.status);
  const summary = (process: any) => joined(RUNNERS[process.runner ?? ""] ?? process.runner ?? "Default runner", process.configVersion > 0 && `v${process.configVersion}`, `Started ${startedAt(process.startedAt)}`,
    isLive(process) ? `up ${between(process.startedAt, null)}` : process.stoppedAt && `ran ${between(process.startedAt, process.stoppedAt)}`);
  if (open && session) return <SessionDetail session={session} backLabel={`Process #${open.id}`} onBack={() => setSession(null)} />;
  if (open) return <>
    <BackLink label="All processes" onClick={() => setOpen(null)} />
    <section className="agent-hub__card" aria-label={`Process ${open.id}`}><div className="agent-ed__activity-head">
      <div className="agent-ed__row-copy"><h2 className="agent-ed__h3">Process #{open.id}</h2><span className="agent-hub__hint">{summary(open)}</span></div><StatusPill status={processStatus(open.status)} /></div></section>
    <SessionList agentId={agentId} processId={open.id} onOpen={setSession} head={(refresh) => <SectionHead title="Sessions in this process" meta="Sessions this process handled.">{refresh}</SectionHead>}
      empty={<EmptyState icon={<MessagesSquare size={20} />} title="No sessions in this process">It has not handled a session yet.</EmptyState>} />
  </>;
  return <>
    <SectionHead title="Processes" meta={`Where ${agentName} runs. A process handles several sessions at once.`}><RefreshButton what="processes" busy={isFetching} onClick={() => void refetch()} /></SectionHead>
    {isError ? <EmptyState alert icon={<Server size={20} />} title="Processes could not be loaded" action={<button type="button" className="agent-hub__btn" onClick={() => void refetch()}>Try again</button>} />
      : isFetching && !currentData ? <SkeletonRows label="Loading processes" />
      : !processes.length ? <EmptyState icon={<Server size={20} />} title="No processes yet">One starts when the agent gets its first session.</EmptyState>
      : <div className="agent-hub__card agent-ed__rows">{processes.map((process) => <button type="button" className="agent-ed__row agent-ed__row--button" key={process.id} title={process.processId ?? undefined} onClick={() => setOpen(process)}>
        <span className="agent-ed__row-copy"><span className="agent-ed__name">Process #{process.id}</span><span className="agent-hub__hint">{summary(process)}</span></span>
        {isLive(process) && <span className="agent-hub__hint">{Number(process.openSessions ?? 0)} of {Number(process.maxSessions ?? 0)} sessions</span>}
        <StatusPill status={processStatus(process.status)} /><ChevronRight className="agent-ed__row-chevron is-go" size={15} aria-hidden="true" /></button>)}
        <Pager offset={offset} pageSize={PAGE_SIZE} total={Number(currentData?.meta?.totalRecords ?? processes.length)} busy={isFetching} onChange={setOffset} /></div>}
  </>;
}
