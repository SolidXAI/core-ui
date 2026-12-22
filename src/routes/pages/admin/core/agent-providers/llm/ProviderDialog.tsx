import { useEffect, useMemo, useState } from "react";
import {
  BEDROCK_DEFAULT_NAME, BEDROCK_TYPE, COMPATIBLE_TYPES, PROVIDER_TYPE_OPTIONS, SearchableSettingsSelect,
  type SolidAiConfig,
} from "../../../../../../components/common/SolidSettings/LlmSettings/AiModelConfigTab";
import {
  SolidButton, SolidConfirmDialog, SolidDialog, SolidDialogBody, SolidDialogFooter, SolidDialogHeader, SolidDialogTitle, SolidInput,
  SolidMessage, SolidPasswordInput,
} from "../../../../../../components/shad-cn-ui";
import { useModelsDevCatalog } from "../../../../../../hooks/useModelsDevModels";
import {
  SLOT_LABELS, displayName, entryFromForm, formProblems, hasKey, isBuiltIn, keyHint, newProviderKey, slotsUsing, upsertProvider,
} from "./llmConfig";

const OTHER = "__other_provider__";
const ADDABLE = [...COMPATIBLE_TYPES, BEDROCK_TYPE];

type Field = "name" | "baseUrl" | "region" | "apiKey";

/**
 * Add a provider, or change one: its key, base URL or region. A saved key is never shown again: leave the field blank to
 * keep it, type a new one to replace it. Saving hands back the whole new config; removing asks first.
 */
