import React from "react";
import { AlertCircle } from "lucide-react";
import styles from "./SolidAgent.module.css";
import type { AgentProviderAuthStatus, AgentProviderInfo } from "./types";
import type { ProviderAuthResponse } from "./client/agentRest";
import { SolidSpinner } from "../../shad-cn-ui/SolidSpinner";
import { SolidTooltip, SolidTooltipContent, SolidTooltipTrigger } from "../../shad-cn-ui/SolidTooltip";

export function formatProviderName(raw?: string): string {
    if (!raw) return "";
    const trimmed = raw.trim();
    const lower = trimmed.toLowerCase();
    if (lower.includes("solidx") || lower.includes("native")) return "Native";
    if (lower.includes("copilot")) return "Copilot";
    if (lower.includes("droid")) return "Droid";
    if (lower.includes("claude")) return "Claude";
    if (lower.includes("opencode")) return "OpenCode";
    if (lower.includes("antigravity")) return "Antigravity";
    if (lower.includes("codex")) return "Codex";
    if (lower.includes("cursor")) return "Cursor";
    if (lower.includes("pi")) return "Pi";
    return trimmed;
}

export function getProviderAuthStatus(provider?: AgentProviderInfo): AgentProviderAuthStatus {
    if (!provider) return "error";
    if (provider.id === "solidx") return provider.authStatus === "unauthenticated" ? "unauthenticated" : "authenticated";
    if (provider.authStatus) return provider.authStatus;
    if (provider.authenticated === true) return "authenticated";
    if (provider.authenticated === false) return "unauthenticated";
    return "checking";
}

/** A provider with the agent's sign-in answer applied: its state, how it is signed in, why not, and when checked. */
export function withProviderAuth(provider: AgentProviderInfo, result: ProviderAuthResponse): AgentProviderInfo {
    return {
        ...provider,
        authenticated: result.authenticated,
        authStatus: result.status,
        auth: { status: result.status, label: result.label },
        message: result.message,
        checked_at: result.checkedAt,
    };
}

/** "Checked 3 min ago" from the agent's ISO time; "" when it is missing or unreadable. */
export function checkedAgo(checkedAt?: string, now: number = Date.now()): string {
    const at = checkedAt ? Date.parse(checkedAt) : NaN;
    if (Number.isNaN(at)) return "";
    const seconds = Math.max(0, Math.round((now - at) / 1000));
    if (seconds < 60) return "Checked just now";
    if (seconds < 3600) return `Checked ${Math.floor(seconds / 60)} min ago`;
    return `Checked ${Math.floor(seconds / 3600)} h ago`;
}

