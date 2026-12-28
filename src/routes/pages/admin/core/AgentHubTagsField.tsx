import React from "react";
import { Plus, Search, X } from "lucide-react";
import { createSolidEntityApi } from "../../../../redux/api/solidEntityApi";
import type { AgentHubModule } from "./AgentHubModuleField";
import "./AgentHubTagsField.css";

export type AgentHubTag = { id: number; name: string };

export function agentHubTagsFrom(value: unknown): AgentHubTag[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<number>();
  return value.flatMap((tag) => {
    const id = Number(tag?.id);
    if (!Number.isInteger(id) || id <= 0 || typeof tag?.name !== "string" || seen.has(id)) return [];
    seen.add(id);
    return [{ id, name: tag.name }];
  });
}

export function agentHubTagsPayload(tags: AgentHubTag[]) {
  return { tagsIds: tags.map((tag) => tag.id), tagsCommand: tags.length ? "set" : "clear" };
}

const tagApi = createSolidEntityApi("agentHubTag");
const categoryApi = createSolidEntityApi("agentToolCategory");

type FieldProps = {
  value: AgentHubTag[];
  onChange: (tags: AgentHubTag[]) => void;
  /** The module a new record is created in. Solid Core when there is none. */
  module: AgentHubModule | null;
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
};

export function AgentHubTagsField(props: FieldProps) {
  return <NamedRecordsField {...props} api={tagApi} noun="tag" plural="tags" label="Tags" hint="Tags are shared across agents, skills, and tools." />;
}

export function ToolCategoriesField(props: FieldProps) {
  return <NamedRecordsField {...props} api={categoryApi} noun="category" plural="categories" label="Categories" />;
}

