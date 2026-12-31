/** Pure helpers behind the editor for a tool group's configuration fields. */
import { readInput, selectionOptions, toInput } from "./toolGroupConfiguration";
import { isBlank, type ConfigurationField } from "./toolsHubData";
import { SHARED_CONNECTION } from "./toolGroupConnections";

/** The types offered for a field. */
export const FIELD_TYPES: { value: string; label: string }[] = [
  { value: "shortText", label: "Text" }, { value: "decimal", label: "Number" }, { value: "boolean", label: "On or off" },
  { value: "selectionStatic", label: "Dropdown" }, { value: "secret", label: "Secret" },
  { value: SHARED_CONNECTION, label: "Connection" },
];
/** Types a field can already have, for example when an agent made it. It keeps its type until somebody picks another. */
const OTHER_TYPES: Record<string, string> = { longText: "Long text", email: "Email", int: "Whole number", date: "Date", datetime: "Date and time", json: "JSON" };
export const fieldTypeLabel = (type = "shortText") => FIELD_TYPES.find((item) => item.value === type)?.label ?? OTHER_TYPES[type] ?? type;

/** A field while it is edited. `fixedInput` holds what was typed as its read-only value, once somebody changes it. */
export type FieldRow = { id: number; field: ConfigurationField; fixedInput?: unknown; isNew: boolean };
export type FieldErrors = Partial<Record<"displayName" | "options" | "provider" | "fixedValue", string>>;

let nextId = 1;
export const rowFrom = (field: ConfigurationField, isNew = false): FieldRow => ({ id: nextId++, field, isNew });
export const emptyRow = () => rowFrom({ name: "", displayName: "", type: "shortText", required: true }, true);

/** The key tools read a setting by, made from its name when it is added: "API token" becomes "apiToken". It then stays, as tools rely on it. */
export const keyFromLabel = (label: string) => (label.match(/[A-Za-z0-9]+/g) ?? [])
  .map((word, index) => index ? word[0].toUpperCase() + word.slice(1).toLowerCase() : word.toLowerCase()).join("").replace(/^\d+/, "");

/** Another type needs other rules, so those of the old type go. */
export function withType(row: FieldRow, type: string): FieldRow {
  const { defaultValue, selectionStaticValues, isMultiSelect, min, max, placeholder, regexPattern, regexPatternNotMatchingErrorMsg, readonly, providerCode, ...field } = row.field;
  return { id: row.id, isNew: row.isNew, field: { ...field, type } };
}

/** A secret or a connection is always chosen with the values, and a dropdown with a fixed choice is a text. */
export const canBeReadOnly = (field: ConfigurationField) => !["secret", "selectionStatic", SHARED_CONNECTION].includes(field.type ?? "shortText");
/** People cannot fill in a read-only field, so it is never required. */
export function withReadOnly(row: FieldRow, readonly: boolean): FieldRow {
  const field = { ...row.field, readonly: readonly || undefined, ...(readonly && { required: undefined }) };
  // A switch always has a value, so what it shows is what is saved.
  return { ...row, field, ...(readonly && field.type === "boolean" && isBlank(field.defaultValue) && { fixedInput: false }) };
}

/** Adds what was typed as an option. Tools get the same text; only a colon is left out, as it separates value and label in the schema. */
export function withOption(row: FieldRow, typed: string): FieldRow {
  const label = typed.trim();
  const value = label.replace(/:/g, "").trim();
  const isTaken = selectionOptions(row.field).some((option) => option.value === value || option.label.toLowerCase() === label.toLowerCase());
  if (!value || isTaken) return row;
  return { ...row, field: { ...row.field, selectionStaticValues: [...(row.field.selectionStaticValues ?? []), value === label ? value : `${value}:${label}`] } };
}

/** Removes an option, also from the default. */
export function withoutOption(row: FieldRow, index: number): FieldRow {
  const removed = selectionOptions(row.field)[index]?.value;
  const { defaultValue, ...field } = row.field;
  const left = Array.isArray(defaultValue) ? defaultValue.filter((value) => String(value) !== removed) : String(defaultValue) === removed ? undefined : defaultValue;
  const hasDefault = !isBlank(left) && !(Array.isArray(left) && !left.length);
  return { ...row, field: { ...field, ...(hasDefault && { defaultValue: left }), selectionStaticValues: (field.selectionStaticValues ?? []).filter((_, i) => i !== index) } };
}

/** The rules a fixed value must follow. The format is only checked on what people fill in. */
const fixedRules = (field: ConfigurationField): ConfigurationField => ({ ...field, regexPattern: undefined });
/** What the input for the read-only value shows. */
export const fixedInputOf = (row: FieldRow) => row.fixedInput !== undefined ? row.fixedInput : toInput(row.field, row.field.defaultValue);

/** The field a row stands for, as it is saved. */
export function fieldFrom(row: FieldRow): ConfigurationField {
  const { defaultValue, ...rest } = row.field;
  const field: ConfigurationField = { ...rest, name: rest.name.trim(), displayName: rest.displayName?.trim() };
  const value = field.readonly && row.fixedInput !== undefined ? readInput(fixedRules(field), row.fixedInput).value : defaultValue;
  if (!isBlank(value)) field.defaultValue = value;
  return field;
}

/** What stops the fields from being saved, by row id. */
export function rowErrors(rows: FieldRow[]): Map<number, FieldErrors> {
  const fields = rows.map(fieldFrom);
  const result = new Map<number, FieldErrors>();
  rows.forEach((row, index) => {
    const field = fields[index];
    const errors: FieldErrors = {};
    const isTaken = fields.some((other, i) => i !== index && (other.name === field.name || other.displayName?.toLowerCase() === field.displayName?.toLowerCase()));
    if (!field.displayName) errors.displayName = "Give the field a name.";
    else if (!field.name) errors.displayName = "Use at least one letter from A to Z in the name.";
    else if (isTaken) errors.displayName = "Another field already has this name.";
    if (field.type === "selectionStatic" && !selectionOptions(field).length) errors.options = "Add at least one option. Type it and press Enter.";
    if (field.type === SHARED_CONNECTION && !field.providerCode?.trim()) errors.provider = "Choose which provider the connection is for.";
    if (field.readonly && canBeReadOnly(field)) {
      const problem = row.fixedInput === undefined ? undefined : readInput(fixedRules(field), row.fixedInput).error;
      if (problem) errors.fixedValue = problem;
      else if (isBlank(field.defaultValue)) errors.fixedValue = "Set the value. People cannot fill in a read-only field.";
    }
    if (Object.keys(errors).length) result.set(row.id, errors);
  });
  return result;
}

/** The rows without one of them. A field that was only shown for some value of it is then always shown. */
export const withoutRow = (rows: FieldRow[], removed: FieldRow): FieldRow[] => rows.filter((row) => row.id !== removed.id).map((row) => {
  if (!row.field.visibleWhen || !(removed.field.name in row.field.visibleWhen)) return row;
  const { [removed.field.name]: gone, ...visibleWhen } = row.field.visibleWhen;
  return { ...row, field: { ...row.field, visibleWhen: Object.keys(visibleWhen).length ? visibleWhen : undefined } };
});
