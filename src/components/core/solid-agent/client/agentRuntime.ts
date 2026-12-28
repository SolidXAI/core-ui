import { eventBus } from "../../../../helpers/eventBus";
import { getAgentChatWidgetCatalog } from "../../../../helpers/registry";
import {
    agentConnectionChanged,
    agentEventReceived,
    agentHistoryLoaded,
    agentHistoryLoadingChanged,
    agentHistoryLoadingStarted,
    agentHistoryRefreshStarted,
    agentHistoryLoadFailed,
    agentOlderHistoryFailed,
    agentThreadReset,
    agentToolFilesResolved,
    agentUserMessageAdded,
    type AgentState,
} from "../../../../redux/features/agentSlice";
import { describeToolResult, historyToItems, isSameAssistantContent, normalizeAgentFrame } from "../agentEvents";
import { parseWidgetListContent } from "../thread/inlineWidget";
import { humanReviewAllowsChoice, humanReviewId, isAcpApproval } from "../humanReview";
import { SOLID_AGENT_EVENTS, type AgentMessageFailureCode, type AgentMessageSource } from "../sdk/solidAgent";
import { createMessageContext, mergeMessageContexts } from "./agentMessageContext";
import { emitBeforeUserMessageSend, type BeforeUserMessageSendContribution } from "./beforeUserMessageSend";
import { emitAgentPublicEvent, type AgentPublicEventName, type AgentPublicEventPayloads } from "./agentPublicEvents";
import { AgentEventTypes, type AgentRuntimeType, type AgentEventSource, type AgentAttachment, type AgentChatEvent, type AgentContext, type AgentMessageContext, type AgentSessionOptions, type AgentUploadedAttachment, type AgentWireFrame } from "../types";
import { fetchToolFileMedia, resolveAttachmentMedia } from "./agentAttachmentMedia";
import { AgentBrowserChannel } from "./agentBrowser";
import { clearAllAgentAuth, isExternalAgentAuth } from "./agentAuth";
import { fetchSessionHistory, uploadAgentAttachments } from "./agentRest";
import { readSavedSession, writeSavedSession } from "./agentSessionStorage";
import { AgentSocket } from "./agentSocket";
import { agentIdOf, agentNameOf } from "./agentUrls";

/**
 * A live AgentHub conversation. The floating host owns the shared runtime; embedded chats
 * own private runtimes (see useAgentChat). Owns the AgentSocket, normalises frames to `{ eventType, eventData }`, batches LlmToken
 * deltas to one dispatch per animation frame, loads history on session start, and emits the
 * public SDK events on the event bus.
 */

let conversationSequence = 0;

type Dispatch = (action: any) => any;
type GetAgentState = () => AgentState | undefined;

function sessionStorageScope(agentRuntime: AgentRuntimeType, agentUrl: string, isHostConversation: boolean) {
    const agentQualifier = agentNameOf(agentUrl) ?? agentIdOf(agentUrl);
    const agentSuffix = agentQualifier === undefined ? "" : `.${agentQualifier}`;
    const surface = isHostConversation ? "" : ".embedded";
    return `solid-agent.${agentRuntime}${agentSuffix}${surface}.last-session`;
}

export function getStoredProvider(): string {
    try {
        return localStorage.getItem("solid-agent.provider") || "solidx";
    } catch {
        return "solidx";
    }
}

export function getStoredModel(provider: string): string | null {
    try {
        return localStorage.getItem(`solid-agent.model.${provider}`);
    } catch {
        return null;
    }
}

// The CLI provider the open chat's agent starts its chats on (set by its admin), if any. Being on it is not the user's
// own choice, so it must not become the provider other agents' chats start with.
let agentProvider: string | null = null;

export function setStoredProviderAndModel(provider: string, model?: string) {
    try {
        if (provider !== agentProvider) localStorage.setItem("solid-agent.provider", provider);
        if (model) localStorage.setItem(`solid-agent.model.${provider}`, model);
    } catch {
        // Storage blocked
    }
}

export function getStoredReasoning(provider: string): string | null {
    try {
        return localStorage.getItem(`solid-agent.reasoning.${provider}`);
    } catch {
        return null;
    }
}

export function getStoredFast(provider: string): boolean {
    try {
        const saved = localStorage.getItem(`solid-agent.fast.${provider}`);
        return saved === "true";
    } catch {
        return false;
    }
}

export function getStoredSpeed(provider: string): string | null {
    try {
        return localStorage.getItem(`solid-agent.speed.${provider}`);
    } catch {
        return null;
    }
}

