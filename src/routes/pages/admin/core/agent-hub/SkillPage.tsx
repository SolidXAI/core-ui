import React from "react";
import { useDispatch } from "react-redux";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Bold, ChevronLeft, ChevronRight, Code, Ellipsis, History, Italic, List, SlidersHorizontal, Trash2, X } from "lucide-react";
import { solidDelete, solidPatch, solidPost } from "../../../../../http/solidHttp";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { showToast } from "../../../../../redux/features/toastSlice";
import { SolidMaterialSymbol } from "../../../../../components/common/SolidMaterialSymbol";
import {
  SolidCodeEditor, SolidDropdownMenu, SolidDropdownMenuContent, SolidDropdownMenuItem, SolidDropdownMenuSeparator,
  SolidDropdownMenuTrigger, SolidIconPicker,
} from "../../../../../components/shad-cn-ui";
import { SolidAgentMarkdown } from "../../../../../components/core/solid-agent/SolidAgentMarkdown";
import { AgentHubModuleField, agentHubModuleFrom, agentHubModulePayload } from "../AgentHubModuleField";
import { AgentHubTagsField, agentHubTagsFrom, agentHubTagsPayload } from "../AgentHubTagsField";
import { AgentRegistryAuditPanel } from "../AgentRegistryAuditPanel";
import { errorMessage } from "../AgentToolActivationDialog";
import { AddItemsDialog, EditorField, type EditorItem } from "./AgentEditorParts";
import { agentEditorPath, agentProposalPath, agentStatusPresentation } from "./agentHubData";
import { EditorModal, EditorSelect, PageTopBar, RemovableIcon, Segmented, Spinner, useLeaveGuard, WorkingStatus } from "./EditorKit";
import {
  formatMarkdown, isBuiltInSkill, skillIdFromPath, skillPath, SKILLS_HUB_PATH, textSize, type MarkdownFormat, type SkillRecord,
} from "./skillsHubData";
import { ChatDock } from "./ChatDock";
import { OzzyDock, ozzyStartsOpen, OzzyToggle } from "./OzzyDock";
import { displayNameOf, displayNameToSave, nameFromTechnical } from "./displayName";
import { FRESH } from "./freshOnOpen";
import { agentsFromLinks, countLabel, recordFrom } from "./toolsHubData";
import { useDraftChat, useDraftScreenKey, useLaunchPrompt } from "./useDraftChat";
import "./agentHub.css";
import "./agentEditor.css";
import "./toolsHub.css";
import "./skillsHub.css";

const skillApi = createSolidEntityApi("agentSkillRegistry");
const agentSkillApi = createSolidEntityApi("agentSkill");
const agentApi = createSolidEntityApi("agentRegistry");
const AGENTS_QUERY = `offset=0&limit=1000&${["id", "name", "title", "description", "iconName", "status", "isBuiltin"].map((field, index) => `fields[${index}]=${field}`).join("&")}`;
const DETAIL_QUERY = "populate[0]=tags&populate[1]=module";
const FORMATS: { value: MarkdownFormat; label: string; icon: React.ReactNode }[] = [
  { value: "bold", label: "Bold", icon: <Bold size={14} /> },
  { value: "italic", label: "Italic", icon: <Italic size={14} /> },
  { value: "list", label: "List", icon: <List size={14} /> },
  { value: "code", label: "Code", icon: <Code size={14} /> },
];
const saveSkillSession = (id: number, sessionId: string) => solidPatch(`/agent-skill-registry/${id}`, { proposalSessionId: sessionId });

type FormState = ReturnType<typeof formFrom>;

function formFrom(skill?: SkillRecord) {
  return {
    name: skill?.name ?? "", displayName: skill?.displayName ?? "", description: skill?.description ?? "", iconName: skill?.iconName ?? "", body: skill?.body ?? "",
    type: skill?.type ?? "custom", module: agentHubModuleFrom(skill?.module), tags: agentHubTagsFrom(skill?.tags),
  };
}
const formKey = (form: FormState) => JSON.stringify([
  form.name, form.displayName, form.description, form.iconName, form.body, form.type, form.module?.id ?? null, form.tags.map((tag) => tag.id).sort(),
]);

