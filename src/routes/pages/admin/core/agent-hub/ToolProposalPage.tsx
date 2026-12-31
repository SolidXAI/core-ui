import React from "react";
import { createPortal } from "react-dom";
import { useDispatch } from "react-redux";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Bot, ChevronLeft, ChevronRight, Code, Ellipsis, History, KeyRound, Pencil, Play, Rocket, SlidersHorizontal, Trash2, TriangleAlert, X } from "lucide-react";
import { solidDelete, solidPatch, solidPost } from "../../../../../http/solidHttp";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { showToast } from "../../../../../redux/features/toastSlice";
import { SolidMaterialSymbol } from "../../../../../components/common/SolidMaterialSymbol";
import {
  SolidCodeEditor, SolidDropdownMenu, SolidDropdownMenuContent, SolidDropdownMenuItem, SolidDropdownMenuSeparator,
  SolidDropdownMenuTrigger, SolidIconPicker
} from "../../../../../components/shad-cn-ui";
import { AgentHubModuleField, agentHubModuleFrom, agentHubModulePayload } from "../AgentHubModuleField";
import { AgentHubTagsField, agentHubTagsFrom, agentHubTagsPayload } from "../AgentHubTagsField";
import { AgentRegistryAuditPanel } from "../AgentRegistryAuditPanel";
import { AgentToolActivationDialog, CheckStep, errorMessage, unwrapReport, type Report } from "../AgentToolActivationDialog";
import { agentEditorPath, agentProposalPath, agentStatusPresentation } from "./agentHubData";
import { EditorField } from "./AgentEditorParts";
import { CardHead, PageTopBar, EditorModal, EditorSelect, EditorTabs, EmptyState, RemovableIcon, Spinner, useLeaveGuard, WorkingStatus } from "./EditorKit";
import { displayNameOf, displayNameToSave, nameFromTechnical } from "./displayName";
import { OzzyDock, ozzyStartsOpen, OzzyToggle } from "./OzzyDock";
import { ToolGroupConfigurationDialog } from "./ToolGroupConfigurationDialog";
import {
  agentsFromLinks, BUILT_IN_GROUPS_QUERY, checksumOf, configurationFields, groupLabel, groupSetup, recordFrom, toolGroupPath, isBuiltInTool,
  toolIdFromProposalPath, toolProposalPath, TOOLS_HUB_PATH, toolDeleteSummary, toolStatusPresentation,
  type NamedRecord, type ToolGroupRecord, type ToolRecord,
} from "./toolsHubData";
import { useDraftChat, useDraftScreenKey, useLaunchPrompt } from "./useDraftChat";
import "../AgentToolRegistryEditorPage.css";
import "./agentHub.css";
import "./agentEditor.css";
import "./toolsHub.css";

const toolApi = createSolidEntityApi("agentToolRegistry");
const groupApi = createSolidEntityApi("agentToolGroup");
const categoryApi = createSolidEntityApi("agentToolCategory");
const agentToolApi = createSolidEntityApi("agentTool");
const DETAIL_QUERY = "populate[0]=toolGroup&populate[1]=tags&populate[2]=module";
const LIST_QUERY = "offset=0&limit=1000";
const NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const NEW_GROUP = "new";
const saveToolSession = (id: number, sessionId: string) => solidPatch(`/agent-tool-registry/${id}`, { proposalSessionId: sessionId });

type ProposedTool = ToolRecord & { sourceCode?: string; lastLoadError?: string | null; tags?: unknown; module?: unknown };
type FormState = ReturnType<typeof formFrom>;

function formFrom(tool?: ProposedTool, newToolGroupId?: number | null) {
  return {
    name: tool?.name ?? "", displayName: tool?.displayName ?? "", description: tool?.description ?? "", iconName: tool?.iconName ?? "", sourceCode: tool?.sourceCode ?? "", type: tool?.type ?? "custom",
    module: agentHubModuleFrom(tool?.module), tags: agentHubTagsFrom(tool?.tags),
    /** An existing group's id, or NEW_GROUP to create one named after the tool. */
    group: tool ? String(tool.toolGroup?.id ?? "") : String(newToolGroupId ?? NEW_GROUP), categoryId: "",
  };
}
const formKey = (form: FormState) => JSON.stringify([form.name, form.displayName, form.description, form.iconName, form.sourceCode, form.type, form.module?.id ?? null, form.tags.map((tag) => tag.id).sort(), form.group, form.categoryId]);

/**
 * Tool page: the tool's code and details across the page. Ozzy slides in beside them on request, and checks open in a drawer
 * below them. On `propose/new` Ozzy (or the form) creates the tool and its group. The conversation works like the proposed agent page: each tool has its own conversation, so opening another one remounts the page,
 * except when `propose/new` moves to the tool it just created.
 */
export default function ToolProposalPage() {
  const { id = "new" } = useParams<{ id: string }>();
  const [screenKey, handleDrafted] = useDraftScreenKey(id);
  return <ToolProposalScreen key={screenKey} id={id} onDrafted={handleDrafted} />;
}