/** The agent's message with its `commands` shown as code, so a sign-in command reads as one. */
function MessageText({ text }: { text: string }) {
    return (
        <>
            {text.split(/(`[^`]+`)/).map((part, index) =>
                part.length > 2 && part.startsWith("`") && part.endsWith("`")
                    ? <code key={index} className={styles.providerTooltipCode}>{part.slice(1, -1)}</code>
                    : <React.Fragment key={index}>{part}</React.Fragment>)}
        </>
    );
}

type Props = {
    providers: AgentProviderInfo[];
    selectedProvider: string;
    loading: boolean;
    loadError: boolean;
    style?: React.CSSProperties;
    onSelect: (providerId: string) => void;
    onRetryProviders: () => void;
    onRetryAuth: (providerId: string) => void;
};

/** SolidX with no model set up: the agent refuses every chat started on it, so it cannot be picked (it stays listed,
 * with its reason). A CLI that is not signed in can still be picked: its chat opens and says so on the first message. */
export function providerCannotStartChat(provider: AgentProviderInfo): boolean {
    return provider.id === "solidx" && getProviderAuthStatus(provider) === "unauthenticated";
}

/** The "Select AI Provider" menu shared by the header and full-screen sidebar new-chat buttons. */
export function AgentProviderDropdown({ providers, selectedProvider, loading, loadError, style, onSelect, onRetryProviders, onRetryAuth }: Props) {
    return (
        <div className={styles.providerDropdown} style={style} role="menu">
            <div className={styles.providerDropdownHeader}>
                <strong>Select AI Provider</strong>
                {loadError && (
                    <button type="button" className={styles.providerRetryButton} onClick={onRetryProviders}>
                        Provider list unavailable. Retry
                    </button>
                )}
            </div>
            {loading && providers.length === 0 ? (
                <div className={styles.providerLoadingItem}>
                    <SolidSpinner size={13} className={styles.inlineSolidSpinner} />
                    <span>Loading providers...</span>
                </div>
            ) : (
                <div className={styles.providerList}>
                    {providers.map((provider) => {
                        // Not the native disabled attribute: it would also stop the hover tooltip that says why.
                        const unavailable = providerCannotStartChat(provider);
                        return (
                        <button
                            key={provider.id}
                            type="button"
                            className={`${styles.providerItem} ${provider.id === selectedProvider ? styles.providerItemActive : ""} ${unavailable ? styles.providerItemUnavailable : ""}`}
                            aria-disabled={unavailable || undefined}
                            onClick={() => { if (!unavailable) onSelect(provider.id); }}
                        >
                            <div className={styles.providerItemMeta}>
                                <span className={styles.providerItemName}>{formatProviderName(provider.name)}</span>
                                {getProviderAuthStatus(provider) === "authenticated" && provider.auth?.label && (
                                    <span className={styles.providerItemDetail}>{provider.auth.label}</span>
                                )}
                            </div>
                            <ProviderAuthBadge provider={provider} onRetry={onRetryAuth} />
                        </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

function ProviderAuthBadge({ provider, onRetry }: { provider: AgentProviderInfo; onRetry: (providerId: string) => void }) {
    const status = getProviderAuthStatus(provider);
    if (status === "authenticated") return null;

    const name = formatProviderName(provider.name);
    const retry = () => onRetry(provider.id);
    // Every state but "checking" can be checked again: after signing in in a terminal, the agent's saved answer
    // (up to five minutes old) would otherwise still say signed out.
    const badge = status === "checking" ? (
        <span
            className={styles.providerBadgeChecking}
            role="status"
            aria-label="Checking sign-in"
            onClick={(e) => e.stopPropagation()}
        >
            <SolidSpinner size={12} className={styles.inlineSolidSpinner} />
        </span>
    ) : (
        <span
            className={status === "unauthenticated" ? styles.providerBadgeUnauth : styles.providerBadgeAuthError}
            role="button"
            tabIndex={0}
            aria-label={`Check ${name} sign-in again`}
            onClick={(e) => {
                e.stopPropagation();
                retry();
            }}
            onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    retry();
                }
            }}
        >
            <AlertCircle size={12} strokeWidth={1.8} />
        </span>
    );

    const headline = status === "checking"
        ? "Checking sign-in…"
        : status === "unauthenticated"
            ? provider.id === "solidx" ? `${name} has no model configured.` : `${name} is not signed in.`
            : status === "unknown"
                ? `Couldn't check ${name} sign-in.`
                : "Could not reach the agent to check sign-in.";
    const message = status === "unauthenticated" || status === "unknown" ? provider.message?.trim() : "";
    const action = status === "checking"
        ? ""
        : status === "unauthenticated"
            ? provider.id === "solidx" ? "" : "Signed in already? Click to check again."
            : "Click to check again.";
    const when = status === "unauthenticated" || status === "unknown" ? checkedAgo(provider.checked_at) : "";

    return (
        <div className={styles.providerItemEnd}>
            <SolidTooltip delayDuration={120}>
                <SolidTooltipTrigger asChild>{badge}</SolidTooltipTrigger>
                <SolidTooltipContent side="top" align="center" className={styles.providerUnauthTooltip}>
                    <strong className={styles.providerTooltipHeadline}>{headline}</strong>
                    {message && <span className={styles.providerTooltipLine}><MessageText text={message} /></span>}
                    {action && <span className={styles.providerTooltipHint}>{action}{when ? ` ${when}.` : ""}</span>}
                </SolidTooltipContent>
            </SolidTooltip>
        </div>
    );
}
