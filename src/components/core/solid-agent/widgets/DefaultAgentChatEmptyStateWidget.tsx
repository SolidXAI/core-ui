import React from "react";
import { Sparkles } from "lucide-react";
import type { SolidAgentChatEmptyStateWidgetProps } from "../../../../types/solid-core";
import styles from "../SolidAgent.module.css";

export function DefaultAgentChatEmptyStateWidget({ title, providerDisplayName, suggestions, sendPrompt }: SolidAgentChatEmptyStateWidgetProps) {
    return (
        <div className={styles.empty}>
            <div className={styles.emptyMark}><Sparkles size={20} strokeWidth={1.8} /></div>
            <div>
                <h2 className={styles.emptyTitle}>{`Start a conversation with ${title}`}</h2>
                <p className={styles.emptyText}>Ask this agent for help with its configured capabilities. It can use the tools and knowledge available to it.</p>
                {providerDisplayName && (
                    <div className={styles.emptyProviderBadge}>
                        Using <strong>{providerDisplayName}</strong>
                    </div>
                )}
            </div>
            <div className={styles.suggestions}>
                {suggestions.map((text) => (
                    <button key={text} type="button" className={styles.suggestion} onClick={() => sendPrompt(text)}>
                        {text}
                    </button>
                ))}
            </div>
        </div>
    );
}
