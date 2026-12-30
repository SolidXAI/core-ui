import React from "react";
import qs from "qs";
import { Bot } from "lucide-react";
import { useNavigate } from "react-router";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import {
  AGENT_HUB_SAMPLE_PROMPTS, AGENT_HUB_STATUS_TABS, AGENT_PROPOSAL_NEW_PATH, agentEditorPath, agentProposalPath,
  agentStatusPresentation, shortModelLabel, type AgentHubStatusFilter,
} from "./agentHubData";
import { EmptyState, Segmented, SkeletonCards } from "./EditorKit";
import { HubCard, HubCreate, HubHead, HubIcon, HubPager, HubSearch, useHubParams, usePage, withCount } from "./HubKit";
import { FRESH } from "./freshOnOpen";

const entityApi = createSolidEntityApi("agentRegistry");
const PAGE_SIZE = 12;
const CARD_FIELDS = ["id", "name", "title", "description", "iconName", "status", "reasoningModelKey", "isBuiltin"];

type AgentCardRecord = {
  id: number; name?: string; title?: string; description?: string; iconName?: string; status?: string;
  reasoningModelKey?: string; isBuiltin?: boolean; tags?: { id: number; name?: string }[];
};

function searchFilter(search: string) {
  const term = search.trim();
  if (!term) return [];
  return [{ $or: ["name", "title", "description"].map((field) => ({ [field]: { $containsi: term } })) }];
}

function AgentCard({ agent, onOpen }: { agent: AgentCardRecord; onOpen: () => void }) {
  const status = agentStatusPresentation(agent.status);
  return <HubCard icon={<HubIcon name={agent.iconName?.trim() || "smart_toy"} />} title={agent.title?.trim() || agent.name?.trim() || "Untitled agent"}
    description={agent.description} pill={<span className={`agent-hub__pill agent-hub__pill--${status.tone}`}>{status.label}</span>}
    tags={[...(agent.isBuiltin ? ["Built-in"] : []), ...(agent.tags ?? []).flatMap((tag) => tag.name ? [tag.name] : [])]}
    meta={shortModelLabel(agent.reasoningModelKey) || "No model set"} onOpen={onOpen} />;
}

/** Agents hub: describe a new agent for Ozzy to draft, and browse existing agents. */
export default function AgentsHubPage() {
  const navigate = useNavigate();
  const { params, updateParams, search, setSearch, appliedSearch } = useHubParams();
  const toolbarRef = React.useRef<HTMLDivElement>(null);
  const status = AGENT_HUB_STATUS_TABS.find((tab) => tab.value === params.get("status"))?.value ?? "all";
  const [offset, setOffset] = usePage(`${status}|${appliedSearch}`);

  const statusFilter = status === "all" ? [] : [{ status: { $eq: status } }];
  const listQuery = qs.stringify({
    offset, limit: PAGE_SIZE, sort: ["id:desc"], fields: CARD_FIELDS, populate: ["tags"],
    filters: { $and: [...statusFilter, ...searchFilter(appliedSearch)] },
  }, { encodeValuesOnly: true });
  const countQuery = qs.stringify({
    groupBy: ["status"], aggregates: ["count"], sort: ["status:asc"], limit: 100,
    filters: { $and: searchFilter(appliedSearch) },
  }, { encodeValuesOnly: true });
  const list = entityApi.useGetSolidEntitiesQuery(listQuery, FRESH);
  const counts = entityApi.useGetSolidEntitiesQuery(countQuery, FRESH);
  const agents = (list.currentData?.records ?? []) as AgentCardRecord[];
  const total = Number(list.currentData?.meta?.totalRecords ?? agents.length);

  const countByStatus = React.useMemo(() => {
    const result: Record<string, number> = {};
    for (const group of (Array.isArray(counts.currentData?.groupMeta) ? counts.currentData?.groupMeta : []) as any[]) {
      const key = String(group?.groupValue ?? "");
      const count = Number(group?.count ?? 0);
      result[key] = (result[key] ?? 0) + (Number.isFinite(count) ? count : 0);
    }
    return result;
  }, [counts.currentData]);
  const tabCount = (value: AgentHubStatusFilter) => !counts.currentData ? undefined : value === "all"
    ? Object.values(countByStatus).reduce((sum, count) => sum + count, 0)
    : countByStatus[value] ?? 0;

  return <main className="agent-hub hub"><div className="hub__main"><div className="hub__page">
    <HubHead title="Agents">Assistants that work with your tools and skills.</HubHead>
    <HubCreate question="What should your next agent do?" newLabel="New agent" path={AGENT_PROPOSAL_NEW_PATH} examples={AGENT_HUB_SAMPLE_PROMPTS} />

    <div ref={toolbarRef} className="hub__toolbar">
      <Segmented label="Status" value={status} options={AGENT_HUB_STATUS_TABS.map((tab) => ({ value: tab.value, label: withCount(tab.label, tabCount(tab.value)) }))}
        onChange={(value) => updateParams({ status: value === "all" ? null : value })} />
      <HubSearch label="Search agents" value={search} onChange={setSearch} />
    </div>

    {list.isError ? <EmptyState alert icon={<Bot size={20} />} title="Agents could not be loaded" action={<button type="button" className="agent-hub__btn" onClick={() => void list.refetch()}>Try again</button>} />
      : !list.currentData ? <SkeletonCards label="Loading agents" className="hub__grid" />
      : !total ? <EmptyState icon={<Bot size={20} />} title={appliedSearch ? `No agents match "${appliedSearch}"` : "No agents here yet"}>
        {appliedSearch ? "Try another name." : "Describe one above to get started."}</EmptyState>
      : <div className="hub__grid">{agents.map((agent) => <AgentCard key={agent.id} agent={agent}
        onOpen={() => navigate(agent.status === "proposed" ? agentProposalPath(agent.id) : agentEditorPath(agent.id))} />)}</div>}
    {list.currentData && <HubPager label="Agent pages" offset={offset} total={total} pageSize={PAGE_SIZE} busy={list.isFetching}
      onChange={(next) => { setOffset(next); toolbarRef.current?.scrollIntoView({ block: "start" }); }} />}
  </div></div></main>;
}
