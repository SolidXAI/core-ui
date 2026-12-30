import React from "react";
import { Sparkles, X } from "lucide-react";
import { SolidAgentEmbedded } from "../../../../../components/core/solid-agent/SolidAgentEmbedded";
import { ChatDock } from "./ChatDock";
import type { useDraftChat } from "./useDraftChat";

const LAUNCHER_DISPLAY = "--solid-agent-launcher-display";
/** Below this the panel covers the page instead of sitting beside it. */
const BESIDE_FROM = 1100;

/** Whether Ozzy starts open: on a page for something new, when there is room for it or a prompt is on its way. */
export const ozzyStartsOpen = (isNew: boolean, hasPrompt = false) => isNew && (hasPrompt || window.innerWidth >= BESIDE_FROM);

/** Opens and closes the page's Ozzy. The app's floating Ozzy button is hidden meanwhile: one way in is enough. */
export function OzzyToggle({ open, working, onOpenChange }: { open: boolean; working: boolean; onOpenChange: (open: boolean) => void }) {
  React.useEffect(() => {
    document.documentElement.style.setProperty(LAUNCHER_DISPLAY, "none");
    return () => { document.documentElement.style.removeProperty(LAUNCHER_DISPLAY); };
  }, []);
  const hint = open ? "Close Ozzy" : working ? "Ozzy is working. Open the conversation" : "Ask Ozzy to make changes";
  return <button type="button" className={`agent-hub__btn agent-hub__btn--sm agent-ed__test${working ? " is-working" : ""}`} aria-pressed={open} title={hint} onClick={() => onOpenChange(!open)}>
    <Sparkles size={13} aria-hidden="true" />Ozzy</button>;
}

/** The page's conversation with Ozzy. It starts when the panel is first opened and carries on while the panel is hidden. */
export function OzzyDock({ open, onOpenChange, chat, inputContext, initialPrompt, failed }: {
  open: boolean; onOpenChange: (open: boolean) => void; chat: Pick<ReturnType<typeof useDraftChat>, "chatBoot" | "handleAgentEvent">;
  inputContext: Record<string, unknown>; initialPrompt?: { text: string; key: string };
  /** The record this conversation belongs to could not be loaded. */
  failed: boolean;
}) {
  const [maximized, setMaximized] = React.useState(false);
  const opened = React.useRef(open);
  if (open) opened.current = true;
  if (!opened.current) return null;
  const close = () => { setMaximized(false); onOpenChange(false); };
  return <ChatDock label="Ozzy conversation" widthKey="solid-agent.ozzy-dock.width" visible={open} maximized={maximized}>
    {chat.chatBoot
      ? <SolidAgentEmbedded title="Ozzy" height="100%" className="agent-ed__dock-chat" inputContext={inputContext} initialPrompt={chat.chatBoot.sessionId ? undefined : initialPrompt}
        initialSessionId={chat.chatBoot.sessionId} startFresh onAgentEvent={chat.handleAgentEvent}
        windowControls={{ mode: maximized ? "maximized" : "docked", onDock: () => setMaximized(false), onRestore: () => setMaximized(false), onMaximize: () => setMaximized(true), onClose: close }} />
      : <>
        <header className="agent-ed__dock-head"><b>Ozzy</b>
          <button type="button" className="agent-ed__icon-btn" aria-label="Close chat" title="Close chat" onClick={close}><X size={15} /></button></header>
        <p className="agent-ed__dock-empty agent-hub__meta" role="status">{failed ? "The conversation could not be opened." : "Opening the conversation…"}</p>
      </>}
  </ChatDock>;
}
