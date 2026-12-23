import React from "react";
import { useDispatch } from "react-redux";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { Bot, ChevronRight, KeyRound, LayoutList, Pencil, Plus, Settings2, Trash2, Wrench } from "lucide-react";
import { solidDelete, solidPatch, solidPost } from "../../../../../http/solidHttp";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { showToast } from "../../../../../redux/features/toastSlice";
import { SolidMaterialSymbol } from "../../../../../components/common/SolidMaterialSymbol";
import { SolidIconPicker, SolidTooltip, SolidTooltipContent, SolidTooltipTrigger } from "../../../../../components/shad-cn-ui";
import { SolidAgentEmbedded } from "../../../../../components/core/solid-agent/SolidAgentEmbedded";
import { errorMessage } from "../AgentToolActivationDialog";
import { agentEditorPath, agentProposalPath, agentStatusPresentation } from "./agentHubData";
import { EditorField } from "./AgentEditorParts";
import { CardHead, EditorModal, EmptyState, SkeletonRows, Spinner } from "./EditorKit";
import { describeSetting } from "./toolGroupConfiguration";
import { SetupPill, ToolGroupConfigurationDialog } from "./ToolGroupConfigurationDialog";
import { ToolGroupFieldsDialog } from "./ToolGroupFieldsDialog";
import { ToolGroupIcon } from "./ToolGroupIcon";
import { ToolProposalScreen } from "./ToolProposalPage";
import {
  configurationFields, configurationValues, countLabel, groupImages, groupLabel, groupNameFrom, groupToolPath, isBuiltInTool, isFieldVisible, missingSettings, NEW_TOOL_PARAM, recordFrom, TOOL_CATEGORIES_LIST_PATH,
  toolGroupIdFromPath, toolGroupPath, toolProposalPath, TOOLS_HUB_PATH, toolStatusPresentation,
  agentsFromLinks, groupAgentsQuery, type LinkedAgent, type NamedRecord, type ToolGroupRecord, type ToolRecord,
} from "./toolsHubData";
import { useDraftChat, useDraftScreenKey, useLaunchPrompt } from "./useDraftChat";
import "./agentHub.css";
import "./agentEditor.css";
import "./toolsHub.css";

const groupApi = createSolidEntityApi("agentToolGroup");
const categoryApi = createSolidEntityApi("agentToolCategory");
const agentToolApi = createSolidEntityApi("agentTool");
const DETAIL_QUERY = "populate[0]=tools&populate[1]=categories&populateMedia[0]=image";
const saveGroupSession = (id: number, sessionId: string) => solidPatch(`/agent-tool-group/${id}`, { proposalSessionId: sessionId });

type GroupDetail = ToolGroupRecord & { updatedAt?: string; tools?: ToolRecord[] };
/** `image` is a new image to upload, or null to remove the one there is. Undefined leaves it as it is. */
type GroupForm = { title: string; description: string; iconName: string; categoryIds: number[]; image?: File | null };

const groupFormFrom = (group?: ToolGroupRecord): GroupForm => ({
  title: group?.title ?? "", description: group?.description ?? "", iconName: group?.iconName ?? "", categoryIds: (group?.categories ?? []).map((category) => category.id),
});

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
/** The same limit as the field has in core. */
const IMAGE_MAX_KB = 2048;

/** Saves the image after the group itself, as files are sent in a request of their own. */
async function saveGroupImage(groupId: number, image: File | null | undefined, current: { id: number }[]) {
  if (image === undefined) return;
  if (image) {
    const body = new FormData();
    body.append("image", image);
    await solidPatch(`/agent-tool-group/${groupId}`, body);
  }
  const removals = Promise.all(current.map((old) => solidDelete(`/media/${old.id}`)));
  // The newest image is the one that shows, so a leftover old one does no harm.
  await (image ? removals.catch(() => undefined) : removals);
}

