import { SolidChatWidgetProps } from "../../../../types/solid-core";

/**
 * Default widget for AgentHub's `LlmRetry` event: hidden.
 *
 * TODO: add a provision for per-agent retry widgets. The retry event resolves to this fixed name only,
 * so a UI module cannot show its own for selected agents. Add a lookup like
 * getUserMessageChatWidgetName (metadata marker such as `llmRetry: true`, scoped by `agents`).
 */
export const DefaultLlmRetryChatWidget = (_props: SolidChatWidgetProps) => null;

Object.assign(DefaultLlmRetryChatWidget, { getExtensionMetadata: () => ({
    chatInteraction: { role: "event-renderer", agentSelectable: false },
}) });
