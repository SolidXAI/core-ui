import React from "react";
import { Plus, X } from "lucide-react";
import { ProviderInput } from "./ConnectionField";
import { EditorSelect } from "./EditorKit";
import { describeSetting, selectionOptions } from "./toolGroupConfiguration";
import {
  canBeReadOnly, emptyRow, fieldFrom, fieldTypeLabel, FIELD_TYPES, fixedInputOf, keyFromLabel, rowErrors, rowFrom, withoutOption, withoutRow, withOption, withReadOnly, withType,
  type FieldErrors, type FieldRow,
} from "./toolGroupSchema";
import { SHARED_CONNECTION } from "./toolGroupConnections";
import type { ConfigurationField } from "./toolsHubData";
import "./toolsHub.css";

const INPUT_TYPES: Record<string, string> = { int: "number", decimal: "number", email: "email", date: "date", datetime: "datetime-local" };

type CellProps = { row: FieldRow; label: string; error?: string; describedBy?: string; onChange: (row: FieldRow) => void };

/** The options of a dropdown, as chips in the box they are typed in. Enter adds one. */
function OptionsInput({ row, label, error, describedBy, onChange }: CellProps) {
  const [typed, setTyped] = React.useState("");
  const input = React.useRef<HTMLInputElement>(null);
  const options = selectionOptions(row.field);
  const add = () => { if (typed.trim()) onChange(withOption(row, typed)); setTyped(""); };
  return <div className="tool-fields__options" data-invalid={Boolean(error)} onClick={(event) => { if (event.target === event.currentTarget) input.current?.focus(); }}>
    {options.map((option, index) => <span className="tool-fields__chip" key={option.value}><span className="agent-ed__clip" title={option.label}>{option.label}</span>
      <button
        type="button" aria-label={`Remove option ${option.label}`} title="Remove"
        onClick={() => { onChange(withoutOption(row, index)); input.current?.focus(); }}
      >
        <X size={12} />
      </button></span>)}
    <input
      ref={input} value={typed} placeholder={options.length ? "Add another" : "Type an option, press Enter"}
      aria-label={`Options of ${label}. Type one and press Enter.`} aria-invalid={Boolean(error)} aria-describedby={describedBy}
      onChange={(event) => setTyped(event.target.value)}
      // An option somebody typed but did not confirm is not lost when they click Save.
      onBlur={add}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter") { event.preventDefault(); add(); }
        if (event.key === "Backspace" && !typed && options.length) { event.preventDefault(); onChange(withoutOption(row, options.length - 1)); }
      }} />
  </div>;
}

/** The value of a read-only field. */
function FixedValueInput({ row, label, error, describedBy, onChange }: CellProps) {
  const value = fixedInputOf(row);
  const set = (fixedInput: unknown) => onChange({ ...row, fixedInput });
  if (row.field.type === "boolean") {
    return <EditorSelect
      label={`Value of ${label}`} value={value === true ? "on" : "off"}
      options={[{ value: "on", label: "On" }, { value: "off", label: "Off" }]} onChange={(next) => set(next === "on")}
    />;
  }
  return <input
    className="agent-ed__input" type={INPUT_TYPES[row.field.type ?? ""] ?? "text"} step="any" value={String(value ?? "")}
    placeholder="Value" aria-label={`Value of ${label}`} aria-invalid={Boolean(error)} aria-describedby={describedBy}
    onChange={(event) => set(event.target.value)} />;
}

/** Options for a dropdown, the provider for a connection, the value for a read-only field, and otherwise the default if it has one. */
function DetailsCell(props: CellProps) {
  const { field } = props.row;
  if (field.type === "selectionStatic") return <OptionsInput {...props} />;
  if (field.type === SHARED_CONNECTION) {
    return <ProviderInput
      label={props.label} value={field.providerCode ?? ""} invalid={Boolean(props.error)} describedBy={props.describedBy}
      onChange={(providerCode) => props.onChange({ ...props.row, field: { ...field, providerCode } })}
    />;
  }
  if (field.readonly) return <FixedValueInput {...props} />;
  const { text, state } = describeSetting(field, {});
  return <span className="tool-fields__none agent-ed__clip" title={state === "default" ? text : undefined}>{state === "default" ? `Default: ${text}` : "–"}</span>;
}

