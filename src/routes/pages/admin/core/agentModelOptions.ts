import { getModelsDevModels } from "../../../../hooks/useModelsDevModels";

export type ProviderModelOption = { provider: string; providerLabel: string; model: string; value: string; note?: string };

export const PROVIDER_LABELS: Record<string, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  openrouter: "OpenRouter",
};
const BUILT_IN_PROVIDER_TYPES = ["openai", "anthropic"];

export type AiProviderConfig = { type?: string; apiKey?: unknown; region?: string; disabledModels?: string[] };
export type AiModelConfig = { providerId?: string; model?: string };

/**
 * Build picker options from the AI settings: every provider with an API key, its models from
 * models.dev, plus the models chosen in settings and any already-saved values for this agent.
 */
export function buildModelOptions(
  providers: Record<string, AiProviderConfig>,
  settingsModels: Record<string, AiModelConfig | undefined>,
  catalog: Parameters<typeof getModelsDevModels>[0],
  savedValues: string[],
): ProviderModelOption[] {
  const enabled = Object.entries(providers)
    .filter(([, entry]) => typeof entry?.apiKey === "string" && entry.apiKey.trim().length > 0);
  const options: ProviderModelOption[] = [];
  const seen = new Set<string>();
  const add = (provider: string, model: string, note?: string) => {
    const value = `${provider}:${model}`;
    if (!model || seen.has(value)) return;
    seen.add(value);
    options.push({ provider, providerLabel: PROVIDER_LABELS[provider] ?? provider, model, value, note });
  };
  for (const [provider, entry] of enabled) {
    for (const [role, config] of Object.entries(settingsModels)) {
      if (config?.providerId === provider && config.model) add(provider, config.model, `${role} model in AI settings`);
    }
    for (const value of savedValues) {
      if (value.startsWith(`${provider}:`)) add(provider, value.slice(provider.length + 1), "currently saved");
    }
    const type = entry.type && BUILT_IN_PROVIDER_TYPES.includes(entry.type) ? entry.type : undefined;
    const disabled = new Set(Array.isArray(entry.disabledModels) ? entry.disabledModels : []);
    for (const model of getModelsDevModels(catalog, [provider, type])) if (!disabled.has(model.id)) add(provider, model.id);
  }
  return options;
}
