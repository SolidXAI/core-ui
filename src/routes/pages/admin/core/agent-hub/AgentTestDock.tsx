import React from "react";
import { FlaskConical, Rocket, X } from "lucide-react";
import { SolidAgentEmbedded } from "../../../../../components/core/solid-agent/SolidAgentEmbedded";
import type { AgentInput } from "./AgentEditorParts";
import { ChatDock } from "./ChatDock";

/** The agent's own chat, which slides in beside the section that is open. It stays mounted while hidden so a running turn is not lost. */
export function AgentTestDock({ agentId, agentName, configVersion, requiredInputs, live, visible, maximized, publishDisabled, onPublish, onMaximizedChange, onClose }: {
  agentId: number; agentName: string; configVersion?: number; requiredInputs: AgentInput[]; live: boolean; visible: boolean; maximized: boolean;
  publishDisabled: boolean; onPublish: () => void; onMaximizedChange: (maximized: boolean) => void; onClose: () => void;
}) {
  // The chat asks for its inputs in a dialog, so an agent with inputs only starts on request.
  const [started, setStarted] = React.useState(requiredInputs.length === 0);
  const close = () => { if (requiredInputs.length) setStarted(false); onMaximizedChange(false); onClose(); };

  return <ChatDock label={`Test ${agentName}`} widthKey="solid-agent.test-dock.width" visible={visible} maximized={maximized}>
    {live && started ? <SolidAgentEmbedded agentRuntime="agentHub" agentId={agentId} agentVersion={configVersion} title={agentName} requiredInputs={requiredInputs} height="100%" className="agent-ed__dock-chat"
      windowControls={{ mode: maximized ? "maximized" : "docked", onDock: () => onMaximizedChange(false), onRestore: () => onMaximizedChange(false), onMaximize: () => onMaximizedChange(true), onClose: close }} />
      : <>
        <header className="agent-ed__dock-head"><b title={agentName}>{agentName}</b>{configVersion != null && <span className="agent-hub__tag">v{configVersion}{live ? "" : " draft"}</span>}
          <button type="button" className="agent-ed__icon-btn" aria-label="Close test chat" title="Close test chat" onClick={close}><X size={15} /></button></header>
        <div className="agent-ed__dock-empty"><span className="agent-hub__icon-tile agent-hub__icon-tile--lg agent-hub__icon-tile--accent"><FlaskConical size={20} /></span>
          {live ? <><b>Test {agentName}</b><p className="agent-hub__meta">This agent asks for {requiredInputs.length === 1 ? "one input" : `${requiredInputs.length} inputs`} before it starts.</p>
            <button type="button" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm" onClick={() => setStarted(true)}>Start a test</button></>
            : <><b>Publish to test</b><p className="agent-hub__meta">Only published agents can run. Publish this one, then chat with it here.</p>
              <button type="button" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm" disabled={publishDisabled} onClick={onPublish}><Rocket size={13} />Publish</button></>}
        </div>
      </>}
  </ChatDock>;
}
