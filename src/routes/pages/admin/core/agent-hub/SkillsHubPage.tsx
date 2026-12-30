import React from "react";
import { BookOpen } from "lucide-react";
import { useNavigate } from "react-router";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { EmptyState, Segmented, SkeletonCards } from "./EditorKit";
import { HubCard, HubCreate, HubHead, HubIcon, HubPager, HubSearch, useHubParams, usePage, withCount } from "./HubKit";
import { displayNameOf } from "./displayName";
import { FRESH } from "./freshOnOpen";
import {
  isBuiltInSkill, SKILL_NEW_PATH, SKILL_SOURCE_TABS, SKILLS_HUB_SAMPLE_PROMPTS, skillCountsQuery, skillPath, skillsQuery, skillTabCounts, type SkillRecord,
} from "./skillsHubData";
import { countLabel, HUB_PAGE_SIZE } from "./toolsHubData";

const skillApi = createSolidEntityApi("agentSkillRegistry");

function SkillCard({ skill, onOpen }: { skill: SkillRecord; onOpen: () => void }) {
  const agents = skill.agentSkills?.length ?? 0;
  return <HubCard icon={<HubIcon name={skill.iconName?.trim() || "menu_book"} />} title={displayNameOf(skill)} code={skill.name} description={skill.description}
    pill={isBuiltInSkill(skill) ? <span className="agent-hub__tag">Built-in</span> : undefined} tags={(skill.tags ?? []).flatMap((tag) => tag.name ? [tag.name] : [])}
    meta={agents ? `Used by ${countLabel(agents, "agent")}` : "Not used yet"} onOpen={onOpen} />;
}

/** Skills hub: describe a new skill for Ozzy to write, and browse the skills agents can load. */
export default function SkillsHubPage() {
  const navigate = useNavigate();
  const { params, updateParams, search, setSearch, appliedSearch } = useHubParams();
  const toolbarRef = React.useRef<HTMLDivElement>(null);
  const source = SKILL_SOURCE_TABS.find((tab) => tab.value === params.get("source"))?.value ?? "all";
  const [offset, setOffset] = usePage(`${source}|${appliedSearch}`);

  const list = skillApi.useGetSolidEntitiesQuery(skillsQuery(source, appliedSearch, offset, HUB_PAGE_SIZE), FRESH);
  const countList = skillApi.useGetSolidEntitiesQuery(skillCountsQuery(appliedSearch), FRESH);
  const skills = (list.currentData?.records ?? []) as SkillRecord[];
  const total = Number(list.currentData?.meta?.totalRecords ?? skills.length);
  const counts = countList.currentData && skillTabCounts(Array.isArray(countList.currentData.groupMeta) ? countList.currentData.groupMeta : []);

  return <main className="agent-hub hub"><div className="hub__main"><div className="hub__page">
    <HubHead title="Skills">Reusable know-how in plain Markdown. Agents load a skill when a task calls for it.</HubHead>
    <HubCreate question="What should your next skill teach?" newLabel="New skill" path={SKILL_NEW_PATH} examples={SKILLS_HUB_SAMPLE_PROMPTS} />

    <div ref={toolbarRef} className="hub__toolbar">
      <Segmented label="Type" value={source} options={SKILL_SOURCE_TABS.map((tab) => ({ value: tab.value, label: withCount(tab.label, counts?.[tab.value]) }))}
        onChange={(value) => updateParams({ source: value === "all" ? null : value })} />
      <HubSearch label="Search skills" value={search} onChange={setSearch} />
    </div>

    {list.isError ? <EmptyState alert icon={<BookOpen size={20} />} title="Skills could not be loaded" action={<button type="button" className="agent-hub__btn" onClick={() => void list.refetch()}>Try again</button>} />
      : !list.currentData ? <SkeletonCards label="Loading skills" className="hub__grid" />
      : !total ? <EmptyState icon={<BookOpen size={20} />} title={appliedSearch ? `No skills match "${appliedSearch}"` : "No skills here yet"}>
        {appliedSearch ? "Try another name." : "Describe one above to get started."}</EmptyState>
      : <div className="hub__grid">{skills.map((skill) => <SkillCard key={skill.id} skill={skill} onOpen={() => navigate(skillPath(skill.id))} />)}</div>}
    {list.currentData && <HubPager label="Skill pages" offset={offset} total={total} pageSize={HUB_PAGE_SIZE} busy={list.isFetching}
      onChange={(next) => { setOffset(next); toolbarRef.current?.scrollIntoView({ block: "start" }); }} />}
  </div></div></main>;
}
