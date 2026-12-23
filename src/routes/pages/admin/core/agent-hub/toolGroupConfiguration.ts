/** Pure helpers behind the tool group configuration form. */
import { isBlank, isFieldVisible, type ConfigurationField } from "./toolsHubData";

/** What the inputs hold: text for most types, a boolean for a switch, a list for several choices. */
export type ConfigurationDraft = Record<string, unknown>;

/** The choices of a `selectionStatic` setting, written as "value:Label". */
export const selectionOptions = (field: ConfigurationField) => (field.selectionStaticValues ?? []).map((option) => {
  const [value, ...label] = option.split(":");
  return { value, label: label.join(":") || value };
});

const pad = (value: number) => String(value).padStart(2, "0");

/** An ISO date with time as a `datetime-local` input wants it, in the user's time zone. */
function toLocalDateTime(value: unknown): string {
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function toInput(field: ConfigurationField, value: unknown): unknown {
  if (field.type === "boolean") return value === true;
  if (field.type === "selectionStatic" && field.isMultiSelect) return Array.isArray(value) ? value : [];
  if (isBlank(value)) return "";
  if (field.type === "datetime") return toLocalDateTime(value);
  if (field.type === "json") return JSON.stringify(value, null, 2);
  return String(value);
}

/** The form as it opens: saved values, with defaults where nothing is saved. */
export const draftFrom = (fields: ConfigurationField[], values: Record<string, unknown>): ConfigurationDraft =>
  Object.fromEntries(fields.map((field) => [field.name, toInput(field, isBlank(values[field.name]) ? field.defaultValue : values[field.name])]));

export function readInput(field: ConfigurationField, input: unknown): { value?: unknown; error?: string } {
  if (field.type === "boolean") return { value: input === true };
  if (Array.isArray(input)) return input.length ? { value: input } : {};
  const text = String(input ?? "").trim();
  if (!text) return {};
  switch (field.type) {
    case "int":
    case "decimal": {
      const value = Number(text);
      if (!Number.isFinite(value)) return { error: "Enter a number." };
      if (field.type === "int" && !Number.isInteger(value)) return { error: "Enter a whole number." };
      if (field.min !== undefined && value < field.min) return { error: `Enter ${field.min} or more.` };
      if (field.max !== undefined && value > field.max) return { error: `Enter ${field.max} or less.` };
      return { value };
    }
    case "datetime": return { value: new Date(text).toISOString() };
    case "email": return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? { value: text } : { error: "Enter an email address, for example name@company.com." };
    case "json":
      try {
        const value = JSON.parse(text);
        return value && typeof value === "object" ? { value } : { error: "Enter a JSON object or list." };
      } catch { return { error: "This is not valid JSON." }; }
    default: return matchesPattern(field, text) ? { value: text } : { error: field.regexPatternNotMatchingErrorMsg || "This does not have the expected format." };
  }
}

function matchesPattern(field: ConfigurationField, text: string): boolean {
  if (!field.regexPattern) return true;
  // A pattern the browser cannot read must not stop the user from saving.
  try { return new RegExp(field.regexPattern).test(text); } catch { return true; }
}

const isEditable = (field: ConfigurationField) => field.visible !== false && !field.readonly;

/**
 * Reads the form: which settings it shows, what to save, and what is still wrong. Settings another choice hides are not
 * saved. Settings the user cannot edit keep the value they had.
 */
export function readDraft(fields: ConfigurationField[], draft: ConfigurationDraft, saved: Record<string, unknown>) {
  const inputs = new Map(fields.map((field) => [field.name, isEditable(field) ? readInput(field, draft[field.name]) : { value: saved[field.name] }]));
  const values: Record<string, unknown> = {};
  inputs.forEach(({ value }, name) => { if (!isBlank(value)) values[name] = value; });
  // Hiding one setting can hide another that depends on it.
  const isHidden = (field: ConfigurationField) => field.visible !== false && !isFieldVisible(field, fields, values);
  for (let hidden; (hidden = fields.find((field) => field.name in values && isHidden(field)));) delete values[hidden.name];

  const shown = fields.filter((field) => isFieldVisible(field, fields, values));
  const errors: Record<string, string> = {};
  for (const field of shown.filter(isEditable)) {
    const error = inputs.get(field.name)?.error ?? (field.required && isBlank(values[field.name]) ? "This is required." : "");
    if (error) errors[field.name] = error;
  }
  return { shown, values, errors };
}

/** One line that says what a setting is set to, for display. Secrets show their key only. */
export function describeSetting(field: ConfigurationField, values: Record<string, unknown>): { text: string; state: "set" | "default" | "empty" } {
  const saved = !isBlank(values[field.name]);
  const value = saved ? values[field.name] : field.defaultValue;
  if (isBlank(value)) return { text: "Not set", state: "empty" };
  const label = (item: unknown) => selectionOptions(field).find((option) => option.value === String(item))?.label ?? String(item);
  const text = field.type === "boolean" ? (value ? "On" : "Off") : field.type === "secret" ? String(value).replace(/^\$/, "")
    : field.type === "selectionStatic" ? [value].flat().map(label).join(", ") : field.type === "datetime" ? new Date(String(value)).toLocaleString()
    : typeof value === "object" ? JSON.stringify(value) : String(value);
  return { text, state: saved ? "set" : "default" };
}

/** Labels of the settings whose saved value is removed when the schema changes. The API applies the same rule when it saves. */
export function valuesLostBySchemaChange(current: ConfigurationField[], next: ConfigurationField[], values: Record<string, unknown>): string[] {
  return current.filter((field) => {
    const value = values[field.name];
    if (isBlank(value)) return false;
    const changed = next.find((item) => item.name === field.name);
    if (!changed || changed.type !== field.type) return true;
    const offered = selectionOptions(changed).map((option) => option.value);
    return changed.type === "selectionStatic" && ![value].flat().every((item) => offered.includes(String(item)));
  }).map((field) => field.displayName || field.name);
}
