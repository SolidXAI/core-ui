import { useEffect, useMemo, useState } from "react";
import { BUILT_IN_TYPES } from "../../../../../../components/common/SolidSettings/LlmSettings/AiModelConfigTab";
import { SolidButton, SolidInput, SolidSpinner, SolidSwitch, SolidTag } from "../../../../../../components/shad-cn-ui";
import { useModelsDevModels, type ModelsDevModel } from "../../../../../../hooks/useModelsDevModels";
import { SLOT_LABELS, disabledModels, formatContext, isOtherKey, keyHint, type ProviderRow, type SlotName } from "./llmConfig";

const logoUrl = (id: string) => `https://models.dev/logos/${encodeURIComponent(id)}.svg`;

/**
 * The provider's logo from models.dev, drawn in the text colour (those SVGs use currentColor, so a plain <img> would be
 * black on a dark theme). Without a logo, or while it loads, the provider's first letter.
 */
export function ProviderLogo({ id, name }: { id?: string; name: string }) {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setLoaded(false);
    if (!id) return;
    let alive = true;
    const probe = new Image();
    probe.onload = () => { if (alive) setLoaded(true); };
    probe.src = logoUrl(id);
    return () => { alive = false; };
  }, [id]);
  return <span className="llm-logo" aria-hidden>
    {loaded && id
      ? <span className="llm-logo-mask" style={{ WebkitMaskImage: `url(${logoUrl(id)})`, maskImage: `url(${logoUrl(id)})` }} />
      : (name.trim()[0] ?? "?").toUpperCase()}
  </span>;
}

/** The provider's models with a switch each: a switched-off model is not offered when choosing a model. */
function ModelList({ providerKey, models, off, locked, onToggle }: {
  providerKey: string; models: ModelsDevModel[]; off: Set<string>; locked: boolean;
  onToggle: (ids: string[], enabled: boolean) => void;
}) {
  const [filter, setFilter] = useState("");
  const shown = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return needle ? models.filter(model => `${model.name} ${model.id}`.toLowerCase().includes(needle)) : models;
  }, [models, filter]);
  const onCount = models.filter(model => !off.has(model.id)).length;
  return <div className="llm-models">
    <div className="llm-models-bar">
      {models.length > 8 && <SolidInput className="llm-models-filter" aria-label={`Filter ${providerKey} models`} placeholder="Filter models"
        value={filter} onChange={event => setFilter(event.target.value)} />}
      <span className="llm-models-count">{onCount} of {models.length} on</span>
      <SolidButton type="button" variant="ghost" size="xs" disabled={locked || !shown.length} onClick={() => onToggle(shown.map(model => model.id), true)}>
        {filter.trim() ? "Turn on shown" : "Turn all on"}
      </SolidButton>
      <SolidButton type="button" variant="ghost" size="xs" disabled={locked || !shown.length} onClick={() => onToggle(shown.map(model => model.id), false)}>
        {filter.trim() ? "Turn off shown" : "Turn all off"}
      </SolidButton>
    </div>
    {!shown.length ? <p className="prov-hint">No models match.</p> : <ul className="llm-model-list" aria-label={`${providerKey} models`}>
      {shown.map(model => {
        const on = !off.has(model.id);
        const context = formatContext(model.contextWindow);
        return <li key={model.id} className={on ? "" : "is-off"}>
          <span className="llm-model-name">
            <span>{model.name}</span>
            {model.name !== model.id && <small>{model.id}</small>}
          </span>
          {model.reasoning && <SolidTag tone="info">Reasoning</SolidTag>}
          {context && <SolidTag tone="info">{context}</SolidTag>}
          <label className="prov-switch">
            <span className="solid-sr-only">{`${on ? "Turn off" : "Turn on"} ${model.name}`}</span>
            <SolidSwitch checked={on} disabled={locked} onChange={next => onToggle([model.id], next)} />
          </label>
        </li>;
      })}
    </ul>}
  </div>;
}

/**
 * One provider: its logo and name, whether it can be used (a saved key, shown only as a hint) with the button to add or
 * change the key, and, once it can be used, its models.
 */
export function ProviderCard({ row, usedAs, locked, canEdit, onEdit, onToggleModels }: {
  row: ProviderRow;
  /** The default-model slots that use this provider. */
  usedAs: SlotName[];
  /** A save is running: nothing can be changed until it ends. */
  locked: boolean;
  canEdit: boolean;
  onEdit: () => void;
  onToggleModels: (ids: string[], enabled: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const { key, entry, name, type, problem, configured } = row;
  const { models, loading, error } = useModelsDevModels([key, BUILT_IN_TYPES.includes(entry.type) ? entry.type : undefined]);
  const off = useMemo(() => disabledModels(entry), [entry]);
  const hasSavedKey = typeof entry.apiKey === "string" && entry.apiKey.trim().length > 0;
  const modelsId = `llm-models-${key.replace(/[^a-z0-9]+/gi, "-")}`;
  const where = entry.baseUrl || entry.region;

  return <article className={`llm-card${configured ? "" : " is-todo"}`} aria-label={name}>
    <div className="llm-card-main">
      <ProviderLogo id={isOtherKey(key) ? undefined : key} name={name} />
      <div className="llm-card-title">
        <h3>{name}</h3>
        <span className="llm-card-sub">{type}{where ? ` · ${where}` : ""}</span>
      </div>
      <div className="llm-card-status">
        {configured
          ? <span className="llm-status"><i className="prov-dot is-ok" aria-hidden /> API key saved <code>{keyHint(entry.apiKey)}</code></span>
          : hasSavedKey
            ? <span className="llm-status is-warn"><i className="prov-dot is-warn" aria-hidden /> {problem}</span>
            : <span className="llm-status is-todo">{problem}</span>}
        <SolidButton type="button" size="sm" variant={hasSavedKey ? "outline" : "primary"} disabled={!canEdit || locked} onClick={onEdit}
          aria-label={`${hasSavedKey ? "Edit" : "Add API key for"} ${name}`}>
          {hasSavedKey ? "Edit" : "Add API Key"}
        </SolidButton>
      </div>
    </div>
    <div className="llm-card-foot">
      {configured
        ? <button type="button" className="llm-link" aria-expanded={open} aria-controls={modelsId} onClick={() => setOpen(value => !value)}>
            {open ? "Hide models" : "Show models"}
            {!loading && models.length > 0 && ` (${models.length}${off.size ? `, ${models.filter(model => off.has(model.id)).length} off` : ""})`}
          </button>
        : <span className="prov-hint">{hasSavedKey ? "Finish setting this provider up to use its models." : "Add an API key to use this provider's models."}</span>}
      {usedAs.map(slot => <SolidTag key={slot} tone="success">{SLOT_LABELS[slot]}</SolidTag>)}
    </div>
    {open && configured && <div id={modelsId}>
      {loading ? <div className="prov-loading"><SolidSpinner size={16} label="Loading models" /></div>
        : error ? <p className="prov-hint">Could not load this provider's models from models.dev. You can still type a model ID when choosing a default model.</p>
        : models.length === 0
          ? <p className="prov-hint">models.dev does not list models for this provider, so there is nothing to switch here: you type the model ID when you choose a model.</p>
          : <ModelList providerKey={key} models={models} off={off} locked={locked || !canEdit} onToggle={onToggleModels} />}
    </div>}
  </article>;
}
