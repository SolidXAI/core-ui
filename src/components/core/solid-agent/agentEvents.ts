import { describeToolArgs, isLlmMetadata, parseToolResult } from "./agentFormat";
import { parseWidgetContent, isSameAssistantContent } from "./thread/inlineWidget";
export { isSameAssistantContent };
import { AgentEventTypes, type AgentChatConnection, type AgentChatEvent, type AgentChatItem, type AgentCommand, type AgentUsageStats, type AgentWireFrame } from "./types";
import { humanReviewAnswerItem, humanReviewId, humanReviewItem, isHumanReviewKind, type HumanReview } from "./humanReview";
import { normalizeToolFiles } from "./toolFiles";

/**
 * Turns agent events into thread items. Used by agentSlice for live socket frames and by the
 * history loader for stored events, so both render identically.
 *
 * Rule: if `event_data.widget` is present the event becomes (or updates) a widget item rendered
 * by that registered widget; otherwise the `event_type` switch below decides what, if anything,
 * to add, and the thread renders it with the default widget for its type.
 */

/** The slice of chat state this reducer reads and writes (agentSlice state satisfies it). */
export type AgentThreadState = {
    items: AgentChatItem[];
    sessionId: string | null;
    historySessionId: string | null;
    /** The open session was cancelled; the agent accepts no more messages in it. */
    sessionCancelled: boolean;
    commands: AgentCommand[];
    /** The external connections this chat works with. */
    connections: AgentChatConnection[];
    /** How often the agent asked for its inputs since they were last complete. */
    inputRequests: number;
    working: boolean;
    thinking: boolean;
    loadingHistory: boolean;
    loadingOlder: boolean;
    olderHistoryFailed: boolean;
    authError: string | null;
    liveToolId: string | null;
    streamingId: string | null;
    turnStreamed: boolean;
    usage: AgentUsageStats | null;
    pendingReview: HumanReview | null;
    pendingReviews: Array<{ request: HumanReview; at: number }>;
    reviewSubmitting: boolean;
    reviewResuming: boolean;
};

/** Why a turn that did not end normally stopped, in words for the user (the CLI's own stop reasons). */
const STOP_REASON_NOTICES: Record<string, string> = {
    max_tokens: "The answer was cut off: the model reached its output limit.",
    max_turn_requests: "The answer was cut off: the model reached its limit of steps for one turn.",
    refusal: "The model declined to answer this request.",
};

/** A short note in the thread (the same look as "Stopped."), shown once even if the live frame and the stored event both arrive. */
function pushNotice(state: AgentThreadState, message: string, at: number, standalone = false) {
    const last = state.items[state.items.length - 1];
    if (last?.eventType === AgentEventTypes.executionCancelled && last.eventData?.message === message) return;
    // `standalone` keeps the note out of the collapsed "Worked for" group (see AgentThread), for a note that is not part of any work.
    state.items.push({
        id: nextItemId("notice"), at, eventType: AgentEventTypes.executionCancelled,
        eventData: standalone ? { message, standalone: true } : { message },
    });
}

export function createThreadState(): AgentThreadState {
    return {
        items: [],
        sessionId: null,
        historySessionId: null,
        sessionCancelled: false,
        commands: [],
        connections: [],
        inputRequests: 0,
        working: false,
        thinking: false,
        loadingHistory: false,
        loadingOlder: false,
        olderHistoryFailed: false,
        authError: null,
        liveToolId: null,
        streamingId: null,
        turnStreamed: false,
        usage: null,
        pendingReview: null,
        pendingReviews: [],
        reviewSubmitting: false,
        reviewResuming: false,
    };
}

/** Accepts `{ event_type, event_data }` (current) and `{ type, data }` (legacy) frames. */
export function normalizeAgentFrame(frame: AgentWireFrame): AgentChatEvent {
    const eventType = frame.event_type ?? frame.type ?? "";
    const raw = frame.event_data ?? frame.data ?? {};
    const eventData = typeof raw === "object" && raw !== null ? raw : { value: raw };
    return { eventType, eventData, frame };
}

/**
 * Tool name, outcome and call id of a ToolResult event. The name falls back to the preceding
 * ToolCalling event's; the outcome comes from the return code, else the event's own status.
 */
