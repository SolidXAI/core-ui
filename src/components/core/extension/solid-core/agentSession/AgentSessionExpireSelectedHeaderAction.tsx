import React from "react";
import { useDispatch } from "react-redux";
import { Activity, Ban, CheckCircle2, CircleHelp, Clock3, Hourglass, LoaderCircle, MessageCircleQuestion, ShieldQuestion, XCircle, type LucideIcon } from "lucide-react";
import { closePopup } from "../../../../../redux/features/popupSlice";
import { solidPost } from "../../../../../http/solidHttp";
import { SolidButton, SolidDialogBody, SolidDialogClose, SolidDialogFooter, SolidDialogHeader, SolidDialogSeparator, SolidDialogTitle } from "../../../../shad-cn-ui";
import "./AgentSessionCancelDialog.css";

type SessionRecord = { id: number | string; status?: string; runtime?: string };
type Props = {
  selectedRecords?: SessionRecord[];
  solidListViewMetaData?: { selectedRows?: SessionRecord[] };
};

const statuses: Record<string, { label: string; Icon: LucideIcon; tone: string; cancellable?: boolean }> = {
  running: { label: "Running", Icon: LoaderCircle, tone: "blue", cancellable: true },
  queued: { label: "Queued", Icon: Clock3, tone: "slate", cancellable: true },
  active: { label: "Active", Icon: Activity, tone: "green", cancellable: true },
  awaiting_input: { label: "Awaiting Input", Icon: MessageCircleQuestion, tone: "amber", cancellable: true },
  awaiting_approval: { label: "Awaiting Approval", Icon: ShieldQuestion, tone: "purple", cancellable: true },
  completed: { label: "Completed", Icon: CheckCircle2, tone: "green" },
  failed: { label: "Failed", Icon: XCircle, tone: "red" },
  cancelled: { label: "Cancelled", Icon: Ban, tone: "slate" },
  expired: { label: "Expired", Icon: Hourglass, tone: "slate" },
};

