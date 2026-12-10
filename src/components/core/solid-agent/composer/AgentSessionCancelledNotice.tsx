import { CircleSlash, Plus } from "lucide-react";
import styles from "../SolidAgent.module.css";

/** Takes the composer's place when the open session was cancelled and can no longer be continued. */
export function AgentSessionCancelledNotice({ onStartNewChat }: { onStartNewChat: () => void }) {
    return (
        <div className={styles.composer}>
            <div className={styles.sessionCancelled} role="status">
                <span className={styles.sessionCancelledIcon}><CircleSlash size={16} aria-hidden="true" /></span>
                <div className={styles.sessionCancelledText}>
                    <strong>This session is cancelled</strong>
                    <span>Please create a new one to continue.</span>
                </div>
                <button type="button" className={styles.sessionCancelledBtn} onClick={onStartNewChat}>
                    <Plus size={14} aria-hidden="true" /> New chat
                </button>
            </div>
        </div>
    );
}
