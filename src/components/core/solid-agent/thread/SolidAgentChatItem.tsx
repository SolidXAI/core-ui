import React, { useMemo } from "react";
import { getExtensionComponent, getToolCallChatWidgetName, getUserMessageChatWidgetName, isAgentWidgetAvailable } from "../../../../helpers/registry";
import { ExtensionComponentTypes } from "../../../../types/extension-registry";
import { SolidChatWidgetProps } from "../../../../types/solid-core";
import styles from "../SolidAgent.module.css";
import { AgentEventTypes, type AgentChatItem, type AgentContext } from "../types";
import { classifyWidgetContent, resolveChatWidgetFallback, type InlineChatWidget } from "./inlineWidget";

export { classifyWidgetContent, parseWidgetContent, parseWidgetListContent, type InlineChatWidget, type InlineChatWidgetState } from "./inlineWidget";

/** Registry name of the widget that renders an event when `event_data.widget` is absent. */
export const getDefaultChatWidgetName = (eventType: string): string => {
    switch (eventType) {
        case AgentEventTypes.userMessage:
            return "DefaultAgentUserTurnCompletionWidget";
        case AgentEventTypes.llmToken:
        case AgentEventTypes.llmComplete:
        case AgentEventTypes.turnComplete:
        case AgentEventTypes.turnCompleteLegacy:
            return "DefaultAgentTurnCompletionWidget";
        case AgentEventTypes.toolCalling:
            return "DefaultAgentToolCallWidget";
        case AgentEventTypes.agentError:
        case AgentEventTypes.error:
            return "DefaultErrorChatWidget";
        case AgentEventTypes.executionCancelled:
        case AgentEventTypes.executionCancelledLegacy:
            return "DefaultNoticeChatWidget";
        case AgentEventTypes.llmRetry:
            return "DefaultLlmRetryChatWidget";
        case AgentEventTypes.contextCompacted:
            return "DefaultContextCompactedChatWidget";
        case AgentEventTypes.agentStarted:
        case AgentEventTypes.stepStarted:
        case AgentEventTypes.agentThinking:
            return "DefaultThinkingChatWidget";
        default:
            return "DefaultUnknownChatWidget";
    }
};

/** Assistant text events whose content may carry a widget as JSON (see parseWidgetContent). */
const TEXT_EVENT_TYPES = new Set<string>([
    AgentEventTypes.llmToken,
    AgentEventTypes.llmComplete,
    AgentEventTypes.turnComplete,
    AgentEventTypes.turnCompleteLegacy,
]);

type ErrorBoundaryProps = { widget: string; eventData: Record<string, any>; children: React.ReactNode };
type ErrorBoundaryState = { error: Error | null };

/** Keeps a throwing widget inside its own bubble; the rest of the thread keeps working. */
export class SolidChatWidgetErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
    state: ErrorBoundaryState = { error: null };

    static getDerivedStateFromError(error: Error): ErrorBoundaryState {
        return { error };
    }

    componentDidCatch(error: Error) {
        console.error(`[solidAgent] chat widget "${this.props.widget}" failed to render`, error);
    }

    componentDidUpdate(prev: ErrorBoundaryProps) {
        // A later update of the same widget gets a fresh attempt.
        if (this.state.error && prev.eventData !== this.props.eventData) this.setState({ error: null });
    }

    render() {
        if (!this.state.error) return this.props.children;
        return (
            <div className={styles.widgetFallback} role="alert">
                <span>The “{this.props.widget}” widget failed to render.</span>
                <pre className={styles.pre} style={{ maxHeight: 180 }}>{JSON.stringify(this.props.eventData, null, 2)}</pre>
            </div>
        );
    }
}

type SolidAgentChatItemProps = {
    item: AgentChatItem;
    agentName?: string;
    agentContext?: AgentContext;
    showMessageMeta?: boolean;
    onReply: (widgetId: string, widget: string, value: unknown) => void;
    onPrompt: (text: string) => void;
    onWidgetEvent?: SolidChatWidgetProps["emitEvent"];
    onStartNewSession?: () => void | Promise<void>;
};

/**
 * Renders one thread item. The widget named in `event_data.widget` wins; then the widgets the agent
 * sent as its text reply (`{"widgetName", "data"}` or `{"widgets": [...]}`, see parseWidgetListContent;
 * a reply that does not parse renders as text, unchanged); then a tool-name or user-message metadata
 * match; otherwise the default widget for the event type. All resolve
 * through the extension registry, so a UI module can register new chat widgets or override a
 * default by registering the same name.
 */
