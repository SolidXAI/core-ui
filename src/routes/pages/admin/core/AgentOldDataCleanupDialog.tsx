import React from "react";
import { AlertTriangle, Clock3, Database, Server, Trash2 } from "lucide-react";
import { useDispatch } from "react-redux";
import { solidGet, solidPost } from "../../../../http/solidHttp";
import { showToast } from "../../../../redux/features/toastSlice";
import { SolidButton, SolidDialog, SolidDialogBody } from "../../../../components/shad-cn-ui";
import "./AgentOldDataCleanupDialog.css";

type Preview = {
  eligibleSessions: number;
  eligibleProcesses: number;
  skippedPendingRequests: number;
  skippedActiveBrowserLeases: number;
  sessionStatuses: string[];
  processStatuses: string[];
};

export function AgentOldDataCleanupDialog({ agentId, open, onOpenChange, onDeleted }: {
  agentId: number | string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}) {
  const dispatch = useDispatch();
  const [range, setRange] = React.useState<"all" | "days">("days");
  const [days, setDays] = React.useState("30");
  const [preview, setPreview] = React.useState<Preview | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [error, setError] = React.useState("");
  const olderThanDays = range === "all" ? null : Number(days);
  const validDays = olderThanDays === null || (Number.isInteger(olderThanDays) && olderThanDays > 0);
  const formatStatuses = (statuses: string[] | undefined, fallback: string[]) => (statuses ?? fallback)
    .map((status) => status.replace(/_/g, " "));

  React.useEffect(() => {
    if (!open || !validDays) return;
    let alive = true;
    const query = olderThanDays == null ? "" : `?olderThanDays=${encodeURIComponent(String(olderThanDays))}`;
    setLoading(true);
    setError("");
    void solidGet(`/agent-session/old-data/${encodeURIComponent(String(agentId))}${query}`)
      .then((response: any) => { if (alive) setPreview(response?.data?.data ?? response?.data); })
      .catch((requestError: any) => { if (alive) setError(requestError?.response?.data?.message ?? "Could not load the deletion preview."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [agentId, open, olderThanDays, validDays]);

  const remove = async () => {
    if (!validDays || !preview || deleting) return;
    const query = olderThanDays == null ? "" : `?olderThanDays=${encodeURIComponent(String(olderThanDays))}`;
    setDeleting(true);
    setError("");
    try {
      const response: any = await solidPost(`/agent-session/old-data/${encodeURIComponent(String(agentId))}${query}`, {});
      const result = response?.data?.data ?? response?.data ?? {};
      dispatch(showToast({ severity: "success", summary: "Old data deleted",
        detail: `Deleted ${result.deletedSessions ?? 0} sessions and ${result.deletedProcesses ?? 0} processes.` }));
      onOpenChange(false);
      onDeleted();
    } catch (requestError: any) {
      setError(requestError?.response?.data?.message ?? "Could not delete old data.");
    } finally {
      setDeleting(false);
    }
  };

  return <SolidDialog open={open} onOpenChange={onOpenChange} header="Delete Old Data"
    className={`agent-old-data-dialog${deleting ? " is-deleting" : ""}`} dismissible={!deleting} style={{ width: "min(36rem, 94vw)" }}
    footer={<><SolidButton variant="secondary" disabled={deleting} onClick={() => onOpenChange(false)}>Cancel</SolidButton>
      <SolidButton variant="destructive" leftIcon={<Trash2 size={15} />} loading={deleting}
        disabled={!preview || loading || !validDays || (!preview.eligibleSessions && !preview.eligibleProcesses)} onClick={() => void remove()}>
        Delete eligible data
      </SolidButton></>}>
    <SolidDialogBody className="agent-old-data-dialog__body">
      <div className="agent-old-data-dialog__content" aria-live="polite" aria-busy={loading || deleting}>
      <p className="agent-old-data-dialog__intro">Permanently remove old execution history for this agent. Agent configuration and MCP audit logs are not affected.</p>
      <section className="agent-old-data-dialog__card">
        <div className="agent-old-data-dialog__icon"><Database size={21} /></div>
        <div className="agent-old-data-dialog__card-content">
          <div className="agent-old-data-dialog__card-heading"><h3>Sessions and activity</h3><span>Included</span></div>
          <p>Removes terminal sessions and their events, checkpoints, jobs, human requests, released browser records, and context archives.</p>
          <div className="agent-old-data-dialog__status-list" aria-label="Eligible session statuses">
            {formatStatuses(preview?.sessionStatuses, ["completed", "failed", "cancelled", "expired"]).map((status) => <span key={status}>{status}</span>)}
          </div>
        </div>
      </section>
      <section className="agent-old-data-dialog__card">
        <div className="agent-old-data-dialog__icon"><Server size={21} /></div>
        <div className="agent-old-data-dialog__card-content">
          <div className="agent-old-data-dialog__card-heading"><h3>Processes</h3><span>Included</span></div>
          <p>Removes inactive process records when no remaining sessions refer to them.</p>
          <div className="agent-old-data-dialog__status-list" aria-label="Eligible process statuses">
            {formatStatuses(preview?.processStatuses, ["stopped", "dead", "failed"]).map((status) => <span key={status}>{status}</span>)}
          </div>
        </div>
      </section>
      <section className="agent-old-data-dialog__retention">
        <div className="agent-old-data-dialog__retention-heading"><Clock3 size={17} /><h3>Age limit</h3></div>
        <div className="agent-old-data-dialog__range">
          <label><input type="radio" name="agent-old-data-range" checked={range === "all"} onChange={() => setRange("all")} /> All Time</label>
          <label className="agent-old-data-dialog__days"><input type="radio" name="agent-old-data-range" checked={range === "days"} onChange={() => setRange("days")} /> Older than
            <input type="number" min="1" step="1" value={days} disabled={range !== "days"}
              aria-label="Age in days" onChange={(event) => setDays(event.target.value)} /> days</label>
        </div>
      </section>
      <section className="agent-old-data-dialog__summary" aria-live="polite">
        <div className="agent-old-data-dialog__summary-heading"><AlertTriangle size={17} /><strong>Deletion preview</strong></div>
        {loading ? <p>Counting eligible records…</p> : preview ? <>
          <div className="agent-old-data-dialog__counts"><div><strong>{preview.eligibleSessions}</strong><span>Sessions</span></div><div><strong>{preview.eligibleProcesses}</strong><span>Processes</span></div></div>
          {(preview.skippedPendingRequests > 0 || preview.skippedActiveBrowserLeases > 0) &&
            <small>{preview.skippedPendingRequests} sessions with pending requests and {preview.skippedActiveBrowserLeases} with active browser leases will be kept.</small>}
        </> : <p>Preview unavailable.</p>}
      </section>
      <p className="agent-old-data-dialog__safety">Sessions with pending human requests or active browser leases are kept. User memories are not included.</p>
      {!validDays && <p className="agent-old-data-dialog__error">Enter a whole number of days greater than zero.</p>}
      {error && <p className="agent-old-data-dialog__error" role="alert">{error}</p>}
      </div>
    </SolidDialogBody>
  </SolidDialog>;
}
