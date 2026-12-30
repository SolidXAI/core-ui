/** Routes, types and pure helpers for the Skills pages. */
import qs from "qs";
import { displayNameFilters } from "./displayName";
import type { NamedRecord } from "./toolsHubData";

export const SKILLS_HUB_PATH = "/admin/core/solid-core/agent-skill-registry/hub";
export const SKILL_NEW_PATH = "/admin/core/solid-core/agent-skill-registry/editor/new";
export const skillPath = (id: number | string) => `/admin/core/solid-core/agent-skill-registry/editor/${id}`;

/** The skill id a skill path points at, or null for any other path. */
export function skillIdFromPath(path: string): number | null {
  const match = /^\/admin\/core\/solid-core\/agent-skill-registry\/editor\/(\d+)\/?$/.exec(path.split(/[?#]/)[0] ?? "");
  return match ? Number(match[1]) : null;
}

export type SkillRecord = NamedRecord & {
  displayName?: string | null; type?: string; iconName?: string | null; description?: string; body?: string; updatedAt?: string;
  proposalSessionId?: string | null; tags?: NamedRecord[]; module?: unknown; agentSkills?: { id: number }[];
};

export const SKILLS_HUB_SAMPLE_PROMPTS: { label: string; icon: string; prompt: string }[] = [
  { label: "Review checklist", icon: "fact_check", prompt: "Write a skill for reviewing an application: what to check, what evidence is needed and how to recommend a decision." },
  { label: "Reply style", icon: "forum", prompt: "Write a skill for replying to customers: tone, structure, and when to hand over to a person." },
  { label: "Weekly report", icon: "summarize", prompt: "Write a skill for the weekly status report: which sections it has, what goes in each and how long it should be." },
];

export const isBuiltInSkill = (skill: Pick<SkillRecord, "type">) => skill.type === "solidx";

export type SkillSource = "all" | "custom" | "built-in";
export const SKILL_SOURCE_TABS: { value: SkillSource; label: string }[] = [
  { value: "all", label: "All" }, { value: "custom", label: "Custom" }, { value: "built-in", label: "Built-in" },
];

const searchFilter = (search: string) =>
  search ? [{ $or: displayNameFilters(search) }] : [];

/** One page of skills. The API leaves out populated relations when `fields` is sent, so it is not. */
export function skillsQuery(source: SkillSource, search: string, offset: number, limit: number): string {
  const sourceFilter = source === "all" ? [] : [{ type: { [source === "built-in" ? "$eq" : "$ne"]: "solidx" } }];
  return qs.stringify({
    offset, limit, sort: ["id:desc"],
    populate: ["tags", "agentSkills"], filters: { $and: [...sourceFilter, ...searchFilter(search)] },
  }, { encodeValuesOnly: true });
}

/** How many skills of each type match the search. */
export const skillCountsQuery = (search: string): string => qs.stringify({
  groupBy: ["type"], aggregates: ["count"], sort: ["type:asc"], limit: 100, filters: { $and: searchFilter(search) },
}, { encodeValuesOnly: true });

/** The count for each tab, from the groups `skillCountsQuery` returns. */
export function skillTabCounts(groups: { groupValue?: unknown; count?: unknown }[]): Record<SkillSource, number> {
  const counts = { all: 0, custom: 0, "built-in": 0 };
  for (const group of groups) {
    const count = Number(group.count) || 0;
    counts.all += count;
    counts[group.groupValue === "solidx" ? "built-in" : "custom"] += count;
  }
  return counts;
}

/** The size of a skill's text. Tokens are an estimate: about four characters each. */
export function textSize(text: string): { words: number; tokens: number } {
  const trimmed = text.trim();
  return { words: trimmed ? trimmed.split(/\s+/).length : 0, tokens: Math.ceil(trimmed.length / 4) };
}

export type MarkdownFormat = "bold" | "italic" | "list" | "code";

/** Adds a Markdown format to the selected text, or takes it off again. `list` expects whole lines. */
export function formatMarkdown(format: MarkdownFormat, selected: string): string {
  if (format === "list") {
    const lines = selected.split("\n");
    const filled = lines.filter((line) => line.trim());
    if (filled.length && filled.every((line) => /^\s*- /.test(line))) return lines.map((line) => line.replace(/^(\s*)- /, "$1")).join("\n");
    return lines.map((line) => line.trim() || lines.length === 1 ? line.replace(/^(\s*)(?:- )?/, "$1- ") : line).join("\n");
  }
  if (format === "code" && selected.includes("\n")) return `\`\`\`\n${selected.replace(/\n$/, "")}\n\`\`\`${selected.endsWith("\n") ? "\n" : ""}`;
  const mark = { bold: "**", italic: "_", code: "`" }[format];
  const isMarked = selected.length > mark.length * 2 && selected.startsWith(mark) && selected.endsWith(mark);
  return isMarked ? selected.slice(mark.length, -mark.length) : `${mark}${selected}${mark}`;
}
