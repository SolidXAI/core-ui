import React from "react";
import { ChevronDown, ChevronLeft, CircleAlert, X } from "lucide-react";
import {
  SolidDialog, SolidDialogBody, SolidDropdownMenu, SolidDropdownMenuContent, SolidDropdownMenuRadioGroup, SolidDropdownMenuRadioItem, SolidDropdownMenuTrigger,
} from "../../../../../components/shad-cn-ui";
import "./agentHub.css";
import "./agentEditor.css";

/** Small building blocks of the agent detail page, following the Test Hub design guide. */

/** Position of the selected child, so an underline or thumb can slide to it. */
function useSelectedBox(selected: string) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [box, setBox] = React.useState({ left: 0, width: 0 });
  React.useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const measure = () => {
      const active = root.querySelector<HTMLElement>("[data-selected=true]");
      setBox(active ? { left: active.offsetLeft, width: active.offsetWidth } : { left: 0, width: 0 });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    for (const child of Array.from(root.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [selected]);
  return { ref, box };
}

/** Arrow keys move between tabs, as the tab pattern expects. */
const moveWithArrows = (event: React.KeyboardEvent<HTMLElement>) => {
  const step = ["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : ["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 0;
  if (!step) return;
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[role=tab]"));
  const next = tabs[(tabs.indexOf(document.activeElement as HTMLElement) + step + tabs.length) % tabs.length];
  event.preventDefault();
  next?.focus();
  next?.click();
};

export function EditorTabs({ label, tabs, value, onChange }: { label: string; tabs: { value: string; label: string; count?: number; problem?: boolean }[]; value: string; onChange: (value: string) => void }) {
  const { ref, box } = useSelectedBox(value);
  return <div className="agent-ed__tabs" role="tablist" aria-label={label} ref={ref} onKeyDown={moveWithArrows}>
    {tabs.map((tab) => <button type="button" role="tab" className="agent-ed__tab" key={tab.value} data-selected={tab.value === value} aria-selected={tab.value === value} tabIndex={tab.value === value ? 0 : -1}
      onClick={() => onChange(tab.value)}>{tab.label}{tab.problem ? <span className="agent-ed__problem" role="img" aria-label="Needs attention" title="Needs attention" /> : tab.count ? <span className="agent-ed__count">{tab.count}</span> : null}</button>)}
    <span className="agent-ed__tabs-ink" aria-hidden="true" style={{ width: box.width, transform: `translateX(${box.left}px)` }} />
  </div>;
}

export function Segmented<T extends string>({ label, options, value, onChange, disabled = false }: { label: string; options: { value: T; label: React.ReactNode }[]; value: T | null; onChange?: (value: T) => void; disabled?: boolean }) {
  const { ref, box } = useSelectedBox(String(value));
  return <div className="agent-ed__seg" role="group" aria-label={label} ref={ref}>
    {box.width > 0 && <span className="agent-ed__seg-thumb" aria-hidden="true" style={{ width: box.width, transform: `translateX(${box.left}px)` }} />}
    {options.map((option) => <button type="button" key={option.value} data-selected={option.value === value} aria-pressed={option.value === value} disabled={disabled} onClick={() => onChange?.(option.value)}>{option.label}</button>)}
  </div>;
}

export type SelectOption = { value: string; label: string; disabled?: boolean };

/** A dropdown with the app's own menu instead of the browser's. For a choice that can be cleared, add an option with an empty value. */
export function EditorSelect({ label, value, options, onChange, disabled = false, invalid = false, small = false, id, describedBy }: {
  /** Names the field for screen readers. */
  label: string; value: string; options: SelectOption[]; onChange: (value: string) => void; disabled?: boolean; invalid?: boolean; small?: boolean; id?: string; describedBy?: string;
}) {
  const shown = options.find((option) => option.value === value)?.label ?? "Choose";
  return <SolidDropdownMenu>
    <SolidDropdownMenuTrigger asChild>
      <button type="button" id={id} className={`agent-ed__input agent-ed__select${small ? " agent-ed__input--sm" : ""}${value ? "" : " is-empty"}`} disabled={disabled}
        aria-label={`${label}: ${shown}`} aria-invalid={invalid} aria-describedby={describedBy}><span className="agent-ed__clip">{shown}</span><ChevronDown size={14} aria-hidden="true" /></button>
    </SolidDropdownMenuTrigger>
    <SolidDropdownMenuContent align="start" sideOffset={4} className="agent-hub agent-ed__menu agent-ed__select-menu">
      <SolidDropdownMenuRadioGroup value={value} onValueChange={(next) => { if (next !== value) onChange(next); }}>
        {options.map((option) => <SolidDropdownMenuRadioItem key={option.value} value={option.value} disabled={option.disabled}>{option.label}</SolidDropdownMenuRadioItem>)}
      </SolidDropdownMenuRadioGroup>
    </SolidDropdownMenuContent>
  </SolidDropdownMenu>;
}

export function CardHead({ icon, title, sub, children }: { icon?: React.ReactNode; title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return <div className="agent-ed__card-head">
    {icon && <span className="agent-ed__card-icon" aria-hidden="true">{icon}</span>}
    <div className="agent-ed__row-copy"><h3 className="agent-ed__h3">{title}</h3>{sub && <span className="agent-hub__hint">{sub}</span>}</div>
    {children && <div className="agent-hub__row">{children}</div>}
  </div>;
}

export function EmptyState({ icon, title, children, action, alert = false }: { icon: React.ReactNode; title: string; children?: React.ReactNode; action?: React.ReactNode; alert?: boolean }) {
  return <div className="agent-hub__card agent-ed__empty" role={alert ? "alert" : undefined}>
    <span className="agent-ed__empty-icon" aria-hidden="true">{icon}</span>
    <p className="agent-ed__empty-title">{title}</p>
    {children && <p className="agent-ed__empty-body">{children}</p>}
    {action}
  </div>;
}

/** Placeholder rows shaped like the lists they stand in for. */
export function SkeletonRows({ label, count = 4 }: { label: string; count?: number }) {
  return <div className="agent-hub__card agent-ed__rows" role="status" aria-label={label}>
    {Array.from({ length: count }, (_, index) => <div className="agent-ed__row" key={index}>
      <i className="agent-ed__skeleton" style={{ width: 30, height: 30, borderRadius: 8 }} />
      <span className="agent-ed__row-copy" style={{ gap: 6 }}><i className="agent-ed__skeleton" style={{ width: `${44 - index * 6}%` }} /><i className="agent-ed__skeleton" style={{ width: `${72 - index * 8}%`, height: 9 }} /></span>
    </div>)}
  </div>;
}

/** One save bar for the whole editor. It appears only when there is something to save. */
export function SaveBar({ text, detail, saveLabel, saving, disabled, onSave, onDiscard }: { text: string; detail?: string; saveLabel: string; saving: boolean; disabled: boolean; onSave: () => void; onDiscard?: () => void }) {
  return <div className="agent-ed__savebar" role="region" aria-label={text}>
    <CircleAlert size={15} aria-hidden="true" />
    <span className="agent-ed__row-copy"><b>{text}</b>{detail && <span className="agent-hub__hint">{detail}</span>}</span>
    {onDiscard && <button type="button" className="agent-hub__btn agent-hub__btn--ghost agent-hub__btn--sm" disabled={saving} onClick={onDiscard}>Discard</button>}
    <button type="button" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm" title="Save (Ctrl or Cmd + S)" disabled={disabled || saving} aria-busy={saving} onClick={onSave}>{saving && <Spinner />}{saveLabel}</button>
  </div>;
}

export function Spinner() { return <i className="agent-ed__spinner" aria-hidden="true" />; }

export function EditorModal({ open, title, onClose, footer, width = "28rem", children }: { open: boolean; title: string; onClose: () => void; footer: React.ReactNode; width?: string; children: React.ReactNode }) {
  return <SolidDialog open={open} onOpenChange={(next) => { if (!next) onClose(); }} header={title} footer={footer} className="agent-hub agent-ed__modal" style={{ width: `min(${width}, 94vw)` }}>
    <SolidDialogBody>{children}</SolidDialogBody>
  </SolidDialog>;
}

export function BackLink({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="agent-ed__back" onClick={onClick}><ChevronLeft size={14} aria-hidden="true" />{label}</button>;
}

/** Slides over the right side of its (positioned) parent, so what is beside it stays visible and usable. */
export function SidePanel({ title, meta, footer, onClose, children }: { title: string; meta?: React.ReactNode; footer: React.ReactNode; onClose: () => void; children: React.ReactNode }) {
  const titleId = React.useId();
  const ref = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    (ref.current?.querySelector<HTMLElement>("[data-autofocus], .agent-ed__panel-body textarea, .agent-ed__panel-body input") ?? ref.current)?.focus({ preventScroll: true });
    // The opener may be inert until the parent has re-rendered without the panel.
    return () => { window.setTimeout(() => { if (opener?.isConnected) opener.focus({ preventScroll: true }); }, 0); };
  }, []);
  return <>
    <div className="agent-ed__panel-scrim" aria-hidden="true" onClick={onClose} />
    <aside className="agent-ed__panel" role="dialog" aria-labelledby={titleId} tabIndex={-1} ref={ref} onKeyDown={(event) => { if (event.key === "Escape" && !event.defaultPrevented) { event.stopPropagation(); onClose(); } }}>
      <header className="agent-ed__panel-head"><div className="agent-ed__row-copy"><h2 className="agent-ed__h3" id={titleId}>{title}</h2>{meta && <span className="agent-hub__hint">{meta}</span>}</div>
        <button type="button" className="agent-ed__icon-btn" aria-label="Close" title="Close" onClick={onClose}><X size={16} /></button></header>
      <div className="agent-ed__panel-body">{children}</div>
      <footer className="agent-ed__panel-foot">{footer}</footer>
    </aside>
  </>;
}
