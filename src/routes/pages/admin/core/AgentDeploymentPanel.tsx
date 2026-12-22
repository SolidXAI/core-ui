import { Server } from "lucide-react";
import { EditorField, SectionHead } from "./agent-hub/AgentEditorParts";
import { CardHead, Segmented } from "./agent-hub/EditorKit";

export type AgentDeployment = {
  runner?: string | null;
  minProcesses?: number;
  maxProcesses?: number | null;
  processCpu?: number | null;
  processMemory?: number | null;
};

const RUNNERS = [
  { value: null, label: "Default", hint: "Uses the runner set for this AgentHub installation." },
  { value: "local", label: "This server", hint: "Runs on the AgentHub host. CPU and memory settings do not apply." },
  { value: "docker", label: "Docker", hint: "Gives each process its own container. Needs Docker access and an AGENT_HUB_DOCKER_IMAGE image." },
  { value: "ecs", label: "AWS ECS", hint: "Runs each process as an ECS task. Needs AWS access, a cluster and a Fargate task definition." },
] as const;

export function AgentDeploymentPanel({ value, onChange, agentName, error, onOpenProcesses }: {
  value: AgentDeployment;
  onChange: (value: AgentDeployment) => void;
  agentName: string;
  error?: string;
  onOpenProcesses?: () => void;
}) {
  const runner = RUNNERS.find((option) => option.value === (value.runner ?? null));
  const optional = (raw: string) => raw ? Number(raw) : null;
  return <>
    <SectionHead title="Deployment" meta={`Where and how ${agentName} runs.`} />
    <div className="agent-hub__card">
      <CardHead title="Runner" sub="Changes apply to new processes. Restart running ones to replace them.">{onOpenProcesses && <button type="button" className="agent-hub__btn agent-hub__btn--sm" onClick={onOpenProcesses}><Server size={13} />View processes</button>}</CardHead>
      <div className="agent-ed__form">
      <div className="agent-ed__field"><span className="agent-ed__label">Runs on</span>
        <Segmented label="Runs on" value={value.runner ?? "default"} onChange={(next) => onChange({ ...value, runner: next === "default" ? null : next })} options={RUNNERS.map((option) => ({ value: option.value ?? "default", label: option.label }))} />
        <span className="agent-hub__hint">{runner?.hint ?? `Uses the "${value.runner}" runner.`}</span></div>
      <div className="agent-ed__grid">
        <EditorField label="Always running" hint="Processes kept ready. Zero starts one when a session needs it.">
          <input className="agent-ed__input" type="number" min={0} value={value.minProcesses ?? 0} onChange={(event) => onChange({ ...value, minProcesses: Number(event.target.value) })} /></EditorField>
        <EditorField label="At most" hint="Processes. Leave empty for the installation default.">
          <input className="agent-ed__input" type="number" min={1} placeholder="Installation default" value={value.maxProcesses ?? ""} onChange={(event) => onChange({ ...value, maxProcesses: optional(event.target.value) })} /></EditorField>
        <EditorField label="CPU units per process">
          <input className="agent-ed__input" type="number" min={1} placeholder="Runner default" value={value.processCpu ?? ""} onChange={(event) => onChange({ ...value, processCpu: optional(event.target.value) })} /></EditorField>
        <EditorField label="Memory per process (MiB)">
          <input className="agent-ed__input" type="number" min={1} placeholder="Runner default" value={value.processMemory ?? ""} onChange={(event) => onChange({ ...value, processMemory: optional(event.target.value) })} /></EditorField>
      </div>
      {error && <span className="agent-ed__error" role="alert">{error}</span>}
      <details className="agent-ed__details"><summary>What each runner needs</summary><ul>
        <li>Docker and AWS ECS also need PostgreSQL, a reachable HTTPS manager URL and a public gateway URL.</li>
        <li>Docker may need networking and shared workspace storage set up.</li>
        <li>AWS ECS needs private subnet IDs and security group IDs. The task definition must include the configured container (default: <code>agent</code>).</li>
      </ul></details>
      </div>
    </div>
  </>;
}