export const SolidAgentChatItem = ({ item, agentName, agentContext, showMessageMeta, onReply, onPrompt, onWidgetEvent, onStartNewSession }: SolidAgentChatItemProps) => {
    const isText = !item.widget && TEXT_EVENT_TYPES.has(item.eventType);
    const content = item.eventData?.content;
    const inlineState = useMemo(
        () => (isText ? classifyWidgetContent(content) : { state: "text" as const }),
        [isText, content],
    );
    const inlineWidgets = inlineState.state === "widget" ? inlineState.widgets : null;

    // A widget envelope is not valid JSON until its closing delimiters arrive.
    // Keep it out of the markdown fallback during that live-only interval.
    if (item.live && inlineState.state === "pending") return null;

    const baseWidgetId = item.widgetId ?? item.id;
    if (!inlineWidgets || inlineWidgets.length === 1) {
        return renderChatWidget({ item, inline: inlineWidgets?.[0] ?? null, widgetId: baseWidgetId, agentName, agentContext, showMessageMeta, onReply, onPrompt, onWidgetEvent, onStartNewSession });
    }
    // The first widget keeps the item's id so replies to single-widget replies are addressed as before.
    return (
        <>
            {inlineWidgets.map((inline, index) => {
                const widgetId = index === 0 ? baseWidgetId : `${baseWidgetId}:${index}`;
                return (
                    <React.Fragment key={widgetId}>
                        {renderChatWidget({ item, inline, widgetId, agentName, agentContext, showMessageMeta, onReply, onPrompt, onWidgetEvent, onStartNewSession })}
                    </React.Fragment>
                );
            })}
        </>
    );
};

type RenderChatWidgetParams = SolidAgentChatItemProps & {
    inline: InlineChatWidget | null;
    widgetId: string;
};

function renderChatWidget({ item, inline, widgetId, agentName, agentContext, showMessageMeta, onReply, onPrompt, onWidgetEvent, onStartNewSession }: RenderChatWidgetParams) {
    const toolWidgetName = item.eventType === AgentEventTypes.toolCalling
        ? getToolCallChatWidgetName(item.eventData?.tool_name, agentName)
        : null;
    const userWidgetName = item.eventType === AgentEventTypes.userMessage
        ? getUserMessageChatWidgetName(agentName)
        : null;
    const defaultWidgetName = getDefaultChatWidgetName(item.eventType);
    const widgetName = item.widget ?? inline?.widget ?? toolWidgetName ?? userWidgetName ?? defaultWidgetName;
    const widgetType = item.eventType === AgentEventTypes.toolCalling
        ? ExtensionComponentTypes.agentToolCallWidget
        : item.eventType === AgentEventTypes.userMessage
            ? ExtensionComponentTypes.agentUserTurnCompletionWidget
            : ExtensionComponentTypes.agentTurnCompletionWidget;
    const selectedWidget = (widgetType === ExtensionComponentTypes.agentToolCallWidget || isAgentWidgetAvailable(widgetName, agentName))
        ? getExtensionComponent(widgetName, widgetType)
        : null;
    const fallback = selectedWidget
        ? null
        : resolveChatWidgetFallback({
            requestedWidget: widgetType === ExtensionComponentTypes.agentTurnCompletionWidget
                ? (item.widget ?? inline?.widget)
                : null,
            defaultWidgetName,
            inline,
            rawEventData: item.eventData,
        });
    const resolvedWidgetName = selectedWidget ? widgetName : fallback!.widgetName;
    const DynamicWidget = selectedWidget ?? getExtensionComponent(resolvedWidgetName, widgetType);
    const eventData = fallback ? fallback.eventData : (inline ? inline.data : item.eventData);

    const widgetProps: SolidChatWidgetProps = {
        eventType: item.eventType,
        eventData,
        widgetId,
        live: !!item.live,
        final: !!item.final,
        timestamp: item.at,
        showMessageMeta,
        reply: (value: unknown) => onReply(widgetId, resolvedWidgetName, value),
        sendPrompt: onPrompt,
        emitEvent: onWidgetEvent,
        startNewSession: item.live ? undefined : onStartNewSession,
        agentContext,
    };

    return (
        <SolidChatWidgetErrorBoundary widget={resolvedWidgetName} eventData={eventData}>
            {DynamicWidget && <DynamicWidget {...widgetProps} />}
        </SolidChatWidgetErrorBoundary>
    );
}
