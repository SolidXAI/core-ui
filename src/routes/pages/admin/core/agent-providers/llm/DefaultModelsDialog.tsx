import { useEffect, useMemo, useState } from "react";
import {
  BUILT_IN_TYPES, SearchableSettingsSelect, type ModelEntry, type SolidAiConfig,
} from "../../../../../../components/common/SolidSettings/LlmSettings/AiModelConfigTab";
import {
  SolidButton, SolidDialog, SolidDialogBody, SolidDialogFooter, SolidDialogHeader, SolidDialogTitle, SolidInput, SolidSwitch, SolidTextarea,
} from "../../../../../../components/shad-cn-ui";
import { getModelsDevModels, useModelsDevCatalog } from "../../../../../../hooks/useModelsDevModels";
import { SLOT_LABELS, customParamsProblem, disabledModels, displayName, groupProviders, isOtherKey, typeLabel, type SlotName } from "./llmConfig";

const OTHER_MODEL = "__other__";
const EMPTY: ModelEntry = { providerId: "", model: "", behavior: { streaming: false, custom: "" } };
const SLOT_HELP: Record<SlotName, string> = {
  default: "The model for work that needs the most capability.",
  fast: "The model for quick, simple work.",
};

/** One slot: a provider that is set up, one of its models that is switched on (or any model ID typed in), and how it behaves. */
function Slot({ slot, value, config, catalog, catalogLoading, catalogError, onChange }: {
  slot: SlotName; value: ModelEntry; config: SolidAiConfig;
  catalog: ReturnType<typeof useModelsDevCatalog>["catalog"]; catalogLoading: boolean; catalogError: string | null;
  onChange: (next: ModelEntry) => void;
}) {
  const [typing, setTyping] = useState(false);
  const entry = config.providers[value.providerId];
  const usable = groupProviders(config).configured;
  // The provider chosen stays in the list even if it is no longer set up, so the choice is visible.
  const providerOptions = [
    ...usable.map(row => ({ label: row.entry.type && !BUILT_IN_TYPES.includes(row.entry.type) ? `${row.name} (${typeLabel(row.entry.type)})` : row.name, value: row.key })),
    ...(entry && !usable.some(row => row.key === value.providerId)
      ? [{ label: `${displayName(value.providerId, entry)} (not set up)`, value: value.providerId }] : []),
  ];
  const known = useMemo(() => {
    if (!entry || isOtherKey(value.providerId)) return [];
    const off = disabledModels(entry);
    return getModelsDevModels(catalog, [value.providerId, BUILT_IN_TYPES.includes(entry.type) ? entry.type : undefined]).filter(model => !off.has(model.id));
  }, [catalog, entry, value.providerId]);
  const isKnown = known.some(model => model.id === value.model);
  const typedOnly = !!value.providerId && (isOtherKey(value.providerId) || (!catalogLoading && known.length === 0));
  const showTyped = typedOnly || typing || (!catalogLoading && !!value.model && !isKnown);
  const customProblem = customParamsProblem(value.behavior.custom);
  const set = (patch: Partial<ModelEntry>) => onChange({ ...value, ...patch });

  return <section className="llm-slot" aria-label={SLOT_LABELS[slot]}>
    <div className="llm-slot-head">
      <div><h3>{SLOT_LABELS[slot]}</h3><p>{SLOT_HELP[slot]}</p></div>
      <SolidButton type="button" variant="ghost" size="xs" disabled={!value.providerId && !value.model} onClick={() => { setTyping(false); onChange({ ...EMPTY, behavior: { ...EMPTY.behavior } }); }}>Clear</SolidButton>
    </div>
    <div className="llm-field">
      <label className="form-field-label">Provider</label>
      <SearchableSettingsSelect value={value.providerId} options={providerOptions} placeholder={usable.length ? "Select provider" : "No provider has an API key yet"}
        disabled={!providerOptions.length} onChange={next => { setTyping(false); set({ providerId: next, model: "" }); }} />
    </div>
    <div className="llm-field">
      <label className="form-field-label">Model</label>
      {typedOnly
        ? <SolidInput aria-label={`${SLOT_LABELS[slot]} model ID`} placeholder="Enter model ID, e.g. my-custom-model" value={value.model} onChange={event => set({ model: event.target.value })} />
        : <>
          <SearchableSettingsSelect value={showTyped ? OTHER_MODEL : value.model}
            options={[...known.map(model => ({ label: model.name === model.id ? model.id : `${model.name} (${model.id})`, value: model.id })), { label: "Other", value: OTHER_MODEL }]}
            placeholder={catalogLoading ? "Loading models..." : "Select model"} disabled={!value.providerId || catalogLoading}
            onChange={next => {
              if (next === OTHER_MODEL) { setTyping(true); if (isKnown) set({ model: "" }); return; }
              setTyping(false); set({ model: next });
            }} />
          {catalogError && <small>Could not load models from models.dev. Choose "Other" to enter a model ID.</small>}
          {showTyped && <SolidInput aria-label={`${SLOT_LABELS[slot]} model ID`} placeholder="Enter model ID, e.g. my-custom-model" value={value.model} onChange={event => set({ model: event.target.value })} />}
        </>}
    </div>
    <div className="llm-behavior">
      <label className="llm-behavior-row">
        <SolidSwitch checked={value.behavior.streaming} onChange={next => set({ behavior: { ...value.behavior, streaming: next } })} />
        <span className="form-field-label">Streaming</span>
      </label>
      <div className="llm-field">
        <label className="form-field-label">Custom parameters (JSON)</label>
        <SolidTextarea rows={3} placeholder='{ "temperature": 0.7, "maxTokens": 1000 }' value={value.behavior.custom}
          onChange={event => set({ behavior: { ...value.behavior, custom: event.target.value } })} />
        {customProblem && <small className="llm-error">{customProblem}</small>}
      </div>
    </div>
  </section>;
}