export function describeToolResult(event: AgentChatEvent, previousToolName: string | null = null) {
    const { eventData, frame } = event;
    const name = eventData.tool_name ?? frame.tool_name ?? previousToolName;
    const returncode = eventData.returncode ?? eventData.tool_returncode ?? frame.returncode;
    const status: string = typeof returncode === "number"
        ? (returncode === 0 ? "completed" : "failed")
        : typeof eventData.status === "string" && eventData.status ? eventData.status
            : eventData.error ? "failed" : "completed";
    const callId = eventData.tool_call_id ?? eventData.toolCallId ?? frame.tool_call_id;
    return {
        toolName: typeof name === "string" && name ? name : null,
        status,
        toolCallId: typeof callId === "string" && callId ? callId : null,
    };
}

let seq = 0;
export const nextItemId = (prefix: string) => `${prefix}-${Date.now()}-${++seq}`;

function findItem(state: AgentThreadState, id: string | null) {
    return id ? state.items.find((item) => item.id === id) ?? null : null;
}

function freezeLiveTool(state: AgentThreadState) {
    const tool = findItem(state, state.liveToolId);
    if (tool) tool.live = false;
    state.liveToolId = null;
}

function stopStreaming(state: AgentThreadState) {
    const streaming = findItem(state, state.streamingId);
    if (streaming) streaming.live = false;
    state.streamingId = null;
}

function endTurn(state: AgentThreadState) {
    freezeLiveTool(state);
    stopStreaming(state);
    state.working = false;
    state.thinking = false;
    state.reviewResuming = false;
}

function activatePendingReview(state: AgentThreadState, request: HumanReview, at: number) {
    const existing = findItem(state, humanReviewId(request.requestId));
    const item = humanReviewItem(request, existing?.at ?? at, false);
    if (existing) Object.assign(existing, item);
    else state.items.push(item);
    state.pendingReview = request;
    state.reviewSubmitting = false;
    endTurn(state);
}

function advancePendingReview(state: AgentThreadState, resolvedId: number, fallbackAt: number, nextWorking: boolean) {
    state.pendingReviews = state.pendingReviews.filter((entry) => entry.request.requestId !== resolvedId);
    if (state.pendingReview?.requestId !== resolvedId) return;
    const next = state.pendingReviews[0];
    if (next) {
        activatePendingReview(state, next.request, next.at || fallbackAt);
        return;
    }
    state.pendingReview = null;
    state.reviewSubmitting = false;
    state.working = nextWorking;
    state.reviewResuming = nextWorking;
}

/**
 * ``fromSnapshot``: the request comes with the session's own state (session started or updated, after a reconnect).
 * The server knows best which approval is open: a different card still open here is stale, and is closed.
 */
function setPendingReview(state: AgentThreadState, data: Record<string, any> | null, at: number, fromSnapshot = false) {
    const requestId = data?.request_id ?? data?.requestId;
    if (!data || !Number.isInteger(requestId) || typeof data.question !== "string" || !isHumanReviewKind(data.kind)) {
        if (state.pendingReview) {
            const previous = findItem(state, humanReviewId(state.pendingReview.requestId));
            if (previous) previous.final = true;
        }
        state.pendingReview = null;
        state.pendingReviews = [];
        state.reviewSubmitting = false;
        return;
    }
    const request: HumanReview = {
        requestId, kind: data.kind, question: data.question, options: data.options,
        context: data.context ?? null, toolName: data.tool_name ?? data.toolName ?? null,
        toolArguments: data.tool_arguments ?? data.toolArguments ?? null,
    };
    if (fromSnapshot && state.pendingReview && state.pendingReview.requestId !== requestId) {
        const stale = state.pendingReview.requestId;
        const previous = findItem(state, humanReviewId(stale));
        if (previous) previous.final = true;
        state.pendingReviews = state.pendingReviews.filter((entry) => entry.request.requestId !== stale);
        state.pendingReview = null;
    }
    const queuedIdx = state.pendingReviews.findIndex((entry) => entry.request.requestId === requestId);
    if (queuedIdx >= 0) state.pendingReviews[queuedIdx] = { request, at: state.pendingReviews[queuedIdx].at };
    else state.pendingReviews.push({ request, at });

    // Only replace the active card if none is open (or updating the currently open card);
    // concurrent approvals wait in pendingReviews so earlier cards aren't disabled before being answered.
    if (!state.pendingReview || state.pendingReview.requestId === requestId) {
        activatePendingReview(state, request, at);
    }
}

