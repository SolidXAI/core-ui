import type { AgentAction, AgentConnection, AgentRuntimeType, AgentSessionOptions, AgentWireFrame } from "../types";
import type { AgentChatWidgetMetadata } from "../../../../types/extension-registry";
import { clearAgentAuth, isAgentProcessAvailable, loadAgentAuth, onAgentAuthChange, readStored, type AgentAuth } from "./agentAuth";

/**
 * WebSocket client for the agent, connecting to the full `wsUrl` named at sign-in (agentAuth.ts).
 *
 * Held outside Redux because sockets are not serializable; the host wires its listeners to
 * dispatch into agentSlice. Every outbound frame carries the `agentToken` from the agent login;
 * there is no socket until the user has signed in with an API key, and signing out closes it. Unexpected closes
 * block the chat until the user explicitly resumes it, avoiding competing tabs reclaiming
 * the session. Resume re-sends `resume_session` without replaying already-sent messages.
 */

const CONNECT_TIMEOUT_MS = 20000;
/** The built-in SolidX model: never turned off, but it needs a model set up on the Providers page. */
const NATIVE_PROVIDER = "solidx";
/** The agent's error code when a CLI provider is turned off or not enabled on the server. */
const PROVIDER_UNAVAILABLE = "PROVIDER_UNAVAILABLE";

/** Trims an agent error and ends it with one full stop, so it can stand next to other sentences. */
function sentence(text: string) {
    const trimmed = text.trim().replace(/\.+$/, "");
    return trimmed && `${trimmed}.`;
}

type EventListener = (frame: AgentWireFrame) => void;
type StatusListener = (status: AgentConnection) => void;
type SentListener = (action: AgentAction) => void;

function sessionOwner(auth: AgentAuth) {
    const agentUserId = auth.user?.id;
    return auth.solidUserId || agentUserId != null
        ? JSON.stringify([auth.solidUserId, agentUserId == null ? null : String(agentUserId)])
        : auth.agentToken;
}

export class AgentSocket {
    private ws: WebSocket | null = null;
    private blocked = false;
    /** Why the chat is blocked: "session_replaced" when another tab took the chat over, else a lost connection. */
    private blockReason: string | null = null;
    private resuming = false;
    private needsFreshAuth = false;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private closedByUser = false;
    private queue: AgentAction[] = [];
    private eventListeners = new Set<EventListener>();
    private statusListeners = new Set<StatusListener>();
    private sentListeners = new Set<SentListener>();
    private discardedListeners = new Set<(actions: AgentAction[]) => void>();
    /**
     * Sessions this socket stopped waiting for (newSession while their handshake was still in flight). The agent still
     * answers those handshakes, in order, before it answers the new one; such a reply must not ready the new session.
     */
    private staleSessionIds = new Set<string>();
    /** Sessions cancelled by id (see cancelSession), which may not be the current one. */
    private remoteCancels = new Set<string>();
    private sessionId: string | null = null;
    private owner: string | null = null;
    private provider: string | null = null;
    private model: string | null = null;
    private sessionOptions: AgentSessionOptions = {};
    /** Options saved for a resumed history row, sent only if start_session restarts after SESSION_EXPIRED. */
    private restartOptions: AgentSessionOptions = {};
    /** The next new session's provider was picked by the user (New chat, provider menu), not opened on its own: an
     * agent set to a CLI provider keeps it instead of starting on its own CLI. */
    private providerChosen = false;
    /** False until the agent confirms the session (session_started) on the current socket. */
    private sessionReady = false;
    private unacknowledgedMessage: AgentAction | null = null;
    private onSessionExpiredHook: (() => void) | null = null;
    /** A SolidX chat was asked for in place of a refused provider, and the agent has not answered yet. ``provider``,
     * ``model`` and ``providerChosen`` are what the chat had before, so a retry starts from there. */
    private fallback: { reason: string; droppedMessage: boolean; provider: string | null; model: string | null; providerChosen: boolean } | null = null;
    private refusal: string | null = null;
    /** Setting changes made before the session was ready; sent once it is (see ``updateSession``). */
    private pendingChanges: { provider?: string; model?: string } & AgentSessionOptions = {};

