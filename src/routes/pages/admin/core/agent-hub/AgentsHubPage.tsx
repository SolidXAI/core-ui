import React from "react";
import qs from "qs";
import { Plus, Search, Sparkles } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { SolidMaterialSymbol } from "../../../../../components/common/SolidMaterialSymbol";
import {
  AGENT_HUB_SAMPLE_PROMPTS, AGENT_HUB_STATUS_TABS, AGENT_PROPOSAL_NEW_PATH, agentEditorPath, agentProposalPath,
  agentStatusPresentation, shortModelLabel, staticActivityBars, type AgentHubStatusFilter,
} from "./agentHubData";
import "./agentHub.css";

const entityApi = createSolidEntityApi("agentRegistry");
const PAGE_SIZE = 12;
const CARD_FIELDS = ["id", "name", "title", "description", "iconName", "status", "reasoningModelKey", "isBuiltin"];

type AgentCardRecord = {
  id: number; name?: string; title?: string; description?: string; iconName?: string; status?: string;
  reasoningModelKey?: string; isBuiltin?: boolean; tags?: { id: number; name?: string }[];
};

function newPromptKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function searchFilter(search: string) {
  const term = search.trim();
  if (!term) return [];
  return [{ $or: ["name", "title", "description"].map((field) => ({ [field]: { $containsi: term } })) }];
}

function AgentHubCard({ agent, onOpen }: { agent: AgentCardRecord; onOpen: () => void }) {
  const title = agent.title?.trim() || agent.name?.trim() || "Untitled agent";
  const status = agentStatusPresentation(agent.status);
  const tags = [...(agent.isBuiltin ? [{ id: -1, name: "built-in" }] : []), ...(agent.tags ?? [])].filter((tag) => tag.name);
  const model = shortModelLabel(agent.reasoningModelKey);
  return (
    <button type="button" className="agent-hub__card agent-hub-card" onClick={onOpen} aria-label={`Open ${title}`}>
      <div className="agent-hub-card__top">
        <span className="agent-hub__icon-tile" aria-hidden="true">
          <SolidMaterialSymbol name={agent.iconName?.trim() || "smart_toy"} size={18} />
        </span>
        <div className="agent-hub-card__heading">
          <div className="agent-hub-card__title-row">
            <span className="agent-hub-card__title" title={title}>{title}</span>
            <span className={`agent-hub__pill agent-hub__pill--${status.tone}`}>{status.label}</span>
          </div>
          <div className="agent-hub-card__tags">
            {tags.slice(0, 3).map((tag) => <span className="agent-hub__tag" key={tag.id}>{tag.name}</span>)}
          </div>
        </div>
      </div>
      <p className="agent-hub__meta agent-hub-card__desc">{agent.description?.trim() || "No description yet."}</p>
      <div className="agent-hub__divider" />
      <div className="agent-hub-card__foot">
        <span className="agent-hub__hint" title={agent.reasoningModelKey}>{model || "No model set"}</span>
        <div className="agent-hub__row" style={{ gap: 10 }}>
          <span className="agent-hub__hint">- sessions</span>
          <div className="agent-hub-card__bars" aria-hidden="true">
            {staticActivityBars(agent.id).map((height, index) => <i key={index} style={{ height }} />)}
          </div>
        </div>
      </div>
    </button>
  );
}

