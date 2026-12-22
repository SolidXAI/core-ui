type SavedSession = { userId: string; sessionId: string; historySessionId?: string };

function storageKey(scope: string, userId: string) {
    return `${scope}.user.${encodeURIComponent(userId)}`;
}

export function readSavedSession(scope: string, id: string | number | null): SavedSession | null {
    if (id == null || id === "") return null;
    const userId = String(id);
    try {
        const saved = JSON.parse(localStorage.getItem(storageKey(scope, userId)) ?? "null");
        if (saved?.userId !== userId || typeof saved.sessionId !== "string" || !saved.sessionId) return null;
        return {
            userId,
            sessionId: saved.sessionId,
            historySessionId: typeof saved.historySessionId === "string" ? saved.historySessionId : undefined,
        };
    } catch {
        return null;
    }
}

export function writeSavedSession(scope: string, id: string | number | null, sessionId: string | null, historySessionId?: string) {
    if (id == null || id === "") return;
    const userId = String(id);
    try {
        const key = storageKey(scope, userId);
        if (sessionId) localStorage.setItem(key, JSON.stringify({ userId, sessionId, historySessionId }));
        else localStorage.removeItem(key);
    } catch {
        // The active session still works if storage is unavailable.
    }
}

const INITIAL_PROMPT_PREFIX = "solid-agent.initial-prompt.";

/** True once a chat has sent the `initialPrompt` with this key in this browser tab. */
export function isInitialPromptConsumed(key: string): boolean {
    try {
        return sessionStorage.getItem(`${INITIAL_PROMPT_PREFIX}${key}`) !== null;
    } catch {
        return false;
    }
}

/** Records the prompt as sent so a remount or page refresh in this tab never sends it again. */
export function markInitialPromptConsumed(key: string) {
    try {
        sessionStorage.setItem(`${INITIAL_PROMPT_PREFIX}${key}`, String(Date.now()));
    } catch {
        // Without storage the chat's own ref still prevents a second send while it is mounted.
    }
}