export function setStoredSessionOptions(
    provider: string,
    opts: { reasoning?: string | null; fast?: boolean; speed?: string | null },
) {
    try {
        if (opts.reasoning !== undefined) {
            opts.reasoning ? localStorage.setItem(`solid-agent.reasoning.${provider}`, opts.reasoning) : localStorage.removeItem(`solid-agent.reasoning.${provider}`);
        }
        if (opts.fast !== undefined) localStorage.setItem(`solid-agent.fast.${provider}`, String(opts.fast));
        if (opts.speed !== undefined) {
            opts.speed ? localStorage.setItem(`solid-agent.speed.${provider}`, opts.speed) : localStorage.removeItem(`solid-agent.speed.${provider}`);
        }
    } catch {
        // Storage blocked
    }
}

/**
 * How a chat picks its first session. Without options it resumes the last session saved for this
 * agent and surface. A page that owns the conversation can open a given session or start fresh;
 * such a chat never reads or writes the shared last-session entry.
 */
export type AgentRuntimeSessionStart = {
    /** Resume this session (and load its history) on the first connect. */
    initialSessionId?: string;
    /** Start a new session on the first connect instead of resuming the saved one. */
    startFresh?: boolean;
};

/** Linking tool files to their event can lag the live ToolResult frame by a moment. */
const TOOL_FILE_RETRY_MS = [0, 1500, 4000];

/** A message that could not be sent, with a code the host can act on (see the `messageFailed` SDK event). */
export class AgentSendError extends Error {
    constructor(readonly code: AgentMessageFailureCode, message: string) {
        super(message);
        this.name = "AgentSendError";
    }
}

export class AgentRuntime {
    readonly socket: AgentSocket;
    /** Live view and control of the session's browser (AgentHub browser tools). */
    readonly browser: AgentBrowserChannel;
    private pendingDelta = "";
    private frame: number | null = null;
    private unsubscribers: Array<() => void> = [];
    readonly conversationId = `agent-conversation-${++conversationSequence}`;

    get eventSource(): AgentEventSource {
        return { conversationId: this.conversationId, agentUrl: this.agentUrl, agentName: this.agentName, isHostConversation: this.isHostConversation };
    }
    private responseStarted = false;
    private hadPriorSession = false;
    private refreshAfterReconnect = false;
    private historyRefreshItemIds: string[] | null = null;
    private disposed = false;
    private preparationControllers = new Set<AbortController>();
    private historySessionId: string | null = null;
    private historyGeneration = 0;
    private loadingHistoryPages = new Map<string, number>();
    private loadedHistoryPages = new Set<string>();

    private sessionStorageScope = "";
    private sessionUserId: string | null = null;
    /** The embedding page chose the session: the shared last-session entry is left alone. */
    private readonly pinnedSession: boolean;
    /** Tool name of the latest live ToolCalling, for ToolResult frames that omit it. */
    private lastToolName: string | null = null;

    constructor(
        readonly agentUrl: string,
        private dispatch: Dispatch,
        private getState: GetAgentState,
        readonly agentRuntime: AgentRuntimeType = "agentHub",
        private persistSession = true,
        readonly agentName?: string,
        readonly isHostConversation = false,
        sessionStart: AgentRuntimeSessionStart = {},
    ) {
        this.pinnedSession = !!sessionStart.initialSessionId || !!sessionStart.startFresh;
        const scope = sessionStorageScope(agentRuntime, agentUrl, isHostConversation);
        const initialProvider = getStoredProvider();
        const initialModel = getStoredModel(initialProvider);
        const initialOptions: AgentSessionOptions = {
            reasoning: getStoredReasoning(initialProvider) ?? undefined,
            fast: getStoredFast(initialProvider),
            speed: getStoredSpeed(initialProvider) ?? undefined,
        };
        this.socket = new AgentSocket(
            agentUrl,
            (auth, ownerChanged) => {
                const agentUserId = auth.user?.id == null ? null : String(auth.user.id);
                this.sessionUserId = auth.solidUserId || agentUserId;
                this.sessionStorageScope = auth.solidUserId ? `${scope}.host.${encodeURIComponent(agentUserId ?? "")}` : `${scope}.agent`;
                // A pinned chat opens its own session only for the first signed-in user; another user starts fresh.
                const sessionId = this.pinnedSession
                    ? (!ownerChanged ? sessionStart.initialSessionId ?? null : null)
                    : persistSession ? readSavedSession(this.sessionStorageScope, this.sessionUserId)?.sessionId ?? null : null;
                this.hadPriorSession = !!sessionId;
                if (ownerChanged) {
                    this.resetSessionState();
                    this.dispatch(agentThreadReset({ loadingHistory: !!sessionId }));
                } else if (sessionId && this.getState()?.items.length === 0) {
                    this.dispatch(agentHistoryLoadingChanged(true));
                }
                return sessionId;
            },
            true,
            initialProvider,
            initialModel,
            initialOptions,
            getAgentChatWidgetCatalog(agentName),
        );
        this.browser = new AgentBrowserChannel(this.socket);
        this.socket.setOnSessionExpired(() => {
            this.saveSession(null);
            this.hadPriorSession = false;
            this.resetSessionState();
            this.dispatch(agentThreadReset());
        });
        this.unsubscribers.push(
            this.socket.onEvent((frame) => this.handleFrame(frame)),
            this.socket.onStatus((status) => {
                if (status === "blocked") {
                    this.refreshAfterReconnect = true;
                    this.preparationControllers.forEach((controller) => controller.abort());
                    this.flushTokens();
                }
                queueMicrotask(() => { if (!this.disposed) this.dispatch(agentConnectionChanged(status)); });
            }),
            this.socket.onStatus((status) => this.publish("onConnectionStateChanged", { state: status })),
            this.socket.onSent((action) => {
                if (action.action !== "message") return;
                const source = (action.source ?? "composer") as AgentMessageSource;
                this.publish("onAfterUserMessageSend", { sessionId: action.session_id, source, deliveryStage: "sent" });
                eventBus.emit(SOLID_AGENT_EVENTS.messageSent, { sessionId: action.session_id ?? null, source, content: action.content, agentType: this.agentRuntime, ...this.eventSource });
            }),
            this.socket.onDiscarded((actions) => {
                for (const action of actions) {
                    if (action.action !== "message") continue;
                    const source = (action.source ?? "composer") as AgentMessageSource;
                    const message = "Your message was discarded because a new chat started before it could be sent.";
                    this.reportMessageFailed(source, "discarded_by_new_session", message, action.content);
                    this.showSendFailure(message);
                }
            }),
        );
        this.socket.connect();
    }

