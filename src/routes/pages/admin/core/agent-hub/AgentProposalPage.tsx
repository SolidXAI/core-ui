import React from "react";
import { useDispatch } from "react-redux";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { CalendarClock, ChevronRight, FlaskConical, MessagesSquare, Pencil, Plus, Rocket, X } from "lucide-react";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { solidPatch, solidPost } from "../../../../../http/solidHttp";
import { showToast } from "../../../../../redux/features/toastSlice";
import { SolidMaterialSymbol } from "../../../../../components/common/SolidMaterialSymbol";
import { SolidAgentEmbedded } from "../../../../../components/core/solid-agent/SolidAgentEmbedded";
import { resolveAdminNavigationIntent } from "../../../../../components/core/solid-agent/client/agentNavigation";
import type { AgentPublicEvent } from "../../../../../components/core/solid-agent/client/agentPublicEvents";
import { AgentHubModuleField, agentHubModuleFrom, agentHubModulePayload } from "../AgentHubModuleField";
import { AgentHubTagsField, agentHubTagsFrom, agentHubTagsPayload } from "../AgentHubTagsField";
import { SolidIconPicker, SolidTabGroup } from "../../../../../components/shad-cn-ui";
import { AddItemsDialog, EditorField, itemLabel, PromptEditor, resourceTypeLabel, type EditorItem, type PromptReference } from "./AgentEditorParts";
import { EditorModal, SidePanel, Spinner } from "./EditorKit";
import { toolGroupPicker, type ToolGroupWithTools } from "./toolsHubData";
import {
  AGENT_HUB_PATH, agentEditorPath, agentProposalPath, agentStatusPresentation, assignableRoles, isAdminRole, proposalIdFromPath, shortModelLabel,
  summarizeSystemPrompt,
} from "./agentHubData";
import { FRESH } from "./freshOnOpen";
import "./agentHub.css";

const entityApi = createSolidEntityApi("agentRegistry");
const agentToolApi = createSolidEntityApi("agentTool");
const agentSkillApi = createSolidEntityApi("agentSkill");
const toolApi = createSolidEntityApi("agentToolRegistry");
const toolGroupApi = createSolidEntityApi("agentToolGroup");
const skillApi = createSolidEntityApi("agentSkillRegistry");
const agentRoleApi = createSolidEntityApi("agentRole");
const roleApi = createSolidEntityApi("roleMetadata");
const ROLE_LIBRARY_QUERY = "offset=0&limit=1000&populate[0]=module";
const LIBRARY_QUERY = `offset=0&limit=1000&${["id", "name", "iconName", "description", "type"].map((field, index) => `fields[${index}]=${field}`).join("&")}`;
const TOOL_LIBRARY_QUERY = `${LIBRARY_QUERY}&fields[5]=status`;
const TOOL_GROUPS_QUERY = "offset=0&limit=1000&populate[0]=tools";
const TOOL_NEW_PATH = "/admin/core/solid-core/agent-tool-registry/editor/new";
const SKILL_NEW_PATH = "/admin/core/solid-core/agent-skill-registry/editor/new";
const POLL_WHILE_WORKING_MS = 4000;
const LINK_PREVIEW_LIMIT = 3;
/** Version history is built from audit records written shortly after a change; the agent editor waits as long before publishing. */
const PUBLISH_SETTLE_MS = 10_000;

const DETAIL_QUERY = [
  ...["id", "name", "title", "description", "iconName", "systemPrompt", "status", "reasoningModelKey", "fastModelKey",
    "proposalSessionId", "requiredInputs", "updatedAt"].map((field) => `fields=${field}`),
  "populate[0]=tags", "populate[1]=module",
].join("&");

type Named = { id: number; name?: string; displayName?: string; description?: string; iconName?: string };
type ProposedAgent = Named & {
  title?: string; systemPrompt?: string; status?: string; reasoningModelKey?: string; fastModelKey?: string;
  proposalSessionId?: string | null; requiredInputs?: unknown; updatedAt?: string; tags?: Named[]; module?: Named | null;
};
type ToolLink = { id: number; requiresApproval?: boolean; agentToolRegistry?: Named };
type SkillLink = { id: number; alwaysInclude?: boolean; agentSkillRegistry?: Named };
type RoleLink = { id: number; roleMetadata?: EditorItem };
type LinkKind = "tools" | "skills" | "roles";
type LaunchState = { prompt?: unknown; promptKey?: unknown } | null;

function recordFrom(value: any): any {
  let result = value;
  for (let i = 0; i < 3 && result && typeof result === "object"; i += 1) {
    if ("id" in result) return result;
    result = result.data;
  }
  return undefined;
}

