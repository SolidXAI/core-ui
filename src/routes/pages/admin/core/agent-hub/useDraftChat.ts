import React from "react";
import { useNavigate } from "react-router";
import { resolveAdminNavigationIntent } from "../../../../../components/core/solid-agent/client/agentNavigation";
import type { AgentPublicEvent } from "../../../../../components/core/solid-agent/client/agentPublicEvents";

const POLL_WHILE_WORKING_MS = 4000;

/**
 * The Solid Native conversation beside a tool or tool group. Each record has its own conversation. On a `new` page the
 * agent creates the record and then asks to open it; the page moves there and the same conversation carries on.
 */
export function useDraftChat({ recordId, record, fetchedAt, refetch, idFromPath, onDrafted, canSaveSession, saveSession }: {
  /** The open record, or null while it does not exist yet. */
  recordId: number | null;
  record?: { proposalSessionId?: string | null };
  /** When `record` was loaded. Only an answer fetched for this visit counts: a cached one can still name an older session. */
  fetchedAt?: number;
  refetch: () => void;
  idFromPath: (path: string) => number | null;
  onDrafted: (id: number) => void;
  canSaveSession: boolean;
  saveSession: (id: number, sessionId: string) => Promise<unknown>;
}) {
  const navigate = useNavigate();

  // Mount the chat once we know which session belongs to this record (or straight away for a new one).
  const openedAt = React.useRef(Date.now()).current;
  const isFresh = (fetchedAt ?? 0) >= openedAt;
  const [chatBoot, setChatBoot] = React.useState<{ sessionId?: string } | null>(recordId === null ? {} : null);
  React.useEffect(() => {
    if (chatBoot || !record || !isFresh) return;
    setChatBoot({ sessionId: record.proposalSessionId || undefined });
  }, [record, isFresh, chatBoot]);

  const [working, setWorking] = React.useState(false);
  /** The conversation last worked in here, and the record that was open at that moment (null while new). */
  const [lastTurn, setLastTurn] = React.useState<{ sessionId: string; recordId: number | null } | null>(null);
  const [turnEndedWithoutRecord, setTurnEndedWithoutRecord] = React.useState(false);
  const recordIdRef = React.useRef(recordId);
  recordIdRef.current = recordId;

  const handleAgentEvent = React.useCallback((event: AgentPublicEvent) => {
    switch (event.event) {
      case "onAgentTurnStarted":
        setWorking(true);
        setTurnEndedWithoutRecord(false);
        if (event.payload.sessionId) setLastTurn({ sessionId: event.payload.sessionId, recordId: recordIdRef.current });
        break;
      case "onToolResult":
        refetch();
        break;
      case "onAgentTurnCompleted":
        setWorking(false);
        refetch();
        // Give a navigation intent from the same turn the chance to land first.
        window.setTimeout(() => { if (recordIdRef.current === null) setTurnEndedWithoutRecord(true); }, 0);
        break;
      case "onTurnCancelled":
      case "onError":
      case "onSessionEnded":
        setWorking(false);
        refetch();
        break;
      case "onAgentNavigationRequested": {
        const target = resolveAdminNavigationIntent(event.payload as Parameters<typeof resolveAdminNavigationIntent>[0]);
        if (!target) break;
        if (target.kind === "refresh") { refetch(); break; }
        const createdId = idFromPath(target.path);
        if (createdId === null) { navigate(target.path); break; }
        setTurnEndedWithoutRecord(false);
        if (createdId === recordIdRef.current) { refetch(); break; }
        if (recordIdRef.current === null) onDrafted(createdId);
        navigate(target.path, { replace: true, state: null });
        break;
      }
      default:
        break;
    }
  }, [navigate, onDrafted, refetch, idFromPath]);

  // Keep the record fresh while Solid Native works, in case a tool result event is missed.
  React.useEffect(() => {
    if (!working || recordId === null) return;
    const timer = window.setInterval(refetch, POLL_WHILE_WORKING_MS);
    return () => window.clearInterval(timer);
  }, [working, recordId, refetch]);

  // The server stores the conversation when the record is created. Keep it on the one last worked in, so reopening the
  // page resumes that.
  const savedSession = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!record || recordId === null || !lastTurn || !canSaveSession) return;
    const { sessionId } = lastTurn;
    // A turn from before this record was open only counts when the record has no conversation yet.
    if (lastTurn.recordId !== recordId && (lastTurn.recordId !== null || record.proposalSessionId)) return;
    if (record.proposalSessionId === sessionId || savedSession.current === `${recordId}:${sessionId}`) return;
    savedSession.current = `${recordId}:${sessionId}`;
    // One attempt per record and session; a failure only means reopening the page starts a new conversation.
    saveSession(recordId, sessionId).catch(() => undefined);
  }, [record, recordId, lastTurn, canSaveSession, saveSession]);

  return { chatBoot, working, sessionId: lastTurn?.sessionId, turnEndedWithoutRecord, handleAgentEvent };
}

/** The prompt a hub hands over when it opens a `new` page. Read once: later route changes must not resend it. */
export function useLaunchPrompt(state: unknown): { text: string; key: string } | undefined {
  const launch = state as { prompt?: unknown; promptKey?: unknown } | null;
  return React.useRef(typeof launch?.prompt === "string" && launch.prompt.trim() && typeof launch.promptKey === "string"
    ? { text: launch.prompt.trim(), key: launch.promptKey } : undefined).current;
}

/**
 * Remounts a `:id` page when another record opens, except when `new` moves to the record its conversation just created.
 * Returns the key for the page and the callback that announces the created record.
 */
export function useDraftScreenKey(id: string): [number, (createdId: number) => void] {
  const draftedId = React.useRef<string | null>(null);
  const [screen, setScreen] = React.useState({ id, key: 0 });
  if (screen.id !== id) {
    const carriesOn = screen.id === "new" && draftedId.current === id;
    setScreen({ id, key: carriesOn ? screen.key : screen.key + 1 });
  }
  React.useEffect(() => { draftedId.current = null; }, [id]);
  return [screen.key, React.useCallback((createdId: number) => { draftedId.current = String(createdId); }, [])];
}
