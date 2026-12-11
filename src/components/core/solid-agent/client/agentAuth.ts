import { getSession } from "../../../../adapters/auth/getSession";
import { solidPost } from "../../../../http/solidHttp";
import { agentIdOf, agentNameOf, isPreviewUrl, toHttpBase } from "./agentUrls";

/**
 * Agent login (same flow as the SolidX agent-ui).
 *
 * The user pastes a Solid API key once; POST <backend>/api/agent/api-keys/me (with the agentId, if
 * any) checks it with Solid and returns a random `agentToken`, a few public user fields, and where
 * to chat: `wsUrl` for the WebSocket and `httpUrl` for the REST calls. The configured backend URL is
 * only used to sign in and out. The API key stays on the agent server. The UI keeps the reply in
 * sessionStorage, so it is gone when the tab closes, and sends the agentToken on every WebSocket
 * frame and REST call. One entry per agent URL (backend + agent id).
 * An entry is also tied to the Solid user who created it, so another user in the same tab never
 * reuses it.
 *
 * Silent sign-in: a user signed in to SolidX never has to paste a key. When there is no login for an
 * agent, the UI asks Core for a short-lived personal key (POST /iam/api-keys/agent-chat, about 12
 * hours) and signs in with it. The key is kept in memory only, shared by every agent in the tab, and
 * replaced shortly before it expires. Pasting a key stays as the fallback, for example when Core
 * refuses or after the user signs out of the agent.
 */

export type AgentUser = { id?: number | string; username?: string; email?: string; mobile?: string; [key: string]: unknown };

export type AgentAuth = {
    agentToken: string;
    user: AgentUser;
    solidUserId: string | null;
    /** WebSocket URL to chat on. */
    wsUrl: string;
    /** Base URL for the REST calls (sessions, history). */
    httpUrl: string;
};

export type AgentSignInResult = { ok: true } | { ok: false; error: string; status: number };

const STORAGE_PREFIX = "solidx.agent-session:";

type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();

// Embed credentials never enter browser storage or depend on a Solid admin login.
const external = new Map<string, { auth: AgentAuth | null; renew: () => Promise<AgentAuth>; pending?: Promise<void> }>();

export type AgentBootstrap = Pick<AgentAuth, "agentToken" | "wsUrl" | "httpUrl" | "user">;

export function isExternalAgentAuth(agentUrl: string): boolean { return external.has(loginScope(agentUrl)); }

export function registerExternalAgentAuth(agentUrl: string, renew: () => Promise<AgentAuth>) {
    const scope = loginScope(agentUrl);
    const entry = { auth: null as AgentAuth | null, renew };
    external.set(scope, entry);
    return {
        setAuth(auth: AgentAuth) { entry.auth = auth; notify(agentUrl); },
        dispose() { if (external.get(scope) === entry) { external.delete(scope); notify(agentUrl); } },
    };
}

export async function renewExternalAgentAuth(agentUrl: string): Promise<void> {
    const entry = external.get(loginScope(agentUrl));
    if (!entry) return;
    if (!entry.pending) {
        entry.pending = entry.renew().then((auth) => {
            if (external.get(loginScope(agentUrl)) === entry) { entry.auth = auth; notify(agentUrl); }
        }).finally(() => { entry.pending = undefined; });
    }
    return entry.pending;
}

const ACTIVE_API_KEY_STORAGE = "solidx.active-agent-api-key";
let inMemoryActiveApiKey: string | null = null;
/** Set when the active key is a short-lived chat key from Core; null for a pasted key. */
let activeKeyExpiresAt: number | null = null;

export function getStoredActiveApiKey(): string | null {
    return inMemoryActiveApiKey;
}

export function setStoredActiveApiKey(key: string | null, expiresAt: number | null = null) {
    if (key !== inMemoryActiveApiKey) activeKeyExpiresAt = expiresAt;
    inMemoryActiveApiKey = key;
    try {
        // Ensure raw API key is never persisted in browser storage
        sessionStorage.removeItem(ACTIVE_API_KEY_STORAGE);
    } catch {
        // ignore
    }
}