/** Set when the editor is shown inside its group's page, which has the chat, the breadcrumb and the list of tools. */
export type ToolInGroup = {
  groupId: number;
  groupName: string;
  /** Where the page's header goes. It spans the page, above the chat. */
  headerSlot: HTMLElement | null;
  /** Moves to another tool of the group. Shown next to the tool's name. */
  switcher: React.ReactNode;
  /** Opens and closes the group's chat. */
  ozzyToggle: React.ReactNode;
  /** At most one panel is open: the chat makes room for the audit trail, and the other way round. */
  ozzyOpen: boolean;
  onCloseOzzy: () => void;
  /** Changes when the group page has loaded a newer version of the tool or the group. */
  version: string;
  working: boolean;
  /** The open tab. The group page keeps it, so it stays the same when switching tools. */
  tab: string;
  onTabChange: (tab: string) => void;
  onDirtyChange: (dirty: boolean) => void;
  /** The tool or its group's configuration was saved. `groupId` is 0 for a tool without a group. */
  onSaved: (tool?: { id: number; name: string; groupId: number }) => void;
  onDeleted: () => void;
  /** Goes back to the group. Asks first when there are changes to lose. */
  onClose: () => void;
};

/** A tool's code, details and checks: a page of its own with a chat, or part of its group's page with `inGroup`. */
export function ToolProposalScreen({ id, onDrafted, inGroup }: { id: string; onDrafted: (toolId: number) => void; inGroup?: ToolInGroup }) {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const isNew = id === "new";
  const toolId = isNew ? null : Number(id);
  const validId = isNew || (Number.isInteger(toolId) && (toolId as number) > 0);

  const initialPrompt = useLaunchPrompt(useLocation().state);
  const newToolGroupId = isNew ? inGroup?.groupId ?? null : null;

  const detail = toolApi.useGetSolidEntityByIdQuery({ id: toolId, qs: DETAIL_QUERY }, { skip: !toolId || !validId, refetchOnMountOrArgChange: true });
  const tool = recordFrom(detail.currentData) as ProposedTool | undefined;
  const refetchTool = React.useCallback(() => { if (toolId) void detail.refetch(); }, [toolId, detail.refetch]);

  const groups = groupApi.useGetSolidEntitiesQuery(LIST_QUERY, { refetchOnMountOrArgChange: true });
  // A tool in a group that came with SolidX would not be saved in the project's metadata, so those are not offered.
  const builtInGroups = groupApi.useGetSolidEntitiesQuery(BUILT_IN_GROUPS_QUERY, { refetchOnMountOrArgChange: true });
  const builtInGroupIds = new Set(((builtInGroups.data?.records ?? []) as NamedRecord[]).map((group) => group.id));
  const groupOptions = builtInGroups.data ? ((groups.data?.records ?? []) as ToolGroupRecord[]).filter((group) => !builtInGroupIds.has(group.id)) : [];
  const links = agentToolApi.useGetSolidEntitiesQuery(
    `offset=0&limit=1000&filters[agentToolRegistry][id][$eq]=${toolId}&populate[0]=agentRegistry`, { skip: !toolId || !validId, refetchOnMountOrArgChange: true });
  /** The chat can change the record and link it to agents. */
  const refetchAll = React.useCallback(() => {
    if (!toolId) return;
    void detail.refetch(); void links.refetch();
  }, [toolId, detail.refetch, links.refetch]);
  const agents = agentsFromLinks(links.currentData?.records);
  const liveAgents = agents.filter((agent) => agent.status === "active");
  const agentsKnown = isNew || (Boolean(links.currentData) && !links.isError);

  // Tools used by live agents keep the conversation they have: saving a tool moves those agents back to draft.
  const chat = useDraftChat({
    recordId: toolId, record: tool, fetchedAt: detail.fulfilledTimeStamp, refetch: refetchAll, idFromPath: toolIdFromProposalPath, onDrafted,
    canSaveSession: !inGroup && Boolean(tool) && !isBuiltInTool(tool!) && agentsKnown && !liveAgents.length, saveSession: saveToolSession,
  });

  const working = inGroup?.working ?? chat.working;
  const inputContext = React.useMemo(() => ({ mode: "tool-proposal", proposedToolId: toolId }), [toolId]);
  const loadedVersion = React.useRef(inGroup?.version);
  React.useEffect(() => {
    if (!inGroup || loadedVersion.current === inGroup.version) return;
    loadedVersion.current = inGroup.version;
    refetchTool();
  }, [inGroup?.version, refetchTool]);
  // In a group the chat belongs to the group's page. It may have linked this tool to an agent.
  const groupWasWorking = React.useRef(false);
  React.useEffect(() => {
    if (groupWasWorking.current && !inGroup?.working) refetchAll();
    groupWasWorking.current = Boolean(inGroup?.working);
  }, [inGroup?.working, refetchAll]);

  // `saved` is the version the form started from. A newer one is taken over unless there are edits to lose.
  const [saved, setSaved] = React.useState(() => formFrom(undefined, newToolGroupId));
  const [form, setForm] = React.useState(saved);
  const set = (changes: Partial<FormState>) => setForm((current) => ({ ...current, ...changes }));
  const latest = tool ? formFrom(tool) : null;
  const latestKey = latest ? formKey(latest) : "";
  const dirty = formKey(form) !== formKey(saved);
  const outdated = Boolean(latest) && latestKey !== formKey(saved);
  const takeLatest = () => { if (latest) { setSaved(latest); setForm(latest); } };
  React.useEffect(() => { if (outdated && (!dirty || latestKey === formKey(form))) takeLatest(); }, [latestKey]);
  // The navigation that waits for an answer about unsaved changes.
  const [leave, setLeave] = React.useState<(() => void) | null>(null);
  useLeaveGuard(dirty, (run) => setLeave(() => run));

  React.useEffect(() => { inGroup?.onDirtyChange(dirty); }, [dirty]);
  React.useEffect(() => () => inGroup?.onDirtyChange(false), []);

  const [ownTab, setOwnTab] = React.useState("code");
  const [pickedTab, setTab] = inGroup ? [inGroup.tab, inGroup.onTabChange] : [ownTab, setOwnTab];
  const [checksOpen, setChecksOpen] = React.useState(false);
  const [ozzyOpen, setOzzyOpen] = React.useState(() => !inGroup && ozzyStartsOpen(isNew, Boolean(initialPrompt)));
  const [auditOpen, setAuditOpen] = React.useState(false);
  const [auditVersion, setAuditVersion] = React.useState(0);
  React.useEffect(() => { if (inGroup?.ozzyOpen) setAuditOpen(false); }, [inGroup?.ozzyOpen]);
  const [saving, setSaving] = React.useState(false);
  const [configuring, setConfiguring] = React.useState(false);
  const [creatingTag, setCreatingTag] = React.useState(false);
  const [showErrors, setShowErrors] = React.useState(false);
  const [confirm, setConfirm] = React.useState<"save" | "publish" | "draft" | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  // The change from the menu that is running.
  const [changing, setChanging] = React.useState<"draft" | "delete" | null>(null);
  // From the click on Publish until the checks dialog opens.
  const [preparing, setPreparing] = React.useState(false);
  const [publishing, setPublishing] = React.useState<{ id: number; checksum: string; name: string } | null>(null);
  const [report, setReport] = React.useState<Report | null>(null);
  const [checking, setChecking] = React.useState(false);
  // A result only describes the code it ran on.
  const savedSource = React.useRef(tool?.sourceCode);
  savedSource.current = tool?.sourceCode;
  React.useEffect(() => { setReport(null); }, [tool?.sourceCode]);

  const builtIn = Boolean(tool && isBuiltInTool(tool));
  // Not every tool has every tab, and the tab can come from another tool of the group.
  const hasSecrets = !builtIn && !isNew;
  const tab = (pickedTab === "secrets" && !hasSecrets) || (pickedTab === "used" && isNew) ? "code" : pickedTab;
  const loading = !isNew && !tool && !detail.isError;
  const readOnly = builtIn || loading || detail.isError || saving || preparing || changing !== null;
  const status = toolStatusPresentation(tool?.status, tool?.type);
  const createsGroup = form.group === NEW_GROUP;
  const categories = categoryApi.useGetSolidEntitiesQuery(LIST_QUERY, { skip: !createsGroup, refetchOnMountOrArgChange: true });
  // The tool's own group is the fresher copy: it is loaded again while Ozzy works.
  const chosenGroup = (String(tool?.toolGroup?.id ?? "") === form.group ? tool?.toolGroup : null) ?? groupOptions.find((group) => String(group.id) === form.group);
  /** The group the tool is in now, not one that is only picked in the form. */
  const crumbGroup = tool?.toolGroup;
  const needsSetup = Boolean(chosenGroup) && groupSetup(chosenGroup!) === "needs-setup";
  const settings = chosenGroup ? configurationFields(chosenGroup) : [];
  const secrets = report?.config.requiredSecrets ?? [];
  const errors = {
    name: !form.name.trim() ? "Give the tool a name." : !NAME_PATTERN.test(form.name.trim()) ? "Use letters, numbers and underscores, and do not start with a number." : "",
    description: form.description.trim() ? "" : "Say what the tool does. Agents read this to decide when to use it.",
    sourceCode: form.sourceCode.trim() ? "" : "Add the tool's code.",
    category: createsGroup && !form.categoryId ? "Pick a category for the new group." : "",
  };
  const shownError = (key: keyof typeof errors) => showErrors ? errors[key] : "";

  // Built-in tools can be renamed too: a display name changes nothing for agents.
  const renamesOnly = Boolean(toolId) && dirty && formKey({ ...form, displayName: saved.displayName }) === formKey(saved);
  const nameLocked = loading || detail.isError || saving || preparing || changing !== null;
  const saveBlocked = renamesOnly ? nameLocked || working : readOnly || working || creatingTag || !agentsKnown;

  const save = async (): Promise<ProposedTool | null> => {
    const problems = renamesOnly ? [] : Object.values(errors).filter(Boolean);
    if (problems.length) {
      setShowErrors(true);
      setTab(errors.sourceCode ? "code" : "details");
      dispatch(showToast({ severity: "error", summary: "Something is missing", detail: problems.join(" ") }));
      return null;
    }
    setSaving(true);
    try {
      const name = form.name.trim();
      const displayName = displayNameToSave(form.displayName, name);
      const label = displayNameOf({ name, displayName });
      const description = form.description.trim();
      // The API trims it too. Publishing compares checksums, so both sides need the same text.
      const sourceCode = form.sourceCode.trim();
      let groupId = Number(form.group);
      if (createsGroup) {
        groupId = recordFrom(await solidPost("/agent-tool-group", {
          name, title: label, description, iconName: form.iconName || null, categoriesIds: [Number(form.categoryId)], categoriesCommand: "set",
          ...(form.module ? agentHubModulePayload(form.module) : { moduleUserKey: "solid-core" }),
        }))?.id;
        if (!groupId) throw new Error("The group could not be created.");
        // Keep it, so trying again after a failure below does not create a second group.
        set({ group: String(groupId), categoryId: "" });
        void groups.refetch();
      }
      const payload = {
        name, displayName, description, iconName: form.iconName || null, sourceCode, type: form.type, ...(groupId && { toolGroupId: groupId }),
        ...agentHubTagsPayload(form.tags), ...(form.module ? agentHubModulePayload(form.module) : isNew ? { moduleUserKey: "solid-core" } : {}),
      };
      const savedId = toolId ?? recordFrom(await solidPost("/agent-tool-registry", { ...payload, status: "inactive" }))?.id;
      if (!savedId) throw new Error("The tool was saved but could not be opened. Open it from the Tools list.");
      if (toolId) await solidPatch(`/agent-tool-registry/${toolId}`, renamesOnly ? { displayName } : payload);
      const written = { ...form, name, displayName: displayName ?? "", description, sourceCode, group: groupId ? String(groupId) : "", categoryId: "" };
      setSaved(written);
      setForm(written);
      setShowErrors(false);
      setAuditVersion((version) => version + 1);
      dispatch(toolApi.util.invalidateTags([{ type: "agentToolRegistry", id: "LIST" }]));
      dispatch(showToast({ severity: "success", summary: "Tool saved", detail: `${label} was saved.` }));
      if (toolId) { refetchTool(); void links.refetch(); }
      if (inGroup) inGroup.onSaved({ id: savedId, name, groupId });
      else if (!toolId) { onDrafted(savedId); navigate(toolProposalPath(savedId), { replace: true, state: null }); }
      return { ...tool, id: savedId, name, displayName, sourceCode };
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Tool not saved", detail: errorMessage(error) }));
      return null;
    } finally {
      setSaving(false);
    }
  };

  // Publishing runs the configuration and initialization checks on the saved code, then turns the tool on.
  const publish = async () => {
    setPreparing(true);
    try {
      const target = dirty || isNew ? await save() : tool;
      if (!target) return;
      // The API retries a tool that failed to load only once it is a draft again.
      if (target.status === "load_failed") await solidPatch(`/agent-tool-registry/${target.id}`, { status: "inactive" });
      setPublishing({ id: target.id, checksum: await checksumOf(target.sourceCode ?? ""), name: displayNameOf(target) });
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Tool not published", detail: errorMessage(error) }));
    } finally {
      setPreparing(false);
    }
  };
  const requestSave = () => liveAgents.length && !renamesOnly ? setConfirm("save") : void save();
  const requestPublish = () => {
    if (needsSetup) {
      dispatch(showToast({ severity: "warn", summary: "Configuration needed", detail: `Fill in the configuration of ${groupLabel(chosenGroup!)} before publishing.` }));
      setConfiguring(true);
      return;
    }
    if (liveAgents.length) setConfirm("publish"); else void publish();
  };

  // Ctrl or Cmd + S saves, and never opens the browser's own dialog.
  const saveShortcut = React.useRef<() => void>(() => undefined);
  saveShortcut.current = () => { if (dirty && !saveBlocked && !confirm && !leave && !publishing && !configuring) requestSave(); };
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      saveShortcut.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  /** Changes only the status, so edits that are not saved stay in the form. */
  const moveToDraft = async () => {
    if (!tool || changing) return;
    setChanging("draft");
    try {
      await solidPatch(`/agent-tool-registry/${tool.id}`, { status: "inactive" });
      dispatch(toolApi.util.invalidateTags([{ type: "agentToolRegistry", id: "LIST" }]));
      dispatch(showToast({ severity: "success", summary: "Tool moved to draft", detail: "Publish it to make it available again." }));
      refetchTool();
      setAuditVersion((version) => version + 1);
      void links.refetch();
      inGroup?.onSaved();
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Tool not moved to draft", detail: errorMessage(error) }));
    } finally {
      setChanging(null);
    }
  };
  /** The API also removes the tool from its agents. */
  const deleteTool = async () => {
    if (!tool || changing) return;
    setChanging("delete");
    try {
      await solidDelete(`/agent-tool-registry/${tool.id}`);
      dispatch(toolApi.util.invalidateTags([{ type: "agentToolRegistry", id: "LIST" }]));
      dispatch(showToast({ severity: "success", summary: "Tool deleted", detail: `${displayNameOf(tool)} was deleted.` }));
      if (inGroup) inGroup.onDeleted();
      else navigate(tool.toolGroup ? toolGroupPath(tool.toolGroup.id) : TOOLS_HUB_PATH, { replace: true, state: null });
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Tool not deleted", detail: errorMessage(error) }));
      setChanging(null);
    }
  };

  const runChecks = async () => {
    if (!tool) return;
    const source = tool.sourceCode;
    setChecking(true);
    setReport(null);
    let result: Report;
    try {
      result = unwrapReport(await solidPost(`/agent-tool-registry/${tool.id}/check`, { checksum: await checksumOf(source ?? ""), phase: "init" }, { timeout: 60000 }));
    } catch (error) {
      result = { config: { status: "failed", message: errorMessage(error) }, init: { status: "skipped", message: "Configuration must pass first." } };
    }
    if (savedSource.current === source) setReport(result);
    setChecking(false);
  };

  if (!validId) {
    return <main className="agent-hub agent-hub-page"><div className="agent-hub__empty" role="alert">This tool link is not valid. <Link to={TOOLS_HUB_PATH}>Back to tool groups</Link></div></main>;
  }

  const blocked = readOnly || working || creatingTag || !agentsKnown;
  const waitHint = working ? "Wait for Ozzy to finish" : undefined;
  const checksHint = isNew ? "Save the tool first." : dirty ? "Save your changes first. Checks run on the saved code." : "Runs the tool's own configuration and initialization checks. Nothing is published.";
  const checksBlocked = loading || detail.isError || checking || saving || preparing || working;
  // Opens the drawer either way: when the checks cannot run yet, it says why.
  const openChecks = () => { setChecksOpen(true); if (tool && !dirty) void runChecks(); };
  const checksButton = <button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={checksBlocked} aria-busy={checking} title={waitHint}
    onClick={openChecks}>{checking ? <Spinner /> : <Play size={13} aria-hidden="true" />}{checking ? "Checking…" : "Run checks"}</button>;

  const title = displayNameOf(form) || (loading ? "Loading…" : detail.isError ? "Tool" : "New tool");
  const goBack = () => {
    if (inGroup) { inGroup.onClose(); return; }
    const leaveTo = () => navigate(tool?.toolGroup ? toolGroupPath(tool.toolGroup.id) : TOOLS_HUB_PATH);
    if (dirty) setLeave(() => leaveTo); else leaveTo();
  };
  const backLabel = `Back to ${inGroup?.groupName ?? (tool?.toolGroup ? groupLabel(tool.toolGroup) : "tool groups")}`;
  const discard = () => setLeave(() => () => { setForm(saved); setShowErrors(false); });
  const busyPublishing = preparing || Boolean(publishing);
  const canPublish = !builtIn && !loading && !detail.isError && (busyPublishing || (tool?.status === "active" ? dirty && !renamesOnly : !isNew || dirty));
  const showAudit = (open: boolean) => {
    setAuditOpen(open);
    if (open) { inGroup?.onCloseOzzy(); setOzzyOpen(false); }
  };
  const header = <header className="agent-ed__top">
    <button type="button" className="agent-ed__icon-btn" aria-label={backLabel} title={backLabel} onClick={goBack}><ChevronLeft size={16} /></button>
    <button type="button" className="tool-studio__icon" aria-label="Change tool icon" title="Change tool icon" disabled={readOnly} onClick={() => setTab("details")}><SolidMaterialSymbol name={form.iconName.trim() || "build"} size={16} aria-hidden="true" /></button>
    <div className="agent-ed__identity">
      <h1 title={[title, form.name.trim(), form.description.trim()].filter(Boolean).join("\n")}>{title}</h1>
      {inGroup?.switcher}
      {!isNew && !loading && !detail.isError && !builtIn && <span className={`agent-hub__pill${status.pill}`}>{status.label}</span>}
      {builtIn && <span className="agent-hub__tag" title="You can change its display name">Built-in, read only</span>}
    </div>
    <EditorTabs label="Tool sections" value={tab} onChange={setTab} tabs={[
      { value: "code", label: "Code", icon: <Code size={14} />, problem: Boolean(shownError("sourceCode")) },
      { value: "details", label: "Details", icon: <SlidersHorizontal size={14} />, problem: (["name", "description", "category"] as const).some((key) => shownError(key)) },
      ...(!hasSecrets ? [] : [{ value: "secrets", label: "Secrets", icon: <KeyRound size={14} />, count: secrets.length || undefined, problem: Boolean(report?.config.missingSecrets?.length) }]),
      ...(isNew ? [] : [{ value: "used", label: "Used by", icon: <Bot size={14} />, count: agents.length || undefined }]),
    ]} />
    <div className="agent-ed__actions">
      {/* What comes and goes is on the left, so Ozzy and the menu never move. */}
      {dirty && !isNew && <><span className="agent-ed__saved agent-ed__unsaved" role="status">Unsaved changes</span>
        <button type="button" className="agent-hub__btn agent-hub__btn--ghost agent-hub__btn--sm agent-ed__appear" disabled={saving || busyPublishing} onClick={discard}>Discard</button></>}
      {isNew && inGroup &&
        <button type="button" className="agent-hub__btn agent-hub__btn--ghost agent-hub__btn--sm" disabled={saving || busyPublishing} onClick={inGroup.onClose}>Cancel</button>}
      {(isNew || dirty || (saving && !preparing)) &&
        <button
          type="button" className={`agent-hub__btn agent-hub__btn--sm agent-ed__appear${canPublish && isNew ? "" : " agent-hub__btn--primary"}`} disabled={saveBlocked || !dirty} aria-busy={saving && !preparing}
          title={waitHint ?? "Save (Ctrl or Cmd + S)"} onClick={requestSave}
        >
          {saving && !preparing && <Spinner />}
          {builtIn || tool?.status === "active" ? "Save" : "Save draft"}
        </button>}
      {canPublish &&
        <button
          type="button" className={`agent-hub__btn agent-hub__btn--sm agent-ed__appear${dirty && !isNew ? "" : " agent-hub__btn--primary"}`}
          disabled={blocked || Boolean(publishing)} aria-busy={busyPublishing} title={waitHint ?? "Check the tool and make it available to agents"} onClick={requestPublish}
        >
          {busyPublishing ? <Spinner /> : <Rocket size={13} aria-hidden="true" />}
          {busyPublishing ? "Publishing…" : "Publish"}
        </button>}
      {inGroup ? inGroup.ozzyToggle : !builtIn && !loading && !detail.isError && <OzzyToggle open={ozzyOpen} working={working} onOpenChange={(open) => { setOzzyOpen(open); if (open) setAuditOpen(false); }} />}
      {tool && <SolidDropdownMenu>
        <SolidDropdownMenuTrigger asChild>
          <button
            type="button" className="agent-ed__icon-btn" aria-label="More actions" title={waitHint ?? "More actions"}
            disabled={working || Boolean(publishing)} aria-busy={changing !== null}
          >
            {changing ? <Spinner /> : <Ellipsis size={16} aria-hidden="true" />}
          </button>
        </SolidDropdownMenuTrigger>
        <SolidDropdownMenuContent align="end" className="agent-hub agent-ed__menu">
          {!builtIn && <SolidDropdownMenuItem disabled={checksBlocked} onSelect={openChecks}><Play size={14} /> {checking ? "Checking…" : "Run checks"}</SolidDropdownMenuItem>}
          <SolidDropdownMenuItem onSelect={() => showAudit(!auditOpen)}><History size={14} /> {auditOpen ? "Hide audit trail" : "Audit trail"}</SolidDropdownMenuItem>
          {!builtIn && tool.status !== "inactive" &&
            <SolidDropdownMenuItem disabled={blocked} onSelect={() => liveAgents.length ? setConfirm("draft") : void moveToDraft()}>
              <Pencil size={14} /> Move to draft
            </SolidDropdownMenuItem>}
          {!builtIn && <>
            <SolidDropdownMenuSeparator />
            <SolidDropdownMenuItem className="is-danger" disabled={blocked} onSelect={() => setConfirmDelete(true)}><Trash2 size={14} /> Delete tool</SolidDropdownMenuItem>
          </>}
        </SolidDropdownMenuContent>
      </SolidDropdownMenu>}
    </div>
  </header>;
  const deleteSummary = toolDeleteSummary(tool ? [tool] : [], agents);
  const body = <section className="tool-studio__view" aria-label="Tool">
        {detail.isError && <div className="agent-ed__callout is-err tool-studio__notice" role="alert"><span className="agent-ed__row-copy">This tool could not be loaded. It may have been deleted.</span><Link to={TOOLS_HUB_PATH}>Back to tool groups</Link></div>}
        {tool?.status === "load_failed" && <div className="agent-ed__callout is-err tool-studio__notice" role="alert"><span className="agent-ed__row-copy">{tool.lastLoadError || "Agent Hub could not load this tool."}</span></div>}
        {outdated && dirty && <div className="agent-ed__callout is-warn tool-studio__notice" role="status"><span className="agent-ed__row-copy">This tool was changed while you were editing. Saving replaces the newer version.</span>
          <button type="button" className="agent-ed__link" onClick={takeLatest}>Use the newer version</button></div>}
        {isNew && chat.turnEndedWithoutRecord && !working && <div className="agent-ed__callout is-warn tool-studio__notice" role="status"><span className="agent-ed__row-copy">Ozzy has not created the tool yet. Reply in the chat to answer its questions or ask it to create the tool.</span></div>}

        {needsSetup && !working && <div className="tool-studio__setup" role="status"><TriangleAlert size={14} aria-hidden="true" /><span className="agent-ed__row-copy">{groupLabel(chosenGroup!)} needs setup before you can publish this tool.</span>
          <button type="button" className="agent-ed__link" aria-haspopup="dialog" onClick={() => setConfiguring(true)}>Configuration</button></div>}

        {tab === "code" && <div className="tool-studio__editor"><SolidCodeEditor className="tool-studio__monaco" language="python" height="100%" fontSize={13} value={form.sourceCode} readOnly={readOnly}
          onMount={(editor) => editor.updateOptions({ padding: { top: 16, bottom: 24 }, hideCursorInOverviewRuler: true })} onChange={(value) => set({ sourceCode: value ?? "" })} /></div>}
        {tab === "secrets" && <div className="agent-ed__body tool-studio__pane">{secrets.length ? <><p className="agent-hub__meta">Secrets this tool asks for. Add their values in Secrets, using the same key.</p>
            <div className="agent-hub__card agent-ed__rows">{secrets.map((name) => {
              const missing = report?.config.missingSecrets?.includes(name);
              return <div className="agent-ed__row agent-ed__row--tight" key={name}><KeyRound size={14} aria-hidden="true" /><span className="agent-ed__row-copy agent-hub__mono">{name}</span>
                <span className={`agent-hub__pill${missing ? " agent-ed__pill--error" : " agent-hub__pill--ok"}`}>{missing ? "Missing" : "Available"}</span></div>;
            })}</div></>
          : report?.config.status === "passed" ? <EmptyState icon={<KeyRound size={20} />} title="No secrets needed">This tool does not ask for any secrets.</EmptyState>
          : <EmptyState icon={<KeyRound size={20} />} title={report ? "The check did not pass" : "See which secrets it needs"} action={checksButton}>{report ? report.config.message : checksHint}</EmptyState>}</div>}
        {tab === "details" && <div className="agent-ed__body tool-studio__pane">
          <section className="agent-hub__card" aria-label="Profile">
            <CardHead title="Profile" sub="What people see, and what agents read to decide when to use the tool." />
            <div className="agent-ed__form">
              <div className="agent-ed__icon-picker">
                <RemovableIcon label="Remove icon" onRemove={!readOnly && form.iconName.trim() ? () => set({ iconName: "" }) : undefined}>
                  <span className="agent-hub__icon-tile agent-hub__icon-tile--lg" aria-hidden="true">
                    <SolidMaterialSymbol name={form.iconName.trim() || "build"} size={22} />
                  </span>
                </RemovableIcon>
                {!readOnly && <SolidIconPicker removable={false} dialogClassName="agent-hub agent-ed__modal agent-ed__icons" value={form.iconName} onChange={(iconName: string) => set({ iconName })} />}</div>
              <div className="agent-ed__grid">
                <EditorField label="Display name" hint="What people see. Leave it empty to use the technical name.">
                  <input
                    className="agent-ed__input" value={form.displayName} disabled={nameLocked} placeholder={nameFromTechnical(form.name) || "Search Issues"}
                    onChange={(event) => set({ displayName: event.target.value })}
                  />
                </EditorField>
                <EditorField label="Technical name" required hint="Must match the tool's function name in the code." error={shownError("name")}><input className="agent-ed__input agent-ed__input--mono" value={form.name} disabled={readOnly} aria-invalid={Boolean(shownError("name"))} onChange={(event) => set({ name: event.target.value })} /></EditorField>
              </div>
              <EditorField label="Description" required hint="Agents read this to decide when to use the tool." error={shownError("description")}><textarea className="agent-ed__input" rows={3} value={form.description} disabled={readOnly} aria-invalid={Boolean(shownError("description"))} onChange={(event) => set({ description: event.target.value })} /></EditorField>
            </div>
          </section>
          <section className="agent-hub__card" aria-label="Organization">
            <CardHead title="Organization" sub="Where the tool belongs and how it is found." />
            <div className="agent-ed__form">
              {/* Inside its group's page the group is known, and shown in the breadcrumb. */}
              {!inGroup && <EditorField label="Group" required={isNew} hint={createsGroup ? "A new group with the same name as the tool." : "Tools in a group share its configuration."}>
                <EditorSelect label="Group" value={String(form.group)} disabled={readOnly} onChange={(group) => set({ group, categoryId: "" })} options={[
                  ...(saved.group ? [] : [{ value: "", label: "No group yet" }]),
                  ...(builtIn ? [] : [{ value: NEW_GROUP, label: "New group for this tool" }]),
                  ...(chosenGroup && !groupOptions.some((group) => group.id === chosenGroup.id) ? [chosenGroup, ...groupOptions] : groupOptions).map((group) => ({ value: String(group.id), label: groupLabel(group) })),
                ]} /></EditorField>}
              {createsGroup && <EditorField label="Category of the new group" required error={shownError("category")}>
                <EditorSelect label="Category of the new group" value={String(form.categoryId)} disabled={readOnly} invalid={Boolean(shownError("category"))} onChange={(categoryId) => set({ categoryId })}
                  options={[{ value: "", label: "Pick a category" }, ...((categories.data?.records ?? []) as NamedRecord[]).map((category) => ({ value: String(category.id), label: category.name ?? "" }))]} /></EditorField>}
              {!inGroup && chosenGroup && settings.length > 0 && <div className="agent-ed__field"><div className="agent-hub__row agent-ed__between"><span className="agent-ed__label">Group configuration</span>
                <button type="button" className="agent-hub__btn agent-hub__btn--sm" aria-haspopup="dialog" onClick={() => setConfiguring(true)}>Configuration</button></div>
                <div className="tool-studio__settings">{settings.map((field) => <span className="agent-hub__chip" key={field.name} title={field.description}>{field.displayName || field.name}{field.required && <span className="agent-hub__tag">Required</span>}</span>)}</div></div>}
              <div className="agent-ed__grid">
                {!builtIn && <EditorField label="Type"><EditorSelect label="Type" value={form.type} disabled={readOnly} onChange={(type) => set({ type })}
                  options={[{ value: "custom", label: "Custom" }, { value: "thirdparty", label: "Third party" }]} /></EditorField>}
                <AgentHubModuleField native={false} className="agent-ed__field" value={form.module} onChange={(module) => set({ module })} disabled={readOnly} />
              </div>
              {isNew && !form.module && <p className="agent-hub__hint">Without a module the tool is saved in Solid Core.</p>}
              <AgentHubTagsField value={form.tags} onChange={(tags) => set({ tags })} module={form.module} disabled={readOnly} onBusyChange={setCreatingTag} />
            </div>
          </section>
        </div>}
        {tab === "used" && <div className="agent-ed__body tool-studio__pane">{links.isError ? <p className="agent-ed__error" role="alert">Agents could not be loaded.</p>
          : !agentsKnown ? <p className="agent-hub__meta" role="status">Loading…</p>
          : agents.length ? <div className="agent-hub__card tool-group__rows">{agents.map((agent) => <Link className="tool-group__row" key={agent.id} to={agent.status === "proposed" ? agentProposalPath(agent.id) : agentEditorPath(agent.id)}>
            <span className="agent-ed__row-copy">{agent.title?.trim() || agent.name}</span><span className={`agent-hub__pill agent-hub__pill--${agentStatusPresentation(agent.status).tone}`}>{agentStatusPresentation(agent.status).label}</span><ChevronRight size={14} aria-hidden="true" /></Link>)}</div>
          : <EmptyState icon={<Bot size={20} />} title="Not used yet">Add this tool to an agent from the agent's Tools tab.</EmptyState>}</div>}

        {checksOpen && <section className="tool-studio__drawer" aria-label="Checks">
          <div className="tool-studio__drawer-head"><h2 className="agent-ed__h3">Checks</h2>
            <div className="agent-hub__row">{!checking && checksButton}
              <button type="button" className="agent-ed__icon-btn" aria-label="Close checks" title="Close checks" onClick={() => setChecksOpen(false)}><X size={15} /></button></div></div>
          <div className="tool-studio__drawer-body" aria-live="polite">{report && !dirty
            ? <div className="tool-studio__checks"><CheckStep title="Configuration" step={report.config} /><CheckStep title="Initialization" step={report.init} /></div>
            : <p className="agent-hub__meta">{checking ? <><Spinner /> Running the checks…</> : checksHint}</p>}</div>
        </section>}
      </section>;
  // The same wrapper with and without a record, so the editor stays mounted when a new tool is saved.
  const work = <AgentRegistryAuditPanel
    modelSingularName="agentToolRegistry" recordId={toolId ?? 0} refreshVersion={auditVersion} modelUserKey={tool?.name}
    open={auditOpen && Boolean(tool)} onOpenChange={showAudit}
  >
    {body}
  </AgentRegistryAuditPanel>;
  const dialogs = <>
    <EditorModal
      open={leave !== null}
      title="Discard your changes?"
      onClose={() => setLeave(null)}
      footer={<>
        <button type="button" className="agent-hub__btn agent-hub__btn--ghost" onClick={() => setLeave(null)}>Keep editing</button>
        <button type="button" className="agent-hub__btn agent-hub__btn--danger" onClick={() => { setLeave(null); leave?.(); }}>Discard changes</button>
      </>}
    >
      <p className="agent-ed__modal-text">{isNew ? "This new tool" : <b>{displayNameOf(saved)}</b>} has changes you have not saved.</p>
    </EditorModal>
    <EditorModal
      open={confirm !== null}
      title={confirm === "publish" ? "Publish this tool?" : confirm === "draft" ? "Move this tool to draft?" : "Save these changes?"}
      onClose={() => setConfirm(null)}
      footer={<><button type="button" className="agent-hub__btn agent-hub__btn--ghost" onClick={() => setConfirm(null)}>Cancel</button>
        <button
          type="button" className="agent-hub__btn agent-hub__btn--primary"
          onClick={() => {
            const next = confirm;
            if (!next) return;
            setConfirm(null);
            void (next === "publish" ? publish() : next === "draft" ? moveToDraft() : save());
          }}
        >
          {confirm === "publish" ? "Publish" : confirm === "draft" ? "Move to draft" : "Save"}
        </button></>}>
      <p className="agent-ed__modal-text">Live agents that use this tool go back to draft until you publish them again: <b>{liveAgents.map((agent) => agent.title?.trim() || agent.name).join(", ")}</b>.</p>
    </EditorModal>
    {tool && <EditorModal open={confirmDelete} title={`Delete ${displayNameOf(tool)}?`} onClose={() => { if (!changing) setConfirmDelete(false); }}
      footer={<><button type="button" className="agent-hub__btn agent-hub__btn--ghost" disabled={changing !== null} onClick={() => setConfirmDelete(false)}>Cancel</button>
        <button
          type="button" className="agent-hub__btn agent-hub__btn--danger" disabled={changing !== null}
          aria-busy={changing !== null} onClick={() => void deleteTool()}
        >
          {changing && <Spinner />}
          {changing ? "Deleting…" : "Delete tool"}
        </button></>}>
      <p className="agent-ed__modal-text">This deletes the tool and its code. You cannot undo this.</p>
      {agents.length > 0 && <p className="agent-ed__modal-text">{deleteSummary.agentsIntro} <b>{deleteSummary.agents}</b>.</p>}
    </EditorModal>}
    {configuring && chosenGroup && <ToolGroupConfigurationDialog group={chosenGroup} onClose={() => setConfiguring(false)} onSaved={() => { refetchTool(); void groups.refetch(); inGroup?.onSaved(); }} />}
    {publishing && <AgentToolActivationDialog open toolId={publishing.id} checksum={publishing.checksum} toolName={publishing.name}
      onOpenChange={(open) => { if (!open) { setPublishing(null); refetchTool(); void links.refetch(); inGroup?.onSaved(); } }}
      onActivated={async () => { await solidPatch(`/agent-tool-registry/${publishing.id}`, { status: "active", checksum: publishing.checksum }); setAuditVersion((version) => version + 1); }} />}
  </>;

  if (inGroup) return <>{inGroup.headerSlot && createPortal(header, inGroup.headerSlot)}{work}{dialogs}</>;
  return <main className="agent-editor agent-editor--agent agent-hub">
    <PageTopBar>
      <nav className="agent-proposal__crumbs" aria-label="Breadcrumb">
        <Link to={TOOLS_HUB_PATH}>Tool groups</Link><ChevronRight size={13} aria-hidden="true" />
        {crumbGroup && <><Link to={toolGroupPath(crumbGroup.id)}>{groupLabel(crumbGroup)}</Link><ChevronRight size={13} aria-hidden="true" /></>}
        <b className="agent-ed__clip">{title}</b>
      </nav>
      {working && <WorkingStatus />}
    </PageTopBar>
    <div className="agent-ed__bar">{header}</div>
    <div className="agent-ed__work">
      <div className="agent-ed__main">{work}</div>
      {!builtIn && <OzzyDock open={ozzyOpen} onOpenChange={setOzzyOpen} chat={chat} inputContext={inputContext} initialPrompt={initialPrompt} failed={detail.isError} />}
    </div>
    {dialogs}
  </main>;
}
