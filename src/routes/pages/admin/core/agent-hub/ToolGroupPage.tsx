import React from "react";
import { useDispatch } from "react-redux";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { Bot, ChevronLeft, ChevronRight, ChevronsUpDown, Ellipsis, KeyRound, Pencil, Plus, Settings2, Sparkles, Trash2, Wrench } from "lucide-react";
import { solidDelete, solidPatch, solidPost } from "../../../../../http/solidHttp";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { showToast } from "../../../../../redux/features/toastSlice";
import { SolidMaterialSymbol } from "../../../../../components/common/SolidMaterialSymbol";
import { SolidDropdownMenu, SolidDropdownMenuContent, SolidDropdownMenuItem, SolidDropdownMenuSeparator, SolidDropdownMenuTrigger } from "../../../../../components/shad-cn-ui";
import { AgentHubModuleField, agentHubModuleFrom, agentHubModulePayload, type AgentHubModule } from "../AgentHubModuleField";
import { agentHubTagsFrom, ToolCategoriesField, type AgentHubTag } from "../AgentHubTagsField";
import { errorMessage } from "../AgentToolActivationDialog";
import { agentEditorPath, agentProposalPath, agentStatusPresentation, relativeTime } from "./agentHubData";
import { EditorField } from "./AgentEditorParts";
import { PageTopBar, RemovableIcon, BlueprintSection, CardHead, EditorModal, EmptyState, SkeletonLines, SkeletonRows, Spinner, WorkingStatus } from "./EditorKit";
import { displayNameOf } from "./displayName";
import { OzzyDock, ozzyStartsOpen, OzzyToggle } from "./OzzyDock";
import { describeSetting, valuesKeptBySchemaChange } from "./toolGroupConfiguration";
import { SetupPill, ToolGroupConfigurationDialog } from "./ToolGroupConfigurationDialog";
import { ToolGroupFieldsDialog } from "./ToolGroupFieldsDialog";
import { ToolGroupIcon } from "./ToolGroupIcon";
import { ToolProposalScreen } from "./ToolProposalPage";
import {
  sortedByDisplayName, configurationFields, configurationValues, countLabel, groupImages, groupLabel, groupNameFrom, groupSetup, groupToolPath, isBuiltInGroup, isFieldVisible, isPlannedTool, missingSettings, NEW_TOOL_PARAM, recordFrom,
  toolGroupIdFromPath, toolGroupPath, toolProposalPath, TOOLS_HUB_PATH, toolStatusPresentation,
  agentsFromLinks, groupAgentsQuery, type ConfigurationField, type LinkedAgent, type NamedRecord, type ToolGroupRecord, type ToolRecord,
} from "./toolsHubData";
import { useDraftChat, useDraftScreenKey, useLaunchPrompt } from "./useDraftChat";
import "./agentHub.css";
import "./agentEditor.css";
import "./toolsHub.css";

const groupApi = createSolidEntityApi("agentToolGroup");
const agentToolApi = createSolidEntityApi("agentTool");
const DETAIL_QUERY = "populate[0]=tools&populate[1]=categories&populate[2]=module&populateMedia[0]=image";
const saveGroupSession = (id: number, sessionId: string) => solidPatch(`/agent-tool-group/${id}`, { proposalSessionId: sessionId });

type GroupDetail = ToolGroupRecord & { updatedAt?: string; tools?: ToolRecord[] };
/** `image` is a new image to upload, or null to remove the one there is. Undefined leaves it as it is. */
type GroupForm = { title: string; description: string; module: AgentHubModule | null; categories: AgentHubTag[]; image?: File | null };