/** The one picture of a group: an icon or an uploaded image. Choosing one replaces the other. */
function GroupIconField({ form, group, disabled, onChange }: { form: GroupForm; group?: ToolGroupRecord; disabled: boolean; onChange: (changes: Pick<Partial<GroupForm>, "iconName" | "image">) => void }) {
  const input = React.useRef<HTMLInputElement>(null);
  const [error, setError] = React.useState("");
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!form.image) { setPreviewUrl(null); return; }
    const url = URL.createObjectURL(form.image);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [form.image]);
  const savedUrl = group ? groupImages(group)[0]?.url ?? null : null;
  const shownUrl = form.image === undefined ? savedUrl : previewUrl;
  const pick = (file?: File) => {
    if (!file) return;
    const problem = !IMAGE_TYPES.includes(file.type) ? "Choose a PNG, JPG, WebP or GIF image." : file.size > IMAGE_MAX_KB * 1024 ? "Choose an image smaller than 2 MB." : "";
    setError(problem);
    if (!problem) onChange({ image: file });
  };
  const setIcon = (iconName: string) => { setError(""); onChange({ iconName, image: savedUrl ? null : undefined }); };
  return <div className="agent-ed__field" role="group" aria-label="Icon"><span className="agent-ed__label">Icon</span>
    <div className="agent-ed__icon-picker tool-group__icon-field">
      <ToolGroupIcon group={form} imageUrl={shownUrl} large />
      {!disabled && <>
        {/* Without a value the picker is only its button: the preview and Remove here cover images too. */}
        <SolidIconPicker value="" onChange={setIcon} />
        <input ref={input} type="file" hidden accept={IMAGE_TYPES.join(",")} onChange={(event) => { pick(event.target.files?.[0]); event.target.value = ""; }} />
        <button type="button" className="agent-hub__btn" onClick={() => input.current?.click()}>Upload image</button>
        {(shownUrl || form.iconName) && <button type="button" className="agent-hub__btn agent-hub__btn--ghost" onClick={() => setIcon("")}>Remove</button>}
      </>}
    </div>
    <span className="agent-hub__hint">Pick an icon or upload a logo.</span>
    {error && <span className="agent-ed__error" role="alert">{error}</span>}
  </div>;
}

/** Name, description, icon, image and categories of a group, for a new group and for changing one. */
function GroupFields({ form, group, onChange, disabled, showErrors }: { form: GroupForm; group?: ToolGroupRecord; onChange: (changes: Partial<GroupForm>) => void; disabled: boolean; showErrors: boolean }) {
  const categories = categoryApi.useGetSolidEntitiesQuery("offset=0&limit=1000", { refetchOnMountOrArgChange: true });
  const options = (categories.data?.records ?? []) as NamedRecord[];
  const titleError = showErrors && !groupNameFrom(form.title) ? "Give the group a name, for example Jira." : "";
  const toggle = (id: number) => onChange({ categoryIds: form.categoryIds.includes(id) ? form.categoryIds.filter((item) => item !== id) : [...form.categoryIds, id] });
  return <div className="agent-ed__modal-fields">
    <EditorField label="Name" required error={titleError}><input className="agent-ed__input" value={form.title} placeholder="Jira" disabled={disabled} aria-invalid={Boolean(titleError)} onChange={(event) => onChange({ title: event.target.value })} /></EditorField>
    <EditorField label="Description" hint="What these tools are for, in a sentence."><textarea className="agent-ed__input" rows={2} value={form.description} disabled={disabled} onChange={(event) => onChange({ description: event.target.value })} /></EditorField>
    <GroupIconField form={form} group={group} disabled={disabled} onChange={onChange} />
    <div className="agent-ed__field" role="group" aria-label="Categories"><span className="agent-ed__label">Categories</span>
      {options.length ? <div className="tool-group__categories">{options.map((category) => <label className="tool-config__option" key={category.id}>
        <input type="checkbox" checked={form.categoryIds.includes(category.id)} disabled={disabled} onChange={() => toggle(category.id)} />{category.name}</label>)}</div>
        : <span className="agent-hub__hint">{categories.isError ? "Categories could not be loaded." : categories.data ? <>No categories yet. <Link className="agent-ed__link" to={TOOL_CATEGORIES_LIST_PATH}>Add one</Link></> : "Loading…"}</span>}</div>
  </div>;
}

