import { clearAgentAuth, loadAgentAuth, isExternalAgentAuth, renewExternalAgentAuth } from "./agentAuth";
import { toHttpBase, agentIdOf } from "./agentUrls";
import type { AdapterControlInfo, AgentModeInfo, AgentUploadedAttachment, AgentModelAssignments, AgentProviderInfo, ProviderModelInfo, AgentRuntimeType } from "../types";

export const HISTORY_PAGE_SIZE = 50;

export type AgentSessionSummary = {
    session_id: string;
    status: string;
    totalSteps: number;
    created_at: string | null;
    preview: string;
    has_user_message?: boolean;
    title?: string;
    provider?: string;
    model?: string;
    mode?: string;
    runtime?: AgentRuntimeType;
};

export type AgentHistoryPage = { messages: any[]; has_more: boolean; session_usage?: Record<string, any>; status?: string; is_running?: boolean };
export type AgentSessionPage = {
    sessions: AgentSessionSummary[];
    next_cursor: string | null;
    has_more: boolean;
};
export type FetchSessionListOptions = {
    cursor?: string | null;
    search?: string;
    limit?: number;
    signal?: AbortSignal;
};
export type AgentConfigVersionStatus = {
    processConfigVersion: number;
    latestConfigVersion: number;
    stale: boolean;
};

export type ProviderModelsResponse = {
    provider: string;
    default_model?: string;
    models: ProviderModelInfo[];
    modes?: AgentModeInfo[];
    default_mode?: string;
    controls?: AdapterControlInfo[];
    /** False while the runtime is still reading each model's own effort and Fast choices: fetch the list again. */
    complete?: boolean;
};

export type ProviderAuthResponse = {
    providerId: string;
    authenticated: boolean | null;
    status: "authenticated" | "unauthenticated" | "unknown";
    /** Why it is not ready, or what to do: often the exact command that signs the CLI in. */
    message?: string;
    /** How it is signed in, such as "Claude Team Subscription". */
    label?: string;
    /** When the agent checked: its answer may be a few minutes old. */
    checkedAt?: string;
};

/** Calls the agent at the `httpUrl` named at sign-in, with `Authorization: Bearer <agentToken>`; null when signed out or on error. */
async function agentFetch<T>(agentUrl: string, path: string, init: RequestInit = {}, retried = false): Promise<T | null> {
    const auth = await loadAgentAuth(agentUrl);
    if (!auth) return null;
    const res = await fetch(`${auth.httpUrl.replace(/\/$/, "")}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${auth.agentToken}`, ...(init.headers ?? {}) },
    });
    // The agent forgot the token (idle 30 min or restarted): sign in again.
    if (res.status === 401) {
        if ((await loadAgentAuth(agentUrl))?.agentToken === auth.agentToken) clearAgentAuth(agentUrl);
        if (!retried && isExternalAgentAuth(agentUrl)) {
            if (!(await loadAgentAuth(agentUrl))) await renewExternalAgentAuth(agentUrl);
            return agentFetch<T>(agentUrl, path, init, true);
        }
    }
    if (!res.ok) return null;
    return res.status === 204 ? (null as T) : ((await res.json()) as T);
}

/** One page of a session's stored events, oldest first (page 1 = most recent page). */
export function fetchSessionHistory(agentUrl: string, sessionId: string, page = 1) {
    return agentFetch<AgentHistoryPage>(
        agentUrl,
        `/api/agent/sessions/${encodeURIComponent(sessionId)}/messages?page=${page}&page_size=${HISTORY_PAGE_SIZE}`,
    );
}

/** The current user's past conversations (the agent derives the user from the token). */
export async function fetchSessionList(
    agentUrl: string,
    options?: FetchSessionListOptions,
): Promise<AgentSessionPage | null> {
    const params = new URLSearchParams();
    params.set("paginated", "true");
    if (options?.cursor) params.set("cursor", options.cursor);
    if (options?.search) params.set("search", options.search);
    if (options?.limit) params.set("limit", String(options.limit));

    const res = await agentFetch<AgentSessionPage | AgentSessionSummary[]>(
        agentUrl,
        `/api/agent/sessions/history?${params.toString()}`,
        { signal: options?.signal },
    );
    if (!res) return null;
    if (Array.isArray(res)) {
        return { sessions: res, next_cursor: null, has_more: false };
    }
    return {
        sessions: Array.isArray(res.sessions) ? res.sessions : [],
        next_cursor: res.next_cursor ?? null,
        has_more: Boolean(res.has_more),
    };
}

