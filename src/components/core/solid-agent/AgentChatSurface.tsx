import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import styles from "./SolidAgent.module.css";

/**
 * Lets the user leave a refused chat by picking another provider: the refusal dialog steps aside while the provider menu
 * is open and the new chat starts, and comes back if none was picked or the new chat was refused or lost too.
 *
 * `isAccepting` reads the socket itself, because `connection` (from the store) reports a change slightly later.
 * `recovering` outlasts the connection: it ends once the new chat's history has loaded, and shows the dialog until then.
 */
export function useChooseAnotherProvider({ menuOpen, switching, connection, recovering, isAccepting }: {
    menuOpen: boolean;
    switching: boolean;
    connection: string;
    recovering: boolean;
    isAccepting: () => boolean;
}) {
    const [choosing, setChoosing] = useState(false);
    useEffect(() => {
        if (!choosing || menuOpen || switching) return;
        if ((connection === "open" && !recovering) || !isAccepting()) setChoosing(false);
    }, [choosing, menuOpen, switching, connection, recovering, isAccepting]);
    return { choosing, startChoosing: useCallback(() => setChoosing(true), []) };
}

/** A connection blocker belongs to this chat, without a portal or a page-wide focus trap. */
export function AgentChatSurface({ blocked, refusal, replaced, resuming, onResume, onChooseProvider, signIn, children }: {
    blocked: boolean;
    /** Why the agent refused to open this chat. Shown instead of the lost-connection text: the connection is fine. */
    refusal?: string | null;
    /** Another tab took this chat over. Only then does the dialog say so: any other close is a lost connection. */
    replaced?: boolean;
    resuming: boolean;
    onResume: () => void;
    /** Opens the provider menu, offered on a refused chat: trying again may only be refused again. */
    onChooseProvider?: () => void;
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
                    <h2 id={titleId} className={styles.connectionBlockerTitle}>{refusal ? "This chat couldn’t be opened" : "Chat connection lost"}</h2>
                    <p id={descriptionId} className={styles.connectionBlockerDescription}>
                        {refusal || (replaced
                            ? "This chat was opened in another browser tab, so this one stopped receiving updates."
                            : "This chat interface lost its connection to the agent runtime. The agent may still be working on your request.")}
                    </p>
                    {!refusal && <p className={styles.connectionBlockerHint}>
                        {replaced ? "To continue chatting here instead, click Resume." : "Click Resume to reconnect and pick up where it left off."}
                    </p>}
                    {signIn}
                    <div className={styles.connectionBlockerActions}>
                        {refusal && onChooseProvider && (
                            <button type="button" className={styles.connectionChooseProvider} onClick={onChooseProvider} disabled={resuming}>
                                Choose another provider
                            </button>
                        )}
                        <button ref={resumeRef} type="button" className={styles.connectionResume} onClick={onResume} disabled={resuming}>
                            {refusal ? (resuming ? "Trying again…" : "Try again") : (resuming ? "Resuming…" : "Resume")}
                        </button>
                    </div>
                </section>
            </div>}
        </div>
    );
}