const groupPayload = (form: GroupForm) => ({
  title: form.title.trim(), description: form.description.trim(), iconName: form.iconName || null, categoriesIds: form.categoryIds, categoriesCommand: "set",
});

function EditGroupDialog({ group, onClose, onSaved }: { group: ToolGroupRecord; onClose: () => void; onSaved: () => void }) {
  const dispatch = useDispatch();
  const formId = React.useId();
  const [form, setForm] = React.useState(() => groupFormFrom(group));
  const [showErrors, setShowErrors] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const save = async () => {
    if (saving) return;
    if (!groupNameFrom(form.title)) { setShowErrors(true); return; }
    setSaving(true);
    try {
      await solidPatch(`/agent-tool-group/${group.id}`, groupPayload(form));
      await saveGroupImage(group.id, form.image, groupImages(group));
      dispatch(showToast({ severity: "success", summary: "Group saved", detail: `${form.title.trim()} was saved.` }));
      onSaved();
      onClose();
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Group not saved", detail: errorMessage(error) }));
      setSaving(false);
    }
  };
  return <EditorModal open title={`Edit ${groupLabel(group)}`} width="32rem" onClose={() => { if (!saving) onClose(); }}
    footer={<><button type="button" className="agent-hub__btn agent-hub__btn--ghost" disabled={saving} onClick={onClose}>Cancel</button>
      <button type="submit" form={formId} className="agent-hub__btn agent-hub__btn--primary" disabled={saving} aria-busy={saving}>{saving && <Spinner />}Save group</button></>}>
    <form id={formId} className="tool-config__form" noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <GroupFields form={form} group={group} onChange={(changes) => setForm((current) => ({ ...current, ...changes }))} disabled={saving} showErrors={showErrors} />
    </form>
  </EditorModal>;
}

/** Deletes the group with its tools: a tool cannot stay behind without a group. The API unlinks the tools from their agents. */
function DeleteGroupDialog({ group, tools, agents, onClose, onDeleted, onFailed }: { group: ToolGroupRecord; tools: ToolRecord[]; agents: LinkedAgent[]; onClose: () => void; onDeleted: () => void; onFailed: () => void }) {
  const dispatch = useDispatch();
  const [deleting, setDeleting] = React.useState(false);
  const remove = async () => {
    setDeleting(true);
    try {
      if (tools.length) await solidDelete("/agent-tool-registry/bulk", { data: tools.map((tool) => tool.id) });
      await solidDelete(`/agent-tool-group/${group.id}`);
      dispatch(showToast({ severity: "success", summary: "Group deleted", detail: `${groupLabel(group)} was deleted.` }));
      onDeleted();
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Group not deleted", detail: errorMessage(error) }));
      // Its tools may already be gone.
      onFailed();
      setDeleting(false);
    }
  };
  return <EditorModal open title={`Delete ${groupLabel(group)}?`} onClose={() => { if (!deleting) onClose(); }}
    footer={<><button type="button" className="agent-hub__btn agent-hub__btn--ghost" disabled={deleting} onClick={onClose}>Cancel</button>
      <button type="button" className="agent-hub__btn agent-hub__btn--danger" disabled={deleting} aria-busy={deleting} onClick={() => void remove()}>{deleting && <Spinner />}{tools.length ? `Delete group and ${countLabel(tools.length, "tool")}` : "Delete group"}</button></>}>
    <p className="agent-ed__modal-text">{tools.length ? "This deletes the group, its configuration and all its tools." : "This deletes the group and its configuration."} You cannot undo this.</p>
    {agents.length > 0 && <p className="agent-ed__modal-text">These agents lose its tools, and live ones go back to draft: <b>{agents.map((agent) => agent.title?.trim() || agent.name).join(", ")}</b>.</p>}
  </EditorModal>;
}

