import React from "react";
import { MessageSquareText, X } from "lucide-react";
import styles from "./SolidAgent.module.css";
import { SolidAgentChat } from "./SolidAgentChat";
import { useAgentAvailability } from "./useAgentAvailability";
import { withAgent } from "./client/agentUrls";
import { useAdminInputContext, type AgentInputContext } from "./useAdminInputContext";
import type { AgentInputDefinition } from "./embed/agentEmbedProtocol";
import type { BeforeUserMessageSendRequest, EmbedMessageContext } from "./embed/agentEmbedProtocol";
import type { AgentWorkspaceControls } from "./embed/agentWorkspace";
import type { AgentPublicEvent } from "./client/agentPublicEvents";

type SharedProps = {
    title?: string;
    /** Exact agent name used to scope registered chat widgets. */
    agentName?: string;
    /** Additional key/value context sent with each message to the agent. */
    inputContext?: AgentInputContext;
    /** Values for the AgentHub agent's declared requiredInputs. */
    inputs?: Record<string, unknown>;
    /** AgentHub input schema; used by the admin test surface when no values were supplied. */
    requiredInputs?: AgentInputDefinition[];
    /** External bootstrap: the standalone route registers credentials for this private URL. */
    externalEmbed?: {
        agentUrl: string;
        sessionOwnerKey?: string;
        onInputsLocked?: (locked: boolean) => void;
        beforeSend?: (request: BeforeUserMessageSendRequest, signal: AbortSignal) => Promise<EmbedMessageContext>;
    };
    /** Container height; the chat fills it. */
    height?: number | string;
    suggestions?: string[];
    className?: string;
    /** AgentHub configuration version to display in the header. */
    agentVersion?: number;
    /** Adds the standard chat window controls with actions managed by the embedding surface. */
    windowControls?: {
        mode: "docked" | "maximized";
        onDock: () => void;
        onMaximize: () => void;
        onRestore: () => void;
        onClose: () => void;
    };
    workspaceControls?: AgentWorkspaceControls;
    /** Sent once in a new conversation when the user is signed in; `key` is never sent twice in this tab. */
    initialPrompt?: { text: string; key: string };
    /** Opens this session (with its history) instead of the saved last one; wins over `initialPrompt`. */
    initialSessionId?: string;
    /** Starts a new session instead of the saved last one when there is no `initialSessionId`. */
    startFresh?: boolean;
    /** Every public event of this chat's own conversation. */
    onAgentEvent?: (event: AgentPublicEvent) => void;
};

type Props = SharedProps & {
    /** @deprecated AgentHub is the only runtime; this prop may be omitted. */
    agentRuntime?: "agentHub";
    agentId?: number;
};

/** A private AgentHub chat inside a page; defaults to Solid Native. */
export function SolidAgentEmbedded(props: Props) {
    const { agentRuntime = "agentHub", agentId, inputContext: suppliedInputContext, height = 560, suggestions, className, windowControls } = props;
    const agentName = props.agentName ?? (agentId === undefined ? "solidx-native" : undefined);
    const title = props.title ?? (agentName === "solidx-native" ? "Solid Native" : "AgentHub Agent");
    const { ready, enabled, loadFailed, agentUrl: backendUrl, canUse } = useAgentAvailability(!props.externalEmbed);
    const inferredInputContext = useAdminInputContext();
    const inputContext = props.externalEmbed ? (suppliedInputContext ?? {}) : { ...inferredInputContext, ...(suppliedInputContext ?? {}) };
    if (!props.externalEmbed && !ready) return null;
    // The chat URL names the agent, so each agent has its own login.
    const agentUrl = props.externalEmbed?.agentUrl ?? (backendUrl ? withAgent(backendUrl, { agentId, agentName }) : null);
    const unavailable = !props.externalEmbed && loadFailed
        ? { heading: "Could not check agent availability", detail: "The agent settings could not be loaded. Close this window and try again." }
        : !props.externalEmbed && !enabled
        ? { heading: "Agent chat is disabled", detail: "Enable the AgentHub integration to use this agent." }
        : !props.externalEmbed && !canUse
            ? { heading: "Permission required", detail: "Your account needs the agent:invoke permission to test this agent." }
                : !agentUrl
                    ? { heading: "Backend URL is missing", detail: "Configure the AgentHub Backend URL to use this agent." }
                    : null;
    if (unavailable) {
        return (
            <div className={`${styles.root} ${styles.unavailableRoot} ${className ?? ""}`} style={{ height }}>
                {windowControls && (
                    <div className={styles.unavailableHeader}>
                        <strong>{title}</strong>
                        <button type="button" className={styles.iconBtn} aria-label="Close test agent" title="Close test agent" onClick={windowControls.onClose}>
                            <X size={16} />
                        </button>
                    </div>
                )}
                <div className={styles.unavailableBody}>
                    <div className={styles.unavailableCard} role="status">
                        <span className={styles.unavailableIcon}><MessageSquareText size={21} /></span>
                        <h3 className={styles.unavailableTitle}>{unavailable.heading}</h3>
                        <p className={styles.unavailableDescription}>{unavailable.detail}</p>
                    </div>
                </div>
            </div>
        );
    }
    return (
        <div
            className={`${styles.root} ${className ?? ""}`}
            style={{ height, display: "flex", flexDirection: "column", border: "1px solid var(--solid-agent-border)", borderRadius: 12, overflow: "hidden", background: "var(--solid-agent-bg)" }}
        >
            {/* Switching agents remounts a private conversation. */}
                <SolidAgentChat key={agentUrl} agentUrl={agentUrl!!} agentRuntime={agentRuntime} title={title} agentName={agentName} agentVersion={props.agentVersion} inputContext={inputContext}
                inputs={props.inputs} requiredInputs={props.requiredInputs} externalEmbed={!!props.externalEmbed} onInputsLocked={props.externalEmbed?.onInputsLocked}
                sessionOwnerKey={props.externalEmbed?.sessionOwnerKey}
                beforeSend={props.externalEmbed?.beforeSend}
                embedded suggestions={suggestions} windowControls={windowControls} workspaceControls={props.workspaceControls}
                onSignOut={props.externalEmbed ? undefined : windowControls?.onClose}
                initialPrompt={props.initialPrompt} initialSessionId={props.initialSessionId} startFresh={props.startFresh} onAgentEvent={props.onAgentEvent} />
        </div>
    );
}
