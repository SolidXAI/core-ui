import React from "react";
import { KeyRound, X } from "lucide-react";

/** Says which secrets came along with the tools somebody just added. */
export function LinkedSecretsNote({ secretKeys, onView, onDismiss }: { secretKeys: string[]; onView?: () => void; onDismiss: () => void }) {
  if (!secretKeys.length) return null;
  const single = secretKeys.length === 1;
  return <div className="agent-ed__linked" role="status">
    <span className="agent-ed__linked-icon" aria-hidden="true"><KeyRound size={15} /></span>
    <div className="agent-ed__row-copy">
      <span className="agent-ed__linked-title">{single ? "Secret linked for you" : `${secretKeys.length} secrets linked for you`}</span>
      <span className="agent-hub__hint">The tools you added need {single ? "it" : "them"} to work.</span>
    </div>
    <span className="agent-ed__linked-keys">{secretKeys.map((key) => <span className="agent-hub__tag agent-ed__linked-key" key={key} title={key}>{key}</span>)}</span>
    {onView && <button type="button" className="agent-ed__link" onClick={onView}>View</button>}
    <button type="button" className="agent-ed__icon-btn" aria-label="Dismiss" title="Dismiss" onClick={onDismiss}><X size={14} /></button>
  </div>;
}