    updateStore(dispatch: Dispatch, getState: GetAgentState) {
        this.dispatch = dispatch;
        this.getState = getState;
    }

    private saveSession(sessionId: string | null) {
        if (this.persistSession && !this.pinnedSession) writeSavedSession(this.sessionStorageScope, this.sessionUserId, sessionId);
    }

    private resetSessionState() {
        this.refreshAfterReconnect = false;
        this.browser.reset();
        this.resetHistoryLoads();
        this.preparationControllers.forEach((controller) => controller.abort());
        if (this.frame != null) {
            cancelAnimationFrame(this.frame);
            this.frame = null;
        }
        this.pendingDelta = "";
        this.responseStarted = false;
    }

    /**
     * Uploads files into SolidX media storage first, then sends their IDs with the socket message.
     */
    async sendMessage(
        text: string,
        context?: AgentContext,
        attachments: AgentAttachment[] = [],
        inputs?: Record<string, unknown>,
        beforeSend?: (request: { text: string; source: AgentMessageSource; attachments: Array<{ name: string; mimeType: string; size: number }> }, signal: AbortSignal) => Promise<AgentMessageContext | AgentContext | undefined>,
        source: AgentMessageSource = "composer",
        widgetReply?: { widgetId: string; value: unknown },
        onAttachmentUploadChange?: (uploading: boolean) => void,
    ) {
        try {
            await this.deliverMessage(text, context, attachments, inputs, beforeSend, source, widgetReply, onAttachmentUploadChange);
        } catch (error) {
            // Whatever the cause, the host hears about it; the caller still gets the throw to show next to its own input.
            this.reportMessageFailed(source, error instanceof AgentSendError ? error.code : "send_failed",
                typeof (error as Error)?.message === "string" && (error as Error).message ? (error as Error).message : "The message could not be sent.", text);
            throw error;
        }
    }

    private reportMessageFailed(source: AgentMessageSource, code: AgentMessageFailureCode, message: string, content?: string) {
        eventBus.emit(SOLID_AGENT_EVENTS.messageFailed, { source, code, message, content, agentType: this.agentRuntime, ...this.eventSource });
    }

    /** Shows a send failure in the chat thread, so a prompt the tester never saw leave is not lost without a trace. */
    showSendFailure(message: string) {
        this.dispatch(agentEventReceived(normalizeAgentFrame({ type: AgentEventTypes.error, data: { error: message } })));
    }

