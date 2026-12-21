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
