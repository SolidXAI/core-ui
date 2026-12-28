import React from "react";
import { Plus, Search, Sparkles } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { SolidMaterialSymbol } from "../../../../../components/common/SolidMaterialSymbol";
import { relativeTime } from "./agentHubData";
import { FRESH } from "./freshOnOpen";
import {
  isBuiltInSkill, SKILL_NEW_PATH, SKILL_SOURCE_TABS, SKILLS_HUB_SAMPLE_PROMPTS, skillCountsQuery, skillPath, skillsQuery, skillTabCounts,
  type SkillRecord, type SkillSource,
} from "./skillsHubData";
import { countLabel, HUB_PAGE_SIZE } from "./toolsHubData";
import "./agentHub.css";
import "./agentEditor.css";
import "./toolsHub.css";
import "./skillsHub.css";

const skillApi = createSolidEntityApi("agentSkillRegistry");

function newPromptKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function SkillCard({ skill, onOpen }: { skill: SkillRecord; onOpen: () => void }) {
  const builtIn = isBuiltInSkill(skill);
  return <button type="button" className="agent-hub__card tools-hub__card" onClick={onOpen}>
    <span className="agent-hub__row agent-ed__between">
      <span className={`agent-hub__icon-tile${builtIn ? "" : " agent-hub__icon-tile--accent"}`} aria-hidden="true">
        <SolidMaterialSymbol name={skill.iconName?.trim() || "menu_book"} size={18} />
      </span>
      <span className={`agent-hub__tag${builtIn ? "" : " skills-hub__custom"}`}>{builtIn ? "Built-in" : "Custom"}</span>
    </span>
    <span className="tools-hub__card-copy">
      <b className="agent-ed__mono-name" title={skill.name}>{skill.name}</b>
      <span className="agent-hub__meta">{skill.description?.trim() || "No description yet."}</span>
    </span>
    <span className="skills-hub__card-foot">
      <span className="agent-hub__row skills-hub__tags">
        {(skill.tags ?? []).slice(0, 2).map((tag) => <span className="agent-hub__tag" key={tag.id}>{tag.name}</span>)}
      </span>
      <span className="agent-hub__hint">{countLabel(skill.agentSkills?.length ?? 0, "agent")} · {relativeTime(skill.updatedAt)}</span>
    </span>
  </button>;
}

/** Skills hub: describe a new skill for Solid Native to write, and browse the skills agents can load. */
export default function SkillsHubPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [prompt, setPrompt] = React.useState("");
  const appliedSearch = params.get("q") ?? "";
  const [search, setSearch] = React.useState(appliedSearch);
  const [offset, setOffset] = React.useState(0);
  const toolbarRef = React.useRef<HTMLDivElement>(null);
  const source = (SKILL_SOURCE_TABS.find((tab) => tab.value === params.get("source"))?.value ?? "all") as SkillSource;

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

  const list = skillApi.useGetSolidEntitiesQuery(skillsQuery(source, appliedSearch, offset, HUB_PAGE_SIZE), FRESH);
  const countList = skillApi.useGetSolidEntitiesQuery(skillCountsQuery(appliedSearch), FRESH);
  const skills = (list.currentData?.records ?? []) as SkillRecord[];
  const total = Number(list.currentData?.meta?.totalRecords ?? skills.length);
  const lastOffset = Math.max(0, Math.ceil(total / HUB_PAGE_SIZE) - 1) * HUB_PAGE_SIZE;
  React.useEffect(() => {
    if (list.currentData && offset > lastOffset) setOffset(lastOffset);
  }, [list.currentData, offset, lastOffset]);
  const counts = countList.currentData && skillTabCounts(Array.isArray(countList.currentData.groupMeta) ? countList.currentData.groupMeta : []);

  const changePage = (nextOffset: number) => {
    setOffset(nextOffset);
    toolbarRef.current?.scrollIntoView({ block: "start" });
  };
  const draftWithAi = () => {
    const text = prompt.trim();
    if (!text) return;
    navigate(SKILL_NEW_PATH, { state: { prompt: text, promptKey: newPromptKey() } });
  };

  return <main className="agent-hub-page-scroll">
    <div className="agent-hub agent-hub-page">
      <div className="agent-hub-page__head">
        <div>
          <h1 className="agent-hub-page__title">Skills</h1>
          <p className="agent-hub__meta">Reusable know-how in plain Markdown. Agents load a skill when a task calls for it.</p>
        </div>
        <button type="button" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm" onClick={() => navigate(SKILL_NEW_PATH)}>
          <Plus size={14} aria-hidden="true" />New skill
        </button>
      </div>

      <div className="agent-hub__composer">
        <label className="agent-hub__sr" htmlFor="skills-hub-describe">What should your next skill teach?</label>
        <textarea id="skills-hub-describe" rows={2} value={prompt} onChange={(event) => setPrompt(event.target.value)}
          placeholder="What should your next skill teach?"
          onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); draftWithAi(); } }} />
        <div className="agent-hub__row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          <div className="agent-hub__row" style={{ flexWrap: "wrap", gap: 6 }}>
            {SKILLS_HUB_SAMPLE_PROMPTS.map((sample) => (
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

      <div ref={toolbarRef} className="agent-hub-page__toolbar">
        <div className="agent-hub__seg" role="group" aria-label="Type">
          {SKILL_SOURCE_TABS.map((tab) => (
            <button type="button" key={tab.value} aria-pressed={source === tab.value}
              onClick={() => { updateParams({ source: tab.value === "all" ? null : tab.value }); setOffset(0); }}>
              {tab.label} <span>{counts ? counts[tab.value] : "–"}</span>
            </button>
          ))}
        </div>
        <div className="agent-hub-page__search">
          <label className="agent-hub__sr" htmlFor="skills-hub-find">Search skills</label>
          <Search size={14} aria-hidden="true" />
          <input id="skills-hub-find" value={search} placeholder="Search skills" onChange={(event) => setSearch(event.target.value)} />
        </div>
      </div>

      {(list.isFetching && !list.currentData) || (list.currentData && offset > lastOffset) ? <div className="agent-hub__empty" role="status">Loading skills…</div>
        : list.isError ? <div className="agent-hub__empty" role="alert">
          Skills could not be loaded. <button type="button" className="agent-hub__btn agent-hub__btn--sm" onClick={() => void list.refetch()}>Retry</button>
        </div>
        : !skills.length ? <div className="agent-hub__empty">{appliedSearch ? `No skills match "${appliedSearch}".` : "No skills here yet."}</div>
        : <>
          <div className="tools-hub__grid">
            {skills.map((skill) => <SkillCard key={skill.id} skill={skill} onOpen={() => navigate(skillPath(skill.id))} />)}
          </div>
          <nav className="agent-hub-page__pager" aria-label="Skill pages">
            <span className="agent-hub__hint" role="status">{offset + 1}–{offset + skills.length} of {total}</span>
            <div className="agent-hub__row">
              <button type="button" className="agent-hub__btn" disabled={!offset || list.isFetching}
                onClick={() => changePage(offset - HUB_PAGE_SIZE)}>Previous</button>
              <button type="button" className="agent-hub__btn" disabled={offset >= lastOffset || list.isFetching}
                onClick={() => changePage(offset + HUB_PAGE_SIZE)}>Next</button>
            </div>
          </nav>
        </>}
    </div>
  </main>;
}