    private async deliverMessage(
        text: string,
        context: AgentContext | undefined,
        attachments: AgentAttachment[],
        inputs: Record<string, unknown> | undefined,
        beforeSend: Parameters<AgentRuntime["sendMessage"]>[4] | undefined,
        source: AgentMessageSource,
        widgetReply?: { widgetId: string; value: unknown },
        onAttachmentUploadChange?: (uploading: boolean) => void,
    ) {
        const content = text;
        if (!content.trim() && !attachments.length) return;
        if (this.disposed) throw new AgentSendError("runtime_closed", "The chat was closed before the message could be sent.");
        if (this.getState()?.connection === "blocked") throw new AgentSendError("connection_blocked", "Resume the connection before sending a message.");
        if (this.getState()?.pendingReview) throw new AgentSendError("review_pending", "Answer the agent’s pending request first.");
        if (this.getState()?.reviewResuming) throw new AgentSendError("review_resuming", "The agent is resuming after your response.");
        const controller = new AbortController();
        this.preparationControllers.add(controller);
        let messageContext: AgentMessageContext | undefined;
        let contributedInputContext: AgentContext | undefined;
        try {
            const request = {
                text: content,
                source,
                attachments: attachments.map(({ meta }) => ({ name: meta.name, mimeType: meta.mimeType, size: meta.size })),
            };
            const contributions: BeforeUserMessageSendContribution[] = this.isHostConversation
                ? await emitBeforeUserMessageSend(request, controller.signal)
                : [];
            if (beforeSend) contributions.push(await beforeSend(request, controller.signal));
            for (const contribution of contributions) {
                if (contribution && typeof contribution === "object" && "schemaVersion" in contribution
                    && contribution.schemaVersion === 1 && "namespaces" in contribution) {
                    const incoming = contribution as AgentMessageContext;
                    messageContext = {
                        schemaVersion: 1,
                        namespaces: { ...(messageContext?.namespaces ?? {}), ...incoming.namespaces },
                    };
                } else if (contribution && typeof contribution === "object") {
                    contributedInputContext = { ...(contributedInputContext ?? {}), ...contribution };
                }
            }
            messageContext = mergeMessageContexts(
                createMessageContext({ ...(context ?? {}), ...(contributedInputContext ?? {}) }),
                messageContext,
            );
        } catch (error) {
            this.publish("onUserMessageFailed", { stage: "context", code: "context_preparation_failed", retryable: true });
            throw new AgentSendError(controller.signal.aborted ? "preparation_cancelled" : "context_preparation_failed",
                typeof (error as Error)?.message === "string" && (error as Error).message ? (error as Error).message : "The message could not be prepared.");
        } finally {
            this.preparationControllers.delete(controller);
        }
        if (controller.signal.aborted) throw new AgentSendError("preparation_cancelled", "Message preparation was cancelled.");
        let uploaded: AgentUploadedAttachment[] = [];
        if (attachments.length) {
            onAttachmentUploadChange?.(true);
            try {
                uploaded = await uploadAgentAttachments(this.agentUrl, attachments.map((item) => item.file));
            } finally {
                onAttachmentUploadChange?.(false);
            }
        }
        if (uploaded.length !== attachments.length) {
            this.publish("onUserMessageFailed", { stage: "upload", code: "attachment_upload_failed", retryable: true });
            throw new AgentSendError("attachment_upload_failed", "SolidX did not confirm every uploaded file. Please retry.");
        }
        if (this.disposed || !this.socket.accepting) throw new AgentSendError("runtime_closed", "The chat was closed before the message could be sent.");
        if (this.getState()?.connection === "blocked") throw new AgentSendError("connection_blocked", "Resume the connection before sending a message.");
        this.publish("onUserMessageQueued", { source, hasAttachments: attachments.length > 0,
            contextNamespaces: messageContext ? Object.keys(messageContext.namespaces) : [] });
        this.responseStarted = false;
        const displayAttachments = attachments.map((item, index) => ({
            ...item.meta,
            ...(uploaded[index] ? { mediaId: uploaded[index].id } : {}),
        }));
        this.dispatch(agentUserMessageAdded({ text: content, attachments: displayAttachments, messageContext }));
        this.socket.send({
            action: "message",
            session_id: this.socket.currentSessionId ?? "",
            content,
            source,
            ...(messageContext ? { message_context: messageContext } : {}),
            ...(inputs ? { inputs } : {}),
            ...(attachments.length ? { attachments: uploaded } : {}),
            ...(widgetReply ? { widget_reply: widgetReply } : {}),
        });
    }

    /** Answers a widget. Sent as text too, so agents without widget_reply support still understand it. */
    async replyToWidget(widgetId: string, widget: string, value: unknown,
        beforeSend?: Parameters<AgentRuntime["sendMessage"]>[4], context?: AgentContext) {
        const state = this.getState();
        const review = state?.pendingReview;
        if (review) {
            if (widgetId !== humanReviewId(review.requestId) || typeof value !== "string") return;
            if (!state?.reviewSubmitting && state?.connection === "open" && humanReviewAllowsChoice(review, value)) {
                this.respondToReview(value, review.kind === "approval" ? "" : value);
            }
            return;
        }
        if (widgetId.startsWith("human-request-")) return;
        const text = typeof value === "string" ? value : Array.isArray(value) ? value.join(", ") : JSON.stringify(value);
        await this.sendMessage(text, context, [], undefined, beforeSend, "widget", { widgetId, value });
        // The text message uses the shared preparation path. Keep the structured widget
        // value as a separate event for consumers that handle widget replies.
        eventBus.emit(SOLID_AGENT_EVENTS.widgetAction, { widgetId, widget, value, agentType: this.agentRuntime, ...this.eventSource });
    }

