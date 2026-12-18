import React from "react";
import { Activity, Ban, CalendarDays, CheckCircle2, Clock3, Filter, MessageCircleQuestion, Search, SlidersHorizontal, XCircle } from "lucide-react";
import { SolidButton, SolidDialog, SolidDialogBody } from "../../../../components/shad-cn-ui";
import styles from "./AgentJobsInboxFilters.module.css";

export type InboxFilters = { review: boolean; agent: string; hostRefId: string; sessionId: string; status: string; jobStatus: string; trigger: string; runtime: string; startedFrom: string; startedTo: string };
export const emptyFilters: InboxFilters = { review: false, agent: "", hostRefId: "", sessionId: "", status: "", jobStatus: "", trigger: "", runtime: "", startedFrom: "", startedTo: "" };
export const sessionStatuses = ["queued", "running", "active", "awaiting_input", "awaiting_approval", "completed", "failed", "cancelled", "expired"];
export const triggers = ["api", "webhook"];
// Historical provenance remains filterable; it does not select a live backend.
export const runtimes = ["solidx", "agentHub"];
const jobStatusOptions = [
  { value: "queued", label: "Queued", Icon: Clock3, color: "#64748b" },
  { value: "running", label: "Running", Icon: Activity, color: "#7c3aed" },
  { value: "awaiting_input", label: "Awaiting input or approval", Icon: MessageCircleQuestion, color: "#b45309" },
  { value: "succeeded", label: "Completed", Icon: CheckCircle2, color: "#15803d" },
  { value: "failed", label: "Failed", Icon: XCircle, color: "#b91c1c" },
  { value: "cancelled", label: "Cancelled", Icon: Ban, color: "#64748b" },
];
export function readJobStatuses(value: string) {
  const values = new Set(value.split(","));
  return jobStatusOptions.filter((option) => values.has(option.value)).map((option) => option.value);
}
const optionLabel = (value: string) => value === "solidx" ? "SolidX (historical)" : value === "api" ? "API" : value === "agentHub" ? "Agent Hub" : value.replaceAll("_", " ");

export function AgentJobsInboxFilters({ open, onOpenChange, filters, onApply }: {
  open: boolean; onOpenChange: (open: boolean) => void; filters: InboxFilters; onApply: (filters: InboxFilters) => void;
}) {
  const [draft, setDraft] = React.useState(filters);
  React.useEffect(() => { if (open) setDraft(filters); }, [open, filters]);
  const selectedStatuses = readJobStatuses(draft.jobStatus);
  const invalidDates = Boolean(draft.startedFrom && draft.startedTo && draft.startedFrom > draft.startedTo);
  const update = <K extends keyof InboxFilters>(key: K, value: InboxFilters[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (invalidDates) return;
    onApply({ ...draft, agent: draft.agent.trim(), hostRefId: draft.hostRefId.trim(), sessionId: draft.sessionId.trim() });
  };
  const select = (key: "status" | "trigger" | "runtime", label: string, options: string[]) => <label className={styles.field}>
    {label}<select value={draft[key]} onChange={(event) => update(key, event.currentTarget.value)}>
      <option value="">All</option>{options.map((option) => <option key={option} value={option}>{optionLabel(option)}</option>)}
    </select>
  </label>;
  return <SolidDialog open={open} onOpenChange={onOpenChange} header="Filter runs" className={styles.dialog}
    style={{ width: "min(45rem, 94vw)" }} footer={<>
      <SolidButton variant="ghost" onClick={() => setDraft({ ...emptyFilters })}>Clear all</SolidButton>
      <SolidButton variant="primary" leftIcon={<Filter size={15} />} type="submit" form="agent-inbox-filter-form" disabled={invalidDates}>Apply filters</SolidButton>
    </>}>
    <SolidDialogBody className={styles.body}>
      <form id="agent-inbox-filter-form" className={styles.form} onSubmit={submit}>
        <section className={styles.section} aria-labelledby="inbox-job-status-title">
          <div className={styles.sectionHeading}><SlidersHorizontal size={17} aria-hidden="true" /><h3 id="inbox-job-status-title">Job status</h3>
            <button type="button" className={styles.clearStatuses} disabled={!selectedStatuses.length} onClick={() => update("jobStatus", "")}>Clear statuses</button></div>
          <p className={styles.hint}>Choose any combination. Leave all unchecked to include every status.</p>
          <div className={styles.statusGrid}>
            {jobStatusOptions.map(({ value, label, Icon, color }) => <label key={value} className={styles.statusOption} data-checked={selectedStatuses.includes(value)}>
              <input type="checkbox" checked={selectedStatuses.includes(value)} onChange={(event) => {
                const checked = event.currentTarget.checked;
                update("jobStatus", jobStatusOptions.filter((option) => option.value === value ? checked : selectedStatuses.includes(option.value)).map((option) => option.value).join(","));
              }} /><Icon size={17} color={color} aria-hidden="true" /><span>{label}</span>
            </label>)}
          </div>
          <label className={styles.reviewOption}>
            <input type="checkbox" checked={draft.review} onChange={(event) => update("review", event.currentTarget.checked)} />
            <MessageCircleQuestion size={19} aria-hidden="true" /><span><strong>Needs review</strong><small>Only runs waiting for your input or approval.</small></span>
          </label>
        </section>
        <section className={styles.section} aria-labelledby="inbox-find-run-title">
          <div className={styles.sectionHeading}><Search size={17} aria-hidden="true" /><h3 id="inbox-find-run-title">Find a run</h3></div>
          <div className={styles.twoColumns}>
            <label className={`${styles.field} ${styles.fullWidth}`}>Agent name<input value={draft.agent} onChange={(event) => update("agent", event.currentTarget.value)} placeholder="Agent name" /></label>
            <label className={styles.field}>Host ref ID<input value={draft.hostRefId} onChange={(event) => update("hostRefId", event.currentTarget.value)} placeholder="Exact host reference" /></label>
            <label className={styles.field}>Session ID<input value={draft.sessionId} onChange={(event) => update("sessionId", event.currentTarget.value)} placeholder="Exact session ID" /></label>
          </div>
        </section>
        <section className={styles.section} aria-labelledby="inbox-execution-title">
          <div className={styles.sectionHeading}><Activity size={17} aria-hidden="true" /><h3 id="inbox-execution-title">Execution</h3></div>
          <div className={styles.threeColumns}>{select("status", "Session status", sessionStatuses)}{select("trigger", "Trigger", triggers)}{select("runtime", "Runtime", runtimes)}</div>
        </section>
        <section className={styles.section} aria-labelledby="inbox-date-title">
          <div className={styles.sectionHeading}><CalendarDays size={17} aria-hidden="true" /><h3 id="inbox-date-title">Started between</h3></div>
          <div className={styles.twoColumns}>
            <label className={styles.field}>From<input type="date" value={draft.startedFrom} onChange={(event) => update("startedFrom", event.currentTarget.value)} /></label>
            <label className={styles.field}>To<input type="date" value={draft.startedTo} onChange={(event) => update("startedTo", event.currentTarget.value)} /></label>
          </div>
          {invalidDates && <p className={styles.error} role="alert">Start date must be on or before end date.</p>}
        </section>
      </form>
    </SolidDialogBody>
  </SolidDialog>;
}