function relativeTime(value: string | undefined): string {
  const time = value ? Date.parse(value) : NaN;
  if (!Number.isFinite(time)) return "just now";
  const seconds = Math.max(0, Math.round((Date.now() - time) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(time).toLocaleDateString();
}

function errorMessage(error: any): string {
  const value = error?.response?.data?.message ?? error?.data?.message ?? error?.message;
  return Array.isArray(value) ? value.join("; ") : typeof value === "string" ? value : "Something went wrong.";
}

const linkName = (item?: Named) => item?.name ?? item?.displayName ?? (item ? `#${item.id}` : "");

function SkeletonLines({ count = 2 }: { count?: number }) {
  return <div style={{ display: "flex", flexDirection: "column", gap: 8 }} aria-hidden="true">
    {Array.from({ length: count }, (_, index) => <span key={index} className="agent-proposal__skeleton" style={{ width: `${82 - index * 22}%` }} />)}
  </div>;
}

function BlueprintSection({ label, count, action, disabled, children }: {
  label: string; count?: number; action?: { label: string; onClick?: () => void; title?: string }; disabled?: boolean; children: React.ReactNode;
}) {
  return <div className={`agent-proposal__section${disabled ? " agent-proposal__section--disabled" : ""}`}>
    <div className="agent-proposal__section-head">
      <span className="agent-hub__label">{label}</span>
      {action && <button type="button" className="agent-hub__btn agent-hub__btn--ghost agent-hub__btn--xs" disabled={disabled || !action.onClick} title={action.title} onClick={action.onClick}>
        <Pencil size={13} aria-hidden="true" />{action.label}
      </button>}
      {count !== undefined && <span className="agent-hub__hint">{count}</span>}
    </div>
    {children}
  </div>;
}

function LinkChip({ icon, name, mono = false, title, tag, busy, onRemove }: {
  icon: string; name: string; mono?: boolean; title?: string; tag?: string; busy: boolean; onRemove?: () => void;
}) {
  return <span className="agent-hub__chip" title={title} aria-busy={busy}>
    <SolidMaterialSymbol name={icon} size={13} aria-hidden="true" />
    <span className={mono ? "agent-hub__mono" : undefined}>{name}</span>
    {tag && <span className="agent-hub__tag">{tag}</span>}
    {onRemove && <button type="button" className="agent-proposal__chip-remove" aria-label={`Remove ${name}`} title="Remove" disabled={busy} onClick={onRemove}>{busy ? <Spinner /> : <X size={12} />}</button>}
  </span>;
}

function LinkedResource({ item, defaultIcon, mono = false, tag }: { item?: Named; defaultIcon: string; mono?: boolean; tag?: string }) {
  return <li className="agent-proposal__resource">
    <span className="agent-hub__icon-tile agent-hub__icon-tile--sm" aria-hidden="true"><SolidMaterialSymbol name={item?.iconName?.trim() || defaultIcon} size={15} /></span>
    <div className="agent-proposal__resource-copy">
      <span className={mono ? "agent-hub__mono" : undefined}>{linkName(item)}</span>
      {item?.description && <p className="agent-hub__hint">{item.description}</p>}
    </div>
    {tag && <span className="agent-hub__tag">{tag}</span>}
  </li>;
}

function inputNames(value: unknown): string[] {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed) ? parsed.map((input) => String(input?.name ?? "").trim()).filter(Boolean) : [];
  } catch { return []; }
}

type InstructionTab = "proposal-instructions" | "proposal-tools" | "proposal-skills";

type PanelProps = { agent: ProposedAgent; onSave: (changes: Record<string, unknown>) => Promise<boolean>; onClose: () => void };

/** Footer, unsaved-changes question and saving state shared by the edit panels. */
function usePanel({ onSave, onClose }: PanelProps, dirty: boolean) {
  const [saving, setSaving] = React.useState(false);
  const [asking, setAsking] = React.useState(false);
  const close = () => { if (saving) return; if (dirty) setAsking(true); else onClose(); };
  const save = async (changes: Record<string, unknown>) => {
    setSaving(true);
    const saved = await onSave(changes);
    setSaving(false);
    if (saved) onClose();
  };
  const footer = (hint: string, disabled: boolean, submit: () => void) => <><span className="agent-hub__hint">{hint}</span>
    <span className="agent-hub__row"><button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={saving} onClick={close}>Cancel</button>
      <button type="button" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm" disabled={disabled || saving || !dirty} aria-busy={saving} onClick={submit}>{saving && <Spinner />}Save</button></span></>;
  const question = <EditorModal open={asking} title="Discard your changes?" onClose={() => setAsking(false)}
    footer={<><button type="button" className="agent-hub__btn agent-hub__btn--ghost" onClick={() => setAsking(false)}>Keep editing</button>
      <button type="button" className="agent-hub__btn agent-hub__btn--danger" onClick={onClose}>Discard changes</button></>}>
    <p className="agent-ed__modal-text">What you changed in this panel is not saved yet.</p>
  </EditorModal>;
  return { saving, close, save, footer, question };
}