    respondToReview(choice: string, text: string) {
        const state = this.getState();
        const review = state?.pendingReview;
        const sessionId = this.socket.currentSessionId;
        if (!state || !review || state.reviewSubmitting || !sessionId || state.connection !== "open") {
            throw new Error("The review is not ready to accept a response.");
        }
        const acp = isAcpApproval(review);
        if (acp && !humanReviewAllowsChoice(review, choice)) {
            throw new Error("Choose a permission option on the review card.");
        }
        this.dispatch(agentEventReceived(normalizeAgentFrame({ type: "human_response_submitting" })));
        this.socket.send({ action: "human_response", session_id: sessionId, request_id: review.requestId,
            ...(acp ? { option_id: choice } : { choice }), text });
    }

    /** Returns false when the cancel could not be sent (no session, or no connection), so the turn may still be running. */
    cancel(targetSessionId?: string | null): boolean {
        // Another session than the one on screen: the thread shown is left as it is.
        if (targetSessionId && targetSessionId !== this.socket.currentSessionId) {
            this.publish("onCancelRequested", { sessionId: targetSessionId });
            return this.socket.cancelSession(targetSessionId);
        }
        if (this.frame != null) {
            cancelAnimationFrame(this.frame);
            this.frame = null;
        }
        this.pendingDelta = "";
        const sessionId = this.socket.currentSessionId;
        if (!sessionId) return false;
        this.publish("onCancelRequested", { sessionId });
        // A session asked for by id is cancelled now or not at all: a queued cancel could reach the chat opened next.
        return targetSessionId ? this.socket.cancelSession(sessionId) : this.socket.send({ action: "cancel", session_id: sessionId });
    }

    newChat(provider?: string, model?: string, opts?: AgentSessionOptions) {
        if (this.frame != null) {
            cancelAnimationFrame(this.frame);
            this.frame = null;
        }
        this.pendingDelta = "";
        this.responseStarted = false;
        this.publish("onNewChatRequested", { sessionId: this.socket.currentSessionId });
        this.hadPriorSession = false;
        this.refreshAfterReconnect = false; // a new chat has no history to load again
        this.resetHistoryLoads();
        this.saveSession(null);
        if (provider) setStoredProviderAndModel(provider, model);
        if (provider && opts) setStoredSessionOptions(provider, opts);
        this.browser.reset();
        this.dispatch(agentThreadReset());
        this.socket.newSession({ ...(provider ? { provider, model } : {}), ...(opts || {}) });
    }

    updateModel(model: string, provider?: string, opts?: AgentSessionOptions) {
        const activeProvider = provider ?? this.socket.currentProvider ?? getStoredProvider();
        this.socket.updateSession({ provider: activeProvider, model, ...(opts || {}) });
    }

    updateSessionOptions(opts: AgentSessionOptions) {
        this.socket.updateSession(opts);
    }

    resume(sessionId: string, provider?: string, model?: string, opts?: AgentSessionOptions, isRunning?: boolean) {
        if (this.frame != null) {
            cancelAnimationFrame(this.frame);
            this.frame = null;
        }
        this.pendingDelta = "";
        this.responseStarted = false;
        this.hadPriorSession = true;
        this.resetHistoryLoads();
        this.historySessionId = sessionId;
        this.saveSession(sessionId);
        this.browser.reset();
        const shouldBeWorking = isRunning ?? this.getState()?.working ?? false;
        this.dispatch(agentThreadReset({ loadingHistory: true, historySessionId: sessionId, working: shouldBeWorking }));
        this.dispatch(agentHistoryLoadingChanged(true));
        this.socket.resume(sessionId, { provider, model, ...(opts || {}) });
        void this.loadHistory(sessionId, 1);
    }

    async retryHistory() {
        const sessionId = this.getState()?.historySessionId;
        if (sessionId) await this.loadHistory(sessionId, 1);
    }

    async loadOlder() {
        const state = this.getState();
        if (!state?.historySessionId || !state.hasMoreHistory) return;
        await this.loadHistory(state.historySessionId, state.historyPage + 1);
    }

    private resetHistoryLoads() {
        this.historyGeneration += 1;
        this.historySessionId = null;
        this.historyRefreshItemIds = null;
        this.loadingHistoryPages.clear();
        this.loadedHistoryPages.clear();
    }

    dispose() {
        this.disposed = true;
        this.preparationControllers.forEach((controller) => controller.abort());
        this.preparationControllers.clear();
        this.resetHistoryLoads();
        this.unsubscribers.forEach((off) => off());
        if (this.frame != null) cancelAnimationFrame(this.frame);
        this.browser.dispose();
        this.socket.close();
    }

    private isCurrentHistoryLoad(generation: number, historySessionId: string) {
        return generation === this.historyGeneration && this.getState()?.historySessionId === historySessionId;
    }

