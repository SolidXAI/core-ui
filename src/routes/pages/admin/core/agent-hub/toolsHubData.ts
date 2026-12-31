/** Routes, types and pure helpers for the Tools hub. */
import qs from "qs";
import { displayNameFilters, displayNameOf, nameFromTechnical } from "./displayName";

export const TOOLS_HUB_PATH = "/admin/core/solid-core/agent-tool-group/hub";
export const SECRETS_LIST_PATH = "/admin/core/solid-core/secret/list";
export const toolEditorPath = (id: number | string) => `/admin/core/solid-core/agent-tool-registry/editor/${id}`;

export const toolProposalPath = (id: number | string) => `/admin/core/solid-core/agent-tool-registry/propose/${id}`;

/** The tool id a tool proposal path points at, or null for any other path. */
export function toolIdFromProposalPath(path: string): number | null {
  const match = /^\/admin\/core\/solid-core\/agent-tool-registry\/propose\/(\d+)\/?$/.exec(path.split(/[?#]/)[0] ?? "");
  return match ? Number(match[1]) : null;
}

export const TOOL_GROUP_NEW_PATH = "/admin/core/solid-core/agent-tool-group/propose/new";
export const toolGroupPath = (id: number | string) => `/admin/core/solid-core/agent-tool-group/propose/${id}`;

/** Opens the "new tool" form of a group. Not a possible tool name: those have no hyphen. */
export const NEW_TOOL_PARAM = "new-tool";
/** A group's page with one of its tools open. */
export const groupToolPath = (groupId: number | string, toolName: string) => `${toolGroupPath(groupId)}?tool=${encodeURIComponent(toolName)}`;

/** The group id a tool group path points at, or null for any other path. */
export function toolGroupIdFromPath(path: string): number | null {
  const match = /^\/admin\/core\/solid-core\/agent-tool-group\/propose\/(\d+)\/?$/.exec(path.split(/[?#]/)[0] ?? "");
  return match ? Number(match[1]) : null;
}

/** A group's unique name, made from its title: "Jira Cloud" becomes "jira_cloud". */
export const groupNameFrom = (title: string) => title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

export type NamedRecord = { id: number; name?: string };
export type ToolGroupRecord = NamedRecord & {
  title?: string; description?: string | null; iconName?: string | null;
  configurationSchema?: unknown; configurationValues?: unknown;
  /** Set by the API whenever the settings or their values are saved. */
  configured?: boolean | null;
  categories?: NamedRecord[]; module?: unknown; proposalSessionId?: string | null;
  /** Uploaded files by field, sent when a query asks for them with `populateMedia`. */
  _media?: { image?: { id: number; _full_url?: string }[] };
};
export type ToolRecord = NamedRecord & {
  displayName?: string | null; iconName?: string | null; description?: string; type?: string; status?: string; toolGroup?: ToolGroupRecord | null;
  proposalSessionId?: string | null; updatedAt?: string;
};
export type ToolGroupWithTools = ToolGroupRecord & { tools: ToolRecord[] };
export type ToolSource = "all" | "curated" | "team";

export const TOOL_SOURCE_TABS: { value: ToolSource; label: string }[] = [
  { value: "all", label: "All" }, { value: "team", label: "Custom" }, { value: "curated", label: "Built-in" },
];

/** Sample prompts offered under the hub composer. */
export const TOOLS_HUB_SAMPLE_PROMPTS: { label: string; icon: string; prompt: string }[] = [
  { label: "Jira", icon: "task_alt", prompt: "Create Jira tools so an agent can search issues, create an issue and comment on one." },
  { label: "Slack", icon: "forum", prompt: "Create Slack tools to post a message to a channel, reply in a thread and read recent messages." },
  { label: "Files in S3", icon: "description", prompt: "Create tools to list the files in an S3 bucket and read one as text, or return a download link when it is large." },
];

export const isBuiltInTool = (tool: Pick<ToolRecord, "type">) => tool.type === "solidx";
/** Whether the group came with SolidX. The agent manager resets it when it starts, so only its values can be changed. */
export const isBuiltInGroup = (group: { tools?: Pick<ToolRecord, "type">[] }) => (group.tools ?? []).some(isBuiltInTool);
/** The ids of the groups that came with SolidX. */
export const BUILT_IN_GROUPS_QUERY = "offset=0&limit=1000&fields[0]=id&filters[tools][type][$eq]=solidx";
export const groupLabel = (group: Pick<ToolGroupRecord, "title" | "name">) => {
  const title = group.title?.trim();
  // Groups made along with a tool used to get its technical name as their title.
  return title && title !== group.name ? title : nameFromTechnical(group.name) || "Untitled group";
};
/** The images of a group, newest first. There is more than one only when replacing the old one was cut short. */
export const groupImages = (group: Pick<ToolGroupRecord, "_media">): { id: number; url: string }[] =>
  (group._media?.image ?? []).flatMap((image) => image._full_url ? [{ id: image.id, url: image._full_url }] : []).sort((a, b) => b.id - a.id);
export const countLabel = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/** A built-in tool that is announced but not built yet. Nobody can open, publish or add it. */
export const isPlannedTool = (tool: { id?: number; type?: string; status?: string }) => isBuiltInTool(tool) && tool.status === "inactive";
export const isPlannedGroup = (group: Pick<ToolGroupWithTools, "tools">) => group.tools.length > 0 && group.tools.every(isPlannedTool);

export function toolStatusPresentation(status: unknown, type?: string): { label: string; pill: string } {
  if (isPlannedTool({ type, status: String(status) })) return { label: "Coming soon", pill: "" };
  if (status === "active") return { label: "Active", pill: " agent-hub__pill--ok" };
  if (status === "load_failed") return { label: "Failed to load", pill: " agent-ed__pill--error" };
  return { label: "Draft", pill: "" };
}

/** Groups made up of built-in tools only are curated; anything else is the team's own. */
export function groupSource(group: Pick<ToolGroupWithTools, "tools">): Exclude<ToolSource, "all"> {
  return group.tools.length > 0 && group.tools.every(isBuiltInTool) ? "curated" : "team";
}

/** The saved record inside an API answer, however deeply it is wrapped. */
export function recordFrom(value: any): any {
  let result = value;
  for (let i = 0; i < 4 && result && typeof result === "object"; i += 1) {
    if ("id" in result) return result;
    result = result.data;
  }
  return undefined;
}

/** JSON fields come back parsed or as JSON text, depending on how they were saved. */
function parseJson(value: unknown): any {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return null; }
}

export const isBlank = (value: unknown) => value === undefined || value === null || value === "";

/** One setting of a tool group. Names follow SolidX field metadata; the full list is in the runtime's docs/tool-group-configuration.md. */
export type ConfigurationField = {
  name: string; displayName?: string; type?: string; description?: string; required?: boolean; defaultValue?: unknown;
  visible?: boolean; visibleWhen?: Record<string, unknown>; readonly?: boolean; placeholder?: string; min?: number; max?: number;
  regexPattern?: string; regexPatternNotMatchingErrorMsg?: string; selectionStaticValues?: string[]; isMultiSelect?: boolean;
  /** For a `sharedExternalConnection`: which provider's connections fit, such as "google". */
  providerCode?: string;
};

/** The settings a group asks for. */
export function configurationFields(group: Pick<ToolGroupRecord, "configurationSchema">): ConfigurationField[] {
  const schema = parseJson(group.configurationSchema);
  return (Array.isArray(schema) ? schema : []).filter((field) => typeof field?.name === "string");
}

/** The saved values of a group, by setting name. */
export const configurationValues = (group: Pick<ToolGroupRecord, "configurationValues">): Record<string, unknown> => parseJson(group.configurationValues) ?? {};

/** Whether the form shows a setting, given the other settings' values. */
export function isFieldVisible(field: ConfigurationField, fields: ConfigurationField[], values: Record<string, unknown>): boolean {
  return field.visible !== false && Object.entries(field.visibleWhen ?? {}).every(([name, expected]) => {
    const value = isBlank(values[name]) ? fields.find((item) => item.name === name)?.defaultValue : values[name];
    return Array.isArray(expected) ? expected.includes(value) : value === expected;
  });
}

/** The required settings that apply and have neither a value nor a default. */
export function missingSettings(group: Pick<ToolGroupRecord, "configurationSchema" | "configurationValues">): ConfigurationField[] {
  const fields = configurationFields(group);
  const values = configurationValues(group);
  return fields.filter((field) => {
    // The runtime uses the default in the same case.
    const value = isBlank(values[field.name]) ? field.defaultValue : values[field.name];
    const isEmpty = isBlank(value) || (typeof value === "string" && !value.trim()) || (Array.isArray(value) && !value.length);
    return field.required && isFieldVisible(field, fields, values) && isEmpty;
  });
}

/** The API's `configured` flag, which also decides whether tools can be published. "none" means the group has no settings. */
export function groupSetup(group: Pick<ToolGroupRecord, "configurationSchema" | "configured">): "none" | "configured" | "needs-setup" {
  if (!configurationFields(group).length) return "none";
  return group.configured ? "configured" : "needs-setup";
}

/** Keys of the Secrets a group's saved settings refer to: a `secret` setting holds "$" plus the key. */
export function groupSecretKeys(group: Pick<ToolGroupRecord, "configurationSchema" | "configurationValues">): string[] {
  const values = configurationValues(group);
  const keys = configurationFields(group).filter((field) => field.type === "secret").map((field) => values[field.name])
    .filter((value): value is string => typeof value === "string" && value.length > 1 && value.startsWith("$")).map((value) => value.slice(1));
  return Array.from(new Set(keys));
}

/** How a picker shows the group its rows belong to. */
export type PickerGroup = { label: string; iconName?: string; description?: string; tag?: string; last?: boolean };
const NO_GROUP = "none";

/** Sorts tools under their tool group in a picker, so a whole group can be picked at once. */
export function toolGroupPicker(groups: ToolGroupWithTools[]): { groupOf: (tool: { id: number }) => string; groupInfo: (key: string) => PickerGroup } {
  const byKey = new Map(groups.map((group) => [String(group.id), group]));
  const keyByTool = new Map(groups.flatMap((group) => (group.tools ?? []).map((tool) => [tool.id, String(group.id)] as const)));
  return {
    groupOf: (tool) => keyByTool.get(tool.id) ?? NO_GROUP,
    groupInfo: (key) => {
      const group = byKey.get(key);
      if (!group) return { label: "Without a group", iconName: "inventory_2", last: true };
      return { label: groupLabel(group), iconName: group.iconName?.trim() || "handyman", description: group.description?.trim(), tag: groupSetup(group) === "needs-setup" ? "Needs setup" : undefined };
    },
  };
}

export type GroupProblem = { group: ToolGroupRecord; toolIds: number[]; missingSecrets: string[]; needsSetup: boolean; needsConnections: string[] };

/** What stops an agent's tools from working: secrets of their group it cannot use, group settings nobody filled in, or no
 * connection. `connectionsMissing` names the connection settings of a group that neither the group nor the agent fills. */
export function agentGroupProblems(groups: ToolGroupWithTools[], toolIds: number[], linkedSecretKeys: string[], connectionsMissing: (group: ToolGroupRecord) => string[] = () => []): GroupProblem[] {
  return groups.map((group) => ({
    group, toolIds: (group.tools ?? []).map((tool) => tool.id).filter((id) => toolIds.includes(id)),
    missingSecrets: groupSecretKeys(group).filter((key) => !linkedSecretKeys.includes(key)), needsSetup: groupSetup(group) === "needs-setup",
    needsConnections: connectionsMissing(group),
  })).filter((problem) => problem.toolIds.length && (problem.missingSecrets.length || problem.needsSetup || problem.needsConnections.length));
}

/** A valid environment variable name for a secret key, e.g. "jira-token" becomes "jira_token". */
export const envVarNameFor = (secretKey: string) => secretKey.replace(/[^A-Za-z0-9_]/g, "_").replace(/^(?=\d)/, "_");

export type SecretRecord = { id: number; key?: string; status?: string };
export type SecretLink = { id: number; key: string; envVarName: string };

/**
 * The secrets to link along with tools added to an agent: those the tools' groups use and the agent does not have yet.
 * Missing and inactive ones are left out, because an agent cannot start with those.
 */
export function groupSecretsToLink(groups: ToolGroupWithTools[], toolIds: number[], secrets: SecretRecord[], linked: { id: number; envVarName: string }[]): SecretLink[] {
  const keys = new Set(groups.filter((group) => (group.tools ?? []).some((tool) => toolIds.includes(tool.id))).flatMap(groupSecretKeys));
  const usedNames = new Set(linked.map((link) => link.envVarName));
  return secrets.filter((secret) => secret.key && keys.has(secret.key) && secret.status === "active" && !linked.some((link) => link.id === secret.id)).map((secret) => {
    const base = envVarNameFor(secret.key!);
    let envVarName = base;
    for (let count = 2; usedNames.has(envVarName); count += 1) envVarName = `${base}_${count}`;
    usedNames.add(envVarName);
    return { id: secret.id, key: secret.key!, envVarName };
  });
}

const byText = (left?: string | null, right?: string | null) => String(left ?? "").localeCompare(String(right ?? ""));

export const sortedByDisplayName = <T extends NamedRecord & { displayName?: string | null }>(records: T[]): T[] => [...records].sort((a, b) => byText(displayNameOf(a), displayNameOf(b)));
export const sortedByName = <T extends NamedRecord>(records: T[]): T[] => [...records].sort((a, b) => byText(a.name, b.name));

export const HUB_PAGE_SIZE = 24;
/** Entries of the hub's menu that are not a category. */
export const HUB_TEAM = "team";
export const HUB_CONFIGURED = "configured";
export type HubFilters = { search: string; source: ToolSource; category: string };

const hasBuiltInTool = { tools: { type: { $eq: "solidx" } } };
const hasTeamTool = { tools: { type: { $ne: "solidx" } } };
const isConfigured = [{ configured: { $eq: true } }, { configurationSchema: { $containsi: "name" } }];
const GROUP_RELATIONS = { populate: ["tools", "categories"], populateMedia: ["image"] };

function hubGroupFilters({ search, source, category }: HubFilters): object[] {
  return [
    ...(search ? [{ $or: [
      ...["title", "name", "description"].map((field) => ({ [field]: { $containsi: search } })),
      ...displayNameFilters(search).map((filter) => ({ tools: filter })),
    ] }] : []),
    ...(source === "curated" ? [hasBuiltInTool] : source === "team" ? [{ $or: [hasTeamTool, { tools: { id: { $null: true } } }] }] : []),
    ...(category === HUB_TEAM ? [hasTeamTool] : category === HUB_CONFIGURED ? isConfigured : category ? [{ categories: { id: { $eq: category } } }] : []),
  ];
}

/** One page of the hub's groups. */
export function hubGroupsQuery(filters: HubFilters, offset: number, limit = HUB_PAGE_SIZE): string {
  return qs.stringify({ offset, limit, sort: ["title:asc"], ...GROUP_RELATIONS, filters: { $and: hubGroupFilters(filters) } }, { encodeValuesOnly: true });
}

/** A filter on tools or categories also leaves the others out of the groups it returns, so those groups are loaded again by id. */
export const filtersRelations = ({ search, source, category }: HubFilters): boolean =>
  Boolean(search) || source !== "all" || Boolean(category && category !== HUB_CONFIGURED);
export const groupsByIdQuery = (ids: number[]): string => qs.stringify({
  offset: 0, limit: HUB_PAGE_SIZE, sort: ["title:asc"], ...GROUP_RELATIONS, filters: { id: { $in: ids } },
}, { encodeValuesOnly: true });

/** How many groups each category has. */
export const CATEGORY_COUNTS_QUERY = qs.stringify({
  groupBy: ["categories.id"], aggregates: ["count"], sort: ["categories.id:asc"], limit: 1000,
}, { encodeValuesOnly: true });

/** Tools that are in no group: the built-in ones, or the team's own. */
export function looseToolsQuery(kind: "built-in" | "custom", search: string, offset: number, limit = HUB_PAGE_SIZE): string {
  return qs.stringify({
    offset, limit, sort: ["name:asc"], fields: ["id", "name", "displayName", "description", "type", "status", "iconName"],
    filters: { $and: [
      { toolGroup: { id: { $null: true } } }, { type: { [kind === "built-in" ? "$eq" : "$ne"]: "solidx" } },
      ...(search ? [{ $or: displayNameFilters(search) }] : []),
    ] },
  }, { encodeValuesOnly: true });
}

export type LinkedAgent = NamedRecord & { title?: string; status?: string };
export const groupAgentsQuery = (groupId: number | null) =>
  `offset=0&limit=1000&filters[agentToolRegistry][toolGroup][id][$eq]=${groupId}&populate[0]=agentRegistry`;
export type ToolLink = { agentRegistry?: LinkedAgent | null; agentToolRegistry?: { id: number } | null };
/** The links between a group's tools and the agents that use them, with both sides. */
export const groupLinksQuery = (groupId: number) => `${groupAgentsQuery(groupId)}&populate[1]=agentToolRegistry`;
/** The published tools an agent does not have yet. */
export const toolsToAdd = (tools: ToolRecord[], links: ToolLink[], agentId: number): ToolRecord[] =>
  tools.filter((tool) => tool.status === "active" && !links.some((link) => link.agentRegistry?.id === agentId && link.agentToolRegistry?.id === tool.id));
/** The agents behind a list of agent tool links. An agent has one link per tool; it is listed once. */
export const agentsFromLinks = (links: { agentRegistry?: LinkedAgent | null }[] = []): LinkedAgent[] =>
  Array.from(new Map(links.flatMap((link) => link.agentRegistry ? [[link.agentRegistry.id, link.agentRegistry] as const] : [])).values());

/** Names in one sentence, cut short when there are many. */
const nameList = (names: string[], max = 8) => names.length > max ? `${names.slice(0, max).join(", ")} and ${names.length - max} more` : names.join(", ");

/** What the confirmation says before tools are deleted. `agents` is empty when no agent uses them. */
export function toolDeleteSummary(tools: Pick<ToolRecord, "id" | "name" | "displayName">[], agents: LinkedAgent[]) {
  const many = tools.length > 1;
  const hasLive = agents.some((agent) => agent.status === "active");
  return {
    title: many ? `Delete ${tools.length} tools?` : "Delete tool?",
    tools: nameList(tools.map((tool) => tool.displayName || tool.name ? displayNameOf(tool) : `tool #${tool.id}`)),
    agentsIntro: `${countLabel(agents.length, "agent")} will lose ${many ? "these tools" : "this tool"}${hasLive ? ", and live ones go back to draft" : ""}:`,
    agents: nameList(agents.map((agent) => agent.title?.trim() || agent.name || `agent #${agent.id}`)),
  };
}

/** The checksum the API compares before it checks or publishes a tool. */
export async function checksumOf(source: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
