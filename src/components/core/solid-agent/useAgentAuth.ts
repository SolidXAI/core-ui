import { useCallback, useEffect, useState } from "react";
import { clearAgentAuth, isAgentProcessAvailable, isHostAgentSignInSuspended, resumeHostAgentSignIn, loadAgentAuth, onAgentAuthChange, signInWithHostSession, type AgentSignInFailure, type AgentAuth } from "./client/agentAuth";

export type AgentAuthState =
    | { status: "checking"; auth: null }
    | { status: "signedOut"; auth: null; error?: AgentSignInFailure }
    | { status: "signedIn"; auth: AgentAuth };

/** Check the tab login, then try the host session before offering manual API-key sign-in. */
export function useAgentAuth(agentUrl: string, checkProcessAvailability = false, hostRuntime?: "solidx" | "agentHub"): AgentAuthState & { retry: () => void } {
    const scope = `${agentUrl}:${hostRuntime ?? "external"}`;
    const [result, setResult] = useState<{ scope: string; state: AgentAuthState }>(() => ({ scope, state: { status: "checking", auth: null } }));

    const [retryCount, setRetryCount] = useState(0);
    const retry = useCallback(() => {
        setResult({ scope, state: { status: "checking", auth: null } });
        setRetryCount(count => count + 1);
    }, [scope]);

    useEffect(() => {
        if (hostRuntime) resumeHostAgentSignIn(agentUrl);
        let alive = true;
        let failure: AgentSignInFailure | undefined;
        let refreshing = false;
        let refreshAgain = false;
        let hostSignInFailed = false;
        let checkedToken: string | undefined;
        const update = (state: AgentAuthState) => { if (alive) setResult({ scope, state }); };
        const refresh = async () => {
            if (refreshing) { refreshAgain = true; return; }
            refreshing = true;
            try {
                let auth = await loadAgentAuth(agentUrl);
                if (!alive) return;
                if (auth && checkProcessAvailability && checkedToken !== auth.agentToken) {
                    const available = await isAgentProcessAvailable(auth);
                    if (!alive) return;
                    if (!available) {
                        clearAgentAuth(agentUrl);
                        auth = null;
                    } else checkedToken = auth.agentToken;
                }
                if (alive && !auth && hostRuntime && !hostSignInFailed && !isHostAgentSignInSuspended(agentUrl)) {
                    update({ status: "checking", auth: null });
                    const result = await signInWithHostSession(agentUrl, hostRuntime);
                    hostSignInFailed = !result.ok;
                    failure = result.ok ? undefined : result;
                    auth = await loadAgentAuth(agentUrl);
                    // A fresh exchange already selected a ready worker. Health-check cached tokens only.
                    if (result.ok) checkedToken = auth?.agentToken;
                }
                update(auth ? { status: "signedIn", auth } : { status: "signedOut", auth: null, error: failure });
            } catch {
                hostSignInFailed = true;
                failure = { ok: false, error: "Could not connect to your agent. Retry the connection or use your API key.", status: 0 };
                update({ status: "signedOut", auth: null, error: failure });
            } finally {
                refreshing = false;
                if (alive && refreshAgain) { refreshAgain = false; void refresh(); }
            }
        };
        setResult({ scope, state: { status: "checking", auth: null } });
        const off = onAgentAuthChange(agentUrl, () => { void refresh(); });
        void refresh();
        return () => { alive = false; off(); };
    }, [agentUrl, checkProcessAvailability, hostRuntime, scope, retryCount]);

    const state: AgentAuthState = result.scope === scope ? result.state : { status: "checking", auth: null };
    return { ...state, retry };
}
