import React from "react";
import { useDispatch } from "react-redux";
import { Link, useNavigate } from "react-router";
import { Eye, Pencil, X } from "lucide-react";
import { solidGet, solidPatch, solidPost } from "../../../../../http/solidHttp";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { showToast } from "../../../../../redux/features/toastSlice";
import { checkAndPublishTool, errorMessage, failureReason, type PublishFailure } from "../AgentToolActivationDialog";
import { EditorField, EditorSwitch } from "./AgentEditorParts";
import { agentEditorPath } from "./agentHubData";
import { EditorModal, EditorSelect, Spinner } from "./EditorKit";
import { displayNameOf } from "./displayName";
import { FRESH } from "./freshOnOpen";
import { SetupPill } from "./ToolGroupConfigurationDialog";
import { ToolGroupIcon } from "./ToolGroupIcon";
import {
  agentsFromLinks, checksumOf, countLabel, groupLabel, groupLinksQuery, groupSecretKeys, groupSetup, groupSource, groupToolPath, isBuiltInGroup, isBuiltInTool, isPlannedGroup, isPlannedTool,
  recordFrom, sortedByDisplayName, toolGroupPath, toolStatusPresentation,
  toolsToAdd, type LinkedAgent, type ToolGroupWithTools, type ToolLink, type ToolRecord,
} from "./toolsHubData";

const agentToolApi = createSolidEntityApi("agentTool");
const agentApi = createSolidEntityApi("agentRegistry");
const groupApi = createSolidEntityApi("agentToolGroup");
const AGENTS_QUERY = "offset=0&limit=1000&fields[0]=id&fields[1]=name&fields[2]=title&fields[3]=status&fields[4]=isBuiltin";

const agentLabel = (agent: LinkedAgent) => agent.title?.trim() || agent.name || "Untitled agent";
export const sourceLabel = (group: ToolGroupWithTools) => groupSource(group) === "curated" ? "Built-in" : "Custom";

const nameAndUse = (tool: ToolRecord) => <>
  <span className="agent-ed__name">{displayNameOf(tool)}</span>
  <span className="agent-hub__hint tools-hub__clip" title={tool.description?.trim()}>{tool.description?.trim() || "No description yet."}</span>
</>;

/** The panel on the right of the hub: what is open, its tools, and what can be done with it. */
export function ToolsPanel({ icon, title, meta, description, tools, summary, status, actions, controlFor, noteFor, toolPath, onClose }: {
  icon: React.ReactNode; title: string; meta: string; description?: string | null; tools: ToolRecord[]; summary: string; status?: React.ReactNode; actions?: React.ReactNode;
  controlFor?: (tool: ToolRecord) => React.ReactNode; noteFor?: (tool: ToolRecord) => React.ReactNode; toolPath: (tool: ToolRecord) => string; onClose: () => void;
}) {
  return <aside className="tools-hub__panel" aria-label={title}>
    <div className="tools-hub__panel-head">
      <div className="tools-hub__panel-title">
        {icon}
        <div className="agent-ed__row-copy"><h2 className="agent-ed__h2">{title}</h2><span className="agent-hub__hint">{meta}</span></div>
        <button type="button" className="agent-ed__icon-btn" aria-label="Close" onClick={onClose}><X size={15} /></button>
      </div>
      <p className="agent-hub__meta">{description?.trim() || "No description yet."}</p>
      {status && <div className="agent-hub__row tools-hub__panel-actions">{status}</div>}
      {actions && <div className="tools-hub__panel-actions">{actions}</div>}
    </div>
    <div className="tools-hub__panel-body">
      <div className="agent-hub__row agent-ed__between"><span className="agent-hub__label">Tools in this group</span><span className="agent-hub__hint">{summary}</span></div>
      {tools.length ? <ul className="tools-hub__tools">{tools.map((tool) => <li key={tool.id}>
        {isPlannedTool(tool) ? <div className="tools-hub__planned" title={tool.name}>{nameAndUse(tool)}</div> : <Link to={toolPath(tool)} title={tool.name}>{nameAndUse(tool)}</Link>}
        {controlFor?.(tool)}{noteFor?.(tool)}</li>)}</ul> : <p className="agent-hub__meta">No tools yet.</p>}
    </div>
  </aside>;
}

