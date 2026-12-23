import React from "react";
import { ArrowDown, ArrowUp, Plus, SlidersHorizontal, Trash2, X } from "lucide-react";
import { EditorField, EditorSwitch } from "./AgentEditorParts";
import { EditorSelect, EmptyState } from "./EditorKit";
import { draftFrom, readDraft } from "./toolGroupConfiguration";
import { Setting } from "./ToolGroupConfigurationDialog";
import {
  defaultInputOf, emptyRow, fieldFrom, fieldTypeLabel, FIELD_TYPES, keyFromLabel, newChoice, rowErrors, rowFrom, withoutRow, withType, type Choice, type FieldErrors, type FieldRow,
} from "./toolGroupSchema";
import type { ConfigurationField } from "./toolsHubData";
import "./toolsHub.css";


/** The form as people will see it. It can be tried out; nothing typed here is saved. */
function Preview({ fields }: { fields: ConfigurationField[] }) {
  const [typed, setTyped] = React.useState<Record<string, unknown>>({});
  // A field that changes its type starts over.
  const typedKey = (field: ConfigurationField) => `${field.name}:${field.type}:${Boolean(field.isMultiSelect)}`;
  const draft = { ...draftFrom(fields, {}), ...Object.fromEntries(fields.filter((field) => typedKey(field) in typed).map((field) => [field.name, typed[typedKey(field)]])) };
  const { shown } = readDraft(fields, draft, {});
  return <aside className="tool-fields__preview" aria-label="Preview">
    <span className="agent-hub__label">Preview</span>
    {shown.length ? <div className="tool-fields__form">{shown.map((field) => <Setting key={typedKey(field)} field={field} value={draft[field.name]} disabled={false} onChange={(value) => setTyped((current) => ({ ...current, [typedKey(field)]: value }))} />)}</div>
      : <p className="agent-hub__hint">The form shows up here as you add fields.</p>}
  </aside>;
}

/** The choices of a field: what people see, and what tools get for it. */
function Choices({ row, error, onChange }: { row: FieldRow; error?: string; onChange: (choices: Choice[]) => void }) {
  const { choices } = row;
  const update = (id: number, changes: Partial<Choice>) => onChange(choices.map((choice) => choice.id === id ? { ...choice, ...changes } : choice));
  // Until somebody types a value of its own, a new choice takes it from its label.
  const setLabel = (choice: Choice, label: string) => update(choice.id, { label, ...(choice.isNew && choice.value === keyFromLabel(choice.label) && { value: keyFromLabel(label) }) });
  return <div className="agent-ed__field" role="group" aria-label="Choices">
    <span className="agent-ed__label">Choices<b aria-hidden="true"> *</b></span>
    <div className="tool-fields__choices">
      <div className="tool-fields__choice" aria-hidden="true"><span className="agent-hub__hint">People see</span><span className="agent-hub__hint">Tools get</span></div>
      {choices.map((choice, index) => <div className="tool-fields__choice" key={choice.id}>
        <input className="agent-ed__input" value={choice.label} placeholder={index ? "OAuth" : "Basic"} aria-label={`Choice ${index + 1}, what people see`} aria-invalid={Boolean(error)} onChange={(event) => setLabel(choice, event.target.value)} />
        <input className="agent-ed__input agent-ed__input--mono" value={choice.value} placeholder={index ? "oauth" : "basic"} spellCheck={false} aria-label={`Choice ${index + 1}, what tools get`} aria-invalid={Boolean(error)} onChange={(event) => update(choice.id, { value: event.target.value })} />
        <button type="button" className="agent-ed__icon-btn" aria-label={`Remove choice ${index + 1}`} title="Remove choice" onClick={() => onChange(choices.filter((item) => item.id !== choice.id))}><X size={14} /></button></div>)}
      <button type="button" className="agent-ed__link tool-fields__add" onClick={() => onChange([...choices, newChoice()])}>Add choice</button>
    </div>
    {error && <span className="agent-ed__error" role="alert">{error}</span>}
  </div>;
}