function NewGroupCard({ onCreated }: { onCreated: (id: number) => void }) {
  const dispatch = useDispatch();
  const [form, setForm] = React.useState(() => groupFormFrom());
  const [showErrors, setShowErrors] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const create = async () => {
    if (saving) return;
    if (!groupNameFrom(form.title)) { setShowErrors(true); return; }
    setSaving(true);
    try {
      const id = recordFrom(await solidPost("/agent-tool-group", { ...groupPayload(form), name: groupNameFrom(form.title), moduleUserKey: "solid-core" }))?.id;
      if (!id) throw new Error("The group was saved but could not be opened. Open it from the Tool groups page.");
      await saveGroupImage(id, form.image, []).catch((error) => dispatch(showToast({ severity: "warn", summary: "Group created without its image", detail: errorMessage(error) })));
      onCreated(id);
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Group not created", detail: errorMessage(error) }));
      setSaving(false);
    }
  };
  return <form className="agent-hub__card" noValidate onSubmit={(event) => { event.preventDefault(); void create(); }}>
    <div className="tool-group__card-body">
      <h2 className="agent-ed__h2">Or start with an empty group</h2>
      <p className="agent-hub__meta">You can add its tools afterwards.</p>
      <GroupFields form={form} onChange={(changes) => setForm((current) => ({ ...current, ...changes }))} disabled={saving} showErrors={showErrors} />
    </div>
    <div className="tool-group__card-foot"><button type="submit" className="agent-hub__btn" disabled={saving} aria-busy={saving}>{saving && <Spinner />}Create group</button></div>
  </form>;
}

/** What the group's settings are set to. Their values and the fields themselves are each changed in a dialog. */
function ConfigurationCard({ group, working, onConfigure, onEditFields }: { group: ToolGroupRecord; working: boolean; onConfigure: () => void; onEditFields: () => void }) {
  const fields = configurationFields(group);
  const values = configurationValues(group);
  const editFields = <button type="button" className="agent-hub__btn agent-hub__btn--sm" aria-haspopup="dialog" disabled={working} title={working ? "Wait for Solid Native to finish" : undefined}
    onClick={onEditFields}>{fields.length ? "Edit fields" : <><Plus size={13} aria-hidden="true" />Add fields</>}</button>;
  if (!fields.length) {
    return <section className="agent-hub__card" aria-label="Configuration">
      <CardHead icon={<Settings2 size={15} />} title="Configuration" sub="Nothing to set up. Add fields if these tools need a URL, an account or a secret.">{editFields}</CardHead>
    </section>;
  }
  const missing = missingSettings(group).map((field) => field.name);
  return <section className="agent-hub__card" aria-label="Configuration">
    <CardHead icon={<Settings2 size={15} />} title="Configuration" sub={missing.length ? `Add ${countLabel(missing.length, "required setting")} to publish these tools.` : "Shared by every agent that uses this group."}>
      <SetupPill group={group} />
      {editFields}
      <button type="button" className={`agent-hub__btn agent-hub__btn--sm${missing.length ? " agent-hub__btn--primary" : ""}`} aria-haspopup="dialog" onClick={onConfigure}>{missing.length ? "Set up" : "Edit values"}</button>
    </CardHead>
    <dl className="tool-group__settings">{fields.filter((field) => isFieldVisible(field, fields, values)).map((field) => {
      const { text, state } = describeSetting(field, values);
      return <div key={field.name}><dt>{field.displayName || field.name}</dt>
        <dd className={missing.includes(field.name) ? "is-missing" : state === "empty" ? "is-empty" : undefined}>{field.type === "secret" && state === "set" && <KeyRound size={13} aria-label="Secret" />}
          <span className={field.type === "secret" && state === "set" ? "agent-hub__mono" : undefined} title={state === "empty" ? undefined : text}>{missing.includes(field.name) ? "Required" : text}</span>{state === "default" && <span className="agent-hub__tag">Default</span>}</dd></div>;
    })}</dl>
  </section>;
}

