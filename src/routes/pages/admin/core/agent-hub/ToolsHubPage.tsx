import React from "react";
import qs from "qs";
import { useDispatch } from "react-redux";
import { useNavigate, useSearchParams } from "react-router";
import { Plus, Search, Sparkles, Wrench } from "lucide-react";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { solidPatch } from "../../../../../http/solidHttp";
import { SolidMaterialSymbol } from "../../../../../components/common/SolidMaterialSymbol";
import { AgentToolActivationDialog } from "../AgentToolActivationDialog";
import { EmptyState, Segmented } from "./EditorKit";
import { SetupPill, ToolGroupConfigurationDialog } from "./ToolGroupConfigurationDialog";
import { ToolGroupIcon } from "./ToolGroupIcon";
import { sourceLabel, ToolGroupPanel, ToolsPanel, type FailedPublish, type ToolProgress } from "./ToolGroupPanel";
import {
  countLabel, groupLabel, CATEGORY_COUNTS_QUERY, filtersRelations, groupsByIdQuery, hubGroupsQuery, HUB_CONFIGURED, HUB_PAGE_SIZE, HUB_TEAM, looseToolsQuery, recordFrom,
  sortedByName, TOOL_GROUP_NEW_PATH, TOOL_SOURCE_TABS, toolProposalPath, TOOLS_HUB_SAMPLE_PROMPTS,
  toolStatusPresentation, type NamedRecord, type ToolGroupRecord, type ToolGroupWithTools, type ToolRecord, type HubFilters, type ToolSource,
} from "./toolsHubData";
import { FRESH } from "./freshOnOpen";
import "./agentHub.css";
import "./agentEditor.css";
import "./toolsHub.css";

const agentToolApi = createSolidEntityApi("agentTool");
const toolApi = createSolidEntityApi("agentToolRegistry");
const groupApi = createSolidEntityApi("agentToolGroup");
const categoryApi = createSolidEntityApi("agentToolCategory");
const CATEGORIES_QUERY = "offset=0&limit=1000";
const NO_FILTERS: HubFilters = { search: "", source: "all", category: "" };
const GROUP_QUERY = "populate[0]=tools&populate[1]=categories&populateMedia[0]=image";
const BUILT_IN = "built-in";

const IconTile = ({ name }: { name: string }) => <span className="agent-hub__icon-tile" aria-hidden="true"><SolidMaterialSymbol name={name} size={18} /></span>;

function HubCard({ icon, title, description, tags, pill, mono = false, selected, onOpen }: {
  icon: React.ReactNode; title: string; description?: string | null; tags: string[]; pill?: React.ReactNode; mono?: boolean; selected?: boolean; onOpen: () => void;
}) {
  return <button type="button" className={`agent-hub__card tools-hub__card${selected ? " is-selected" : ""}`} aria-pressed={selected} onClick={onOpen}>
    <span className="agent-hub__row agent-ed__between">{icon}{pill}</span>
    <span className="tools-hub__card-copy"><b className={mono ? "agent-ed__mono-name" : undefined}>{title}</b><span className="agent-hub__meta">{description?.trim() || "No description yet."}</span></span>
    <span className="agent-hub__row tools-hub__tags">{tags.map((tag) => <span className="agent-hub__tag" key={tag}>{tag}</span>)}</span>
  </button>;
}

function Section({ title, hint, busy, pager, children }: { title: string; hint?: string; busy?: boolean; pager?: React.ReactNode; children: React.ReactNode }) {
  return <section className={`tools-hub__section${busy ? " is-busy" : ""}`} aria-label={title} aria-busy={busy}>
    <div className="agent-hub__row agent-ed__between"><h2 className="agent-ed__h2">{title}</h2>{hint && <span className="agent-hub__hint">{hint}</span>}</div>
    <div className="tools-hub__grid">{children}</div>
    {pager}
  </section>;
}