    private offAuthChange: () => void;
    private readonly debugEmbed: boolean;

    constructor(
        private agentUrl: string,
        private restoreSession: (auth: AgentAuth, ownerChanged: boolean) => string | null,
        private checkProcessAvailability = true,
        initialProvider: string | null = null,
        initialModel: string | null = null,
        initialOptions?: AgentSessionOptions,
        private widgetCatalog: AgentChatWidgetMetadata[] = [],
    ) {
        this.provider = initialProvider;
        this.model = initialModel;
        if (initialOptions) this.sessionOptions = { ...initialOptions };
        this.debugEmbed = !checkProcessAvailability;
        if (this.debugEmbed) console.info("[agent-embed][runtime] socket created", { endpoint: this.safeEndpoint(), provider: initialProvider, model: initialModel, options: initialOptions });
        // Signing in opens the socket on the wsUrl it named; signing out (or the token expiring) closes it.
        this.offAuthChange = onAgentAuthChange(agentUrl, () => this.connect());
    }

    get runtime(): AgentRuntimeType {
        return "agentHub";
    }

    private openSession() {
        const provider = this.provider ?? undefined;
        const model = this.model ?? undefined;
        const runtime = this.runtime;
        void this.sendRaw(
            this.sessionId
                ? { action: "resume_session", session_id: this.sessionId, runtime, widget_catalog: this.widgetCatalog }
                : { action: "start_session", provider, model, runtime, widget_catalog: this.widgetCatalog, ...this.restartOptions, ...this.sessionOptions,
                    ...(this.providerChosen ? { provider_chosen: true } : {}) }
        );
    }

    get currentSessionId() {
        return this.sessionId;
    }

    /** Why the agent refused to open this chat; null when the chat is blocked for another reason, such as a lost connection. */
    get refusalMessage() {
        return this.refusal;
    }

    /** Whether the chat is blocked because another tab opened it (close code 4009 or session_replaced), not a lost connection. */
    get replacedByAnotherTab() {
        return this.blocked && this.blockReason === "session_replaced";
    }

    get currentProvider() {
        return this.provider;
    }

    get currentModel() {
        return this.model;
    }

    get currentSessionOptions(): Readonly<AgentSessionOptions> {
        return this.sessionOptions;
    }

    setProvider(provider: string, model?: string) {
        this.provider = provider;
        if (model !== undefined) this.model = model;
    }

    setOnSessionExpired(listener: () => void) {
        this.onSessionExpiredHook = listener;
    }

    onEvent(listener: EventListener) {
        this.eventListeners.add(listener);
        return () => this.eventListeners.delete(listener);
    }

    onStatus(listener: StatusListener) {
        this.statusListeners.add(listener);
        return () => this.statusListeners.delete(listener);
    }

    onSent(listener: SentListener) {
        this.sentListeners.add(listener);
        return () => this.sentListeners.delete(listener);
    }

    /** Called with the queued actions a new session or an owner change threw away, so they are reported and not lost silently. */
    onDiscarded(listener: (actions: AgentAction[]) => void) {
        this.discardedListeners.add(listener);
        return () => this.discardedListeners.delete(listener);
    }

    private discardQueue() {
        const dropped = this.queue;
        this.queue = [];
        if (dropped.length) this.discardedListeners.forEach((listener) => listener(dropped));
    }