/** Picks records by name. New ones are created from the first row of the dropdown. */
function NamedRecordsField({ value, onChange, module, disabled = false, onBusyChange, api, noun, plural, label, hint }: FieldProps & {
  api: typeof tagApi; noun: string; plural: string; label: string; hint?: string;
}) {
  const { data, isFetching, isError, refetch } = api.useGetSolidEntitiesQuery(
    "offset=0&limit=1000&fields[0]=id&fields[1]=name", { skip: disabled });
  const [createRecord, { isLoading: isCreating }] = api.useCreateSolidEntityMutation();
  /** "Create new" was chosen before a name was typed. */
  const [naming, setNaming] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const [error, setError] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const fieldId = React.useId();
  const name = query.trim();
  const catalog = agentHubTagsFrom(data?.records);
  const exact = [...catalog, ...value].find((tag) => tag.name.toLowerCase() === name.toLowerCase());
  const options = catalog.filter((tag) => !value.some((selected) => selected.id === tag.id)
    && tag.name.toLowerCase().includes(name.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  const canCreate = Boolean(name && !exact && !isFetching && !isError);

  const select = (tag: AgentHubTag) => {
    if (!value.some((selected) => selected.id === tag.id)) onChange([...value, tag]);
    setQuery("");
    setActiveIndex(-1);
    setError("");
    setNaming(false);
    inputRef.current?.focus();
  };

  const add = async () => {
    if (disabled || isCreating) return;
    if (!name) { setNaming(true); inputRef.current?.focus(); return; }
    if (exact) { select(exact); return; }
    if (!canCreate) return;
    setError("");
    onBusyChange?.(true);
    try {
      let result = await createRecord({ name, ...(module ? { moduleId: module.id } : { moduleUserKey: "solid-core" }) }).unwrap();
      for (let depth = 0; depth < 3 && result && !result.id; depth += 1) result = result.data;
      const created = agentHubTagsFrom([result])[0];
      if (!created) throw new Error(`The ${noun} could not be loaded. Search for it again.`);
      select(created);
    } catch (failure: any) {
      const refreshed = await refetch();
      const existing = agentHubTagsFrom(refreshed.data?.records).find((tag) => tag.name.toLowerCase() === name.toLowerCase());
      if (existing) select(existing);
      else {
        const message = failure?.data?.data?.message ?? failure?.data?.message ?? failure?.message;
        setError(typeof message === "string" ? message : `Could not create this ${noun}. Try again.`);
      }
    } finally {
      onBusyChange?.(false);
    }
  };

  return <div className="agent-hub-tags" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) { setOpen(false); setNaming(false); }
  }}>
    <label htmlFor={fieldId}>{label}{value.length > 0 && <span className="agent-hub-tags__count">{value.length}</span>}</label>
    {value.length > 0 && <div className="agent-hub-tags__selection">
      {value.map((tag) => <span className="agent-hub-tags__chip" key={tag.id}>{tag.name}
        {!disabled && <button type="button" disabled={isCreating} aria-label={`Remove ${tag.name}`}
          onClick={() => onChange(value.filter((selected) => selected.id !== tag.id))}><X size={13} /></button>}
      </span>)}
    </div>}
    {disabled && !value.length && <span className="agent-hub-tags__empty">None</span>}
    {!disabled && <>
      <div className="agent-hub-tags__search">
        <Search size={16} aria-hidden="true" />
        <input ref={inputRef} id={fieldId} role="combobox" autoComplete="off" aria-expanded={open}
          aria-controls={`${fieldId}-options`} aria-autocomplete="list"
          aria-activedescendant={open && options[activeIndex] ? `${fieldId}-option-${activeIndex}` : open && canCreate ? `${fieldId}-create` : undefined}
          disabled={isCreating} value={query} placeholder={naming ? `Name the new ${noun}` : `Search or create ${plural}…`}
          onFocus={() => setOpen(true)}
          onChange={(event) => { setQuery(event.target.value); setActiveIndex(-1); setOpen(true); setError(""); }}
          onKeyDown={(event) => {
            if (event.key === "Escape") { event.preventDefault(); setOpen(false); setNaming(false); }
            if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); setActiveIndex((index) => Math.min(index + 1, options.length - 1)); }
            if (event.key === "ArrowUp") { event.preventDefault(); setActiveIndex((index) => Math.max(index - 1, -1)); }
            if (event.key === "Enter") { event.preventDefault(); if (open && options[activeIndex]) select(options[activeIndex]); else void add(); }
          }} />
      </div>
      {isError && <div className="agent-hub-tags__error" role="alert">{label} could not be loaded. <button type="button" onClick={() => void refetch()}>Retry</button></div>}
      {open && <div className="agent-hub-tags__options" id={`${fieldId}-options`} role="listbox" aria-label={`Available ${plural}`}>
        {!exact && <button type="button" role="option" aria-selected={false} id={`${fieldId}-create`} disabled={isCreating || isError || (Boolean(name) && !canCreate)}
          className={`agent-hub-tags__create${activeIndex === -1 && canCreate ? " is-active" : ""}`}
          onMouseDown={(event) => event.preventDefault()} onClick={() => void add()}><span><Plus size={14} aria-hidden="true" />
            {isCreating ? "Creating…" : name ? `Create “${name}”` : naming ? `Type a name for the new ${noun}` : `Create new ${noun}`}</span></button>}
        {isFetching ? <div className="agent-hub-tags__empty" role="status">Loading {plural}…</div>
          : options.length ? options.map((tag, index) => <button key={tag.id} id={`${fieldId}-option-${index}`}
            type="button" role="option" aria-selected={false} disabled={isCreating}
            className={activeIndex === index ? "is-active" : undefined}
            onMouseDown={(event) => event.preventDefault()} onClick={() => select(tag)}>{tag.name}<Plus size={14} /></button>)
            : !isError && exact && <div className="agent-hub-tags__empty">Already selected.</div>}
      </div>}
      {error && <small className="agent-hub-tags__error" role="alert">{error}</small>}
      {hint && <small className="agent-hub-tags__hint">{hint}</small>}
    </>}
  </div>;
}