/**
 * A snapshot listing every open review (``pendingRequests``, oldest first) replaces the queue: cards the server no
 * longer lists are closed, the rest keep their place, and the open card stays open while it is still listed.
 */
function setPendingReviewsSnapshot(state: AgentThreadState, list: unknown[], at: number) {
    const valid = list.filter((data): data is Record<string, any> => {
        const entry = data as Record<string, any> | null;
        return !!entry && Number.isInteger(entry.request_id ?? entry.requestId) && typeof entry.question === "string"
            && isHumanReviewKind(entry.kind);
    });
    if (!valid.length) {
        setPendingReview(state, null, at, true);
        return;
    }
    const listed = new Set(valid.map((data) => data.request_id ?? data.requestId));
    const known = [...state.pendingReviews.map((entry) => entry.request.requestId),
        ...(state.pendingReview ? [state.pendingReview.requestId] : [])];
    for (const requestId of known) {
        if (listed.has(requestId)) continue;
        const stale = findItem(state, humanReviewId(requestId));
        if (stale) stale.final = true;
    }
    const keepOpen = state.pendingReview && listed.has(state.pendingReview.requestId) ? state.pendingReview.requestId : null;
    const previousAt = new Map(state.pendingReviews.map((entry) => [entry.request.requestId, entry.at]));
    state.pendingReviews = [];
    state.pendingReview = keepOpen === null ? null : state.pendingReview;
    for (const data of valid) {
        const requestId = data.request_id ?? data.requestId;
        state.pendingReviews.push({ request: { requestId, kind: data.kind, question: data.question, options: data.options,
            context: data.context ?? null, toolName: data.tool_name ?? data.toolName ?? null,
            toolArguments: data.tool_arguments ?? data.toolArguments ?? null }, at: previousAt.get(requestId) ?? at });
    }
    const open = state.pendingReviews.find((entry) => entry.request.requestId === keepOpen) ?? state.pendingReviews[0];
    activatePendingReview(state, open.request, open.at);
}

/**
 * Applies the context-window figures AgentHub sends on StepComplete and ContextCompacted, so the
 * usage ring follows a long turn instead of updating only when it ends.
 */
function applyContextWindow(state: AgentThreadState, data: Record<string, any>, tokens?: unknown) {
    const limit = data.context_limit ?? data.context_window;
    if (typeof limit !== "number" || limit <= 0) return;
    const used = tokens ?? data.context_tokens;
    const compactAt = data.compaction_threshold !== undefined ? data.compaction_threshold : data.trigger_tokens;
    state.usage = {
        ...(state.usage ?? { totalCost: 0, totalInputTokens: 0, totalOutputTokens: 0, totalTokens: 0, contextTokens: 0, contextLimit: 0 }),
        contextLimit: limit,
        ...(typeof used === "number" && used >= 0 ? { contextTokens: used } : {}),
        ...(compactAt !== undefined ? { compactAt: typeof compactAt === "number" && compactAt > 0 ? compactAt : null } : {}),
    };
}

function lastAssistantText(state: AgentThreadState): string | undefined {
    for (let i = state.items.length - 1; i >= 0; i--) {
        const item = state.items[i];
        if (item.eventType === AgentEventTypes.llmComplete && !item.widget) return item.eventData.content;
        if (item.eventType === AgentEventTypes.userMessage) return undefined;
    }
    return undefined;
}


function pushAssistantText(state: AgentThreadState, content: string, at: number) {
    freezeLiveTool(state);
    state.items.push({ id: nextItemId("llm"), at, eventType: AgentEventTypes.llmComplete, eventData: { content } });
}

/** Adds or updates the widget item named by `event_data.widget`. */
function applyWidgetEvent(state: AgentThreadState, event: AgentChatEvent, at: number) {
    const { eventType, eventData } = event;
    const widgetId: string = eventData.widgetId ?? eventData.widget_id ?? nextItemId(eventType || "widget");
    const existing = state.items.find((item) => item.widgetId === widgetId);
    if (existing) {
        if (existing.final) return;
        existing.eventType = eventType;
        existing.eventData = eventData;
        existing.widget = eventData.widget;
        existing.final = !!eventData.final;
        return;
    }
    freezeLiveTool(state);
    stopStreaming(state);
    state.items.push({ id: nextItemId("w"), at, eventType, eventData, widget: eventData.widget, widgetId, final: !!eventData.final });
    state.thinking = false;
}