/** Agents hub: describe a new agent for Solid Native to draft, and browse existing agents. */
export default function AgentsHubPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [prompt, setPrompt] = React.useState("");
  const appliedSearch = params.get("q") ?? "";
  const [search, setSearch] = React.useState(appliedSearch);
  const [offset, setOffset] = React.useState(0);
  const toolbarRef = React.useRef<HTMLDivElement>(null);
  const status = (AGENT_HUB_STATUS_TABS.some((tab) => tab.value === params.get("status")) ? params.get("status") : "all") as AgentHubStatusFilter;

  // Keep the menu's query params so the sidebar item stays highlighted.
  const updateParams = React.useCallback((changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value); else next.delete(key);
    }
    setParams(next, { replace: true });
  }, [params, setParams]);

  React.useEffect(() => {
    setSearch((current) => current.trim() === appliedSearch ? current : appliedSearch);
  }, [appliedSearch]);

  React.useEffect(() => {
    const term = search.trim();
    if (term === appliedSearch) return;
    const timer = window.setTimeout(() => {
      setOffset(0);
      updateParams({ q: term || null });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search, appliedSearch, updateParams]);

  const statusFilter = status === "all" ? [] : [{ status: { $eq: status } }];
  const listQuery = qs.stringify({
    offset, limit: PAGE_SIZE, sort: ["id:desc"], fields: CARD_FIELDS, populate: ["tags"],
    filters: { $and: [...statusFilter, ...searchFilter(appliedSearch)] },
  }, { encodeValuesOnly: true });
  const countQuery = qs.stringify({
    groupBy: ["status"], aggregates: ["count"], sort: ["status:asc"], limit: 100,
    filters: { $and: searchFilter(appliedSearch) },
  }, { encodeValuesOnly: true });
  const list = entityApi.useGetSolidEntitiesQuery(listQuery);
  const counts = entityApi.useGetSolidEntitiesQuery(countQuery);
  const agents = (list.currentData?.records ?? []) as AgentCardRecord[];
  const total = Number(list.currentData?.meta?.totalRecords ?? agents.length);
  const lastOffset = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1) * PAGE_SIZE;
  React.useEffect(() => {
    if (list.currentData && offset > lastOffset) setOffset(lastOffset);
  }, [list.currentData, offset, lastOffset]);

  const changePage = (nextOffset: number) => {
    setOffset(nextOffset);
    toolbarRef.current?.scrollIntoView({ block: "start" });
  };

  const countByStatus = React.useMemo(() => {
    const result: Record<string, number> = {};
    for (const group of (Array.isArray(counts.currentData?.groupMeta) ? counts.currentData?.groupMeta : []) as any[]) {
      const key = String(group?.groupValue ?? "");
      const count = Number(group?.count ?? 0);
      result[key] = (result[key] ?? 0) + (Number.isFinite(count) ? count : 0);
    }
    return result;
  }, [counts.currentData]);
  const tabCount = (value: AgentHubStatusFilter) => value === "all"
    ? Object.values(countByStatus).reduce((sum, count) => sum + count, 0)
    : countByStatus[value] ?? 0;

  const draftWithAi = () => {
    const text = prompt.trim();
    if (!text) return;
    navigate(AGENT_PROPOSAL_NEW_PATH, { state: { prompt: text, promptKey: newPromptKey() } });
  };
  const openAgent = (agent: AgentCardRecord) =>
    navigate(agent.status === "proposed" ? agentProposalPath(agent.id) : agentEditorPath(agent.id));

  return (
    <main className="agent-hub-page-scroll">
      <div className="agent-hub agent-hub-page">
        <div className="agent-hub-page__head">
          <div>
            <h1 className="agent-hub-page__title">Agents</h1>
            <p className="agent-hub__meta">Your agents, and a fast way to make a new one.</p>
          </div>
          <button type="button" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm" onClick={() => navigate(agentEditorPath("new"))}>
            <Plus size={14} aria-hidden="true" />New agent
          </button>
        </div>

        <section className="agent-hub__card agent-hub-page__new" aria-labelledby="agent-hub-new-title">
          <div className="agent-hub__row" style={{ gap: 10 }}>
            <span className="agent-hub__icon-tile agent-hub__icon-tile--sm agent-hub__icon-tile--accent" aria-hidden="true"><Sparkles size={15} /></span>
            <h2 id="agent-hub-new-title">What should your next agent do?</h2>
          </div>
          <label className="agent-hub__sr" htmlFor="agent-hub-describe">Describe your agent</label>
          <div className="agent-hub__composer">
            <textarea id="agent-hub-describe" rows={2} value={prompt} onChange={(event) => setPrompt(event.target.value)}
              placeholder="e.g. Every weekday morning, check new security advisories against our applications and open a Jira issue for anything critical"
              onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); draftWithAi(); } }} />
            <div className="agent-hub__row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
              <div className="agent-hub__row" style={{ flexWrap: "wrap", gap: 6 }}>
                {AGENT_HUB_SAMPLE_PROMPTS.map((sample) => (
                  <button type="button" className="agent-hub__chip" key={sample.label} onClick={() => setPrompt(sample.prompt)}>
                    <SolidMaterialSymbol name={sample.icon} size={14} aria-hidden="true" />{sample.label}
                  </button>
                ))}
              </div>
              <button type="button" className="agent-hub__btn agent-hub__btn--primary" disabled={!prompt.trim()} onClick={draftWithAi}>
                <Sparkles size={14} aria-hidden="true" />Draft with AI
              </button>
            </div>
          </div>
        </section>

        <div ref={toolbarRef} className="agent-hub-page__toolbar">
          <div className="agent-hub__seg" role="group" aria-label="Status">
            {AGENT_HUB_STATUS_TABS.map((tab) => (
              <button type="button" key={tab.value} aria-pressed={status === tab.value}
                onClick={() => { updateParams({ status: tab.value === "all" ? null : tab.value }); setOffset(0); }}>
                {tab.label} <span>{counts.currentData ? tabCount(tab.value) : "–"}</span>
              </button>
            ))}
          </div>
          <div className="agent-hub-page__search">
            <label className="agent-hub__sr" htmlFor="agent-hub-find">Search agents</label>
            <Search size={14} aria-hidden="true" />
            <input id="agent-hub-find" value={search} placeholder="Search agents" onChange={(event) => setSearch(event.target.value)} />
          </div>
        </div>

        {(list.isFetching && !list.currentData) || (list.currentData && offset > lastOffset) ? <div className="agent-hub__empty" role="status">Loading agents…</div>
          : list.isError ? <div className="agent-hub__empty" role="alert">
            Agents could not be loaded. <button type="button" className="agent-hub__btn agent-hub__btn--sm" onClick={() => void list.refetch()}>Retry</button>
          </div>
          : !agents.length ? <div className="agent-hub__empty">{appliedSearch ? `No agents match "${appliedSearch}".` : "No agents here yet."}</div>
          : <>
            <div className="agent-hub-page__grid">
              {agents.map((agent) => <AgentHubCard key={agent.id} agent={agent} onOpen={() => openAgent(agent)} />)}
            </div>
            <nav className="agent-hub-page__pager" aria-label="Agent pages">
              <span className="agent-hub__hint" role="status">{offset + 1}–{offset + agents.length} of {total}</span>
              <div className="agent-hub__row">
                <button type="button" className="agent-hub__btn" disabled={!offset || list.isFetching}
                  onClick={() => changePage(offset - PAGE_SIZE)}>Previous</button>
                <button type="button" className="agent-hub__btn" disabled={offset >= lastOffset || list.isFetching}
                  onClick={() => changePage(offset + PAGE_SIZE)}>Next</button>
              </div>
            </nav>
          </>}
      </div>
    </main>
  );
}