    connect() {
        if (this.closedByUser || this.blocked) return;
        const auth = readStored(this.agentUrl);
        if (!auth) {
            if (this.debugEmbed) console.warn("[agent-embed][runtime] no WebSocket URL is available from auth yet");
            this.resuming = false;
            this.disconnect();
            return;
        }
        const owner = sessionOwner(auth);
        if (this.owner !== owner) {
            const ownerChanged = this.owner !== null;
            if (ownerChanged) {
                this.disconnect();
                this.discardQueue();
                this.unacknowledgedMessage = null;
                // The previous user's unsent changes and provider pick are not the new user's.
                this.pendingChanges = {};
                this.restartOptions = {};
                this.providerChosen = false;
                this.fallback = null;
            }
            this.owner = owner;
            this.sessionId = this.restoreSession(auth, ownerChanged);
        }
        const state = this.ws?.readyState;
        if (state === WebSocket.OPEN || state === WebSocket.CONNECTING) return;
        const url = auth.wsUrl;
        this.setStatus(this.resuming ? "reconnecting" : "connecting");
        if (this.debugEmbed) console.info("[agent-embed][runtime] opening WebSocket", { endpoint: this.safeEndpoint(url) });

        let ws: WebSocket;
        try {
            ws = new WebSocket(url);
        } catch (error) {
            if (this.debugEmbed) console.error("[agent-embed][runtime] WebSocket construction failed", { name: error instanceof Error ? error.name : "unknown", message: error instanceof Error ? error.message : String(error) });
            this.block("connection_failed");
            return;
        }
        this.ws = ws;
        this.timer = setTimeout(() => { if (this.ws === ws) this.block("handshake_timeout"); }, CONNECT_TIMEOUT_MS);

        ws.onopen = () => {
            if (this.ws !== ws) return;
            if (this.debugEmbed) console.info("[agent-embed][runtime] WebSocket open");
            this.sessionReady = false;
            this.staleSessionIds.clear();
            this.openSession();
        };

        ws.onmessage = (message) => {
            if (this.ws !== ws) return;
            let frame: AgentWireFrame;
            try {
                frame = JSON.parse(message.data);
            } catch {
                return;
            }
            const eventType = frame.event_type ?? frame.type;
            const payload = frame.event_data ?? frame.data;
            if (this.debugEmbed) console.info("[agent-embed][runtime] WebSocket frame", { eventType, hasSessionId: !!(frame.session_id ?? payload?.session_id), isError: eventType === "error" });
            if (eventType === "session_replaced") {
                const sid = frame.session_id ?? payload?.session_id;
                if (!sid || sid === this.sessionId) this.block("session_replaced");
                return;
            }
            if (eventType === "session_started" && this.isStaleHandshake(frame.session_id ?? payload?.session_id)) {
                return;
            }
            if (eventType === "session_started" || eventType === "session_updated") {
                // After an agent restart the old session is gone and resume returns a new id.
                this.sessionId = frame.session_id ?? payload?.session_id ?? this.sessionId;
                const p = frame.provider ?? payload?.provider;
                if (p) this.provider = p;
                const m = frame.model ?? payload?.model;
                if (m) this.model = m;
                const reasoning = frame.reasoning ?? payload?.reasoning;
                const speed = frame.speed ?? payload?.speed;
                const nextOptions: AgentSessionOptions = { ...this.sessionOptions };
                if (typeof reasoning === "string") nextOptions.reasoning = reasoning;
                else if ("reasoning" in frame || (payload && "reasoning" in payload)) delete nextOptions.reasoning;
                if (typeof speed === "string") nextOptions.speed = speed;
                else if ("speed" in frame || (payload && "speed" in payload)) delete nextOptions.speed;
                this.sessionOptions = nextOptions;
                if (eventType === "session_started") {
                    this.restartOptions = {};
                    this.refusal = null;
                    this.sessionReady = true;
                    if (this.timer) clearTimeout(this.timer);
                    this.timer = null;
                    this.resuming = false;
                    this.setStatus("open");
                    this.flushPendingChanges();
                    this.flushQueue();
                }
            } else if (eventType === "error" && /agent token/i.test(String(payload?.error ?? ""))) {
                // The agent forgot the token (idle 30 min or restarted): sign in again.
                this.sessionReady = false;
                if (this.unacknowledgedMessage) this.queue.push(this.unacknowledgedMessage);
                this.unacknowledgedMessage = null;
                clearAgentAuth(this.agentUrl);
            } else if (eventType === "error" && this.isRemoteCancelError(String(payload?.error ?? frame?.error ?? ""))) {
                // About a session cancelled from elsewhere (it may be gone): the current one is unaffected.
                return;
            } else if (
                eventType === "error" &&
                (payload?.code === "SESSION_NOT_FOUND" ||
                    payload?.code === "SESSION_EXPIRED" ||
                    frame?.code === "SESSION_NOT_FOUND" ||
                    frame?.code === "SESSION_EXPIRED" ||
                    /session (?:not found|does not exist|expired)|unknown session/i.test(String(payload?.error ?? frame?.error ?? "")))
            ) {
                // The session no longer exists on the agent server (e.g. server restarted or CLI session expired).
                if (this.debugEmbed) console.warn("[agent-embed][runtime] session not found or expired; recovering with fresh session", { error: payload?.error, code: payload?.code });
                this.sessionId = null;
                this.sessionReady = false;
                if (this.unacknowledgedMessage) this.queue.push(this.unacknowledgedMessage);
                this.unacknowledgedMessage = null;
                this.onSessionExpiredHook?.();
                const provider = this.provider ?? undefined;
                const model = this.model ?? undefined;
                void this.sendRaw({
                    action: "start_session",
                    provider,
                    model,
                    runtime: this.runtime,
                    widget_catalog: this.widgetCatalog,
                    ...this.restartOptions,
                    ...this.sessionOptions,
                    ...(this.providerChosen ? { provider_chosen: true } : {}),
                });
                return;
            } else if (
                eventType === "error" &&
                !this.sessionReady &&
                !this.sessionId &&
                (payload?.code ?? frame?.code) === PROVIDER_UNAVAILABLE &&
                !(this.provider === NATIVE_PROVIDER && this.providerChosen)
            ) {
                // (Refused though it asked for SolidX: the agent is set to a CLI provider and put the chat on it. Once
                // SolidX was insisted on with provider_chosen, another refusal blocks instead of looping.)
                // start_session was refused because its CLI provider is turned off or not enabled. That is not a lost
                // connection: blocking here would leave the chat (and its provider picker) unusable behind the Resume
                // dialog, and Resume would send the same refused provider again.
                this.fallBackToNativeProvider(frame, payload);
                return;
            } else if (eventType === "error" && !this.sessionReady) {
                // A rejected handshake must never enable the composer or flush queued turns.
                this.eventListeners.forEach((listener) => listener(frame));
                this.block("session_rejected", undefined, this.describeRefusal(String(payload?.error ?? frame?.error ?? "")));
                return;
            }
            if (eventType === "UserMessage" || eventType === "turn_complete" || eventType === "error") {
                this.unacknowledgedMessage = null;
            }
            // Drop frames for a different session (e.g. background session still running or after a switch).
            const frameSession = frame.session_id ?? payload?.session_id;
            if (eventType !== "session_started") {
                if (frameSession && frameSession !== this.sessionId) return;
                if (!frameSession && this.sessionId && eventType !== "error") return;
                if (!this.sessionId && eventType !== "error") return;
            }
            this.eventListeners.forEach((listener) => listener(frame));
            if (eventType === "session_started") this.announceFallback();
        };

        ws.onclose = (event) => {
            if (this.ws !== ws) return;
            if (this.debugEmbed) console.warn("[agent-embed][runtime] WebSocket closed", { code: event.code, reason: event.reason, clean: event.wasClean });
            this.ws = null;
            this.sessionReady = false;
            if (this.closedByUser) {
                this.setStatus("idle");
                return;
            }
            if (event.code === 1012 || event.code === 4421) {
                // Refresh credentials only on Resume; bootstrapping now would reclaim a background tab.
                this.needsFreshAuth = true;
            }
            this.block(event.code === 4009 ? "session_replaced" : "connection_lost", event.code);
        };

        ws.onerror = () => {
            if (this.debugEmbed) console.error("[agent-embed][runtime] WebSocket error event");
            // onclose follows and handles the reconnect.
        };
    }

