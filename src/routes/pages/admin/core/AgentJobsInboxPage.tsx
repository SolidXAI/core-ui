import React from "react";
import { ArrowDownWideNarrow, Ban, CheckCircle2, Clock3, Filter, Inbox as InboxIcon, Pencil, RefreshCw } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { SolidButton, SolidDialog, SolidDialogBody, SolidDropdownMenu, SolidDropdownMenuContent, SolidDropdownMenuLabel,
  SolidDropdownMenuRadioGroup, SolidDropdownMenuRadioItem, SolidDropdownMenuTrigger } from "../../../../components/shad-cn-ui";
import { historyToItems, isSameAssistantContent } from "../../../../components/core/solid-agent/agentEvents";
import { resolveAttachmentMedia } from "../../../../components/core/solid-agent/client/agentAttachmentMedia";
import { AgentComposer } from "../../../../components/core/solid-agent/composer/AgentComposer";
import { humanReviewAllowsChoice, humanReviewAnswerItem, humanReviewId, humanReviewItem, humanReviewText,
  type HumanReview } from "../../../../components/core/solid-agent/humanReview";
import { AgentThread } from "../../../../components/core/solid-agent/thread/AgentThread";
import { AgentEventTypes, type AgentChatItem, type AgentWireFrame } from "../../../../components/core/solid-agent/types";
import chatStyles from "../../../../components/core/solid-agent/SolidAgent.module.css";
import { solidAxios } from "../../../../http/solidHttp";
import styles from "./AgentJobsInboxPage.module.css";
import { AgentJobsInboxFilters, readJobStatuses, sessionStatuses, triggers, runtimes, type InboxFilters } from "./AgentJobsInboxFilters";

type Run = {
  id: number;
  sessionId: string;
  hostRefId?: string | null;
  agentId?: number | null;
  agentTitle: string | null;
  status: string;
  trigger?: string;
  runtime?: string | null;
  configVersion?: number;
  startedAt?: string;
  hasJob?: boolean;
  jobId?: number | null;
  jobStatus?: string | null;
  lastActiveAt: string;
  turnCount?: number;
  totalCost?: number;
  endedAt?: string | null;
};
type RequestHistory = HumanReview & {
  status: string;
  createdAt: string;
  answeredAt: string | null;
  answer: { choice?: string | null; text?: string | null } | null;
};
type RunDetail = {
  status: string;
  jobId: number | null;
  jobStatus: string | null;
  hasJob?: boolean;
  agentName?: string | null;
  result: string | null;
  requests?: RequestHistory[];
  error?: { code?: string; message?: string } | null;
  pendingRequest: HumanReview | null;
};
type Inbox = { runs: Run[]; hasMore: boolean; total: number };
type Message = AgentWireFrame & { id: string; timestamp: string };
type HistoryPage = { messages: Message[]; has_more: boolean };

const historyPageSize = 100;
const ignoreAction = () => undefined;

function requestItems(requests: RequestHistory[], pendingId: number | undefined, submitting: boolean): AgentChatItem[] {
  return requests.flatMap((request) => {
    const active = request.requestId === pendingId;
    const items = [humanReviewItem(request, Date.parse(request.createdAt), !active, active && submitting)];
    if (request.answeredAt && request.answer) {
      items.push(humanReviewAnswerItem(request.requestId, request.kind, request.answer.choice, request.answer.text,
        Date.parse(request.answeredAt)));
    }
    return items;
  });
}

const inboxPath = "/agent-session/inbox";
const initialPageSize = 25;
const pageSizeOptions = [10, 25, 50, 100];
const inboxFilterKeys = ["review", "agent", "hostRefId", "sessionId", "status", "jobStatus", "trigger", "runtime", "startedFrom", "startedTo"] as const;
const sortOptions = [
  { label: "Recent activity", value: "last_active_desc" },
  { label: "Old activity", value: "last_active_asc" },
  { label: "Newly started", value: "started_desc" },
  { label: "Oldest started", value: "started_asc" },
  { label: "Agent A–Z", value: "agent_asc" },
];
type InboxSort = (typeof sortOptions)[number]["value"];
const defaultSort: InboxSort = "started_desc";