function InstructionsSidePanel(props: PanelProps & {
  initialTab: InstructionTab; references: PromptReference[]; toolLinks: ToolLink[]; skillLinks: SkillLink[];
}) {
  const [tab, setTab] = React.useState<string>(props.initialTab);
  const saved = props.agent.systemPrompt ?? "";
  const [opened] = React.useState(saved);
  const [value, setValue] = React.useState(saved);
  const panel = usePanel(props, value !== saved);
  const words = value.trim() ? value.trim().split(/\s+/).length : 0;
  return <><SidePanel title="Instructions" meta={`The full system prompt · ${words.toLocaleString()} ${words === 1 ? "word" : "words"}`} onClose={panel.close}
    footer={panel.footer("Type / to insert an input, skill or tool. The summary updates when you save.", !value.trim(), () => void panel.save({ systemPrompt: value }))}>
    <SolidTabGroup value={tab} onValueChange={setTab} listClassName="agent-proposal__instruction-tabs" tabs={[
      {
        value: "proposal-instructions",
        label: "Instructions",
        content: <>
          {saved !== opened && value !== saved && <div className="agent-ed__callout is-warn" role="status"><span className="agent-ed__row-copy">Solid Native changed these instructions while you were editing. Saving replaces its version.</span>
            <button type="button" className="agent-ed__link" onClick={() => setValue(saved)}>Use its version</button></div>}
          <PromptEditor value={value} onChange={setValue} references={props.references} insertButtons footer={false} />
        </>,
      },
      {
        value: "proposal-tools",
        label: `Tools (${props.toolLinks.length})`,
        content: <div className="agent-proposal__instruction-resources">
          {props.toolLinks.length ? <ul className="agent-proposal__resources">
            {props.toolLinks.map((link) => <LinkedResource key={link.id} item={link.agentToolRegistry} defaultIcon="build" mono
              tag={link.requiresApproval ? "Needs approval" : undefined} />)}
          </ul> : <p className="agent-hub__hint">No tools linked.</p>}
        </div>,
      },
      {
        value: "proposal-skills",
        label: `Skills (${props.skillLinks.length})`,
        content: <div className="agent-proposal__instruction-resources">
          {props.skillLinks.length ? <ul className="agent-proposal__resources">
            {props.skillLinks.map((link) => <LinkedResource key={link.id} item={link.agentSkillRegistry} defaultIcon="menu_book"
              tag={link.alwaysInclude === false ? "When needed" : undefined} />)}
          </ul> : <p className="agent-hub__hint">No skills linked.</p>}
        </div>,
      },
    ]} />
  </SidePanel>{panel.question}</>;
}

function IdentitySidePanel(props: PanelProps) {
  const { agent } = props;
  const [form, setForm] = React.useState(() => ({ title: agent.title ?? "", name: agent.name ?? "", description: agent.description ?? "", iconName: agent.iconName ?? "",
    module: agentHubModuleFrom(agent.module), tags: agentHubTagsFrom(agent.tags) }));
  const [opened] = React.useState(() => JSON.stringify(form));
  const [creatingTag, setCreatingTag] = React.useState(false);
  const panel = usePanel(props, JSON.stringify(form) !== opened);
  const set = (changes: Partial<typeof form>) => setForm((current) => ({ ...current, ...changes }));
  const submit = () => void panel.save({ title: form.title.trim(), name: form.name.trim(), description: form.description.trim(), iconName: form.iconName,
    ...agentHubTagsPayload(form.tags), ...agentHubModulePayload(form.module) });
  return <><SidePanel title="Identity" meta="How people see and find this agent" onClose={panel.close}
    footer={panel.footer("Models and limits can be changed after you publish the agent.", !form.title.trim() || !form.name.trim() || !form.module || creatingTag, submit)}>
    <div className="agent-ed__form">
      <div className="agent-ed__icon-picker"><span className="agent-ed__avatar" aria-hidden="true"><SolidMaterialSymbol name={form.iconName.trim() || "smart_toy"} size={22} /></span><SolidIconPicker value={form.iconName} onChange={(iconName: string) => set({ iconName })} /></div>
      <EditorField label="Title" required hint="The name people see."><input className="agent-ed__input" data-autofocus value={form.title} aria-invalid={!form.title.trim()} onChange={(event) => set({ title: event.target.value })} /></EditorField>
      <EditorField label="Name" required hint="The unique id used by code and integrations."><input className="agent-ed__input agent-ed__input--mono" value={form.name} aria-invalid={!form.name.trim()} onChange={(event) => set({ name: event.target.value })} /></EditorField>
      <EditorField label="Description" hint="One or two sentences on what the agent is for."><textarea className="agent-ed__input" rows={3} value={form.description} onChange={(event) => set({ description: event.target.value })} /></EditorField>
      <AgentHubModuleField native={false} className="agent-ed__field" value={form.module} onChange={(module) => set({ module })} disabled={panel.saving} clearable={false} required />
      <AgentHubTagsField value={form.tags} onChange={(tags) => set({ tags })} module={form.module} disabled={panel.saving} onBusyChange={setCreatingTag} />
      <EditorField label="Models"><span className="agent-hub__meta">{shortModelLabel(agent.reasoningModelKey) || "Not set"} for reasoning, {shortModelLabel(agent.fastModelKey) || "not set"} for small jobs</span></EditorField>
    </div>
  </SidePanel>{panel.question}</>;
}

/**
 * Draft-with-AI page: Solid Native on the left drafts a proposed agent, the blueprint on the right
 * follows it live. Each proposed agent has its own conversation, so opening another one remounts the
 * page. The exception is `propose/new` moving to the agent it just drafted: that conversation carries on.
 */
export default function AgentProposalPage() {
  const { id = "new" } = useParams<{ id: string }>();
  const draftedId = React.useRef<string | null>(null);
  const [screen, setScreen] = React.useState({ id, key: 0 });
  if (screen.id !== id) {
    const carriesOn = screen.id === "new" && draftedId.current === id;
    setScreen({ id, key: carriesOn ? screen.key : screen.key + 1 });
  }
  React.useEffect(() => { draftedId.current = null; }, [id]);
  const handleDrafted = React.useCallback((agentId: number) => { draftedId.current = String(agentId); }, []);
  return <AgentProposalScreen key={screen.key} id={id} onDrafted={handleDrafted} />;
}