    /** The reply to a handshake we abandoned (see staleSessionIds); the session we want is answered next. */
    private isStaleHandshake(sessionId: string | undefined) {
        return !!sessionId && this.staleSessionIds.delete(sessionId);
    }

    /**
     * Cancels the turn of the given session, current or not. Never queued: a queued action is re-addressed to the current
     * session, which would cancel the wrong turn. Returns false when it could not be sent, so the turn may still be running.
     */
    cancelSession(sessionId: string): boolean {
        if (this.closedByUser || this.blocked || this.ws?.readyState !== WebSocket.OPEN || !readStored(this.agentUrl)) return false;
        this.remoteCancels.add(sessionId);
        void this.sendRaw({ action: "cancel", session_id: sessionId }, false);
        return true;
    }

    /**
     * Sends an action, or queues it until the socket and session are ready. Returns false when the action was dropped
     * because the socket was closed or blocked, so the caller can report it instead of showing a message that never left.
     */
    send(action: AgentAction): boolean {
        if (this.closedByUser || this.blocked) return false;
        const resolvedAction: AgentAction =
            action.action === "message"
                ? { ...this.sessionOptions, ...action }
                : action;
        if (this.ws?.readyState === WebSocket.OPEN && this.sessionId && this.sessionReady) {
            void this.sendRaw(resolvedAction);
        } else {
            this.queue.push(resolvedAction);
            this.connect();
        }
        return true;
    }