export function fetchAgentConfigVersionStatus(agentUrl: string) {
    return agentFetch<AgentConfigVersionStatus>(agentUrl, "/api/agent/config-version", { cache: "no-store" });
}

/** Model labels reported by the connected agent backend (never provider credentials). */
export async function fetchAgentModelAssignments(agentUrl: string): Promise<AgentModelAssignments | null> {
    try {
        const auth = await loadAgentAuth(agentUrl);
        const aid = agentIdOf(agentUrl);
        const headers: Record<string, string> = {};
        if (auth?.agentToken) headers.Authorization = `Bearer ${auth.agentToken}`;

        if (auth?.httpUrl) {
            const workerUrl = `${auth.httpUrl.replace(/\/$/, "")}/api/agent/models`;
            try {
                const res = await fetch(workerUrl, { headers, cache: "no-store" });
                if (res.ok) {
                    const data = ((await res.json()) as AgentModelAssignments) ?? null;
                    if (data && (data.reasoning || data.fast)) return data;
                }
            } catch {
                // fallback to manager url
            }
        }

        const managerBase = toHttpBase(agentUrl).replace(/\/$/, "");
        const managerUrl = aid !== undefined ? `${managerBase}/api/agent/models?agentId=${aid}` : `${managerBase}/api/agent/models`;
        const mRes = await fetch(managerUrl, { headers, cache: "no-store" });
        if (!mRes.ok) return null;
        return ((await mRes.json()) as AgentModelAssignments) ?? null;
    } catch {
        return null;
    }
}

const providersMemoryCache = new Map<string, AgentProviderInfo[]>();
const modelsMemoryCache = new Map<string, ProviderModelsResponse>();

/** Synchronously returns cached providers from memory or session storage to avoid layout buffering on remount. */
export function getCachedAgentProviders(agentUrl: string): AgentProviderInfo[] {
    const mem = providersMemoryCache.get(agentUrl);
    if (mem && mem.length > 0) return mem;
    try {
        const stored = sessionStorage.getItem(`solid-agent.cached-providers.${agentUrl}`);
        if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed) && parsed.length > 0) {
                providersMemoryCache.set(agentUrl, parsed);
                return parsed;
            }
        }
    } catch {
        // ignore storage errors
    }
    return [];
}

/** Synchronously returns cached provider models from memory or session storage. */
export function getCachedProviderModels(agentUrl: string, providerId: string): ProviderModelsResponse | null {
    const key = `${agentUrl}::${providerId}`;
    const mem = modelsMemoryCache.get(key);
    if (mem) return mem;
    try {
        const stored = sessionStorage.getItem(`solid-agent.cached-models.${key}`);
        if (stored) {
            const parsed = JSON.parse(stored);
            if (parsed && typeof parsed === "object") {
                modelsMemoryCache.set(key, parsed);
                return parsed;
            }
        }
    } catch {
        // ignore
    }
    return null;
}

/** List installed execution providers (both native SolidX and CLI agents). */
/**
 * Every provider with its sign-in checked, for the providers page; null when the agent could not be asked.
 * `forceRefresh` checks every sign-in now instead of giving the answers the agent saved (up to 5 minutes old).
 */
export async function fetchProviderStatuses(agentUrl: string, forceRefresh = false): Promise<AgentProviderInfo[] | null> {
    const data = await agentFetch<{ providers?: AgentProviderInfo[] }>(
        agentUrl,
        `/api/agent/providers?check_auth=true&force_refresh=${forceRefresh}`,
        { cache: "no-store" },
    ).catch(() => null);
    return data && Array.isArray(data.providers) ? data.providers : null;
}

/** One provider checked again now, in full; null when the agent could not be asked. */
export async function fetchProviderStatus(agentUrl: string, providerId: string): Promise<AgentProviderInfo | null> {
    return agentFetch<AgentProviderInfo>(
        agentUrl,
        `/api/agent/providers/${encodeURIComponent(providerId)}/auth?force_refresh=true`,
        { cache: "no-store" },
    ).catch(() => null);
}

