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
