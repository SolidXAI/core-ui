const wholeNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const cost = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compactNumber = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });

export function formatCost(amount: number) {
  return cost.format(amount);
}

export function formatCount(count: number) {
  return (count >= 1_000 ? compactNumber : wholeNumber).format(count);
}

export function formatTokens(count: number) {
  return (count >= 1_000_000 ? compactNumber : wholeNumber).format(count);
}

export function formatDurationMs(duration: number) {
  return wholeNumber.format(duration);
}

/** Plain names for AgentHub runtime event types; unknown types are split into words. */
const EVENT_TYPE_LABELS: Record<string, string> = {
  SessionStarted: "Session started", SessionMoved: "Session moved", UserMessage: "User message",
  AgentStarted: "Run started", AgentComplete: "Run completed", AgentError: "Run failed", ExecutionCancelled: "Run cancelled",
  TurnCompleteEvent: "Turn completed", StepStarted: "Step started", StepComplete: "Step completed",
  LlmRequest: "Model request", LlmRawResponse: "Model response", LlmComplete: "Model call completed", LlmToken: "Streamed text",
  FastLlmRequest: "Fast model request", FastLlmResponse: "Fast model response",
  ToolCalling: "Tool call", ToolProgress: "Tool progress", ToolResult: "Tool result",
  McpToolCalling: "MCP tool call", McpToolResult: "MCP tool result", SkillActivation: "Skill loaded",
  HumanRequestCreated: "Human request created", HumanRequestAnswered: "Human request answered",
  InputsMissing: "Inputs missing", InputsResolved: "Inputs filled in", LimitsExceeded: "Limit reached",
  ContextCompacted: "History compacted", ContextCompactionFailed: "History compaction failed",
};

export function eventTypeLabel(type: string): string {
  if (EVENT_TYPE_LABELS[type]) return EVENT_TYPE_LABELS[type];
  const words = type.replace(/Event$/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : type;
}
