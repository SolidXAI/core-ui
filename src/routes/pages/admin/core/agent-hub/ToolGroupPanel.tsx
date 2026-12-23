import React from "react";
import { useDispatch } from "react-redux";
import { Link, useNavigate } from "react-router";
import { Pencil, X } from "lucide-react";
import { solidGet, solidPatch, solidPost } from "../../../../../http/solidHttp";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { showToast } from "../../../../../redux/features/toastSlice";
import { AgentToolActivationDialog, errorMessage } from "../AgentToolActivationDialog";
import { EditorField, EditorSwitch } from "./AgentEditorParts";
import { agentEditorPath } from "./agentHubData";
import { EditorModal, EditorSelect, Spinner } from "./EditorKit";
import { FRESH } from "./freshOnOpen";
import { SetupPill } from "./ToolGroupConfigurationDialog";
import { ToolGroupIcon } from "./ToolGroupIcon";
import {
  agentsFromLinks, checksumOf, countLabel, groupLabel, groupLinksQuery, groupSetup, groupSource, groupToolPath, isBuiltInTool, recordFrom, sortedByName, toolGroupPath, toolStatusPresentation,
  toolsToAdd, type LinkedAgent, type ToolGroupWithTools, type ToolLink, type ToolRecord,
} from "./toolsHubData";

const agentToolApi = createSolidEntityApi("agentTool");
const agentApi = createSolidEntityApi("agentRegistry");
const AGENTS_QUERY = "offset=0&limit=1000&fields[0]=id&fields[1]=name&fields[2]=title&fields[3]=status&fields[4]=isBuiltin";

const agentLabel = (agent: LinkedAgent) => agent.title?.trim() || agent.name || "Untitled agent";
export const sourceLabel = (group: ToolGroupWithTools) => groupSource(group) === "curated" ? "Curated" : "Your team";

/** The panel on the right of the hub: what is open, its tools, and what can be done with it. */
export function ToolsPanel({ icon, title, meta, description, tools, summary, status, actions, controlFor, toolPath, onClose }: {
  icon: React.ReactNode; title: string; meta: string; description?: string | null; tools: ToolRecord[]; summary: string; status?: React.ReactNode; actions?: React.ReactNode;
  controlFor?: (tool: ToolRecord) => React.ReactNode; toolPath: (tool: ToolRecord) => string; onClose: () => void;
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
        <Link to={toolPath(tool)}><span className="agent-ed__mono-name">{tool.name}</span>
          <span className="agent-hub__hint tools-hub__clip" title={tool.description?.trim()}>{tool.description?.trim() || "No description yet."}</span></Link>
        {controlFor?.(tool)}</li>)}</ul> : <p className="agent-hub__meta">No tools yet.</p>}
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
  const failed = agentList.isError || links.isError;
  const loading = !failed && (!agentList.data || !links.currentData || links.isFetching);
  const missing = agent ? toolsToAdd(group.tools, (links.currentData?.records ?? []) as ToolLink[], agent.id) : [];

  const add = async () => {
    if (!agent || !missing.length || saving) return;
    setSaving(true);
    try {
      for (const tool of missing) await solidPost("/agent-tool", { agentRegistryId: agent.id, agentToolRegistryId: tool.id, requiresApproval: false });
      dispatch(showToast({ severity: "success", summary: "Tools added", detail: `Publish ${agentLabel(agent)} to use them.` }));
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
        <p className="agent-ed__modal-text">Adds {missing.map((tool, index) => <React.Fragment key={tool.id}>{index > 0 && ", "}<span className="agent-ed__mono-name">{tool.name}</span></React.Fragment>)}. Tools that are not published are left out.</p>
        {agent.status === "active" && <p className="agent-ed__modal-text">{agentLabel(agent)} is live. It goes back to draft until you publish it again.</p>}
      </> : <p className="agent-ed__modal-text">{agentLabel(agent)} already has all published tools of this group.</p>)}
    </div>
  </EditorModal>;
}

