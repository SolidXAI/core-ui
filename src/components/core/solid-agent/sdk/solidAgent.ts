import { eventBus } from "../../../../helpers/eventBus";
import { getSolidStoreDispatch } from "../../../../redux/store/solidEntityApiPool";
import { agentClosed, agentModeChanged, agentOpenRequested, agentSelected } from "../../../../redux/features/agentSlice";
import { getAgentRuntime } from "../client/agentRuntime";
import type { AgentContext, AgentEventSource, AgentRuntimeType, SolidAgentOpenOptions } from "../types";

/**
 * Imperative API for the SolidX Agent chat, usable from any component, hook or extension
 * function (same idea as `showToast`). The chat itself is rendered once by SolidAgentHost.
 *
 *   solidAgent.open({ prompt: "Author a login scenario", autoSend: true, context: { module: "test-hub", recordId: 2 } });
 */

export const SOLID_AGENT_EVENTS = {
    turnComplete: "solidAgent:turnComplete",
    widgetAction: "solidAgent:widgetAction",
    sessionChanged: "solidAgent:sessionChanged",
    messageSent: "solidAgent:messageSent",
    messageFailed: "solidAgent:messageFailed",
} as const;

export type SolidAgentEventName = keyof typeof SOLID_AGENT_EVENTS;

export type SolidAgentEventPayloads = {
    turnComplete: AgentEventSource & { sessionId: string | null; content?: string };
    widgetAction: AgentEventSource & { widgetId: string; widget: string; value: unknown };
    sessionChanged: AgentEventSource & {
        sessionId: string | null;
        agentType?: AgentRuntimeType;
        provider?: string;
        model?: string | null;
        reasoning?: string | null;
        speed?: string | null;
    };
    /** A user message was handed to the socket for `sessionId`, the session it is addressed to. */
    messageSent: AgentEventSource & { sessionId: string | null; source: AgentMessageSource; content?: string };
    /** A message (auto-sent prompt or composer) could not be sent, or was thrown away before it went out. */
    messageFailed: AgentEventSource & { source: AgentMessageSource; code: AgentMessageFailureCode; message: string; content?: string };
};

export type AgentMessageSource = "composer" | "sdk" | "prefill" | "widget";

export type AgentMessageFailureCode =
    | "connection_blocked"
    | "review_pending"
    | "review_resuming"
    | "context_preparation_failed"
    | "preparation_cancelled"
    | "attachment_upload_failed"
    | "runtime_closed"
    | "discarded_by_new_session"
    | "send_failed";

/** A mounted chat observes only the runtime it owns, even before it has a session ID. */
export function onAgentConversationEvent<E extends SolidAgentEventName>(
    event: E,
    conversationId: string,
    handler: (payload: SolidAgentEventPayloads[E]) => void,
) {
    return eventBus.on<SolidAgentEventPayloads[E]>(SOLID_AGENT_EVENTS[event], payload => {
        if (payload?.conversationId === conversationId) handler(payload);
    });
}

function dispatch(action: any) {
    const storeDispatch = getSolidStoreDispatch();
    if (!storeDispatch) {
        console.warn("[solidAgent] The Solid store is not ready yet; call solidAgent after the app has mounted.");
        return;
    }
    storeDispatch(action);
}

export const solidAgent = {
    /** Opens the chat window, optionally prefilling (and sending) a prompt with page context. */
    open(options?: SolidAgentOpenOptions) {
        dispatch(agentOpenRequested(options));
    },
    /** Switches active agent target. */
    selectAgent(agentName: string, agentId?: number) {
        dispatch(agentSelected({ agentName, agentId }));
    },
    /** Sends a prompt straight away (opens the window if it is closed). */
    send(prompt: string, context?: AgentContext) {
        dispatch(agentOpenRequested({ prompt, context, autoSend: true }));
    },
    /** Collapses the window back to the floating bubble; the session keeps running. */
    minimize() {
        dispatch(agentModeChanged("bubble"));
    },
    close() {
        dispatch(agentClosed());
    },
    /**
     * Stops the turn the chat is working on, as its Stop button does. Does nothing when no session is open.
     * Pass a `sessionId` (from the `messageSent` event) to stop that session's turn even when another chat is on screen.
     * Returns false when the request could not be sent (the chat is disconnected, or not open): the turn may still be running.
     */
    stop(sessionId?: string | null): boolean {
        return getAgentRuntime()?.cancel(sessionId) ?? false;
    },
    /** Subscribes to chat events; returns an unsubscribe function. */
    on<E extends SolidAgentEventName>(event: E, handler: (payload: SolidAgentEventPayloads[E]) => void) {
        return eventBus.on<SolidAgentEventPayloads[E]>(SOLID_AGENT_EVENTS[event], payload => {
            if (payload?.isHostConversation) handler(payload);
        });
    },
};