export function ProviderDialog({ open, config, editKey, locked, onSave, onRemove, onClose }: {
  open: boolean;
  config: SolidAiConfig;
  /** The provider being changed; null to add one. */
  editKey: string | null;
  locked: boolean;
  onSave: (next: SolidAiConfig) => void;
  onRemove: (key: string) => void;
  onClose: () => void;
}) {
  const existing = editKey ? config.providers[editKey] : undefined;
  const adding = editKey === null;
  const { catalog, loading: catalogLoading, error: catalogError } = useModelsDevCatalog();

  const [pickedType, setPickedType] = useState("");
  const [name, setName] = useState("");
  const [otherName, setOtherName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [region, setRegion] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPickedType(existing?.type ?? "");
    setName(editKey ?? "");
    setOtherName(""); setBaseUrl(existing?.baseUrl ?? ""); setRegion(existing?.region ?? ""); setApiKey("");
    setTouched({}); setConfirming(false);
    // Reset only when the dialog opens for another provider, not when the config is saved underneath it.
  }, [open, editKey]);  // eslint-disable-line react-hooks/exhaustive-deps

  const type = adding ? pickedType : existing?.type ?? "";
  const compatible = COMPATIBLE_TYPES.includes(type);
  const bedrock = type === BEDROCK_TYPE;
  const other = adding && compatible && name === OTHER;
  const typedName = other ? otherName : name;
  const key = adding ? newProviderKey(config, type, typedName, other) : editKey!;
  const needsKey = adding || !hasKey(existing);
  const nameTaken = adding && !!typedName.trim() && !isBuiltIn(type) && key === "";
  const problems = formProblems({ type, name: adding ? typedName : editKey!, apiKey, baseUrl, region }, needsKey, nameTaken);
  const blocked = !type || Object.keys(problems).length > 0 || locked;
  const shown = (field: Field) => (touched[field] ? problems[field] : undefined);
  const touch = (field: Field) => setTouched(current => ({ ...current, [field]: true }));

  const catalogProviders = useMemo(() => Object.entries(catalog ?? {})
    .filter(([id]) => !config.providers[id])
    .map(([id, provider]) => ({ label: provider.name ? `${provider.name} (${id})` : id, value: id }))
    .sort((a, b) => a.label.localeCompare(b.label)), [catalog, config.providers]);
  const typeOptions = PROVIDER_TYPE_OPTIONS.filter(option => ADDABLE.includes(option.value));
  const helpUrl = catalog?.[other ? "" : (adding ? name : editKey!)]?.doc;
  const shownName = existing ? displayName(editKey!, existing) : "";
  const using = editKey ? slotsUsing(config, editKey) : [];
  const title = adding ? "Add provider" : hasKey(existing) ? `Edit ${shownName}` : `Add API key for ${shownName}`;

  const pickType = (next: string) => {
    setPickedType(next);
    setName(next === BEDROCK_TYPE && !config.providers[BEDROCK_DEFAULT_NAME] ? BEDROCK_DEFAULT_NAME : "");
    setOtherName(""); setBaseUrl(""); setRegion(""); setTouched({});
  };
  const pickName = (next: string) => {
    setName(next); touch("name");
    if (next === OTHER) { setBaseUrl(""); return; }
    setOtherName("");
    // As on the Settings screen: models.dev's base URL is used only when the provider speaks the chosen protocol.
    const provider = catalog?.[next];
    const adapter = type === "openai-compatible" ? "@ai-sdk/openai-compatible" : "@ai-sdk/anthropic";
    setBaseUrl(provider?.npm === adapter ? provider.api ?? "" : "");
  };
  const submit = () => {
    if (blocked) return;
    onSave(upsertProvider(config, key, entryFromForm(existing, { type, apiKey, baseUrl, region })));
  };

  return <>
    <SolidDialog open={open} onOpenChange={next => { if (!next && !locked) onClose(); }} style={{ width: "520px" }}>
      <SolidDialogHeader><SolidDialogTitle>{title}</SolidDialogTitle></SolidDialogHeader>
      <SolidDialogBody>
        <form className="llm-dialog-form" autoComplete="off" onSubmit={event => { event.preventDefault(); submit(); }}>
          {adding && <div className="llm-field">
            <label className="form-field-label">Provider type</label>
            <SearchableSettingsSelect value={pickedType} options={typeOptions} onChange={pickType} placeholder="Select provider type" />
          </div>}
          {adding && compatible && <div className="llm-field">
            <label className="form-field-label">Provider name</label>
            <SearchableSettingsSelect value={name} options={[...catalogProviders, { label: "Other", value: OTHER }]} onChange={pickName}
              placeholder={catalogLoading ? "Loading providers..." : "Select provider"} disabled={catalogLoading} />
            {other && <div className="llm-other">
              <span>other (</span>
              {/* ":" separates provider and model in agent model keys, and ")" closes the name. */}
              <SolidInput aria-label="Other provider name" placeholder="e.g. Runpod" value={otherName}
                onChange={event => { setOtherName(event.target.value.replace(/[:()]/g, "")); touch("name"); }} />
              <span>)</span>
            </div>}
            {shown("name") && <small className="llm-error">{shown("name")}</small>}
            {catalogError && <small>Could not load providers from models.dev. Choose "Other" to name the provider.</small>}
          </div>}
          {adding && bedrock && <div className="llm-field">
            <label className="form-field-label">Provider name</label>
            <SolidInput aria-label="Provider name" placeholder={BEDROCK_DEFAULT_NAME} value={name} onChange={event => { setName(event.target.value); touch("name"); }} />
            {shown("name") && <small className="llm-error">{shown("name")}</small>}
          </div>}
          {compatible && <div className="llm-field">
            <label className="form-field-label">Base URL</label>
            <SolidInput aria-label="Base URL" placeholder="https://api.example.com/v1" value={baseUrl}
              onChange={event => { setBaseUrl(event.target.value); touch("baseUrl"); }} onBlur={() => touch("baseUrl")} />
            {shown("baseUrl") && <small className="llm-error">{shown("baseUrl")}</small>}
          </div>}
          {bedrock && <div className="llm-field">
            <label className="form-field-label">Region</label>
            <SolidInput aria-label="Region" placeholder="us-west-2" value={region} onChange={event => { setRegion(event.target.value); touch("region"); }} onBlur={() => touch("region")} />
            <small>Use a Bedrock API key below. Models are called through the Bedrock Converse API.</small>
            {shown("region") && <small className="llm-error">{shown("region")}</small>}
          </div>}
          {type && <div className="llm-field">
            <label className="form-field-label">API key</label>
            <SolidPasswordInput aria-label="API key" name="llm-provider-api-key" autoComplete="new-password" spellCheck={false} value={apiKey}
              placeholder={hasKey(existing) ? keyHint(existing!.apiKey) : "Paste the key"}
              onChange={event => { setApiKey(event.target.value); touch("apiKey"); }} onBlur={() => touch("apiKey")} />
            {hasKey(existing) && <small>Leave blank to keep the saved key.</small>}
            {shown("apiKey") && <small className="llm-error">{shown("apiKey")}</small>}
            {helpUrl && <a className="prov-link" href={helpUrl} target="_blank" rel="noreferrer noopener">Provider documentation</a>}
          </div>}
          {!adding && <SolidMessage severity="info">Restart all agents using this provider for changes to take effect.</SolidMessage>}
          <button type="submit" hidden aria-hidden tabIndex={-1} />
        </form>
      </SolidDialogBody>
      <SolidDialogFooter>
        <div className="llm-dialog-footer">
          <div>{!adding && <SolidButton type="button" variant="ghost" disabled={locked} onClick={() => setConfirming(true)}
            style={{ color: "var(--solid-danger-color, #ef4444)" }}>{isBuiltIn(editKey!) ? "Remove key" : "Remove"}</SolidButton>}</div>
          <div className="llm-dialog-buttons">
            <SolidButton type="button" variant="outline" disabled={locked} onClick={onClose}>Cancel</SolidButton>
            <SolidButton type="button" variant="primary" disabled={blocked} loading={locked} onClick={submit}>{adding ? "Add" : "Save"}</SolidButton>
          </div>
        </div>
      </SolidDialogFooter>
    </SolidDialog>
    <SolidConfirmDialog open={confirming} title={isBuiltIn(editKey ?? "") ? "Remove API key?" : "Remove provider?"} confirmLabel="Remove"
      onCancel={() => setConfirming(false)} onConfirm={() => { setConfirming(false); if (editKey) onRemove(editKey); }}
      message={<div className="llm-dialog-form">
        <p>{isBuiltIn(editKey ?? "")
          ? `${shownName} stays in the list, without its saved API key.`
          : `${shownName} and its saved API key are deleted.`}</p>
        {using.length > 0 && <p>It is the {using.map(slot => SLOT_LABELS[slot].toLowerCase()).join(" and the ")} in Default models: it will be cleared, so choose another afterwards.</p>}
        <p>Agents that use its models stop working until you choose another model for them.</p>
      </div>} />
  </>;
}
