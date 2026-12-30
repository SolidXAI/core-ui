import React from "react";
import { ChevronDown } from "lucide-react";
import { isOtherProvider } from "../../../../../components/common/SolidSettings/LlmSettings/AiModelConfigTab";
import type { AiProviderConfig, ProviderModelOption } from "../agentModelOptions";
import { providerModels } from "../agent-providers/providersApi";
import { EditorField } from "./AgentEditorParts";
import { CardHead, EditorSelect, Reveal, SearchSelect, type SelectOption } from "./EditorKit";

const splitKey = (value: string) => {
  const separator = value.indexOf(":");
  return separator < 0 ? { provider: "", model: "" } : { provider: value.slice(0, separator), model: value.slice(separator + 1) };
};

/** Provider and model of an agent that calls a model with an API key, saved as `<provider>:<model>`. */
export function ModelPicker({ label, value, options, providers, providerConfig, invalid, onChange }: {
  label: string; value: string; options: ProviderModelOption[]; providers: SelectOption[]; providerConfig: Record<string, AiProviderConfig>; invalid: boolean; onChange: (value: string) => void;
}) {
  const { provider, model } = splitKey(value);
  const known = providers.some((option) => option.value === provider);
  const config = providerConfig[provider];
  // A saved provider that is no longer turned on still says which one it was.
  const providerOptions = provider && !known ? [...providers, { value: provider, label: `${provider} (not turned on)`, disabled: true }] : providers;
  return <div className="agent-ed__grid">
    <EditorField label="Provider" required hint={config?.type === "bedrock" && config.region ? `Region: ${config.region}` : undefined}>
      <EditorSelect label={`${label} provider`} value={provider} options={providerOptions} invalid={invalid && !known} onChange={(next) => onChange(`${next}:`)} /></EditorField>
    <EditorField label="Model" required>
      {isOtherProvider(provider)
        ? <input className="agent-ed__input" aria-label={`${label} model ID`} placeholder="Model ID" value={model} aria-invalid={invalid && known} onChange={(event) => onChange(`${provider}:${event.target.value}`)} />
        : <SearchSelect label={`${label} model`} value={model} disabled={!provider} invalid={invalid && known} placeholder={provider ? "Search or type a model ID" : "Pick a provider first"}
          options={options.filter((option) => option.provider === provider).map((option) => ({ value: option.model, label: option.model }))}
          customLabel={(typed) => `Use "${typed}"`} onChange={(next) => onChange(`${provider}:${next}`)} />}</EditorField>
  </div>;
}

/** An agent set to a CLI provider keeps it in its reasoning model key, as `<cli>:<model>`; no model is the CLI's default. */
export function CliModelPicker({ value, providers, invalid, onChange }: { value: string; providers: SelectOption[]; invalid: boolean; onChange: (value: string) => void }) {
  const { provider, model } = splitKey(value);
  const [models, setModels] = React.useState<SelectOption[]>([]);
  React.useEffect(() => {
    setModels([]);
    if (!provider) return;
    let live = true;
    providerModels(provider).then(({ models: found }) => live && setModels(found.map((item) => ({ label: item.name || item.id, value: item.id }))))
      .catch(() => undefined);
    return () => { live = false; };
  }, [provider]);
  return <div className="agent-ed__grid">
    <EditorField label="CLI provider" required><EditorSelect label="CLI provider" value={provider} options={providers} invalid={invalid} onChange={(next) => onChange(`${next}:`)} /></EditorField>
    <EditorField label="Model"><SearchSelect label="CLI model" value={model} disabled={!provider} placeholder="CLI default" options={[{ label: "CLI default", value: "" }, ...models]} onChange={(next) => onChange(`${provider}:${next}`)} /></EditorField>
  </div>;
}

export type TuningField = { key: string; label: string; /** Highest value, or null for the reasoning effort. */ max: number | null; value: number | string | null; error?: string };
export const REASONING_EFFORTS = ["none", "minimal", "low", "medium", "high", "xhigh", "max"];
const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** One model of the agent. The settings few people change are folded into one line that says what they are. */
export function ModelCard({ icon, title, sub, tuning, onTune, children }: { icon: React.ReactNode; title: string; sub: string; tuning?: TuningField[]; onTune?: (key: string, value: number | string | null) => void; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const failed = Boolean(tuning?.some((field) => field.error));
  React.useEffect(() => { if (failed) setOpen(true); }, [failed]);
  const changed = tuning?.filter((field) => field.value !== null && field.value !== "") ?? [];
  return <section className="agent-hub__card" aria-label={title}>
    <CardHead icon={icon} title={title} sub={sub} />
    <div className="agent-ed__form">{children}</div>
    {tuning && <>
      <button type="button" className="agent-ed__fold" aria-expanded={open} onClick={() => setOpen(!open)}><span>Fine-tuning</span>
        <span className="agent-hub__hint">{changed.length ? changed.map((field) => `${field.label} ${field.value}`).join(" · ") : "Provider defaults"}</span><ChevronDown size={15} aria-hidden="true" /></button>
      <Reveal open={open}><div className="agent-ed__form agent-ed__fold-body"><div className="agent-ed__grid agent-ed__grid--3">{tuning.map((field) => <EditorField label={field.label} key={field.key} error={field.error}>
        {field.max === null
          ? <EditorSelect label={`${title} ${field.label}`} value={String(field.value ?? "")} onChange={(effort) => onTune?.(field.key, effort || null)} options={[{ value: "", label: "Default" }, ...REASONING_EFFORTS.map((effort) => ({ value: effort, label: capitalized(effort) }))]} />
          : <input className="agent-ed__input" aria-label={`${title} ${field.label}`} type="number" min={0} max={field.max} step="any" placeholder="Default" value={field.value ?? ""} onChange={(event) => onTune?.(field.key, event.target.value === "" ? null : Number(event.target.value))} />}
      </EditorField>)}</div></div></Reveal></>}
  </section>;
}