function FieldLine({
  row, index, errors, autoFocus, onChange, onRemove
}: { row: FieldRow; index: number; errors: FieldErrors; autoFocus: boolean; onChange: (row: FieldRow) => void; onRemove: () => void }) {
  const { field } = row;
  const type = field.type ?? "shortText";
  const label = field.displayName?.trim() || field.name || `field ${index + 1}`;
  const errorId = React.useId();
  const messages = Object.values(errors);
  const describedBy = messages.length ? errorId : undefined;
  const set = (changes: Partial<ConfigurationField>) => onChange({ ...row, field: { ...field, ...changes } });
  return <div className="tool-fields__row">
    <input
      className="agent-ed__input" autoFocus={autoFocus} value={field.displayName ?? ""} placeholder="Field name"
      title={field.name ? `Tools read this as ${field.name}` : undefined} aria-label={`Name of field ${index + 1}`} aria-required
      aria-invalid={Boolean(errors.displayName)} aria-describedby={describedBy}
      onChange={(event) => set({ displayName: event.target.value, ...(row.isNew && { name: keyFromLabel(event.target.value) }) })}
    />
    <EditorSelect label={`Type of ${label}`} value={type} onChange={(next) => onChange(withType(row, next))}
      options={FIELD_TYPES.some((item) => item.value === type) ? FIELD_TYPES : [{ value: type, label: fieldTypeLabel(type) }, ...FIELD_TYPES]} />
    <DetailsCell row={row} label={label} error={errors.options ?? errors.provider ?? errors.fixedValue} describedBy={describedBy} onChange={onChange} />
    <input
      type="checkbox" checked={field.required === true} disabled={field.readonly === true}
      title={field.readonly ? "A read-only field already has its value" : undefined} aria-label={`${label} is required`}
      onChange={(event) => set({ required: event.target.checked || undefined })} />
    <input
      type="checkbox" checked={field.readonly === true} disabled={!field.readonly && !canBeReadOnly(field)}
      title={canBeReadOnly(field) ? undefined : `A ${fieldTypeLabel(type).toLowerCase()} cannot be read only`}
      aria-label={`${label} is read only`}
      onChange={(event) => onChange(withReadOnly(row, event.target.checked))} />
    <button type="button" className="agent-ed__icon-btn" aria-label={`Remove ${label}`} title="Remove field" onClick={onRemove}><X size={14} /></button>
    {messages.length > 0 && <span className="agent-ed__error tool-fields__error" id={errorId} role="alert">{messages.join(" ")}</span>}
  </div>;
}

/**
 * Edits a configuration schema, a JSON list of fields, without showing the JSON: one line for every field.
 * `onChange` gets the whole schema after every change and says whether it can be saved. Attributes it does not know are kept.
 */
export function SchemaFieldsEditor({ initialFields, onChange, showErrors, disabled = false, children }: {
  /** Read once, when the editor opens. */
  initialFields: ConfigurationField[]; onChange: (fields: ConfigurationField[], isValid: boolean) => void;
  /** Turn on after a failed save: marks what is wrong and goes to the first field that needs attention. */
  showErrors: boolean; disabled?: boolean;
  /** Shown under the list, for example what the change affects. */
  children?: React.ReactNode;
}) {
  const [rows, setRows] = React.useState<FieldRow[]>(() => initialFields.map((field) => rowFrom(field)));
  const [addedId, setAddedId] = React.useState<number | null>(null);
  const root = React.useRef<HTMLFieldSetElement>(null);
  const errors = rowErrors(rows);
  const change = (next: FieldRow[]) => { setRows(next); onChange(next.map(fieldFrom), !rowErrors(next).size); };
  const add = () => { const row = emptyRow(); setAddedId(row.id); change([...rows, row]); };
  React.useEffect(() => {
    if (showErrors) root.current?.querySelector<HTMLElement>('input[aria-invalid="true"]')?.focus();
  }, [showErrors]);

  return <fieldset className="tool-fields" disabled={disabled} aria-label="Fields" ref={root}>
    <div className="tool-fields__table">
      <div className="tool-fields__row tool-fields__head" aria-hidden="true"><span>Name</span><span>Type</span><span>Options or value</span><span>Required</span><span>Read only</span><span /></div>
      {rows.map((row, index) => <FieldLine key={row.id} row={row} index={index} errors={showErrors ? errors.get(row.id) ?? {} : {}} autoFocus={row.id === addedId}
        onChange={(next) => change(rows.map((item) => item.id === row.id ? next : item))} onRemove={() => change(withoutRow(rows, row))} />)}
      {!rows.length && <p className="agent-hub__hint tool-fields__empty">No fields yet. Add one if these tools need a URL, an account or a secret.</p>}
    </div>
    <button type="button" className="agent-hub__btn agent-hub__btn--sm tool-fields__add" onClick={add}><Plus size={13} aria-hidden="true" />Add field</button>
    {children}
  </fieldset>;
}