/** Formats the selection in the editor and keeps it selected. */
function applyFormat(editor: any, format: MarkdownFormat) {
  const model = editor.getModel();
  let range = editor.getSelection();
  if (!model || !range) return;
  if (format === "list") {
    range = range.setStartPosition(range.startLineNumber, 1).setEndPosition(range.endLineNumber, model.getLineMaxColumn(range.endLineNumber));
  }
  const start = model.getOffsetAt(range.getStartPosition());
  const selected = model.getValueInRange(range, 0);
  const text = formatMarkdown(format, selected);
  editor.pushUndoStop();
  editor.executeEdits("skill-toolbar", [{ range, text, forceMoveMarkers: true }]);
  editor.pushUndoStop();
  // With nothing selected, typing continues between the new marks, or after the new list dash.
  const [from, to] = selected ? [start, start + text.length] : format === "list" ? [start + text.length, start + text.length] : [start + text.length / 2, start + text.length / 2];
  const [first, last] = [model.getPositionAt(from), model.getPositionAt(to)];
  editor.setSelection({ startLineNumber: first.lineNumber, startColumn: first.column, endLineNumber: last.lineNumber, endColumn: last.column });
  editor.focus();
}

/**
 * Skill page: the skill's text takes the page. Its details, Ozzy and the audit trail share one place beside it, one at a time. On `editor/new`
 * Ozzy (or the form) creates the skill. Each skill has its own conversation, so opening another one remounts the
 * page, except when `editor/new` moves to the skill it just created.
 */
export default function SkillPage() {
  const { id = "new" } = useParams<{ id: string }>();
  const [screenKey, handleDrafted] = useDraftScreenKey(id);
  return <SkillScreen key={screenKey} id={id} onDrafted={handleDrafted} />;
}

