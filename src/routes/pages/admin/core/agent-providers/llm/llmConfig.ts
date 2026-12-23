import type { ModelEntry, ProviderEntry, SolidAiConfig } from "../../../../../../components/common/SolidSettings/LlmSettings/AiModelConfigTab";

/**
 * The rules of LLM Engine Setup (setting solidXGenAiCodeBuilderConfig) as the Providers page's API keys tab uses them.
 * No React here: the tab calls these and only draws what they return. Every function returns a new config and never
 * changes the one it was given.
 */

/** Always present, with or without a key: the same two as the Settings screen (ensureBuiltInProviders). */
export const BUILT_IN_KEYS = ["openai", "anthropic"] as const;

const TYPE_LABELS: Record<string, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  "openai-compatible": "OpenAI Compatible",
  "anthropic-compatible": "Anthropic Compatible",
  bedrock: "Amazon Bedrock",
};
const COMPATIBLE = ["openai-compatible", "anthropic-compatible"];

export type SlotName = "default" | "fast";
export const SLOT_LABELS: Record<SlotName, string> = { default: "Intelligent model", fast: "Fast model" };

const EMPTY_SLOT: ModelEntry = { providerId: "", model: "", behavior: { streaming: false, custom: "" } };

export const isBuiltIn = (key: string) => (BUILT_IN_KEYS as readonly string[]).includes(key);
export const isOtherKey = (key: string) => /^other\(.+\)$/.test(key);

/** The config as stored (a JSON string or an object), with every part present and the two built-in providers added. */
export function parseLlmConfig(value: unknown): SolidAiConfig {
  let parsed: any = value;
  if (typeof value === "string") {
    try { parsed = JSON.parse(value); } catch { parsed = null; }
  }
  const raw = parsed && typeof parsed === "object" ? parsed : {};
  const providers: Record<string, ProviderEntry> = {};
  for (const key of BUILT_IN_KEYS) providers[key] = { type: key, apiKey: "" };
  for (const [key, entry] of Object.entries<any>(raw.providers && typeof raw.providers === "object" ? raw.providers : {})) {
    if (entry && typeof entry === "object") providers[key] = entry as ProviderEntry;
  }
  const slot = (entry: any): ModelEntry => ({
    ...EMPTY_SLOT, ...(entry && typeof entry === "object" ? entry : {}),
    behavior: { ...EMPTY_SLOT.behavior, ...(entry?.behavior && typeof entry.behavior === "object" ? entry.behavior : {}) },
  });
  // Fields this page does not know are kept, so saving never drops them.
  return { ...raw, models: { ...(raw.models && typeof raw.models === "object" ? raw.models : {}), default: slot(raw.models?.default), fast: slot(raw.models?.fast) }, providers };
}

export const typeLabel = (type: string) => TYPE_LABELS[type] ?? type;

/** What a provider is called: its type for the built-in ones, its own name (without other(...)) for the rest. */
export function displayName(key: string, entry: ProviderEntry): string {
  if (isBuiltIn(key)) return typeLabel(entry.type || key);
  const other = key.match(/^other\((.+)\)$/);
  return other ? other[1] : key;
}

/** A hint of a saved key for display: its first six characters and last two. Short keys show only dots. */
export function keyHint(key: unknown): string {
  const value = typeof key === "string" ? key.trim() : "";
  if (!value) return "";
  return value.length <= 8 ? "••••••••" : `${value.slice(0, 6)}••••••••${value.slice(-2)}`;
}

export const hasKey = (entry?: ProviderEntry) => typeof entry?.apiKey === "string" && entry.apiKey.trim().length > 0;

/** Why a provider cannot be used yet, or "" when it can. */
export function providerProblem(entry: ProviderEntry): string {
  if (!hasKey(entry)) return "API key required";
  if (COMPATIBLE.includes(entry.type) && !(entry.baseUrl ?? "").trim()) return "Base URL missing";
  if (entry.type === "bedrock" && !(entry.region ?? "").trim()) return "Region missing";
  return "";
}
export const isConfigured = (entry: ProviderEntry) => providerProblem(entry) === "";

export type ProviderRow = { key: string; entry: ProviderEntry; name: string; type: string; problem: string; configured: boolean };

/** The providers for the cards: those that can be used, and those still to be set up, each in a stable order
 *  (OpenAI and Anthropic first, then by name). `query` filters by name, key or type. */
export function groupProviders(config: SolidAiConfig, query = ""): { configured: ProviderRow[]; toConfigure: ProviderRow[] } {
  const needle = query.trim().toLowerCase();
  const rows: ProviderRow[] = Object.entries(config.providers).map(([key, entry]) => {
    const problem = providerProblem(entry);
    return { key, entry, name: displayName(key, entry), type: typeLabel(entry.type), problem, configured: problem === "" };
  }).filter(row => !needle || `${row.name} ${row.key} ${row.type}`.toLowerCase().includes(needle));
  const rank = (row: ProviderRow) => { const at = (BUILT_IN_KEYS as readonly string[]).indexOf(row.key); return at < 0 ? BUILT_IN_KEYS.length : at; };
  rows.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  return { configured: rows.filter(row => row.configured), toConfigure: rows.filter(row => !row.configured) };
}