/**
 * Applies one event. `replay` is true when rebuilding from stored history: user messages then
 * come from the event stream (live ones are added locally when the user sends them).
 */
export function applyAgentEvent(state: AgentThreadState, event: AgentChatEvent, replay = false, at = Date.now()) {
    const { eventType, eventData, frame } = event;
    const hasWidget = typeof eventData.widget === "string" && eventData.widget.length > 0;

    if (hasWidget) {
        applyWidgetEvent(state, event, at);
        // Widget events still close the turn when they are end-of-turn events.
        switch (eventType) {
            case AgentEventTypes.turnComplete:
            case AgentEventTypes.turnCompleteLegacy:
            case AgentEventTypes.executionCancelled:
            case AgentEventTypes.executionCancelledLegacy:
            case AgentEventTypes.agentError:
            case AgentEventTypes.error:
                endTurn(state);
                break;
        }
        return;
    }

    switch (eventType) {
        case AgentEventTypes.sessionStarted: {
            const sessionId = frame.session_id ?? eventData.session_id ?? null;
            state.sessionId = sessionId;
            state.historySessionId = frame.history_session_id ?? eventData.history_session_id ?? sessionId;
            const commands = frame.commands ?? eventData.commands;
            if (Array.isArray(commands)) state.commands = commands;
            const connections = frame.connections ?? eventData.connections;
            if (Array.isArray(connections)) state.connections = connections;
            const limit = frame.context_limit ?? eventData.context_limit ?? 0;
            if (limit > 0) {
                const inTok = frame.total_input_tokens ?? eventData.total_input_tokens ?? 0;
                const outTok = frame.total_output_tokens ?? eventData.total_output_tokens ?? 0;
                state.usage = {
                    totalCost: frame.total_cost ?? eventData.total_cost ?? 0,
                    totalInputTokens: inTok,
                    totalOutputTokens: outTok,
                    totalTokens: frame.total_tokens ?? eventData.total_tokens ?? (inTok + outTok),
                    contextTokens: frame.context_tokens ?? eventData.context_tokens ?? 0,
                    contextLimit: limit,
                    compactAt: frame.compaction_threshold ?? eventData.compaction_threshold ?? null,
                };
            }
            state.authError = null;
            const status = frame.status ?? eventData.status;
            state.sessionCancelled = status === "cancelled";
            if (status === "running") {
                state.working = true;
                state.thinking = true;
            } else if (status === "idle" || status === "active" || status === "completed" || status === "stopped") {
                state.working = false;
                state.thinking = false;
            }
            if ("pendingRequest" in frame || "pendingRequest" in eventData || "pendingRequests" in frame || "pendingRequests" in eventData || "status" in frame || "status" in eventData) {
                const allPending = frame.pendingRequests ?? eventData.pendingRequests;
                if (Array.isArray(allPending)) setPendingReviewsSnapshot(state, allPending, at);
                else setPendingReview(state, frame.pendingRequest ?? eventData.pendingRequest ?? null, at, true);
                if (status !== undefined) {
                    state.working = status === "queued" || status === "running";
                    state.reviewResuming = state.working && !state.pendingReview;
                }
            }
            break;
        }

        case "human_request":
        case "HumanReviewRequested":
            setPendingReview(state, eventData, at);
            break;

        case "human_response_submitting":
            state.reviewSubmitting = true;
            break;

        case "HumanReviewCancelled": {
            const id = eventData.request_id;
            if (!Number.isInteger(id)) break;
            const question = findItem(state, humanReviewId(id));
            if (question) {
                question.final = true;
                question.eventData.hint = "Permission request cancelled.";
            }
            advancePendingReview(state, id, at, !replay);
            if (!state.pendingReview) state.reviewResuming = false;
            break;
        }

        case "human_response_accepted":
        case "HumanReviewAnswered": {
            const id = eventData.request_id;
            if (!Number.isInteger(id)) break;
            const question = findItem(state, humanReviewId(id));
            if (question) question.final = true;
            const answer = humanReviewAnswerItem(id, eventData.kind, eventData.choice, eventData.text, at, eventData.choice_label);
            if (!findItem(state, answer.id)) state.items.push(answer);
            advancePendingReview(state, id, at, !replay);
            break;
        }

        case "human_resume_finished":
            endTurn(state);
            state.reviewResuming = false;
            if (eventData.status === "failed") {
                state.items.push({ id: nextItemId("err"), at, eventType: AgentEventTypes.agentError,
                    eventData: { error: "The agent could not resume after your response." } });
            }
            break;

        case "Notice": {
            // The runtime telling the user something about this chat (for example, that the CLI cannot use the agent's tools).
            const message = eventData.message ?? frame.message;
            if (typeof message === "string" && message) pushNotice(state, message, at, (eventData.standalone ?? frame.standalone) === true);
            break;
        }

        case "commands_updated": {
            const cmds = frame.commands ?? eventData.commands;
            if (Array.isArray(cmds)) state.commands = cmds;
            break;
        }

        case AgentEventTypes.sessionUpdated: {
            const sessionId = frame.session_id ?? eventData.session_id ?? null;
            if (sessionId) state.sessionId = sessionId;
            const commands = frame.commands ?? eventData.commands;
            if (Array.isArray(commands)) state.commands = commands;
            const status = frame.status ?? eventData.status;
            if (status === "running") {
                state.working = true;
                state.thinking = true;
            } else if (status === "idle" || status === "active" || status === "completed" || status === "stopped") {
                state.working = false;
                state.thinking = false;
            }
            const limit = frame.context_limit ?? eventData.context_limit ?? 0;
            if (limit > 0) {
                if (state.usage) {
                    state.usage.contextLimit = limit;
                } else {
                    state.usage = {
                        totalCost: 0,
                        totalInputTokens: 0,
                        totalOutputTokens: 0,
                        totalTokens: 0,
                        contextTokens: 0,
                        contextLimit: limit,
                    };
                }
            }
            state.authError = null;
            break;
        }

        case AgentEventTypes.inputsResolved:
            state.connections = Array.isArray(eventData.connections) ? eventData.connections : [];
            state.inputRequests = 0;
            break;

        case AgentEventTypes.inputsMissing:
            if (!replay) state.inputRequests += 1;
            break;

        case AgentEventTypes.sessionEnded:
            state.sessionId = null;
            state.sessionCancelled = (frame.status ?? eventData.status) === "cancelled";
            break;

        case AgentEventTypes.userMessage:
            if (replay) {
                const content = eventData.content ?? frame.content ?? "";
                const attachments = Array.isArray(eventData.attachments) ? eventData.attachments : [];
                if (content || attachments.length) {
                    // agentEventId lets the UI fetch the stored attachment files (agentEvent media) later.
                    const replayEventData = {
                        content,
                        ...(attachments.length ? { attachments, agentEventId: eventData.agentEventId ?? frame.id } : {}),
                        ...(eventData.message_context ? { message_context: eventData.message_context } : {}),
                    };
                    state.items.push({ id: nextItemId("u"), at, eventType, eventData: replayEventData });
                }
                state.liveToolId = null;
                state.turnStreamed = false;
            }
            break;

        case AgentEventTypes.agentStarted:
        case AgentEventTypes.stepStarted:
        case AgentEventTypes.agentThinking:
            if (!replay) {
                state.working = true;
                if (!state.liveToolId) state.thinking = true;
            }
            if (eventType === AgentEventTypes.agentStarted) {
                state.turnStreamed = false;
            }
            break;

        case AgentEventTypes.stepComplete:
            freezeLiveTool(state);
            applyContextWindow(state, eventData);
            break;

        case AgentEventTypes.agentComplete:
            freezeLiveTool(state);
            break;

        case AgentEventTypes.llmRetry: {
            // The streamed reply stays open: the LlmComplete that follows replaces its text.
            // One line per attempt, so each attempt's data stays readable.
            state.items.push({ id: nextItemId("retry"), at, eventType, eventData });
            break;
        }

        case AgentEventTypes.contextCompacted:
            freezeLiveTool(state);
            stopStreaming(state);
            state.items.push({
                id: nextItemId("compact"),
                at,
                eventType,
                eventData: {
                    strategy: eventData.strategy,
                    trigger: eventData.trigger,
                    tokens_before: eventData.tokens_before,
                    tokens_after: eventData.tokens_after,
                    archived_items: eventData.archived_items,
                    context_window: eventData.context_window,
                },
            });
            applyContextWindow(state, eventData, eventData.tokens_after);
            break;

        case AgentEventTypes.toolCalling: {
            freezeLiveTool(state);
            stopStreaming(state);
            if (!replay) state.working = true;
            const toolName = eventData.tool_name ?? frame.tool_name ?? "tool";
            const args = eventData.arguments ?? {};
            const id = nextItemId("tool");
            const stashedProgress = (state as any).pendingProgress ?? [];
            (state as any).pendingProgress = [];
            state.items.push({
                id,
                at,
                eventType,
                eventData: {
                    tool_name: toolName,
                    arguments: args,
                    summary: describeToolArgs(args, toolName),
                    ...(stashedProgress.length ? { progress: stashedProgress } : {}),
                },
                live: !replay,
            });
            state.liveToolId = id;
            state.thinking = false;
            break;
        }

        case AgentEventTypes.toolProgress: {
            let tool = findItem(state, state.liveToolId);
            if (!tool) {
                tool = [...state.items].reverse().find((it) => it.eventType === AgentEventTypes.toolCalling && it.live) ?? null;
            }
            const label = eventData.label ?? "";
            const status = eventData.status === "success" || eventData.status === "done" ? "done" : "running";
            const step = { label, status, duration_ms: eventData.duration_ms };

            if (!tool) {
                if (!(state as any).pendingProgress) (state as any).pendingProgress = [];
                const pending: any[] = (state as any).pendingProgress;
                const idx = pending.findIndex((s: any) => s.label === label);
                if (idx >= 0) pending[idx] = step;
                else pending.push(step);
                break;
            }

            const progress: any[] = tool.eventData.progress ?? [];
            const index = progress.findIndex((s) => s.label === label);
            const mergedStep = { label, status, duration_ms: eventData.duration_ms ?? progress[index]?.duration_ms };
            tool.eventData = { ...tool.eventData, progress: index >= 0 ? progress.map((entry, i) => (i === index ? mergedStep : entry)) : [...progress, mergedStep] };
            break;
        }

        case AgentEventTypes.toolResult: {
            const tool = findItem(state, state.liveToolId);
            if (tool) {
                const output = eventData.output ?? frame.content ?? "";
                const parsed = output ? parseToolResult(String(output)) : null;
                const files = normalizeToolFiles(eventData.files);
                // agentEventId lets the UI fetch the stored files (agentEvent media) later.
                const agentEventId = eventData.agentEventId ?? frame.id;
                tool.eventData = {
                    ...tool.eventData,
                    duration_ms: eventData.duration_ms ?? frame.duration_ms,
                    ...(parsed ? { status: parsed.status, output: parsed.text, output_raw: String(output) } : {}),
                    ...(files.length ? { files, ...(agentEventId != null ? { agentEventId } : {}) } : {}),
                };
            }
            freezeLiveTool(state);
            if (!replay) {
                state.working = true;
                state.thinking = true;
            }
            break;
        }

        case AgentEventTypes.llmToken: {
            const delta: string = eventData.delta ?? "";
            if (!delta) break;
            freezeLiveTool(state);
            state.thinking = false;
            state.turnStreamed = true;
            if (!replay) state.working = true;
            const streaming = findItem(state, state.streamingId);
            if (streaming) {
                streaming.eventData = { ...streaming.eventData, content: `${streaming.eventData.content ?? ""}${delta}` };
            } else {
                const id = nextItemId("stream");
                state.items.push({ id, at, eventType: AgentEventTypes.llmComplete, eventData: { content: delta }, live: true });
                state.streamingId = id;
            }
            break;
        }

        case AgentEventTypes.llmComplete: {
            const content: string = eventData.content ?? frame.content ?? "";
            const streamed = findItem(state, state.streamingId);
            stopStreaming(state);
            if (!content || isLlmMetadata(content)) break;
            if (streamed) {
                streamed.eventData = { ...streamed.eventData, content }; // authoritative final text
            } else if (!isSameAssistantContent(lastAssistantText(state), content)) {
                pushAssistantText(state, content, at);
            }
            break;
        }

        case AgentEventTypes.turnComplete:
        case AgentEventTypes.turnCompleteLegacy: {
            const content: string = eventData.content ?? frame.content ?? "";
            const streamed = findItem(state, state.streamingId);
            if (streamed && content && !isLlmMetadata(content)) {
                streamed.eventData = { ...streamed.eventData, content };
            } else if (content && !state.turnStreamed && !isLlmMetadata(content) && !isSameAssistantContent(lastAssistantText(state), content)) {
                pushAssistantText(state, content, at);
            }
            const limit = eventData.context_limit ?? frame.context_limit ?? state.usage?.contextLimit ?? 0;
            if (limit > 0 || state.usage) {
                const inTok = eventData.total_input_tokens ?? frame.total_input_tokens ?? state.usage?.totalInputTokens ?? 0;
                const outTok = eventData.total_output_tokens ?? frame.total_output_tokens ?? state.usage?.totalOutputTokens ?? 0;
                const prevCtx = state.usage?.contextTokens ?? 0;
                const rawCtx = eventData.context_tokens ?? frame.context_tokens;
                const ctxTok = (rawCtx !== undefined && rawCtx !== null && rawCtx > 0)
                    ? rawCtx
                    : (prevCtx > 0 ? prevCtx : inTok);
                state.usage = {
                    totalCost: eventData.total_cost ?? frame.total_cost ?? state.usage?.totalCost ?? 0,
                    totalInputTokens: inTok,
                    totalOutputTokens: outTok,
                    totalTokens: eventData.total_tokens ?? frame.total_tokens ?? (inTok + outTok),
                    contextTokens: ctxTok,
                    contextLimit: limit,
                    compactAt: eventData.compaction_threshold !== undefined ? eventData.compaction_threshold : state.usage?.compactAt ?? null,
                };
            }
            const stopNotice = STOP_REASON_NOTICES[eventData.stop_reason ?? frame.stop_reason];
            if (stopNotice) pushNotice(state, stopNotice, at);
            endTurn(state);
            state.turnStreamed = true;
            break;
        }

        case AgentEventTypes.executionCancelled:
        case AgentEventTypes.executionCancelledLegacy:
            endTurn(state);
            state.items.push({ id: nextItemId("cancel"), at, eventType: AgentEventTypes.executionCancelled, eventData: { message: eventData.message ?? "Stopped." } });
            break;

        case AgentEventTypes.agentError:
        case AgentEventTypes.error: {
            const message: string = eventData.error ?? frame.content ?? "Unknown error";
            endTurn(state);
            state.reviewSubmitting = false;
            if (!replay && /unauthori[sz]ed|access token|lacks required permission/i.test(message)) state.authError = message;
            state.items.push({ id: nextItemId("err"), at, eventType: AgentEventTypes.agentError, eventData: { error: message } });
            break;
        }

        default:
            // Bookkeeping events (LlmRequest, SkillActivation, ...) are not rendered without a widget.
            break;
    }
}

