import React from "react";
import { useDispatch } from "react-redux";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Bot, ChevronRight, History, KeyRound, ListTree, Play, Rocket, TriangleAlert, X } from "lucide-react";
import { solidPatch, solidPost } from "../../../../../http/solidHttp";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { showToast } from "../../../../../redux/features/toastSlice";
import { SolidMaterialSymbol } from "../../../../../components/common/SolidMaterialSymbol";
import { SolidCodeEditor, SolidIconPicker } from "../../../../../components/shad-cn-ui";
import { SolidAgentEmbedded } from "../../../../../components/core/solid-agent/SolidAgentEmbedded";
import { AgentHubModuleField, agentHubModuleFrom, agentHubModulePayload } from "../AgentHubModuleField";
import { AgentHubTagsField, agentHubTagsFrom, agentHubTagsPayload } from "../AgentHubTagsField";
import { AgentToolActivationDialog, CheckStep, errorMessage, unwrapReport, type Report } from "../AgentToolActivationDialog";
import { agentEditorPath, agentProposalPath, agentStatusPresentation } from "./agentHubData";
import { EditorField } from "./AgentEditorParts";
import { EditorModal, EditorSelect, EditorTabs, EmptyState, Segmented, Spinner } from "./EditorKit";
import { ToolGroupConfigurationDialog } from "./ToolGroupConfigurationDialog";
import {
  agentsFromLinks, checksumOf, configurationFields, groupLabel, groupSetup, recordFrom, toolGroupPath, isBuiltInTool, toolEditorPath, toolIdFromProposalPath, toolProposalPath, TOOLS_HUB_PATH, toolStatusPresentation,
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
    name: tool?.name ?? "", description: tool?.description ?? "", iconName: tool?.iconName ?? "", sourceCode: tool?.sourceCode ?? "", type: tool?.type ?? "custom",
    module: agentHubModuleFrom(tool?.module), tags: agentHubTagsFrom(tool?.tags),
    /** An existing group's id, or NEW_GROUP to create one named after the tool. */
    group: tool ? String(tool.toolGroup?.id ?? "") : String(newToolGroupId ?? NEW_GROUP), categoryId: "",
  };
}
const formKey = (form: FormState) => JSON.stringify([form.name, form.description, form.iconName, form.sourceCode, form.type, form.module?.id ?? null, form.tags.map((tag) => tag.id).sort(), form.group, form.categoryId]);