/** The open tool group. Each switch publishes or unpublishes a tool, the same way its own page does. */
export function ToolGroupPanel({ group, onConfigure, onChanged, onClose }: { group: ToolGroupWithTools; onConfigure: () => void; onChanged: () => void; onClose: () => void }) {
  const dispatch = useDispatch();
  const links = agentToolApi.useGetSolidEntitiesQuery(groupLinksQuery(group.id), FRESH);
  const toolLinks = links.isError ? undefined : links.currentData?.records as ToolLink[] | undefined;
  const agents = agentsFromLinks(toolLinks);
  const [adding, setAdding] = React.useState(false);
  const [busyId, setBusyId] = React.useState<number | null>(null);
  const [confirm, setConfirm] = React.useState<{ tool: ToolRecord; publish: boolean } | null>(null);
  const [publishing, setPublishing] = React.useState<{ id: number; checksum: string; name: string } | null>(null);

  const tools = sortedByName(group.tools ?? []);
  const ownTools = tools.filter((tool) => !isBuiltInTool(tool));
  const publishedCount = tools.filter((tool) => tool.status === "active").length;
  const liveAgentsOf = (tool: ToolRecord) => agentsFromLinks((toolLinks ?? []).filter((link) => link.agentToolRegistry?.id === tool.id)).filter((agent) => agent.status === "active");
  const refresh = () => { onChanged(); void links.refetch(); };

  const setPublished = async (tool: ToolRecord, publish: boolean) => {
    setConfirm(null);
    setBusyId(tool.id);
    try {
      // Publishing checks the code as it is saved now, which can be newer than what the hub loaded.
      const current = publish ? recordFrom(await solidGet(`/agent-tool-registry/${tool.id}`)) : tool;
      // The API retries a tool that failed to load only once it is a draft again.
      if (!publish || current.status === "load_failed") await solidPatch(`/agent-tool-registry/${tool.id}`, { status: "inactive" });
      if (publish) setPublishing({ id: tool.id, checksum: await checksumOf(current.sourceCode ?? ""), name: current.name });
      else {
        dispatch(showToast({ severity: "success", summary: "Tool unpublished", detail: `${tool.name} is a draft again.` }));
        refresh();
      }
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: publish ? "Tool not published" : "Tool not unpublished", detail: errorMessage(error) }));
    } finally {
      setBusyId(null);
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
      status={<><SetupPill group={group} />{toolLinks && <span className="agent-hub__hint">{agents.length ? `Used by ${countLabel(agents.length, "agent")}` : "Not used by an agent yet"}</span>}</>}
      actions={<>
        <button type="button" className="agent-hub__btn agent-hub__btn--sm agent-hub__btn--primary" aria-haspopup="dialog" disabled={!publishedCount} title={publishedCount ? undefined : "Publish a tool first"} onClick={() => setAdding(true)}>Add to an agent</button>
        {groupSetup(group) !== "none" && <button type="button" className="agent-hub__btn agent-hub__btn--sm" aria-haspopup="dialog" onClick={onConfigure}>Configuration</button>}
        <Link className="agent-hub__btn agent-hub__btn--sm tools-hub__edit" to={toolGroupPath(group.id)} aria-label={`Edit ${groupLabel(group)}`} title="Edit group"><Pencil size={14} aria-hidden="true" /></Link>
      </>}
      controlFor={(tool) => !isBuiltInTool(tool) && <>
        {tool.status === "load_failed" && <span className={`agent-hub__pill${failedStatus.pill}`}>{failedStatus.label}</span>}
        <EditorSwitch checked={tool.status === "active"} label={`${tool.name} is published`} disabled={!toolLinks || busyId !== null || publishing !== null} onChange={(publish) => toggle(tool, publish)} />
      </>}
      toolPath={(tool) => groupToolPath(group.id, tool.name ?? "")} onClose={onClose} />
    {confirm && <EditorModal open title={`${confirm.publish ? "Publish" : "Unpublish"} ${confirm.tool.name}?`} onClose={() => setConfirm(null)}
      footer={<><button type="button" className="agent-hub__btn agent-hub__btn--ghost" onClick={() => setConfirm(null)}>Cancel</button>
        <button type="button" className={`agent-hub__btn agent-hub__btn--${confirm.publish ? "primary" : "danger"}`} onClick={() => void setPublished(confirm.tool, confirm.publish)}>{confirm.publish ? "Publish" : "Unpublish"}</button></>}>
      <p className="agent-ed__modal-text">Live agents that use this tool go back to draft until you publish them again: <b>{liveAgentsOf(confirm.tool).map(agentLabel).join(", ")}</b>.</p>
    </EditorModal>}
    {publishing && <AgentToolActivationDialog open toolId={publishing.id} checksum={publishing.checksum} toolName={publishing.name}
      onOpenChange={(open) => { if (!open) { setPublishing(null); refresh(); } }}
      onActivated={async () => { await solidPatch(`/agent-tool-registry/${publishing.id}`, { status: "active", checksum: publishing.checksum }); }} />}
    {adding && <AddToAgentDialog group={group} onClose={() => { setAdding(false); void links.refetch(); }} />}
  </>;
}
