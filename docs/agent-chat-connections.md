# Agent chat connections

The shared `SolidAgentChat` component handles connection loss in Solid admin and embedded hosts, including Thing7. A lost WebSocket or a `session_replaced` frame blocks the chat with a dimmed backdrop and a non-dismissible dialog. The message explains that another browser tab may have taken over and offers **Resume**.

Disconnected tabs do not reconnect automatically. Resume opens a socket, sends `resume_session` for the existing conversation, reloads the latest history, and reattaches browser previews. The blocker remains until the session is acknowledged and history has loaded. A failed handshake or recovery history request leaves Resume available for another attempt. Stale worker endpoints use the existing authentication/bootstrap flow; no host-page refresh is required.

A running turn belongs to the server session. Changing tabs or resuming does not cancel or restart it. Streamed events, completion, and requests for human input follow the active socket. Sent messages are not replayed on Resume. Token deltas are transient; saved events and messages restore the conversation after a gap.

Both runtime servers send `session_replaced` to the previous watcher and close its socket with code `4009`. Deploy the runtime changes alongside the shared UI update so older tabs cannot silently retain an open socket after losing their event listener. Host applications must consume the updated shared UI or hosted embed build.

Validation:

```sh
node --test test/agent-socket.test.cjs test/agent-runtime-reconnect.test.cjs test/agent-host-auth.test.cjs
./node_modules/.bin/tsc --noEmit -p tsconfig.json
```