const groupFormFrom = (group?: ToolGroupRecord): GroupForm => ({
  title: group?.title ?? "", description: group?.description ?? "", module: agentHubModuleFrom(group?.module), categories: agentHubTagsFrom(group?.categories),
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

/** The group's image. Without one the group shows a default icon, or the icon it was given earlier. */
function GroupImageField({ form, group, disabled, onChange }: { form: GroupForm; group?: ToolGroupRecord; disabled: boolean; onChange: (changes: Pick<GroupForm, "image">) => void }) {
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
  const remove = () => { setError(""); onChange({ image: savedUrl ? null : undefined }); };
  return <div className="agent-ed__field" role="group" aria-label="Image"><span className="agent-ed__label">Image</span>
    <div className="agent-ed__icon-picker tool-group__icon-field">
      <RemovableIcon label="Remove image" onRemove={shownUrl && !disabled ? remove : undefined}><ToolGroupIcon group={group ?? {}} imageUrl={shownUrl} large /></RemovableIcon>
      {!disabled && <>
        <input ref={input} type="file" hidden accept={IMAGE_TYPES.join(",")} onChange={(event) => { pick(event.target.files?.[0]); event.target.value = ""; }} />
        <button type="button" className="agent-hub__btn" onClick={() => input.current?.click()}>{shownUrl ? "Change image" : "Upload image"}</button>
        <span className="agent-hub__hint">PNG, JPG, WebP or GIF, up to 2 MB</span>
      </>}
    </div>
    {error && <span className="agent-ed__error" role="alert">{error}</span>}
  </div>;
}

/** Name, description and image of a group, for a new group and for changing one. */
function GroupFields({ form, group, onChange, disabled, showErrors }: { form: GroupForm; group?: ToolGroupRecord; onChange: (changes: Partial<GroupForm>) => void; disabled: boolean; showErrors: boolean }) {
  const titleError = showErrors && !groupNameFrom(form.title) ? "Give the group a name, for example Jira." : "";
  return <div className="agent-ed__modal-fields">
    <EditorField label="Name" required error={titleError}><input className="agent-ed__input" value={form.title} placeholder="Jira" disabled={disabled} aria-invalid={Boolean(titleError)} onChange={(event) => onChange({ title: event.target.value })} /></EditorField>
    <EditorField label="Description"><textarea className="agent-ed__input" rows={2} placeholder="What these tools are for, in a sentence" value={form.description} disabled={disabled} onChange={(event) => onChange({ description: event.target.value })} /></EditorField>
    <AgentHubModuleField
      native={false} className="agent-ed__field" required clearable={false} value={form.module} error={showErrors && !form.module ? "Pick a module." : ""}
      onChange={(module) => onChange({ module })} disabled={disabled}
    />
    <GroupImageField form={form} group={group} disabled={disabled} onChange={onChange} />
  </div>;
}

const groupPayload = (form: GroupForm) => ({
  title: form.title.trim(), description: form.description.trim(), categoriesIds: form.categories.map((category) => category.id), categoriesCommand: "set",
  ...agentHubModulePayload(form.module),
});

function EditGroupDialog({ group, onClose, onSaved }: { group: ToolGroupRecord; onClose: () => void; onSaved: () => void }) {
  const dispatch = useDispatch();
  const formId = React.useId();
  const [form, setForm] = React.useState(() => groupFormFrom(group));
  const [showErrors, setShowErrors] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [creatingCategory, setCreatingCategory] = React.useState(false);
  const save = async () => {
    if (saving || creatingCategory) return;
    if (!groupNameFrom(form.title) || !form.module) { setShowErrors(true); return; }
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
      <button type="submit" form={formId} className="agent-hub__btn agent-hub__btn--primary" disabled={saving || creatingCategory} aria-busy={saving}>{saving && <Spinner />}Save group</button></>}>
    <form id={formId} className="tool-config__form" noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <GroupFields form={form} group={group} onChange={(changes) => setForm((current) => ({ ...current, ...changes }))} disabled={saving} showErrors={showErrors} />
      <div className="tool-group__form-end">
        <ToolCategoriesField
          value={form.categories} onChange={(categories) => setForm((current) => ({ ...current, categories }))} module={form.module}
          disabled={saving} onBusyChange={setCreatingCategory}
        />
      </div>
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
  const [fields, setFields] = React.useState<ConfigurationField[]>([]);
  const [values, setValues] = React.useState<Record<string, unknown>>({});
  const [dialog, setDialog] = React.useState<"configuration" | "fields" | null>(null);
  // The group as it would be saved now, for the same card and dialogs a saved group has.
  const settings = { configurationSchema: fields, configurationValues: values };
  const draft: ToolGroupRecord = { id: 0, name: groupNameFrom(form.title), title: form.title.trim() || "New group", ...settings, configured: !missingSettings(settings).length };
  const [showErrors, setShowErrors] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [creatingCategory, setCreatingCategory] = React.useState(false);
  const create = async () => {
    if (saving || creatingCategory) return;
    if (!groupNameFrom(form.title) || !form.module) { setShowErrors(true); return; }
    setSaving(true);
    try {
      const id = recordFrom(await solidPost("/agent-tool-group", { ...groupPayload(form), name: groupNameFrom(form.title),
        ...(fields.length > 0 && { configurationSchema: JSON.stringify(fields), configurationValues: JSON.stringify(values) }) }))?.id;
      if (!id) throw new Error("The group was saved but could not be opened. Open it from the Tool groups page.");
      await saveGroupImage(id, form.image, []).catch((error) => dispatch(showToast({ severity: "warn", summary: "Group created without its image", detail: errorMessage(error) })));
      onCreated(id);
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Group not created", detail: errorMessage(error) }));
      setSaving(false);
    }
  };
  // The dialogs stay outside the form: submitting one would submit it too.
  return <><form className="agent-hub__card tool-group__new" noValidate onSubmit={(event) => { event.preventDefault(); void create(); }}>
    <div className="agent-ed__form tool-group__card-body">
      <GroupFields form={form} onChange={(changes) => setForm((current) => ({ ...current, ...changes }))} disabled={saving} showErrors={showErrors} />
    </div>
    <ConfigurationCard group={draft} working={saving} isDraft onConfigure={() => setDialog("configuration")} onEditFields={() => setDialog("fields")} />
    <div className="agent-ed__form tool-group__card-body tool-group__section">
      <ToolCategoriesField
        value={form.categories} onChange={(categories) => setForm((current) => ({ ...current, categories }))} module={form.module}
        disabled={saving} onBusyChange={setCreatingCategory}
      />
    </div>
    <div className="tool-group__card-foot">
      <button type="submit" className="agent-hub__btn agent-hub__btn--primary" disabled={saving || creatingCategory} aria-busy={saving}>
        {saving && <Spinner />}
        Create group
      </button>
    </div>
  </form>
    {dialog === "fields" && <ToolGroupFieldsDialog group={draft} onClose={() => setDialog(null)}
      onApply={(next) => { setValues(valuesKeptBySchemaChange(fields, next, values)); setFields(next); }} />}
    {dialog === "configuration" && <ToolGroupConfigurationDialog group={draft} onClose={() => setDialog(null)} onApply={setValues} />}
  </>;
}

/** What the group's settings are set to. Their values and the fields themselves are each changed in a dialog. */
function ConfigurationCard({
  group, working = false, isDraft = false, onConfigure, onEditFields
}: {
  group: ToolGroupRecord; working?: boolean; /** Part of the new group form, before the group exists. */ isDraft?: boolean;
  onConfigure: () => void; /** Left out when the fields cannot be changed. */ onEditFields?: () => void
}) {
  const className = isDraft ? "tool-group__section" : "agent-hub__card";
  const fields = configurationFields(group);
  const values = configurationValues(group);
  const editFields = onEditFields && <button type="button" className="agent-hub__btn agent-hub__btn--sm" aria-haspopup="dialog" disabled={working} title={working ? "Wait for Ozzy to finish" : undefined}
    onClick={onEditFields}>{fields.length ? "Edit fields" : <><Plus size={13} aria-hidden="true" />Add fields</>}</button>;
  if (!fields.length) {
    if (!onEditFields) return null;
    return <section className={className} aria-label="Configuration">
      <CardHead icon={<Settings2 size={15} />} title="Configuration" sub="Add fields if these tools need a URL or a secret.">{editFields}</CardHead>
    </section>;
  }
  const missing = missingSettings(group).map((field) => field.name);
  const needsSetup = groupSetup(group) === "needs-setup";
  return <section className={className} aria-label="Configuration">
    <CardHead
      icon={<Settings2 size={15} />} title="Configuration"
      sub={missing.length
        ? `Add ${countLabel(missing.length, "required setting")} to publish these tools.`
        : needsSetup ? "Check the values and save them to publish these tools." : "Shared by every agent that uses this group."}
    >
      <SetupPill group={group} />
      {editFields}
      <button
        type="button" className={`agent-hub__btn agent-hub__btn--sm${needsSetup && !isDraft ? " agent-hub__btn--primary" : ""}`}
        aria-haspopup="dialog" onClick={onConfigure}
      >
        {needsSetup ? "Set up" : "Edit values"}
      </button>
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
function ToolsCard({ tools, working, markOf, onOpen, onAdd, onAskOzzy }: { tools: ToolRecord[]; working: boolean; markOf: (tool: ToolRecord) => string; onOpen: (tool: string) => void; /** Left out when tools cannot be added. */ onAdd?: () => void; onAskOzzy: () => void }) {
  if (!tools.length) {
    return <EmptyState icon={<Wrench size={20} />} title={working ? "Ozzy is working" : "No tools yet"}
      action={!working && <div className="agent-hub__row">
        <button type="button" className="agent-hub__btn agent-hub__btn--primary" onClick={onAskOzzy}><Sparkles size={14} aria-hidden="true" />Ask Ozzy</button>
        <button type="button" className="agent-hub__btn" onClick={onAdd}><Plus size={14} aria-hidden="true" />Add tool</button>
      </div>}>{working ? "New tools show up here." : "Describe the tools you need to Ozzy, or write one yourself."}</EmptyState>;
  }
  return <section className="agent-hub__card" aria-label="Tools">
    <CardHead icon={<Wrench size={15} />} title="Tools" sub={`${countLabel(tools.length, "tool")} · ${tools.filter((tool) => tool.status === "active").length} active`}>
      {onAdd && <button type="button" className="agent-hub__btn agent-hub__btn--sm" onClick={onAdd}><Plus size={13} aria-hidden="true" />Add tool</button>}
    </CardHead>
    <div className="tool-group__rows">{tools.map((tool) => {
      const status = toolStatusPresentation(tool.status, tool.type);
      const mark = markOf(tool);
      const content = <>
        <span className="agent-hub__icon-tile agent-hub__icon-tile--sm" aria-hidden="true"><SolidMaterialSymbol name={tool.iconName?.trim() || "build"} size={16} /></span>
        <span className="agent-ed__row-copy"><span className="agent-ed__name" title={tool.name}>{displayNameOf(tool)}</span><span className="agent-hub__hint tools-hub__clip">{tool.description?.trim() || "No description yet."}</span></span>
        {mark && <span className="agent-hub__tag tool-group__mark">{mark}</span>}
        {tool.status !== "active" && <span className={`agent-hub__pill${status.pill}`}>{status.label}</span>}</>;
      // A planned tool has no code to show yet.
      if (isPlannedTool(tool)) return <div className="tool-group__row is-planned" key={tool.id}>{content}</div>;
      return <button type="button" className="tool-group__row" key={tool.id} onClick={() => onOpen(tool.name ?? "")}>{content}<ChevronRight size={14} aria-hidden="true" /></button>;
    })}</div>
  </section>;
}

/** Moves from one tool of the group to another without going back to the list. */
function ToolSwitcher({ tools, readOnly, markOf, current, onOpen }: { tools: ToolRecord[]; readOnly: boolean; markOf: (tool: ToolRecord) => string; current: string; onOpen: (tool: string) => void }) {
  return <SolidDropdownMenu>
    <SolidDropdownMenuTrigger asChild>
      <button type="button" className="agent-ed__icon-btn tool-group__switch" aria-label="Switch to another tool" title="Switch to another tool"><ChevronsUpDown size={14} aria-hidden="true" /></button>
    </SolidDropdownMenuTrigger>
    <SolidDropdownMenuContent align="start" className="agent-hub agent-ed__menu tool-group__menu">
      {tools.map((tool) => {
        const mark = markOf(tool);
        return <SolidDropdownMenuItem key={tool.id} aria-current={tool.name === current ? "page" : undefined} onSelect={() => onOpen(tool.name ?? "")}>
          <SolidMaterialSymbol name={tool.iconName?.trim() || "build"} size={16} aria-hidden="true" />
          <span className="tool-group__menu-name">{displayNameOf(tool)}</span>
          {mark && <span className="agent-hub__tag tool-group__mark">{mark}</span>}
          {tool.status !== "active" && <span className="agent-hub__hint">{toolStatusPresentation(tool.status, tool.type).label}</span>}
        </SolidDropdownMenuItem>;
      })}
      {!readOnly && current !== NEW_TOOL_PARAM && <><SolidDropdownMenuSeparator />
        <SolidDropdownMenuItem onSelect={() => onOpen(NEW_TOOL_PARAM)}><Plus size={14} /> Add tool</SolidDropdownMenuItem></>}
    </SolidDropdownMenuContent>
  </SolidDropdownMenu>;
}

/**
 * Tool group page: the group's tools and settings, or one of its tools across the whole page with `?tool=<name>`.
 * Ozzy slides in beside either on request. The conversation is about the whole group and stays open while switching tools.
 * A group that came with SolidX has none: only the values of its settings can be changed.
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
  const tools = sortedByDisplayName(group?.tools ?? []);
  const builtIn = isBuiltInGroup({ tools });
  const refetchGroup = React.useCallback(() => { if (!skip) void detail.refetch(); }, [skip, detail.refetch]);
  const links = agentToolApi.useGetSolidEntitiesQuery(groupAgentsQuery(groupId), { skip, refetchOnMountOrArgChange: true });
  /** The chat can change the group and link its tools to agents. */
  const refetchAll = React.useCallback(() => {
    if (skip) return;
    void detail.refetch(); void links.refetch();
  }, [skip, detail.refetch, links.refetch]);
  const agents = agentsFromLinks(links.currentData?.records);

  const { chatBoot, working, sessionId, turnEndedWithoutRecord, handleAgentEvent } = useDraftChat({
    recordId: groupId, record: group, fetchedAt: detail.fulfilledTimeStamp, refetch: refetchAll, idFromPath: toolGroupIdFromPath, onDrafted,
    canSaveSession: !builtIn, saveSession: saveGroupSession,
  });

  const [params, setParams] = useSearchParams();
  const toolParam = group ? params.get("tool") ?? "" : "";
  /** The open tool. Its id finds it again when it is renamed, or before the group has loaded it. */
  const openTool = React.useRef<{ id: number; name: string } | null>(null);
  const isNewTool = toolParam === NEW_TOOL_PARAM && !builtIn;
  const listed = tools.find((tool) => tool.name === toolParam);
  const openToolId = listed?.id ?? (toolParam && openTool.current?.name === toolParam ? openTool.current.id : null);
  const [editorKey, keepEditor] = useDraftScreenKey(isNewTool ? "new" : String(openToolId ?? ""));
  /** Opening a tool or going back is a step the browser's Back button can undo. A rename is not. */
  const setToolParam = (tool: string, replace = true) => {
    const next = new URLSearchParams(params);
    if (tool) next.set("tool", tool); else next.delete("tool");
    setParams(next, { replace });
  };
  React.useEffect(() => {
    if (listed) { openTool.current = { id: listed.id, name: toolParam }; return; }
    const renamed = openToolId !== null && tools.find((tool) => tool.id === openToolId);
    if (renamed && renamed.name) { openTool.current = { id: renamed.id, name: renamed.name }; setToolParam(renamed.name); }
  }, [group, toolParam]);

  const [ozzyOpen, setOzzyOpen] = React.useState(() => ozzyStartsOpen(isNew, Boolean(initialPrompt)));
  const ozzyOpenedForNew = React.useRef(false);

  /** Stays the same while switching tools, so their Arguments or Details can be compared. */
  const [toolTab, setToolTab] = React.useState("code");

  // Leaving a tool with unsaved changes asks first.
  const [toolDirty, setToolDirty] = React.useState(false);
  const [leavingFor, setLeavingFor] = React.useState<string | null>(null);
  const openToolParam = (tool: string) => {
    if (tool === NEW_TOOL_PARAM) setToolTab("code");
    // Ozzy is there when something new starts, and leaves again when nothing came of it.
    if (tool === NEW_TOOL_PARAM && !ozzyOpen && ozzyStartsOpen(true)) { ozzyOpenedForNew.current = true; setOzzyOpen(true); }
    else if (ozzyOpenedForNew.current) { ozzyOpenedForNew.current = false; if (!sessionId) setOzzyOpen(false); }
    setToolParam(tool, false);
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

  /** Back to the group's overview. */
  const handleToolDeleted = () => {
    openTool.current = null;
    setToolDirty(false);
    setToolParam("");
    refetchGroup();
    void links.refetch();
  };

  const inputContext = React.useMemo(() => ({ mode: "tool-group", toolGroupId: groupId, ...(openToolId !== null && { openToolId }) }), [groupId, openToolId]);

  /** The tools as they were when Ozzy started its latest turn, to mark what that turn added or changed. */
  const [before, setBefore] = React.useState<Map<number, string | undefined> | null>(null);
  React.useEffect(() => { if (working && group) setBefore(new Map(tools.map((tool) => [tool.id, tool.updatedAt]))); }, [working]);
  // The turn that led here began before any group was open. The tools it created carry its session.
  const startedNew = React.useRef(isNew).current;
  React.useEffect(() => {
    if (startedNew && group && !before && sessionId) setBefore(new Map(tools.filter((tool) => tool.proposalSessionId !== sessionId).map((tool) => [tool.id, tool.updatedAt])));
  }, [group]);
  const markOf = (tool: ToolRecord) => !before ? "" : !before.has(tool.id) ? "New" : before.get(tool.id) !== tool.updatedAt ? "Changed" : "";

  const [headerSlot, setHeaderSlot] = React.useState<HTMLElement | null>(null);
  const toolOpen = Boolean(group) && (isNewTool || openToolId !== null);
  // Coming back from a tool, the group slides in from the other side.
  const wasInTool = React.useRef(false);
  if (toolOpen) wasInTool.current = true;

  const [dialog, setDialog] = React.useState<"configuration" | "fields" | "edit" | "delete" | null>(null);
  const openCreated = (createdId: number) => navigate(toolGroupPath(createdId), { replace: true, state: null });

  if (!validId) {
    return <main className="agent-hub agent-hub-page"><div className="agent-hub__empty" role="alert">This tool group link is not valid. <Link to={TOOLS_HUB_PATH}>Back to tool groups</Link></div></main>;
  }

  const groupTitle = group ? groupLabel(group) : isNew ? "New tool group" : detail.isError ? "Tool group" : "Loading…";
  /** Changing a tool does not touch the group's own date. */
  const lastChange = [group?.updatedAt, ...tools.map((tool) => tool.updatedAt)].filter((date): date is string => Boolean(date)).sort().pop();
  const toolTitle = isNewTool ? "New tool" : listed ? displayNameOf(listed) : toolParam;
  const canDelete = Boolean(group) && !builtIn;
  const configuration = group && <ConfigurationCard group={group} working={working} onConfigure={() => setDialog("configuration")} onEditFields={builtIn ? undefined : () => setDialog("fields")} />;
  const needsSetup = Boolean(group) && groupSetup(group!) === "needs-setup";
  const ozzyToggle = !builtIn && <OzzyToggle open={ozzyOpen} working={working} onOpenChange={(open) => { ozzyOpenedForNew.current = false; setOzzyOpen(open); }} />;
  return <main className="agent-editor agent-editor--agent agent-hub">
    <PageTopBar>
      <nav className="agent-proposal__crumbs" aria-label="Breadcrumb">
        <Link to={TOOLS_HUB_PATH}>Tool groups</Link><ChevronRight size={13} aria-hidden="true" />
        {toolOpen
          ? <><Link to={toolGroupPath(group!.id)} onClick={(event) => { if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); showTool(""); }}>{groupTitle}</Link>
            <ChevronRight size={13} aria-hidden="true" /><b className="agent-ed__clip">{toolTitle}</b></>
          : <b className="agent-ed__clip">{groupTitle}</b>}
      </nav>
      {working && <WorkingStatus />}
    </PageTopBar>

    {/* An open tool puts its own header here. */}
    <div className="agent-ed__bar" ref={setHeaderSlot}>{!toolOpen && <header className="agent-ed__top tool-group__top">
      <button type="button" className="agent-ed__icon-btn" aria-label="Back to tool groups" title="Back to tool groups" onClick={() => navigate(TOOLS_HUB_PATH)}><ChevronLeft size={16} /></button>
      <ToolGroupIcon group={group ?? {}} />
      <div className="tool-group__title">
        <div className="agent-ed__identity"><h1 title={groupTitle}>{groupTitle}</h1>
          {group?.categories?.map((category) => <span className="agent-hub__tag" key={category.id}>{category.name}</span>)}</div>
        {(group || isNew) && <p className="agent-hub__hint" title={group?.description?.trim() || undefined}>
          {group ? group.description?.trim() || "No description yet." : working ? "The group opens here when Ozzy has created it." : "Describe the tools to Ozzy, or fill in the group yourself."}</p>}
      </div>
      <div className="agent-ed__actions">
        {group && builtIn && <span className="agent-hub__tag" title="SolidX keeps this group up to date. You can change its settings, not the group itself.">Built-in</span>}
        {group && !builtIn && <button type="button" className="agent-hub__btn agent-hub__btn--sm" aria-haspopup="dialog" onClick={() => setDialog("edit")}><Pencil size={13} aria-hidden="true" />Edit</button>}
        {!detail.isError && (group || isNew) && ozzyToggle}
        {canDelete && <SolidDropdownMenu>
          <SolidDropdownMenuTrigger asChild>
            <button type="button" className="agent-ed__icon-btn" aria-label="More actions" title={working ? "Wait for Ozzy to finish" : "More actions"} disabled={working}><Ellipsis size={16} aria-hidden="true" /></button>
          </SolidDropdownMenuTrigger>
          <SolidDropdownMenuContent align="end" className="agent-hub agent-ed__menu">
            <SolidDropdownMenuItem className="is-danger" disabled={!links.currentData || links.isError} onSelect={() => { refetchGroup(); setDialog("delete"); }}><Trash2 size={14} /> Delete group</SolidDropdownMenuItem>
          </SolidDropdownMenuContent>
        </SolidDropdownMenu>}
      </div>
    </header>}</div>

    <div className="agent-ed__work">
      <div className="agent-ed__main">{toolOpen ? <ToolProposalScreen key={editorKey} id={isNewTool ? "new" : String(openToolId)} onDrafted={keepEditor}
        inGroup={{
          groupId: group!.id,
          groupName: groupTitle,
          headerSlot,
          switcher: tools.length > (isNewTool ? 0 : 1) && <ToolSwitcher tools={tools.filter((tool) => !isPlannedTool(tool))} readOnly={builtIn} markOf={markOf} current={toolParam} onOpen={showTool} />,
          ozzyToggle,
          ozzyOpen,
          onCloseOzzy: () => setOzzyOpen(false),
          version: `${listed?.updatedAt} ${group!.updatedAt}`,
          working,
          tab: toolTab,
          onTabChange: setToolTab,
          onDirtyChange: setToolDirty,
          onSaved: handleToolSaved,
          onDeleted: handleToolDeleted,
          onClose: () => showTool("")
        }} />
      : <div className={`agent-ed__body tool-group__view${wasInTool.current ? " is-back" : ""}`}><div className="tool-group__content">
        {toolParam && group && <div className="agent-ed__callout is-warn" role="status"><span className="agent-ed__row-copy">There is no tool named {toolParam} in this group. It may have been renamed or deleted.</span></div>}
        {detail.isError ? <EmptyState alert icon={<Wrench size={20} />} title="This tool group could not be loaded" action={<button type="button" className="agent-hub__btn" onClick={refetchGroup}>Try again</button>}>It may have been deleted.</EmptyState>
          : isNew ? <>
            {turnEndedWithoutRecord && !working && <div className="agent-ed__callout is-warn" role="status"><span className="agent-ed__row-copy">Ozzy has not created the group yet. Reply in the chat to answer its questions or ask it to create the group.</span></div>}
            {working ? <div className="agent-hub__card agent-proposal__bp-card">
              <BlueprintSection label="Group"><SkeletonLines /></BlueprintSection>
              <BlueprintSection label="Configuration"><SkeletonLines /></BlueprintSection>
              <BlueprintSection label="Tools"><SkeletonLines count={3} /></BlueprintSection>
            </div> : <NewGroupCard onCreated={openCreated} />}
          </>
          : !group ? <SkeletonRows label="Loading the tool group" />
          : <>
            {/* Settings come first only while the tools cannot work without them. */}
            {needsSetup && configuration}
            <ToolsCard tools={tools} working={working} markOf={markOf} onOpen={showTool} onAdd={builtIn ? undefined : () => showTool(NEW_TOOL_PARAM)} onAskOzzy={() => setOzzyOpen(true)} />
            {!needsSetup && configuration}
            <section className="agent-hub__card" aria-label="Used by">
              <CardHead icon={<Bot size={15} />} title="Used by" sub={links.isError || !links.currentData ? undefined : agents.length ? countLabel(agents.length, "agent") : "No agent uses these tools yet."} />
              {links.isError ? <p className="agent-ed__error tool-group__card-body" role="alert">Agents could not be loaded.</p>
                : agents.length > 0 && <div className="tool-group__rows">{agents.map((agent) => {
                  const status = agentStatusPresentation(agent.status);
                  return <Link className="tool-group__row" key={agent.id} to={agent.status === "proposed" ? agentProposalPath(agent.id) : agentEditorPath(agent.id)}>
                    <span className="agent-ed__row-copy">{agent.title?.trim() || agent.name}</span><span className={`agent-hub__pill agent-hub__pill--${status.tone}`}>{status.label}</span><ChevronRight size={14} aria-hidden="true" /></Link>;
                })}</div>}
            </section>
            <p className="agent-hub__hint tool-group__updated">Updated {relativeTime(lastChange)}</p>
          </>}
      </div></div>}</div>
      {!builtIn && <OzzyDock open={ozzyOpen} onOpenChange={(open) => { ozzyOpenedForNew.current = false; setOzzyOpen(open); }} chat={{ chatBoot, handleAgentEvent }} inputContext={inputContext} initialPrompt={initialPrompt} failed={detail.isError} />}
    </div>
    <EditorModal open={leavingFor !== null} title="Discard your changes?" onClose={() => setLeavingFor(null)}
      footer={<><button type="button" className="agent-hub__btn agent-hub__btn--ghost" onClick={() => setLeavingFor(null)}>Keep editing</button>
        <button type="button" className="agent-hub__btn agent-hub__btn--danger" onClick={() => { setToolDirty(false); openToolParam(leavingFor ?? ""); setLeavingFor(null); }}>Discard changes</button></>}>
      <p className="agent-ed__modal-text">{isNewTool ? "This new tool" : <b>{toolTitle}</b>} has changes you have not saved.</p>
    </EditorModal>
    {group && dialog === "configuration" && <ToolGroupConfigurationDialog group={group} onClose={() => setDialog(null)} onSaved={refetchGroup} />}
    {group && dialog === "fields" && <ToolGroupFieldsDialog group={group} onClose={() => setDialog(null)} onSaved={refetchGroup} />}
    {group && dialog === "delete" && <DeleteGroupDialog group={group} tools={tools} agents={agents} onClose={() => setDialog(null)} onDeleted={() => navigate(TOOLS_HUB_PATH, { replace: true })} onFailed={refetchGroup} />}
    {group && dialog === "edit" && <EditGroupDialog group={group} onClose={() => setDialog(null)} onSaved={refetchGroup} />}
  </main>;
}
