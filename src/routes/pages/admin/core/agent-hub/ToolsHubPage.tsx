import React from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router";
import { Wrench } from "lucide-react";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { solidPatch } from "../../../../../http/solidHttp";
import { SolidMaterialSymbol } from "../../../../../components/common/SolidMaterialSymbol";
import { AgentToolActivationDialog } from "../AgentToolActivationDialog";
import { EditorSelect, EmptyState, Segmented, SkeletonCards } from "./EditorKit";
import { HubCard, HubCreate, HubHead, HubIcon, HubPager, HubSearch, useHubParams, usePage } from "./HubKit";
import { ToolGroupConfigurationDialog } from "./ToolGroupConfigurationDialog";
import { ToolGroupIcon } from "./ToolGroupIcon";
import { ToolGroupPanel, ToolsPanel, type FailedPublish, type ToolProgress } from "./ToolGroupPanel";
import {
  countLabel, groupLabel, groupSetup, groupSource, isPlannedGroup, CATEGORY_COUNTS_QUERY, filtersRelations, groupsByIdQuery, hubGroupsQuery, HUB_CONFIGURED, HUB_PAGE_SIZE, HUB_TEAM, looseToolsQuery, recordFrom,
  sortedByName, TOOL_GROUP_NEW_PATH, TOOL_SOURCE_TABS, toolProposalPath, TOOLS_HUB_SAMPLE_PROMPTS,
  toolStatusPresentation, type NamedRecord, type ToolGroupRecord, type ToolGroupWithTools, type ToolRecord, type HubFilters,
} from "./toolsHubData";
import { displayNameOf } from "./displayName";
import { FRESH } from "./freshOnOpen";
import "./toolsHub.css";

const agentToolApi = createSolidEntityApi("agentTool");
const toolApi = createSolidEntityApi("agentToolRegistry");
const groupApi = createSolidEntityApi("agentToolGroup");
const categoryApi = createSolidEntityApi("agentToolCategory");
const CATEGORIES_QUERY = "offset=0&limit=1000";
const NO_FILTERS: HubFilters = { search: "", source: "all", category: "" };
const GROUP_QUERY = "populate[0]=tools&populate[1]=categories&populateMedia[0]=image";
const BUILT_IN = "built-in";

function Section({ title, hint, busy, pager, children }: { title: string; hint?: string; busy?: boolean; pager?: React.ReactNode; children: React.ReactNode }) {
  return <section className={`hub__section${busy ? " is-busy" : ""}`} aria-label={title} aria-busy={busy}>
    <div className="agent-hub__row agent-ed__between"><h2 className="agent-ed__h2">{title}</h2>{hint && <span className="agent-hub__hint">{hint}</span>}</div>
    <div className="hub__grid">{children}</div>
    {pager}
  </section>;
}