    private async loadHistory(historySessionId: string, page: number) {
        const key = `${historySessionId}:${page}`;
        if (this.loadingHistoryPages.has(key) || this.loadedHistoryPages.has(key)) return;
        const generation = this.historyGeneration;
        const isOlder = page > 1;
        const replaceItemIds = !isOlder ? this.historyRefreshItemIds ?? undefined : undefined;
        this.loadingHistoryPages.set(key, generation);
        this.dispatch(agentHistoryLoadingStarted({ isOlder }));
        try {
            const result = await fetchSessionHistory(this.agentUrl, historySessionId, page);
            if (!result) throw new Error("History page unavailable");
            // Attached files are stored in Solid media storage; resolve their URLs before showing.
            const rawItems = historyToItems(result.messages ?? []);
            const items = this.persistSession ? await resolveAttachmentMedia(rawItems, this.attachmentSession(historySessionId)) : rawItems;
            if (!this.isCurrentHistoryLoad(generation, historySessionId)) return;
            this.loadedHistoryPages.add(key);
            if (!isOlder) this.historyRefreshItemIds = null;
            const sessionUsage = result.session_usage;
            const isRunning = result.is_running !== undefined ? result.is_running : (result.status ? result.status === "running" : undefined);
            this.dispatch(agentHistoryLoaded({
                items,
                hasMore: !!result.has_more,
                page,
                ...(replaceItemIds ? { replaceItemIds } : {}),
                ...(isRunning !== undefined ? { isRunning } : {}),
                ...(sessionUsage ? {
                    usage: {
                        totalCost: sessionUsage.total_cost ?? 0,
                        totalInputTokens: sessionUsage.total_input_tokens ?? 0,
                        totalOutputTokens: sessionUsage.total_output_tokens ?? 0,
                        totalTokens: sessionUsage.total_tokens ?? 0,
                        contextTokens: (sessionUsage as any).context_tokens ?? sessionUsage.total_input_tokens ?? 0,
                        contextLimit: 0,
                    },
                } : {}),
            }));
        } catch {
            if (!this.isCurrentHistoryLoad(generation, historySessionId)) return;
            // History uses HTTP; its failure must not tear down a healthy live WebSocket.
            // Leave the previous thread visible and retry history independently of Resume.
            if (!isOlder) this.dispatch(agentHistoryLoadFailed());
            else this.dispatch(agentOlderHistoryFailed());
        } finally {
            if (this.loadingHistoryPages.get(key) === generation) this.loadingHistoryPages.delete(key);
            if (this.isCurrentHistoryLoad(generation, historySessionId)) this.dispatch(agentHistoryLoadingChanged(false));
        }
    }

