import React from "react";
import { useDispatch } from "react-redux";
import { solidPatch } from "../../../../../http/solidHttp";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { showToast } from "../../../../../redux/features/toastSlice";
import { errorMessage } from "../AgentToolActivationDialog";
import { EditorField, EditorSwitch } from "./AgentEditorParts";
import { EditorModal, EditorSelect, Spinner } from "./EditorKit";
import { draftFrom, readDraft, selectionOptions } from "./toolGroupConfiguration";
import { configurationFields, configurationValues, groupLabel, groupSetup, SECRETS_LIST_PATH, type ConfigurationField, type ToolGroupRecord } from "./toolsHubData";
import "./toolsHub.css";

const secretApi = createSolidEntityApi("secret");
const SECRETS_QUERY = "offset=0&limit=1000&fields[0]=id&fields[1]=key&fields[2]=displayName";
const INPUT_TYPES: Record<string, string> = { int: "number", decimal: "number", email: "email", date: "date", datetime: "datetime-local" };

/** Whether the group's required settings are filled in. A group without settings has no chip. */
export function SetupPill({ group }: { group: ToolGroupRecord }) {
  const setup = groupSetup(group);
  if (setup === "none") return null;
  return <span className={`agent-hub__pill ${setup === "configured" ? "agent-hub__pill--ok" : "agent-ed__pill--warn"}`}>{setup === "configured" ? "Configured" : "Needs setup"}</span>;
}

type SecretOption = { id: number; key: string; displayName?: string };
type SettingProps = { field: ConfigurationField; value: unknown; error?: string; disabled: boolean; onChange: (value: unknown) => void };

function SecretSelect({ label, value, error, disabled, onChange }: Omit<SettingProps, "field"> & { label: string }) {
  const secrets = secretApi.useGetSolidEntitiesQuery(SECRETS_QUERY, { refetchOnMountOrArgChange: true });
  const options = (secrets.data?.records ?? []) as SecretOption[];
  // A secret added in another tab shows up when the user comes back.
  const { refetch } = secrets;
  React.useEffect(() => {
    const refresh = () => { void refetch(); };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refetch]);
  const selected = String(value ?? "");
  const known = !selected || options.some((secret) => `$${secret.key}` === selected);
  return <>
    <EditorSelect label={label} value={selected} disabled={disabled} invalid={Boolean(error)} onChange={onChange} options={[
      { value: "", label: secrets.isLoading ? "Loading secrets…" : options.length ? "Choose a secret" : "No secrets yet" },
      ...(known ? [] : [{ value: selected, label: `${selected.slice(1)}${secrets.data ? " (not found)" : ""}` }]),
      ...options.map((secret) => ({ value: `$${secret.key}`, label: secret.displayName?.trim() && secret.displayName !== secret.key ? `${secret.displayName} (${secret.key})` : secret.key })),
    ]} />
    {secrets.isError && <span className="agent-ed__error" role="alert">Secrets could not be loaded.</span>}
  </>;
}

/** One setting. The input follows the setting's type; an unknown type gets a text input. */
export function Setting({ field, value, error, disabled, onChange }: SettingProps) {
  const label = field.displayName || field.name;
  const locked = disabled || Boolean(field.readonly);

  if (field.type === "boolean" || (field.type === "selectionStatic" && field.isMultiSelect)) {
    const chosen = Array.isArray(value) ? value.map(String) : [];
    return <div className="agent-ed__field" role="group" aria-label={label}>
      <span className="agent-ed__label">{label}{field.required && <b aria-hidden="true"> *</b>}</span>
      {field.type === "boolean" ? <EditorSwitch checked={value === true} label={label} disabled={locked} onChange={onChange} />
        : selectionOptions(field).map((option) => <label className="tool-config__option" key={option.value}>
          <input type="checkbox" checked={chosen.includes(option.value)} disabled={locked}
            onChange={(event) => onChange(event.target.checked ? [...chosen, option.value] : chosen.filter((item) => item !== option.value))} />{option.label}</label>)}
      {field.description && <span className="agent-hub__hint">{field.description}</span>}
      {error && <span className="agent-ed__error" role="alert">{error}</span>}
    </div>;
  }

  const shared = { className: "agent-ed__input", value: String(value ?? ""), disabled: locked, "aria-invalid": Boolean(error) };
  const input = field.type === "secret" ? <SecretSelect label={label} value={value} error={error} disabled={locked} onChange={onChange} />
    : field.type === "selectionStatic" ? <EditorSelect label={label} value={shared.value} disabled={locked} invalid={Boolean(error)} onChange={onChange}
      options={[{ value: "", label: "Choose" }, ...selectionOptions(field)]} />
    : field.type === "longText" || field.type === "json" ? <textarea {...shared} className={`agent-ed__input${field.type === "json" ? " agent-ed__input--mono" : ""}`} rows={field.type === "json" ? 5 : 3}
      placeholder={field.placeholder} spellCheck={field.type !== "json"} onChange={(event) => onChange(event.target.value)} />
    : <input {...shared} type={INPUT_TYPES[field.type ?? ""] ?? "text"} step={field.type === "int" ? 1 : "any"} min={field.min} max={field.max} placeholder={field.placeholder} onChange={(event) => onChange(event.target.value)} />;
  return <EditorField label={label} required={field.required} hint={field.description} error={error}>{input}</EditorField>;
}

/** Fills in the settings a tool group asks for. Every agent that uses the group shares them. */
export function ToolGroupConfigurationDialog({ group, onClose, onSaved }: { group: ToolGroupRecord; onClose: () => void; onSaved: () => void }) {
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
      await solidPatch(`/agent-tool-group/${group.id}`, { configurationValues: JSON.stringify(values) });
      dispatch(showToast({ severity: "success", summary: "Configuration saved", detail: "Restart running agents that use these tools to apply it." }));
      onSaved();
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
      <p className="agent-ed__modal-text">Every agent that uses this group shares these settings.</p>
      <div className="agent-ed__modal-fields">
        {shown.map((field) => <Setting key={field.name} field={field} value={draft[field.name]} error={showErrors ? errors[field.name] : undefined} disabled={saving}
          onChange={(value) => setDraft((current) => ({ ...current, [field.name]: value }))} />)}
      </div>
      {shown.some((field) => field.type === "secret") && <p className="agent-hub__hint tool-config__note">Secret missing from the list? Add it in <a className="agent-ed__link" href={SECRETS_LIST_PATH} target="_blank" rel="noopener noreferrer">Secrets</a>. Each agent also needs the secret linked to it.</p>}
    </form>
  </EditorModal>;
}