    /** Whether `send` would accept an action now (not closed, not blocked). */
    get accepting() {
        return !this.closedByUser && !this.blocked;
    }

    /**
     * Sends only on a ready socket and session, returning false instead of queueing: live-view input
     * and control requests must not replay late after a reconnect.
     */
    sendNow(action: AgentAction): boolean {
        if (this.closedByUser || this.blocked || this.ws?.readyState !== WebSocket.OPEN || !this.sessionId || !this.sessionReady) return false;
        void this.sendRaw(action, false);
        return true;
    }

    /** Starts a fresh conversation (drops the current session id). */
    newSession(opts?: { provider?: string; model?: string } & AgentSessionOptions) {
        if (opts?.provider) this.provider = opts.provider;
        if (opts?.model !== undefined) this.model = opts.model;
        else if (opts?.provider) this.model = null;
        if (opts) {
            const { provider: _p, model: _m, ...rest } = opts;
            this.sessionOptions = { ...rest };
        } else {
            this.sessionOptions = {};
        }
        this.restartOptions = {};
        this.unacknowledgedMessage = null;
        if (this.sessionId && !this.sessionReady) this.staleSessionIds.add(this.sessionId);
        this.sessionId = null;
        this.sessionReady = false;
        this.pendingChanges = {};
        this.discardQueue();
        this.providerChosen = true;
        this.fallback = null;
        // The agent refused the last chat, not the connection: a new chat, on another provider perhaps, may start.
        // Any other block waits for Resume.
        if (this.blocked && this.refusal) {
            this.blocked = false;
            this.refusal = null;
        }
        const payload: AgentAction = {
            action: "start_session",
            provider: this.provider ?? undefined,
            model: this.model ?? undefined,
            runtime: this.runtime,
            widget_catalog: this.widgetCatalog,
            ...this.sessionOptions,
            provider_chosen: true,
        };
        if (this.ws?.readyState === WebSocket.OPEN) void this.sendRaw(payload);
        else this.connect();
    }

    /**
     * Changes provider, model, or parameters of the active session.
     *
     * Only the fields given are sent. The backend applies every field it receives and refuses one the CLI cannot
     * take, so re-sending cached options (a reasoning level the new model lacks, a speed the provider has no setting
     * for) would make an unrelated change fail. A change made before the session is ready is sent once it is.
     */
    updateSession(opts: { provider?: string; model?: string } & AgentSessionOptions) {
        if (opts.provider) this.provider = opts.provider;
        if (opts.model !== undefined) this.model = opts.model;
        const { provider: _p, model: _m, ...rest } = opts;
        this.sessionOptions = { ...this.sessionOptions, ...rest };
        if (this.sessionId && this.sessionReady && this.ws?.readyState === WebSocket.OPEN) {
            void this.sendRaw({ action: "update_session", session_id: this.sessionId, runtime: this.runtime, ...opts });
        } else {
            this.pendingChanges = { ...this.pendingChanges, ...opts };
        }
    }

