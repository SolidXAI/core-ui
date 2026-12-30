import React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, ChevronLeft, Info, Pencil, RefreshCw, X } from "lucide-react";
import {
  SolidDialog, SolidDialogBody, SolidDropdownMenu, SolidDropdownMenuContent, SolidDropdownMenuRadioGroup, SolidDropdownMenuRadioItem, SolidDropdownMenuTrigger,
  SolidTooltip, SolidTooltipContent, SolidTooltipTrigger,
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

/**
 * While `active`, asks before a link elsewhere in the app or closing the tab drops unsaved work.
 * `ask` gets the navigation to run once the person agrees to lose it.
 */
export function useLeaveGuard(active: boolean, ask: (leave: () => void) => void) {
  const leaving = React.useRef(false);
  React.useEffect(() => {
    if (!active) return;
    leaving.current = false;
    const onUnload = (event: BeforeUnloadEvent) => { if (!leaving.current) event.preventDefault(); };
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href], .solid-admin-crumb-link") as HTMLElement | null;
      if (leaving.current || !link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      // Breadcrumbs navigate from a button, so only real links have an address to check.
      if (link instanceof HTMLAnchorElement && ((link.target && link.target !== "_self") || link.hasAttribute("download") || link.origin !== window.location.origin || link.pathname === window.location.pathname)) return;
      event.preventDefault();
      event.stopPropagation();
      ask(() => { leaving.current = true; link.click(); });
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => { window.removeEventListener("beforeunload", onUnload); document.removeEventListener("click", onClick, true); };
  }, [active]);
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

export function EditorTabs({ label, tabs, value, onChange }: { label: string; tabs: { value: string; label: string; icon?: React.ReactNode; count?: number; problem?: boolean }[]; value: string; onChange: (value: string) => void }) {
  const { ref, box } = useSelectedBox(value);
  return <div className="agent-ed__tabs" role="tablist" aria-label={label} ref={ref} onKeyDown={moveWithArrows}>
    {tabs.map((tab) => <button type="button" role="tab" className="agent-ed__tab" key={tab.value} data-selected={tab.value === value} aria-selected={tab.value === value} tabIndex={tab.value === value ? 0 : -1}
      onClick={() => onChange(tab.value)}>{tab.icon && <span className="agent-ed__tab-icon" aria-hidden="true">{tab.icon}</span>}{tab.label}{tab.problem ? <span className="agent-ed__problem" role="img" aria-label="Needs attention" title="Needs attention" /> : tab.count ? <span className="agent-ed__count">{tab.count}</span> : null}</button>)}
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

/**
 * A dropdown for long lists: typing filters it. With `customLabel`, what was typed can be used as it is when the list does not have it.
 */
export function SearchSelect({ label, value, options, onChange, placeholder, disabled = false, invalid = false, customLabel }: {
  /** Names the field for screen readers. */
  label: string; value: string; options: SelectOption[]; onChange: (value: string) => void; placeholder: string; disabled?: boolean; invalid?: boolean; customLabel?: (typed: string) => string;
}) {
  // Null while closed: the field then shows the chosen value.
  const [query, setQuery] = React.useState<string | null>(null);
  const [active, setActive] = React.useState(0);
  const listId = React.useId();
  const listRef = React.useRef<HTMLDivElement>(null);
  const typed = query?.trim() ?? "";
  const shown = options.find((option) => option.value === value)?.label ?? value;
  const found = options.filter((option) => `${option.label} ${option.value}`.toLowerCase().includes(typed.toLowerCase()));
  const isCustom = Boolean(customLabel && typed) && !options.some((option) => option.value.toLowerCase() === typed.toLowerCase());
  const rows = isCustom ? [...found, { value: typed, label: customLabel!(typed) }] : found;
  const open = query !== null;
  const start = () => { if (disabled || open) return; setQuery(""); setActive(Math.max(0, options.findIndex((option) => option.value === value))); };
  const choose = (next?: SelectOption) => { setQuery(null); if (next && next.value !== value) onChange(next.value); };
  React.useEffect(() => { if (open) listRef.current?.querySelector("[data-active=true]")?.scrollIntoView({ block: "nearest" }); }, [open, active]);
  return <div className="agent-ed__combo">
    <input className="agent-ed__input" role="combobox" aria-label={label} aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-invalid={invalid} autoComplete="off" spellCheck={false}
      aria-activedescendant={open && rows.length ? `${listId}-${active}` : undefined}
      disabled={disabled} placeholder={open && shown ? shown : placeholder} value={query ?? shown} onClick={start} onBlur={() => setQuery(null)}
      onChange={(event) => { setQuery(event.target.value); setActive(0); }}
      onKeyDown={(event) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          if (!open) start(); else if (rows.length) setActive((index) => (index + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length);
        } else if (event.key === "Enter") { event.preventDefault(); if (open) choose(rows[active]); else start(); }
        else if (event.key === "Escape" && open) { event.stopPropagation(); setQuery(null); }
      }} />
    <ChevronDown size={14} aria-hidden="true" />
    {open && <div className="agent-ed__combo-list" role="listbox" id={listId} aria-label={label} ref={listRef} onMouseDown={(event) => event.preventDefault()}
      /* Inside a label, a click would go on to the field and open the list again. */
      onClick={(event) => event.preventDefault()}>
      {rows.map((option, index) => <div role="option" id={`${listId}-${index}`} key={`${option.value}-${index}`} aria-selected={option.value === value} data-active={index === active} onMouseMove={() => setActive(index)} onClick={() => choose(option)}>
        <span>{option.label}</span>{option.value === value && <Check size={14} aria-hidden="true" />}</div>)}
      {!rows.length && <p>Nothing matches "{typed}".</p>}
    </div>}
  </div>;
}

/** Content that unfolds below what opened it, and folds away again. */
export function Reveal({ open, children }: { open: boolean; children: React.ReactNode }) {
  const { shown, closing } = useLinger(open ? true : null, 180);
  return shown ? <div className={`agent-ed__reveal${closing ? " is-closing" : ""}`}><div>{children}</div></div> : null;
}

export function RefreshButton({ what, busy, onClick }: { what: string; busy: boolean; onClick: () => void }) {
  return <button type="button" className={`agent-ed__icon-btn agent-ed__refresh${busy ? " is-busy" : ""}`} aria-label={`Refresh ${what}`} title={`Refresh ${what}`} disabled={busy} onClick={onClick}><RefreshCw size={14} /></button>;
}

/** Previous and next below a list, only when it has more than one page. */
export function Pager({ offset, pageSize, total, busy, onChange }: { offset: number; pageSize: number; total: number; busy: boolean; onChange: (offset: number) => void }) {
  if (total <= pageSize) return null;
  return <div className="agent-ed__pager"><span className="agent-hub__hint">{offset + 1}-{Math.min(offset + pageSize, total)} of {total}</span>
    <button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={!offset || busy} onClick={() => onChange(Math.max(0, offset - pageSize))}>Previous</button>
    <button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={offset + pageSize >= total || busy} onClick={() => onChange(offset + pageSize)}>Next</button></div>;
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

/** Placeholder cards shaped like the hub cards they stand in for. */
export function SkeletonCards({ label, count = 6, className }: { label: string; count?: number; className: string }) {
  return <div className={className} role="status" aria-label={label}>
    {Array.from({ length: count }, (_, index) => <div className="agent-hub__card agent-ed__card-skeleton" key={index}>
      <span className="agent-hub__row"><i className="agent-ed__skeleton" style={{ width: 36, height: 36, borderRadius: 10 }} /><i className="agent-ed__skeleton" style={{ width: "46%" }} /></span>
      <i className="agent-ed__skeleton" style={{ width: "92%", height: 9 }} /><i className="agent-ed__skeleton" style={{ width: "64%", height: 9 }} />
    </div>)}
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

/** An icon or image with a small ✕ on its corner that removes it. Without `onRemove` it shows no ✕. */
export function RemovableIcon({ label, onRemove, children }: { label: string; onRemove?: () => void; children: React.ReactNode }) {
  return <span className="agent-ed__removable">{children}
    {onRemove && <button type="button" className="agent-ed__remove" aria-label={label} title={label} onClick={onRemove}><X size={11} strokeWidth={2.5} aria-hidden="true" /></button>}</span>;
}

export function Spinner() { return <i className="agent-ed__spinner" aria-hidden="true" />; }

/** Help that is there when needed: an info icon with a tooltip. Do not put it inside a label, which would then name the icon. */
export function InfoTip({ label, children }: { label: string; children: React.ReactNode }) {
  return <SolidTooltip><SolidTooltipTrigger asChild>
    {/* A dialog moves focus to its first button when it opens. Only focus from the keyboard shows the tooltip. */}
    <button
      type="button" className="agent-ed__info" aria-label={`About ${label}`}
      onFocus={(event) => { if (!event.currentTarget.matches(":focus-visible")) event.preventDefault(); }}
    >
      <Info size={14} aria-hidden="true" />
    </button>
  </SolidTooltipTrigger><SolidTooltipContent className="agent-ed__info-tip">{children}</SolidTooltipContent></SolidTooltip>;
}

const DOUBLE_CLICK_MS = 500;

export function EditorModal({ open, title, onClose, footer, width = "28rem", children }: { open: boolean; title: string; onClose: () => void; footer: React.ReactNode; width?: string; children: React.ReactNode }) {
  // The second click of a double click lands outside the dialog that the first one opened, and must not close it.
  const openedAt = React.useRef(0);
  React.useLayoutEffect(() => { if (open) openedAt.current = Date.now(); }, [open]);
  return <SolidDialog
    open={open} onOpenChange={(next) => { if (!next && Date.now() - openedAt.current > DOUBLE_CLICK_MS) onClose(); }}
    header={title} footer={footer} className="agent-hub agent-ed__modal" style={{ width: `min(${width}, 94vw)` }}
  >
    <SolidDialogBody>{children}</SolidDialogBody>
  </SolidDialog>;
}

export function BackLink({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="agent-ed__back" onClick={onClick}><ChevronLeft size={14} aria-hidden="true" />{label}</button>;
}

/** Keeps the last value for a moment after it is cleared, so what shows it can animate away. */
export function useLinger<T>(value: T | null, ms = 200): { shown: T | null; closing: boolean } {
  const [last, setLast] = React.useState(value);
  if (value !== null && value !== last) setLast(value);
  React.useEffect(() => {
    if (value !== null || last === null) return;
    const timer = window.setTimeout(() => setLast(null), ms);
    return () => window.clearTimeout(timer);
  }, [value, last, ms]);
  return { shown: value ?? last, closing: value === null };
}

/** Slides over the right side of its (positioned) parent, so what is beside it stays visible and usable. */
export function SidePanel({ title, meta, footer, closing = false, onClose, children }: { title: string; meta?: React.ReactNode; footer: React.ReactNode; /** It is sliding away, see `useLinger`. */ closing?: boolean; onClose: () => void; children: React.ReactNode }) {
  const titleId = React.useId();
  const ref = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    (ref.current?.querySelector<HTMLElement>("[data-autofocus], .agent-ed__panel-body textarea, .agent-ed__panel-body input") ?? ref.current)?.focus({ preventScroll: true });
    // The opener may be inert until the parent has re-rendered without the panel.
    return () => { window.setTimeout(() => { if (opener?.isConnected) opener.focus({ preventScroll: true }); }, 0); };
  }, []);
  return <>
    <div className={`agent-ed__panel-scrim${closing ? " is-closing" : ""}`} aria-hidden="true" onClick={onClose} />
    <aside className={`agent-ed__panel${closing ? " is-closing" : ""}`} role="dialog" aria-labelledby={titleId} tabIndex={-1} ref={ref} onKeyDown={(event) => { if (event.key === "Escape" && !event.defaultPrevented) { event.stopPropagation(); onClose(); } }}>
      <header className="agent-ed__panel-head"><div className="agent-ed__row-copy"><h2 className="agent-ed__h3" id={titleId}>{title}</h2>{meta && <span className="agent-hub__hint">{meta}</span>}</div>
        <button type="button" className="agent-ed__icon-btn" aria-label="Close" title="Close" onClick={onClose}><X size={16} /></button></header>
      <div className="agent-ed__panel-body">{children}</div>
      <footer className="agent-ed__panel-foot">{footer}</footer>
    </aside>
  </>;
}

/** The breadcrumb of a page, and what belongs beside it, in the app's own top bar. Without that bar it is a row on the page. */
export function PageTopBar({ children }: { children: React.ReactNode }) {
  const [slot, setSlot] = React.useState<Element | null | undefined>(undefined);
  React.useLayoutEffect(() => { setSlot(document.querySelector(".solid-admin-header-slot")); }, []);
  if (slot === undefined) return null;
  return slot ? createPortal(<div className="agent-hub agent-hub__top-slot">{children}</div>, slot) : <header className="agent-proposal__top">{children}</header>;
}

/** Says in the page's top bar that Ozzy is working. It stays visible while the content below scrolls or changes. */
export function WorkingStatus() {
  return <span className="agent-hub__meta agent-proposal__working agent-proposal__top-status" role="status">Ozzy is working</span>;
}

export function SkeletonLines({ count = 2 }: { count?: number }) {
  return <div style={{ display: "flex", flexDirection: "column", gap: 8 }} aria-hidden="true">
    {Array.from({ length: count }, (_, index) => <span key={index} className="agent-proposal__skeleton" style={{ width: `${82 - index * 22}%` }} />)}
  </div>;
}

/** One labeled part of what Ozzy is building. Shows `SkeletonLines` until there is something. */
export function BlueprintSection({ label, count, action, children }: {
  label: string; count?: number; action?: { label: string; onClick?: () => void }; children: React.ReactNode;
}) {
  return <div className="agent-proposal__section">
    <div className="agent-proposal__section-head">
      <span className="agent-hub__label">{label}</span>
      {action && <button type="button" className="agent-hub__btn agent-hub__btn--ghost agent-hub__btn--xs" disabled={!action.onClick} onClick={action.onClick}>
        <Pencil size={13} aria-hidden="true" />{action.label}
      </button>}
      {count !== undefined && <span className="agent-hub__hint">{count}</span>}
    </div>
    {children}
  </div>;
}
