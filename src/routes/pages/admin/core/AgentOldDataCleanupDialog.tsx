import React from "react";
import { Link2, Trash2, type LucideIcon } from "lucide-react";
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
  linkedRecords?: Record<string, number>;
  orphanRecords?: Record<string, number>;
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
  const recordLabels: Record<string, string> = { sessions: "Sessions", processes: "Processes", events: "Events", checkpoints: "Completion checkpoints", jobs: "Jobs", humanRequests: "Human requests", contextArchives: "Context archives", browserSessions: "Browser sessions" };
  const linkedRecords = preview?.linkedRecords ?? { sessions: preview?.eligibleSessions ?? 0, processes: preview?.eligibleProcesses ?? 0 };
  const orphanRecords = preview?.orphanRecords ?? {};
  const sumRecords = (records: Record<string, number>) => Object.values(records).reduce((sum, count) => sum + Number(count || 0), 0);
  const linkedTotal = sumRecords(linkedRecords);
  const orphanTotal = sumRecords(orphanRecords);
  const recordGroup = (title: string, description: string, records: Record<string, number>, Icon: LucideIcon, className: string) =>
    <section className={`agent-old-data-dialog__record-group ${className}`} aria-label={title}>
      <div className="agent-old-data-dialog__record-heading"><span className="agent-old-data-dialog__icon"><Icon size={20} /></span><div><h3>{title}</h3><p>{description}</p></div></div>
      {loading ? <p className="agent-old-data-dialog__loading">Counting records…</p> : <div className="agent-old-data-dialog__record-counts">
        {Object.entries(recordLabels).map(([key, label]) => <div key={key}><strong>{records[key] ?? 0}</strong><span>{label}</span></div>)}
      </div>}
    </section>;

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
      const orphanChildren = Object.values(result.deletedOrphanChildren ?? {}).reduce((sum: number, count: any) => sum + Number(count || 0), 0);
      dispatch(showToast({ severity: "success", summary: "Old data deleted",
        detail: `Deleted ${result.deletedSessions ?? 0} sessions and ${result.deletedProcesses ?? 0} processes, including ${orphanChildren} orphan activity records.` }));
      onOpenChange(false);
      onDeleted();
    } catch (requestError: any) {
      setError(requestError?.response?.data?.message ?? "Could not delete old data.");
    } finally {
      setDeleting(false);
    }
  };

  return <SolidDialog open={open} onOpenChange={onOpenChange} header="Delete Old Data"
    className={`agent-old-data-dialog${deleting ? " is-deleting" : ""}`} dismissible={!deleting} style={{ width: "min(58rem, 96vw)" }}
    footer={<><SolidButton variant="secondary" disabled={deleting} onClick={() => onOpenChange(false)}>Cancel</SolidButton>
      <SolidButton variant="destructive" leftIcon={<Trash2 size={15} />} loading={deleting}
        disabled={!preview || loading || !validDays || (!linkedTotal && !orphanTotal)} onClick={() => void remove()}>
        Delete shown data
      </SolidButton></>}>
    <SolidDialogBody className="agent-old-data-dialog__body">
      <div className="agent-old-data-dialog__content" aria-live="polite" aria-busy={loading || deleting}>
      <div className="agent-old-data-dialog__toolbar">
        <p className="agent-old-data-dialog__intro">Permanently remove old execution data. Agent configuration, MCP audit logs, and user memories are not affected.</p>
        <section className="agent-old-data-dialog__retention" aria-label="Age limit">
          <strong>Age limit</strong>
          <div className="agent-old-data-dialog__range">
          <label><input type="radio" name="agent-old-data-range" checked={range === "all"} onChange={() => setRange("all")} /> All Time</label>
          <label className="agent-old-data-dialog__days"><input type="radio" name="agent-old-data-range" checked={range === "days"} onChange={() => setRange("days")} /> Older than
            <input type="number" min="1" step="1" value={days} disabled={range !== "days"}
              aria-label="Age in days" onChange={(event) => setDays(event.target.value)} /> days</label>
          </div>
        </section>
      </div>
      <div className="agent-old-data-dialog__record-groups" aria-live="polite" aria-busy={loading}>
        {recordGroup("Orphan data", "Unattached sessions, processes, and their related activity across agents.", orphanRecords, Trash2, "is-orphan")}
        {recordGroup("Linked to this agent", "Eligible sessions, inactive processes, and their related activity.", linkedRecords, Link2, "is-linked")}
      </div>
      {preview && (preview.skippedPendingRequests > 0 || preview.skippedActiveBrowserLeases > 0) &&
        <p className="agent-old-data-dialog__safety">{preview.skippedPendingRequests} sessions with pending requests and {preview.skippedActiveBrowserLeases} with active browser leases will be kept.</p>}
      {!validDays && <p className="agent-old-data-dialog__error">Enter a whole number of days greater than zero.</p>}
      {error && <p className="agent-old-data-dialog__error" role="alert">{error}</p>}
      </div>
    </SolidDialogBody>
  </SolidDialog>;
}