    /**
     * Starts a SolidX chat after the requested CLI provider was refused. The chat says so once SolidX has started
     * (``announceFallback``): the agent can refuse that too, for example when no SolidX model is set up.
     *
     * Settings and queued turns of the refused provider are dropped rather than sent to SolidX: a message the user
     * addressed to one provider must not silently run on another, so the notice tells them it was not sent.
     */
    private fallBackToNativeProvider(frame: AgentWireFrame, payload: Record<string, any> | undefined) {
        this.fallback = {
            reason: sentence(String(payload?.error ?? frame?.error ?? "")) || "This provider is unavailable.",
            droppedMessage: this.queue.some((action) => action.action === "message"),
            provider: this.provider,
            model: this.model,
            providerChosen: this.providerChosen,
        };
        this.provider = NATIVE_PROVIDER;
        this.model = null;
        this.sessionOptions = {};
        this.restartOptions = {};
        this.pendingChanges = {};
        this.queue = [];
        this.unacknowledgedMessage = null;
        // Without provider_chosen, an agent set to a CLI provider would be put back on that refused CLI.
        this.providerChosen = true;
        void this.sendRaw({ action: "start_session", provider: NATIVE_PROVIDER, runtime: this.runtime, widget_catalog: this.widgetCatalog, provider_chosen: true });
    }

    private announceFallback() {
        if (!this.fallback) return;
        const { reason, droppedMessage } = this.fallback;
        this.fallback = null;
        const message = `${reason} Started a SolidX chat instead${droppedMessage ? "; your message was not sent" : ""}.`;
        // A neutral note, not an error: the chat did start. It is kept out of the collapsed "Worked for" group.
        const notice: AgentWireFrame = { type: "Notice", data: { message, standalone: true } };
        this.eventListeners.forEach((listener) => listener(notice));
    }

    /** The text for the blocked chat. After a refused fallback it gives both reasons and undoes the fallback, so a
     * retry asks for the original provider again, which may have been turned back on. */
    private describeRefusal(error: string): string | undefined {
        const message = sentence(error);
        if (!this.fallback) return message || undefined;
        const { reason, droppedMessage, provider, model, providerChosen } = this.fallback;
        this.fallback = null;
        this.provider = provider;
        this.model = model;
        this.providerChosen = providerChosen;
        return [reason, "A SolidX chat could not start instead.", message, droppedMessage ? "Your message was not sent." : ""]
            .filter(Boolean).join(" ");
    }

    /** Sends the changes made while the session was not ready, after the server's own snapshot has arrived. */
    private flushPendingChanges() {
        if (!this.sessionId || Object.keys(this.pendingChanges).length === 0) return;
        const changes = this.pendingChanges;
        this.pendingChanges = {};
        void this.sendRaw({ action: "update_session", session_id: this.sessionId, runtime: this.runtime, ...changes });
    }

    /**
     * Switches to an existing conversation. The backend restores the authoritative provider and options, so the frame
     * carries only the id; `opts` are kept to start a replacement with the same settings if the session expired.
     */
    resume(sessionId: string, opts?: { provider?: string; model?: string } & AgentSessionOptions) {
        this.fallback = null;
        this.provider = opts?.provider ?? null;
        this.model = opts?.model ?? null;
        this.sessionOptions = {};
        const nextRestart: AgentSessionOptions = {};
        if (opts?.reasoning !== undefined) nextRestart.reasoning = opts.reasoning;
        if (opts?.speed !== undefined) nextRestart.speed = opts.speed;
        if (opts?.fast !== undefined) nextRestart.fast = opts.fast;
        this.restartOptions = nextRestart;
        if (this.sessionId && this.sessionId !== sessionId && !this.sessionReady) this.staleSessionIds.add(this.sessionId);
        this.staleSessionIds.delete(sessionId);
        this.sessionId = sessionId;
        this.sessionReady = false;
        this.pendingChanges = {};
        if (this.ws?.readyState === WebSocket.OPEN) {
            void this.sendRaw({
                action: "resume_session",
                session_id: sessionId,
                runtime: this.runtime,
                widget_catalog: this.widgetCatalog,
            });
        } else {
            this.connect();
        }
    }

