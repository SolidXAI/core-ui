import React, { useState } from "react";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { SolidSpinner } from "../../shad-cn-ui/SolidSpinner";
import styles from "./SolidAgent.module.css";
import { signInWithApiKey, type AgentSignInFailure } from "./client/agentAuth";

type Props = {
    agentUrl: string;
    /** The previous login expired (the agent forgot the token); say so. */
    expired?: boolean;
    bootstrapError?: AgentSignInFailure;
    onRetry?: () => void;
};

/**
 * Sign-in for the agent: the user pastes a Solid API key, which the agent exchanges for an
 * agentToken kept in this tab only (see client/agentAuth.ts). The key itself is not stored.
 */
export function AgentSignIn({ agentUrl, expired = false, bootstrapError, onRetry }: Props) {
    const [apiKey, setApiKey] = useState("");
    const [reveal, setReveal] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError(null);
        const result = await signInWithApiKey(agentUrl, apiKey);
        if (result.ok) {
            setApiKey("");
            return;
        }
        setBusy(false);
        setError(
            result.status === 401
                ? "That API key was not accepted. Check it and try again."
                : result.status === 403
                  ? "Your account does not have access to this agent."
                  : result.error,
        );
    };

    return (
        <div className={styles.signIn}>
            <form className={styles.signInCard} onSubmit={submit}>
                <div className={styles.signInIcon}>
                    <KeyRound size={18} />
                </div>
                {bootstrapError && (
                    <div className={styles.bootstrapNotice} role="alert">
                        {bootstrapError.reason === "DEFAULT_API_KEY_REQUIRED" ? <>
                            <strong>Set up your default API key</strong>
                            <p>Go to <b>Users → your user → API Keys</b>. Generate a new key, or choose <b>Make default</b> on an active, unexpired key.</p>
                            <p>Keys marked <b>Legacy</b> cannot be used for automatic sign-in. Generate a new key instead.</p>
                            <p>If you cannot manage API keys, ask your administrator.</p>
                        </> : <p>{bootstrapError.error}</p>}
                        {onRetry && <button type="button" className={styles.signInBtn} onClick={onRetry}>Retry connection</button>}
                    </div>
                )}
                <strong className={styles.signInTitle}>Sign in to the agent</strong>
                <p className={styles.signInText}>
                    {expired ? "Your agent session expired. " : ""}
                    Paste your Solid API key. It is checked by the agent and not stored in the browser; you stay signed in until
                    you close this tab.
                </p>
                <label className={styles.signInLabel} htmlFor="solid-agent-api-key">
                    API key
                </label>
                <div className={styles.signInField}>
                    <input
                        id="solid-agent-api-key"
                        className={styles.signInInput}
                        type={reveal ? "text" : "password"}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="sldx_…"
                        value={apiKey}
                        onChange={(event) => setApiKey(event.target.value)}
                        disabled={busy}
                        autoFocus={!bootstrapError}
                    />
                    <button
                        type="button"
                        className={styles.iconBtn}
                        aria-label={reveal ? "Hide API key" : "Show API key"}
                        onClick={() => setReveal((value) => !value)}
                    >
                        {reveal ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                </div>
                {error && (
                    <div className={`${styles.banner} ${styles.bannerError}`} role="alert">
                        {error}
                    </div>
                )}
                <button type="submit" className={styles.signInBtn} disabled={busy || !apiKey.trim()}>
                    {busy ? <SolidSpinner size={15} className={styles.inlineSolidSpinner} /> : null}
                    {busy ? "Signing in…" : "Sign in"}
                </button>
            </form>
        </div>
    );
}
