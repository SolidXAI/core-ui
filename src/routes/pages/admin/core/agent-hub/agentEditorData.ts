/** Pure helpers for the agent detail page. */

/** Rough size of a prompt; real counts depend on the model's tokenizer. */
export const estimatedTokens = (text: string) => Math.ceil(text.trim().length / 4);

/** The text typed after a "/" that starts a word at the caret, or null when there is none. */
export function slashQuery(text: string, caret: number): string | null {
  return /(?:^|\s)\/([\w.-]*)$/.exec(text.slice(0, caret))?.[1] ?? null;
}

/** Puts the reference in backticks at the caret, replacing the "/query" typed from `start` on. */
export function insertReference(text: string, caret: number, query: string, name: string, start = caret - query.length - 1): { text: string; caret: number } {
  const reference = `${/\S$/.test(text.slice(0, start)) && start === caret ? " " : ""}\`${name}\``;
  return { text: text.slice(0, start) + reference + text.slice(caret), caret: start + reference.length };
}

export type SessionTone = "ok" | "accent" | "warn" | "error" | "neutral";

export function sessionStatus(status: unknown, ended: boolean): { label: string; tone: SessionTone } {
  const value = String(status ?? "").toLowerCase();
  switch (value) {
    case "active": return { label: "Idle", tone: "neutral" };
    case "running": return { label: "Running", tone: "warn" };
    case "queued": return { label: "Queued", tone: "neutral" };
    case "awaiting_input": return { label: "Needs input", tone: "accent" };
    case "awaiting_approval": return { label: "Needs approval", tone: "accent" };
    case "completed": case "succeeded": return { label: "Completed", tone: "ok" };
    case "failed": case "error": return { label: "Failed", tone: "error" };
    case "": return { label: ended ? "Ended" : "Open", tone: "neutral" };
    default: return { label: value.charAt(0).toUpperCase() + value.slice(1).replace(/[_-]+/g, " "), tone: "neutral" };
  }
}

/** 950 -> "950", 18200 -> "18.2k", 1400000 -> "1.4M". */
export function compactNumber(value: unknown): string {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number)) return "0";
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(number).replace("K", "k");
}

export function jobStatus(status: unknown): { label: string; tone: SessionTone } {
  const value = String(status ?? "").toLowerCase();
  if (value === "succeeded" || value === "completed") return { label: "Done", tone: "ok" };
  if (value === "awaiting_input") return { label: "Waiting for an answer", tone: "accent" };
  return sessionStatus(value || "queued", false);
}

export function processStatus(status: unknown): { label: string; tone: SessionTone } {
  const value = String(status ?? "").toLowerCase();
  switch (value) {
    case "ready": return { label: "Running", tone: "ok" };
    case "starting": return { label: "Starting", tone: "warn" };
    case "draining": return { label: "Stopping", tone: "warn" };
    case "failed": return { label: "Failed to start", tone: "error" };
    case "dead": return { label: "Stopped responding", tone: "error" };
    default: return { label: value ? value.charAt(0).toUpperCase() + value.slice(1).replace(/[_-]+/g, " ") : "Unknown", tone: "neutral" };
  }
}

/** 842 -> "842 ms", 30012 -> "30s", 250000 -> "4m 10s", 7500000 -> "2h 5m". */
export function duration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return ms < 10_000 ? `${(ms / 1000).toFixed(1)}s` : `${seconds}s`;
  const units: [number, string][] = [[Math.floor(seconds / 86400), "d"], [Math.floor(seconds / 3600) % 24, "h"], [Math.floor(seconds / 60) % 60, "m"], [seconds % 60, "s"]];
  const first = units.findIndex(([amount]) => amount > 0);
  return units.slice(first, first + 2).filter(([amount]) => amount > 0).map(([amount, unit]) => `${amount}${unit}`).join(" ");
}

export type AgentEventRecord = {
  id: number; eventType?: string | null; toolName?: string | null; content?: string | null; toolArguments?: string | null; toolOutput?: string | null; toolReturncode?: number | null;
  durationMs?: number | null; cost?: number | null; inputTokens?: number | null; outputTokens?: number | null; createdAt?: string | null; eventData?: unknown;
};