/** One login per backend and agent. */
function loginScope(agentUrl: string) {
    if (/[?&]embedInstance=/.test(agentUrl)) return agentUrl;
    const agentName = agentNameOf(agentUrl);
    if (agentName) return `${toHttpBase(agentUrl)}?agentName=${encodeURIComponent(agentName)}`;
    const agentId = agentIdOf(agentUrl);
    if (agentId !== undefined) return `${toHttpBase(agentUrl)}?agentId=${agentId}`;
    return toHttpBase(agentUrl);
}

function storageKey(agentUrl: string) {
    return `${STORAGE_PREFIX}${loginScope(agentUrl)}`;
}

function notify(agentUrl: string) {
    listeners.get(loginScope(agentUrl))?.forEach((listener) => listener());
}

async function currentSolidUserId(): Promise<string | null> {
    const session = await getSession();
    const id = (session as any)?.user?.id;
    return id === undefined || id === null ? null : String(id);
}

export function readStored(agentUrl: string): AgentAuth | null {
    const embed = external.get(loginScope(agentUrl));
    if (embed) return embed.auth;
    try {
        let raw = sessionStorage.getItem(storageKey(agentUrl));
        if (!raw) {
            const agentId = agentIdOf(agentUrl);
            const agentName = agentNameOf(agentUrl);
            if (agentName && agentId !== undefined) {
                raw = sessionStorage.getItem(`${STORAGE_PREFIX}${toHttpBase(agentUrl)}?agentId=${agentId}`);
            }
        }
        const parsed = raw ? (JSON.parse(raw) as AgentAuth) : null;
        // Entries from before sign-in returned wsUrl/httpUrl are dropped, so the user signs in again.
        return parsed?.agentToken && parsed.wsUrl && parsed.httpUrl ? parsed : null;
    } catch {
        return null;
    }
}

/** The stored login for this agent backend, if it belongs to the signed-in Solid user. */
export async function loadAgentAuth(agentUrl: string): Promise<AgentAuth | null> {
    const embed = external.get(loginScope(agentUrl));
    if (embed) return embed.auth;
    const stored = readStored(agentUrl);
    const userId = await currentSolidUserId();
    if (stored) {
        if (stored.solidUserId !== userId) {
            clearAgentAuth(agentUrl);
            return null;
        }
        return stored;
    }
    // Shared tab auth: if we have the active API key stored for this tab, silently obtain token for this agent
    const activeKey = getStoredActiveApiKey();
    const keyStillFresh = activeKeyExpiresAt === null || activeKeyExpiresAt - Date.now() > KEY_RENEW_MARGIN_MS;
    if (activeKey && keyStillFresh) {
        const res = await signInWithApiKey(agentUrl, activeKey);
        if (res.ok) {
            return readStored(agentUrl);
        }
        // A pasted key that stopped working: let the user paste another. A chat key is only
        // replaced when the agent rejected the key itself; any other refusal would repeat.
        if (activeKeyExpiresAt === null) return null;
        if (res.status !== 401) {
            silentErrors.set(loginScope(agentUrl), { error: describeRefusal(res), at: Date.now() });
            return null;
        }
    }
    if (userId === null || silentSignInOff()) return null;
    // loadAgentAuth runs before every chat call; after a failure, wait before asking Core again.
    const failed = silentErrors.get(loginScope(agentUrl));
    if (failed && Date.now() - failed.at < SILENT_RETRY_MS) return null;
    return signInSilently(agentUrl);
}

/** A chat key is replaced when it has less than this left, so a chat never starts on a dying key. */
const KEY_RENEW_MARGIN_MS = 60 * 60 * 1000;
const SILENT_OFF_STORAGE = "solidx.agent-silent-sign-in-off";
const SILENT_RETRY_MS = 60 * 1000;
const silentErrors = new Map<string, { error: string; at: number }>();
let pendingChatKey: Promise<{ apiKey: string; expiresAt: number } | { error: string }> | null = null;

function silentSignInOff(): boolean {
    try {
        return sessionStorage.getItem(SILENT_OFF_STORAGE) === "1";
    } catch {
        return false;
    }
}

