/** Pure helpers behind the secret settings of a tool group: a chosen Secret is "$" plus its key, a pasted one is still plain text. */

/** A value typed or pasted into the form. `keep` is the Secret that stays in use while nothing is typed. */
export type PastedSecret = { pasted: string; keep?: string };

export const isPastedSecret = (value: unknown): value is PastedSecret => typeof value === "object" && value !== null && typeof (value as PastedSecret).pasted === "string";

const toKey = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");

/** The key of a new Secret, from the group and the setting: "jira" and "API token" become JIRA_API_TOKEN. */
export function secretKeyFor(groupName: string, label: string): string {
  const group = toKey(groupName);
  const setting = toKey(label) || "SECRET";
  const key = !group || setting === group || setting.startsWith(`${group}_`) ? setting : `${group}_${setting}`;
  // Keys must start with a letter.
  return /^[A-Z]/.test(key) ? key : `SECRET_${key}`;
}

/**
 * Where a pasted value goes. The Secret made for this setting earlier gets the new value, so agents linked to it keep
 * working. Any other Secret is left alone, and a new one is made under a free key.
 */
export function secretTarget(baseKey: string, current: unknown, existingKeys: string[]): { key: string; replaces: boolean } {
  const currentKey = typeof current === "string" ? current.replace(/^\$/, "") : "";
  const isOwn = currentKey === baseKey || (currentKey.startsWith(`${baseKey}_`) && /^\d+$/.test(currentKey.slice(baseKey.length + 1)));
  if (isOwn && existingKeys.includes(currentKey)) return { key: currentKey, replaces: true };
  let key = baseKey;
  for (let count = 2; existingKeys.includes(key); count += 1) key = `${baseKey}_${count}`;
  return { key, replaces: false };
}

/** The module a group's Secrets belong to: that of its tools, else that of the group. */
export function secretModuleOf(group: { module?: { name?: string } | null; tools?: { module?: { name?: string } | null }[] } | undefined): string {
  const names = (group?.tools ?? []).map((tool) => tool.module?.name).filter((name): name is string => Boolean(name));
  return names.find((name) => name !== "solid-core") ?? group?.module?.name ?? "solid-core";
}