function SkillScreen({ id, onDrafted }: { id: string; onDrafted: (skillId: number) => void }) {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const isNew = id === "new";
  const skillId = isNew ? null : Number(id);
  const validId = isNew || (Number.isInteger(skillId) && (skillId as number) > 0);

  const detail = skillApi.useGetSolidEntityByIdQuery({ id: skillId, qs: DETAIL_QUERY }, { skip: !skillId || !validId, refetchOnMountOrArgChange: true });
  const skill = recordFrom(detail.currentData) as SkillRecord | undefined;
  const refetchSkill = React.useCallback(() => { if (skillId) void detail.refetch(); }, [skillId, detail.refetch]);
  const links = agentSkillApi.useGetSolidEntitiesQuery(
    `offset=0&limit=1000&filters[agentSkillRegistry][id][$eq]=${skillId}&populate[0]=agentRegistry`,
    { skip: !skillId || !validId, refetchOnMountOrArgChange: true });
  /** The chat can change the record and link it to agents. */
  const refetchAll = React.useCallback(() => {
    if (!skillId) return;
    void detail.refetch(); void links.refetch();
  }, [skillId, detail.refetch, links.refetch]);
  const agents = agentsFromLinks(links.currentData?.records);
  const liveAgents = agents.filter((agent) => agent.status === "active");
  const agentsKnown = isNew || (Boolean(links.currentData) && !links.isError);

  // Skills used by live agents keep the conversation they have: saving a skill moves those agents back to draft.
  const chat = useDraftChat({
    recordId: skillId, record: skill, fetchedAt: detail.fulfilledTimeStamp, refetch: refetchAll, idFromPath: skillIdFromPath, onDrafted,
    canSaveSession: Boolean(skill) && !isBuiltInSkill(skill!) && agentsKnown && !liveAgents.length, saveSession: saveSkillSession,
  });
  const { working } = chat;
  const initialPrompt = useLaunchPrompt(useLocation().state);
  const inputContext = React.useMemo(() => ({ mode: "skill-proposal", proposedSkillId: skillId }), [skillId]);

  // `saved` is the version the form started from. A newer one is taken over unless there are edits to lose.
  const [saved, setSaved] = React.useState(() => formFrom());
  const [form, setForm] = React.useState(() => formFrom());
  const set = (changes: Partial<FormState>) => setForm((current) => ({ ...current, ...changes }));
  const latest = skill ? formFrom(skill) : null;
  const latestKey = latest ? formKey(latest) : "";
  const dirty = formKey(form) !== formKey(saved);
  const outdated = Boolean(latest) && latestKey !== formKey(saved);
  const takeLatest = () => { if (latest) { setSaved(latest); setForm(latest); } };
  React.useEffect(() => { if (outdated && (!dirty || latestKey === formKey(form))) takeLatest(); }, [latestKey]);
  // The navigation that waits for an answer about unsaved changes.
  const [leave, setLeave] = React.useState<(() => void) | null>(null);
  useLeaveGuard(dirty, (run) => setLeave(() => run));

  const [view, setView] = React.useState<"edit" | "preview">("edit");
  const [panel, setPanel] = React.useState<"details" | "ozzy" | "audit" | null>(() => ozzyStartsOpen(isNew, Boolean(initialPrompt)) ? "ozzy" : null);
  const showPanel = (name: "details" | "ozzy" | "audit") => (open: boolean) => setPanel((current) => open ? name : current === name ? null : current);
  const [historyVersion, setHistoryVersion] = React.useState(0);
  const [busy, setBusy] = React.useState<"save" | "delete" | "link" | null>(null);
  const [creatingTag, setCreatingTag] = React.useState(false);
  const [showErrors, setShowErrors] = React.useState(false);
  const [confirm, setConfirm] = React.useState<"save" | "delete" | null>(null);
  const [addingToAgent, setAddingToAgent] = React.useState(false);
  const agentLibrary = agentApi.useGetSolidEntitiesQuery(AGENTS_QUERY, { skip: !addingToAgent, ...FRESH });
  const agentOptions = ((agentLibrary.data?.records ?? []) as EditorItem[])
    .filter((agent) => !agent.isBuiltin && (agent.status === "active" || agent.status === "draft"))
    .map((agent) => ({ ...agent, name: agent.title?.trim() || agent.name })).sort((a, b) => a.name!.localeCompare(b.name!));
  const editor = React.useRef<any>(null);

  const builtIn = Boolean(skill && isBuiltInSkill(skill));
  const loading = !isNew && !skill && !detail.isError;
  const readOnly = builtIn || loading || detail.isError || busy !== null;
  const blocked = readOnly || working || creatingTag || !agentsKnown;
  // Built-in skills can be renamed too: a display name changes nothing for agents.
  const renamesOnly = Boolean(skillId) && dirty && formKey({ ...form, displayName: saved.displayName }) === formKey(saved);
  const nameLocked = loading || detail.isError || busy !== null;
  const saveBlocked = renamesOnly ? nameLocked || working : blocked;
  const waitHint = working ? "Wait for Ozzy to finish" : undefined;
  const size = textSize(form.body);
  const errors = {
    name: form.name.trim() ? "" : "Give the skill a name.",
    description: form.description.trim() ? "" : "Say when to use this skill.",
    body: form.body.trim() ? "" : "Write the skill's instructions.",
    module: form.module ? "" : "Pick a module.",
  };
  const shownError = (key: keyof typeof errors) => showErrors ? errors[key] : "";

  const save = async () => {
    setBusy("save");
    try {
      // The API trims these too, so the form has to hold the same text after saving.
      const written = { ...form, name: form.name.trim(), displayName: displayNameToSave(form.displayName, form.name) ?? "", description: form.description.trim(), body: form.body.trim() };
      const payload = {
        name: written.name, displayName: written.displayName || null, description: written.description, body: written.body, type: written.type, iconName: written.iconName || null,
        ...agentHubTagsPayload(written.tags), ...agentHubModulePayload(written.module),
      };
      const savedId = skillId ?? recordFrom(await solidPost("/agent-skill-registry", payload))?.id;
      if (!savedId) throw new Error("The skill was saved but could not be opened. Open it from the Skills list.");
      if (skillId) await solidPatch(`/agent-skill-registry/${skillId}`, renamesOnly ? { displayName: payload.displayName } : payload);
      setSaved(written);
      setForm(written);
      setShowErrors(false);
      dispatch(skillApi.util.invalidateTags([{ type: "agentSkillRegistry", id: "LIST" }]));
      dispatch(showToast({ severity: "success", summary: "Skill saved", detail: `${displayNameOf(written)} was saved.` }));
      if (skillId) {
        refetchSkill();
        void links.refetch();
        setHistoryVersion((version) => version + 1);
      } else {
        onDrafted(savedId);
        navigate(skillPath(savedId), { replace: true, state: null });
      }
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Skill not saved", detail: errorMessage(error) }));
    } finally {
      setBusy(null);
    }
  };
  const requestSave = () => {
    const problems = renamesOnly ? [] : Object.values(errors).filter(Boolean);
    if (problems.length) {
      setShowErrors(true);
      if (errors.name || errors.module) setPanel("details");
      if (errors.body) { editor.current = null; setView("edit"); }
      dispatch(showToast({ severity: "error", summary: "Something is missing", detail: problems.join(" ") }));
    } else if (liveAgents.length && !renamesOnly) setConfirm("save");
    else void save();
  };
  const discard = () => setLeave(() => () => { setForm(outdated && latest ? latest : saved); if (outdated && latest) setSaved(latest); setShowErrors(false); });
  // Ctrl or Cmd + S saves, and never opens the browser's own dialog.
  const saveShortcut = React.useRef<() => void>(() => undefined);
  saveShortcut.current = () => { if (dirty && !saveBlocked && !confirm && !leave && !addingToAgent) requestSave(); };
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      saveShortcut.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const addToAgents = async (agentIds: number[]) => {
    if (!skillId || busy) return;
    setBusy("link");
    try {
      for (const agentId of agentIds) await solidPost("/agent-skill", { agentRegistryId: agentId, agentSkillRegistryId: skillId, alwaysInclude: true });
      dispatch(showToast({ severity: "success", summary: "Skill added", detail: `Added to ${countLabel(agentIds.length, "agent")}. Publish ${agentIds.length === 1 ? "it" : "them"} to use the skill.` }));
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Skill not added to every agent", detail: errorMessage(error) }));
    } finally {
      void links.refetch();
      setBusy(null);
    }
  };

  /** The API also removes the skill from its agents. */
  const deleteSkill = async () => {
    if (!skill || busy) return;
    setBusy("delete");
    try {
      await solidDelete(`/agent-skill-registry/${skill.id}`);
      dispatch(skillApi.util.invalidateTags([{ type: "agentSkillRegistry", id: "LIST" }]));
      dispatch(showToast({ severity: "success", summary: "Skill deleted", detail: `${displayNameOf(skill)} was deleted.` }));
      navigate(SKILLS_HUB_PATH, { replace: true, state: null });
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Skill not deleted", detail: errorMessage(error) }));
      setBusy(null);
    }
  };

  if (!validId) {
    return <main className="agent-hub agent-hub-page"><div className="agent-hub__empty" role="alert">This skill link is not valid. <Link to={SKILLS_HUB_PATH}>Back to skills</Link></div></main>;
  }

  const title = displayNameOf(form) || (loading ? "Loading…" : isNew ? "New skill" : "Skill");
  const agentNames = (list: typeof agents) => list.map((agent) => agent.title?.trim() || agent.name).join(", ");

  const goBack = () => { const run = () => navigate(SKILLS_HUB_PATH); if (dirty) setLeave(() => run); else run(); };
  const found = isNew || Boolean(skill);

  const details = <div className="skill-page__details">
    <section aria-label="Details">
      <div className="agent-ed__form">
        <div className="agent-ed__icon-picker">
          <RemovableIcon label="Remove icon" onRemove={!readOnly && form.iconName.trim() ? () => set({ iconName: "" }) : undefined}>
            <span className="agent-hub__icon-tile agent-hub__icon-tile--lg" aria-hidden="true">
              <SolidMaterialSymbol name={form.iconName.trim() || "menu_book"} size={22} />
            </span>
          </RemovableIcon>
          {!readOnly && <SolidIconPicker removable={false} dialogClassName="agent-hub agent-ed__modal agent-ed__icons" value={form.iconName} onChange={(iconName: string) => set({ iconName })} />}
        </div>
        <EditorField label="Display name" hint="What people see. Leave it empty to use the technical name.">
          <input
            className="agent-ed__input" value={form.displayName} disabled={nameLocked} placeholder={nameFromTechnical(form.name) || "Application Review"}
            onChange={(event) => set({ displayName: event.target.value })}
          />
        </EditorField>
        <EditorField label="Technical name" required hint="Agents and other skills use this." error={shownError("name")}>
          <input
            className="agent-ed__input agent-ed__input--mono" value={form.name} disabled={readOnly} placeholder="application_review"
            aria-invalid={Boolean(shownError("name"))} onChange={(event) => set({ name: event.target.value })}
          />
        </EditorField>
        {!builtIn && <EditorField label="Type">
          <EditorSelect
            label="Type" value={form.type} disabled={readOnly} onChange={(type) => set({ type })}
            options={[{ value: "custom", label: "Custom" }, { value: "thirdparty", label: "Third party" }]}
          />
        </EditorField>}
        <AgentHubModuleField
          native={false} className="agent-ed__field" required clearable={false} value={form.module} error={shownError("module")}
          onChange={(module) => set({ module })} disabled={readOnly}
        />
        <AgentHubTagsField value={form.tags} onChange={(tags) => set({ tags })} module={form.module} disabled={readOnly} onBusyChange={setCreatingTag} />
      </div>
    </section>
    {!isNew && <section aria-label="Used by">
      <h2 className="agent-hub__label">{agentsKnown ? `Used by ${countLabel(agents.length, "agent")}` : "Used by"}</h2>
      {links.isError ? <p className="agent-ed__error" role="alert">Agents could not be loaded. <button type="button" className="agent-ed__link" onClick={() => void links.refetch()}>Try again</button></p>
        : agents.map((agent) => {
          const status = agentStatusPresentation(agent.status);
          return <Link className="tool-studio__agent" key={agent.id} to={agent.status === "proposed" ? agentProposalPath(agent.id) : agentEditorPath(agent.id)}>
            <span className="agent-ed__clip">{agent.title?.trim() || agent.name}</span>
            <span className={`agent-hub__pill agent-hub__pill--${status.tone}`}>{status.label}</span>
          </Link>;
        })}
      {skill && <button
        type="button" className="agent-hub__btn agent-hub__btn--sm skill-page__add" aria-haspopup="dialog" aria-busy={busy === "link"}
        disabled={dirty || working || busy !== null || !agentsKnown} title={dirty ? "Save your changes first" : waitHint} onClick={() => setAddingToAgent(true)}
      >
        {busy === "link" && <Spinner />}Add to agents
      </button>}
    </section>}
  </div>;

  const text = <section className="agent-ed__body skill-page__main" aria-label="Skill">
      {detail.isError && <div className="agent-ed__callout is-err" role="alert">
        <span className="agent-ed__row-copy">This skill could not be loaded. It may have been deleted.</span><Link to={SKILLS_HUB_PATH}>Back to skills</Link>
      </div>}
      {outdated && dirty && <div className="agent-ed__callout is-warn" role="status">
        <span className="agent-ed__row-copy">This skill was changed while you were editing. Saving replaces the newer version.</span>
        <button type="button" className="agent-ed__link" onClick={takeLatest}>Use the newer version</button>
      </div>}
      {isNew && chat.turnEndedWithoutRecord && !working && <div className="agent-ed__callout is-warn" role="status">
        <span className="agent-ed__row-copy">Ozzy has not created the skill yet. Reply in the chat to answer its questions or ask it to create the skill.</span>
      </div>}
      <EditorField label="Description" required error={shownError("description")}>
        <textarea
          className="agent-ed__input" rows={2} value={form.description} disabled={readOnly} placeholder="When should an agent load this skill?"
          aria-invalid={Boolean(shownError("description"))} onChange={(event) => set({ description: event.target.value })}
        />
      </EditorField>
      <div className="agent-hub__card skill-page__text" data-invalid={Boolean(shownError("body"))}>
        <div className="skill-page__toolbar" role="toolbar" aria-label="Skill text">
          {!builtIn && FORMATS.map((format) => <button
            type="button" key={format.value} className="agent-ed__icon-btn" aria-label={format.label} title={format.label}
            disabled={readOnly || view === "preview"} onClick={() => { if (editor.current) applyFormat(editor.current, format.value); }}
          >
            {format.icon}
          </button>)}
          <Segmented
            label="View" value={view} onChange={(next) => { editor.current = null; setView(next); }}
            options={[{ value: "edit", label: "Write" }, { value: "preview", label: "Preview" }]}
          />
        </div>
        {view === "edit"
          ? <div className="skill-page__editor">
            <SolidCodeEditor
              className="skill-page__monaco" language="markdown" height="100%" fontSize={13} wordWrap="on" lineNumbers="off" value={form.body} readOnly={readOnly}
              onMount={(mounted) => { editor.current = mounted; mounted.updateOptions({ padding: { top: 16, bottom: 24 }, folding: false, glyphMargin: false, lineDecorationsWidth: 20, renderLineHighlight: "none", lineHeight: 22, hideCursorInOverviewRuler: true }); }}
              onChange={(value) => set({ body: value ?? "" })}
            />
          </div>
          : <div className="skill-page__preview" role="region" aria-label="Preview">
            {form.body.trim() ? <SolidAgentMarkdown text={form.body} /> : <p className="agent-hub__meta">Nothing to preview yet.</p>}
          </div>}
        <div className="agent-ed__prompt-foot agent-hub__hint"><span>Agents read this when they load the skill.</span><span>{countLabel(size.words, "word")}, about {countLabel(size.tokens, "token")}</span></div>
      </div>
      {shownError("body") && <span className="agent-ed__error" role="alert">{shownError("body")}</span>}
  </section>;

  return <main className="agent-editor agent-editor--agent agent-hub skill-page">
    <PageTopBar>
      <nav className="agent-proposal__crumbs" aria-label="Breadcrumb">
        <Link to={SKILLS_HUB_PATH}>Skills</Link><ChevronRight size={13} aria-hidden="true" /><b className="agent-ed__clip">{title}</b>
      </nav>
      {working && <WorkingStatus />}
    </PageTopBar>
    <div className="agent-ed__bar"><header className="agent-ed__top skill-page__top">
      <button type="button" className="agent-ed__icon-btn" aria-label="Back to skills" title="Back to skills" onClick={goBack}><ChevronLeft size={16} /></button>
      <button type="button" className="tool-studio__icon" aria-label="Change skill icon" title="Change skill icon" disabled={readOnly} onClick={() => setPanel("details")}><SolidMaterialSymbol name={form.iconName.trim() || "menu_book"} size={16} aria-hidden="true" /></button>
      <div className="agent-ed__identity"><h1 title={[title, form.name.trim()].filter(Boolean).join("\n")}>{title}</h1>
        {builtIn && <span className="agent-hub__tag" title="You can change its display name">Built-in, read only</span>}</div>
      <div className="agent-ed__actions">
        {/* What comes and goes is on the left, so Details, Ozzy and the menu never move. */}
        {dirty && !isNew && <><span className="agent-ed__saved agent-ed__unsaved" role="status">Unsaved changes</span>
          <button type="button" className="agent-hub__btn agent-hub__btn--ghost agent-hub__btn--sm agent-ed__appear" disabled={busy !== null} onClick={discard}>Discard</button></>}
        {(isNew || dirty || busy === "save") && <button
          type="button" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm agent-ed__appear" disabled={saveBlocked || !dirty}
          aria-busy={busy === "save"} title={waitHint ?? "Save (Ctrl or Cmd + S)"} onClick={requestSave}
        >
          {busy === "save" && <Spinner />}Save
        </button>}
        {found && <button
          type="button" className="agent-hub__btn agent-hub__btn--sm agent-ed__test" aria-pressed={panel === "details"}
          title={panel === "details" ? "Close the details" : "Name, module, tags and the agents that use it"} onClick={() => showPanel("details")(panel !== "details")}
        >
          <SlidersHorizontal size={13} aria-hidden="true" />Details
          {Boolean(shownError("name") || shownError("module")) && <span className="agent-ed__problem" role="img" aria-label="Needs attention" />}
        </button>}
        {found && !builtIn && <OzzyToggle open={panel === "ozzy"} working={working} onOpenChange={showPanel("ozzy")} />}
        {skill && <SolidDropdownMenu>
          <SolidDropdownMenuTrigger asChild>
            <button type="button" className="agent-ed__icon-btn" aria-label="More actions" title="More actions" disabled={busy !== null}><Ellipsis size={16} aria-hidden="true" /></button>
          </SolidDropdownMenuTrigger>
          <SolidDropdownMenuContent align="end" className="agent-hub agent-ed__menu">
            <SolidDropdownMenuItem onSelect={() => showPanel("audit")(panel !== "audit")}><History size={14} /> {panel === "audit" ? "Hide audit trail" : "Audit trail"}</SolidDropdownMenuItem>
            {!builtIn && <>
              <SolidDropdownMenuSeparator />
              <SolidDropdownMenuItem className="is-danger" disabled={blocked} onSelect={() => setConfirm("delete")}><Trash2 size={14} /> Delete skill</SolidDropdownMenuItem>
            </>}
          </SolidDropdownMenuContent>
        </SolidDropdownMenu>}
      </div>
    </header></div>

    <div className="agent-ed__work">
      <div className="agent-ed__main">
        {/* The same wrapper with and without a record, so the editor stays mounted when a new skill is created. */}
        <AgentRegistryAuditPanel
          modelSingularName="agentSkillRegistry" recordId={skillId ?? 0} refreshVersion={historyVersion} modelUserKey={skill?.name}
          open={panel === "audit" && Boolean(skill)} onOpenChange={showPanel("audit")}
        >
          {text}
        </AgentRegistryAuditPanel>
      </div>
      {found && <ChatDock label="Skill details" widthKey="solid-agent.skill-details.width" defaultWidth={360} visible={panel === "details"}>
        <header className="agent-ed__dock-head"><b>Details</b>
          <button type="button" className="agent-ed__icon-btn" aria-label="Close details" title="Close details" onClick={() => setPanel(null)}><X size={15} /></button></header>
        {details}
      </ChatDock>}
      {!builtIn && <OzzyDock open={panel === "ozzy"} onOpenChange={showPanel("ozzy")} chat={chat} inputContext={inputContext} initialPrompt={initialPrompt} failed={detail.isError} />}
    </div>

    {addingToAgent && skill && (agentLibrary.data || agentLibrary.isError) && <AddItemsDialog
      noun="agent" title={`Add ${displayNameOf(skill)} to agents`} options={agentOptions} linkedIds={agents.map((agent) => agent.id)}
      meta={agentLibrary.isError ? "Agents could not be loaded. Refresh to try again." : "Live agents go back to draft until you publish them again."}
      groupOf={(agent) => agentStatusPresentation(agent.status).label} onRefresh={() => void agentLibrary.refetch()}
      onClose={() => setAddingToAgent(false)} onConfirm={(ids) => void addToAgents(ids)}
    />}
    <EditorModal
      open={leave !== null} title="Discard your changes?" onClose={() => setLeave(null)}
      footer={<>
        <button type="button" className="agent-hub__btn agent-hub__btn--ghost" onClick={() => setLeave(null)}>Keep editing</button>
        <button type="button" className="agent-hub__btn agent-hub__btn--danger" onClick={() => { setLeave(null); leave?.(); }}>Discard changes</button>
      </>}
    >
      <p className="agent-ed__modal-text">{isNew ? "This new skill" : <b>{displayNameOf(saved)}</b>} has changes you have not saved.</p>
    </EditorModal>
    <EditorModal
      open={confirm === "save"} title="Save these changes?" onClose={() => setConfirm(null)}
      footer={<>
        <button type="button" className="agent-hub__btn agent-hub__btn--ghost" onClick={() => setConfirm(null)}>Cancel</button>
        <button type="button" className="agent-hub__btn agent-hub__btn--primary" onClick={() => { setConfirm(null); void save(); }}>Save</button>
      </>}
    >
      <p className="agent-ed__modal-text">Live agents that use this skill go back to draft until you publish them again: <b>{agentNames(liveAgents)}</b>.</p>
    </EditorModal>
    {skill && <EditorModal
      open={confirm === "delete"} title={`Delete ${displayNameOf(skill)}?`} onClose={() => { if (!busy) setConfirm(null); }}
      footer={<>
        <button type="button" className="agent-hub__btn agent-hub__btn--ghost" disabled={busy !== null} onClick={() => setConfirm(null)}>Cancel</button>
        <button type="button" className="agent-hub__btn agent-hub__btn--danger" disabled={busy !== null} aria-busy={busy === "delete"} onClick={() => void deleteSkill()}>
          {busy === "delete" && <Spinner />}{busy === "delete" ? "Deleting…" : "Delete skill"}
        </button>
      </>}
    >
      <p className="agent-ed__modal-text">This deletes the skill and its text. You cannot undo this.</p>
      {agents.length > 0 && <p className="agent-ed__modal-text">{countLabel(agents.length, "agent")} will lose this skill{liveAgents.length > 0 && ", and live ones go back to draft"}: <b>{agentNames(agents)}</b>.</p>}
    </EditorModal>}
  </main>;
}