function setSilentSignInOff(off: boolean) {
    try {
        if (off) sessionStorage.setItem(SILENT_OFF_STORAGE, "1");
        else sessionStorage.removeItem(SILENT_OFF_STORAGE);
    } catch {
        // Storage blocked: silent sign-in simply stays on.
    }
}

/** Why the automatic sign-in for this agent failed, if it did; shown above the paste form. */
export function silentSignInError(agentUrl: string): string | null {
    return silentErrors.get(loginScope(agentUrl))?.error ?? null;
}

function describeRefusal(result: { error: string; status: number }) {
    return result.status === 403
        ? "Your account does not have access to this agent. Ask an administrator to add one of your roles to it."
        : result.error;
}

/** One request to Core at a time, shared by every agent in the tab. */
function requestChatKey() {
    if (!pendingChatKey) {
        pendingChatKey = (async () => {
            try {
                const response = await solidPost("/iam/api-keys/agent-chat", {});
                const data = response.data?.data ?? response.data;
                const expiresAt = Date.parse(data?.expiresAt);
                if (typeof data?.apiKey !== "string" || !data.apiKey || !Number.isFinite(expiresAt)) {
                    return { error: "SolidX did not return a chat key." };
                }
                return { apiKey: data.apiKey as string, expiresAt };
            } catch (error: any) {
                const status = error?.response?.status;
                const message = error?.response?.data?.message;
                if (status === 403 && !message) return { error: "Your role is not allowed to start AgentHub chats. Ask an administrator, or paste an API key." };
                return { error: typeof message === "string" ? message : "SolidX could not sign you in to the agent automatically." };
            } finally {
                // Later calls reuse the key through the in-memory active key, not this promise.
                setTimeout(() => { pendingChatKey = null; }, 0);
            }
        })();
    }
    return pendingChatKey;
}

async function signInSilently(agentUrl: string): Promise<AgentAuth | null> {
    const scope = loginScope(agentUrl);
    const key = await requestChatKey();
    if ("error" in key) {
        silentErrors.set(scope, { error: key.error, at: Date.now() });
        return null;
    }
    setStoredActiveApiKey(key.apiKey, key.expiresAt);
    const result = await signInWithApiKey(agentUrl, key.apiKey, { silent: true });
    if (!result.ok) {
        silentErrors.set(scope, { error: describeRefusal(result), at: Date.now() });
        return null;
    }
    silentErrors.delete(scope);
    return readStored(agentUrl);
}

export function clearAgentAuth(agentUrl: string) {
    const embed = external.get(loginScope(agentUrl));
    if (embed) {
        embed.auth = null;
        notify(agentUrl);
        void renewExternalAgentAuth(agentUrl).catch(() => { /* The embed route displays the failure and retry action. */ });
        return;
    }
    try {
        sessionStorage.removeItem(storageKey(agentUrl));
    } catch {
        // Storage blocked: nothing was stored.
    }
    notify(agentUrl);
}

/**
 * Signs out of the agent: forgets the login in this tab and asks the sign-in backend to forget the
 * token too (`DELETE /api/agent/api-keys/me`). A backend without that call just lets the token expire.
 */
export async function signOutOfAgent(agentUrl: string) {
    const stored = readStored(agentUrl);
    // Without this the chat would sign straight back in with a new key.
    setSilentSignInOff(true);
    clearAgentAuth(agentUrl);
    setStoredActiveApiKey(null);
    if (!stored) return;
    try {
        await fetch(`${stored.httpUrl.replace(/\/$/, "")}/api/agent/api-keys/me`, { method: "DELETE", headers: { Authorization: `Bearer ${stored.agentToken}` } });
    } catch {
        // Offline or unknown call: the token still expires when idle.
    }
}

/** Forget every agent login in this tab (e.g. on logout). */
export function clearAllAgentAuth() {
    setStoredActiveApiKey(null);
    setSilentSignInOff(false);
    silentErrors.clear();
    try {
        Object.keys(sessionStorage)
            .filter((key) => key.startsWith(STORAGE_PREFIX))
            .forEach((key) => sessionStorage.removeItem(key));
    } catch {
        // Storage blocked: nothing was stored.
    }
    listeners.forEach((set) => set.forEach((listener) => listener()));
}

