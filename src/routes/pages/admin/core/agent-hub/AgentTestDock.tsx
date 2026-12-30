import React from "react";
import { FlaskConical, Rocket, X } from "lucide-react";
import { SolidAgentEmbedded } from "../../../../../components/core/solid-agent/SolidAgentEmbedded";
import type { AgentInput } from "./AgentEditorParts";

const WIDTH_KEY = "solid-agent.test-dock.width";
const MIN_WIDTH = 340;
const MAX_WIDTH = 720;
const LAUNCHER_OFFSET = "--solid-agent-launcher-offset";
const clamp = (width: number) => Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, width));
const savedWidth = () => clamp(Number(localStorage.getItem(WIDTH_KEY)) || 420);

/** The agent's own chat, which slides in beside the section that is open. It stays mounted while hidden so a running turn is not lost. */
export function AgentTestDock({ agentId, agentName, configVersion, requiredInputs, live, visible, maximized, publishDisabled, onPublish, onMaximizedChange, onClose }: {
  agentId: number; agentName: string; configVersion?: number; requiredInputs: AgentInput[]; live: boolean; visible: boolean; maximized: boolean;
  publishDisabled: boolean; onPublish: () => void; onMaximizedChange: (maximized: boolean) => void; onClose: () => void;
}) {
  const [width, setWidth] = React.useState(savedWidth);
  // The chat asks for its inputs in a dialog, so an agent with inputs only starts on request.
  const [started, setStarted] = React.useState(requiredInputs.length === 0);
  React.useEffect(() => {
    if (!visible) return;
    document.documentElement.style.setProperty(LAUNCHER_OFFSET, `${width}px`);
    return () => { document.documentElement.style.removeProperty(LAUNCHER_OFFSET); };
  }, [visible, width]);

  const resizeBy = (next: number) => { const value = clamp(next); setWidth(value); localStorage.setItem(WIDTH_KEY, String(value)); };
  const startResize = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const handle = event.currentTarget;
    const startX = event.clientX;
    handle.setPointerCapture(event.pointerId);
    const move = (next: PointerEvent) => resizeBy(width + startX - next.clientX);
    const stop = () => { handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", stop); handle.removeEventListener("pointercancel", stop); };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
  };
  const close = () => { if (requiredInputs.length) setStarted(false); onMaximizedChange(false); onClose(); };

  return <aside className={`agent-ed__dock${maximized ? " is-maximized" : ""}${visible ? "" : " is-closed"}`} aria-hidden={!visible} style={{ "--dock-width": `${width}px` } as React.CSSProperties} aria-label={`Test ${agentName}`}>
    {!maximized && <div className="agent-ed__dock-resize" role="separator" aria-orientation="vertical" aria-label="Resize test chat" aria-valuenow={width} aria-valuemin={MIN_WIDTH} aria-valuemax={MAX_WIDTH} tabIndex={0}
      onPointerDown={startResize} onKeyDown={(event) => { if (event.key === "ArrowLeft") resizeBy(width + 24); if (event.key === "ArrowRight") resizeBy(width - 24); }} />}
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
  </aside>;
}
