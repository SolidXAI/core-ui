import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useDispatch, useSelector, useStore } from "react-redux";
import agentReducer, { type AgentState } from "../../../redux/features/agentSlice";
import { AgentRuntime, ensureAgentRuntime, type AgentRuntimeSessionStart } from "./client/agentRuntime";
import type { AgentRuntimeType } from "./types";

type Dispatch = (action: any) => any;

export type AgentChatBinding = {
    agent: AgentState;
    dispatch: Dispatch;
    /** Null during the first render while the runtime is initialized after commit. */
    runtime: AgentRuntime | null;
};

/**
 * The state and connection a chat renders from.
 *
 * The admin host uses the store's shared conversation. Embedded and external chats
 * own private state and runtimes, disposed on unmount. `sessionStart` (private chats only) is
 * read when the runtime is created; changing it later does not recreate the runtime.
 */
export function useAgentChat(
    agentRuntime: AgentRuntimeType,
    agentUrl: string,
    externalEmbed = false,
    sessionOwnerKey?: string,
    agentName?: string,
    embedded = false,
    sessionStart?: AgentRuntimeSessionStart,
): AgentChatBinding {
    const shared = !embedded && !externalEmbed && !sessionOwnerKey;

    const storeDispatch = useDispatch();
    const store = useStore();
    const sharedState = useSelector((state: any) => state.solidAgent as AgentState);

    // Private thread: kept in a ref so the runtime reads the latest state synchronously.
    const localState = useRef<AgentState>(agentReducer(undefined, { type: "solidAgent/@@init" }));
    const [, rerender] = useReducer((count: number) => count + 1, 0);
    const localDispatch = useCallback((action: any) => {
        localState.current = agentReducer(localState.current, action);
        rerender();
        return action;
    }, []);

    const sessionStartRef = useRef(sessionStart);
    sessionStartRef.current = sessionStart;

    const [localRuntime, setLocalRuntime] = useState<AgentRuntime | null>(null);
    const [sharedRuntime, setSharedRuntime] = useState<AgentRuntime | null>(null);
    useEffect(() => {
        if (shared) {
            const runtime = ensureAgentRuntime(agentUrl, storeDispatch, () => (store.getState() as any).solidAgent, agentRuntime, agentName);
            setSharedRuntime(runtime);
            return;
        }
        const persistSession = !externalEmbed || !!sessionOwnerKey;
        const runtime = new AgentRuntime(agentUrl, localDispatch, () => localState.current, agentRuntime, persistSession, agentName, false, sessionStartRef.current);
        setLocalRuntime(runtime);
        return () => {
            runtime.dispose();
            setLocalRuntime(null);
        };
    }, [shared, agentUrl, agentRuntime, externalEmbed, sessionOwnerKey, agentName, localDispatch, store, storeDispatch]);

    if (shared) {
        return { agent: sharedState, dispatch: storeDispatch, runtime: sharedRuntime?.agentUrl === agentUrl ? sharedRuntime : null };
    }
    return { agent: localState.current, dispatch: localDispatch, runtime: localRuntime };
}
