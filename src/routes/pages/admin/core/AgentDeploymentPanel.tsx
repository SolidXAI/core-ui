import { Server } from "lucide-react";
import { SectionHead, SettingRow } from "./agent-hub/AgentEditorParts";
import { Segmented } from "./agent-hub/EditorKit";

export type AgentDeployment = {
  runner?: string | null;
  minProcesses?: number;
  maxProcesses?: number | null;
  processCpu?: number | null;
  processMemory?: number | null;
};

const RUNNERS = [
  { value: "default", label: "Default", hint: "The runner set for this AgentHub installation.", needs: [] },
  { value: "local", label: "This server", hint: "Runs on the AgentHub host.", needs: [] },
  { value: "docker", label: "Docker", hint: "Gives each process its own container.", needs: [
    "Docker access and an AGENT_HUB_DOCKER_IMAGE image.", "PostgreSQL, a reachable HTTPS manager URL and a public gateway URL.", "Possibly networking and shared workspace storage."] },
  { value: "ecs", label: "AWS ECS", hint: "Runs each process as an ECS task.", needs: [
    "AWS access, a cluster and a Fargate task definition that includes the configured container (default: agent).", "PostgreSQL, a reachable HTTPS manager URL and a public gateway URL.", "Private subnet IDs and security group IDs."] },
];

export function AgentDeploymentPanel({ value, onChange, agentName, error, onOpenProcesses }: {
  value: AgentDeployment;
  onChange: (value: AgentDeployment) => void;
  agentName: string;
  error?: string;
  onOpenProcesses?: () => void;
}) {
  const runner = RUNNERS.find((option) => option.value === (value.runner ?? "default"));
  const optional = (raw: string) => raw ? Number(raw) : null;
  const number = (key: "maxProcesses" | "processCpu" | "processMemory", placeholder: string) =>
    <input className="agent-ed__input" type="number" min={1} placeholder={placeholder} value={value[key] ?? ""} onChange={(event) => onChange({ ...value, [key]: optional(event.target.value) })} />;
  return <>
    <SectionHead title="Deployment" meta={`Where and how ${agentName} runs. Changes apply to new processes.`}>
      {onOpenProcesses && <button type="button" className="agent-hub__btn agent-hub__btn--sm" onClick={onOpenProcesses}><Server size={13} />View processes</button>}</SectionHead>
    <div className="agent-hub__card">
      <div className="agent-ed__setting"><div className="agent-ed__row-copy"><span className="agent-ed__setting-title">Runs on</span><span className="agent-hub__hint">{runner?.hint ?? `The "${value.runner}" runner.`}</span></div>
        <Segmented label="Runs on" value={value.runner ?? "default"} onChange={(next) => onChange({ ...value, runner: next === "default" ? null : next })} options={RUNNERS.map((option) => ({ value: option.value, label: option.label }))} /></div>
      {Boolean(runner?.needs.length) && <div className="agent-ed__needs" key={runner!.value}><span className="agent-hub__label">What it needs</span><ul>{runner!.needs.map((need) => <li key={need}>{need}</li>)}</ul></div>}
    </div>
    <div className="agent-hub__card">
      <SettingRow label="Always running" hint="Processes kept ready. With zero, one starts when a session needs it.">
        <input className="agent-ed__input" type="number" min={0} value={value.minProcesses ?? 0} onChange={(event) => onChange({ ...value, minProcesses: Number(event.target.value) })} /></SettingRow>
      <SettingRow label="At most" hint="The most processes at the same time.">{number("maxProcesses", "Default")}</SettingRow>
      {/* This server shares its own processor and memory. */}
      {value.runner !== "local" && <>
        <SettingRow label="CPU per process" hint="In CPU units; 1024 is one processor.">{number("processCpu", "Default")}</SettingRow>
        <SettingRow label="Memory per process" hint="In MiB.">{number("processMemory", "Default")}</SettingRow></>}
    </div>
    {error && <span className="agent-ed__error" role="alert">{error}</span>}
  </>;
}
