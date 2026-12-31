import type { AgentChatWidgetMetadata } from "../../../types/extension-registry";

/**
 * Shared types for the SolidX Agent chat (launcher, window, thread).
 *
 * Wire format: every agent payload carries `event_type` and `event_data`. When
 * `event_data.widget` names a registered chat widget, that widget renders the event;
 * otherwise the event is rendered by the default widget for its `event_type`.
 * (Legacy frames `{ type, data }` are normalised to the same shape.)
 * The widget contract itself (SolidChatWidgetProps) lives in types/solid-core.d.ts.
 */

/** Page context passed with a prompt so the agent knows where the user is. */
export type AgentContext = {
    module?: string;
    model?: string;
    recordId?: string | number;
    route?: string;
    [key: string]: unknown;
};

export type AgentJson = null | boolean | number | string | AgentJson[] | { [key: string]: AgentJson };
export type AgentMessageContext = {
    schemaVersion: 1;
    namespaces: Record<string, { context: AgentJson; revision: string; displaySummary?: string }>;
};

export type AgentMode = "bubble" | "compact" | "docked" | "maximized";

/** AgentHub is the sole live runtime. Keep the wire spelling stable. */
export type AgentRuntimeType = "agentHub";
/** Historical session provenance, never used to select a live backend. */
export type AgentSessionRuntime = AgentRuntimeType | "solidx" | null;
export type AgentEventSource = {
    conversationId: string;
    agentUrl: string;
    agentName?: string;
    isHostConversation: boolean;
};
export type AgentModelAssignment = { provider: string; model: string } | null;
export type AgentModelAssignments = { reasoning: AgentModelAssignment; fast: AgentModelAssignment };
/** @deprecated Use AgentRuntimeType. */
export type AgentType = AgentRuntimeType;

/**
 * The sign-in state the provider menu shows. "unknown": the agent checked but got no clear answer (its `message`
 * says why); "error": the agent itself could not be asked.
 */
export type AgentProviderAuthStatus = "checking" | "authenticated" | "unauthenticated" | "unknown" | "error";

/** A provider's sign-in as the agent reports it; "unknown" means not checked yet, or no clear answer. */
export interface AgentProviderSignIn {
    status: "authenticated" | "unauthenticated" | "unknown";
    label?: string;
}

export interface AgentProviderInfo {
    id: string;
    name: string;
    installed: boolean;
    /** From the agent: "ready" (installed and signed in), "warning" (sign-in not checked or unclear), "error" (not installed, or signed out). */
    status?: "ready" | "warning" | "error";
    auth?: AgentProviderSignIn;
    /** Why the provider is not ready, such as the command that signs it in. */
    message?: string;
    checked_at?: string;
    version?: string | null;
    default_model?: string;
    /** How the agent reached it: "path", "npx", "override", "native" (SolidX) or "missing". */
    source?: string;
    /** The CLI the agent checked (the vendor's own CLI when an adapter sits in front of it). */
    executable?: string;
    /** The folder the agent keeps this CLI's login in; empty when the CLI uses the user's own folder. */
    config_dir?: string;
    /** False when turned off on the Providers page: listed there, but chats cannot use it. */
    enabled?: boolean;
    /** True while AgentHub checks its sign-in in the background: ask again for the answer. */
    checking?: boolean;
    /** Kept by the chat UI, not sent by the agent: the sign-in state the provider menu shows. */
    authenticated?: boolean | null;
    authStatus?: AgentProviderAuthStatus;
}

export interface ReasoningEffortInfo {
    id: string;
    name: string;
    description?: string;
}

export interface SpeedTierInfo {
    id: string;
    name: string;
    description?: string;
}

export interface ProviderModelInfo {
    id: string;
    name: string;
    is_default?: boolean;
    description?: string;
    supports_vision?: boolean;
    supports_image?: boolean;
    supports_images?: boolean;
    capabilities?: {
        input?: {
            image?: boolean;
            [key: string]: any;
        };
        [key: string]: any;
    };
    reasoning_efforts?: ReasoningEffortInfo[];
    default_reasoning?: string;
    supports_thinking?: boolean;
    speed_tiers?: SpeedTierInfo[];
    default_speed?: string;
    supports_fast?: boolean;
}

export type AgentConnection = "idle" | "connecting" | "open" | "reconnecting" | "offline" | "blocked";

export interface AgentUsageStats {
    totalCost: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    totalTokens: number;
    contextTokens: number;
    contextLimit: number;
    /** Context size at which the runtime compacts automatically (AgentHub); null when it does not. */
    compactAt?: number | null;
}

/** An external connection the chat works with, chosen when it started. */
export type AgentChatConnection = { input: string; providerCode: string; name: string; externalAccountName?: string | null };

/** A slash command advertised by the agent in `session_started`. */
/** A slash command; ``hint`` says what argument it takes, when the agent says so. */
export type AgentCommand = { name: string; description?: string; hint?: string };

// ── Inbound ───────────────────────────────────────────────────────────────────

/** A frame as it arrives on the socket or from session history (before normalisation). */
export type AgentWireFrame = {
    event_type?: string;
    event_data?: Record<string, any>;
    type?: string;
    data?: Record<string, any>;
    session_id?: string;
    history_session_id?: string;
    [key: string]: any;
};

/** The normalised event every reducer and widget works with. */
export type AgentChatEvent = {
    eventType: string;
    eventData: Record<string, any>;
    /** Top-level fields of the frame (session_id, history_session_id, commands, ...). */
    frame: AgentWireFrame;
};