/** A provider's settings on the Providers page; an empty program path or login folder means the default. */
export type ProviderSettingsInfo = {
    provider: string;
    enabled: boolean;
    program_path: string;
    config_dir: string;
    /** The program the path names: the vendor's CLI behind an adapter ("claude"), else the ACP program. */
    program_name: string;
    /** What an empty program path falls back to: the server's setting, or what was found on the machine. */
    default_program: string;
    /** Whether this provider has a login folder of its own that can be chosen. */
    folder_choice: boolean;
    default_config_dir: string;
};

export function fetchProviderSettings(agentUrl: string, providerId: string): Promise<ProviderSettingsInfo | null> {
    return agentFetch<ProviderSettingsInfo>(agentUrl, `/api/agent/providers/${encodeURIComponent(providerId)}/settings`,
        { cache: "no-store" }).catch(() => null);
}

/** Save a provider's settings; `error` says what the agent refused, in its own words. */
export async function saveProviderSettings(
    agentUrl: string,
    providerId: string,
    settings: Pick<ProviderSettingsInfo, "enabled" | "program_path" | "config_dir">,
): Promise<{ settings?: ProviderSettingsInfo; error?: string }> {
    const auth = await loadAgentAuth(agentUrl);
    if (!auth) return { error: "Sign in to the agent again." };
    try {
        const res = await fetch(`${auth.httpUrl.replace(/\/$/, "")}/api/agent/providers/${encodeURIComponent(providerId)}/settings`, {
            method: "PUT",
            headers: { Authorization: `Bearer ${auth.agentToken}`, "Content-Type": "application/json" },
            body: JSON.stringify(settings),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data) return { settings: data as ProviderSettingsInfo };
        if (res.status === 401) clearAgentAuth(agentUrl);
        return { error: typeof data?.detail === "string" ? data.detail : `The agent refused the settings (${res.status}).` };
    } catch {
        return { error: "Could not reach the agent to save the settings." };
    }
}

export async function fetchAgentProviders(agentUrl: string, checkAuth: boolean = false): Promise<AgentProviderInfo[]> {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            const data = await agentFetch<{ providers?: AgentProviderInfo[] }>(
                agentUrl,
                `/api/agent/providers?check_auth=${checkAuth}`,
                { cache: "no-store" },
            );
            if (data && Array.isArray(data.providers)) {
                const list = data.providers;
                if (list.length > 0) {
                    providersMemoryCache.set(agentUrl, list);
                    try {
                        sessionStorage.setItem(`solid-agent.cached-providers.${agentUrl}`, JSON.stringify(list));
                    } catch {
                        // ignore
                    }
                }
                return list;
            }
        } catch (err) {
            lastError = err;
        }
        if (attempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 600));
        }
    }
    const cached = getCachedAgentProviders(agentUrl);
    if (cached.length > 0) return cached;
    if (lastError instanceof Error) throw lastError;
    throw new Error("Unable to load providers");
}

const PROVIDER_AUTH_TIMEOUT_MS = 15_000;

/** Check authentication for a specific provider on-demand. */
export async function fetchProviderAuth(
    agentUrl: string,
    providerId: string,
    forceRefresh: boolean = false,
): Promise<ProviderAuthResponse> {
    if (providerId.toLowerCase() === "solidx" || providerId.toLowerCase() === "default") {
        return { providerId: "solidx", authenticated: true, status: "authenticated" };
    }
    // CLI auth checks can hang; give up so the composer does not stay locked.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROVIDER_AUTH_TIMEOUT_MS);
    let data: Pick<AgentProviderInfo, "id" | "auth" | "message" | "checked_at"> | null;
    try {
        data = await agentFetch(
            agentUrl,
            `/api/agent/providers/${encodeURIComponent(providerId)}/auth?force_refresh=${forceRefresh}`,
            { cache: "no-store", signal: controller.signal },
        );
    } finally {
        clearTimeout(timer);
    }
    if (!data) throw new Error(`Unable to verify ${providerId} authentication`);
    const signIn = data.auth?.status;
    const status = signIn === "authenticated" || signIn === "unauthenticated" ? signIn : "unknown";
    const authenticated = status === "authenticated" ? true : status === "unauthenticated" ? false : null;
    return {
        providerId: data.id || providerId,
        authenticated,
        status,
        message: data.message || undefined,
        label: data.auth?.label || undefined,
        checkedAt: data.checked_at || undefined,
    };
}