/** Adds the published tools of a group to an agent, then opens that agent: it still has to be published, and may need secrets. */
function AddToAgentDialog({ group, onClose }: { group: ToolGroupWithTools; onClose: () => void }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const agentList = agentApi.useGetSolidEntitiesQuery(AGENTS_QUERY, FRESH);
  const links = agentToolApi.useGetSolidEntitiesQuery(groupLinksQuery(group.id), FRESH);
  const [agentId, setAgentId] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const agents = ((agentList.data?.records ?? []) as (LinkedAgent & { isBuiltin?: boolean })[])
    .filter((agent) => !agent.isBuiltin && (agent.status === "active" || agent.status === "draft")).sort((a, b) => agentLabel(a).localeCompare(agentLabel(b)));
  const agent = agents.find((item) => String(item.id) === agentId);
  const secretKeys = groupSecretKeys(group);
  const failed = agentList.isError || links.isError;
  const loading = !failed && (!agentList.data || !links.currentData || links.isFetching);
  const missing = agent ? toolsToAdd(group.tools, (links.currentData?.records ?? []) as ToolLink[], agent.id) : [];

  const add = async () => {
    if (!agent || !missing.length || saving) return;
    setSaving(true);
    try {
      const secrets: string[] = [];
      for (const tool of missing) {
        const link = recordFrom(await solidPost("/agent-tool", { agentRegistryId: agent.id, agentToolRegistryId: tool.id, requiresApproval: false }));
        secrets.push(...(link?.linkedSecrets ?? []));
      }
      dispatch(showToast({
        severity: "success",
        summary: "Tools added",
        detail: `${secrets.length ? `Also linked ${secrets.join(", ")}. ` : ""}Publish ${agentLabel(agent)} to use them.`
      }));
      navigate(`${agentEditorPath(agent.id)}?tab=build.tools`);
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Not all tools were added", detail: errorMessage(error) }));
      // Some may have been added, so trying again must only add the rest.
      void links.refetch();
      setSaving(false);
    }
  };

  return <EditorModal open title={`Add ${groupLabel(group)} to an agent`} onClose={() => { if (!saving) onClose(); }}
    footer={<><button type="button" className="agent-hub__btn agent-hub__btn--ghost" disabled={saving} onClick={onClose}>Cancel</button>
      <button type="button" className="agent-hub__btn agent-hub__btn--primary" disabled={!missing.length || saving || loading} aria-busy={saving} onClick={() => void add()}>{saving && <Spinner />}{missing.length ? `Add ${countLabel(missing.length, "tool")}` : "Add tools"}</button></>}>
    <div className="agent-ed__modal-fields">
      <EditorField label="Agent" error={failed ? "Agents could not be loaded." : undefined}>
        <EditorSelect label="Agent" value={agentId} disabled={saving || loading || !agents.length} onChange={setAgentId}
          options={[{ value: "", label: loading ? "Loading agents…" : agents.length ? "Choose an agent" : "No agents yet", disabled: true }, ...agents.map((item) => ({ value: String(item.id), label: agentLabel(item) }))]} />
      </EditorField>
      {agent && !loading && (missing.length ? <>
        <p className="agent-ed__modal-text">
          Adds {missing.map((tool, index) => <React.Fragment key={tool.id}>
            {index > 0 && ", "}
            <b>{displayNameOf(tool)}</b>
          </React.Fragment>)}
          . Tools that are not published are left out.
          {secretKeys.length > 0 &&
            <> Also links {secretKeys.map((key, index) => <React.Fragment key={key}>
              {index > 0 && ", "}
              <span className="agent-ed__mono-name">{key}</span>
            </React.Fragment>)}
              , which they use.
            </>}
        </p>
        {agent.status === "active" && <p className="agent-ed__modal-text">{agentLabel(agent)} is live. It goes back to draft until you publish it again.</p>}
      </> : <p className="agent-ed__modal-text">{agentLabel(agent)} already has all published tools of this group.</p>)}
    </div>
  </EditorModal>;
}

/** What is happening to a tool, by its id. The hub keeps it, so it survives closing the panel or opening another group. */
export type ToolProgress = Record<number, { busy?: "publish" | "unpublish"; error?: string } | undefined>;