/** Event types the chat knows by name. Anything else is still rendered (via its widget or the fallback). */
export const AgentEventTypes = {
    sessionStarted: "session_started",
    sessionEnded: "session_ended",
    sessionUpdated: "session_updated",
    userMessage: "UserMessage",
    agentStarted: "AgentStarted",
    agentThinking: "AgentThinking",
    stepStarted: "StepStarted",
    stepComplete: "StepComplete",
    llmToken: "LlmToken",
    llmComplete: "LlmComplete",
    toolCalling: "ToolCalling",
    toolProgress: "ToolProgress",
    toolResult: "ToolResult",
    turnComplete: "TurnCompleteEvent",
    turnCompleteLegacy: "turn_complete",
    agentComplete: "AgentComplete",
    executionCancelled: "ExecutionCancelled",
    executionCancelledLegacy: "execution_cancelled",
    agentError: "AgentError",
    error: "error",
    contextCompacted: "ContextCompacted",
    llmRetry: "LlmRetry",
    inputsResolved: "InputsResolved",
    inputsMissing: "InputsMissing",
} as const;

// ── Outbound ──────────────────────────────────────────────────────────────────

export type WidgetReply = { widgetId: string; value: unknown };

/** A file sent inline with a message: text files as text, images base64-encoded (no data: prefix). */
export type AgentAttachmentPayload = {
    name: string;
    mimeType: string;
    size: number;
    encoding: "text" | "base64";
    content: string;
};

/** What the thread shows for an attachment (history only has name/type/size). */
export type AgentAttachmentMeta = {
    mediaId?: number;
    name: string;
    mimeType: string;
    size: number;
    /** data: URL for image thumbnails of files attached in this browser session. */
    previewUrl?: string;
    /** Stored copy in Solid media storage (resolved when a conversation is reopened). */
    url?: string;
};

export type AgentAttachment = { payload: AgentAttachmentPayload; meta: AgentAttachmentMeta; file: File };
export type AgentUploadedAttachment = { id: number; name: string; mimeType: string; size: number };

export type AgentSessionOptions = {
    fast?: boolean;
    reasoning?: string;
    speed?: string;
};

export type AgentAction =
    // provider_chosen: the user picked this provider (New chat, provider menu); the chat did not open on its own.
    | ({ action: "start_session"; widget_catalog?: AgentChatWidgetMetadata[]; provider?: string; model?: string; runtime?: AgentRuntimeType; provider_chosen?: boolean } & AgentSessionOptions)
    | ({ action: "resume_session"; session_id: string; widget_catalog?: AgentChatWidgetMetadata[]; provider?: string; model?: string; runtime?: AgentRuntimeType } & AgentSessionOptions)
    | ({ action: "update_session"; session_id: string; provider?: string; model?: string; runtime?: AgentRuntimeType } & AgentSessionOptions)
    | ({
          action: "message";
          session_id: string;
          content: string;
          source?: "composer" | "sdk" | "prefill" | "widget";
          message_context?: AgentMessageContext;
          inputs?: Record<string, unknown>;
          widget_reply?: WidgetReply | null;
          attachments?: AgentAttachmentPayload[] | AgentUploadedAttachment[];
          provider?: string;
          model?: string;
      } & AgentSessionOptions)
    | ({ action: "human_response"; session_id: string; request_id: number; text: string } & ({ choice: string } | { option_id: string }))
    | { action: "cancel"; session_id: string }
    | { action: "end_session"; session_id: string }
    /** `stream` numbers this subscription; the runtime echoes it on the frames it sends for it. */
    | { action: "browser_preview_start"; session_id: string; stream: number; size?: "sharp" }
    | { action: "browser_preview_stop" | "browser_control_request"; session_id: string }
    | { action: "browser_control_release"; session_id: string; note?: string | null }
    | { action: "browser_input"; session_id: string; event: AgentBrowserInputEvent };

/** Modifier bits of a live-view input event: Alt 1, Ctrl 2, Meta 4, Shift 8. */
export type AgentBrowserInputEvent =
    | { kind: "mouse"; type: "mousePressed" | "mouseReleased" | "mouseMoved"; x: number; y: number;
        button: "none" | "left" | "middle" | "right"; clickCount?: number; modifiers: number }
    | { kind: "wheel"; x: number; y: number; deltaX: number; deltaY: number; modifiers: number }
    | { kind: "key"; type: "keyDown" | "keyUp" | "char"; key: string; code: string; keyCode: number; modifiers: number; text?: string }
    | { kind: "navigation"; action: "back" | "forward" | "refresh" }
    | { kind: "navigation"; url: string };

/** A file a tool returned (a screenshot or a download), stored as SolidX media on the ToolResult event. */
export type AgentToolFile = {
    mediaId?: number;
    name: string;
    mimeType: string;
    size?: number;
    /** Fetchable URL, set once the stored media is resolved. */
    url?: string;
};

// ── Thread items ──────────────────────────────────────────────────────────────

/**
 * One rendered entry in the thread. `eventData` is the (accumulated) event payload handed to
 * the widget; `widget` is set when the agent named one, otherwise the default for `eventType`.
 */
export type AgentChatItem = {
    id: string;
    at: number;
    eventType: string;
    eventData: Record<string, any>;
    widget?: string;
    widgetId?: string;
    /** Live items (a running tool, a streaming reply) are still updating. */
    live?: boolean;
    /** A final widget accepts no more updates or replies. */
    final?: boolean;
};

/** Options for `solidAgent.open`. */
export type SolidAgentOpenOptions = {
    prompt?: string;
    /** Send the prompt without the user pressing Enter. Held until the user is signed in to the agent. */
    autoSend?: boolean;
    /** Start a fresh chat session before placing the prompt (like the header's "New chat"). A reply
     *  still streaming in the old session keeps running there and stays in its history. */
    newSession?: boolean;
    context?: AgentContext;
    mode?: Exclude<AgentMode, "bubble">;
    agentName?: string;
    agentId?: number;
};
