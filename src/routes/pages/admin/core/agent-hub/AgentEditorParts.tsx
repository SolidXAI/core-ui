import React from "react";
import { Brain, Braces, Calendar, Database, Ellipsis, Eye, ExternalLink, Hash, KeyRound, Link2, List, Pencil, Plus, RefreshCw, Search, Sparkles, ToggleLeft, Trash2, Type, Users, Wrench, X } from "lucide-react";
import { SolidDialog, SolidDialogBody, SolidDialogTitle, SolidDropdownMenu, SolidDropdownMenuContent, SolidDropdownMenuItem, SolidDropdownMenuTrigger } from "../../../../../components/shad-cn-ui";
import { SolidMaterialSymbol } from "../../../../../components/common/SolidMaterialSymbol";
import { SolidAgentMarkdown } from "../../../../../components/core/solid-agent/SolidAgentMarkdown";
import { estimatedTokens, insertReference, slashQuery } from "./agentEditorData";
import { isAdminRole } from "./agentHubData";
import { countLabel, groupLabel, toolStatusPresentation, type GroupProblem, type PickerGroup, type ToolGroupRecord } from "./toolsHubData";
import { ConnectionField } from "./ConnectionField";
import { CONNECTION_INPUT, connectionSettings, settingKey, type ConnectionInputProperties } from "./connectionInputs";
import { CardHead, EditorSelect, EmptyState, Segmented, SkeletonRows } from "./EditorKit";

export type EditorItem = { id: number; name?: string; title?: string; displayName?: string; description?: string; iconName?: string; key?: string; module?: { id?: number; displayName?: string }; [key: string]: any };
export type AgentInput = { name: string; description: string; dataType: string; defaultValue?: unknown; optional: boolean } & ConnectionInputProperties;

export const itemLabel = (item: EditorItem) => String(item.name ?? item.displayName ?? item.key ?? "");
const itemMatches = (item: EditorItem, query: string) => `${itemLabel(item)} ${item.key ?? ""} ${item.description ?? ""}`.toLowerCase().includes(query);
const TYPE_LABELS: Record<string, string> = { solidx: "Built-in", thirdparty: "Third party", custom: "Custom" };
export const resourceTypeLabel = (item: EditorItem) => TYPE_LABELS[String(item.type ?? "")] ?? String(item.type ?? "");
const SOON = "Not available yet";

/** Section title, one-line explanation and the section's actions. */
export function SectionHead({ title, meta, children }: { title: string; meta: React.ReactNode; children?: React.ReactNode }) {
  return <div className="agent-ed__head">
    <div><h2 className="agent-ed__h2">{title}</h2><p className="agent-ed__sub">{meta}</p></div>
    {children && <div className="agent-hub__row">{children}</div>}
  </div>;
}