    /** Closes for good (the runtime is being disposed). */
    close() {
        this.offAuthChange();
        this.closedByUser = true;
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        this.ws?.close();
        this.ws = null;
    }

    /** Drops the socket after sign-out; the next sign-in reconnects. */
    private disconnect() {
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        this.sessionReady = false;
        if (this.ws) {
            this.ws.onclose = null; // No reconnect.
            this.ws.close();
            this.ws = null;
        }
        this.setStatus("idle");
    }

    private isRemoteCancelError(error: string): boolean {
        return Array.from(this.remoteCancels).some((id) => id !== this.sessionId && error.includes(id));
    }

    private flushQueue() {
        const pending = this.queue;
        this.queue = [];
        pending.forEach((action) => {
            // Queued messages were addressed before a session existed; point them at the current one.
            const addressed = "session_id" in action && this.sessionId ? { ...action, session_id: this.sessionId } : action;
            void this.sendRaw(addressed as AgentAction);
        });
    }

    private async sendRaw(action: AgentAction, queueOnFailure = true) {
        const ws = this.ws;
        const owner = this.owner;
        const auth = await loadAgentAuth(this.agentUrl);
        if (this.closedByUser || this.blocked || ws !== this.ws || owner !== this.owner || (auth && sessionOwner(auth) !== owner)) return;
        if (!auth || ws?.readyState !== WebSocket.OPEN) {
            if (this.debugEmbed) console.warn("[agent-embed][runtime] skipped outbound frame", { action: action.action, hasAgentToken: !!auth, socketOpen: ws?.readyState === WebSocket.OPEN });
            if (queueOnFailure && action.action !== "start_session" && action.action !== "resume_session") this.queue.push(action);
            return;
        }
        if (this.debugEmbed) console.info("[agent-embed][runtime] sending WebSocket action", { action: action.action });
        ws.send(JSON.stringify({ ...action, agentToken: auth.agentToken }));
        if (action.action === "message") {
            this.unacknowledgedMessage = action;
            this.sentListeners.forEach((listener) => listener(action));
        }
    }

    /** Explicitly reattach this tab. Auth refresh uses the host's existing bootstrap listeners. */
    async reconnect() {
        if (this.closedByUser || (this.resuming && !this.blocked)) return;
        if (!this.blocked && this.sessionReady && this.ws?.readyState === WebSocket.OPEN) return;
        this.blocked = false;
        this.resuming = true;
        this.unacknowledgedMessage = null; // It may already have executed; never replay it.
        this.setStatus("reconnecting");
        let refreshAuth = this.needsFreshAuth || !readStored(this.agentUrl);
        if (!refreshAuth && this.checkProcessAvailability) {
            const auth = await loadAgentAuth(this.agentUrl);
            refreshAuth = !auth || !(await isAgentProcessAvailable(auth));
            if (this.closedByUser || this.blocked || this.ws) return;
        }
        if (refreshAuth) {
            this.needsFreshAuth = false;
            clearAgentAuth(this.agentUrl);
        }
        this.connect();
    }

    /** Pause delivery until Resume after a socket failure or a confirmed tab takeover. */
    block(reason = "connection_lost", closeCode?: number, refusal?: string) {
        if (this.closedByUser || this.blocked) return;
        // No message content or credentials: make recurring failures diagnosable in the console.
        console.warn("[agent-chat] connection blocked", { reason, ...(closeCode !== undefined ? { closeCode } : {}) });
        this.blocked = true;
        this.blockReason = reason;
        this.refusal = refusal ?? null;
        this.resuming = false;
        this.sessionReady = false;
        this.unacknowledgedMessage = null;
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        const ws = this.ws;
        this.ws = null;
        ws?.close();
        this.setStatus("blocked");
    }

    private setStatus(status: AgentConnection) {
        if (this.debugEmbed) console.info("[agent-embed][runtime] connection status", { status });
        this.statusListeners.forEach((listener) => listener(status));
    }

    private safeEndpoint(url = this.agentUrl) {
        try {
            const parsed = new URL(url);
            return `${parsed.origin}${parsed.pathname}`;
        } catch {
            return "invalid-url";
        }
    }
}