/** A tool that did not pass its checks. The hub shows it in the checks dialog, where it can be tried again. */
export type FailedPublish = { toolId: number; toolName: string; checksum: string; failure: PublishFailure };

/** The open tool group. Each switch publishes or unpublishes a tool in the background, so the rest stays usable. */
export function ToolGroupPanel({ group, progress, onProgress, onPublishFailed, onConfigure, onChanged, onClose }: {
  group: ToolGroupWithTools; progress: ToolProgress; onProgress: (toolId: number, next: ToolProgress[number]) => void;
  /** Returns false when the hub is no longer open to show it. */
  onPublishFailed: (failed: FailedPublish) => boolean;
  onConfigure: () => void; onChanged: () => Promise<unknown>; onClose: () => void;
}) {
  const dispatch = useDispatch();
  const links = agentToolApi.useGetSolidEntitiesQuery(groupLinksQuery(group.id), FRESH);
  const toolLinks = links.isError ? undefined : links.currentData?.records as ToolLink[] | undefined;
  const agents = agentsFromLinks(toolLinks);
  const [adding, setAdding] = React.useState(false);
  const [confirm, setConfirm] = React.useState<{ tool: ToolRecord; publish: boolean } | null>(null);
  const mounted = React.useRef(true);
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const tools = sortedByDisplayName(group.tools ?? []);
  const builtIn = isBuiltInGroup(group);
  const ownTools = tools.filter((tool) => !isBuiltInTool(tool));
  const planned = isPlannedGroup(group);
  const publishedCount = tools.filter((tool) => tool.status === "active").length;
  const liveAgentsOf = (tool: ToolRecord) => agentsFromLinks((toolLinks ?? []).filter((link) => link.agentToolRegistry?.id === tool.id)).filter((agent) => agent.status === "active");
  // Lists that are not on screen load again when they open, so after leaving only the visible ones need to be told.
  const refresh = async () => {
    if (mounted.current) await Promise.all([onChanged(), links.refetch()]);
    else dispatch(groupApi.util.invalidateTags([{ type: "agentToolGroup", id: group.id }, { type: "agentToolGroup", id: "LIST" }]));
  };

  const setPublished = async (tool: ToolRecord, publish: boolean) => {
    setConfirm(null);
    onProgress(tool.id, { busy: publish ? "publish" : "unpublish" });
    try {
      // Publishing checks the code as it is saved now, which can be newer than what the hub loaded.
      const current = publish ? recordFrom(await solidGet(`/agent-tool-registry/${tool.id}`)) : tool;
      // The API retries a tool that failed to load only once it is a draft again.
      if (!publish || current.status === "load_failed") await solidPatch(`/agent-tool-registry/${tool.id}`, { status: "inactive" });
      if (publish) {
        const checksum = await checksumOf(current.sourceCode ?? "");
        const failure = await checkAndPublishTool(tool.id, checksum);
        if (failure) {
          const reason = failureReason(failure);
          onProgress(tool.id, { error: reason });
          const isShown = onPublishFailed({ toolId: tool.id, toolName: displayNameOf(tool), checksum, failure });
          if (!isShown) dispatch(showToast({ severity: "error", summary: "Tool not published", detail: `${displayNameOf(tool)}: ${reason}` }));
          void refresh().catch(() => undefined);
          return;
        }
      }
      dispatch(showToast({
        severity: "success",
        ...(publish
          ? { summary: "Tool published", detail: `${displayNameOf(tool)} is ready to use.` }
          : { summary: "Tool unpublished", detail: `${displayNameOf(tool)} is a draft again.` })
      }));
      // Busy until the new status is loaded, so the switch does not jump back first.
      await refresh().catch(() => undefined);
      onProgress(tool.id, undefined);
    } catch (error) {
      const message = errorMessage(error);
      dispatch(showToast({ severity: "error", summary: publish ? "Tool not published" : "Tool not unpublished", detail: `${displayNameOf(tool)}: ${message}` }));
      onProgress(tool.id, { error: message });
      void refresh().catch(() => undefined);
    }
  };
  const toggle = (tool: ToolRecord, publish: boolean) => {
    if (publish && groupSetup(group) === "needs-setup") {
      dispatch(showToast({ severity: "warn", summary: "Configuration needed", detail: `Fill in the configuration of ${groupLabel(group)} before publishing.` }));
      onConfigure();
    } else if (liveAgentsOf(tool).length) setConfirm({ tool, publish });
    else void setPublished(tool, publish);
  };

  const failedStatus = toolStatusPresentation("load_failed");
  return <>
    <ToolsPanel icon={<ToolGroupIcon group={group} large />} title={groupLabel(group)} description={group.description} tools={tools}
      meta={[...(group.categories ?? []).map((item) => item.name), sourceLabel(group)].join(" · ")}
      summary={ownTools.length ? `${publishedCount} of ${tools.length} published` : String(tools.length)}
      status={planned ? <><span className="agent-hub__tag">Coming soon</span><span className="agent-hub__hint">These tools are not built yet.</span></> : <><SetupPill group={group} />{toolLinks && <span className="agent-hub__hint">{agents.length ? `Used by ${countLabel(agents.length, "agent")}` : "Not used by an agent yet"}</span>}</>}
      actions={!planned && <>
        <button type="button" className="agent-hub__btn agent-hub__btn--sm agent-hub__btn--primary" aria-haspopup="dialog" disabled={!publishedCount} title={publishedCount ? undefined : "Publish a tool first"} onClick={() => setAdding(true)}>Add to an agent</button>
        {groupSetup(group) !== "none" && <button type="button" className="agent-hub__btn agent-hub__btn--sm" aria-haspopup="dialog" onClick={onConfigure}>Configuration</button>}
        <Link className="agent-hub__btn agent-hub__btn--sm tools-hub__edit" to={toolGroupPath(group.id)} aria-label={`${builtIn ? "View" : "Edit"} ${groupLabel(group)}`} title={builtIn ? "View group" : "Edit group"}>{builtIn ? <Eye size={14} aria-hidden="true" /> : <Pencil size={14} aria-hidden="true" />}</Link>
        {tools.length > 0 && !publishedCount &&
          <span className="agent-hub__hint tools-hub__panel-hint">
            {groupSetup(group) === "needs-setup"
              ? "Fill in the configuration, then publish a tool to add it to an agent."
              : "Publish a tool to add it to an agent."}
          </span>}
      </>}
      controlFor={(tool) => isPlannedTool(tool) ? !planned && <span className="agent-hub__tag">Coming soon</span> : !isBuiltInTool(tool) && <>
        {tool.status === "load_failed" && <span className={`agent-hub__pill${failedStatus.pill}`}>{failedStatus.label}</span>}
        {progress[tool.id]?.busy ? <span className="agent-hub__hint tools-hub__busy" role="status"><Spinner />{progress[tool.id]?.busy === "publish" ? "Publishing…" : "Unpublishing…"}</span>
          : <EditorSwitch checked={tool.status === "active"} label={`${displayNameOf(tool)} is published`} disabled={!toolLinks} onChange={(publish) => toggle(tool, publish)} />}
      </>}
      noteFor={(tool) => progress[tool.id]?.error && <p className="agent-hub__hint tools-hub__failure" role="alert">{progress[tool.id]?.error}</p>}
      toolPath={(tool) => groupToolPath(group.id, tool.name ?? "")} onClose={onClose} />
    {confirm && <EditorModal open title={`${confirm.publish ? "Publish" : "Unpublish"} ${displayNameOf(confirm.tool)}?`} onClose={() => setConfirm(null)}
      footer={<><button type="button" className="agent-hub__btn agent-hub__btn--ghost" onClick={() => setConfirm(null)}>Cancel</button>
        <button type="button" className={`agent-hub__btn agent-hub__btn--${confirm.publish ? "primary" : "danger"}`} onClick={() => void setPublished(confirm.tool, confirm.publish)}>{confirm.publish ? "Publish" : "Unpublish"}</button></>}>
      <p className="agent-ed__modal-text">Live agents that use this tool go back to draft until you publish them again: <b>{liveAgentsOf(confirm.tool).map(agentLabel).join(", ")}</b>.</p>
    </EditorModal>}
    {adding && <AddToAgentDialog group={group} onClose={() => { setAdding(false); void links.refetch(); }} />}
  </>;
}