    private handleFrame(frame: AgentWireFrame) {
        const event = normalizeAgentFrame(frame);
        // Browser frames stay out of Redux and the SDK events.
        if (event.eventType.startsWith("browser_") && this.browser.handle(event.eventType, event.eventData)) return;
        if (event.eventType === AgentEventTypes.sessionStarted) {
            const sessionId = frame.session_id ?? event.eventData.session_id ?? null;
            const historyId = frame.history_session_id ?? event.eventData.history_session_id ?? sessionId;
            const refreshing = this.refreshAfterReconnect;
            if (refreshing) {
                this.refreshAfterReconnect = false;
                this.resetHistoryLoads();
                this.historySessionId = historyId;
                this.historyRefreshItemIds = this.getState()?.items.map(item => item.id) ?? [];
                this.pendingDelta = "";
                this.responseStarted = false;
                this.browser.reset();
                this.dispatch(agentHistoryRefreshStarted());
            }
            const state = this.getState();
            // Review continuations can announce a session again for the same chat history.
            const sameHistory = !!historyId && historyId === state?.historySessionId;
            if (!refreshing && !sameHistory && (state?.pendingReview || state?.reviewResuming)) {
                this.resetHistoryLoads();
                this.dispatch(agentThreadReset());
            }
            this.browser.sessionStarted(sessionId);
            this.publish(this.hadPriorSession ? "onSessionResumed" : "onSessionStarted", { sessionId });
            this.hadPriorSession = true;
        }
        else if (event.eventType === AgentEventTypes.sessionEnded) this.publish("onSessionEnded", { sessionId: this.socket.currentSessionId, reason: event.eventData.reason ?? "ended" });
        else if (event.eventType === AgentEventTypes.agentStarted) this.publish("onAgentTurnStarted", { sessionId: this.socket.currentSessionId });
        else if ((event.eventType === AgentEventTypes.llmToken || event.eventType === AgentEventTypes.llmComplete)
            && !event.eventData.widget && !this.responseStarted) {
            this.responseStarted = true;
            this.publish("onAgentResponseStarted", { sessionId: this.socket.currentSessionId });
        }
        else if (event.eventType === AgentEventTypes.turnComplete || event.eventType === AgentEventTypes.turnCompleteLegacy) {
            this.publish("onAgentResponseCompleted", { sessionId: this.socket.currentSessionId });
            const completedContent = event.eventData.content ?? event.frame.content;
            const inline = parseWidgetListContent(completedContent)?.find((widget) => widget.widget === "navigation-intent");
            if (inline?.widget === "navigation-intent" && inline.data.schemaVersion === 1
                && inline.data.kind === "navigation" && typeof inline.data.domain === "string"
                && inline.data.payload && typeof inline.data.payload === "object" && !Array.isArray(inline.data.payload)) {
                this.publish("onAgentNavigationRequested", {
                    schemaVersion: 1,
                    kind: "navigation",
                    domain: inline.data.domain,
                    payload: inline.data.payload as Record<string, unknown>,
                    ...(typeof inline.data.message === "string" ? { message: inline.data.message } : {}),
                    sessionId: this.socket.currentSessionId,
                });
            }
        } else if (event.eventType === AgentEventTypes.agentError || event.eventType === AgentEventTypes.error) {
            this.publish("onError", { stage: "runtime", code: "agent_error", retryable: false });
        } else if (event.eventType === "human_request") {
            const approval = event.eventData.kind === "approval";
            this.publish(approval ? "onApprovalRequested" : "onHumanInputRequested", {
                sessionId: this.socket.currentSessionId,
                requestId: event.eventData.request_id,
                ...(typeof event.eventData.question === "string" ? { displayPayload: event.eventData.question.slice(0, 1024) } : {}),
            });
        } else if (event.eventType === AgentEventTypes.executionCancelled || event.eventType === AgentEventTypes.executionCancelledLegacy) {
            this.publish("onTurnCancelled", { sessionId: this.socket.currentSessionId });
        } else if (event.eventType === AgentEventTypes.toolCalling) {
            const toolName = event.eventData.tool_name ?? frame.tool_name;
            this.lastToolName = typeof toolName === "string" && toolName ? toolName : null;
        } else if (event.eventType === AgentEventTypes.toolResult) {
            // Live frames only: history is loaded over REST and never passes through here.
            this.publish("onToolResult", { sessionId: this.socket.currentSessionId, ...describeToolResult(event, this.lastToolName) });
            this.lastToolName = null;
        }

        // Stream text is batched per animation frame unless it carries a widget of its own.
        if (event.eventType === AgentEventTypes.llmToken && !event.eventData.widget) {
            this.pendingDelta += event.eventData.delta ?? "";
            if (this.frame == null) this.frame = requestAnimationFrame(() => this.flushTokens());
            return;
        }
        // Keep order: any buffered text lands before the next event.
        this.flushTokens();
        this.dispatch(agentEventReceived(event));
        this.emitSdkEvents(event);
        if (event.eventType === AgentEventTypes.toolResult && this.persistSession) this.resolveToolFiles(event.eventData);
    }

    /** Fetches the stored URLs of the screenshots and downloads a tool just returned. */
    private resolveToolFiles(eventData: Record<string, any>) {
        const agentEventId = eventData.agentEventId;
        const stored = Array.isArray(eventData.files) && eventData.files.some((file: any) => file?.mediaId != null);
        const sessionId = this.socket.currentSessionId;
        if (agentEventId == null || !stored || !sessionId) return;
        const session = this.attachmentSession(sessionId);
        const generation = this.historyGeneration;
        void (async () => {
            for (const delay of TOOL_FILE_RETRY_MS) {
                if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
                if (generation !== this.historyGeneration) return;
                const media = await fetchToolFileMedia(agentEventId, session);
                if (generation !== this.historyGeneration) return;
                if (media.length) {
                    this.dispatch(agentToolFilesResolved({ agentEventId, media }));
                    return;
                }
            }
        })();
    }

    private attachmentSession(sessionId: string) {
        if (isExternalAgentAuth(this.agentUrl)) {
            return { agentUrl: this.agentUrl, sessionId };
        }
    }

    private publish<E extends AgentPublicEventName>(event: E, payload: AgentPublicEventPayloads[E]) {
        emitAgentPublicEvent(event, payload, this.agentRuntime, this.eventSource);
    }

    /** Widgets publish through their owning chat instead of the global unscoped event bus. */
    emitWidgetEvent(event: string, payload: Record<string, unknown>) {
        this.publish("onWidgetEvent", { event, payload });
    }

    private lastTurnCompleteContent: string | null = null;
    private lastTurnCompleteTime = 0;
    private turnCompletionPublished = false;