export function EditorSwitch({ checked, onChange, label, disabled = false }: { checked: boolean; onChange?: (checked: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" className="agent-ed__switch" aria-checked={checked} aria-label={label} disabled={disabled}
    onClick={() => onChange?.(!checked)} />;
}

export function EditorField({ label, hint, error, children, required = false }: { label: string; hint?: React.ReactNode; error?: string; required?: boolean; children: React.ReactNode }) {
  return <label className="agent-ed__field"><span className="agent-ed__label">{label}{required && <b aria-hidden="true"> *</b>}</span>
    {children}
    {hint && <span className="agent-hub__hint">{hint}</span>}
    {error && <span className="agent-ed__error" role="alert">{error}</span>}
  </label>;
}

function SoonTag() { return <span className="agent-hub__tag">{SOON}</span>; }

export type PromptReference = { name: string; kind: "Input" | "Skill" | "Tool" };
const INSERT_KINDS = [{ kind: "Input", icon: <Plus size={13} /> }, { kind: "Skill", icon: <Brain size={13} /> }, { kind: "Tool", icon: <Wrench size={13} /> }] as const;

/** The system prompt as plain prose. "/" inserts an input, skill or tool; `insertButtons` offers the same as buttons. */
export function PromptEditor({ value, onChange, readOnly = false, invalid = false, references, history, insertButtons = false, footer = true }: {
  value: string; onChange: (value: string) => void; readOnly?: boolean; invalid?: boolean;
  references: PromptReference[]; history?: React.ReactNode; insertButtons?: boolean; footer?: boolean;
}) {
  const [preview, setPreview] = React.useState(false);
  // `kind` is set when the menu was opened from a button, which types no "/" to replace.
  const [menu, setMenu] = React.useState<{ query: string; caret: number; kind?: PromptReference["kind"] } | null>(null);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLTextAreaElement>(null);
  const pendingCaret = React.useRef<number | null>(null);
  // Until the caret has been placed by hand, buttons insert at the end instead of the very start.
  const caretPlaced = React.useRef(false);
  const menuId = React.useId();
  const matches = menu ? references.filter((item) => menu.kind ? item.kind === menu.kind : item.name.toLowerCase().includes(menu.query.toLowerCase())).slice(0, menu.kind ? undefined : 8) : [];
  React.useLayoutEffect(() => {
    if (pendingCaret.current === null) return;
    inputRef.current?.focus();
    inputRef.current?.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  }, [value]);
  const trackSlash = (element: HTMLTextAreaElement) => {
    caretPlaced.current = true;
    const query = element.selectionStart === element.selectionEnd ? slashQuery(element.value, element.selectionStart) : null;
    setMenu(query === null ? null : { query, caret: element.selectionStart });
    setActiveIndex(0);
  };
  const openMenu = (kind: PromptReference["kind"]) => {
    const element = inputRef.current;
    if (!element) return;
    element.focus();
    setMenu(menu?.kind === kind ? null : { query: "", caret: caretPlaced.current ? element.selectionEnd : value.length, kind });
    setActiveIndex(0);
  };
  const insert = (name: string) => {
    if (!menu) return;
    const next = insertReference(value, menu.caret, menu.query, name, menu.kind ? menu.caret : undefined);
    pendingCaret.current = next.caret;
    setMenu(null);
    onChange(next.text);
  };
  const options = matches.length > 0 && !preview && !readOnly && <div className={`agent-ed__slash${menu?.kind ? " agent-ed__slash--top" : ""}`} id={menuId} role="listbox" aria-label="Insert a reference">
    {matches.map((item, index) => <button type="button" role="option" id={`${menuId}-${index}`} aria-selected={index === activeIndex} key={`${item.kind}-${item.name}`}
      onMouseDown={(event) => event.preventDefault()} onClick={() => insert(item.name)}>
      <span className="agent-hub__mono">{item.name}</span><span className="agent-hub__hint">{item.kind}</span></button>)}
  </div>;
  return <div className={`agent-hub__card agent-ed__prompt${invalid ? " is-invalid" : ""}`}>
    <div className="agent-ed__toolbar">
      {insertButtons ? <span className="agent-hub__row agent-ed__insert">{INSERT_KINDS.map(({ kind, icon }) => {
        const available = references.some((item) => item.kind === kind);
        return <button type="button" className="agent-hub__btn agent-hub__btn--ghost agent-hub__btn--sm" key={kind} aria-expanded={menu?.kind === kind} disabled={!available || preview || readOnly}
          title={available ? `Insert ${kind === "Input" ? "an input" : `a ${kind.toLowerCase()}`}` : `This agent has no ${kind.toLowerCase()}s`} onMouseDown={(event) => event.preventDefault()} onClick={() => openMenu(kind)}>{icon}{kind}</button>;
      })}</span> : null}
      <Segmented label="Instructions view" value={preview ? "preview" : "write"} onChange={(view) => { setPreview(view === "preview"); setMenu(null); }}
        options={[{ value: "write", label: "Write" }, { value: "preview", label: "Preview" }]} />
      <span className="agent-hub__row">{history}
        <button type="button" className="agent-hub__btn agent-hub__btn--ghost agent-hub__btn--sm" disabled title={SOON}><Sparkles size={13} />Improve with AI</button></span>
      {menu?.kind && options}
    </div>
    {preview ? <div className="agent-ed__prompt-preview" role="region" aria-label="Instructions preview">
      {value.trim() ? <SolidAgentMarkdown text={value} /> : <p className="agent-hub__hint">Nothing to preview yet.</p>}
    </div> : <div className="agent-ed__prompt-grow" data-value={`${value}\n`}>
      <textarea ref={inputRef} value={value} readOnly={readOnly} aria-label="Instructions" aria-invalid={invalid} spellCheck
        placeholder="Describe the agent's job, how it should work, and what it must never do."
        aria-controls={matches.length ? menuId : undefined} aria-activedescendant={matches.length ? `${menuId}-${activeIndex}` : undefined}
        onChange={(event) => { onChange(event.target.value); trackSlash(event.target); }}
        onClick={(event) => trackSlash(event.currentTarget)} onBlur={() => setMenu(null)}
        onKeyDown={(event) => {
          if (event.key.startsWith("Arrow") || event.key === "Home" || event.key === "End") caretPlaced.current = true;
          if (!matches.length) return;
          if (event.key === "ArrowDown") { event.preventDefault(); setActiveIndex((index) => (index + 1) % matches.length); }
          else if (event.key === "ArrowUp") { event.preventDefault(); setActiveIndex((index) => (index - 1 + matches.length) % matches.length); }
          else if (event.key === "Enter" || event.key === "Tab") { event.preventDefault(); insert(matches[activeIndex].name); }
          else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setMenu(null); }
        }} />
    </div>}
    {!menu?.kind && options}
    {footer && <div className="agent-ed__prompt-foot agent-hub__hint">
      <span>{readOnly ? "Built-in agents keep their own instructions." : <>Type <kbd>/</kbd> to insert an input, skill or tool</>}</span>
      <span title="Estimated from the text length">About {estimatedTokens(value).toLocaleString()} tokens</span>
    </div>}
  </div>;
}

export function InstructionsPanel({ value, onChange, readOnly, error, references, history }: {
  value: string; onChange: (value: string) => void; readOnly: boolean; error?: string; references: PromptReference[]; history?: React.ReactNode;
}) {
  return <>
    <SectionHead title="Instructions" meta="Tell the agent what it is for and how to work. Plain language is fine." />
    <PromptEditor value={value} onChange={onChange} readOnly={readOnly} invalid={Boolean(error)} references={references} history={history} />
    {error && <span className="agent-ed__error" role="alert">{error}</span>}
  </>;
}

const INPUT_TYPES: Record<string, { label: string; icon: React.ReactNode }> = {
  string: { label: "Text", icon: <Type size={15} /> },
  number: { label: "Number", icon: <Hash size={15} /> },
  integer: { label: "Whole number", icon: <Hash size={15} /> },
  boolean: { label: "Yes or no", icon: <ToggleLeft size={15} /> },
  date: { label: "Date", icon: <Calendar size={15} /> },
  datetime: { label: "Date and time", icon: <Calendar size={15} /> },
  object: { label: "Object", icon: <Braces size={15} /> },
  array: { label: "List", icon: <List size={15} /> },
  [CONNECTION_INPUT]: { label: "Connection", icon: <Link2 size={15} /> },
};
const displayDefault = (value: unknown) => value == null ? "" : typeof value === "string" ? value : JSON.stringify(value);

export function InputsPanel({ inputs, groups, onChange, error }: { inputs: AgentInput[]; groups: ToolGroupRecord[]; onChange: (inputs: AgentInput[]) => void; error?: string }) {
  const settings = connectionSettings(groups);
  const [editing, setEditing] = React.useState<number | null>(null);
  // A failed save must show the fields that need fixing, not only the message.
  React.useEffect(() => {
    if (!error) return;
    const incomplete = inputs.findIndex((input) => !input.name.trim() || !input.dataType || (input.dataType === CONNECTION_INPUT && !input.fills));
    if (incomplete >= 0) setEditing(incomplete);
  }, [error]);
  const update = (index: number, patch: Partial<AgentInput>) => onChange(inputs.map((input, i) => i === index ? { ...input, ...patch } : input));
  const add = () => { onChange([...inputs, { name: "", description: "", dataType: "string", defaultValue: null, optional: false }]); setEditing(inputs.length); };
  return <>
    <SectionHead title="Inputs" meta="What the agent needs before it starts. Chat users are asked; API callers pass them.">
      <button type="button" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm" onClick={add}><Plus size={13} />Add input</button>
    </SectionHead>
    {inputs.length ? <div className="agent-hub__card agent-ed__rows">{inputs.map((input, index) => {
      const type = INPUT_TYPES[input.dataType] ?? { label: input.dataType, icon: <Type size={15} /> };
      const open = editing === index;
      const name = input.name || `Input ${index + 1}`;
      return <div className="agent-ed__row-group" key={index}>
        <div className="agent-ed__row">
          <span className="agent-hub__icon-tile agent-hub__icon-tile--sm">{type.icon}</span>
          <div className="agent-ed__row-copy">
            <span className="agent-hub__row"><span className="agent-ed__mono-name">{input.name || "Unnamed input"}</span><span className="agent-hub__tag">{type.label}</span>
              {!input.optional && <span className="agent-ed__required">Required</span>}</span>
            <span className="agent-hub__hint">{input.description || "No description."}{displayDefault(input.defaultValue) && ` Default ${displayDefault(input.defaultValue)}.`}</span>
          </div>
          <button type="button" className="agent-hub__btn agent-hub__btn--ghost agent-hub__btn--sm" aria-expanded={open} aria-label={`${open ? "Close" : "Edit"} ${name}`} onClick={() => setEditing(open ? null : index)}>{open ? "Done" : "Edit"}</button>
        </div>
        {open && <div className="agent-ed__row-form">
          <EditorField label="Name" required><input className="agent-ed__input agent-ed__input--mono" autoFocus={!input.name} value={input.name} placeholder="application_ids" onChange={(event) => update(index, { name: event.target.value })} /></EditorField>
          <EditorField label="Type"><EditorSelect label="Type" value={input.dataType} onChange={(dataType) => update(index, { dataType, providerCode: undefined, fills: undefined,
            access: dataType === CONNECTION_INPUT ? "read" : undefined, ...(CONNECTION_INPUT === dataType || CONNECTION_INPUT === input.dataType ? { defaultValue: null } : {}) })}
            options={Object.entries(INPUT_TYPES).map(([value, option]) => ({ value, label: option.label }))} /></EditorField>
          <EditorField label="Description"><input className="agent-ed__input" value={input.description} onChange={(event) => update(index, { description: event.target.value })} /></EditorField>
          {input.dataType === CONNECTION_INPUT ? <ConnectionInputFields input={input} settings={settings} onChange={(patch) => update(index, patch)} />
            : <EditorField label="Default value"><input className="agent-ed__input" value={displayDefault(input.defaultValue)} placeholder="None" onChange={(event) => update(index, { defaultValue: event.target.value })} /></EditorField>}
          <div className="agent-ed__row-form-foot">
            <span className="agent-hub__row"><EditorSwitch checked={!input.optional} label={`Require ${name}`} onChange={(required) => update(index, { optional: !required })} /><span className="agent-hub__hint">Required</span></span>
            <button type="button" className="agent-hub__btn agent-hub__btn--danger agent-hub__btn--sm" onClick={() => { onChange(inputs.filter((_, i) => i !== index)); setEditing(null); }}><Trash2 size={13} />Remove input</button>
          </div>
        </div>}
      </div>;
    })}</div> : <EmptyState icon={<Braces size={20} />} title="No inputs">Add one if the agent needs a value before it can start.</EmptyState>}
    {error && <span className="agent-ed__error" role="alert">{error}</span>}
    <div className="agent-hub__card agent-ed__setting" aria-disabled="true">
      <div className="agent-ed__row-copy"><span className="agent-ed__setting-title">When an input is missing <SoonTag /></span><span className="agent-hub__hint">What to do if a run starts without a required value.</span></div>
      <Segmented label="When an input is missing" value={null} disabled options={["Ask the user", "Use the default", "Fail the run"].map((option) => ({ value: option, label: option }))} />
    </div>
  </>;
}

/** The user picks a connection for each chat. It replaces the shared one in the settings of a tool group. */
function ConnectionInputFields({ input, settings, onChange }: { input: AgentInput; settings: ReturnType<typeof connectionSettings>; onChange: (patch: Partial<AgentInput>) => void }) {
  const chosen = settingKey(input.fills);
  // A setting that was removed or renamed stays readable.
  const options = chosen && !settings.some((setting) => setting.value === chosen)
    ? [{ value: chosen, label: `${input.fills!.toolGroup}: ${input.fills!.setting} (not found)` }, ...settings] : settings;
  return <>
    <EditorField label="Tool group setting it fills" required hint={settings.length ? "The tools of this group then use the connection the user picks." : "No tool group has a connection setting yet."}>
      <EditorSelect label="Tool group setting it fills" value={chosen} disabled={!options.length} options={options}
        onChange={(value) => { const setting = settings.find((item) => item.value === value); if (setting) onChange({ fills: setting.fills, providerCode: setting.providerCode, defaultValue: null }); }} />
    </EditorField>
    <EditorField label="Access the agent needs" hint="Users can pick only connections where they have this access.">
      <EditorSelect label="Access the agent needs" value={input.access ?? "read"} onChange={(access) => onChange({ access: access as "read" | "write" })}
        options={[{ value: "read", label: "Read" }, { value: "write", label: "Read and make changes" }]} />
    </EditorField>
    {input.providerCode && <ConnectionField field={{ name: "defaultValue", displayName: "Default connection", providerCode: input.providerCode, description: "Selected in advance, and used by jobs and MCP clients that name none." }}
      value={typeof input.defaultValue === "string" ? input.defaultValue : ""} disabled={false} onChange={(defaultValue) => onChange({ defaultValue: defaultValue || null })} />}
  </>;
}

/** Tells what a tool group still needs before this agent can use its tools. */
export function GroupProblemNotices({ problems, availableSecretKeys, onLink, onConfigure, manageUrl }: {
  problems: GroupProblem[]; availableSecretKeys: string[]; onLink: (secretKeys: string[]) => void; onConfigure: (group: ToolGroupRecord) => void; manageUrl: string;
}) {
  const keyList = (keys: string[]) => keys.map((key, index) => <React.Fragment key={key}>{index > 0 && ", "}<span className="agent-ed__mono-name">{key}</span></React.Fragment>);
  return <>{problems.map(({ group, missingSecrets, needsSetup, needsConnections }) => {
    const linkable = missingSecrets.filter((key) => availableSecretKeys.includes(key));
    const unavailable = missingSecrets.filter((key) => !availableSecretKeys.includes(key));
    const name = groupLabel(group);
    return <div className="agent-ed__callout agent-ed__callout--titled is-warn" role="status" key={group.id}><KeyRound size={14} aria-hidden="true" />
      <div className="agent-ed__row-copy">
        <span className="agent-ed__callout-title">{missingSecrets.length ? `${name} needs ${countLabel(missingSecrets.length, "secret")} this agent cannot use yet` : needsSetup ? `${name} is not set up yet` : `${name} has no connection`}</span>
        {linkable.length > 0 && <span>Link {keyList(linkable)} to use its tools. All tools of this agent can then read {linkable.length === 1 ? "it" : "them"}.</span>}
        {unavailable.length > 0 && <span>{keyList(unavailable)} cannot be linked. Check that {unavailable.length === 1 ? "it exists" : "they exist"} in <a href={manageUrl} target="_blank" rel="noopener noreferrer">Secrets</a>.</span>}
        {needsSetup && <span>Fill in and save the settings of the tool group, or its tools may fail.</span>}
        {!needsSetup && needsConnections.length > 0 && <span>Choose a shared connection in the configuration of the tool group, or add an input of type Connection to this agent so that users pick one.</span>}
      </div>
      {linkable.length > 0 && <button type="button" className="agent-hub__btn agent-hub__btn--sm" onClick={() => onLink(linkable)}>Link {linkable.length === 1 ? "secret" : `${linkable.length} secrets`}</button>}
      {(needsSetup || needsConnections.length > 0) && <button type="button" className="agent-hub__btn agent-hub__btn--sm" aria-haspopup="dialog" onClick={() => onConfigure(group)}>Configuration</button>}
    </div>;
  })}</>;
}

/** Linked tools or skills: one row each, with the setting that belongs to the link. */
export function ResourcePanel({ kind, items, linkedCount, meta, footnote, isOn, onLabel, offLabel, switchLabel, switchDisabled, onSwitch, onView, onRemove, onAdd, editUrlFor, createUrl, createLabel, readOnly, notice, warningFor }: {
  kind: "tool" | "skill"; items: EditorItem[]; linkedCount: number; meta: string; footnote: string;
  isOn: (item: EditorItem) => boolean; onLabel: string; offLabel: string; switchLabel: (name: string) => string; switchDisabled?: boolean; onSwitch: (item: EditorItem, on: boolean) => void;
  onView: (item: EditorItem) => void; onRemove: (id: number) => void; onAdd: () => void;
  editUrlFor: (item: EditorItem) => string; createUrl: string; createLabel: string; readOnly: boolean;
  notice?: React.ReactNode; warningFor?: (item: EditorItem) => string | undefined;
}) {
  const [search, setSearch] = React.useState("");
  const query = search.trim().toLowerCase();
  const visible = items.filter((item) => itemMatches(item, query));
  const title = kind === "tool" ? "Tools" : "Skills";
  const plural = title.toLowerCase();
  return <>
    <SectionHead title={title} meta={meta}>
      <a className="agent-hub__btn agent-hub__btn--sm" href={createUrl} target="_blank" rel="noopener noreferrer"><Sparkles size={13} />{createLabel}</a>
      {!readOnly && <button type="button" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm" aria-haspopup="dialog" onClick={onAdd}><Plus size={13} />Add {plural}</button>}
    </SectionHead>
    {notice}
    {items.length > 6 && <div className="agent-ed__search"><Search size={14} aria-hidden="true" /><input className="agent-ed__input" value={search} placeholder={`Search linked ${plural}`} aria-label={`Search linked ${plural}`} onChange={(event) => setSearch(event.target.value)} /></div>}
    {visible.length ? <div className="agent-hub__card agent-ed__rows">{visible.map((item) => {
      const name = itemLabel(item);
      const on = isOn(item);
      const failed = item.status === "load_failed";
      const warning = warningFor?.(item);
      return <div className="agent-ed__row" key={item.id}>
        <span className="agent-hub__icon-tile agent-hub__icon-tile--sm"><SolidMaterialSymbol name={item.iconName?.trim() || (kind === "tool" ? "build" : "psychology")} size={16} aria-hidden="true" /></span>
        <div className="agent-ed__row-copy">
          <span className="agent-hub__row"><span className={kind === "tool" ? "agent-ed__mono-name" : "agent-ed__name"} title={name}>{name}</span>
            {resourceTypeLabel(item) && <span className="agent-hub__tag">{resourceTypeLabel(item)}</span>}
            {item.status && item.status !== "active" && <span className={`agent-hub__tag${failed ? " agent-ed__tag--error" : ""}`}>{failed ? "Failed to load" : String(item.status).replace(/_/g, " ")}</span>}
            {warning && <span className="agent-hub__tag agent-ed__tag--warn">{warning}</span>}</span>
          <span className={`agent-hub__hint agent-ed__clip${failed && item.lastLoadError ? " agent-ed__error" : ""}`} title={failed ? item.lastLoadError : item.description}>{(failed && item.lastLoadError) || item.description || "No description."}</span>
        </div>
        <span className="agent-hub__hint agent-ed__switch-label">{on ? onLabel : offLabel}</span>
        <EditorSwitch checked={on} label={switchLabel(name)} disabled={switchDisabled} onChange={(next) => onSwitch(item, next)} />
        <SolidDropdownMenu>
          <SolidDropdownMenuTrigger asChild><button type="button" className="agent-ed__icon-btn" aria-label={`More for ${name}`}><Ellipsis size={15} /></button></SolidDropdownMenuTrigger>
          <SolidDropdownMenuContent align="end" className="agent-hub agent-ed__menu">
            <SolidDropdownMenuItem onSelect={() => onView(item)}><Eye size={14} /> View</SolidDropdownMenuItem>
            {item.type !== "solidx" && !readOnly && <SolidDropdownMenuItem asChild><a href={editUrlFor(item)} target="_blank" rel="noopener noreferrer"><Pencil size={14} /> Edit</a></SolidDropdownMenuItem>}
            {!readOnly && <SolidDropdownMenuItem className="is-danger" onSelect={() => onRemove(item.id)}><Trash2 size={14} /> Remove</SolidDropdownMenuItem>}
          </SolidDropdownMenuContent>
        </SolidDropdownMenu>
      </div>;
    })}</div> : query || !linkedCount ? <EmptyState icon={kind === "tool" ? <Wrench size={20} /> : <Brain size={20} />} title={query ? `No linked ${plural} match "${search.trim()}"` : `No ${plural} yet`}
      action={!query && !readOnly && <button type="button" className="agent-hub__btn" aria-haspopup="dialog" onClick={onAdd}><Plus size={14} />Add {plural}</button>}>{query ? "Try another name." : kind === "tool" ? "Without tools the agent can only answer from its instructions." : "Skills teach the agent how to do a kind of task."}</EmptyState>
      : <SkeletonRows label={`Loading ${plural}`} count={linkedCount} />}
    {items.length > 0 && <p className="agent-hub__hint">{footnote}</p>}
  </>;
}

/** A checkbox that also shows "some of them". */
function GroupCheckbox({ checked, some, label, onChange }: { checked: boolean; some: boolean; label: string; onChange: () => void }) {
  const ref = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => { if (ref.current) ref.current.indeterminate = some && !checked; }, [some, checked]);
  return <input ref={ref} type="checkbox" checked={checked} aria-label={label} onChange={onChange} />;
}

/** Library picker used for tools, skills, roles and secrets. With `groupInfo`, rows sit under their group and a group can be picked as a whole. */
export function AddItemsDialog({ title, meta, noun, options, linkedIds, groupOf, groupInfo, mono = false, codeOf, verb = "Add", createUrl, onRefresh, onClose, onConfirm }: {
  title: string; meta: string; noun: string; options: EditorItem[]; linkedIds: number[]; groupOf: (item: EditorItem) => string; groupInfo?: (key: string) => PickerGroup; mono?: boolean;
  /** The identifier behind a readable name, such as a secret's key. Shown only when it differs from the name. */
  codeOf?: (item: EditorItem) => string; verb?: "Add" | "Link";
  createUrl?: string; onRefresh?: () => void; onClose: () => void; onConfirm: (ids: number[]) => void;
}) {
  const [search, setSearch] = React.useState("");
  const [group, setGroup] = React.useState("");
  const [picked, setPicked] = React.useState<number[]>([]);
  const typed = search.trim();
  const query = typed.toLowerCase();
  const available = options.filter((item) => !linkedIds.includes(item.id));
  const labelOf = (key: string) => groupInfo?.(key).label ?? key;
  const groups = Array.from(new Set(available.map(groupOf))).filter(Boolean)
    .sort((a, b) => Number(groupInfo?.(a).last ?? false) - Number(groupInfo?.(b).last ?? false) || labelOf(a).localeCompare(labelOf(b)));
  // Searching for a group by its name shows everything in it.
  const visible = available.filter((item) => (!group || groupOf(item) === group)
    && (itemMatches(item, query) || Boolean(groupInfo) && labelOf(groupOf(item)).toLowerCase().includes(query)));
  const allPicked = (items: EditorItem[]) => items.length > 0 && items.every((item) => picked.includes(item.id));
  const toggle = (id: number) => setPicked((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  const toggleAll = (items: EditorItem[]) => {
    const ids = items.map((item) => item.id);
    setPicked((current) => allPicked(items) ? current.filter((id) => !ids.includes(id)) : Array.from(new Set([...current, ...ids])));
  };
  const row = (item: EditorItem) => {
    const name = itemLabel(item);
    const code = codeOf?.(item) ?? "";
    // Many records repeat their name as the description.
    const description = item.description?.trim().toLowerCase() === name.toLowerCase() ? "" : item.description?.trim();
    const tag = groupInfo ? (item.status && item.status !== "active" ? toolStatusPresentation(item.status).label : "") : groupOf(item);
    return <label className={`agent-ed__library-item${picked.includes(item.id) ? " is-picked" : ""}`} key={item.id}>
      <input type="checkbox" checked={picked.includes(item.id)} onChange={() => toggle(item.id)} />
      {item.iconName && <span className="agent-hub__icon-tile agent-hub__icon-tile--sm"><SolidMaterialSymbol name={item.iconName} size={16} aria-hidden="true" /></span>}
      <span className="agent-ed__row-copy">
        <span className={mono || code === name ? "agent-ed__mono-name" : "agent-ed__name"}>{name}</span>
        {description && <span className="agent-hub__hint agent-ed__clip" title={description}>{description}</span>}
      </span>
      {code && code !== name && <span className="agent-hub__mono agent-ed__library-code" title={code}>{code}</span>}
      {tag && <span className="agent-hub__tag">{tag}</span>}
    </label>;
  };
  const groupSection = (key: string) => {
    const items = visible.filter((item) => groupOf(item) === key);
    if (!items.length) return null;
    const { label, iconName, description, tag } = groupInfo!(key);
    const inGroup = options.filter((item) => groupOf(item) === key);
    const added = inGroup.filter((item) => linkedIds.includes(item.id)).length;
    return <section className="agent-ed__library-card" key={key} aria-label={label}>
      <label className="agent-ed__library-group-head">
        <GroupCheckbox checked={allPicked(items)} some={items.some((item) => picked.includes(item.id))} label={`Select all ${noun}s shown in ${label}`} onChange={() => toggleAll(items)} />
        <span className="agent-hub__icon-tile agent-hub__icon-tile--sm"><SolidMaterialSymbol name={iconName ?? ""} size={16} aria-hidden="true" /></span>
        <span className="agent-ed__row-copy"><span className="agent-ed__name">{label}</span>{description && <span className="agent-hub__hint agent-ed__clip" title={description}>{description}</span>}</span>
        {tag && <span className="agent-hub__tag agent-ed__tag--warn">{tag}</span>}
        <span className="agent-hub__hint">{items.length + added < inGroup.length ? `${items.length} of ${inGroup.length}` : inGroup.length} {noun}{inGroup.length === 1 ? "" : "s"}{added > 0 && `, ${added} already added`}</span>
      </label>
      {items.map(row)}
    </section>;
  };
  const canCreate = Boolean(createUrl && typed) && !options.some((item) => itemLabel(item).toLowerCase() === query);
  const added = verb === "Link" ? "linked" : "added";
  const count = `${picked.length} ${noun}${picked.length === 1 ? "" : "s"}`;
  return <SolidDialog
    open onOpenChange={(open) => { if (!open) onClose(); }} showHeader={false} ariaLabel={title}
    className="agent-hub agent-ed__dialog"
    style={{ width: `min(${groups.length > 1 ? "56rem" : "40rem"}, 94vw)`, maxWidth: "94vw", padding: 0 }}
  >
    <SolidDialogBody className="agent-ed__dialog-body"><div className="agent-ed__library">
      <header className="agent-ed__library-head"><div><SolidDialogTitle className="agent-ed__h2">{title}</SolidDialogTitle><div className="agent-hub__meta">{meta}</div></div>
        <button type="button" className="agent-ed__icon-btn" aria-label="Close" onClick={onClose}><X size={15} /></button></header>
      <div className="agent-ed__library-main">
        {groups.length > 1 && <nav className="agent-ed__library-nav" aria-label={groupInfo ? "Tool groups" : "Categories"}><span className="agent-hub__label">{groupInfo ? "Tool groups" : "Categories"}</span>
          {["", ...groups].map((value) => <button type="button" key={value || "all"} aria-pressed={group === value} onClick={() => setGroup(value)}>
            {value ? labelOf(value) : `All ${noun}s`}<span>{value ? available.filter((item) => groupOf(item) === value).length : available.length}</span></button>)}
        </nav>}
        <div className="agent-ed__library-list">
          <div className="agent-hub__row">
            <div className="agent-ed__search agent-ed__search--grow"><Search size={14} aria-hidden="true" /><input className="agent-ed__input" autoFocus value={search} placeholder={`Search ${noun}s`} aria-label={`Search ${noun}s`} onChange={(event) => setSearch(event.target.value)} /></div>
            {visible.length > 0 &&
              <button type="button" className="agent-hub__btn agent-hub__btn--ghost agent-hub__btn--sm" onClick={() => toggleAll(visible)}>
                {allPicked(visible) ? "Clear" : `Select all ${visible.length}`}
              </button>}
            {onRefresh && <button type="button" className="agent-ed__icon-btn" aria-label={`Refresh ${noun}s`} title={`Refresh ${noun}s`} onClick={onRefresh}><RefreshCw size={14} /></button>}
          </div>
          <div className="agent-ed__library-items">
            {groupInfo ? groups.map(groupSection) : visible.length > 0 && <div className="agent-ed__library-card">{visible.map(row)}</div>}
            {!visible.length && !canCreate &&
              <p className="agent-ed__library-none">
                {query ? `No ${noun}s match "${typed}".` : options.length ? `Every ${noun} is already ${added}.` : `No ${noun}s yet.`}
              </p>}
            {canCreate && <a className="agent-ed__library-create" href={`${createUrl}?name=${encodeURIComponent(typed)}`} target="_blank" rel="noopener noreferrer"><Plus size={15} />Create a new {noun} "{typed}"<ExternalLink size={13} /></a>}
          </div>
        </div>
      </div>
      <footer className="agent-ed__library-foot">
        <span className="agent-hub__meta">
          <b>{picked.length ? `${count} selected` : `No ${noun}s selected`}</b>
          {linkedIds.length > 0 && ` · ${linkedIds.length} already ${added}`}
        </span>
        <span className="agent-hub__row"><button type="button" className="agent-hub__btn agent-hub__btn--ghost agent-hub__btn--sm" onClick={onClose}>Cancel</button>
          <button
            type="button" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm" disabled={!picked.length}
            onClick={() => { onConfirm(picked); onClose(); }}
          >
            {picked.length ? `${verb} ${count}` : `${verb} ${noun}s`}
          </button>
        </span>
      </footer>
    </div></SolidDialogBody>
  </SolidDialog>;
}

export function KnowledgePanel() {
  return <>
    <SectionHead title="Knowledge" meta="Documents the agent can search and cite." />
    <EmptyState icon={<Database size={20} />} title="Knowledge is not available yet">You cannot connect documents to an agent yet. Until then, put short facts in the instructions or a skill.</EmptyState>
    <div className="agent-hub__card" aria-disabled="true">
      <CardHead title="Search settings" sub="How the agent uses connected documents."><SoonTag /></CardHead>
      <div className="agent-ed__setting"><div className="agent-ed__row-copy"><span className="agent-ed__setting-title">When to search</span><span className="agent-hub__hint">Let the agent choose, or always look first.</span></div>
        <Segmented label="When to search" value={null} disabled options={["When the agent decides", "Before every answer"].map((option) => ({ value: option, label: option }))} /></div>
      <SettingRow label="Show citations" hint="Answers link to the passages they used." />
    </div>
  </>;
}

/** A setting from the design that has no backend yet: visible, never interactive. */
function SettingRow({ label, hint }: { label: string; hint: string }) {
  return <div className="agent-ed__setting"><div className="agent-ed__row-copy"><span className="agent-ed__setting-title">{label}</span><span className="agent-hub__hint">{hint}</span></div>
    <EditorSwitch checked={false} disabled label={label} /></div>;
}

export function MemoryPanel() {
  return <>
    <SectionHead title="Memory" meta="What the agent keeps between turns and between sessions." />
    <div className="agent-hub__card" aria-disabled="true">
      <CardHead title="What it remembers" sub="These settings cannot be changed yet."><SoonTag /></CardHead>
      <SettingRow label="Remember people" hint="Saves preferences each person states." />
      <SettingRow label="Learn on its own" hint="Also saves things it notices. People can see and delete them." />
      <SettingRow label="Keep long sessions going" hint="Compacts older context as the window fills. Originals stay recallable." />
    </div>
  </>;
}

export function AccessPanel({ roles, onAdd, onRemove, agentName }: { roles: EditorItem[]; onAdd: () => void; onRemove: (id: number) => void; agentName: string }) {
  return <>
    <SectionHead title="Access" meta={`Who can use ${agentName}. Applies to every channel.`} />
    <div className="agent-hub__card">
      <CardHead title="Roles" sub="Everyone in a role gets its access."><button type="button" className="agent-hub__btn agent-hub__btn--sm" aria-haspopup="dialog" onClick={onAdd}><Plus size={13} />Add role</button></CardHead>
      <div className="agent-ed__rows">{roles.length ? roles.map((role) => <div className="agent-ed__row" key={role.id}><span className="agent-hub__icon-tile agent-hub__icon-tile--sm"><Users size={14} /></span>
        <div className="agent-ed__row-copy"><span className="agent-ed__name">{itemLabel(role)}</span>{role.module?.displayName && <span className="agent-hub__hint">{role.module.displayName}</span>}</div>
        <span className="agent-hub__tag">Can use</span>
        {!isAdminRole(role) && <button type="button" className="agent-ed__icon-btn" aria-label={`Remove ${itemLabel(role)}`} title="Remove" onClick={() => onRemove(role.id)}><X size={14} /></button>}</div>)
        : <p className="agent-ed__row agent-hub__hint">No roles yet.</p>}</div>
    </div>
    <div className="agent-hub__card" aria-disabled="true">
      <CardHead title="More access options" sub="These settings cannot be changed yet."><SoonTag /></CardHead>
      <SettingRow label="Individual people" hint="Give one person access without a role." />
      <SettingRow label="Anyone can answer approvals" hint="Off: only the session owner and admins." />
    </div>
  </>;
}

export function SecretsPanel({ secrets, envNameOf, onAdd, onEditName, onRemove, error, manageUrl }: {
  secrets: EditorItem[]; envNameOf: (id: number) => string; onAdd: () => void; onEditName: (item: EditorItem) => void; onRemove: (id: number) => void; error?: string; manageUrl: string;
}) {
  return <>
    <SectionHead title="Secrets" meta="Workspace secrets this agent may use.">
      <button type="button" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm" aria-haspopup="dialog" onClick={onAdd}><Plus size={13} />Link secret</button></SectionHead>
    {secrets.length ? <div className="agent-hub__card agent-ed__rows">{secrets.map((secret) => { const label = String(secret.displayName ?? secret.name ?? secret.key ?? ""); const envName = envNameOf(secret.id) || label; return <div className="agent-ed__row" key={secret.id}>
      <span className="agent-hub__icon-tile agent-hub__icon-tile--sm"><KeyRound size={14} /></span>
      <div className="agent-ed__row-copy"><span className="agent-ed__mono-name">{envName}</span><span className="agent-hub__hint">From {label}</span></div>
      <button type="button" className="agent-ed__icon-btn" aria-label={`Edit environment variable name for ${label}`} title="Edit variable name" onClick={() => onEditName(secret)}><Pencil size={14} /></button>
      <button type="button" className="agent-ed__icon-btn" aria-label={`Unlink ${label}`} title="Unlink" onClick={() => onRemove(secret.id)}><X size={14} /></button></div>; })}
    </div> : <EmptyState icon={<KeyRound size={20} />} title="No secrets linked">Link one when a tool needs a key or password.</EmptyState>}
    {error && <span className="agent-ed__error" role="alert">{error}</span>}
    <div className="agent-ed__callout"><KeyRound size={14} aria-hidden="true" /><span>Values are never shown here. Add or rotate a value in <a href={manageUrl} target="_blank" rel="noopener noreferrer">Secrets</a>.</span></div>
  </>;
}

type Channel = { name: string; hint: string; icon: string; status?: string; live?: boolean; onOpen?: () => void };

export function ChannelsPanel({ agentName, active, webhookUrl, onOpenWebChat, onOpenWebhook }: { agentName: string; active: boolean; webhookUrl: string; onOpenWebChat: () => void; onOpenWebhook: () => void }) {
  const groups: { label: string; channels: Channel[] }[] = [
    { label: "Apps and web", channels: [
      { name: "Web chat widget", hint: "Launcher or inline chat on any site or app", icon: "chat", status: active ? "Live" : "Publish to use", live: active, onOpen: onOpenWebChat },
      { name: "Hosted page", hint: "A page of its own", icon: "language" },
    ] },
    { label: "Developers", channels: [
      { name: "Completion webhook", hint: "Sends a signed summary when a session ends", icon: "webhook", status: webhookUrl ? "Set" : "Set up", live: Boolean(webhookUrl), onOpen: onOpenWebhook },
      { name: "API and SDK", hint: "Start runs from your own code", icon: "code" },
      { name: "Webhook trigger", hint: "Signed inbound requests", icon: "bolt" },
      { name: "MCP server", hint: "Use from other AI clients", icon: "power" },
      { name: "Schedule", hint: "Run at set times", icon: "calendar_month" },
    ] },
    { label: "Messaging", channels: [
      { name: "Slack", hint: "Channels and DMs", icon: "tag" }, { name: "Microsoft Teams", hint: "Channels and chats", icon: "groups" }, { name: "WhatsApp", hint: "Business number", icon: "call" },
      { name: "Telegram", hint: "Bot", icon: "send" }, { name: "Email", hint: "An inbound address", icon: "mail" }, { name: "Mattermost", hint: "Channels", icon: "forum" },
    ] },
  ];
  return <>
    <SectionHead title="Channels" meta={`Where people and systems can reach ${agentName}. Every channel runs the same agent, version and access rules.`} />
    {groups.map((group) => <section className="agent-ed__channel-group" key={group.label} aria-label={group.label}><span className="agent-hub__label">{group.label}</span>
      <div className="agent-ed__channels">{group.channels.map((channel) => <button type="button" className="agent-hub__card agent-ed__channel" key={channel.name} disabled={!channel.onOpen} onClick={channel.onOpen}>
        <span className="agent-hub__icon-tile"><SolidMaterialSymbol name={channel.icon} size={18} aria-hidden="true" /></span>
        <span className="agent-ed__row-copy"><span className="agent-hub__row agent-ed__between"><span className="agent-ed__channel-name">{channel.name}</span>
          {channel.onOpen ? channel.live ? <span className="agent-hub__pill agent-hub__pill--ok">{channel.status}</span> : <span className="agent-ed__link">{channel.status}</span> : <span className="agent-hub__tag">Not yet</span>}</span>
          <span className="agent-hub__hint">{channel.hint}</span></span>
      </button>)}</div></section>)}
  </>;
}
