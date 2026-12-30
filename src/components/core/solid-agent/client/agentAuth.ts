import { solidAxios } from "../../../../http/solidHttp";
import { getSession } from "../../../../adapters/auth/getSession";
import type { AgentInputDefinition } from "../embed/agentEmbedProtocol";
import { agentIdOf, agentNameOf, toHttpBase } from "./agentUrls";

/**
 * Admin chat exchanges its authenticated host session at /agent-chat/token for an agentToken,
 * wsUrl and httpUrl. Solid recovers the user's default API key server-side. If that fails, the
 * existing manual API-key sign-in remains available. Raw keys are never persisted in the browser.
 *
 * The returned token is scoped to a backend and agent and stored in sessionStorage for this tab.
 * Each entry records its Solid user ID so another account cannot reuse it. External SDK embeds
 * use their host token provider and keep credentials in memory instead.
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
    /** What the agent asks for before a chat starts. Missing from an older backend. */
    requiredInputs?: AgentInputDefinition[];
};

export type AgentSignInResult = { ok: true } | { ok: false; error: string; status: number; reason?: string };
export type AgentSignInFailure = Extract<AgentSignInResult, { ok: false }>;

// Invalidates token exchanges when the Admin account signs out.
let authEpoch = 0;
function authVersion(agentUrl: string) { return `${authEpoch}:${hostSignInGeneration(agentUrl)}`; }

const STORAGE_PREFIX = "solidx.agent-session:";

type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();

// Embed credentials never enter browser storage or depend on a Solid admin login.
const external = new Map<string, { auth: AgentAuth | null; renew: () => Promise<AgentAuth>; pending?: Promise<void> }>();

export type AgentBootstrap = Pick<AgentAuth, "agentToken" | "wsUrl" | "httpUrl" | "user" | "requiredInputs">;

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

export function getStoredActiveApiKey(): string | null {
    return inMemoryActiveApiKey;
}

export function setStoredActiveApiKey(key: string | null) {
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
    if (isHostAgentSignInSuspended(agentUrl)) return null;
    const stored = readStored(agentUrl);
    const userId = await currentSolidUserId();
    if (isHostAgentSignInSuspended(agentUrl)) return null;
    if (stored) {
        if (stored.solidUserId !== userId) {
            clearAgentAuth(agentUrl);
            return null;
        }
        return stored;
    }
    // Shared tab auth: if we have the active API key stored for this tab, silently obtain token for this agent
    const activeKey = getStoredActiveApiKey();
    if (activeKey) {
        const res = await signInWithApiKey(agentUrl, activeKey);
        if (res.ok) {
            return readStored(agentUrl);
        }
    }
    return null;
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
        const agentId = agentIdOf(agentUrl);
        if (agentNameOf(agentUrl) && agentId !== undefined) {
            sessionStorage.removeItem(`${STORAGE_PREFIX}${toHttpBase(agentUrl)}?agentId=${agentId}`);
        }
    } catch {
        // Storage blocked: nothing was stored.
    }
    notify(agentUrl);
}

/**
 * Signs out of the agent: forgets the login in this tab and asks the sign-in backend to forget the
 * token too (`DELETE /api/agent/api-keys/me`). A backend without that call just lets the token expire.
 */
export async function signOutOfAgent(agentUrl: string, options?: { suspendHostSignIn?: boolean }) {
    const stored = readStored(agentUrl);
    if (options?.suspendHostSignIn && !isExternalAgentAuth(agentUrl)) suspendHostAgentSignIn(agentUrl);
    setStoredActiveApiKey(null);
    clearAgentAuth(agentUrl);
    if (!stored) return;
    try {
        await fetch(`${stored.httpUrl.replace(/\/$/, "")}/api/agent/api-keys/me`, { method: "DELETE", headers: { Authorization: `Bearer ${stored.agentToken}` } });
    } catch {
        // Offline or unknown call: the token still expires when idle.
    }
}