/** The chat's full WebSocket endpoint, as named at sign-in; null until signed in. */
export function agentWsUrl(agentUrl: string): string | null {
    return readStored(agentUrl)?.wsUrl ?? null;
}

/** Checks the process named by the most recent AgentHub login before reusing its WebSocket URL. */
export async function isAgentProcessAvailable(auth: AgentAuth): Promise<boolean> {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    try {
        const response = await fetch(`${auth.httpUrl.replace(/\/$/, "")}/health`, {
            cache: "no-store",
            signal: controller.signal,
        });
        if (!response.ok) return false;
        const body = await response.json().catch(() => null);
        return body?.status === "ready";
    } catch {
        return false;
    } finally {
        window.clearTimeout(timeout);
    }
}

const pendingSignIns = new Map<string, Promise<AgentSignInResult>>();

/** Exchanges a Solid API key for an agentToken and stores it for this tab. */
export async function signInWithApiKey(agentUrl: string, apiKey: string, options: { silent?: boolean } = {}): Promise<AgentSignInResult> {
    const key = apiKey.trim();
    if (!key) return { ok: false, error: "Enter your API key.", status: 0 };
    const scope = loginScope(agentUrl);
    const inFlight = pendingSignIns.get(scope);
    if (inFlight) return inFlight;

    const promise: Promise<AgentSignInResult> = (async (): Promise<AgentSignInResult> => {
        try {
            const payload: Record<string, unknown> = { apiKey: key };
            const agentId = agentIdOf(agentUrl);
            const agentName = agentNameOf(agentUrl);
            if (agentId !== undefined) payload.agentId = agentId;
            if (agentName) payload.agentName = agentName;
            // Test the unpublished draft on a worker only this admin can reach.
            if (isPreviewUrl(agentUrl)) payload.preview = true;

            const attempt = () => fetch(`${toHttpBase(agentUrl)}/api/agent/api-keys/me`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            let res = await attempt();
            let body = await res.json().catch(() => null);
            const deadline = Date.now() + 30_000;
            while (res.status === 503 && body?.detail === "Worker is starting" && Date.now() < deadline) {
                await new Promise<void>((resolve) => setTimeout(resolve, 3000));
                res = await attempt();
                body = await res.json().catch(() => null);
            }
            if (!res.ok) {
                const detail = typeof body?.detail === "string" ? body.detail : null;
                return { ok: false, error: detail ?? `Sign-in failed (HTTP ${res.status}).`, status: res.status };
            }
            if (typeof body?.agentToken !== "string" || !body.agentToken) {
                return { ok: false, error: "The agent did not return a token.", status: res.status };
            }
            if (typeof body.wsUrl !== "string" || !body.wsUrl || typeof body.httpUrl !== "string" || !body.httpUrl) {
                return { ok: false, error: "The agent did not say where to connect.", status: res.status };
            }
            const auth: AgentAuth = {
                agentToken: body.agentToken,
                user: body.user ?? {},
                solidUserId: await currentSolidUserId(),
                wsUrl: body.wsUrl,
                httpUrl: body.httpUrl,
            };
            sessionStorage.setItem(storageKey(agentUrl), JSON.stringify(auth));
            setStoredActiveApiKey(key);
            if (!options.silent) {
                // A sign-in by hand turns automatic sign-in back on for this tab.
                setSilentSignInOff(false);
                silentErrors.delete(scope);
            }
            notify(agentUrl);
            return { ok: true };
        } catch (error) {
            return { ok: false, error: error instanceof Error ? error.message : "Could not reach the agent.", status: 0 };
        } finally {
            pendingSignIns.delete(scope);
        }
    })();

    pendingSignIns.set(scope, promise);
    return promise;
}

/** Calls `listener` whenever this agent backend's login is stored or cleared. Returns an unsubscribe. */
export function onAgentAuthChange(agentUrl: string, listener: Listener) {
    const base = loginScope(agentUrl);
    if (!listeners.has(base)) listeners.set(base, new Set());
    listeners.get(base)!.add(listener);
    return () => {
        listeners.get(base)?.delete(listener);
    };
}
