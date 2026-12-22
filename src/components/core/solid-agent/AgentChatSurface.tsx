import React, { useEffect, useId, useRef } from "react";
import styles from "./SolidAgent.module.css";

/** A connection blocker belongs to this chat, without a portal or a page-wide focus trap. */
export function AgentChatSurface({ blocked, resuming, onResume, signIn, children }: {
    blocked: boolean;
    resuming: boolean;
    onResume: () => void;
    signIn?: React.ReactNode;
    children: React.ReactNode;
}) {
    const titleId = useId();
    const descriptionId = useId();
    const contentRef = useRef<HTMLDivElement>(null);
    const resumeRef = useRef<HTMLButtonElement>(null);
    const overlayRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!blocked) return;
        const content = contentRef.current;
        const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const wasInChat = !!previous && !!content?.contains(previous);
        content?.setAttribute("inert", "");
        if (wasInChat || previous === document.body) resumeRef.current?.focus();
        const overlay = overlayRef.current;
        return () => {
            content?.removeAttribute("inert");
            // A user working elsewhere in the host should keep their focus there.
            const focusStayedHere = document.activeElement === document.body || !!overlay?.contains(document.activeElement);
            if (wasInChat && focusStayedHere && previous?.isConnected) previous.focus();
        };
    }, [blocked]);

    return (
        <div className={styles.chatSurface}>
            <div ref={contentRef} className={styles.chatSurfaceContent} aria-hidden={blocked || undefined}>
                {children}
            </div>
            {blocked && <div ref={overlayRef} className={styles.connectionBlockerOverlay}
                onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}>
                <section className={styles.connectionBlocker} role="dialog" aria-labelledby={titleId} aria-describedby={descriptionId}>
                    <h2 id={titleId} className={styles.connectionBlockerTitle}>Chat connection lost</h2>
                    <p id={descriptionId} className={styles.connectionBlockerDescription}>
                        This chat interface is unable to reach the agent runtime. This may be because you opened another browser tab with an agent chat instance.
                    </p>
                    <p className={styles.connectionBlockerHint}>If so, and you’d like to continue chatting here, click Resume.</p>
                    {signIn}
                    <div className={styles.connectionBlockerActions}>
                        <button ref={resumeRef} type="button" className={styles.connectionResume} onClick={onResume} disabled={resuming}>
                            {resuming ? "Resuming…" : "Resume"}
                        </button>
                    </div>
                </section>
            </div>}
        </div>
    );
}