/** What the group's tools do. Each row opens its tool. */
function ToolsCard({ tools, working, onOpen, onAdd }: { tools: ToolRecord[]; working: boolean; onOpen: (tool: string) => void; onAdd: () => void }) {
  return <section className="agent-hub__card" aria-label="Tools">
    <CardHead icon={<Wrench size={15} />} title="Tools" sub={tools.length ? `${countLabel(tools.length, "tool")}, ${tools.filter((tool) => tool.status === "active").length} active` : undefined}>
      <button type="button" className="agent-hub__btn agent-hub__btn--sm" onClick={onAdd}><Plus size={13} aria-hidden="true" />Add tool</button>
    </CardHead>
    {tools.length ? <div className="tool-group__rows">{tools.map((tool) => {
      const status = toolStatusPresentation(tool.status);
      return <button type="button" className="tool-group__row" key={tool.id} onClick={() => onOpen(tool.name ?? "")}>
        <SolidMaterialSymbol name={tool.iconName?.trim() || "build"} size={18} aria-hidden="true" />
        <span className="agent-ed__row-copy"><span className="agent-ed__mono-name">{tool.name}</span><span className="agent-hub__hint tools-hub__clip">{tool.description?.trim() || "No description yet."}</span></span>
        <span className={`agent-hub__pill${status.pill}`}>{status.label}</span><ChevronRight size={14} aria-hidden="true" /></button>;
    })}</div>
    : <p className="agent-hub__meta tool-group__card-body">{working ? "Solid Native is working. New tools show up here." : "No tools yet. Ask Solid Native for the tools you need, or add one yourself."}</p>}
  </section>;
}

/** The group's overview and its tools, always visible beside the open one. */
function ToolList({ tools, markOf, current, onOpen }: { tools: ToolRecord[]; markOf: (tool: ToolRecord) => string; current: string; onOpen: (tool: string) => void }) {
  const isNewTool = current === NEW_TOOL_PARAM;
  const arrow = <ChevronRight className="tool-group__item-arrow" size={14} aria-hidden="true" />;
  return <nav className="tool-group__list" aria-label="Group overview and tools">
    <button type="button" className="tool-group__item" aria-label="Group overview" title="Group overview" aria-current={current ? undefined : "page"} onClick={() => onOpen("")}><LayoutList size={15} aria-hidden="true" /><span className="tool-group__item-copy"><span className="agent-ed__clip">Group overview</span></span>{arrow}</button>
    <div className="tool-group__list-head"><span>{countLabel(tools.length, "tool")}</span>
      <button type="button" className="agent-ed__icon-btn" aria-label="Add tool" title="Add tool" onClick={() => onOpen(NEW_TOOL_PARAM)}><Plus size={15} /></button></div>
    {isNewTool && <button type="button" className="tool-group__item" aria-label="New tool" title="New tool" aria-current="page"><Plus size={15} aria-hidden="true" /><span className="tool-group__item-copy"><span className="agent-ed__clip">New tool</span></span>{arrow}</button>}
    {tools.map((tool) => {
      const mark = markOf(tool);
      const status = toolStatusPresentation(tool.status).label;
      return <SolidTooltip key={tool.id}><SolidTooltipTrigger asChild><button type="button" className="tool-group__item" aria-current={tool.name === current ? "page" : undefined} aria-label={[tool.name, status, mark].filter(Boolean).join(", ")}
        onClick={() => onOpen(tool.name ?? "")}>
        <SolidMaterialSymbol name={tool.iconName?.trim() || "build"} size={16} aria-hidden="true" /><span className="tool-group__item-copy">
          <span className="agent-ed__clip agent-ed__mono-name">{tool.name}</span>
          <span className="tool-group__item-status"><i className={`tool-group__dot is-${tool.status ?? "inactive"}`} aria-hidden="true" /><span>{status}</span>{mark && <span className="agent-hub__tag tool-group__mark">{mark}</span>}</span></span>{arrow}</button></SolidTooltipTrigger>
        <SolidTooltipContent side="right" className="tool-group__tooltip"><b>{tool.name}</b>{tool.description?.trim() && <span>{tool.description.trim()}</span>}</SolidTooltipContent></SolidTooltip>;
    })}
  </nav>;
}

/**
 * Tool group page: Solid Native on the left; on the right the list of tools beside the group's overview, or beside one of its tools with `?tool=<name>`.
 * The conversation is about the whole group and stays open while switching tools.
 */
export default function ToolGroupPage() {
  const { id = "new" } = useParams<{ id: string }>();
  const [screenKey, handleDrafted] = useDraftScreenKey(id);
  return <ToolGroupScreen key={screenKey} id={id} onDrafted={handleDrafted} />;
}