/** The page a list is on. Goes back to the first page when `filters` changes. */
function usePage(filters: string): [number, (offset: number) => void] {
  const [page, setPage] = React.useState({ filters, offset: 0 });
  return [page.filters === filters ? page.offset : 0, (offset) => setPage({ filters, offset })];
}

function Pager({ label, offset, total, busy, onChange }: { label: string; offset: number; total: number; busy: boolean; onChange: (offset: number) => void }) {
  const lastOffset = Math.max(0, Math.ceil(total / HUB_PAGE_SIZE) - 1) * HUB_PAGE_SIZE;
  // Deleting records elsewhere can leave the list on a page that no longer exists.
  React.useEffect(() => { if (!busy && offset > lastOffset) onChange(lastOffset); });
  if (total <= HUB_PAGE_SIZE) return null;
  return <nav className="agent-hub-page__pager" aria-label={label}>
    <span className="agent-hub__hint" role="status">{offset + 1} to {Math.min(offset + HUB_PAGE_SIZE, total)} of {total}</span>
    <div className="agent-hub__row">
      <button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={!offset || busy} onClick={() => onChange(offset - HUB_PAGE_SIZE)}>Previous</button>
      <button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={offset >= lastOffset || busy} onClick={() => onChange(offset + HUB_PAGE_SIZE)}>Next</button>
    </div>
  </nav>;
}

