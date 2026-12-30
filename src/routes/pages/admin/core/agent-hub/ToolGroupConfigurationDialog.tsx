import React from "react";
import { useDispatch } from "react-redux";
import { solidPatch } from "../../../../../http/solidHttp";
import { showToast } from "../../../../../redux/features/toastSlice";
import { errorMessage } from "../AgentToolActivationDialog";
import { ConnectionField } from "./ConnectionField";
import { EditorSwitch } from "./AgentEditorParts";
import { EditorModal, EditorSelect, Spinner } from "./EditorKit";
import { savePastedSecrets, SecretField, secretApi } from "./SecretField";
import { SHARED_CONNECTION } from "./toolGroupConnections";
import { draftFrom, readDraft, selectionOptions } from "./toolGroupConfiguration";
import { configurationFields, configurationValues, groupLabel, groupSetup, recordFrom, type ConfigurationField, type ToolGroupRecord } from "./toolsHubData";
import "./toolsHub.css";

const INPUT_TYPES: Record<string, string> = { int: "number", decimal: "number", email: "email", date: "date", datetime: "datetime-local" };

/** Whether the group's required settings are filled in. A group without settings has no chip. */
export function SetupPill({ group }: { group: ToolGroupRecord }) {
  const setup = groupSetup(group);
  if (setup === "none") return null;
  return <span className={`agent-hub__pill ${setup === "configured" ? "agent-hub__pill--ok" : "agent-ed__pill--warn"}`}>{setup === "configured" ? "Configured" : "Needs setup"}</span>;
}

type SettingProps = { group: ToolGroupRecord; field: ConfigurationField; value: unknown; error?: string; disabled: boolean; onChange: (value: unknown) => void };

/** One setting. The input follows the setting's type; an unknown type gets a text input. */
function Setting({ group, field, value, error, disabled, onChange }: SettingProps) {
  const id = React.useId();
  const label = field.displayName || field.name;
  const locked = disabled || Boolean(field.readonly);
  if (field.type === "secret") return <SecretField group={group} field={field} value={value} error={error} disabled={locked} onChange={onChange} />;
  if (field.type === SHARED_CONNECTION) return <ConnectionField field={field} value={String(value ?? "")} error={error} disabled={locked} onChange={onChange} />;

  // Help only shows in an empty box, so the form stays quiet.
  const placeholder = field.placeholder || field.description;
  if (field.type === "boolean" || (field.type === "selectionStatic" && field.isMultiSelect)) {
    const chosen = Array.isArray(value) ? value.map(String) : [];
    return <div className="agent-ed__field" role="group" aria-label={label}>
      <span className="agent-ed__label">{label}{field.required && <b aria-hidden="true"> *</b>}</span>
      {field.type === "boolean" ? <EditorSwitch checked={value === true} label={label} disabled={locked} onChange={onChange} />
        : selectionOptions(field).map((option) => <label className="tool-config__option" key={option.value}>
          <input type="checkbox" checked={chosen.includes(option.value)} disabled={locked}
            onChange={(event) => onChange(event.target.checked ? [...chosen, option.value] : chosen.filter((item) => item !== option.value))} />{option.label}</label>)}
      {error && <span className="agent-ed__error" role="alert">{error}</span>}
    </div>;
  }

  const shared = { id, className: "agent-ed__input", value: String(value ?? ""), disabled: locked, "aria-invalid": Boolean(error) };
  const input = field.type === "selectionStatic" ? <EditorSelect id={id} label={label} value={shared.value} disabled={locked} invalid={Boolean(error)} onChange={onChange}
      options={[{ value: "", label: "Choose" }, ...selectionOptions(field)]} />
    : field.type === "longText" || field.type === "json" ? <textarea {...shared} className={`agent-ed__input${field.type === "json" ? " agent-ed__input--mono" : ""}`} rows={field.type === "json" ? 5 : 3}
      placeholder={placeholder} spellCheck={field.type !== "json"} onChange={(event) => onChange(event.target.value)} />
    : <input
      {...shared} type={INPUT_TYPES[field.type ?? ""] ?? "text"} step={field.type === "int" ? 1 : "any"} min={field.min}
      max={field.max} placeholder={placeholder} onChange={(event) => onChange(event.target.value)}
    />;
  return <div className="agent-ed__field">
    <label className="agent-ed__label" htmlFor={id}>{label}{field.required && <b aria-hidden="true"> *</b>}</label>
    {input}
    {error && <span className="agent-ed__error" role="alert">{error}</span>}
  </div>;
}

/** Fills in the settings a tool group asks for. Every agent that uses the group shares them. */
export function ToolGroupConfigurationDialog({ group, onClose, onSaved, onApply }: {
  group: ToolGroupRecord; onClose: () => void; onSaved?: () => void;
  /** For a group that does not exist yet: takes the values instead of saving them. */
  onApply?: (values: Record<string, unknown>) => void;
}) {
  const dispatch = useDispatch();
  const formId = React.useId();
  const formRef = React.useRef<HTMLFormElement>(null);
  // The form keeps the settings it opened with, even if the group is loaded again behind it.
  const [{ fields, saved }] = React.useState(() => ({ fields: configurationFields(group), saved: configurationValues(group) }));
  const [draft, setDraft] = React.useState(() => draftFrom(fields, saved));
  const [showErrors, setShowErrors] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const { shown, values, errors } = readDraft(fields, draft, saved);

  const save = async () => {
    if (saving) return;
    if (Object.keys(errors).length) {
      setShowErrors(true);
      window.setTimeout(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    setSaving(true);
    try {
      const stored = await savePastedSecrets(group, shown, values, (name, reference) => {
        setDraft((current) => ({ ...current, [name]: reference }));
        dispatch(secretApi.util.invalidateTags([{ type: "secret", id: "LIST" }]));
      });
      if (onApply) { onApply(stored); onClose(); return; }
      const updated = recordFrom(await solidPatch(`/agent-tool-group/${group.id}`, { configurationValues: JSON.stringify(stored) }));
      dispatch(showToast(updated?.configured === false
        ? { severity: "warn", summary: "Saved, but not set up yet", detail: "A chosen secret is missing or not active, or the provider of a connection is switched off. Check it, then save the configuration again." }
        : { severity: "success", summary: "Configuration saved", detail: "Restart running agents that use these tools to apply it." }));
      onSaved?.();
      onClose();
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Configuration not saved", detail: errorMessage(error) }));
      setSaving(false);
    }
  };

  return <EditorModal open title={`Configure ${groupLabel(group)}`} width="32rem" onClose={() => { if (!saving) onClose(); }}
    footer={<><button type="button" className="agent-hub__btn agent-hub__btn--ghost" disabled={saving} onClick={onClose}>Cancel</button>
      <button type="submit" form={formId} className="agent-hub__btn agent-hub__btn--primary" disabled={saving} aria-busy={saving}>{saving && <Spinner />}Save configuration</button></>}>
    <form id={formId} ref={formRef} className="tool-config__form" noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="agent-ed__modal-fields tool-config__fields">
        {shown.map((field) => <Setting key={field.name} group={group} field={field} value={draft[field.name]} error={showErrors ? errors[field.name] : undefined} disabled={saving}
          onChange={(value) => setDraft((current) => ({ ...current, [field.name]: value }))} />)}
      </div>
    </form>
  </EditorModal>;
}