function AgentProposalScreen({ id, onDrafted }: { id: string; onDrafted: (agentId: number) => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const isNew = id === "new";
  const agentId = isNew ? null : Number(id);
  const validId = isNew || (Number.isInteger(agentId) && (agentId as number) > 0);

  // The hub hands over the prompt once; later route changes must not resend it.
  const launch = location.state as LaunchState;
  const initialPrompt = React.useRef(
    typeof launch?.prompt === "string" && launch.prompt.trim() && typeof launch?.promptKey === "string"
      ? { text: launch.prompt.trim(), key: launch.promptKey }
      : undefined,
  ).current;

  const detail = entityApi.useGetSolidEntityByIdQuery({ id: agentId, qs: DETAIL_QUERY }, { skip: !agentId || !validId, ...FRESH });
  const tools = agentToolApi.useGetSolidEntitiesQuery(
    `offset=0&limit=200&filters[agentRegistry][id][$eq]=${agentId}&populate[0]=agentToolRegistry`, { skip: !agentId || !validId, ...FRESH });
  const skills = agentSkillApi.useGetSolidEntitiesQuery(
    `offset=0&limit=200&filters[agentRegistry][id][$eq]=${agentId}&populate[0]=agentSkillRegistry`, { skip: !agentId || !validId, ...FRESH });
  const roles = agentRoleApi.useGetSolidEntitiesQuery(
    `offset=0&limit=200&filters[agentRegistry][id][$eq]=${agentId}&populate[0]=roleMetadata`, { skip: !agentId || !validId, ...FRESH });
  const [createRoleLink] = agentRoleApi.useCreateSolidEntityMutation();
  const [deleteRoleLink] = agentRoleApi.useDeleteSolidEntityMutation();
  const [createToolLink] = agentToolApi.useCreateSolidEntityMutation();
  const [deleteToolLink] = agentToolApi.useDeleteSolidEntityMutation();
  const [createSkillLink] = agentSkillApi.useCreateSolidEntityMutation();
  const [deleteSkillLink] = agentSkillApi.useDeleteSolidEntityMutation();
  const [deleteAgent, { isLoading: discarding }] = entityApi.useDeleteSolidEntityMutation();
  const agent = recordFrom(detail.currentData) as ProposedAgent | undefined;
  const toolLinks = (tools.currentData?.records ?? []) as ToolLink[];
  const skillLinks = (skills.currentData?.records ?? []) as SkillLink[];
  const roleLinks = (roles.currentData?.records ?? []) as RoleLink[];

  const refetchAll = React.useCallback(() => {
    if (!agentId) return;
    void detail.refetch(); void tools.refetch(); void skills.refetch(); void roles.refetch();
  }, [agentId, detail.refetch, tools.refetch, skills.refetch, roles.refetch]);

  // Mount the chat once we know which session belongs to this proposal (or straight away for a new one).
  // Only an answer fetched for this visit counts: a cached agent can still name an older session.
  const openedAt = React.useRef(Date.now()).current;
  const agentIsFresh = (detail.fulfilledTimeStamp ?? 0) >= openedAt;
  const [chatBoot, setChatBoot] = React.useState<{ sessionId?: string } | null>(isNew ? {} : null);
  React.useEffect(() => {
    if (chatBoot || !agent || !agentIsFresh) return;
    setChatBoot({ sessionId: agent.proposalSessionId || undefined });
  }, [agent, agentIsFresh, chatBoot]);

  const [working, setWorking] = React.useState(false);
  const lastChangeAt = React.useRef(0);
  /** The conversation last worked in here, and the agent that was open at that moment (null while new). */
  const [lastTurn, setLastTurn] = React.useState<{ sessionId: string; agentId: number | null } | null>(null);
  const [turnEndedWithoutDraft, setTurnEndedWithoutDraft] = React.useState(false);
  const isNewRef = React.useRef(isNew);
  isNewRef.current = isNew;
  const agentIdRef = React.useRef(agentId);
  agentIdRef.current = agentId;

  const handleAgentEvent = React.useCallback((event: AgentPublicEvent) => {
    switch (event.event) {
      case "onAgentTurnStarted":
        setWorking(true);
        setTurnEndedWithoutDraft(false);
        if (event.payload.sessionId) setLastTurn({ sessionId: event.payload.sessionId, agentId: agentIdRef.current });
        break;
      case "onToolResult":
        lastChangeAt.current = Date.now();
        refetchAll();
        break;
      case "onAgentTurnCompleted":
        setWorking(false);
        refetchAll();
        // Give a navigation intent from the same turn the chance to land first.
        window.setTimeout(() => { if (isNewRef.current) setTurnEndedWithoutDraft(true); }, 0);
        break;
      case "onTurnCancelled":
      case "onError":
      case "onSessionEnded":
        setWorking(false);
        refetchAll();
        break;
      case "onAgentNavigationRequested": {
        const target = resolveAdminNavigationIntent(event.payload as Parameters<typeof resolveAdminNavigationIntent>[0]);
        if (!target) break;
        if (target.kind === "refresh") { refetchAll(); break; }
        const proposalId = proposalIdFromPath(target.path);
        if (proposalId === null) { navigate(target.path); break; }
        setTurnEndedWithoutDraft(false);
        if (proposalId === agentIdRef.current) { refetchAll(); break; }
        if (isNewRef.current) onDrafted(proposalId);
        navigate(agentProposalPath(proposalId), { replace: true, state: null });
        break;
      }
      default:
        break;
    }
  }, [navigate, onDrafted, refetchAll]);

  // Keep the blueprint fresh while Solid Native works, in case a tool result event is missed.
  React.useEffect(() => {
    if (!working || !agentId) return;
    const timer = window.setInterval(refetchAll, POLL_WHILE_WORKING_MS);
    return () => window.clearInterval(timer);
  }, [working, agentId, refetchAll]);

  // The server stores the drafting conversation when the agent is proposed. Keep it on the one last
  // worked in, so reopening the page resumes that. Merely opening a new chat does not replace it.
  const savedSession = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!agent || !agentId || !lastTurn || agent.status !== "proposed") return;
    const { sessionId } = lastTurn;
    // A turn from before this agent was open only counts when the agent has no conversation yet.
    if (lastTurn.agentId !== agentId && (lastTurn.agentId !== null || agent.proposalSessionId)) return;
    if (agent.proposalSessionId === sessionId || savedSession.current === `${agentId}:${sessionId}`) return;
    savedSession.current = `${agentId}:${sessionId}`;
    // One attempt per agent and session; a failure only means reopening the page starts a new conversation.
    solidPatch(`/agent-registry/${agentId}`, { proposalSessionId: sessionId }).catch(() => undefined);
  }, [agent, agentId, lastTurn]);

  const [panel, setPanel] = React.useState<"identity" | InstructionTab | null>(null);
  // Behind an open panel the blueprint is out of reach for the keyboard too.
  const blueprintRef = React.useRef<HTMLElement>(null);
  React.useEffect(() => { blueprintRef.current?.toggleAttribute("inert", panel !== null); }, [panel]);
  const [adding, setAdding] = React.useState<LinkKind | null>(null);
  const [busyLinks, setBusyLinks] = React.useState<string[]>([]);
  const [linking, setLinking] = React.useState(false);
  const toolLibrary = toolApi.useGetSolidEntitiesQuery(TOOL_LIBRARY_QUERY, { skip: adding !== "tools", ...FRESH });
  const toolGroups = toolGroupApi.useGetSolidEntitiesQuery(TOOL_GROUPS_QUERY, { skip: adding !== "tools", ...FRESH });
  const skillLibrary = skillApi.useGetSolidEntitiesQuery(LIBRARY_QUERY, { skip: adding !== "skills", ...FRESH });
  const roleLibrary = roleApi.useGetSolidEntitiesQuery(ROLE_LIBRARY_QUERY, { skip: adding !== "roles", ...FRESH });
  const [confirmDiscard, setConfirmDiscard] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [opening, setOpening] = React.useState(false);
  const mounted = React.useRef(true);
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const refreshAgentLists = () => dispatch(entityApi.util.invalidateTags([{ type: "agentRegistry", id: agentId as number }, { type: "agentRegistry", id: "LIST" }]));

  // Makes the agent live and returns to the agents page. The API only activates drafts, so it becomes one first.
  const createAgent = async () => {
    if (!agentId) return;
    setCreating(true);
    let drafted = false;
    try {
      const settleMs = lastChangeAt.current + PUBLISH_SETTLE_MS - Date.now();
      if (settleMs > 0) await new Promise((resolve) => window.setTimeout(resolve, settleMs));
      if (!mounted.current) return;
      await solidPatch(`/agent-registry/${agentId}`, { status: "draft" });
      drafted = true;
      await solidPost(`/agent-registry/${agentId}/activate`, {});
      dispatch(showToast({ severity: "success", summary: "Agent published", detail: "It is live. People with access can use it now." }));
      if (mounted.current) navigate(AGENT_HUB_PATH, { replace: true });
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: drafted ? "Agent saved as a draft; publishing failed" : "Could not publish the agent", detail: errorMessage(error) }));
      // The draft now lives in the builder, where it can be published again.
      if (drafted && mounted.current) navigate(agentEditorPath(agentId), { replace: true });
    } finally {
      if (drafted) refreshAgentLists();
      if (mounted.current) setCreating(false);
    }
  };

  // Saves the agent as a draft and opens it in the builder.
  const openInBuilder = async () => {
    if (!agentId) return;
    if (alreadyCreated) { navigate(agentEditorPath(agentId)); return; }
    setOpening(true);
    try {
      await solidPatch(`/agent-registry/${agentId}`, { status: "draft" });
      refreshAgentLists();
      navigate(agentEditorPath(agentId), { replace: true });
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Could not open the agent", detail: errorMessage(error) }));
    } finally {
      setOpening(false);
    }
  };

  const saveChanges = async (changes: Record<string, unknown>) => {
    try {
      await solidPatch(`/agent-registry/${agentId}`, changes);
      lastChangeAt.current = Date.now();
      await detail.refetch();
      dispatch(entityApi.util.invalidateTags([{ type: "agentRegistry", id: "LIST" }]));
      return true;
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Changes not saved", detail: errorMessage(error) }));
      return false;
    }
  };

  const linkKinds = {
    tools: { label: "Tool", query: tools, remove: deleteToolLink, create: (id: number) => createToolLink({ agentRegistryId: agentId, agentToolRegistryId: id, requiresApproval: false }) },
    skills: { label: "Skill", query: skills, remove: deleteSkillLink, create: (id: number) => createSkillLink({ agentRegistryId: agentId, agentSkillRegistryId: id, alwaysInclude: true }) },
    roles: { label: "Role", query: roles, remove: deleteRoleLink, create: (id: number) => createRoleLink({ agentRegistryId: agentId, roleMetadataId: id }) },
  };

  const removeLink = async (kind: LinkKind, linkId: number) => {
    const key = `${kind}:${linkId}`;
    setBusyLinks((current) => [...current, key]);
    try {
      await linkKinds[kind].remove(linkId).unwrap();
      lastChangeAt.current = Date.now();
      await linkKinds[kind].query.refetch();
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: `${linkKinds[kind].label} not removed`, detail: errorMessage(error) }));
    } finally {
      setBusyLinks((current) => current.filter((item) => item !== key));
    }
  };

  const addLinks = async (kind: LinkKind, ids: number[]) => {
    setLinking(true);
    try {
      for (const id of ids) {
        await linkKinds[kind].create(id).unwrap();
        lastChangeAt.current = Date.now();
      }
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: `Some ${kind} were not added`, detail: errorMessage(error) }));
    } finally {
      await linkKinds[kind].query.refetch();
      setLinking(false);
    }
  };

  const discard = async () => {
    try {
      if (agentId) await deleteAgent(agentId).unwrap();
      setConfirmDiscard(false);
      navigate(AGENT_HUB_PATH, { replace: true });
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Could not discard the draft", detail: errorMessage(error) }));
    }
  };

  const title = agent?.title?.trim() || agent?.name?.trim() || "";
  const instructionPreview = summarizeSystemPrompt(agent?.systemPrompt).join(" ");
  const alreadyCreated = Boolean(agent && agent.status && agent.status !== "proposed");
  const loadingRecord = !isNew && !agent && (detail.isLoading || detail.isFetching);
  const status = agentStatusPresentation(agent?.status ?? "proposed");
  const editable = Boolean(agent) && !alreadyCreated && !creating && !opening;
  const needsRole = Boolean(agent) && !alreadyCreated && roles.isSuccess && !roleLinks.length;
  const busy = working || creating || opening || linking || busyLinks.length > 0 || loadingRecord;
  const references: PromptReference[] = [
    ...inputNames(agent?.requiredInputs).map((name) => ({ name, kind: "Input" as const })),
    ...toolLinks.map((link) => ({ name: linkName(link.agentToolRegistry), kind: "Tool" as const })),
    ...skillLinks.map((link) => ({ name: linkName(link.agentSkillRegistry), kind: "Skill" as const })),
  ].filter((item) => item.name);
  const linkedIds = (linked: ({ id: number } | undefined)[]) => linked.flatMap((item) => item ? [item.id] : []);
  const agentTitle = title || "this agent";
  const addDialog = adding && {
    tools: { noun: "tool", mono: true, title: `Add tools to ${agentTitle}`, meta: "Pick a whole tool group or single tools.", createUrl: TOOL_NEW_PATH,
      ...(toolGroups.currentData ? toolGroupPicker((toolGroups.currentData.records ?? []) as ToolGroupWithTools[]) : { groupOf: resourceTypeLabel }),
      options: (toolLibrary.currentData?.records ?? []) as EditorItem[], linkedIds: linkedIds(toolLinks.map((link) => link.agentToolRegistry)), onRefresh: () => { void toolLibrary.refetch(); void toolGroups.refetch(); } },
    skills: { noun: "skill", title: `Add skills to ${agentTitle}`, meta: "Pick the know-how this agent can load.", groupOf: resourceTypeLabel, createUrl: SKILL_NEW_PATH,
      options: (skillLibrary.currentData?.records ?? []) as EditorItem[], linkedIds: linkedIds(skillLinks.map((link) => link.agentSkillRegistry)), onRefresh: () => void skillLibrary.refetch() },
    roles: { noun: "role", title: `Add roles to ${agentTitle}`, meta: `Everyone in these roles can use ${agentTitle}.`, groupOf: (item: EditorItem) => item.module?.displayName ?? "Default",
      options: assignableRoles((roleLibrary.currentData?.records ?? []) as EditorItem[]), linkedIds: linkedIds(roleLinks.map((link) => link.roleMetadata)), onRefresh: () => void roleLibrary.refetch() },
  }[adding];
  const inputContext = React.useMemo(() => ({ mode: "agent-proposal", proposedAgentId: agentId }), [agentId]);

  if (!validId) {
    return <main className="agent-hub agent-hub-page"><div className="agent-hub__empty" role="alert">This proposed agent link is not valid. <Link to={AGENT_HUB_PATH}>Back to agents</Link></div></main>;
  }

  return (
    <main className="agent-hub agent-proposal">
      <header className="agent-proposal__top">
        <nav className="agent-proposal__crumbs" aria-label="Breadcrumb">
          <Link to={AGENT_HUB_PATH}>Agents</Link>
          <ChevronRight size={13} aria-hidden="true" />
          <b>{title || "New agent"}</b>
          {agent && <span className={`agent-hub__pill agent-hub__pill--${status.tone}`} style={{ marginLeft: 6 }}>{status.label}</span>}
        </nav>
        <button type="button" className="agent-hub__btn agent-hub__btn--ghost agent-hub__btn--sm" style={{ marginLeft: "auto" }} onClick={() => navigate(agentEditorPath("new"))}>
          Start blank instead
        </button>
      </header>

      <div className="agent-proposal__body">
        <section className="agent-proposal__chat" aria-label="Solid Native conversation">
          {chatBoot ? <SolidAgentEmbedded
            title="Solid Native"
            height="100%"
            inputContext={inputContext}
            initialPrompt={chatBoot.sessionId ? undefined : initialPrompt}
            initialSessionId={chatBoot.sessionId}
            startFresh
            onAgentEvent={handleAgentEvent}
          /> : <div className="agent-hub__empty" style={{ margin: 24 }} role="status">{detail.isError ? "The conversation could not be opened." : "Opening the conversation…"}</div>}
        </section>

        <div className="agent-proposal__side"><section className="agent-proposal__blueprint" aria-labelledby="agent-proposal-blueprint-title" ref={blueprintRef}>
          <div className="agent-proposal__bp-head">
            <div>
              <h1 id="agent-proposal-blueprint-title">Blueprint</h1>
              <p className="agent-hub__meta">
                {working ? <span className="agent-proposal__working">Solid Native is updating the blueprint…</span>
                  : agent ? `Updated ${relativeTime(agent.updatedAt)} · every field can be changed later in the builder`
                  : "Solid Native fills this in as you describe the agent."}
              </p>
            </div>
            <button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled title="Testing proposed agents is not available yet.">
              <FlaskConical size={13} aria-hidden="true" />Try it
            </button>
          </div>

          {detail.isError && <div className="agent-proposal__notice" role="alert">
            This proposed agent could not be loaded. It may have been discarded. <Link to={AGENT_HUB_PATH}>Back to agents</Link>
          </div>}
          {alreadyCreated && <div className="agent-proposal__notice" role="status">
            This agent has already been created. <Link to={agentEditorPath(agentId as number)}>Open it in the editor</Link>
          </div>}
          {isNew && turnEndedWithoutDraft && !working && <div className="agent-proposal__notice" role="status">
            Solid Native has not created the draft yet. Reply in the chat to answer its questions or ask it to create the draft.
          </div>}

          <div className="agent-hub__card agent-proposal__bp-card">
            <BlueprintSection label="Identity" action={{ label: "Edit", onClick: editable ? () => setPanel("identity") : undefined }}>
              {agent ? <div className="agent-proposal__identity">
                <span className="agent-hub__icon-tile agent-hub__icon-tile--lg agent-hub__icon-tile--accent" aria-hidden="true">
                  <SolidMaterialSymbol name={agent.iconName?.trim() || "smart_toy"} size={20} />
                </span>
                <div className="agent-proposal__identity-copy">
                  <h3>{title || "Untitled agent"}</h3>
                  <p className="agent-hub__meta">{agent.description?.trim() || "No description yet."}</p>
                </div>
              </div> : <SkeletonLines />}
            </BlueprintSection>

            <BlueprintSection label="What it will do" action={{ label: "Edit full instructions", onClick: editable ? () => setPanel("proposal-instructions") : undefined }}>
              {agent ? instructionPreview
                ? <p className="agent-proposal__instructions">{instructionPreview}</p>
                : <p className="agent-hub__hint">No instructions yet.</p>
                : <SkeletonLines count={3} />}
            </BlueprintSection>

            <BlueprintSection label="Tools" count={agent ? toolLinks.length : undefined}>
              {agent ? <div className="agent-proposal__chips">
                {toolLinks.slice(0, LINK_PREVIEW_LIMIT).map((link) => <LinkChip key={link.id} mono icon={link.agentToolRegistry?.iconName?.trim() || "build"} name={linkName(link.agentToolRegistry)} title={link.agentToolRegistry?.description}
                  tag={link.requiresApproval ? "Needs approval" : undefined} busy={busyLinks.includes(`tools:${link.id}`)} onRemove={editable ? () => void removeLink("tools", link.id) : undefined} />)}
                {toolLinks.length > LINK_PREVIEW_LIMIT && <button type="button" className="agent-ed__link" aria-haspopup="dialog"
                  aria-label={`View ${toolLinks.length - LINK_PREVIEW_LIMIT} more linked tools`}
                  onClick={() => setPanel("proposal-tools")}>View {toolLinks.length - LINK_PREVIEW_LIMIT} more</button>}
                {editable && <button type="button" className="agent-hub__chip agent-proposal__chip-add" aria-haspopup="dialog" disabled={linking} onClick={() => setAdding("tools")}><Plus size={13} />Add tool</button>}
              </div> : <SkeletonLines count={1} />}
            </BlueprintSection>

            <BlueprintSection label="Skills" count={agent ? skillLinks.length : undefined}>
              {agent ? <div className="agent-proposal__chips">
                {skillLinks.slice(0, LINK_PREVIEW_LIMIT).map((link) => <LinkChip key={link.id} icon={link.agentSkillRegistry?.iconName?.trim() || "menu_book"} name={linkName(link.agentSkillRegistry)} title={link.agentSkillRegistry?.description}
                  tag={link.alwaysInclude === false ? "When needed" : undefined} busy={busyLinks.includes(`skills:${link.id}`)} onRemove={editable ? () => void removeLink("skills", link.id) : undefined} />)}
                {skillLinks.length > LINK_PREVIEW_LIMIT && <button type="button" className="agent-ed__link" aria-haspopup="dialog"
                  aria-label={`View ${skillLinks.length - LINK_PREVIEW_LIMIT} more linked skills`}
                  onClick={() => setPanel("proposal-skills")}>View {skillLinks.length - LINK_PREVIEW_LIMIT} more</button>}
                {editable && <button type="button" className="agent-hub__chip agent-proposal__chip-add" aria-haspopup="dialog" disabled={linking} onClick={() => setAdding("skills")}><Plus size={13} />Add skill</button>}
              </div> : <SkeletonLines count={1} />}
            </BlueprintSection>

            <BlueprintSection label="Who can use it" count={agent ? roleLinks.length : undefined}>
              {agent ? <>
                <div className="agent-proposal__chips">
                  {roleLinks.map((link) => <LinkChip key={link.id} icon="group" name={link.roleMetadata ? itemLabel(link.roleMetadata) : `#${link.id}`}
                    busy={busyLinks.includes(`roles:${link.id}`)} onRemove={editable && !isAdminRole(link.roleMetadata) ? () => void removeLink("roles", link.id) : undefined} />)}
                  {editable && <button type="button" className="agent-hub__chip agent-proposal__chip-add" aria-haspopup="dialog" disabled={linking} onClick={() => setAdding("roles")}><Plus size={13} />Add role</button>}
                </div>
                {needsRole && <p className="agent-hub__hint">Add at least one role to publish the agent. Without a role nobody can use it.</p>}
              </> : <SkeletonLines count={1} />}
            </BlueprintSection>

            <BlueprintSection label="Runs" disabled action={{ label: "Edit", title: "Not available yet" }}>
              <div className="agent-proposal__chips">
                <span className="agent-hub__chip"><CalendarClock size={13} aria-hidden="true" />Schedule</span>
                <span className="agent-hub__chip"><MessagesSquare size={13} aria-hidden="true" />Channels</span>
              </div>
              <p className="agent-hub__hint">Schedules and channels are not available yet.</p>
            </BlueprintSection>

            <div className="agent-proposal__foot">
              <span className="agent-hub__hint">Publish makes it live. Open in builder saves it as a draft.</span>
              <div className="agent-hub__row">
                <button type="button" className="agent-hub__btn agent-hub__btn--danger" disabled={discarding || creating || opening} onClick={() => setConfirmDiscard(true)}>Discard</button>
                <button type="button" className="agent-hub__btn" disabled={!agent || busy} aria-busy={opening} title={working ? "Wait for Solid Native to finish" : alreadyCreated ? undefined : "Saves the agent as a draft and opens it"} onClick={() => void openInBuilder()}>
                  {opening && <Spinner />}Open in builder
                </button>
                <button type="button" className="agent-hub__btn agent-hub__btn--primary" disabled={!agent || alreadyCreated || busy || !roleLinks.length} aria-busy={creating} title={working ? "Wait for Solid Native to finish" : needsRole ? "Add a role first" : undefined} onClick={() => void createAgent()}>
                  {creating ? <Spinner /> : <Rocket size={14} aria-hidden="true" />}{creating ? "Publishing…" : "Publish"}
                </button>
              </div>
            </div>
          </div>
        </section>
          {agent && panel && panel !== "identity" && <InstructionsSidePanel agent={agent} initialTab={panel} references={references}
            toolLinks={toolLinks} skillLinks={skillLinks} onSave={saveChanges} onClose={() => setPanel(null)} />}
          {agent && panel === "identity" && <IdentitySidePanel agent={agent} onSave={saveChanges} onClose={() => setPanel(null)} />}
        </div>
      </div>

      {agent && adding && addDialog && <AddItemsDialog key={adding} {...addDialog} onClose={() => setAdding(null)} onConfirm={(ids) => void addLinks(adding, ids)} />}

      <EditorModal open={confirmDiscard} title="Discard this proposed agent?" onClose={() => { if (!discarding) setConfirmDiscard(false); }}
        footer={<><button type="button" className="agent-hub__btn agent-hub__btn--ghost" disabled={discarding} onClick={() => setConfirmDiscard(false)}>Cancel</button>
          <button type="button" className="agent-hub__btn agent-hub__btn--danger" disabled={discarding} aria-busy={discarding} onClick={() => void discard()}>{discarding && <Spinner />}Discard agent</button></>}>
        <p className="agent-ed__modal-text">{agentId ? "The proposed agent and its tool, skill and role links are deleted. The conversation stays in your chat history." : "Nothing has been created yet. You will go back to the agents list."}</p>
      </EditorModal>
    </main>
  );
}