/** The events that tell what happened. The rest is about how: requests to the model, retries, step counters. */
export const KEY_EVENT_TYPES = [
  "UserMessage", "SkillActivation", "ToolCalling", "ToolResult", "McpToolCalling", "McpToolResult", "HumanRequestCreated", "HumanRequestAnswered", "TurnCompleteEvent",
  "AgentError", "ExecutionCancelled", "LimitsExceeded", "InputsMissing", "ContextCompacted", "ContextCompactionFailed", "SessionMoved", "Notice",
];

/** Joins every tool call with its result, so one row holds what was asked and what came back. A call without a result stays. */
export function joinToolCalls(events: AgentEventRecord[]): AgentEventRecord[] {
  const rows: AgentEventRecord[] = [];
  for (const event of events) {
    const type = String(event.eventType ?? "");
    if (type.endsWith("ToolResult")) {
      const calling = type.replace("Result", "Calling");
      const at = rows.findIndex((row) => row.eventType === calling && row.toolName === event.toolName);
      if (at >= 0) {
        rows[at] = { ...event, toolArguments: event.toolArguments ?? rows[at].toolArguments, createdAt: rows[at].createdAt };
        continue;
      }
    }
    rows.push(event);
  }
  return rows;
}

export function eventDataOf(event: AgentEventRecord): Record<string, any> {
  try {
    const data = typeof event.eventData === "string" ? JSON.parse(event.eventData) : event.eventData;
    return data && typeof data === "object" ? data as Record<string, any> : {};
  } catch { return {}; }
}

export type EventKind = "user" | "reply" | "tool" | "skill" | "question" | "error" | "other";

/** What an event is, in words. `toolLabel` turns a tool's technical name into a readable one. */
export function describeEvent(event: AgentEventRecord, toolLabel: (name: string) => string): { kind: EventKind; title: string; text: string } {
  const data = eventDataOf(event);
  const content = event.content?.trim() ?? "";
  const type = String(event.eventType ?? "");
  switch (type) {
    case "UserMessage": return { kind: "user", title: "User", text: content };
    case "TurnCompleteEvent": case "AgentComplete": return { kind: "reply", title: "Reply", text: content };
    case "ToolCalling": case "McpToolCalling": return { kind: "tool", title: toolLabel(event.toolName ?? "") || "Tool", text: event.toolArguments?.trim() ?? "" };
    case "ToolResult": case "McpToolResult": return { kind: "tool", title: toolLabel(event.toolName ?? "") || "Tool", text: event.toolOutput?.trim() ?? "" };
    case "SkillActivation": return { kind: "skill", title: "Loaded a skill", text: Array.isArray(data.skills) ? data.skills.map((name: unknown) => toolLabel(String(name))).join(", ") : content };
    case "HumanRequestCreated": return { kind: "question", title: data.kind === "approval" ? "Asked for approval" : "Asked a question", text: content };
    case "HumanRequestAnswered": return { kind: "question", title: "Got an answer", text: content || String(data.answer ?? "") };
    case "AgentError": return { kind: "error", title: "Stopped with an error", text: content };
    case "ExecutionCancelled": return { kind: "error", title: "Stopped by the user", text: "" };
    case "LimitsExceeded": return { kind: "error", title: "Reached a limit", text: data.kind ? `The ${String(data.kind).replace(/_/g, " ")} limit` : content };
    case "InputsMissing": return { kind: "question", title: "Inputs are missing", text: Array.isArray(data.names) ? data.names.join(", ") : content };
    case "ContextCompacted": return { kind: "other", title: "Shortened the conversation", text: content };
    case "SessionMoved": return { kind: "other", title: "Moved to another process", text: "" };
    case "Notice": return { kind: "other", title: "Notice", text: content || String(data.message ?? "") };
    default: return { kind: /error|failed/i.test(type) ? "error" : "other", title: type.replace(/Event$/, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^(.)(.*)$/, (_, first, rest) => first + rest.toLowerCase()).replace(/\bllm\b/i, "LLM") || "Event", text: content || event.toolName || "" };
  }
}
