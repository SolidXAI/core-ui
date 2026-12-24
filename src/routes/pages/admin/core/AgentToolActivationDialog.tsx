import React from "react";
import { CircleAlert, CircleCheck, CircleDashed, CircleMinus, CircleX } from "lucide-react";
import { solidPatch, solidPost } from "../../../../http/solidHttp";
import { EditorModal, Spinner } from "./agent-hub/EditorKit";

type Step = {
  status: "waiting" | "running" | "passed" | "failed" | "skipped";
  message: string;
  requiredSecrets?: string[];
  missingSecrets?: string[];
};
export type Report = { toolId?: number; checksum?: string; config: Step; init: Step };
/** How far publishing got. `publishError` is set when the checks passed and publishing itself failed. */
export type PublishFailure = { config: Step; init: Step; publishError?: string };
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

const SKIPPED: Step = { status: "skipped", message: "Runs once the configuration check passes." };

export function unwrapReport(response: any): Report {
  let value = response?.data;
  for (let depth = 0; depth < 5 && value; depth += 1) {
    if (value.config && value.init) return value as Report;
    value = value.data;
  }
  throw new Error("The server returned an invalid tool check result.");
}

export function errorMessage(error: any): string {
  const body = error?.response?.data;
  const message = body?.data?.message ?? body?.message ?? body?.detail ?? error?.message;
  return Array.isArray(message) ? message.join(" ") : typeof message === "string" ? message : "Checks failed. Please retry.";
}

export function failureReason({ config, init, publishError }: PublishFailure): string {
  if (config.status !== "passed") return config.missingSecrets?.length ? `${config.message} Missing: ${config.missingSecrets.join(", ")}.` : config.message;
  return init.status !== "passed" ? init.message : publishError ?? "";
}

/** Runs a tool's checks and publishes it, without a dialog. Returns what failed, or nothing once it is published. */
export async function checkAndPublishTool(toolId: number, checksum: string): Promise<PublishFailure | undefined> {
  let report: Report;
  try {
    // The init phase checks the configuration first, so one request covers both.
    report = unwrapReport(await solidPost(`/agent-tool-registry/${toolId}/check`, { checksum, phase: "init" }, { timeout: 60000 }));
  } catch (error) {
    return { config: { status: "failed", message: errorMessage(error) }, init: SKIPPED };
  }
  const { config, init } = report;
  if (config.status !== "passed" || init.status !== "passed") return { config, init };
  try {
    await solidPatch(`/agent-tool-registry/${toolId}`, { status: "active", checksum });
  } catch (error) {
    return { config, init, publishError: errorMessage(error) };
  }
}

const STEP_LABELS: Record<Step["status"], string> = { waiting: "Waiting", running: "Checking", passed: "Passed", failed: "Failed", skipped: "Not run" };
const STEP_ICONS = { waiting: CircleDashed, passed: CircleCheck, failed: CircleX, skipped: CircleMinus };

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
  const [config, setConfig] = React.useState<Step>(failure?.config ?? { status: "running", message: "Checking the configuration and its secrets." });
  const [init, setInit] = React.useState<Step>(failure?.init ?? { status: "waiting", message: SKIPPED.message });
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
      setConfig(result.config);
      setInit(result.init);
      setActivationError(result.publishError ?? "");
      callbacks.current.onFailed?.(failureReason(result));
    };
    const run = async () => {
      let passedConfig: Step | undefined;
      let passedInit: Step | undefined;
      setBusy(true);
      setActivated(false);
      setActivationError("");
      setConfig({ status: "running", message: "Checking the configuration and its secrets." });
      setInit({ status: "waiting", message: SKIPPED.message });
      try {
        const requestOptions = { signal: controller.signal, timeout: 60000 };
        const checkUrl = `/agent-tool-registry/${toolId}/check`;
        const configuration = unwrapReport(await solidPost(checkUrl, { checksum, phase: "config" }, requestOptions));
        if (configuration.toolId !== toolId || configuration.checksum !== checksum) throw new Error("The server checked a different tool version.");
        if (cancelled) return;
        if (configuration.config.status !== "passed") {
          fail({ config: configuration.config, init: SKIPPED });
          return;
        }
        passedConfig = configuration.config;
        setConfig(passedConfig);
        setInit({ status: "running", message: "Starting the tool once to see that it works." });
        const initialization = unwrapReport(await solidPost(checkUrl, { checksum, phase: "init" }, requestOptions));
        if (initialization.toolId !== toolId || initialization.checksum !== checksum) throw new Error("The server checked a different tool version.");
        if (cancelled) return;
        if (initialization.config.status !== "passed" || initialization.init.status !== "passed") {
          fail(initialization);
          return;
        }
        passedInit = initialization.init;
        setConfig(initialization.config);
        setInit(passedInit);
        await callbacks.current.onActivated();
        if (cancelled) return;
        setActivated(true);
      } catch (error) {
        if (cancelled) return;
        const failed: Step = { status: "failed", message: errorMessage(error) };
        if (!passedConfig) fail({ config: failed, init: SKIPPED });
        else if (!passedInit) fail({ config: passedConfig, init: failed });
        else fail({ config: passedConfig, init: passedInit, publishError: failed.message });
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
      <CheckStep title="Configuration" step={config} />
      <CheckStep title="Initialization" step={init} />
    </div>
    {activationError && !busy &&
      <div className="agent-ed__callout is-err tool-check-note" role="alert">
        <CircleAlert size={15} aria-hidden="true" />
        <span>The checks passed, but the tool could not be published. {activationError}</span>
      </div>}
    {activated && <p className="agent-ed__modal-text tool-check-note" role="status">Restart the processes of agents that use this tool to apply the change.</p>}
  </EditorModal>;
}