function readInboxFilters(search: string): InboxFilters {
  const params = new URLSearchParams(search);
  const readOption = (key: string, options: string[]) => {
    const value = params.get(key) ?? "";
    return options.includes(value) ? value : "";
  };
  const readDate = (key: string) => {
    const value = params.get(key) ?? "";
    const timestamp = Date.parse(value);
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(timestamp)
      && new Date(timestamp).toISOString().slice(0, 10) === value ? value : "";
  };
  const startedFrom = readDate("startedFrom");
  const startedTo = readDate("startedTo");
  return {
    review: params.get("review") === "true",
    agent: params.get("agent")?.trim() ?? "",
    hostRefId: params.get("hostRefId")?.trim() ?? "",
    sessionId: params.get("sessionId")?.trim() ?? "",
    status: readOption("status", sessionStatuses),
    jobStatus: readJobStatuses(params.get("jobStatus") ?? "").join(","),
    trigger: readOption("trigger", triggers),
    runtime: readOption("runtime", runtimes),
    startedFrom,
    startedTo: startedFrom && startedTo && startedTo < startedFrom ? "" : startedTo,
  };
}
const statusLabel = (status: string) => ({
  queued: "Queued",
  running: "Running",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
  expired: "Expired",
  awaiting_input: "Needs an answer",
  awaiting_approval: "Needs approval",
}[status] ?? status.replaceAll("_", " "));

function RunStatus({ status, hasJob }: { status: string; hasJob?: boolean }) {
  const tone = hasJob === false || status === "failed" ? "error"
    : ["awaiting_input", "awaiting_approval"].includes(status) ? "warning"
    : status === "running" ? "active"
    : status === "completed" ? "success" : "neutral";
  return <span className={styles.status} data-tone={tone}>{hasJob === false ? "No linked job" : statusLabel(status)}</span>;
}

function errorMessage(error: unknown, fallback: string) {
  if (error && typeof error === "object" && "response" in error) {
    const response = error.response as { data?: { message?: unknown } } | undefined;
    if (typeof response?.data?.message === "string") return response.data.message;
  }
  return fallback;
}

function runFailureMessage(error: RunDetail["error"]): string | null {
  if (!error) return null;
  if (error.message) return error.message;
  switch (error.code) {
    case "model_unavailable":
      return "The agent’s main model is unavailable. Check its model selection and the provider credentials in AI Settings.";
    case "timeout":
      return "The agent run timed out before it could finish. Review the run and start a new job if needed.";
    case "agent_error":
      return "The agent run failed while continuing after a response. Check the AgentHub worker logs for the underlying error.";
    default:
      return "The agent run failed before it could complete. Check the AgentHub worker logs for details.";
  }
}

