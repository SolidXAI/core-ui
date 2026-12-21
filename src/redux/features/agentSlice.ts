import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { applyAgentEvent, createThreadState, nextItemId, type AgentThreadState } from "../../components/core/solid-agent/agentEvents";
import { humanReviewId } from "../../components/core/solid-agent/humanReview";
import { mergeToolFileMedia, type AgentToolFileMedia } from "../../components/core/solid-agent/toolFiles";
import {
    AgentEventTypes,
    type AgentAttachmentMeta,
    type AgentChatEvent,
    type AgentChatItem,
    type AgentConnection,
    type AgentContext,
    type AgentMessageContext,
    type AgentMode,
    type AgentUsageStats,
    type SolidAgentOpenOptions,
} from "../../components/core/solid-agent/types";

/**
 * State of the SolidX Agent chat: window mode, connection, and the single global thread.
 * The socket lives outside Redux (AgentRuntime); every normalised event is dispatched as
 * `agentEventReceived` and applied by the shared reducer in solid-agent/agentEvents.ts.
 */

export type AgentPrefill = { prompt: string; context?: AgentContext; autoSend?: boolean; newSession?: boolean; nonce: number };

export type AgentState = AgentThreadState & {
    open: boolean;
    mode: AgentMode;
    connection: AgentConnection;
    prefill: AgentPrefill | null;
    hasMoreHistory: boolean;
    historyPage: number;
    loadingHistory: boolean;
    historyLoadFailed: boolean;
    /** Context of the last prompt sent from outside the chat (e.g. a Test Hub button). */
    context: AgentContext | null;
    requestedAgentName?: string | null;
    requestedAgentId?: number | null;
    selectedAgentName?: string | null;
    selectedAgentId?: number | null;
};

const initialState: AgentState = {
    ...createThreadState(),
    open: false,
    mode: "bubble",
    connection: "idle",
    prefill: null,
    hasMoreHistory: false,
    historyPage: 1,
    loadingHistory: false,
    historyLoadFailed: false,
    context: null,
    requestedAgentName: null,
    requestedAgentId: null,
    selectedAgentName: null,
    selectedAgentId: null,
};

