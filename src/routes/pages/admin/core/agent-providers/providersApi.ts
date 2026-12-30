import { solidAxios } from "../../../../../http/solidHttp";
import type { AgentProviderInfo, ProviderModelInfo } from "../../../../../components/core/solid-agent/types";

/**
 * The Providers page's calls. They go to core with the user's own SolidX login; core passes them to the AgentHub
 * manager, which checks the login again. No agent sign-in or API key is needed.
 */
const base = "/agent-provider";

/** A provider's settings; an empty program path or login folder means the default. */
export type ProviderSettingsInfo = {
  provider: string;
  enabled: boolean;
  program_path: string;
  config_dir: string;
  /** The program the path names: the vendor's CLI behind an adapter ("claude"), else the ACP program. */
  program_name: string;
  /** What an empty program path falls back to: the server's setting, or what was found on the machine. */
  default_program: string;
  /** Whether this provider has a login folder of its own that can be chosen. */
  folder_choice: boolean;
  default_config_dir: string;
  /** Only admins may change settings. */
  canEdit: boolean;
};

/** Only the fields given change: the list's on/off switch sends `enabled` alone. */
export type SettingsChange = Partial<Pick<ProviderSettingsInfo, "enabled" | "program_path" | "config_dir">>;

/** What went wrong, in the words of core or AgentHub when they gave any. */
export function problem(error: unknown, fallback: string): string {
  const message = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  return typeof message === "string" && message ? message : fallback;
}

export async function listProviders(forceRefresh = false) {
  const { data } = await solidAxios.get<{ data: { providers: AgentProviderInfo[]; canEdit: boolean } }>(base, { params: { forceRefresh } });
  return data.data;
}

export async function checkProvider(id: string) {
  const { data } = await solidAxios.get<{ data: AgentProviderInfo }>(`${base}/${encodeURIComponent(id)}`, { params: { forceRefresh: true } });
  return data.data;
}

export async function providerModels(id: string) {
  const { data } = await solidAxios.get<{ data: { status: string; models: ProviderModelInfo[] } }>(`${base}/${encodeURIComponent(id)}/models`);
  return data.data;
}

export async function providerSettings(id: string) {
  const { data } = await solidAxios.get<{ data: ProviderSettingsInfo }>(`${base}/${encodeURIComponent(id)}/settings`);
  return data.data;
}

export async function saveProviderSettings(id: string, change: SettingsChange) {
  const { data } = await solidAxios.put<{ data: ProviderSettingsInfo }>(`${base}/${encodeURIComponent(id)}/settings`, change);
  return data.data;
}

/** How to install a provider's CLI: shown to copy, never run from the page. */
export type ProviderInstallInfo = {
  /** The vendor's install command ("" when it could not be confirmed) and its docs. */
  command: string;
  docs_url: string;
};

export async function providerInstall(id: string) {
  const { data } = await solidAxios.get<{ data: ProviderInstallInfo }>(`${base}/${encodeURIComponent(id)}/install`);
  return data.data;
}