function OpenRun({ run, revision, onChange }: { run: Run; revision: number; onChange: () => void }) {
  const path = `${inboxPath}/${encodeURIComponent(run.sessionId)}`;
  const [detail, setDetail] = React.useState<RunDetail | null>(null);
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [transcript, setTranscript] = React.useState<AgentChatItem[]>([]);
  const [hasOlder, setHasOlder] = React.useState(false);
  const [loadingOlder, setLoadingOlder] = React.useState(false);
  const [answerError, setAnswerError] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [resuming, setResuming] = React.useState(false);
  const [accepted, setAccepted] = React.useState<RequestHistory | null>(null);
  const submitLock = React.useRef(false);
  const acceptedId = React.useRef<number | undefined>(undefined);
  const historyPages = React.useRef(1);
  const [error, setError] = React.useState("");
  const [connection, setConnection] = React.useState("Connecting");
  const read = React.useRef<() => Promise<void>>(async () => {});
  const status = accepted && detail?.pendingRequest?.requestId === accepted.requestId
    ? "queued" : detail?.status ?? run.status;
  const hasJob = detail?.hasJob ?? (detail ? detail.jobId !== null : run.hasJob);
  const canConnect = hasJob === true && !["completed", "failed", "cancelled", "expired"].includes(status);
  const runFailure = runFailureMessage(detail?.error);

  React.useEffect(() => {
    const abort = new AbortController();
    let reading: Promise<void> | undefined;
    let refreshAgain = false;
    const loadPage = async (page: number) => {
      const response = await solidAxios.get<{ data: HistoryPage }>(`/agent-session/${run.id}/messages`, {
        params: { page, page_size: historyPageSize }, signal: abort.signal,
      });
      return response.data.data;
    };
    const loadHistory = async () => {
      const first = await loadPage(1);
      const pages = [first];
      const count = historyPages.current;
      for (let page = 2; page <= count && pages[pages.length - 1].has_more; page++) {
        pages.push(await loadPage(page));
      }
      return {
        messages: Array.from(new Map(pages.reverse().flatMap((page) => page.messages).map((row) => [row.id, row])).values()),
        hasMore: pages[0].has_more,
      };
    };
    const refresh = async () => {
      const [record, history] = await Promise.allSettled([
        solidAxios.get<{ data: RunDetail }>(path, { signal: abort.signal }),
        loadHistory(),
      ]);
      if (abort.signal.aborted) return;
      if (record.status === "fulfilled") setDetail(record.value.data.data);
      if (history.status === "fulfilled") {
        const next = history.value.messages;
        setMessages((current) => current.length === next.length && current.every((row, index) => row.id === next[index].id)
          ? current : next);
        setHasOlder(history.value.hasMore);
      }
      setError(record.status === "rejected" ? errorMessage(record.reason, "Could not load the run.")
        : history.status === "rejected" ? "Could not load the conversation." : "");
    };
    read.current = () => {
      if (abort.signal.aborted) return Promise.resolve();
      if (reading) {
        refreshAgain = true;
        return reading;
      }
      reading = (async () => {
        do {
          refreshAgain = false;
          await refresh();
        } while (refreshAgain && !abort.signal.aborted);
      })().finally(() => { reading = undefined; });
      return reading;
    };
    const poll = window.setInterval(() => void read.current(), 8000);
    return () => { abort.abort(); window.clearInterval(poll); };
  }, [path, run.id]);
  React.useEffect(() => { void read.current(); }, [path, run.id, revision]);

  React.useEffect(() => {
    let active = true;
    const items = historyToItems(messages).map((item) => ({ ...item, final: true }));
    setTranscript(items);
    void resolveAttachmentMedia(items).then((resolved) => {
      if (active) setTranscript(resolved);
    }).catch(ignoreAction);
    return () => { active = false; };
  }, [messages]);

  React.useEffect(() => {
    if (!canConnect) return;
    const abort = new AbortController();
    let socket: WebSocket | undefined;
    let retry: number | undefined;
    let refresh: number | undefined;
    let delay = 1000;
    function reconnect() {
      if (abort.signal.aborted || retry !== undefined) return;
      setConnection("Reconnecting");
      void read.current();
      retry = window.setTimeout(() => { retry = undefined; void connect(); }, delay);
      delay = Math.min(delay * 2, 15000);
    }
    async function connect() {
      try {
        const { data: { data: login } } = await solidAxios.post<{ data: { wsUrl: string; agentToken: string } }>(
          `${path}/connect`, undefined, { signal: abort.signal });
        if (abort.signal.aborted) return;
        const ws = new WebSocket(login.wsUrl);
        socket = ws;
        ws.onopen = () => ws.send(JSON.stringify({
          action: "resume_session", session_id: run.sessionId, agentToken: login.agentToken, runtime: "agentHub",
        }));
        ws.onmessage = ({ data }) => {
          let frame: { type?: string; event_type?: string };
          try { frame = JSON.parse(data); } catch { return; }
          const type = frame.type ?? frame.event_type;
          if (type === "session_started") { delay = 1000; setConnection("Live"); }
          if (type === "human_request" || type === "turn_complete" || type === "error") setResuming(false);
          if (type === "error" || type === "session_moved") { ws.close(); return; }
          if (["session_started", "job_status", "human_request", "turn_complete"].includes(type ?? "")) {
            if (refresh === undefined) refresh = window.setTimeout(() => {
              refresh = undefined;
              void read.current();
              onChange();
            }, 350);
          }
        };
        ws.onclose = reconnect;
      } catch (error) {
        if (abort.signal.aborted) return;
        const status = (error as { response?: { status?: number } })?.response?.status;
        if (status === 401 || status === 403 || status === 404) setConnection("Live updates unavailable");
        else reconnect();
      }
    }
    void connect();
    return () => { abort.abort(); socket?.close(); window.clearTimeout(retry); window.clearTimeout(refresh); };
  }, [path, run.sessionId, canConnect, onChange]);

  const awaitingResponse = status === "awaiting_input" || status === "awaiting_approval";
  const request = hasJob && awaitingResponse && detail?.jobStatus === "awaiting_input"
    && detail.pendingRequest?.requestId !== accepted?.requestId ? detail.pendingRequest : null;
  const requestId = request?.requestId;
  React.useEffect(() => { setAnswerError(""); }, [requestId]);
  React.useEffect(() => {
    const waitingAgain = ["awaiting_input", "awaiting_approval"].includes(status)
      && detail?.pendingRequest?.requestId !== accepted?.requestId;
    const terminal = ["completed", "failed", "cancelled", "expired"].includes(status);
    if (waitingAgain || terminal) setResuming(false);
  }, [accepted?.requestId, detail?.pendingRequest?.requestId, status]);

  const submit = async (choice: string, text: string) => {
    if (!request || submitLock.current || acceptedId.current === request.requestId) return;
    submitLock.current = true;
    setAnswerError("");
    setSubmitting(true);
    try {
      await solidAxios.post(`${path}/requests/${request.requestId}/answer`, { choice, text });
      acceptedId.current = request.requestId;
      setResuming(true);
      const historical = detail?.requests?.find((row) => row.requestId === request.requestId);
      const now = new Date().toISOString();
      setAccepted({ ...request, status: "answered", createdAt: historical?.createdAt ?? run.lastActiveAt,
        answeredAt: now, answer: { choice, text } });
    } catch (error) {
      setAnswerError(errorMessage(error, "Could not submit your response."));
      throw error;
    } finally {
      setSubmitting(false);
      submitLock.current = false;
      void read.current();
      onChange();
    }
  };
  const sendText = async (text: string): Promise<void> => {
    if (request) {
      const answer = humanReviewText(request, text);
      await submit(answer.choice, answer.text);
      return;
    }
    setAnswerError("");
    setResuming(true);
    try {
      await solidAxios.post(`${path}/messages`, { text });
      void read.current();
      onChange();
    } catch (error) {
      setAnswerError(errorMessage(error, "Could not send your message."));
      setResuming(false);
      throw error;
    }
  };

  const cancelRun = () => {
    if (!hasJob || !["queued", "running"].includes(status)) return;
    void solidAxios.post(`${path}/cancel`).then(() => {
      setResuming(false);
      void read.current();
      onChange();
    }).catch((error) => setAnswerError(errorMessage(error, "Could not stop the run.")));
  };

  const loadOlder = async () => {
    if (loadingOlder || !hasOlder) return;
    historyPages.current += 1;
    setLoadingOlder(true);
    try { await read.current(); }
    finally { setLoadingOlder(false); }
  };
  const items = React.useMemo(() => {
    const requests = new Map((detail?.requests ?? []).map((row) => [row.requestId, row]));
    if (request && !requests.has(request.requestId)) {
      requests.set(request.requestId, { ...request, status: "pending", createdAt: run.lastActiveAt, answeredAt: null, answer: null });
    }
    if (accepted && requests.get(accepted.requestId)?.status !== "answered") requests.set(accepted.requestId, accepted);
    const result = [...transcript, ...requestItems(Array.from(requests.values()), requestId, submitting)]
      .sort((left, right) => left.at - right.at);
    const jobResult = detail?.result;
    if (!hasOlder && jobResult && !messages.some((row) => row.event_type === AgentEventTypes.turnComplete)
      && !transcript.some((item) => item.eventType === AgentEventTypes.llmComplete
        && isSameAssistantContent(item.eventData.content, jobResult))) {
      result.push({ id: "job-result", at: Date.parse(run.lastActiveAt), eventType: AgentEventTypes.llmComplete,
        eventData: { content: jobResult }, final: true });
    }
    return result;
  }, [accepted, detail, hasOlder, messages, request, requestId, run.lastActiveAt, submitting, transcript]);
  return <section className={styles.panel} aria-label="Selected run">
    <header className={styles.runHeader}>
      <div><h2>{run.agentTitle ?? "Agent run"}</h2>
        <div className={styles.runMeta}><RunStatus status={status} hasJob={hasJob} />
          {canConnect && <span role="status">{connection}</span>}
          {run.hostRefId && <span title="Host reference ID">Ref {run.hostRefId}</span>}
        </div>
      </div>
    </header>
    <div className={styles.runBody}>
    {hasJob === false && <p className={styles.notice}>This session has no job for a worker to run.</p>}
    {error && <p className={styles.notice} role="alert">{error}</p>}
    {runFailure && <p className={styles.notice} role="alert">{runFailure}</p>}
    {answerError && <p className={styles.notice} role="alert">{answerError}</p>}
    <div className={`${chatStyles.root} ${styles.chat}`}>
      <AgentThread items={items} agentName={detail?.agentName ?? undefined}
        thinking={resuming || ["queued", "running", "active"].includes(status)}
        working={resuming || status === "running" || status === "active"}
        hasMore={hasOlder} loadingOlder={loadingOlder} onLoadOlder={() => void loadOlder()}
        emptyState={<p className={styles.listMessage}>No messages yet.</p>}
        onReply={(widgetId, widget, value) => {
          if (!request || widgetId !== humanReviewId(request.requestId) || widget !== "SolidQuestionChatWidget" && widget !== "question"
              || typeof value !== "string") return;
          if (humanReviewAllowsChoice(request, value)) void submit(value, request.kind === "approval" ? "" : value).catch(ignoreAction);
        }}
        onPrompt={ignoreAction} />
      {request?.kind === "approval" && !["cancelled", "expired"].includes(status) &&
        <div className={chatStyles.approvalBar} role="group" aria-label="Approve or reject the tool call">
          <span className={chatStyles.approvalBarText}>
            {request.toolName ? <>The agent wants to run <code>{request.toolName}</code>.</> : "The agent wants to run a tool."}
          </span>
          <button type="button" className={chatStyles.btn} disabled={submitting || !hasJob}
            onClick={() => void submit("reject", "").catch(ignoreAction)}>Reject</button>
          <button type="button" className={`${chatStyles.btn} ${chatStyles.btnPrimary}`} disabled={submitting || !hasJob}
            onClick={() => void submit("approve", "").catch(ignoreAction)}>Approve</button>
        </div>}
      <AgentComposer key={request?.requestId ?? "message"}
        working={resuming || ["queued", "running", "active"].includes(status)}
        disabled={submitting || !hasJob || ["cancelled", "expired"].includes(status)} canAttach={false} commands={[]}
        placeholder={request ? request.kind === "approval" ? "Or type Approve or Reject with a note…" : "Type your answer…" : "Send a message…"}
        onSend={(text) => sendText(text)} onStop={cancelRun} />
    </div>
    </div>
  </section>;
}