/** Tools hub: describe the tools you need for Solid Native to draft as a group, and browse tool groups by category. */
export default function ToolsHubPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [prompt, setPrompt] = React.useState("");
  const appliedSearch = params.get("q") ?? "";
  const [search, setSearch] = React.useState(appliedSearch);
  const category = params.get("category") ?? "";
  const source = (TOOL_SOURCE_TABS.find((tab) => tab.value === params.get("source"))?.value ?? "all") as ToolSource;
  const openKey = params.get("group") ?? "";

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
    const timer = window.setTimeout(() => updateParams({ q: term || null }), 250);
    return () => window.clearTimeout(timer);
  }, [search, appliedSearch, updateParams]);

  const filters = { search: appliedSearch, source, category };
  const filtersKey = qs.stringify(filters);
  const [groupsOffset, setGroupsOffset] = usePage(filtersKey);
  const [customOffset, setCustomOffset] = usePage(filtersKey);
  const showBuiltIn = !category && source !== "team";
  const showCustom = (!category || category === HUB_TEAM) && source !== "curated";
  const categoryList = categoryApi.useGetSolidEntitiesQuery(CATEGORIES_QUERY, FRESH);
  const groups = groupApi.useGetSolidEntitiesQuery(hubGroupsQuery(filters, groupsOffset), FRESH);
  const reloadsGroups = filtersRelations(filters);
  const groupIds = ((groups.data?.records ?? []) as ToolGroupWithTools[]).map((group) => group.id);
  const reloadedGroups = groupApi.useGetSolidEntitiesQuery(groupsByIdQuery(groupIds), { ...FRESH, skip: !reloadsGroups || !groupIds.length });
  const groupCount = groupApi.useGetSolidEntitiesQuery(hubGroupsQuery(NO_FILTERS, 0, 1), FRESH);
  const teamCount = groupApi.useGetSolidEntitiesQuery(hubGroupsQuery({ ...NO_FILTERS, category: HUB_TEAM }, 0, 1), FRESH);
  const configuredCount = groupApi.useGetSolidEntitiesQuery(hubGroupsQuery({ ...NO_FILTERS, category: HUB_CONFIGURED }, 0, 1), FRESH);
  const categoryCounts = groupApi.useGetSolidEntitiesQuery(CATEGORY_COUNTS_QUERY, FRESH);
  // Tools without a group are listed on their own, so none goes missing.
  const custom = toolApi.useGetSolidEntitiesQuery(looseToolsQuery("custom", appliedSearch, customOffset), { ...FRESH, skip: !showCustom });
  const customCount = toolApi.useGetSolidEntitiesQuery(looseToolsQuery("custom", "", 0, 1), FRESH);
  const builtInCount = toolApi.useGetSolidEntitiesQuery(looseToolsQuery("built-in", appliedSearch, 0, 1), { ...FRESH, skip: !showBuiltIn });
  const builtInTools = toolApi.useGetSolidEntitiesQuery(looseToolsQuery("built-in", "", 0, 1000), { ...FRESH, skip: openKey !== BUILT_IN });

  const categories = React.useMemo(() => sortedByName((categoryList.data?.records ?? []) as NamedRecord[]), [categoryList.data]);
  const groupRecords = (!reloadsGroups ? groups.data?.records : groupIds.length ? reloadedGroups.data?.records : []) as ToolGroupWithTools[] | undefined ?? [];
  const customRecords = showCustom ? (custom.data?.records ?? []) as ToolRecord[] : [];
  const totalOf = (list: { data?: any }) => Number(list.data?.meta?.totalRecords ?? 0);
  const builtInTotal = showBuiltIn ? totalOf(builtInCount) : 0;
  const countOfCategory = (id: number) => Number(((categoryCounts.data?.groupMeta ?? []) as { groupValue?: unknown; count?: unknown }[])
    .find((item) => String(item.groupValue) === String(id))?.count ?? 0);

  // The open group can be on another page, or hidden by a filter.
  const listedGroup = groupRecords.find((group) => String(group.id) === openKey);
  const openedGroup = groupApi.useGetSolidEntityByIdQuery({ id: Number(openKey), qs: GROUP_QUERY }, { ...FRESH, skip: !Number(openKey) || !groups.data || Boolean(listedGroup) });
  const openGroup = listedGroup ?? (Number(openKey) ? recordFrom(openedGroup.currentData) as ToolGroupWithTools | undefined : undefined);
  const [configuring, setConfiguring] = React.useState<ToolGroupRecord | null>(null);
  const dispatch = useDispatch();
  const [toolProgress, setToolProgress] = React.useState<ToolProgress>({});
  const reportProgress = (toolId: number, next: ToolProgress[number]) => setToolProgress((current) => ({ ...current, [toolId]: next }));
  // Several tools can fail at once. Their dialogs open one after another.
  const [failedPublishes, setFailedPublishes] = React.useState<FailedPublish[]>([]);
  const failedPublish = failedPublishes[0];
  const mounted = React.useRef(true);
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const showFailedPublish = (failed: FailedPublish) => {
    if (mounted.current) setFailedPublishes((current) => [...current.filter((item) => item.toolId !== failed.toolId), failed]);
    return mounted.current;
  };
  const closeFailedPublish = () => {
    setFailedPublishes((current) => current.slice(1));
    void refreshGroups();
    // Publishing moves live agents back to draft, which the open panel shows.
    dispatch(agentToolApi.util.invalidateTags([{ type: "agentTool", id: "LIST" }]));
  };
  const refreshGroups = () => Promise.all([groups.refetch(), configuredCount.refetch(), ...(reloadsGroups && groupIds.length ? [reloadedGroups.refetch()] : []), ...(openGroup && !listedGroup ? [openedGroup.refetch()] : [])]);

  const draftWithAi = () => {
    const text = prompt.trim();
    if (!text) return;
    navigate(TOOL_GROUP_NEW_PATH, { state: { prompt: text, promptKey: `${Date.now()}-${Math.random().toString(36).slice(2)}` } });
  };

  const lists = [categoryList, groups, groupCount, teamCount, configuredCount, categoryCounts, customCount, ...(reloadsGroups && groupIds.length ? [reloadedGroups] : []), ...(showCustom ? [custom] : []), ...(showBuiltIn ? [builtInCount] : [])];
  const failed = lists.some((list) => list.isError);
  const loading = !failed && lists.some((list) => !list.data);
  const retry = () => lists.forEach((list) => void list.refetch());
  const isEmpty = !groupRecords.length && !customRecords.length && !builtInTotal;
  const sectionTitle = category === HUB_TEAM ? "Groups with your tools" : category === HUB_CONFIGURED ? "Configured"
    : categories.find((item) => String(item.id) === category)?.name ?? "All groups";
  const railItem = (value: string, label: string, count: number) => <button type="button" key={value || "all"} aria-pressed={category === value}
    onClick={() => updateParams({ category: value || null, ...(value === HUB_TEAM && { source: null }) })}><span>{label}</span><small>{loading || failed ? "–" : count}</small></button>;

  return <main className="agent-hub tools-hub">
    <nav className="tools-hub__rail" aria-label="Tool categories">
      <span className="agent-hub__label">Categories</span>
      {railItem("", "All groups", totalOf(groupCount))}
      {categories.map((item) => railItem(String(item.id), item.name ?? "", countOfCategory(item.id)))}
      <div className="agent-hub__divider" />
      {railItem(HUB_TEAM, "Built by your team", totalOf(teamCount) + totalOf(customCount))}
      {railItem(HUB_CONFIGURED, "Configured", totalOf(configuredCount))}
    </nav>

    <div className="tools-hub__main"><div className="tools-hub__page">
      <div className="agent-hub-page__head">
        <div><h1 className="agent-hub-page__title">Tool groups</h1><p className="agent-hub__meta">Tools that work together and share one configuration. Open a group, or describe the tools you need.</p></div>
        <button type="button" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm" onClick={() => navigate(TOOL_GROUP_NEW_PATH)}><Plus size={14} aria-hidden="true" />New tool group</button>
      </div>

      <div className="agent-hub__composer">
        <label className="agent-hub__sr" htmlFor="tools-hub-describe">What should your next tools do?</label>
        <textarea id="tools-hub-describe" rows={2} value={prompt} onChange={(event) => setPrompt(event.target.value)}
          placeholder="What should your next tools do?"
          onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); draftWithAi(); } }} />
        <div className="agent-hub__row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          <div className="agent-hub__row" style={{ flexWrap: "wrap", gap: 6 }}>
            {TOOLS_HUB_SAMPLE_PROMPTS.map((sample) => <button type="button" className="agent-hub__chip" key={sample.label} onClick={() => setPrompt(sample.prompt)}>
              <SolidMaterialSymbol name={sample.icon} size={14} aria-hidden="true" />{sample.label}
            </button>)}
          </div>
          <button type="button" className="agent-hub__btn agent-hub__btn--primary" disabled={!prompt.trim()} onClick={draftWithAi}><Sparkles size={14} aria-hidden="true" />Draft with AI</button>
        </div>
      </div>

      <div className="agent-hub-page__toolbar">
        <div className="agent-ed__search tools-hub__search"><Search size={14} aria-hidden="true" /><input className="agent-ed__input" value={search} placeholder="Search tool groups and tools" aria-label="Search tool groups and tools" onChange={(event) => setSearch(event.target.value)} /></div>
        <Segmented label="Source" options={TOOL_SOURCE_TABS} value={source} onChange={(value) => updateParams({ source: value === "all" ? null : value, ...(value === "curated" && category === HUB_TEAM && { category: null }) })} />
      </div>

      {failed ? <EmptyState alert icon={<Wrench size={20} />} title="Tools could not be loaded" action={<button type="button" className="agent-hub__btn" onClick={retry}>Retry</button>} />
        : loading ? <div className="tools-hub__grid" role="status" aria-label="Loading tools">{Array.from({ length: 6 }, (_, index) => <i key={index} className="agent-ed__skeleton tools-hub__card-skeleton" />)}</div>
        : <>
          {groupRecords.length > 0 && <Section title={sectionTitle} hint={countLabel(totalOf(groups), "group")} busy={groups.isFetching || reloadedGroups.isFetching}
            pager={<Pager label="Tool group pages" offset={groupsOffset} total={totalOf(groups)} busy={groups.isFetching} onChange={setGroupsOffset} />}>
            {groupRecords.map((group) => <HubCard key={group.id} icon={<ToolGroupIcon group={group} />} title={groupLabel(group)} description={group.description}
              tags={[countLabel(group.tools.length, "tool"), sourceLabel(group), ...(category && category !== HUB_TEAM && category !== HUB_CONFIGURED ? [] : (group.categories ?? []).map((item) => item.name ?? ""))]}
              pill={<SetupPill group={group} />} selected={openGroup?.id === group.id} onOpen={() => updateParams({ group: String(group.id) })} />)}
          </Section>}
          {builtInTotal > 0 && <Section title="Not in a group yet">
            <HubCard icon={<IconTile name="inventory_2" />} title="Built-in tools" description="Tools that come with SolidX and have no group yet." tags={[countLabel(builtInTotal, "tool"), "Curated"]}
              selected={openKey === BUILT_IN} onOpen={() => updateParams({ group: BUILT_IN })} />
          </Section>}
          {customRecords.length > 0 && <Section title="Built by your team" hint={countLabel(totalOf(custom), "tool")} busy={custom.isFetching}
            pager={<Pager label="Tool pages" offset={customOffset} total={totalOf(custom)} busy={custom.isFetching} onChange={setCustomOffset} />}>
            {customRecords.map((tool) => {
              const status = toolStatusPresentation(tool.status);
              return <HubCard key={tool.id} mono icon={<IconTile name={tool.iconName?.trim() || "build"} />} title={tool.name ?? ""} description={tool.description} tags={["1 tool", tool.type === "thirdparty" ? "Third party" : "Python"]}
                pill={<span className={`agent-hub__pill${status.pill}`}>{status.label}</span>} onOpen={() => navigate(toolProposalPath(tool.id))} />;
            })}
          </Section>}
          {isEmpty && <EmptyState icon={<Wrench size={20} />} title={appliedSearch ? `Nothing matches "${appliedSearch}"` : "Nothing here yet"}>
            {appliedSearch ? "Try another name." : "Describe the tools you need above to get started."}</EmptyState>}
        </>}
    </div></div>

    {openGroup &&
      <ToolGroupPanel
        key={openGroup.id} group={openGroup} progress={toolProgress} onProgress={reportProgress}
        onPublishFailed={showFailedPublish} onConfigure={() => setConfiguring(openGroup)} onChanged={refreshGroups}
        onClose={() => updateParams({ group: null })}
      />}
    {openKey === BUILT_IN && builtInTools.data && <ToolsPanel icon={<span className="agent-hub__icon-tile agent-hub__icon-tile--lg" aria-hidden="true"><SolidMaterialSymbol name="inventory_2" size={22} /></span>} title="Built-in tools" meta="Curated"
      description="Tools that come with SolidX and have no group yet." tools={builtInTools.data.records as ToolRecord[]} summary={String(builtInTools.data.records.length)} toolPath={(tool) => toolProposalPath(tool.id)} onClose={() => updateParams({ group: null })} />}
    {configuring && <ToolGroupConfigurationDialog group={configuring} onClose={() => setConfiguring(null)} onSaved={() => void refreshGroups()} />}
    {failedPublish && !configuring && <AgentToolActivationDialog key={failedPublish.toolId} open {...failedPublish}
      onOpenChange={(open) => { if (!open) closeFailedPublish(); }} onFailed={(reason) => reportProgress(failedPublish.toolId, { error: reason })}
      onActivated={async () => {
        await solidPatch(`/agent-tool-registry/${failedPublish.toolId}`, { status: "active", checksum: failedPublish.checksum });
        reportProgress(failedPublish.toolId, undefined);
      }} />}
  </main>;
}