/** Return model catalog for a specific provider. */
export async function fetchProviderModels(agentUrl: string, providerId: string): Promise<ProviderModelsResponse | null> {
    const key = `${agentUrl}::${providerId}`;
    try {
        const auth = await loadAgentAuth(agentUrl);
        const baseUrl = (auth?.httpUrl || agentUrl).replace(/\/$/, "");
        const headers: Record<string, string> = {};
        if (auth?.agentToken) headers.Authorization = `Bearer ${auth.agentToken}`;
        const res = await fetch(`${baseUrl}/api/agent/providers/${encodeURIComponent(providerId)}/models`, { headers });
        if (!res.ok) return getCachedProviderModels(agentUrl, providerId);
        const data = (await res.json()) as ProviderModelsResponse;
        if (data && typeof data === "object") {
            modelsMemoryCache.set(key, data);
            try {
                sessionStorage.setItem(`solid-agent.cached-models.${key}`, JSON.stringify(data));
            } catch {
                // ignore
            }
        }
        return data;
    } catch {
        return getCachedProviderModels(agentUrl, providerId);
    }
}

const SESSION_TITLES_STORAGE_KEY = "solid-agent.session-titles";

export function getStoredSessionTitles(agentUrl: string): Record<string, string> {
    try {
        const raw = localStorage.getItem(`${SESSION_TITLES_STORAGE_KEY}.${agentUrl}`);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return typeof parsed === "object" && parsed !== null ? parsed : {};
    } catch {
        return {};
    }
}

export function setStoredSessionTitle(agentUrl: string, sessionId: string, title: string): void {
    try {
        const titles = getStoredSessionTitles(agentUrl);
        const trimmed = title.trim();
        if (trimmed) {
            titles[sessionId] = trimmed;
        } else {
            delete titles[sessionId];
        }
        localStorage.setItem(`${SESSION_TITLES_STORAGE_KEY}.${agentUrl}`, JSON.stringify(titles));
    } catch {
        // ignore storage errors
    }
}

export async function renameSession(agentUrl: string, sessionId: string, title: string): Promise<boolean> {
    const trimmed = title.trim();
    setStoredSessionTitle(agentUrl, sessionId, trimmed);
    try {
        const res = await agentFetch<{ status: string; title: string }>(
            agentUrl,
            `/api/agent/sessions/${encodeURIComponent(sessionId)}`,
            {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title: trimmed }),
            }
        );
        return !!res;
    } catch {
        return false;
    }
}

export function deleteSession(agentUrl: string, sessionId: string) {
    try {
        const titles = getStoredSessionTitles(agentUrl);
        if (sessionId in titles) {
            delete titles[sessionId];
            localStorage.setItem(`${SESSION_TITLES_STORAGE_KEY}.${agentUrl}`, JSON.stringify(titles));
        }
    } catch {
        // ignore
    }
    return agentFetch<unknown>(agentUrl, `/api/agent/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" });
}

/** Upload files through the agent runtime into SolidX media storage. */
export async function uploadAgentAttachments(agentUrl: string, files: File[], retried = false): Promise<AgentUploadedAttachment[]> {
    const auth = await loadAgentAuth(agentUrl);
    if (!auth) throw new Error("Sign in to the agent before uploading files.");
    const formData = new FormData();
    files.forEach((file) => formData.append("files", file));
    const response = await fetch(`${auth.httpUrl.replace(/\/$/, "")}/api/agent/attachments`, {
        method: "POST",
        headers: { Authorization: `Bearer ${auth.agentToken}` },
        body: formData,
    });
    if (response.status === 401) {
        if ((await loadAgentAuth(agentUrl))?.agentToken === auth.agentToken) clearAgentAuth(agentUrl);
        if (!retried && isExternalAgentAuth(agentUrl)) {
            if (!(await loadAgentAuth(agentUrl))) await renewExternalAgentAuth(agentUrl);
            return uploadAgentAttachments(agentUrl, files, true);
        }
    }
    if (!response.ok) {
        let message = "File upload failed.";
        try {
            const body = await response.json();
            message = body?.detail ?? body?.message ?? message;
            if (Array.isArray(message)) message = message.join(", ");
        } catch {
            // Keep a useful generic error if the runtime did not return JSON.
        }
        throw new Error(String(message));
    }
    const body = await response.json();
    if (!Array.isArray(body?.attachments)) throw new Error("The agent returned an invalid file upload response.");
    return body.attachments as AgentUploadedAttachment[];
}