/** The key a new provider is saved under, or "" when it cannot be (no name, or the name is taken). */
export function newProviderKey(config: SolidAiConfig, type: string, name: string, other: boolean): string {
  if (BUILT_IN_KEYS.includes(type as any)) return type;
  const trimmed = name.trim();
  if (!trimmed) return "";
  const key = other ? `other(${trimmed})` : trimmed;
  return config.providers[key] ? "" : key;
}

export function upsertProvider(config: SolidAiConfig, key: string, entry: ProviderEntry): SolidAiConfig {
  return { ...config, providers: { ...config.providers, [key]: entry } };
}

/** The default-model slots that use this provider. */
export function slotsUsing(config: SolidAiConfig, key: string): SlotName[] {
  return (["default", "fast"] as SlotName[]).filter(slot => config.models[slot].providerId === key);
}

/**
 * The OpenAI and Anthropic entries stay (with no key); any other provider is taken out. A default-model slot that used
 * it is cleared in the same step: it could not run without the provider's key, and the built-in agent follows the slots.
 */
export function removeProvider(config: SolidAiConfig, key: string): SolidAiConfig {
  const providers = { ...config.providers };
  if (isBuiltIn(key)) providers[key] = { ...providers[key], apiKey: "" };
  else delete providers[key];
  const models = { ...config.models };
  for (const slot of slotsUsing(config, key)) models[slot] = { ...EMPTY_SLOT, behavior: { ...EMPTY_SLOT.behavior } };
  return { ...config, providers, models };
}

/** An edit of a provider's fields: a new key replaces the saved one, a blank one keeps it. */
export function entryFromForm(existing: ProviderEntry | undefined, form: { type: string; apiKey: string; baseUrl?: string; region?: string }): ProviderEntry {
  const next: ProviderEntry = { ...(existing ?? {}), type: form.type, apiKey: form.apiKey.trim() ? form.apiKey.trim() : existing?.apiKey ?? "" };
  if (COMPATIBLE.includes(form.type)) next.baseUrl = (form.baseUrl ?? "").trim();
  if (form.type === "bedrock") next.region = (form.region ?? "").trim();
  return next;
}

export type FormProblems = Partial<Record<"name" | "baseUrl" | "region" | "apiKey", string>>;

/** What is missing in the add/edit form. Adding needs a key; editing can leave it blank to keep the saved one. */
export function formProblems(form: { type: string; name: string; apiKey: string; baseUrl?: string; region?: string }, adding: boolean, nameTaken: boolean): FormProblems {
  const problems: FormProblems = {};
  const needsName = !BUILT_IN_KEYS.includes(form.type as any);
  if (adding && needsName && !form.name.trim()) problems.name = "Choose or enter a provider name.";
  else if (adding && needsName && nameTaken) problems.name = "A provider with this name already exists.";
  if (COMPATIBLE.includes(form.type)) {
    const url = (form.baseUrl ?? "").trim();
    if (!url) problems.baseUrl = "Base URL is required.";
    else if (!/^https?:\/\/\S+$/i.test(url)) problems.baseUrl = "Enter a full URL, starting with http:// or https://.";
  }
  if (form.type === "bedrock" && !(form.region ?? "").trim()) problems.region = "Region is required.";
  if (adding && !form.apiKey.trim()) problems.apiKey = "API key is required.";
  return problems;
}

export const disabledModels = (entry: ProviderEntry): Set<string> =>
  new Set(Array.isArray(entry.disabledModels) ? entry.disabledModels.filter(id => typeof id === "string") : []);

/** Switch some of a provider's models on or off. The list holds only what is off, and is dropped when empty. */
export function setModelsEnabled(config: SolidAiConfig, key: string, ids: string[], enabled: boolean): SolidAiConfig {
  const entry = config.providers[key];
  if (!entry) return config;
  const off = disabledModels(entry);
  for (const id of ids) { if (enabled) off.delete(id); else off.add(id); }
  const { disabledModels: _old, ...rest } = entry;
  const next: ProviderEntry = off.size ? { ...rest, disabledModels: Array.from(off).sort() } : rest;
  return upsertProvider(config, key, next);
}

/** "128K", "1M" for a context window; "" when unknown. */
export function formatContext(tokens?: number): string {
  if (!tokens || tokens <= 0) return "";
  if (tokens >= 1_000_000) return `${+(tokens / 1_000_000).toFixed(1)}M`;
  if (tokens >= 1000) return `${Math.round(tokens / 1000)}K`;
  return String(tokens);
}

/** Custom parameters are JSON text: blank is fine, anything else must be a JSON object. */
export function customParamsProblem(text: string): string {
  const value = text.trim();
  if (!value) return "";
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? "" : "Custom parameters must be a JSON object.";
  } catch {
    return "Custom parameters are not valid JSON.";
  }
}

/** What is wrong with each default-model slot, for a notice on the tab ("" when it is fine or still empty). */
export function slotProblems(config: SolidAiConfig): Partial<Record<SlotName, string>> {
  const out: Partial<Record<SlotName, string>> = {};
  for (const slot of ["default", "fast"] as SlotName[]) {
    const { providerId, model } = config.models[slot];
    if (!providerId && !model) continue;
    const entry = config.providers[providerId];
    if (!entry) out[slot] = "its provider was removed";
    else if (!isConfigured(entry)) out[slot] = `${displayName(providerId, entry)} is not set up`;
    else if (!model) out[slot] = "no model chosen";
    else if (disabledModels(entry).has(model)) out[slot] = `${model} is switched off`;
  }
  return out;
}