    private emitSdkEvents(event: AgentChatEvent) {
        if (event.eventType === AgentEventTypes.userMessage || event.eventType === AgentEventTypes.agentStarted) {
            this.lastTurnCompleteContent = null;
            this.lastTurnCompleteTime = 0;
            this.turnCompletionPublished = false;
        } else if (event.eventType === AgentEventTypes.sessionStarted || event.eventType === AgentEventTypes.sessionUpdated) {
            const sessionId = event.frame.session_id ?? event.eventData.session_id ?? null;
            const provider = event.frame.provider ?? event.eventData.provider ?? this.socket.currentProvider ?? undefined;
            agentProvider = event.frame.agent_provider ?? event.eventData.agent_provider ?? null;
            const model = event.frame.model ?? event.eventData.model ?? this.socket.currentModel ?? null;
            const reasoning = event.frame.reasoning ?? event.eventData.reasoning ?? null;
            const speed = event.frame.speed ?? event.eventData.speed ?? null;
            if (sessionId) this.saveSession(sessionId);
            if (provider) {
                setStoredProviderAndModel(provider, model ?? undefined);
                const optsToStore: AgentSessionOptions = {};
                if (typeof reasoning === "string") optsToStore.reasoning = reasoning;
                if (typeof speed === "string") {
                    optsToStore.speed = speed;
                    optsToStore.fast = speed === "fast";
                }
                if (Object.keys(optsToStore).length > 0) setStoredSessionOptions(provider, optsToStore);
            }
            eventBus.emit(SOLID_AGENT_EVENTS.sessionChanged, {
                sessionId, agentType: this.agentRuntime, ...this.eventSource, provider, model, reasoning, speed,
            });
            const state = this.getState();
            const historyId = event.frame.history_session_id ?? event.eventData.history_session_id ?? sessionId;
            if (historyId !== this.historySessionId) {
                this.resetHistoryLoads();
                this.historySessionId = historyId;
            }
            if (event.eventType === AgentEventTypes.sessionStarted && state &&
                (this.historyRefreshItemIds !== null || state.items.every((item) => item.id === humanReviewId(state.pendingReview?.requestId ?? 0))) && historyId) {
                void this.loadHistory(historyId, 1);
            } else if (event.eventType === AgentEventTypes.sessionStarted && this.loadingHistoryPages.size === 0) {
                this.dispatch(agentHistoryLoadingChanged(false));
            }
        } else if (event.eventType === AgentEventTypes.turnComplete || event.eventType === AgentEventTypes.turnCompleteLegacy) {
            const content = event.eventData.content ?? event.frame.content;
            const now = Date.now();
            if (now - this.lastTurnCompleteTime < 1500 && isSameAssistantContent(this.lastTurnCompleteContent ?? undefined, typeof content === "string" ? content : undefined)) {
                return;
            }
            this.lastTurnCompleteTime = now;
            this.lastTurnCompleteContent = typeof content === "string" ? content : null;
            // Publish only for a new live completion, never while loading history.
            if (!this.turnCompletionPublished) {
                this.turnCompletionPublished = true;
                const widgets = parseWidgetListContent(content)?.map((widget) => ({ name: widget.widget, data: widget.data }));
                this.publish("onAgentTurnCompleted", {
                    sessionId: this.socket.currentSessionId,
                    outcome: "completed",
                    ...(widgets ? { widget: widgets[0], widgets } : {}),
                });
            }
            eventBus.emit(SOLID_AGENT_EVENTS.turnComplete, {
                sessionId: this.socket.currentSessionId,
                agentType: this.agentRuntime, ...this.eventSource,
                content,
            });
        }
    }

    private flushTokens() {
        if (this.frame != null) {
            cancelAnimationFrame(this.frame);
            this.frame = null;
        }
        if (!this.pendingDelta) return;
        const delta = this.pendingDelta;
        this.pendingDelta = "";
        this.dispatch(agentEventReceived(normalizeAgentFrame({ event_type: AgentEventTypes.llmToken, event_data: { delta } })));
    }
}

let runtime: AgentRuntime | null = null;

/** Returns the shared admin host runtime, creating (or re-pointing) it for `agentUrl`. */
export function ensureAgentRuntime(
    agentUrl: string,
    dispatch: Dispatch,
    getState: GetAgentState,
    agentRuntime: AgentRuntimeType = "agentHub",
    agentName?: string,
): AgentRuntime {
    if (runtime && runtime.agentUrl === agentUrl && runtime.agentRuntime === agentRuntime && runtime.agentName === agentName) {
        runtime.updateStore(dispatch, getState);
        return runtime;
    }
    const agentChanged = runtime && (runtime.agentName !== agentName || runtime.agentUrl !== agentUrl);
    runtime?.dispose();
    if (agentChanged) {
        dispatch(agentThreadReset());
    }
    runtime = new AgentRuntime(agentUrl, dispatch, getState, agentRuntime, true, agentName, true);
    return runtime;
}

export function getAgentRuntime(): AgentRuntime | null {
    return runtime;
}

/** Closes the connection and forgets this tab's agent logins (e.g. on logout). */
export function disposeAgentRuntime() {
    runtime?.dispose();
    runtime = null;
    clearAllAgentAuth();
}