function ToolGroupScreen({ id, onDrafted }: { id: string; onDrafted: (groupId: number) => void }) {
  const navigate = useNavigate();
  const isNew = id === "new";
  const groupId = isNew ? null : Number(id);
  const validId = isNew || (Number.isInteger(groupId) && (groupId as number) > 0);
  const skip = !groupId || !validId;
  const initialPrompt = useLaunchPrompt(useLocation().state);

  const detail = groupApi.useGetSolidEntityByIdQuery({ id: groupId, qs: DETAIL_QUERY }, { skip, refetchOnMountOrArgChange: true });
  const group = recordFrom(detail.currentData) as GroupDetail | undefined;
  const tools = [...(group?.tools ?? [])].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const refetchGroup = React.useCallback(() => { if (!skip) void detail.refetch(); }, [skip, detail.refetch]);
  const links = agentToolApi.useGetSolidEntitiesQuery(groupAgentsQuery(groupId), { skip, refetchOnMountOrArgChange: true });
  const agents = agentsFromLinks(links.currentData?.records);

  const { chatBoot, working, sessionId, turnEndedWithoutRecord, handleAgentEvent } = useDraftChat({
    recordId: groupId, record: group, fetchedAt: detail.fulfilledTimeStamp, refetch: refetchGroup, idFromPath: toolGroupIdFromPath, onDrafted,
    canSaveSession: true, saveSession: saveGroupSession,
  });

  const [params, setParams] = useSearchParams();
  const toolParam = group ? params.get("tool") ?? "" : "";
  /** The open tool. Its id finds it again when it is renamed, or before the group has loaded it. */
  const openTool = React.useRef<{ id: number; name: string } | null>(null);
  const isNewTool = toolParam === NEW_TOOL_PARAM;
  const listed = tools.find((tool) => tool.name === toolParam);
  const openToolId = listed?.id ?? (toolParam && openTool.current?.name === toolParam ? openTool.current.id : null);
  const [editorKey, keepEditor] = useDraftScreenKey(isNewTool ? "new" : String(openToolId ?? ""));
  const setToolParam = (tool: string) => {
    const next = new URLSearchParams(params);
    if (tool) next.set("tool", tool); else next.delete("tool");
    setParams(next, { replace: true });
  };
  React.useEffect(() => {
    if (listed) { openTool.current = { id: listed.id, name: toolParam }; return; }
    const renamed = openToolId !== null && tools.find((tool) => tool.id === openToolId);
    if (renamed && renamed.name) { openTool.current = { id: renamed.id, name: renamed.name }; setToolParam(renamed.name); }
  }, [group, toolParam]);

  /** Stays the same while switching tools, so their Arguments or Details can be compared. */
  const [toolTab, setToolTab] = React.useState("code");

  // Leaving a tool with unsaved changes asks first.
  const [toolDirty, setToolDirty] = React.useState(false);
  const [leavingFor, setLeavingFor] = React.useState<string | null>(null);
  const openToolParam = (tool: string) => {
    if (tool === NEW_TOOL_PARAM) setToolTab("code");
    setToolParam(tool);
  };
  const showTool = (tool: string) => {
    if (tool === toolParam) return;
    if (toolDirty) setLeavingFor(tool); else openToolParam(tool);
  };
  const handleToolSaved = (saved?: { id: number; name: string; groupId: number }) => {
    refetchGroup();
    if (!saved) return;
    if (saved.groupId !== groupId) {
      navigate(saved.groupId ? groupToolPath(saved.groupId, saved.name) : toolProposalPath(saved.id), { replace: true, state: null });
      return;
    }
    openTool.current = { id: saved.id, name: saved.name };
    if (isNewTool) keepEditor(saved.id);
    if (saved.name !== toolParam) setToolParam(saved.name);
  };

  const inputContext = React.useMemo(() => ({ mode: "tool-group", toolGroupId: groupId, ...(openToolId !== null && { openToolId }) }), [groupId, openToolId]);

  /** The tools as they were when Solid Native started its latest turn, to mark what that turn added or changed. */
  const [before, setBefore] = React.useState<Map<number, string | undefined> | null>(null);
  React.useEffect(() => { if (working && group) setBefore(new Map(tools.map((tool) => [tool.id, tool.updatedAt]))); }, [working]);
  // The turn that led here began before any group was open. The tools it created carry its session.
  const startedNew = React.useRef(isNew).current;
  React.useEffect(() => {
    if (startedNew && group && !before && sessionId) setBefore(new Map(tools.filter((tool) => tool.proposalSessionId !== sessionId).map((tool) => [tool.id, tool.updatedAt])));
  }, [group]);
  const markOf = (tool: ToolRecord) => !before ? "" : !before.has(tool.id) ? "New" : before.get(tool.id) !== tool.updatedAt ? "Changed" : "";

  const [dialog, setDialog] = React.useState<"configuration" | "fields" | "edit" | "delete" | null>(null);
  const openCreated = (createdId: number) => navigate(toolGroupPath(createdId), { replace: true, state: null });

  if (!validId) {
    return <main className="agent-hub agent-hub-page"><div className="agent-hub__empty" role="alert">This tool group link is not valid. <Link to={TOOLS_HUB_PATH}>Back to tool groups</Link></div></main>;
  }

  const groupTitle = group ? groupLabel(group) : isNew ? (working ? "New tools" : "New tool group") : detail.isError ? "Tool group" : "Loading…";
  const showList = Boolean(group) && (tools.length > 0 || Boolean(toolParam));
  return <main className={`agent-hub agent-proposal tool-group${showList ? " tool-group--with-list" : ""}`}>
    <header className="agent-proposal__top">
      <nav className="agent-proposal__crumbs" aria-label="Breadcrumb">
        <Link to={TOOLS_HUB_PATH}>Tool groups</Link><ChevronRight size={13} aria-hidden="true" /><b className="agent-ed__clip">{groupTitle}</b>
      </nav>
      {working && <span className="agent-hub__meta agent-proposal__working tool-group__working" role="status">Solid Native is working</span>}
    </header>

    <div className="agent-proposal__body">
      <section className="agent-proposal__chat" aria-label="Solid Native conversation">
        {chatBoot ? <SolidAgentEmbedded title="Solid Native" height="100%" inputContext={inputContext} initialPrompt={chatBoot.sessionId ? undefined : initialPrompt}
          initialSessionId={chatBoot.sessionId} startFresh onAgentEvent={handleAgentEvent} />
          : <div className="agent-hub__empty" style={{ margin: 24 }} role="status">{detail.isError ? "The conversation could not be opened." : "Opening the conversation…"}</div>}
      </section>

      <div className="agent-proposal__side"><div className="tool-group__workspace">
      {showList && <ToolList tools={tools} markOf={markOf} current={toolParam} onOpen={showTool} />}
      {group && (isNewTool || openToolId !== null) ? <ToolProposalScreen key={editorKey} id={isNewTool ? "new" : String(openToolId)} onDrafted={keepEditor}
        inGroup={{ groupId: group.id, version: `${listed?.updatedAt} ${group.updatedAt}`, working, tab: toolTab, onTabChange: setToolTab, onDirtyChange: setToolDirty, onSaved: handleToolSaved }} />
      : <div className="agent-proposal__blueprint"><div className="tool-group__content">
        {toolParam && <div className="agent-ed__callout is-warn" role="status"><span className="agent-ed__row-copy">There is no tool named {toolParam} in this group. It may have been renamed or deleted.</span></div>}
        {detail.isError ? <EmptyState alert icon={<Wrench size={20} />} title="This tool group could not be loaded" action={<button type="button" className="agent-hub__btn" onClick={refetchGroup}>Retry</button>}>It may have been deleted.</EmptyState>
          : isNew ? <>
            <div><h1 className="agent-hub-page__title">{working ? "Solid Native is working on your tools" : "New tool group"}</h1>
              <p className="agent-hub__meta">{working ? "Their group opens here when they are ready, also when you add to a group you already have." : "Tell Solid Native what the tools should do. It creates the group and all its tools, and they show up here."}</p></div>
            {turnEndedWithoutRecord && !working && <div className="agent-ed__callout is-warn" role="status"><span className="agent-ed__row-copy">Solid Native has not created the group yet. Reply in the chat to answer its questions or ask it to create the group.</span></div>}
            {working ? <SkeletonRows label="Solid Native is working on your tools" /> : <NewGroupCard onCreated={openCreated} />}
          </>
          : !group ? <SkeletonRows label="Loading the tool group" />
          : <>
            <div className="tool-group__head">
              <ToolGroupIcon group={group} large />
              <div className="agent-ed__row-copy"><h1 className="agent-hub-page__title">{groupLabel(group)}</h1>
                <p className="agent-hub__meta">{group.description?.trim() || "No description yet."}</p>
                {Boolean(group.categories?.length) && <div className="agent-hub__row tools-hub__tags">{group.categories!.map((category) => <span className="agent-hub__tag" key={category.id}>{category.name}</span>)}</div>}</div>
              <button type="button" className="agent-hub__btn agent-hub__btn--sm" aria-haspopup="dialog" onClick={() => setDialog("edit")}><Pencil size={13} aria-hidden="true" />Edit</button>
              {!tools.some(isBuiltInTool) && <button type="button" className="agent-hub__btn agent-hub__btn--sm agent-hub__btn--danger" aria-haspopup="dialog" disabled={working || !links.currentData || links.isError}
                title={working ? "Wait for Solid Native to finish" : undefined} onClick={() => { refetchGroup(); setDialog("delete"); }}><Trash2 size={13} aria-hidden="true" />Delete</button>}
            </div>
            <ConfigurationCard group={group} working={working} onConfigure={() => setDialog("configuration")} onEditFields={() => setDialog("fields")} />
            <ToolsCard tools={tools} working={working} onOpen={showTool} onAdd={() => showTool(NEW_TOOL_PARAM)} />
            <section className="agent-hub__card" aria-label="Used by">
              <CardHead icon={<Bot size={15} />} title="Used by" sub={links.isError || !links.currentData ? undefined : agents.length ? countLabel(agents.length, "agent") : "No agent uses these tools yet."} />
              {links.isError ? <p className="agent-ed__error tool-group__card-body" role="alert">Agents could not be loaded.</p>
                : agents.length > 0 && <div className="tool-group__rows">{agents.map((agent) => {
                  const status = agentStatusPresentation(agent.status);
                  return <Link className="tool-group__row" key={agent.id} to={agent.status === "proposed" ? agentProposalPath(agent.id) : agentEditorPath(agent.id)}>
                    <span className="agent-ed__row-copy">{agent.title?.trim() || agent.name}</span><span className={`agent-hub__pill agent-hub__pill--${status.tone}`}>{status.label}</span><ChevronRight size={14} aria-hidden="true" /></Link>;
                })}</div>}
            </section>
          </>}
      </div></div>}
      </div></div>
    </div>
    <EditorModal open={leavingFor !== null} title="Discard your changes?" onClose={() => setLeavingFor(null)}
      footer={<><button type="button" className="agent-hub__btn agent-hub__btn--ghost" onClick={() => setLeavingFor(null)}>Keep editing</button>
        <button type="button" className="agent-hub__btn agent-hub__btn--danger" onClick={() => { setToolDirty(false); openToolParam(leavingFor ?? ""); setLeavingFor(null); }}>Discard changes</button></>}>
      <p className="agent-ed__modal-text">{isNewTool ? "This new tool" : <b>{toolParam}</b>} has changes you have not saved.</p>
    </EditorModal>
    {group && dialog === "configuration" && <ToolGroupConfigurationDialog group={group} onClose={() => setDialog(null)} onSaved={refetchGroup} />}
    {group && dialog === "fields" && <ToolGroupFieldsDialog group={group} onClose={() => setDialog(null)} onSaved={refetchGroup} />}
    {group && dialog === "delete" && <DeleteGroupDialog group={group} tools={tools} agents={agents} onClose={() => setDialog(null)} onDeleted={() => navigate(TOOLS_HUB_PATH, { replace: true })} onFailed={refetchGroup} />}
    {group && dialog === "edit" && <EditGroupDialog group={group} onClose={() => setDialog(null)} onSaved={refetchGroup} />}
  </main>;
}
