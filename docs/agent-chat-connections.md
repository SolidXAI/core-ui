# Agent chat connections

The shared `SolidAgentChat` component handles connection loss in Solid admin and embedded hosts, including Thing7. A lost WebSocket or a `session_replaced` frame blocks the chat with a dimmed backdrop and a non-dismissible dialog contained inside the chat window. The host application stays interactive. The underlying chat is inert to pointer and keyboard input; the blocker uses no page-wide portal, scroll lock, or focus trap. The message explains that another browser tab may have taken over and offers **Resume**.

Disconnected tabs do not reconnect automatically. Resume opens a socket, sends `resume_session` for the existing conversation, reloads the latest history, and reattaches browser previews. The blocker remains while the session handshake and initial history refresh are in progress. A failed handshake leaves Resume available for another attempt. A failed HTTP history refresh keeps the healthy WebSocket open and the previous thread visible, with a separate **Retry history** action; it does not reopen the connection blocker. Stale worker endpoints use the existing authentication/bootstrap flow; no host-page refresh is required.

A running turn belongs to the server session. Changing tabs or resuming does not cancel or restart it. Streamed events, completion, and requests for human input follow the active socket. Sent messages are not replayed on Resume. Token deltas are transient; saved events and messages restore the conversation after a gap.

The AgentHub worker sends `session_replaced` to the previous watcher and closes its socket with code `4009`. Deploy the runtime changes alongside the shared UI update so older tabs cannot silently retain an open socket after losing their event listener. Host applications must consume the updated shared UI or hosted embed build.

Validation:

```sh
node --test test/agent-chat-surface.test.cjs test/agent-socket.test.cjs test/agent-runtime-reconnect.test.cjs test/agent-host-auth.test.cjs test/agent-admin-navigation.test.cjs test/agent-availability.test.cjs
./node_modules/.bin/tsc --noEmit -p tsconfig.json
```