/**
 * Tool page: Solid Native on the left, the tool's code and details beside it. Checks open in a drawer below them. On `propose/new` Solid
 * Native (or the form) creates the tool and its group. The conversation works like the proposed agent page: each tool has its own conversation, so opening another one remounts the page,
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
  /** Changes when the group page has loaded a newer version of the tool or the group. */
  version: string;
  working: boolean;
  /** The open tab. The group page keeps it, so it stays the same when switching tools. */
  tab: string;
  onTabChange: (tab: string) => void;
  onDirtyChange: (dirty: boolean) => void;
  /** The tool or its group's configuration was saved. `groupId` is 0 for a tool without a group. */
  onSaved: (tool?: { id: number; name: string; groupId: number }) => void;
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
  const groupOptions = (groups.data?.records ?? []) as ToolGroupRecord[];
  const links = agentToolApi.useGetSolidEntitiesQuery(
    `offset=0&limit=1000&filters[agentToolRegistry][id][$eq]=${toolId}&populate[0]=agentRegistry`, { skip: !toolId || !validId, refetchOnMountOrArgChange: true });
  const agents = agentsFromLinks(links.currentData?.records);
  const liveAgents = agents.filter((agent) => agent.status === "active");
  const agentsKnown = isNew || (Boolean(links.currentData) && !links.isError);

  // Tools used by live agents keep the conversation they have: saving a tool moves those agents back to draft.
  const chat = useDraftChat({
    recordId: toolId, record: tool, fetchedAt: detail.fulfilledTimeStamp, refetch: refetchTool, idFromPath: toolIdFromProposalPath, onDrafted,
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
  React.useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  React.useEffect(() => { inGroup?.onDirtyChange(dirty); }, [dirty]);

  const [ownTab, setOwnTab] = React.useState("code");
  const [tab, setTab] = inGroup ? [inGroup.tab, inGroup.onTabChange] : [ownTab, setOwnTab];
  const [drawer, setDrawer] = React.useState<"checks" | "test" | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [configuring, setConfiguring] = React.useState(false);
  const [creatingTag, setCreatingTag] = React.useState(false);
  const [showErrors, setShowErrors] = React.useState(false);
  const [confirm, setConfirm] = React.useState<"save" | "publish" | null>(null);
  const [publishing, setPublishing] = React.useState<{ id: number; checksum: string; name: string } | null>(null);
  const [report, setReport] = React.useState<Report | null>(null);
  const [checking, setChecking] = React.useState(false);
  // A result only describes the code it ran on.
  const savedSource = React.useRef(tool?.sourceCode);
  savedSource.current = tool?.sourceCode;
  React.useEffect(() => { setReport(null); }, [tool?.sourceCode]);

  const builtIn = Boolean(tool && isBuiltInTool(tool));
  const loading = !isNew && !tool && !detail.isError;
  const readOnly = builtIn || loading || detail.isError || saving;
  const status = toolStatusPresentation(tool?.status);
  const createsGroup = form.group === NEW_GROUP;
  const categories = categoryApi.useGetSolidEntitiesQuery(LIST_QUERY, { skip: !createsGroup, refetchOnMountOrArgChange: true });
  // The tool's own group is the fresher copy: it is loaded again while Solid Native works.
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

  const save = async (): Promise<ProposedTool | null> => {
    const problems = Object.values(errors).filter(Boolean);
    if (problems.length) {
      setShowErrors(true);
      setTab(errors.sourceCode ? "code" : "details");
      dispatch(showToast({ severity: "error", summary: "Something is missing", detail: problems.join(" ") }));
      return null;
    }
    setSaving(true);
    try {
      const name = form.name.trim();
      const description = form.description.trim();
      // The API trims it too. Publishing compares checksums, so both sides need the same text.
      const sourceCode = form.sourceCode.trim();
      let groupId = Number(form.group);
      if (createsGroup) {
        groupId = recordFrom(await solidPost("/agent-tool-group", {
          name, title: name, description, iconName: form.iconName || null, moduleUserKey: "solid-core", categoriesIds: [Number(form.categoryId)], categoriesCommand: "set",
        }))?.id;
        if (!groupId) throw new Error("The group could not be created.");
        // Keep it, so trying again after a failure below does not create a second group.
        set({ group: String(groupId), categoryId: "" });
        void groups.refetch();
      }
      const payload = {
        name, description, iconName: form.iconName || null, sourceCode, type: form.type, ...(groupId && { toolGroupId: groupId }),
        ...agentHubTagsPayload(form.tags), ...(form.module ? agentHubModulePayload(form.module) : isNew ? { moduleUserKey: "solid-core" } : {}),
      };
      const savedId = toolId ?? recordFrom(await solidPost("/agent-tool-registry", { ...payload, status: "inactive" }))?.id;
      if (!savedId) throw new Error("The tool was saved but could not be opened. Open it from the Tools list.");
      if (toolId) await solidPatch(`/agent-tool-registry/${toolId}`, payload);
      const written = { ...form, name, description, sourceCode, group: groupId ? String(groupId) : "", categoryId: "" };
      setSaved(written);
      setForm(written);
      setShowErrors(false);
      dispatch(toolApi.util.invalidateTags([{ type: "agentToolRegistry", id: "LIST" }]));
      dispatch(showToast({ severity: "success", summary: "Tool saved", detail: `${name} was saved.` }));
      if (toolId) { refetchTool(); void links.refetch(); }
      if (inGroup) inGroup.onSaved({ id: savedId, name, groupId });
      else if (!toolId) { onDrafted(savedId); navigate(toolProposalPath(savedId), { replace: true, state: null }); }
      return { ...tool, id: savedId, name, sourceCode };
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Tool not saved", detail: errorMessage(error) }));
      return null;
    } finally {
      setSaving(false);
    }
  };

  // Publishing runs the configuration and initialization checks on the saved code, then turns the tool on.
  const publish = async () => {
    const target = dirty || isNew ? await save() : tool;
    if (!target) return;
    try {
      // The API retries a tool that failed to load only once it is a draft again.
      if (target.status === "load_failed") await solidPatch(`/agent-tool-registry/${target.id}`, { status: "inactive" });
      setPublishing({ id: target.id, checksum: await checksumOf(target.sourceCode ?? ""), name: target.name ?? "" });
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Tool not published", detail: errorMessage(error) }));
    }
  };
  const requestSave = () => liveAgents.length ? setConfirm("save") : void save();
  const requestPublish = () => {
    if (needsSetup) {
      dispatch(showToast({ severity: "warn", summary: "Configuration needed", detail: `Fill in the configuration of ${groupLabel(chosenGroup!)} before publishing.` }));
      setConfiguring(true);
      return;
    }
    if (liveAgents.length) setConfirm("publish"); else void publish();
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
  const waitHint = working ? "Wait for Solid Native to finish" : undefined;
  const checksHint = isNew ? "Save the tool first." : dirty ? "Save your changes first. Checks run on the saved code." : "Runs the tool's own configuration and initialization checks. Nothing is published.";
  // Opens the drawer either way: when the checks cannot run yet, it says why.
  const checksButton = <button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={loading || detail.isError || checking || saving || working} aria-busy={checking} title={waitHint}
    onClick={() => { setDrawer("checks"); if (tool && !dirty) void runChecks(); }}>{checking ? <Spinner /> : <Play size={13} aria-hidden="true" />}{checking ? "Checking…" : "Run checks"}</button>;

  const statusPill = !loading && !detail.isError && <span className={`agent-hub__pill tool-studio__pill${status.pill}`}>{status.label}</span>;
  const identity = <>
    <button type="button" className="tool-studio__icon" aria-label="Change tool icon" title="Change tool icon" disabled={readOnly} onClick={() => setTab("details")}><SolidMaterialSymbol name={form.iconName.trim() || "build"} size={16} aria-hidden="true" /></button>
    <b className={form.name.trim() ? "agent-ed__mono-name" : undefined}>{form.name.trim() || (loading ? "Loading…" : "New tool")}</b>
    {statusPill}
  </>;
  const actions = <div className="agent-hub__row tool-studio__actions">
    {builtIn ? <span className="agent-hub__tag">Built-in, read only</span> : <>
      {checksButton}
      <button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={blocked || !dirty} aria-busy={saving} title={waitHint} onClick={requestSave}>{saving && <Spinner />}{tool?.status === "active" ? "Save" : "Save draft"}</button>
      <button type="button" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm" disabled={blocked || Boolean(publishing) || (tool?.status === "active" && !dirty)} title={waitHint} onClick={requestPublish}><Rocket size={13} aria-hidden="true" />Publish tool</button>
    </>}
  </div>;
  const Root = inGroup ? "div" : "main";

  return <Root className={inGroup ? "tool-studio tool-studio--in-group" : "agent-hub agent-proposal tool-studio"}>
    {inGroup ? <header className="tool-studio__head">{identity}{actions}</header> : <header className="agent-proposal__top">
      <nav className="agent-proposal__crumbs" aria-label="Breadcrumb">
        <Link to={TOOLS_HUB_PATH}>Tool groups</Link><ChevronRight size={13} aria-hidden="true" />
        {crumbGroup && <><Link to={toolGroupPath(crumbGroup.id)}>{groupLabel(crumbGroup)}</Link><ChevronRight size={13} aria-hidden="true" /></>}
        {identity}
      </nav>
      {actions}
    </header>}

    <div className="agent-proposal__body">
      {!builtIn && !inGroup && <section className="agent-proposal__chat" aria-label="Solid Native conversation">
        {chat.chatBoot ? <SolidAgentEmbedded title="Solid Native" height="100%" inputContext={inputContext} initialPrompt={chat.chatBoot.sessionId ? undefined : initialPrompt}
          initialSessionId={chat.chatBoot.sessionId} startFresh onAgentEvent={chat.handleAgentEvent} />
          : <div className="agent-hub__empty" style={{ margin: 24 }} role="status">{detail.isError ? "The conversation could not be opened." : "Opening the conversation…"}</div>}
      </section>}

      <section className="tool-studio__code" aria-label="Tool">
        <div className="tool-studio__bar"><EditorTabs label="Tool sections" value={tab} onChange={setTab} tabs={[
          { value: "code", label: "tool.py", problem: Boolean(shownError("sourceCode")) },
          { value: "arguments", label: "Arguments" },
          { value: "secrets", label: "Secrets", count: secrets.length || undefined, problem: Boolean(report?.config.missingSecrets?.length) },
          { value: "details", label: "Details", problem: (["name", "description", "category"] as const).some((key) => shownError(key)) },
          { value: "versions", label: "Versions" },
          { value: "used", label: "Used by", count: agents.length || undefined },
        ]} /></div>
        {detail.isError && <div className="agent-ed__callout is-err tool-studio__notice" role="alert"><span className="agent-ed__row-copy">This tool could not be loaded. It may have been deleted.</span><Link to={TOOLS_HUB_PATH}>Back to tool groups</Link></div>}
        {tool?.status === "load_failed" && <div className="agent-ed__callout is-err tool-studio__notice" role="alert"><span className="agent-ed__row-copy">{tool.lastLoadError || "Agent Hub could not load this tool."}</span></div>}
        {outdated && dirty && <div className="agent-ed__callout is-warn tool-studio__notice" role="status"><span className="agent-ed__row-copy">This tool was changed while you were editing. Saving replaces the newer version.</span>
          <button type="button" className="agent-ed__link" onClick={takeLatest}>Use the newer version</button></div>}
        {isNew && chat.turnEndedWithoutRecord && !working && <div className="agent-ed__callout is-warn tool-studio__notice" role="status"><span className="agent-ed__row-copy">Solid Native has not created the tool yet. Reply in the chat to answer its questions or ask it to create the tool.</span></div>}

        {needsSetup && !working && <div className="tool-studio__setup" role="status"><TriangleAlert size={14} aria-hidden="true" /><span className="agent-ed__row-copy">{groupLabel(chosenGroup!)} needs setup before you can publish this tool.</span>
          <button type="button" className="agent-ed__link" aria-haspopup="dialog" onClick={() => setConfiguring(true)}>Configuration</button></div>}

        {tab === "code" && <div className="tool-studio__editor"><SolidCodeEditor className="tool-studio__monaco" language="python" height="100%" fontSize={12} value={form.sourceCode} readOnly={readOnly}
          onMount={(editor) => editor.updateOptions({ padding: { top: 10, bottom: 16 } })} onChange={(value) => set({ sourceCode: value ?? "" })} /></div>}
        {tab === "arguments" && <div className="tool-studio__pane"><EmptyState icon={<ListTree size={20} />} title="Not available yet">Arguments come from the Args class in tool.py. Edit them there for now.</EmptyState></div>}
        {tab === "versions" && <div className="tool-studio__pane"><EmptyState icon={<History size={20} />} title="Not available yet"
          action={toolId !== null && <Link className="agent-hub__btn" to={toolEditorPath(toolId)}>Open change history</Link>}>Saved versions are not available yet. The change history shows who changed what.</EmptyState></div>}
        {tab === "secrets" && <div className="tool-studio__pane">{builtIn
          ? <EmptyState icon={<KeyRound size={20} />} title="Not shown here">Built-in tools do not list their secrets here.</EmptyState>
          : secrets.length ? <><p className="agent-hub__meta">Secrets this tool asks for. Add their values in Secrets, using the same key.</p>
            <div className="agent-hub__card agent-ed__rows">{secrets.map((name) => {
              const missing = report?.config.missingSecrets?.includes(name);
              return <div className="agent-ed__row agent-ed__row--tight" key={name}><KeyRound size={14} aria-hidden="true" /><span className="agent-ed__row-copy agent-hub__mono">{name}</span>
                <span className={`agent-hub__pill${missing ? " agent-ed__pill--error" : " agent-hub__pill--ok"}`}>{missing ? "Missing" : "Available"}</span></div>;
            })}</div></>
          : report?.config.status === "passed" ? <EmptyState icon={<KeyRound size={20} />} title="No secrets needed">This tool does not ask for any secrets.</EmptyState>
          : <EmptyState icon={<KeyRound size={20} />} title={report ? "The check did not pass" : "See which secrets it needs"} action={checksButton}>{report ? report.config.message : checksHint}</EmptyState>}</div>}
        {tab === "details" && <div className="tool-studio__pane"><div className="agent-ed__form">
          <div className="agent-ed__icon-picker"><span className="agent-hub__icon-tile agent-hub__icon-tile--lg" aria-hidden="true"><SolidMaterialSymbol name={form.iconName.trim() || "build"} size={22} /></span>
            {!readOnly && <SolidIconPicker value={form.iconName} onChange={(iconName: string) => set({ iconName })} />}</div>
          <EditorField label="Name" required hint="Must match the tool's function name in tool.py." error={shownError("name")}><input className="agent-ed__input agent-ed__input--mono" value={form.name} disabled={readOnly} aria-invalid={Boolean(shownError("name"))} onChange={(event) => set({ name: event.target.value })} /></EditorField>
          <EditorField label="Description" required hint="Agents read this to decide when to use the tool." error={shownError("description")}><textarea className="agent-ed__input" rows={3} value={form.description} disabled={readOnly} aria-invalid={Boolean(shownError("description"))} onChange={(event) => set({ description: event.target.value })} /></EditorField>
          <EditorField label="Group" required={isNew} hint={createsGroup ? "A new group with the same name as the tool." : "Tools in a group share its configuration."}>
            <EditorSelect label="Group" value={String(form.group)} disabled={readOnly} onChange={(group) => set({ group, categoryId: "" })} options={[
              ...(saved.group ? [] : [{ value: "", label: "Not in a group yet" }]),
              ...(builtIn ? [] : [{ value: NEW_GROUP, label: "New group for this tool" }]),
              ...(chosenGroup && !groupOptions.some((group) => group.id === chosenGroup.id) ? [chosenGroup, ...groupOptions] : groupOptions).map((group) => ({ value: String(group.id), label: groupLabel(group) })),
            ]} /></EditorField>
          {createsGroup && <EditorField label="Category of the new group" required error={shownError("category")}>
            <EditorSelect label="Category of the new group" value={String(form.categoryId)} disabled={readOnly} invalid={Boolean(shownError("category"))} onChange={(categoryId) => set({ categoryId })}
              options={[{ value: "", label: "Pick a category" }, ...((categories.data?.records ?? []) as NamedRecord[]).map((category) => ({ value: String(category.id), label: category.name ?? "" }))]} /></EditorField>}
          {chosenGroup && <div className="agent-ed__field"><div className="agent-hub__row agent-ed__between"><span className="agent-ed__label">Group configuration</span>
            {settings.length > 0 && <button type="button" className="agent-hub__btn agent-hub__btn--sm" aria-haspopup="dialog" onClick={() => setConfiguring(true)}>Configuration</button>}</div>{settings.length
            ? <div className="tool-studio__settings">{settings.map((field) => <span className="agent-hub__chip" key={field.name} title={field.description}>{field.displayName || field.name}{field.required && <span className="agent-hub__tag">Required</span>}</span>)}</div>
            : <span className="agent-hub__hint">This group has no configuration.</span>}</div>}
          {!builtIn && <EditorField label="Type"><EditorSelect label="Type" value={form.type} disabled={readOnly} onChange={(type) => set({ type })}
            options={[{ value: "custom", label: "Custom" }, { value: "thirdparty", label: "Third party" }]} /></EditorField>}
          <AgentHubModuleField native={false} className="agent-ed__field" value={form.module} onChange={(module) => set({ module })} disabled={readOnly} />
          {isNew && !form.module && <p className="agent-hub__hint">Without a module the tool is saved in Solid Core.</p>}
          <AgentHubTagsField value={form.tags} onChange={(tags) => set({ tags })} module={form.module} disabled={readOnly} onBusyChange={setCreatingTag} />
          {toolId !== null && !detail.isError && <Link className="agent-ed__link" to={toolEditorPath(toolId)}>Sessions and change history</Link>}
        </div></div>}
        {tab === "used" && <div className="tool-studio__pane">{links.isError ? <p className="agent-ed__error" role="alert">Agents could not be loaded.</p>
          : !agentsKnown ? <p className="agent-hub__meta" role="status">Loading…</p>
          : agents.length ? <div className="agent-hub__card tool-group__agents">{agents.map((agent) => <Link className="tool-studio__agent" key={agent.id} to={agent.status === "proposed" ? agentProposalPath(agent.id) : agentEditorPath(agent.id)}>
            <span className="agent-ed__clip">{agent.title?.trim() || agent.name}</span><span className={`agent-hub__pill agent-hub__pill--${agentStatusPresentation(agent.status).tone}`}>{agentStatusPresentation(agent.status).label}</span></Link>)}</div>
          : <EmptyState icon={<Bot size={20} />} title="Not used yet">Add this tool to an agent from the agent's Tools tab.</EmptyState>}</div>}

        {drawer && <section className="tool-studio__drawer" aria-label="Checks and test">
          <div className="tool-studio__drawer-head"><Segmented label="Drawer" value={drawer} onChange={setDrawer} options={[{ value: "checks", label: "Checks" }, { value: "test", label: "Test" }]} />
            <button type="button" className="agent-ed__icon-btn" aria-label="Close" title="Close" onClick={() => setDrawer(null)}><X size={15} /></button></div>
          <div className="tool-studio__drawer-body" aria-live="polite">{drawer === "test"
            ? <p className="agent-hub__meta">Running a tool with your own input is not available yet. Checks tell you whether it loads and can start.</p>
            : report && !dirty ? <div className="tool-studio__checks"><CheckStep number={1} title="Configuration" step={report.config} /><CheckStep number={2} title="Initialization" step={report.init} /></div>
            : <p className="agent-hub__meta">{checking ? "Running the checks…" : checksHint}</p>}</div>
        </section>}
      </section>

    </div>

    <EditorModal open={confirm !== null} title={confirm === "publish" ? "Publish this tool?" : "Save these changes?"} onClose={() => setConfirm(null)}
      footer={<><button type="button" className="agent-hub__btn agent-hub__btn--ghost" onClick={() => setConfirm(null)}>Cancel</button>
        <button type="button" className="agent-hub__btn agent-hub__btn--primary" onClick={() => { const next = confirm; setConfirm(null); void (next === "publish" ? publish() : save()); }}>{confirm === "publish" ? "Publish" : "Save"}</button></>}>
      <p className="agent-ed__modal-text">Live agents that use this tool go back to draft until you publish them again: <b>{liveAgents.map((agent) => agent.title?.trim() || agent.name).join(", ")}</b>.</p>
    </EditorModal>
    {configuring && chosenGroup && <ToolGroupConfigurationDialog group={chosenGroup} onClose={() => setConfiguring(false)} onSaved={() => { refetchTool(); void groups.refetch(); inGroup?.onSaved(); }} />}
    {publishing && <AgentToolActivationDialog open toolId={publishing.id} checksum={publishing.checksum} toolName={publishing.name}
      onOpenChange={(open) => { if (!open) { setPublishing(null); refetchTool(); void links.refetch(); inGroup?.onSaved(); } }}
      onActivated={async () => { await solidPatch(`/agent-tool-registry/${publishing.id}`, { status: "active", checksum: publishing.checksum }); }} />}
  </Root>;
}