/** Tools hub: describe the tools you need for Ozzy to draft as a group, and browse tool groups by category. */
export default function ToolsHubPage() {
  const navigate = useNavigate();
  const { params, updateParams, search, setSearch, appliedSearch } = useHubParams();
  // Links from before "your team" was only a source still use it as a category.
  const linkedCategory = params.get("category") ?? "";
  const category = linkedCategory === HUB_TEAM ? "" : linkedCategory;
  const source = linkedCategory === HUB_TEAM ? "team" : TOOL_SOURCE_TABS.find((tab) => tab.value === params.get("source"))?.value ?? "all";
  const openKey = params.get("group") ?? "";

  const filters = { search: appliedSearch, source, category };
  const filtersKey = JSON.stringify(filters);
  const [groupsOffset, setGroupsOffset] = usePage(filtersKey);
  const [customOffset, setCustomOffset] = usePage(filtersKey);
  const showBuiltIn = !category && source !== "team";
  const showCustom = !category && source !== "curated";
  const categoryList = categoryApi.useGetSolidEntitiesQuery(CATEGORIES_QUERY, FRESH);
  const groups = groupApi.useGetSolidEntitiesQuery(hubGroupsQuery(filters, groupsOffset), FRESH);
  const reloadsGroups = filtersRelations(filters);
  const groupIds = ((groups.data?.records ?? []) as ToolGroupWithTools[]).map((group) => group.id);
  const reloadedGroups = groupApi.useGetSolidEntitiesQuery(groupsByIdQuery(groupIds), { ...FRESH, skip: !reloadsGroups || !groupIds.length });
  const configuredCount = groupApi.useGetSolidEntitiesQuery(hubGroupsQuery({ ...NO_FILTERS, category: HUB_CONFIGURED }, 0, 1), FRESH);
  const categoryCounts = groupApi.useGetSolidEntitiesQuery(CATEGORY_COUNTS_QUERY, FRESH);
  // Tools without a group are listed on their own, so none goes missing.
  const custom = toolApi.useGetSolidEntitiesQuery(looseToolsQuery("custom", appliedSearch, customOffset), { ...FRESH, skip: !showCustom });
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

  const lists = [categoryList, groups, configuredCount, categoryCounts, ...(reloadsGroups && groupIds.length ? [reloadedGroups] : []), ...(showCustom ? [custom] : []), ...(showBuiltIn ? [builtInCount] : [])];
  const failed = lists.some((list) => list.isError);
  const loading = !failed && lists.some((list) => !list.data);
  const retry = () => lists.forEach((list) => void list.refetch());
  const isEmpty = !groupRecords.length && !customRecords.length && !builtInTotal;
  const sectionTitle = category === HUB_CONFIGURED ? "Configured" : categories.find((item) => String(item.id) === category)?.name ?? "Groups";
  const categoryOptions = [
    { value: "", label: "All categories" },
    ...categories.map((item) => ({ value: String(item.id), label: `${item.name ?? ""}${categoryCounts.data ? ` (${countOfCategory(item.id)})` : ""}` })),
    { value: HUB_CONFIGURED, label: `Configured${configuredCount.data ? ` (${totalOf(configuredCount)})` : ""}` },
  ];

  return <main className="agent-hub hub tools-hub">
    <div className="hub__main"><div className="hub__page">
      <HubHead title="Tool groups">Tools that work together and share one configuration.</HubHead>
      <HubCreate question="What should your next tools do?" newLabel="New tool group" path={TOOL_GROUP_NEW_PATH} examples={TOOLS_HUB_SAMPLE_PROMPTS} />

      <div className="hub__toolbar">
        <div className="hub__filters">
          <Segmented label="Source" options={TOOL_SOURCE_TABS} value={source} onChange={(value) => updateParams({ source: value === "all" ? null : value, category: category || null })} />
          <EditorSelect label="Category" value={category} options={categoryOptions} onChange={(value) => updateParams({ category: value || null, source: source === "all" ? null : source })} />
        </div>
        <HubSearch label="Search groups and tools" value={search} onChange={setSearch} />
      </div>

      {failed ? <EmptyState alert icon={<Wrench size={20} />} title="Tools could not be loaded" action={<button type="button" className="agent-hub__btn" onClick={retry}>Try again</button>} />
        : loading ? <SkeletonCards label="Loading tools" className="hub__grid" />
        : <>
          {groupRecords.length > 0 && <Section title={sectionTitle} hint={countLabel(totalOf(groups), "group")} busy={groups.isFetching || reloadedGroups.isFetching}
            pager={<HubPager label="Tool group pages" offset={groupsOffset} total={totalOf(groups)} pageSize={HUB_PAGE_SIZE} busy={groups.isFetching} onChange={setGroupsOffset} />}>
            {groupRecords.map((group) => <HubCard key={group.id} icon={<ToolGroupIcon group={group} />} title={groupLabel(group)} description={group.description}
              tags={(group.categories ?? []).flatMap((item) => item.name ? [item.name] : [])}
              meta={countLabel(group.tools.length, "tool")}
              pill={isPlannedGroup(group) ? <span className="agent-hub__tag">Coming soon</span> : groupSetup(group) === "needs-setup" && <span className="agent-hub__pill agent-ed__pill--warn">Needs setup</span> || groupSource(group) === "curated" && <span className="agent-hub__tag">Built-in</span>}
              selected={openGroup?.id === group.id} onOpen={() => updateParams({ group: String(group.id) })} />)}
          </Section>}
          {(builtInTotal > 0 || customRecords.length > 0) && <Section title="Tools without a group" busy={custom.isFetching}
            pager={showCustom && <HubPager label="Tool pages" offset={customOffset} total={totalOf(custom)} pageSize={HUB_PAGE_SIZE} busy={custom.isFetching} onChange={setCustomOffset} />}>
            {builtInTotal > 0 && <HubCard icon={<HubIcon name="inventory_2" />} title="Built-in tools" description="Tools that come with SolidX and have no group yet." meta={countLabel(builtInTotal, "tool")}
              selected={openKey === BUILT_IN} onOpen={() => updateParams({ group: BUILT_IN })} />}
            {customRecords.map((tool) => {
              const status = toolStatusPresentation(tool.status);
              return <HubCard key={tool.id} icon={<HubIcon name={tool.iconName?.trim() || "build"} />} title={displayNameOf(tool)} code={tool.name} description={tool.description} meta={tool.type === "thirdparty" ? "Third party" : "Python"}
                pill={tool.status !== "active" && <span className={`agent-hub__pill${status.pill}`}>{status.label}</span>} onOpen={() => navigate(toolProposalPath(tool.id))} />;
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
