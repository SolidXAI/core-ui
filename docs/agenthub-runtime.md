# AgentHub runtime integration

AgentHub is the only live runtime. The existing wire spelling `agentHub` remains unchanged.
`agentRuntime` props may be omitted; the compatibility type accepts only `agentHub`.
`SolidAgentEmbedded` defaults to `solidx-native` when no agent ID or name is supplied.
Embedded chats retain private threads; the admin launcher retains its shared conversation.

## Configuration

`solidxAgentHubBackendUrl` (`AGENT_HUB_BACKEND_URL`) identifies the manager. Authentication supplies the
worker's HTTP and WebSocket URLs. `solidxAgentHubEnabled` (`AGENT_HUB_ENABLED=true`) enables integration.
`solidAgentEnabled` controls only launcher visibility; embedded chats and manager operations do not depend
on launcher visibility. The retired `solidxAgentBackendUrl`, `SOLIDX_AGENT_BACKEND_URL` and `SOLIDX_AGENT_URL`
are not used. Configure AgentHub explicitly before deploying this version of the UI and core module together.

Admin authentication exchanges the caller's default API key server-side through `/agent-chat/token`;
an agent ID or name is required. External embeds continue to use their own bootstrap and credential lifecycle.

## Message context

Every message sends AgentHub's `message_context` contract. The legacy outbound `context` field is gone.
The SDK's plain `context` option and an embedded chat's `inputContext` are adapted to the `solidx.context`
namespace. The admin host contributes the current route under `solidx.admin`, including the current record ID.
Context is prepared afresh for composer, SDK, prefill and widget messages; it is not carried forward from a prior turn.

Per-chat `beforeSend` callbacks can supply additional namespaced context. `onBeforeUserMessageSend`
contributors run only for the shared admin host, preventing an embedded or external chat from inheriting host context.
Later contributions replace earlier contributions with the same namespace. Explicit namespaced contributions
take precedence over plain SDK context. JSON shape, depth and the combined 32 KiB limit are checked before sending.

## Event isolation

Public notifications and SDK events include `conversationId`, `agentUrl`, `agentName` and `isHostConversation`.
`conversationId` identifies a mounted runtime independently of its backend session ID, so two viewers of the same
session do not receive one another's local events. Chat subscriptions filter by this identity; `solidAgent.on`
observes only shared host events. The iframe forwards public events only from its own agent URL.

Custom widgets should use their `emitEvent(event, payload)` prop to send `onWidgetEvent` notifications through
their owning runtime. Unscoped global `eventBus.emit("onWidgetEvent", ...)` calls are no longer forwarded to embeds.

Admin navigation and refresh additionally require a host event matching the active host session.

## Historical sessions

Session provenance remains `agentHub`, historical `solidx`, or null. Historical values remain readable and filterable,
and unrelated record updates do not default or relabel provenance. New session DTOs default to AgentHub and reject
retired runtime values. Cancellation retains its AgentHub-only guard. No data migration deletes or rewrites sessions.

Existing AgentHub host resume keys are retained. Private chats use a separate `.embedded` key, so an embed never
automatically takes over the saved launcher session. On upgrade an embed may need to choose its previous conversation
from history once; stored server history and retired browser storage are untouched.

## Verification

```sh
node --test test/agent-admin-navigation.test.cjs test/agent-availability.test.cjs test/agent-host-auth.test.cjs test/agent-runtime-reconnect.test.cjs test/agent-socket.test.cjs
./node_modules/.bin/tsc --noEmit -p tsconfig.json
```
