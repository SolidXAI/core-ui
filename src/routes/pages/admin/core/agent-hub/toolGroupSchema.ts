/** Pure helpers behind the editor for a tool group's configuration fields. */
import { readInput, selectionOptions, toInput } from "./toolGroupConfiguration";
import { isBlank, type ConfigurationField } from "./toolsHubData";

/** The types offered for a field. */
export const FIELD_TYPES: { value: string; label: string }[] = [
  { value: "shortText", label: "Text" }, { value: "decimal", label: "Number" }, { value: "boolean", label: "On or off" },
  { value: "selectionStatic", label: "Choice" }, { value: "secret", label: "Secret" },
];
/** Types a field can already have, for example when an agent made it. It keeps its type until somebody picks another. */
const OTHER_TYPES: Record<string, string> = { longText: "Long text", email: "Email", int: "Whole number", date: "Date", datetime: "Date and time", json: "JSON" };
export const fieldTypeLabel = (type = "shortText") => FIELD_TYPES.find((item) => item.value === type)?.label ?? OTHER_TYPES[type] ?? type;

/** One choice of a `selectionStatic` field. */
export type Choice = { id: number; value: string; label: string; isNew: boolean };
/** A field while it is edited. `defaultInput` holds what was typed as the default, once somebody changes it. */
export type FieldRow = { id: number; field: ConfigurationField; defaultInput?: unknown; choices: Choice[]; isNew: boolean };
export type FieldErrors = Partial<Record<"displayName" | "choices" | "defaultValue", string>>;

let nextId = 1;
export const newChoice = (): Choice => ({ id: nextId++, value: "", label: "", isNew: true });
export const rowFrom = (field: ConfigurationField, isNew = false): FieldRow => ({
  id: nextId++, field, isNew, choices: selectionOptions(field).map((option) => ({ ...option, id: nextId++, isNew: false })),
});
export const emptyRow = () => rowFrom({ name: "", displayName: "", type: "shortText" }, true);

/** The key tools read a setting by, made from its name when it is added: "API token" becomes "apiToken". It then stays, as tools rely on it. */
export const keyFromLabel = (label: string) => (label.match(/[A-Za-z0-9]+/g) ?? [])
  .map((word, index) => index ? word[0].toUpperCase() + word.slice(1).toLowerCase() : word.toLowerCase()).join("").replace(/^\d+/, "");

/** Another type needs other rules, so those of the old type go. */
export function withType(row: FieldRow, type: string): FieldRow {
  const { defaultValue, selectionStaticValues, isMultiSelect, min, max, placeholder, regexPattern, regexPatternNotMatchingErrorMsg, ...field } = row.field;
  return { id: row.id, isNew: row.isNew, field: { ...field, type }, choices: type === "selectionStatic" ? [newChoice(), newChoice()] : [] };
}

/** The rules a default must follow. The format is only checked on what people fill in. */
const defaultRules = (field: ConfigurationField): ConfigurationField => ({ ...field, regexPattern: undefined });
/** What the input for the default shows. */
export const defaultInputOf = (row: FieldRow) => row.defaultInput !== undefined ? row.defaultInput : toInput(row.field, row.field.defaultValue);

/** The field a row stands for, as it is saved. */
export function fieldFrom(row: FieldRow): ConfigurationField {
  const { defaultValue, selectionStaticValues, ...rest } = row.field;
  const field: ConfigurationField = { ...rest, name: rest.name.trim(), displayName: rest.displayName?.trim() };
  if (field.type === "selectionStatic") {
    field.selectionStaticValues = row.choices.map(({ value, label }) => ({ value: value.trim(), label: label.trim() })).filter(({ value, label }) => value || label)
      .map(({ value, label }) => !label || label === value ? value : `${value}:${label}`);
  }
  const value = row.defaultInput === undefined ? defaultValue : readInput(defaultRules(field), row.defaultInput).value;
  // A switch that is off is the same as no default.
  const isUnchangedOff = value === false && defaultValue === undefined;
  if (!isBlank(value) && !isUnchangedOff && field.type !== "secret") field.defaultValue = value;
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
    else if (!field.name) errors.displayName = "Use at least one letter from A to Z.";
    else if (isTaken) errors.displayName = "Another field already has this name.";
    if (field.type === "selectionStatic") {
      const used = row.choices.filter((choice) => choice.value.trim() || choice.label.trim());
      const values = used.map((choice) => choice.value.trim());
      if (!used.length) errors.choices = "Add at least one choice.";
      else if (values.some((value) => !value)) errors.choices = "Give every choice a value.";
      else if (values.some((value) => value.includes(":"))) errors.choices = "A value cannot contain a colon.";
      else if (new Set(values).size !== values.length) errors.choices = "Two choices have the same value.";
      else if (![field.defaultValue ?? []].flat().every((value) => values.includes(String(value)))) errors.defaultValue = "The default is no longer one of the choices.";
    } else if (row.defaultInput !== undefined) {
      const { error } = readInput(defaultRules(field), row.defaultInput);
      if (error) errors.defaultValue = error;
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
