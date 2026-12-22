import React from "react";
import { ArrowLeftRight, Brain, GitBranch, RefreshCw, Rocket, Settings, Terminal, Wrench } from "lucide-react";
import { useNavigate } from "react-router";
import qs from "qs";
import { createSolidEntityApi } from "../../../../redux/api/solidEntityApi";
import { comparisonChanges, CONFIG_COMPARE_PATH, formatConfigDate, loadConfigComparison, type ConfigChange, type ConfigVersion } from "./agentConfigComparison";
import { SectionHead } from "./agent-hub/AgentEditorParts";
import { CardHead, EmptyState, SkeletonRows } from "./agent-hub/EditorKit";

const versionApi = createSolidEntityApi("agentConfigVersion");
const PAGE_SIZE = 25;
const CHANGE_ICONS = { Instructions: <Terminal size={15} />, Tools: <Wrench size={15} />, Skills: <Brain size={15} />, Model: <Settings size={15} />, Settings: <Settings size={15} /> };
const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/** Published versions on the left; what changed in the selected one on the right. */
export function AgentConfigVersionsPanel({ agentId, active, liveVersion, isDraft, publishDisabled, onPublish }: {
  agentId: number; active: boolean; liveVersion?: number | null; isDraft: boolean; publishDisabled: boolean; onPublish: () => void;
}) {
  const navigate = useNavigate();
  const [offset, setOffset] = React.useState(0);
  const [selectedId, setSelectedId] = React.useState<number | null>(null);
  const [baseId, setBaseId] = React.useState<number | null>(null);
  const [comparison, setComparison] = React.useState<{ key: string; changes?: ConfigChange[]; error?: string }>({ key: "" });
  const [attempt, setAttempt] = React.useState(0);
  const result = versionApi.useGetSolidEntitiesQuery(qs.stringify({
    offset, limit: PAGE_SIZE, sort: ["versionNumber:DESC", "id:DESC"],
    filters: { agentRegistry: { id: { $eq: agentId } } },
    fields: ["id", "versionNumber", "name", "description", "createdAt"],
  }), { skip: !active, refetchOnMountOrArgChange: true });
  React.useEffect(() => { setSelectedId(null); setBaseId(null); setOffset(0); }, [agentId]);
  const versions: ConfigVersion[] = [...(result.currentData?.records ?? [])].sort((a, b) => b.versionNumber - a.versionNumber || b.id - a.id);
  const total = Number(result.currentData?.meta?.totalRecords ?? versions.length);
  const selected = versions.find((version) => version.id === selectedId) ?? versions[0];
  const others = versions.filter((version) => version.id !== selected?.id);
  const base = others.find((version) => version.id === baseId) ?? versions[versions.findIndex((version) => version.id === selected?.id) + 1];
  const [left, right] = selected && base ? [base, selected].sort((a, b) => a.versionNumber - b.versionNumber || a.id - b.id) : [];
  const key = left && right ? `${left.id}:${right.id}:${attempt}` : "";

  React.useEffect(() => {
    if (!active || !left || !right) return;
    const controller = new AbortController();
    void loadConfigComparison({ agentId, leftVersionId: left.id, rightVersionId: right.id }, controller.signal)
      .then((value) => setComparison({ key, changes: comparisonChanges(value) }))
      .catch(() => { if (!controller.signal.aborted) setComparison({ key, error: "These versions could not be compared." }); });
    return () => controller.abort();
  }, [active, agentId, key]);

  const current = comparison.key === key ? comparison : { key };
  const openComparison = () => {
    if (left && right) navigate(`${CONFIG_COMPARE_PATH}?${new URLSearchParams({ agentId: String(agentId), leftVersionId: String(left.id), rightVersionId: String(right.id) })}`);
  };
  const select = (id: number) => { setSelectedId(id); setBaseId(null); };

  return <>
    <SectionHead title="Versions" meta="Every publish is a version. Pick one to see what changed.">
      <button type="button" className="agent-ed__icon-btn" aria-label="Refresh versions" title="Refresh versions" disabled={result.isFetching} onClick={() => void result.refetch()}><RefreshCw size={14} /></button>
    </SectionHead>
    {isDraft && <div className="agent-ed__callout"><span className="agent-ed__row-copy"><b>This draft is not published</b><span>Publishing saves it as the next version.</span></span>
      <button type="button" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm" disabled={publishDisabled} onClick={onPublish}><Rocket size={13} />Publish</button></div>}
    {result.isFetching && !versions.length ? <SkeletonRows label="Loading versions" />
      : result.isError ? <EmptyState alert icon={<GitBranch size={20} />} title="Versions could not be loaded" action={<button type="button" className="agent-hub__btn" onClick={() => void result.refetch()}>Try again</button>} />
      : !selected ? <EmptyState icon={<GitBranch size={20} />} title="No versions yet">Publish this agent to create its first version.</EmptyState>
      : <div className="agent-ed__versions">
        <div className="agent-hub__card agent-ed__version-list">
          {versions.map((version) => <button type="button" className="agent-ed__version" aria-pressed={version.id === selected.id} key={version.id} onClick={() => select(version.id)}>
            <span className="agent-ed__mono-name">v{version.versionNumber}</span>
            <span className="agent-ed__row-copy"><span className="agent-ed__name">{version.name || `Version ${version.versionNumber}`}</span><time className="agent-hub__hint" dateTime={version.createdAt}>{formatConfigDate(version.createdAt)}</time></span>
            {version.versionNumber === liveVersion && <span className="agent-hub__pill agent-hub__pill--ok">Live</span>}
          </button>)}
          {total > PAGE_SIZE && <div className="agent-ed__pager"><span className="agent-hub__hint">{offset + 1}-{Math.min(offset + PAGE_SIZE, total)} of {total}</span>
            <button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={!offset || result.isFetching} onClick={() => setOffset((value) => Math.max(0, value - PAGE_SIZE))}>Previous</button>
            <button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={offset + PAGE_SIZE >= total || result.isFetching} onClick={() => setOffset((value) => value + PAGE_SIZE)}>Next</button></div>}
        </div>
        <section className="agent-hub__card agent-ed__version-detail" aria-label={`Version ${selected.versionNumber}`}>
          <CardHead title={base ? `v${selected.versionNumber} compared with v${base.versionNumber}` : `v${selected.versionNumber}`}
            sub={!base ? "Nothing earlier to compare with here." : current.changes ? plural(current.changes.length, "change") : current.error ?? "Comparing versions"}>
            {base && <>
              <select className="agent-ed__input agent-ed__input--sm" aria-label="Compare with" value={base.id} onChange={(event) => setBaseId(Number(event.target.value))}>
                {others.map((version) => <option key={version.id} value={version.id}>Compare with v{version.versionNumber}</option>)}</select>
              <button type="button" className="agent-hub__btn agent-hub__btn--sm" onClick={openComparison}><ArrowLeftRight size={13} />Side by side</button></>}
          </CardHead>
          {selected.description && <p className="agent-ed__version-note">{selected.description}</p>}
          {current.error && <div className="agent-ed__row"><button type="button" className="agent-ed__link" onClick={() => setAttempt((value) => value + 1)}>Try again</button></div>}
          {current.changes?.map((change, index) => <div className="agent-ed__row agent-ed__row--tight" key={index}><span className="agent-ed__accent" aria-hidden="true">{CHANGE_ICONS[change.area]}</span>
            <span className="agent-ed__row-copy">{change.text}</span><button type="button" className="agent-ed__link" aria-label={`View: ${change.text}`} onClick={openComparison}>View</button></div>)}
          {current.changes?.length === 0 && <div className="agent-ed__row agent-hub__hint">These versions are the same.</div>}
        </section>
      </div>}
  </>;
}