/** Rebuilds thread items from stored session events (`/api/agent/sessions/{id}/messages`). */
export function historyToItems(rows: any[]): AgentChatItem[] {
    const state = createThreadState();
    const ids = new Map<string, string>();
    for (const row of rows) {
        const frame: AgentWireFrame = { ...row, event_type: row.event_type ?? (row.role === "user" ? AgentEventTypes.userMessage : row.role === "assistant" ? AgentEventTypes.llmComplete : "") };
        const event = normalizeAgentFrame(frame);
        // Runtime events carry Unix seconds. Core's createdAt can be shifted when
        // its database driver interprets a timezone-less timestamp as local time.
        const emittedAt = event.eventData.timestamp;
        const rawTs = typeof row.timestamp === "string"
            ? (row.timestamp.endsWith("Z") || /[+-]\d{2}:\d{2}$/.test(row.timestamp) ? row.timestamp : `${row.timestamp}Z`)
            : row.timestamp;
        const at = typeof emittedAt === "number" && Number.isFinite(emittedAt) && emittedAt > 0
            ? emittedAt * 1000
            : rawTs ? new Date(rawTs).getTime() : Date.now();
        const start = state.items.length;
        applyAgentEvent(state, event, true, at);
        if (row.id != null) {
            for (let index = start; index < state.items.length; index++) {
                const id = state.items[index].id;
                if (!id.startsWith("human-request-")) ids.set(id, `history-${row.id}-${index - start}`);
            }
        }
    }
    freezeLiveTool(state);
    stopStreaming(state);
    for (const entry of state.pendingReviews) {
        const question = findItem(state, humanReviewId(entry.request.requestId));
        if (question) question.final = true;
    }
    if (state.pendingReview) {
        const question = findItem(state, humanReviewId(state.pendingReview.requestId));
        if (question) question.final = true;
    }
    return state.items.map((item) => ids.has(item.id) ? { ...item, id: ids.get(item.id)! } : item);
}
