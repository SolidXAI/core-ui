import React from "react";
import { Plus, Search, Sparkles } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router";
import { SolidMaterialSymbol } from "../../../../../components/common/SolidMaterialSymbol";
import "./agentHub.css";
import "./agentEditor.css";
import "./hub.css";

/** Building blocks shared by the Agents, Tool groups and Skills lists. */

function newPromptKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** The hub's query params. The menu's own params are kept, so the sidebar item stays highlighted. */
export function useHubParams() {
  const [params, setParams] = useSearchParams();
  const updateParams = React.useCallback((changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value); else next.delete(key);
    }
    setParams(next, { replace: true });
  }, [params, setParams]);

  const appliedSearch = params.get("q") ?? "";
  const [search, setSearch] = React.useState(appliedSearch);
  React.useEffect(() => {
    setSearch((current) => current.trim() === appliedSearch ? current : appliedSearch);
  }, [appliedSearch]);
  React.useEffect(() => {
    const term = search.trim();
    if (term === appliedSearch) return;
    const timer = window.setTimeout(() => updateParams({ q: term || null }), 250);
    return () => window.clearTimeout(timer);
  }, [search, appliedSearch, updateParams]);

  return { params, updateParams, search, setSearch, appliedSearch };
}

/** The page a list is on. Goes back to the first page when `filters` changes. */
export function usePage(filters: string): [number, (offset: number) => void] {
  const [page, setPage] = React.useState({ filters, offset: 0 });
  return [page.filters === filters ? page.offset : 0, (offset) => setPage({ filters, offset })];
}

export function HubHead({ title, children }: { title: string; children: React.ReactNode }) {
  return <header><h1 className="agent-hub-page__title">{title}</h1><p className="agent-hub__meta">{children}</p></header>;
}

/**
 * The one way to make something new. Describe it and Ozzy drafts it, or press the button without text to start empty.
 * A single line until it has focus or text.
 */
export function HubCreate({ question, newLabel, path, examples }: {
  question: string; newLabel: string; path: string; examples: { label: string; icon: string; prompt: string }[];
}) {
  const navigate = useNavigate();
  const [prompt, setPrompt] = React.useState("");
  const [focused, setFocused] = React.useState(false);
  const inputRef = React.useRef<HTMLTextAreaElement>(null);
  const text = prompt.trim();
  const open = focused || Boolean(text);

  // As tall as its text, up to the limit in the stylesheet.
  React.useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "";
    if (prompt) input.style.height = `${input.scrollHeight}px`;
  }, [prompt]);

  const create = () => navigate(path, text ? { state: { prompt: text, promptKey: newPromptKey() } } : undefined);
  return <div className={`hub-create${open ? " is-open" : ""}`}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false); }}>
    <div className="hub-create__line">
      <Sparkles size={16} aria-hidden="true" />
      <textarea ref={inputRef} rows={1} value={prompt} placeholder={question} aria-label={question}
        onFocus={() => setFocused(true)} onChange={(event) => setPrompt(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && text) { event.preventDefault(); create(); }
          if (event.key === "Escape" && !text) event.currentTarget.blur();
        }} />
      <button type="button" className="agent-hub__btn agent-hub__btn--primary" onClick={create}>
        {text ? <><Sparkles size={14} aria-hidden="true" />Draft with AI</> : <><Plus size={14} aria-hidden="true" />{newLabel}</>}
      </button>
    </div>
    <div className="hub-create__more"><div><div className="hub-create__examples">
      {/* Keeps the focus in the box, so it does not close before the click lands. */}
      {examples.map((example) => <button type="button" className="agent-hub__chip" key={example.label} onMouseDown={(event) => event.preventDefault()}
        onClick={() => { setPrompt(example.prompt); inputRef.current?.focus(); }}>
        <SolidMaterialSymbol name={example.icon} size={14} aria-hidden="true" />{example.label}
      </button>)}
    </div></div></div>
  </div>;
}

export function HubSearch({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <div className="agent-ed__search"><Search size={14} aria-hidden="true" />
    <input className="agent-ed__input" value={value} placeholder={label} aria-label={label} onChange={(event) => onChange(event.target.value)} /></div>;
}

export const HubIcon = ({ name }: { name: string }) => <span className="agent-hub__icon-tile" aria-hidden="true"><SolidMaterialSymbol name={name} size={18} /></span>;

/** One record. `pill` is for what needs attention; `tags` and `meta` are the quiet last line. */
export function HubCard({ icon, title, description, tags = [], meta, pill, code, selected, onOpen }: {
  icon: React.ReactNode; title: string; description?: string | null; tags?: string[]; meta?: string; pill?: React.ReactNode; /** The technical name behind `title`, shown on hover. */ code?: string; selected?: boolean; onOpen: () => void;
}) {
  return <button type="button" className={`agent-hub__card hub-card${selected ? " is-selected" : ""}`} aria-pressed={selected} onClick={onOpen}>
    <span className="hub-card__head">{icon}{pill}</span>
    <span className="hub-card__copy"><b title={code && code !== title ? `${title} (${code})` : title}>{title}</b>
      <span className="agent-hub__meta hub-card__text">{description?.trim() || "No description yet."}</span></span>
    <span className="hub-card__foot">
      {tags.length > 0 && <span className="hub-card__tags" title={tags.join(", ")}><span className="agent-hub__tag"><span className="agent-ed__clip">{tags[0]}</span></span>{tags.length > 1 && <span className="agent-hub__hint">+{tags.length - 1}</span>}</span>}
      {meta && <span className="agent-hub__hint" title={meta}>{meta}</span>}
    </span>
  </button>;
}

/** Shown only when there is more than one page. */
export function HubPager({ label, offset, total, pageSize, busy, onChange }: { label: string; offset: number; total: number; pageSize: number; busy: boolean; onChange: (offset: number) => void }) {
  const lastOffset = Math.max(0, Math.ceil(total / pageSize) - 1) * pageSize;
  // Deleting records elsewhere can leave the list on a page that no longer exists.
  React.useEffect(() => { if (!busy && offset > lastOffset) onChange(lastOffset); });
  if (total <= pageSize) return null;
  return <nav className="agent-hub-page__pager" aria-label={label}>
    <span className="agent-hub__hint" role="status">{offset + 1} to {Math.min(offset + pageSize, total)} of {total}</span>
    <div className="agent-hub__row">
      <button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={!offset || busy} onClick={() => onChange(offset - pageSize)}>Previous</button>
      <button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={offset >= lastOffset || busy} onClick={() => onChange(offset + pageSize)}>Next</button>
    </div>
  </nav>;
}

/** A filter's label with how many records it has, once that is known. */
export const withCount = (label: string, count?: number) => <>{label}{count !== undefined && <span className="agent-ed__seg-count">{count}</span>}</>;