/**
 * The two default models (Intelligent and Fast) that SolidX's own agent and its code builder use. Edited as a draft;
 * Save hands back the whole new config, Cancel throws the draft away.
 */
export function DefaultModelsDialog({ open, config, locked, onSave, onClose }: {
  open: boolean; config: SolidAiConfig; locked: boolean; onSave: (next: SolidAiConfig) => void; onClose: () => void;
}) {
  const { catalog, loading, error } = useModelsDevCatalog();
  const [draft, setDraft] = useState<Record<SlotName, ModelEntry>>({ default: EMPTY, fast: EMPTY });
  useEffect(() => {
    if (open) setDraft({ default: config.models.default, fast: config.models.fast });
  }, [open]);  // eslint-disable-line react-hooks/exhaustive-deps  (a draft is not replaced when the config is saved underneath it)

  const slots: SlotName[] = ["default", "fast"];
  const invalid = slots.some(slot => customParamsProblem(draft[slot].behavior.custom) !== "");
  const incomplete = slots.some(slot => !!draft[slot].providerId !== !!draft[slot].model.trim());
  const save = () => { if (!invalid && !incomplete && !locked) onSave({ ...config, models: { ...config.models, default: draft.default, fast: draft.fast } }); };

  return <SolidDialog open={open} onOpenChange={next => { if (!next && !locked) onClose(); }} style={{ width: "560px" }}>
    <SolidDialogHeader><SolidDialogTitle>Default models</SolidDialogTitle></SolidDialogHeader>
    <SolidDialogBody>
      <div className="llm-dialog-form">
        <p className="prov-hint">SolidX's built-in agent and its code builder use these. An agent you build chooses its own models.</p>
        {slots.map(slot => <Slot key={slot} slot={slot} value={draft[slot]} config={config} catalog={catalog} catalogLoading={loading} catalogError={error}
          onChange={next => setDraft(current => ({ ...current, [slot]: next }))} />)}
        {incomplete && <small className="llm-error">Choose both a provider and a model for each slot you use, or clear it.</small>}
      </div>
    </SolidDialogBody>
    <SolidDialogFooter>
      <div className="llm-dialog-footer">
        <div />
        <div className="llm-dialog-buttons">
          <SolidButton type="button" variant="outline" disabled={locked} onClick={onClose}>Cancel</SolidButton>
          <SolidButton type="button" variant="primary" disabled={invalid || incomplete || locked} loading={locked} onClick={save}>Save</SolidButton>
        </div>
      </div>
    </SolidDialogFooter>
  </SolidDialog>;
}