function FieldForm({ row, errors, onChange, onRemove }: { row: FieldRow; errors: FieldErrors; onChange: (row: FieldRow) => void; onRemove: () => void }) {
  const { field } = row;
  const type = field.type ?? "shortText";
  const set = (changes: Partial<ConfigurationField>) => onChange({ ...row, field: { ...field, ...changes } });
  const setLabel = (displayName: string) => set({ displayName, ...(row.isNew && { name: keyFromLabel(displayName) }) });
  const saved = fieldFrom(row);
  return <div className="tool-fields__edit">
    <div className="agent-ed__grid">
      <EditorField label="Name" required error={errors.displayName}><input className="agent-ed__input" autoFocus={row.isNew && !field.displayName} value={field.displayName ?? ""} placeholder="API token" aria-invalid={Boolean(errors.displayName)} onChange={(event) => setLabel(event.target.value)} /></EditorField>
      <EditorField label="Type" hint={type === "secret" ? "People pick one of the saved Secrets." : undefined}><EditorSelect label="Type" value={type} onChange={(next) => onChange(withType(row, next))}
        options={FIELD_TYPES.some((item) => item.value === type) ? FIELD_TYPES : [{ value: type, label: fieldTypeLabel(type) }, ...FIELD_TYPES]} /></EditorField>
    </div>
    {type === "selectionStatic" && <Choices row={row} error={errors.choices} onChange={(choices) => onChange({ ...row, choices })} />}
    <EditorField label="Help text"><input className="agent-ed__input" value={field.description ?? ""} placeholder="Where to find this value" onChange={(event) => set({ description: event.target.value || undefined })} /></EditorField>
    {type !== "secret" && <Setting field={{ ...saved, displayName: "Default", description: undefined, placeholder: "None", required: false, readonly: false }} value={defaultInputOf(row)} error={errors.defaultValue} disabled={false} onChange={(defaultInput) => onChange({ ...row, defaultInput })} />}
    <div className="tool-fields__switches">
      <span className="agent-hub__row"><EditorSwitch checked={field.required === true} label="Required" onChange={(required) => set({ required: required || undefined })} /><span className="agent-hub__hint" aria-hidden="true">Required</span></span>
      {type === "selectionStatic" && <span className="agent-hub__row"><EditorSwitch checked={field.isMultiSelect === true} label="Allow several choices" onChange={(several) => onChange({ ...row, defaultInput: undefined, field: { ...field, isMultiSelect: several || undefined, defaultValue: undefined } })} /><span className="agent-hub__hint" aria-hidden="true">Allow several choices</span></span>}
    </div>
    <div className="tool-fields__foot">
      <button type="button" className="agent-hub__btn agent-hub__btn--danger agent-hub__btn--sm" onClick={onRemove}><Trash2 size={13} aria-hidden="true" />Remove field</button>
    </div>
  </div>;
}

/**
 * Edits a configuration schema, a JSON list of fields, without showing the JSON: the fields on the left, the resulting form on the right.
 * `onChange` gets the whole schema after every change and says whether it can be saved. Attributes it does not know are kept.
 */
export function SchemaFieldsEditor({ initialFields, onChange, showErrors, disabled = false, children }: {
  /** Read once, when the editor opens. */
  initialFields: ConfigurationField[]; onChange: (fields: ConfigurationField[], isValid: boolean) => void;
  /** Turn on after a failed save: marks what is wrong and opens the first field that needs attention. */
  showErrors: boolean; disabled?: boolean;
  /** Shown under the list, for example what the change affects. */
  children?: React.ReactNode;
}) {
  const [rows, setRows] = React.useState<FieldRow[]>(() => initialFields.map((field) => rowFrom(field)));
  const [openId, setOpenId] = React.useState<number | null>(null);
  const fields = rows.map(fieldFrom);
  const errors = rowErrors(rows);
  const change = (next: FieldRow[]) => { setRows(next); onChange(next.map(fieldFrom), !rowErrors(next).size); };
  const add = () => { const row = emptyRow(); change([...rows, row]); setOpenId(row.id); };
  const move = (index: number, by: number) => { const next = [...rows]; [next[index], next[index + by]] = [next[index + by], next[index]]; change(next); };
  React.useEffect(() => {
    const firstWrong = showErrors && rows.find((row) => errors.has(row.id));
    if (firstWrong) setOpenId(firstWrong.id);
  }, [showErrors]);

  return <div className="tool-fields">
    <fieldset className="tool-fields__list" disabled={disabled} aria-label="Fields">
      {rows.length ? rows.map((row, index) => {
        const isOpen = openId === row.id;
        const label = row.field.displayName?.trim() || row.field.name || "New field";
        const hasError = showErrors && errors.has(row.id);
        return <div className={`tool-fields__row${isOpen ? " is-open" : ""}`} key={row.id}>
          <div className="tool-fields__row-head">
            <button type="button" className="tool-fields__toggle" aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : row.id)}>
              <span className="agent-ed__row-copy"><span className="agent-ed__clip">{label}{row.field.required && <b aria-label="required"> *</b>}</span><span className="agent-ed__mono-name agent-ed__clip">{row.field.name}</span></span>
              {hasError ? <span className="agent-ed__error">Needs attention</span> : <span className="agent-hub__tag">{fieldTypeLabel(row.field.type)}</span>}
            </button>
            <button type="button" className="agent-ed__icon-btn" aria-label={`Move ${label} up`} title="Move up" disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={14} /></button>
            <button type="button" className="agent-ed__icon-btn" aria-label={`Move ${label} down`} title="Move down" disabled={index === rows.length - 1} onClick={() => move(index, 1)}><ArrowDown size={14} /></button>
          </div>
          {isOpen && <FieldForm row={row} errors={showErrors ? errors.get(row.id) ?? {} : {}} onChange={(next) => change(rows.map((item) => item.id === row.id ? next : item))}
            onRemove={() => { change(withoutRow(rows, row)); setOpenId(null); }} />}
        </div>;
      }) : <EmptyState icon={<SlidersHorizontal size={20} />} title="No fields">These tools need no configuration.</EmptyState>}
      <button type="button" className="agent-hub__btn agent-hub__btn--sm tool-fields__add" onClick={add}><Plus size={13} aria-hidden="true" />Add field</button>
      {children}
    </fieldset>
    <Preview fields={fields.filter((field, index) => field.name && fields.findIndex((other) => other.name === field.name) === index)} />
  </div>;
}