export default function AgentSessionExpireSelectedHeaderAction({ selectedRecords, solidListViewMetaData }: Props) {
  const dispatch = useDispatch();
  const sessions = Array.isArray(selectedRecords) ? selectedRecords : solidListViewMetaData?.selectedRows ?? [];
  const uniqueSessions = Array.from(new Map(sessions.map((session) => [String(session.id), session])).values());
  const eligible = uniqueSessions.filter((session) => statuses[session.status ?? ""]?.cancellable
    && (!session.runtime || session.runtime === "agentHub")
    && Number.isSafeInteger(Number(session.id)) && Number(session.id) > 0);
  const eligibleIds = eligible.map((session) => Number(session.id));
  const skipped = uniqueSessions.length - eligible.length;
  const summary = Object.entries(statuses).map(([status, meta]) => ({
    status, ...meta, count: eligible.filter((session) => session.status === status).length,
  })).filter(({ count }) => count > 0);
  const keptSummary = Array.from(new Set(uniqueSessions.filter((session) => !eligible.includes(session)).map((session) => session.status ?? "unknown")))
    .map((status) => ({ status, ...(statuses[status] ?? { label: status.replace(/_/g, " "), Icon: CircleHelp, tone: "slate" }),
      count: uniqueSessions.filter((session) => !eligible.includes(session) && (session.status ?? "unknown") === status).length }));
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [result, setResult] = React.useState<{ cancelled: number; skipped: number } | null>(null);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    if (!result) return;
    const timeoutId = window.setTimeout(() => window.location.reload(), 2500);
    return () => window.clearTimeout(timeoutId);
  }, [result]);

  const cancelSelected = async () => {
    if (isSubmitting || eligibleIds.length === 0) return;
    setIsSubmitting(true);
    setError("");
    try {
      const response = await solidPost("/agent-session/cancel-selected", { ids: eligibleIds });
      const payload = response?.data?.data ?? response?.data;
      setResult({ cancelled: Number(payload?.cancelled) || 0, skipped: skipped + (Number(payload?.skipped) || 0) });
    } catch (requestError: any) {
      setError(requestError?.response?.data?.message ?? requestError?.message ?? "Could not cancel the selected sessions.");
    } finally {
      setIsSubmitting(false);
    }
  };
  const close = () => { if (!isSubmitting) dispatch(closePopup()); };
  const statusRows = (rows: typeof summary) => rows.map(({ status, label, Icon, tone, count }) => (
    <div className="agent-session-cancel__status" key={status}>
      <span className={`agent-session-cancel__icon is-${tone}`}><Icon size={18} aria-hidden="true" /></span>
      <span>{label}</span><strong>{count}</strong>
    </div>
  ));

  return <>
    <SolidDialogHeader>
      <SolidDialogTitle>Cancel Sessions</SolidDialogTitle>
      <SolidDialogClose aria-label="Close" onClick={close} />
    </SolidDialogHeader>
    <SolidDialogSeparator />
    <SolidDialogBody>
      <div className="agent-session-cancel" aria-live="polite" aria-busy={isSubmitting}>
        {result ? <div className="agent-session-cancel__result" role="status">
          <span className="agent-session-cancel__icon is-green"><CheckCircle2 size={22} aria-hidden="true" /></span>
          <div><h3>{result.cancelled} session{result.cancelled === 1 ? "" : "s"} cancelled</h3>
            {result.skipped > 0 && <p>{result.skipped} selected session{result.skipped === 1 ? " was" : "s were"} left unchanged because {result.skipped === 1 ? "it was" : "they were"} already finished or unavailable for cancellation.</p>}
            <p>Refreshing the session list…</p></div>
        </div> : <>
          <p className="agent-session-cancel__intro">{eligible.length > 0
            ? "Review the selected sessions before cancelling."
            : "None of the selected sessions can be cancelled."}</p>
          {eligible.length > 0 && <section className="agent-session-cancel__summary" aria-label="Sessions to cancel">
            <div className="agent-session-cancel__heading"><span className="agent-session-cancel__icon is-red"><Ban size={20} aria-hidden="true" /></span>
              <div><h3>Sessions to cancel</h3><p>Grouped by current status</p></div><strong>{eligible.length}</strong></div>
            {statusRows(summary)}
          </section>}
          {skipped > 0 && <section className="agent-session-cancel__kept" aria-label="Sessions left unchanged">
            <h3>Left unchanged <span>{skipped}</span></h3>{statusRows(keptSummary)}
            <p>Finished sessions and sessions outside Agent Hub cannot be cancelled.</p>
          </section>}
          {eligible.length > 0 && <p className="agent-session-cancel__note">Running sessions will be asked to stop. Queued work and pending human requests for these sessions will also be cancelled.</p>}
          {eligibleIds.length > 2000 && <p role="alert" className="agent-session-cancel__error">Select no more than 2,000 sessions at a time.</p>}
          {error && <p role="alert" className="agent-session-cancel__error">{error}</p>}
        </>}
      </div>
    </SolidDialogBody>
    <SolidDialogFooter>
      {result ? <SolidButton variant="outline" onClick={() => window.location.reload()}>Refresh now</SolidButton> : <>
        <SolidButton variant="outline" onClick={close} disabled={isSubmitting}>{eligible.length ? "Keep sessions" : "Close"}</SolidButton>
        {eligible.length > 0 && <SolidButton variant="destructive" leftIcon={<Ban size={16} />} onClick={cancelSelected}
          disabled={isSubmitting || eligibleIds.length > 2000} loading={isSubmitting}>
          {isSubmitting ? "Cancelling…" : `Cancel ${eligible.length} ${eligible.length === 1 ? "session" : "sessions"}`}
        </SolidButton>}
      </>}
    </SolidDialogFooter>
  </>;
}
