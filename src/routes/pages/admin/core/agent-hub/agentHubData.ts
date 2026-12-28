/** Routes, labels and pure helpers shared by the Agents hub and the proposed-agent page. */

export const AGENT_HUB_PATH = "/admin/core/solid-core/agent-registry/hub";
export const AGENT_PROPOSAL_NEW_PATH = "/admin/core/solid-core/agent-registry/propose/new";
export const agentProposalPath = (id: number | string) => `/admin/core/solid-core/agent-registry/propose/${id}`;
export const agentEditorPath = (id: number | string) => `/admin/core/solid-core/agent-registry/editor/${id}`;

const PROPOSAL_PATH_PATTERN = /^\/admin\/core\/solid-core\/agent-registry\/propose\/(\d+)\/?$/;

/** The proposed agent id a path points at, or null for any other path. */
export function proposalIdFromPath(path: string): number | null {
  const match = PROPOSAL_PATH_PATTERN.exec(path.split(/[?#]/)[0] ?? "");
  return match ? Number(match[1]) : null;
}

/** Admins can always use an agent, so this role is added to new agents and cannot be removed in the UI. */
export const isAdminRole = (role?: { name?: string }) => role?.name === "Admin";

/** Roles offered for an agent. Every signed-up user has "Internal User", so it is left out. */
export const assignableRoles = <T extends { name?: string }>(roles: T[]): T[] => roles.filter((role) => role.name !== "Internal User");

export type AgentHubStatusFilter = "all" | "active" | "draft" | "disabled";

/** Hub tabs, in display order. "Archived" maps to the disabled status. */
export const AGENT_HUB_STATUS_TABS: { value: AgentHubStatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Live" },
  { value: "draft", label: "Draft" },
  { value: "disabled", label: "Archived" },
];

export type AgentStatusTone = "ok" | "neutral" | "muted" | "accent";

export function agentStatusPresentation(status: unknown): { label: string; tone: AgentStatusTone } {
  switch (typeof status === "string" ? status.trim().toLowerCase() : "") {
    case "active": return { label: "Live", tone: "ok" };
    case "disabled": return { label: "Archived", tone: "muted" };
    case "proposed": return { label: "Proposed", tone: "accent" };
    case "draft": return { label: "Draft", tone: "neutral" };
    default: return { label: typeof status === "string" && status.trim() ? status.trim() : "Draft", tone: "neutral" };
  }
}

/** Sample prompts offered under the hub composer. */
export const AGENT_HUB_SAMPLE_PROMPTS: { label: string; icon: string; prompt: string }[] = [
  {
    label: "Answer from our docs",
    icon: "menu_book",
    prompt: "Answer questions from our product documentation and link to the page each answer came from.",
  },
  {
    label: "Query a database",
    icon: "database",
    prompt: "Answer questions about our data by running read-only queries on the application database and summarising the results.",
  },
  {
    label: "Work in a web app",
    icon: "web",
    prompt: "Log in to our web app, follow a checklist of steps, and report anything that looks broken.",
  },
  {
    label: "Jira product manager",
    icon: "task_alt",
    prompt: "Act as a product manager for our Jira project. Turn rough ideas into clear user stories with acceptance criteria, check Jira for duplicates first, and create the issues once I approve them. Also summarise what is in progress, blocked or overdue when I ask. Use our Jira tools.",
  },
];

/** "provider:model" -> "model" for compact display. */
export function shortModelLabel(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "";
  const separator = value.indexOf(":");
  if (separator < 0) return value.trim();
  // A CLI agent on its default model is saved as `<cli>:`, so name the CLI.
  return value.slice(separator + 1).trim() || value.slice(0, separator).trim();
}

/** The first sentences of a system prompt, with Markdown formatting removed. */
export function summarizeSystemPrompt(prompt: unknown, maxItems = 4, maxLength = 160): string[] {
  if (typeof prompt !== "string" || !prompt.trim()) return [];
  const clean = (line: string) => line
    .replace(/`{1,3}/g, "")
    .replace(/\*\*|__/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  const clip = (line: string) => line.length > maxLength ? `${line.slice(0, maxLength - 1).trimEnd()}…` : line;
  const prose = clean(prompt.split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => !line.startsWith("#") && !line.startsWith(">"))
    .map((line) => line.replace(/^(?:[-*+]|\d+[.)])\s+/, ""))
    .join(" "));
  const sentences = prose.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g)?.map((sentence) => sentence.trim()).filter(Boolean) ?? [];
  return sentences.slice(0, maxItems).map(clip);
}

/** Static sparkline heights for the card footer until session analytics are wired in. */
export function staticActivityBars(seed: number): number[] {
  const base = [7, 12, 10, 15, 20, 17, 22];
  return base.map((height, index) => Math.max(5, Math.min(22, height + (((seed + index * 7) % 5) - 2))));
}

export function relativeTime(value: string | undefined): string {
  const time = value ? Date.parse(value) : NaN;
  if (!Number.isFinite(time)) return "just now";
  const seconds = Math.max(0, Math.round((Date.now() - time) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(time).toLocaleDateString();
}
