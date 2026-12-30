import React from "react";

const MIN_WIDTH = 340;
const MAX_WIDTH = 720;
const LAUNCHER_OFFSET = "--solid-agent-launcher-offset";
const clamp = (width: number) => Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, width));

/**
 * A panel that slides in beside the page's content. Keep a chat in it mounted while it is hidden, so a running turn is not lost.
 * Its width can be dragged and is remembered under `widthKey`. With `full` it is the whole page, and it glides to its place
 * at the side when `full` ends.
 */
export function ChatDock({ label, widthKey, defaultWidth = 420, visible, maximized = false, full = false, children }: { label: string; widthKey: string; defaultWidth?: number; visible: boolean; maximized?: boolean; full?: boolean; children: React.ReactNode }) {
  const [width, setWidth] = React.useState(() => clamp(Number(localStorage.getItem(widthKey)) || defaultWidth));
  // Only then does the width change smoothly: while it is dragged it has to follow the pointer.
  const [settling, setSettling] = React.useState(full);
  React.useEffect(() => {
    if (full) { setSettling(true); return; }
    const timer = window.setTimeout(() => setSettling(false), 450);
    return () => window.clearTimeout(timer);
  }, [full]);
  React.useEffect(() => {
    if (!visible) return;
    document.documentElement.style.setProperty(LAUNCHER_OFFSET, `${width}px`);
    return () => { document.documentElement.style.removeProperty(LAUNCHER_OFFSET); };
  }, [visible, width]);

  const resizeBy = (next: number) => { const value = clamp(next); setWidth(value); localStorage.setItem(widthKey, String(value)); };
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

  return <aside className={`agent-ed__dock${maximized ? " is-maximized" : ""}${full ? " is-full" : ""}${settling && !maximized ? " is-settling" : ""}${visible ? "" : " is-closed"}`} aria-hidden={!visible} style={{ "--dock-width": `${width}px` } as React.CSSProperties} aria-label={label}>
    {!maximized && !full && <div className="agent-ed__dock-resize" role="separator" aria-orientation="vertical" aria-label="Resize the panel" aria-valuenow={width} aria-valuemin={MIN_WIDTH} aria-valuemax={MAX_WIDTH} tabIndex={0}
      onPointerDown={startResize} onKeyDown={(event) => { if (event.key === "ArrowLeft") resizeBy(width + 24); if (event.key === "ArrowRight") resizeBy(width - 24); }} />}
    {children}
  </aside>;
}
