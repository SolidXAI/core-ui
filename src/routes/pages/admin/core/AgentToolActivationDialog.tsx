import React from "react";
import { CircleAlert, CircleCheck, CircleX } from "lucide-react";
import { solidPatch, solidPost } from "../../../../http/solidHttp";
import { EditorModal, Spinner } from "./agent-hub/EditorKit";

type Step = {
  status: "running" | "passed" | "failed";
  message: string;
  requiredSecrets?: string[];
  missingSecrets?: string[];
};
export type Report = { toolId?: number; checksum?: string; init: Step };
/** How far publishing got. `publishError` is set when the check passed and publishing itself failed. */
export type PublishFailure = { init: Step; publishError?: string };
type Props = {
  open: boolean;
  /** A publish that already failed: the dialog shows it, and checks again only when asked. */
  failure?: PublishFailure;
  toolId: number;
  checksum: string;
  toolName: string;
  onOpenChange: (open: boolean) => void;
  onActivated: () => Promise<void>;
  /** Called with the reason each time a check or the publishing fails. */
  onFailed?: (reason: string) => void;
};

const STARTING: Step = { status: "running", message: "Starting the tool once to see that it works." };

export function unwrapReport(response: any): Report {
  let value = response?.data;
  for (let depth = 0; depth < 5 && value; depth += 1) {
    if (value.init) return value as Report;
    value = value.data;
  }
  throw new Error("The server returned an invalid tool check result.");
}

export function errorMessage(error: any): string {
  const body = error?.response?.data;
  const message = body?.data?.message ?? body?.message ?? body?.detail ?? error?.message;
  return Array.isArray(message) ? message.join(" ") : typeof message === "string" ? message : "Checks failed. Please retry.";
}

export function failureReason({ init, publishError }: PublishFailure): string {
  if (init.missingSecrets?.length) return `${init.message} Missing: ${init.missingSecrets.join(", ")}.`;
  return init.status !== "passed" ? init.message : publishError ?? "";
}

/** Runs a tool's check and publishes it, without a dialog. Returns what failed, or nothing once it is published. */
export async function checkAndPublishTool(toolId: number, checksum: string): Promise<PublishFailure | undefined> {
  let report: Report;
  try {
    report = unwrapReport(await solidPost(`/agent-tool-registry/${toolId}/check`, { checksum }, { timeout: 60000 }));
  } catch (error) {
    return { init: { status: "failed", message: errorMessage(error) } };
  }
  const { init } = report;
  if (init.status !== "passed") return { init };
  try {
    await solidPatch(`/agent-tool-registry/${toolId}`, { status: "active", checksum });
  } catch (error) {
    return { init, publishError: errorMessage(error) };
  }
}

const STEP_LABELS: Record<Step["status"], string> = { running: "Checking", passed: "Passed", failed: "Failed" };
const STEP_ICONS = { passed: CircleCheck, failed: CircleX };

export function CheckStep({ title, step }: { title: string; step: Step }) {
  const label = STEP_LABELS[step.status];
  const Icon = step.status === "running" ? null : STEP_ICONS[step.status];
  // Says "Available" only for secrets that were really looked up.
  const verified = step.status === "passed" || Boolean(step.missingSecrets?.length);
  return <section className={`tool-check is-${step.status}`} aria-label={`${title}: ${label}`}>
    <span className="tool-check__icon" aria-hidden="true">{Icon ? <Icon size={16} /> : <Spinner />}</span>
    <div className="tool-check__body">
      <div className="tool-check__head"><span className="tool-check__title">{title}</span><span className="tool-check__status">{label}</span></div>
      <p className="tool-check__message">{step.message}</p>
      {!!step.requiredSecrets?.length && <ul className="tool-check__secrets" aria-label="Required secrets">
        {step.requiredSecrets.map((name) => {
          const missing = step.missingSecrets?.includes(name);
          return <li key={name} className={missing ? "is-missing" : undefined}>
            <span className="agent-hub__mono">{name}</span><span>{missing ? "Missing, empty or inactive" : verified ? "Available" : "Not checked"}</span></li>;
        })}
      </ul>}
    </div>
  </section>;
}

export function AgentToolActivationDialog({ open, failure, toolId, checksum, toolName, onOpenChange, onActivated, onFailed }: Props) {
  const [init, setInit] = React.useState<Step>(failure?.init ?? STARTING);
  const [busy, setBusy] = React.useState(!failure);
  const [activated, setActivated] = React.useState(false);
  const [activationError, setActivationError] = React.useState(failure?.publishError ?? "");
  const [attempt, setAttempt] = React.useState(0);
  const callbacks = React.useRef({ onActivated, onFailed });
  callbacks.current = { onActivated, onFailed };
  const showsEarlierFailure = Boolean(failure) && attempt === 0;

  React.useEffect(() => {
    if (!open || showsEarlierFailure) return;
    const controller = new AbortController();
    let cancelled = false;
    const fail = (result: PublishFailure) => {
      setInit(result.init);
      setActivationError(result.publishError ?? "");
      callbacks.current.onFailed?.(failureReason(result));
    };
    const run = async () => {
      let passed: Report | undefined;
      setBusy(true);
      setActivated(false);
      setActivationError("");
      setInit(STARTING);
      try {
        const requestOptions = { signal: controller.signal, timeout: 60000 };
        const report = unwrapReport(await solidPost(`/agent-tool-registry/${toolId}/check`, { checksum }, requestOptions));
        if (report.toolId !== toolId || report.checksum !== checksum) throw new Error("The server checked a different tool version.");
        if (cancelled) return;
        if (report.init.status !== "passed") {
          fail(report);
          return;
        }
        passed = report;
        setInit(report.init);
        await callbacks.current.onActivated();
        if (cancelled) return;
        setActivated(true);
      } catch (error) {
        if (cancelled) return;
        const message = errorMessage(error);
        fail(passed ? { init: passed.init, publishError: message } : { init: { status: "failed", message } });
      } finally {
        if (!cancelled) setBusy(false);
      }
    };
    // Avoid duplicate requests during React StrictMode effect replay.
    const timer = setTimeout(() => void run(), 0);
    return () => { cancelled = true; clearTimeout(timer); controller.abort(); };
  }, [open, toolId, checksum, attempt, showsEarlierFailure]);

  const title = busy ? `Publishing ${toolName}` : activated ? `${toolName} is published` : `${toolName} was not published`;
  return <EditorModal open={open} title={title} width="32rem" onClose={() => { if (!busy) onOpenChange(false); }}
    footer={activated ? <button type="button" className="agent-hub__btn agent-hub__btn--primary" onClick={() => onOpenChange(false)}>Done</button> : <>
      <button type="button" className="agent-hub__btn agent-hub__btn--ghost" disabled={busy} onClick={() => onOpenChange(false)}>Close</button>
      <button
        type="button" className="agent-hub__btn agent-hub__btn--primary" disabled={busy} aria-busy={busy}
        onClick={() => { setBusy(true); setAttempt((value) => value + 1); }}
      >
        {busy && <Spinner />}
        {busy ? "Checking…" : "Try again"}
      </button></>}>
    <div className="tool-check-list" aria-live="polite" aria-busy={busy}>
      <CheckStep title="Initialization" step={init} />
    </div>
    {activationError && !busy &&
      <div className="agent-ed__callout is-err tool-check-note" role="alert">
        <CircleAlert size={15} aria-hidden="true" />
        <span>The check passed, but the tool could not be published. {activationError}</span>
      </div>}
    {activated && <p className="agent-ed__modal-text tool-check-note" role="status">Restart the processes of agents that use this tool to apply the change.</p>}
  </EditorModal>;
}