export function AgentJobsInboxPage() {
  const [params, setParams] = useSearchParams();
  const currentSort = sortOptions.some((option) => option.value === params.get("sort"))
    ? params.get("sort") as InboxSort : defaultSort;
  const filterSearch = new URLSearchParams(inboxFilterKeys.flatMap(key => params.has(key) ? [[key, params.get(key)!]] : [])).toString();
  const filters = React.useMemo(() => readInboxFilters(filterSearch), [filterSearch]);
  const [filterOpen, setFilterOpen] = React.useState(false);
  const [editingPageSize, setEditingPageSize] = React.useState(false);
  const [offset, setOffset] = React.useState(0);
  const [pageSize, setPageSize] = React.useState(initialPageSize);
  const [inbox, setInbox] = React.useState<Inbox | null>(null);
  const [error, setError] = React.useState("");
  const [checkedIds, setCheckedIds] = React.useState<Set<number>>(new Set());
  const [loading, setLoading] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelling, setCancelling] = React.useState(false);
  const cancelLock = React.useRef(false);
  const [cancelError, setCancelError] = React.useState("");
  const [cancelResult, setCancelResult] = React.useState("");
  const [revision, setRevision] = React.useState(0);
  const refresh = React.useCallback(() => setRevision((current) => current + 1), []);
  const selectedId = params.get("run");
  const [selected, setSelected] = React.useState<Run>();
  const [selectionError, setSelectionError] = React.useState("");
  const appliedFilterCount = Object.values(filters).filter(Boolean).length;
  const pageRuns = inbox?.runs ?? [];
  const checkedRuns = pageRuns.filter((run) => checkedIds.has(run.id));
  const queuedRuns = checkedRuns.filter((run) => run.jobStatus === "queued" && run.status === "queued"
    && run.runtime === "agentHub" && typeof run.jobId === "number");
  const allChecked = pageRuns.length > 0 && pageRuns.every((run) => checkedIds.has(run.id));
  const partiallyChecked = !allChecked && checkedRuns.length > 0;
  React.useEffect(() => {
    setCheckedIds(new Set());
    setCancelResult("");
  }, [filterSearch, offset, pageSize]);
  const toggleChecked = (id: number, checked: boolean) => setCheckedIds((current) => {
    const next = new Set(current);
    if (checked) next.add(id); else next.delete(id);
    return next;
  });
  const selectPage = (checked: boolean) => setCheckedIds(new Set(checked ? pageRuns.map((run) => run.id) : []));
  const selectAllCheckbox = <SelectionCheckbox label="Select all jobs on this page" checked={allChecked}
    indeterminate={partiallyChecked} disabled={loading || cancelling || pageRuns.length === 0} onChange={selectPage} />;
  const visibleRun = inbox?.runs.find((run) => run.sessionId === selectedId);
  const open = visibleRun ?? (selected?.sessionId === selectedId ? selected : null);
  React.useEffect(() => {
    setSelectionError("");
    if (visibleRun) { setSelected(visibleRun); return; }
    if (!selectedId) return;
    const abort = new AbortController();
    solidAxios.get<{ data: Run }>(`${inboxPath}/${encodeURIComponent(selectedId)}`, { signal: abort.signal })
      .then(({ data }) => { if (!abort.signal.aborted) setSelected(data.data); })
      .catch((error) => { if (!abort.signal.aborted) setSelectionError(errorMessage(error, "Could not open the run.")); });
    return () => abort.abort();
  }, [selectedId, visibleRun]);

  React.useEffect(() => {
    const abort = new AbortController();
    let reading = false;
    setLoading(true);
    async function list() {
      if (reading) return;
      reading = true;
      try {
        const response = await solidAxios.get<{ data: Inbox }>(inboxPath, {
          params: {
            review: filters.review, offset, limit: pageSize,
            sort: currentSort,
            ...(filters.agent ? { agent: filters.agent } : {}),
            ...(filters.hostRefId ? { hostRefId: filters.hostRefId } : {}),
            ...(filters.sessionId ? { sessionId: filters.sessionId } : {}),
            ...(filters.status ? { status: filters.status } : {}),
            ...(filters.jobStatus ? { jobStatus: filters.jobStatus } : {}),
            ...(filters.trigger ? { trigger: filters.trigger } : {}),
            ...(filters.runtime ? { runtime: filters.runtime } : {}),
            ...(filters.startedFrom ? { startedFrom: filters.startedFrom } : {}),
            ...(filters.startedTo ? { startedTo: filters.startedTo } : {}),
          }, signal: abort.signal,
        });
        if (!abort.signal.aborted) {
          const next = response.data.data;
          setInbox(next);
          setError("");
          if (offset > 0 && offset >= next.total) setOffset(Math.max(0, Math.ceil(next.total / pageSize) - 1) * pageSize);
        }
      } catch (error) {
        if (!abort.signal.aborted) setError(errorMessage(error, "Could not load the jobs inbox."));
      } finally {
        reading = false;
        if (!abort.signal.aborted) setLoading(false);
      }
    }
    void list();
    const poll = window.setInterval(() => void list(), 10000);
    return () => { abort.abort(); window.clearInterval(poll); };
  }, [offset, pageSize, filters, currentSort, revision]);

  const updateFilters = (next: InboxFilters) => {
    const nextParams = new URLSearchParams(params);
    nextParams.delete("q");
    for (const key of inboxFilterKeys) {
      if (next[key]) nextParams.set(key, String(next[key]));
      else nextParams.delete(key);
    }
    setParams(nextParams, { replace: true });
    setOffset(0);
    setFilterOpen(false);
  };
  const cancelSelectedJobs = async () => {
    if (cancelLock.current || queuedRuns.length === 0) return;
    cancelLock.current = true;
    setCancelling(true);
    setCancelError("");
    const skipped = checkedRuns.length - queuedRuns.length;
    try {
      const { data } = await solidAxios.post<{ data: { cancelled: number; skipped: number } }>(`${inboxPath}/cancel-selected`,
        { jobIds: queuedRuns.map((run) => run.jobId) });
      const result = data.data;
      const kept = skipped + result.skipped;
      setCancelResult(`${result.cancelled} ${result.cancelled === 1 ? "job" : "jobs"} and associated sessions cancelled.${kept ? ` ${kept} selected ${kept === 1 ? "job was" : "jobs were"} skipped.` : ""}`);
      setCheckedIds(new Set());
      setCancelOpen(false);
      refresh();
    } catch (error) {
      setCancelError(errorMessage(error, "Could not cancel the selected jobs."));
    } finally {
      cancelLock.current = false;
      setCancelling(false);
    }
  };
  const changePageSize = (value: number) => {
    setPageSize(value);
    setOffset(0);
    setEditingPageSize(false);
  };
  const changeSort = (sort: InboxSort) => {
    const nextParams = new URLSearchParams(params);
    if (sort === defaultSort) nextParams.delete("sort");
    else nextParams.set("sort", sort);
    setParams(nextParams, { replace: true });
    setOffset(0);
  };
  const selectRun = (sessionId: string) => {
    const nextParams = new URLSearchParams(params);
    nextParams.set("run", sessionId);
    setParams(nextParams);
  };
  // A session filter narrows the list to one run, so open that run's
  // conversation too. Runs only when the filter value changes, so the user
  // can still pick or close a run afterwards.
  const filteredSessionId = filters.sessionId;
  React.useEffect(() => {
    if (!filteredSessionId) return;
    setParams((current) => {
      if (current.get("run") === filteredSessionId) return current;
      const nextParams = new URLSearchParams(current);
      nextParams.set("run", filteredSessionId);
      return nextParams;
    }, { replace: true });
  }, [filteredSessionId, setParams]);
  const first = inbox?.total ? offset + 1 : 0;
  const last = inbox ? Math.min(offset + pageSize, inbox.total) : 0;
  const reviewCountOnPage = inbox?.runs.filter((run) => ["awaiting_input", "awaiting_approval"].includes(run.status)).length ?? 0;

  return <main className={styles.inbox}>
    <header className={`page-header solid-list-toolbar ${styles.toolbar}`}>
      <div className="solid-list-toolbar-actions">
        {checkedRuns.length > 0 && <span className={styles.selectionCount}>{checkedRuns.length} selected</span>}
        <SolidButton variant="destructive" size="sm" leftIcon={<Ban size={16} />}
          disabled={queuedRuns.length === 0 || cancelling || loading} onClick={() => { setCancelError(""); setCancelOpen(true); }}>
          {queuedRuns.length ? `Cancel queued (${queuedRuns.length})` : "Cancel queued"}
        </SolidButton>
        <SolidButton variant="secondary" size="sm" leftIcon={<RefreshCw size={16} />} onClick={refresh} aria-label="Refresh inbox" title="Refresh inbox" />
        <span className={styles.filterAction}>
          <SolidButton variant="secondary" size="sm" leftIcon={<Filter size={16} />} onClick={() => setFilterOpen(true)}
            aria-label={appliedFilterCount ? `Filters, ${appliedFilterCount} applied` : "Filters"} title="Filter runs" />
          {appliedFilterCount > 0 && <span className={styles.filterCount} aria-hidden="true">{appliedFilterCount}</span>}
        </span>
        <SolidDropdownMenu>
          <SolidDropdownMenuTrigger asChild>
            <SolidButton variant="secondary" size="sm" leftIcon={<ArrowDownWideNarrow size={16} />}
              aria-label="Sort runs" title={`Sort: ${sortOptions.find((option) => option.value === currentSort)?.label}`} />
          </SolidDropdownMenuTrigger>
          <SolidDropdownMenuContent className={styles.sortMenu} align="start">
            <SolidDropdownMenuLabel>Sort by</SolidDropdownMenuLabel>
            <SolidDropdownMenuRadioGroup value={currentSort} onValueChange={changeSort}>
              {sortOptions.map((option) => <SolidDropdownMenuRadioItem key={option.value} value={option.value}>{option.label}</SolidDropdownMenuRadioItem>)}
            </SolidDropdownMenuRadioGroup>
          </SolidDropdownMenuContent>
        </SolidDropdownMenu>
      </div>
    </header>
    {error && <p className={styles.notice} role="alert">{error}</p>}
    {cancelResult && <p className={`${styles.notice} ${styles.successNotice}`} role="status"><CheckCircle2 size={16} aria-hidden="true" />{cancelResult}</p>}
    <div className={styles.columns}>
      <section className={styles.panel} aria-label="Background runs">
        <div className={styles.listHeader}>
          <label className={styles.selectPage}>{selectAllCheckbox}<strong>Select all</strong></label>
          <div className={styles.pageRange} aria-label="Run pagination" aria-live="polite">
            <span>{first}–</span>{editingPageSize ? <select autoFocus aria-label="Runs per page" value={pageSize}
              onChange={(event) => changePageSize(Number(event.currentTarget.value))} onBlur={() => setEditingPageSize(false)}
              onKeyDown={(event) => { if (event.key === "Escape") setEditingPageSize(false); }}>
              {pageSizeOptions.map((value) => <option key={value} value={value}>{value}</option>)}
            </select> : <button type="button" className={styles.editPageSize} aria-label={`Change page size, currently ${pageSize}`} title="Change page size"
              onClick={() => setEditingPageSize(true)}>{last}<Pencil size={11} aria-hidden="true" /></button>}
            <span> of {inbox?.total ?? 0}</span>
          </div>
        </div>
        <div className={styles.listScroll}>
          {!inbox && !error && <p className={styles.listMessage} role="status">Loading runs…</p>}
          {inbox?.runs.length === 0 && <p className={styles.listMessage}>{filters.review ? "No runs need your review." : "No background runs match these filters."}</p>}
          {inbox?.runs.map((run) => <div key={run.sessionId} className={styles.selectableRow} data-checked={checkedIds.has(run.id)}>
            <SelectionCheckbox label={`Select job for ${run.hostRefId || run.sessionId}`} checked={checkedIds.has(run.id)}
              disabled={loading || cancelling} onChange={(checked) => toggleChecked(run.id, checked)} />
            <button type="button" aria-pressed={selectedId === run.sessionId}
            className={styles.row} onClick={() => selectRun(run.sessionId)}>
            <span className={styles.rowHeading}><strong>{run.agentTitle ?? "Agent run"}</strong><span className={styles.runId}>Run #{run.id}</span></span>
            <span className={styles.runMeta}><RunStatus status={run.status} hasJob={run.hasJob} />
              {run.hostRefId && <span title="Host reference ID">Ref {run.hostRefId}</span>}
              <span>Last active <time dateTime={run.lastActiveAt}>{new Date(run.lastActiveAt).toLocaleString()}</time></span></span>
          </button></div>)}
        </div>
        <div className={`${styles.inboxPaginator} solid-table-paginator`}>
          <button type="button" className="solid-paginator-btn" disabled={offset === 0 || loading}
            onClick={() => setOffset(Math.max(0, offset - pageSize))}>Previous</button>
          <button type="button" className="solid-paginator-btn" disabled={!inbox?.hasMore || loading}
            onClick={() => setOffset(offset + pageSize)}>Next</button>
        </div>
      </section>
      {open ? <OpenRun key={open.sessionId} run={open} revision={revision} onChange={refresh} />
        : <div className={`${styles.panel} ${styles.empty}`}>
          <InboxIcon size={22} aria-hidden="true" />
          <strong>{selectionError ? "Could not open run" : selectedId ? "Opening run…" : "Choose a run"}</strong>
          <p role={selectionError ? "alert" : "status"}>{selectionError || (selectedId ? "Loading its latest messages and status." : "Select a run to see its messages, progress, and pending requests.")}</p>
        {inbox && <span className={styles.reviewSummary}>{reviewCountOnPage} run{reviewCountOnPage === 1 ? "" : "s"} awaiting input or approval on this page</span>}
        </div>}
    </div>
    <SolidDialog open={cancelOpen} onOpenChange={(open) => { if (!cancelLock.current) setCancelOpen(open); }}
      header="Cancel queued jobs" dismissible={!cancelling} className={styles.cancelDialog} style={{ width: "min(28rem, 94vw)" }}
      footer={<><SolidButton variant="outline" disabled={cancelling} onClick={() => setCancelOpen(false)}>Keep jobs</SolidButton>
        <SolidButton variant="destructive" leftIcon={<Ban size={16} />} loading={cancelling}
          disabled={cancelling || queuedRuns.length === 0} onClick={() => void cancelSelectedJobs()}>
          Cancel {queuedRuns.length} {queuedRuns.length === 1 ? "job" : "jobs"}
        </SolidButton></>}>
      <SolidDialogBody>
        <div className={styles.cancelSummary}><span><Clock3 size={22} aria-hidden="true" /></span><div><strong>{queuedRuns.length} queued {queuedRuns.length === 1 ? "job" : "jobs"}</strong><p>Their associated sessions will also be cancelled.</p></div></div>
        <p className={styles.cancelNote}>Only jobs still queued will be cancelled. Jobs that start running before confirmation will be skipped.</p>
        {checkedRuns.length > queuedRuns.length && <p className={styles.cancelNote}>{checkedRuns.length - queuedRuns.length} selected jobs cannot be cancelled here and will be left unchanged.</p>}
        {cancelError && <p className={styles.cancelError} role="alert">{cancelError}</p>}
      </SolidDialogBody>
    </SolidDialog>
    <AgentJobsInboxFilters open={filterOpen} onOpenChange={setFilterOpen} filters={filters} onApply={updateFilters} />
  </main>;
}

function SelectionCheckbox({ checked, indeterminate = false, disabled, label, onChange }: {
  checked: boolean; indeterminate?: boolean; disabled?: boolean; label: string; onChange: (checked: boolean) => void;
}) {
  return <input type="checkbox" className={styles.jobCheckbox} aria-label={label} checked={checked} disabled={disabled}
    ref={(input) => { if (input) input.indeterminate = indeterminate; }}
    onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}
    onChange={(event) => onChange(event.currentTarget.checked)} />;
}