const agentSlice = createSlice({
    name: "solidAgent",
    initialState,
    reducers: {
        agentOpenRequested(state, action: PayloadAction<SolidAgentOpenOptions | undefined>) {
            const options = action.payload ?? {};
            state.open = true;
            state.mode = options.mode ?? (state.mode === "bubble" ? "compact" : state.mode);
            if (options.prompt) {
                state.prefill = { prompt: options.prompt, context: options.context, autoSend: options.autoSend, newSession: options.newSession, nonce: Date.now() };
            }
            if (options.context) state.context = options.context;
            if (options.agentName !== undefined) {
                const agentChanged = state.selectedAgentName && state.selectedAgentName !== options.agentName;
                state.requestedAgentName = options.agentName;
                state.selectedAgentName = options.agentName;
                if (agentChanged) {
                    Object.assign(state, createThreadState(), {
                        commands: state.commands,
                        hasMoreHistory: false,
                        historyPage: 1,
                        historySessionId: null,
                        loadingHistory: false,
                        historyLoadFailed: false,
                    });
                }
            }
            if (options.agentId !== undefined) {
                state.requestedAgentId = options.agentId;
                state.selectedAgentId = options.agentId;
            }
        },
        agentSelected(state, action: PayloadAction<{ agentName: string; agentId?: number }>) {
            const agentChanged = state.selectedAgentName && state.selectedAgentName !== action.payload.agentName;
            state.selectedAgentName = action.payload.agentName;
            state.requestedAgentName = action.payload.agentName;
            if (action.payload.agentId !== undefined) {
                state.selectedAgentId = action.payload.agentId;
                state.requestedAgentId = action.payload.agentId;
            }
            if (agentChanged) {
                Object.assign(state, createThreadState(), {
                    commands: state.commands,
                    hasMoreHistory: false,
                    historyPage: 1,
                    historySessionId: null,
                    loadingHistory: false,
                    historyLoadFailed: false,
                });
            }
        },
        agentClosed(state) {
            state.open = false;
            state.mode = "bubble";
            state.requestedAgentName = null;
            state.requestedAgentId = null;
            state.selectedAgentName = null;
            state.selectedAgentId = null;
        },
        agentModeChanged(state, action: PayloadAction<AgentMode>) {
            state.mode = action.payload;
            state.open = action.payload !== "bubble";
        },
        agentPrefillConsumed(state) {
            state.prefill = null;
        },
        agentConnectionChanged(state, action: PayloadAction<AgentConnection>) {
            state.connection = action.payload;
            if (action.payload !== "open") state.reviewSubmitting = false;
            if (action.payload !== "open" && state.working) {
                // A turn cannot finish on a dropped socket; unblock the composer.
                state.working = false;
                state.thinking = false;
            }
        },
        agentUserMessageAdded(state, action: PayloadAction<{ text: string; attachments?: AgentAttachmentMeta[]; messageContext?: AgentMessageContext }>) {
            const { text, attachments, messageContext } = action.payload;
            state.items.push({
                id: nextItemId("u"),
                at: Date.now(),
                eventType: AgentEventTypes.userMessage,
                eventData: {
                    content: text,
                    ...(attachments?.length ? { attachments } : {}),
                    ...(messageContext ? { message_context: messageContext } : {}),
                },
            });
            state.working = true;
            state.thinking = true;
            state.turnStreamed = false;
            state.streamingId = null;
            state.liveToolId = null;
            state.authError = null;
        },
        agentThreadReset(state, action: PayloadAction<{ loadingHistory?: boolean; historySessionId?: string | null; working?: boolean } | undefined>) {
            const isWorking = action?.payload?.working ?? false;
            Object.assign(state, createThreadState(), {
                commands: state.commands,
                hasMoreHistory: false,
                historyPage: 1,
                historySessionId: action?.payload?.historySessionId ?? null,
                loadingHistory: action?.payload?.loadingHistory ?? false,
                historyLoadFailed: false,
                working: isWorking,
                thinking: isWorking,
            });
        },
        agentHistoryRefreshStarted(state) {
            // Keep the visible thread until REST has a replacement, while live events resume.
            state.streamingId = null;
            state.liveToolId = null;
            state.loadingHistory = true;
            state.historyLoadFailed = false;
        },
        agentHistoryLoadFailed(state) {
            state.loadingHistory = false;
            state.historyLoadFailed = true;
        },
        agentHistoryLoadingStarted(state, action: PayloadAction<{ isOlder?: boolean } | undefined>) {
            if (action?.payload?.isOlder) {
                state.loadingOlder = true;
                state.olderHistoryFailed = false;
            } else {
                state.loadingHistory = true;
                state.historyLoadFailed = false;
            }
        },
        agentOlderHistoryFailed(state) {
            state.loadingOlder = false;
            state.olderHistoryFailed = true;
        },
        agentHistoryLoadingChanged(state, action: PayloadAction<boolean>) {
            state.loadingHistory = action.payload;
            if (!action.payload) state.loadingOlder = false;
        },
        agentHistoryLoaded(state, action: PayloadAction<{ items: AgentChatItem[]; hasMore: boolean; page: number; usage?: AgentUsageStats | null; isRunning?: boolean; replaceItemIds?: string[] }>) {
            const { items, hasMore, page, usage, isRunning, replaceItemIds } = action.payload;
            if (replaceItemIds) {
                const replaced = new Set(replaceItemIds);
                // The handshake may have refreshed this same request while history was loading.
                if (state.pendingReview) replaced.delete(humanReviewId(state.pendingReview.requestId));
                state.items = state.items.filter(item => !replaced.has(item.id));
            }
            // History is always older than anything already in the thread.
            const currentIds = new Set(state.items.map((item) => item.id));
            const openReviewIds = new Set(state.pendingReviews.map((entry) => humanReviewId(entry.request.requestId)));
            if (state.pendingReview) openReviewIds.add(humanReviewId(state.pendingReview.requestId));
            state.items = [...items.filter((item) => !currentIds.has(item.id) && !openReviewIds.has(item.id)), ...state.items];
            state.hasMoreHistory = hasMore;
            state.historyPage = page;
            state.loadingHistory = false;
            if (page === 1) state.historyLoadFailed = false;
            state.loadingOlder = false;
            state.olderHistoryFailed = false;
            if (isRunning !== undefined) {
                state.working = isRunning;
                if (isRunning && !state.liveToolId && !state.pendingReview) {
                    state.thinking = true;
                }
            } else {
                const lastItem = items[items.length - 1];
                const hasUnfinishedTurn = lastItem && (
                    lastItem.eventType === AgentEventTypes.userMessage ||
                    lastItem.eventType === AgentEventTypes.toolCalling ||
                    lastItem.eventType === AgentEventTypes.toolResult
                );
                if (hasUnfinishedTurn && state.working && !state.pendingReview) {
                    state.thinking = true;
                }
            }
            if (usage && (!state.usage || state.usage.totalTokens === 0)) {
                state.usage = {
                    ...usage,
                    contextLimit: state.usage?.contextLimit || usage.contextLimit || 0,
                };
            }
        },
        agentEventReceived(state, action: PayloadAction<AgentChatEvent>) {
            applyAgentEvent(state, action.payload);
        },
        /** Stored URLs for the files a tool returned, fetched after its ToolResult arrived. */
        agentToolFilesResolved(state, action: PayloadAction<{ agentEventId: string | number; media: AgentToolFileMedia[] }>) {
            const { agentEventId, media } = action.payload;
            state.items.forEach((item) => {
                if (item.eventType !== AgentEventTypes.toolCalling || String(item.eventData.agentEventId) !== String(agentEventId)
                    || !Array.isArray(item.eventData.files)) return;
                item.eventData = { ...item.eventData, files: mergeToolFileMedia(item.eventData.files, media) };
            });
        },
    },
});

export const {
    agentOpenRequested,
    agentSelected,
    agentClosed,
    agentModeChanged,
    agentPrefillConsumed,
    agentConnectionChanged,
    agentUserMessageAdded,
    agentThreadReset,
    agentHistoryLoadingStarted,
    agentHistoryRefreshStarted,
    agentHistoryLoadFailed,
    agentOlderHistoryFailed,
    agentHistoryLoadingChanged,
    agentHistoryLoaded,
    agentEventReceived,
    agentToolFilesResolved,
} = agentSlice.actions;

export default agentSlice.reducer;
