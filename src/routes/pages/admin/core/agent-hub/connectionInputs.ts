import { SHARED_CONNECTION } from "./toolGroupConnections";
import { configurationFields, configurationValues, groupLabel, isBlank, type ToolGroupRecord } from "./toolsHubData";

/** An agent input for which the user picks an external connection when a chat starts. */
export const CONNECTION_INPUT = "externalConnection";

/** What a connection input has on top: the provider, the access it needs, and the tool group setting it fills. */
export type ConnectionInputProperties = { providerCode?: string; access?: "read" | "write"; fills?: { toolGroup: string; setting: string } };
type InputLike = ConnectionInputProperties & { name: string; dataType: string };

/** The connection properties of a stored input; nothing for other types. */
export function connectionProperties(input: any): ConnectionInputProperties {
  if ((input?.dataType ?? input?.type) !== CONNECTION_INPUT) return {};
  const { toolGroup, setting } = input.fills ?? {};
  return { providerCode: input.providerCode ? String(input.providerCode) : undefined, access: input.access === "write" ? "write" : "read",
    ...(toolGroup && setting ? { fills: { toolGroup: String(toolGroup), setting: String(setting) } } : {}) };
}

export type ConnectionSetting = { value: string; label: string; providerCode: string; fills: { toolGroup: string; setting: string } };
export const settingKey = (fills?: { toolGroup: string; setting: string }) => fills ? JSON.stringify([fills.toolGroup, fills.setting]) : "";

/** Every connection setting an input can fill. */
export function connectionSettings(groups: ToolGroupRecord[]): ConnectionSetting[] {
  return groups.flatMap((group) => configurationFields(group).filter((field) => field.type === SHARED_CONNECTION && field.providerCode).map((field) => {
    const fills = { toolGroup: String(group.name ?? ""), setting: field.name };
    return { value: settingKey(fills), label: `${groupLabel(group)}: ${field.displayName || field.name}`, providerCode: field.providerCode!, fills };
  }));
}

/** What is wrong with the connection inputs of an agent, or nothing. */
export function connectionInputsError(inputs: InputLike[]): string {
  const connections = inputs.filter((input) => input.dataType === CONNECTION_INPUT);
  const incomplete = connections.find((input) => !input.fills || !input.providerCode);
  if (incomplete) return `Choose which tool group setting ${incomplete.name.trim() || "the connection input"} fills.`;
  return new Set(connections.map((input) => settingKey(input.fills))).size === connections.length ? "" : "Two inputs fill the same tool group setting.";
}

/** The connection settings of a group that would be empty in a chat: no shared connection on the group and no input for it. */
export function unfilledConnections(group: ToolGroupRecord, inputs: ConnectionInputProperties[]): string[] {
  const values = configurationValues(group);
  const filled = new Set(inputs.map((input) => settingKey(input.fills)));
  return configurationFields(group).filter((field) => field.type === SHARED_CONNECTION && isBlank(values[field.name])
    && !filled.has(settingKey({ toolGroup: String(group.name ?? ""), setting: field.name }))).map((field) => field.displayName || field.name);
}