/** Forget every agent login in this tab (e.g. on logout). */
export function clearAllAgentAuth() {
    authEpoch++;
    setStoredActiveApiKey(null);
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

// Intentional Admin logout is scoped to this agent; external embeds use their own lifecycle.
const hostSignInState = new Map<string, { generation: number; suspended: boolean }>();

function hostSignInGeneration(agentUrl: string): number {
    return hostSignInState.get(loginScope(agentUrl))?.generation ?? 0;
}

export function isHostAgentSignInSuspended(agentUrl: string): boolean {
    return hostSignInState.get(loginScope(agentUrl))?.suspended ?? false;
}

/** Called when a host-authenticated chat mounts again after the user opens it. */
export function resumeHostAgentSignIn(agentUrl: string) {
    const state = hostSignInState.get(loginScope(agentUrl));
    if (state) state.suspended = false;
}

function suspendHostAgentSignIn(agentUrl: string) {
    hostSignInState.set(loginScope(agentUrl), { generation: hostSignInGeneration(agentUrl) + 1, suspended: true });
}

const pendingHostSignIns = new Map<string, Promise<AgentSignInResult>>();

/** Bootstrap using the host login. The browser never receives the default API key. */
export async function signInWithHostSession(agentUrl: string): Promise<AgentSignInResult> {
    const generation = authVersion(agentUrl);
    const isCurrent = () => !isHostAgentSignInSuspended(agentUrl) && authVersion(agentUrl) === generation;
    const cancelled: AgentSignInResult = { ok: false, error: "Agent sign-in was cancelled.", status: 0 };
    if (!isCurrent()) return cancelled;
    const userId = await currentSolidUserId();
    if (!isCurrent()) return cancelled;
    if (!userId) return { ok: false, error: "Sign in to the admin portal first.", status: 401 };
    const scope = `${userId}:agentHub:${loginScope(agentUrl)}:${generation}`;
    const pending = pendingHostSignIns.get(scope);
    if (pending) return pending;
    const promise = (async (): Promise<AgentSignInResult> => {
        try {
            const payload = { agentId: agentIdOf(agentUrl), agentName: agentNameOf(agentUrl) };
            const deadline = Date.now() + 30_000;
            let body: AgentBootstrap;
            for (;;) {
                if (!isCurrent()) return cancelled;
                try {
                    const response = await solidAxios.post<{ data: AgentBootstrap }>("/agent-chat/token", payload, { timeout: 25000 });
                    body = response.data.data;
                    break;
                } catch (error: any) {
                    const message = error?.response?.data?.data?.message ?? error?.response?.data?.message;
                    if (error?.response?.status !== 503 || message !== "Worker is starting" || Date.now() >= deadline) throw error;
                    await new Promise<void>((resolve) => setTimeout(resolve, 3000));
                }
            }
            if (!body?.agentToken || !body.wsUrl || !body.httpUrl) throw new Error("Invalid agent token response");
            // Logout or an account switch while the exchange ran must not save another user's token.
            if (await currentSolidUserId() !== userId) throw new Error("Admin session changed");
            if (!isCurrent()) return cancelled;
            const auth: AgentAuth = { ...body, solidUserId: userId };
            sessionStorage.setItem(storageKey(agentUrl), JSON.stringify(auth));
            notify(agentUrl);
            return { ok: true };
        } catch (error: any) {
            const status = error?.response?.status ?? 0;
            const reason = error?.response?.data?.data?.reason ?? error?.response?.data?.reason;
            if (status === 403 && reason === "AGENT_ROLE_REQUIRED") {
                return { ok: false, status, reason,
                    error: "Your account does not have an assigned role for this agent. In the agent editor, open Settings > Access, add a role your account belongs to, save and publish the agent, then retry. Ask an administrator if you cannot manage agent roles." };
            }
            return { ok: false, reason: reason === "DEFAULT_API_KEY_REQUIRED" ? reason : undefined,
                error: status === 403 && reason !== "DEFAULT_API_KEY_REQUIRED"
                    ? "Your account does not have access to this agent."
                    : "Automatic agent sign-in failed. Retry the connection or use your API key to continue.", status };
        } finally {
            pendingHostSignIns.delete(scope);
        }
    })();
    pendingHostSignIns.set(scope, promise);
    return promise;
}

const pendingSignIns = new Map<string, Promise<AgentSignInResult>>();

/** Exchanges a Solid API key for an agentToken and stores it for this tab. */
export async function signInWithApiKey(agentUrl: string, apiKey: string): Promise<AgentSignInResult> {
    const key = apiKey.trim();
    if (!key) return { ok: false, error: "Enter your API key.", status: 0 };
    resumeHostAgentSignIn(agentUrl); // An explicit manual sign-in is also an intentional reopen.
    const version = authVersion(agentUrl);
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
            const solidUserId = await currentSolidUserId();
            if (version !== authVersion(agentUrl) || isHostAgentSignInSuspended(agentUrl)) throw new Error("Agent sign-in was cancelled");
            const auth: AgentAuth = {
                agentToken: body.agentToken,
                user: body.user ?? {},
                solidUserId,
                wsUrl: body.wsUrl,
                httpUrl: body.httpUrl,
                ...(Array.isArray(body.requiredInputs) ? { requiredInputs: body.requiredInputs } : {}),
            };
            sessionStorage.setItem(storageKey(agentUrl), JSON.stringify(auth));
            setStoredActiveApiKey(key);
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
