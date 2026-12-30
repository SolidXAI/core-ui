import React from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, CircleHelp, Cpu, EqualNot, FileText, Puzzle, Settings, Wrench, X } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router";
import ReactDiffViewer, { DiffMethod } from "react-diff-viewer-continued";
import { SolidButton, SolidDialog, SolidDialogBody, SolidDialogClose, SolidDialogDescription, SolidDialogHeader, SolidDialogTitle, SolidTooltip, SolidTooltipContent, SolidTooltipTrigger } from "../../../../components/shad-cn-ui";
import { formatConfigDate, loadConfigComparison, loadConfigDiff, type ConfigComparison, type ConfigDiff, type ConfigVersion, type ComparisonRow } from "./agentConfigComparison";
import "./agent-hub/agentHub.css";
import "./agent-hub/agentEditor.css";
import "./AgentConfigComparisonPage.css";

function VersionHeader({ version, side }: { version: ConfigVersion; side: "Older" | "Newer" }) {
  const name = version.name || `Version ${version.versionNumber}`;
  return <div className={`config-compare__version is-${side.toLowerCase()}`}>
    <span className="config-compare__version-badge">v{version.versionNumber}</span>
    <div className="config-compare__version-copy">
      <div className="config-compare__version-title"><h2>{name}</h2>
        <SolidTooltip><SolidTooltipTrigger asChild><button type="button" className="agent-ed__info" aria-label={`About version ${version.versionNumber}`}><CircleHelp size={14} /></button></SolidTooltipTrigger>
          <SolidTooltipContent><div className="config-compare__tooltip"><strong>{name}</strong><p>{version.description || "No description added."}</p></div></SolidTooltipContent>
        </SolidTooltip>
      </div>
      <span className="agent-hub__hint">{side} · <time dateTime={version.createdAt}>{formatConfigDate(version.createdAt)}</time></span>
    </div>
  </div>;
}

type StatusMarkProps = { matched: boolean; label: string; interactive?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>;
const StatusMark = React.forwardRef<HTMLButtonElement, StatusMarkProps>(({ matched, label, interactive = true, className, ...rest }, ref) => {
  const icon = matched ? <Check size={14} strokeWidth={2.75} /> : <EqualNot size={14} strokeWidth={2.5} />;
  const classes = `config-compare__mark ${matched ? "is-matched" : "is-changed"}${className ? ` ${className}` : ""}`;
  if (matched || !interactive) return <span className={classes} role="img" aria-label={`${label}: ${matched ? "no differences" : "different"}`} title={matched ? "No differences" : "Different"}>{icon}</span>;
  return <button ref={ref} type="button" className={classes} aria-label={`${label}: view differences`} title={rest.disabled ? "Different" : "View differences"} {...rest}>{icon}</button>;
});
StatusMark.displayName = "StatusMark";

function SectionHeader({ icon, title, changes }: { icon: React.ReactNode; title: string; changes: number }) {
  return <header className="config-compare__section-head">
    {icon}
    <h2>{title}</h2>
    {changes ? <span className="agent-hub__pill agent-hub__pill--accent">{changes} change{changes === 1 ? "" : "s"}</span> : <span className="agent-hub__hint">No changes</span>}
  </header>;
}

function DiffContent({ comparison, diffKey, onChanges }: { comparison: ConfigComparison; diffKey: string; onChanges: (changes: HTMLElement[]) => void }) {
  const contentRef = React.useRef<HTMLDivElement>(null);
  const [detail, setDetail] = React.useState<ConfigDiff | null>(null);
  const [error, setError] = React.useState("");
  const [attempt, setAttempt] = React.useState(0);
  const { left, right } = comparison.versions;
  React.useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setDetail(null); setError("");
    void loadConfigDiff({ agentId: comparison.agent.id, leftVersionId: left.id, rightVersionId: right.id, diffKey }, controller.signal)
      .then((result) => { if (active) setDetail(result); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "The changes could not be loaded."); });
    return () => { active = false; controller.abort(); };
  }, [comparison.agent.id, left.id, right.id, diffKey, attempt]);
  React.useEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    let known: HTMLElement[] = [];
    const collect = () => {
      const changes: HTMLElement[] = [];
      content.querySelectorAll<HTMLElement>(".config-compare__value-change:not(.is-same), .config-compare__diff-viewer tr").forEach((row) => {
        const changed = row.matches(".config-compare__value-change") || !!row.querySelector('[data-config-diff-change="true"]');
        // Adjacent changed table rows form one change, including both sides of a replacement.
        if (changed && (!row.previousElementSibling || !row.previousElementSibling.querySelector('[data-config-diff-change="true"]'))) changes.push(row);
      });
      if (changes.length === known.length && changes.every((row, index) => row === known[index])) return;
      known = changes;
      onChanges(changes);
    };
    collect();
    // The diff viewer draws its rows a moment after it mounts.
    const observer = new MutationObserver(collect);
    observer.observe(content, { childList: true, subtree: true });
    return () => { observer.disconnect(); onChanges([]); };
  }, [detail, error, onChanges]);
  if (error) return <div className="config-compare__empty" role="alert">{error} <button type="button" className="agent-ed__link" onClick={() => setAttempt((value) => value + 1)}>Try again</button></div>;
  if (!detail) return <div className="config-compare__empty" role="status">Loading…</div>;
  const rows = detail.rows ?? [{ id: diffKey, title: detail.title, oldValue: detail.oldValue, newValue: detail.newValue }];
  return <div ref={contentRef} className="config-compare__diff">{rows.map((row) => <section key={row.id} className="agent-hub__card config-compare__diff-block" aria-label={row.title}>
    <header className="config-compare__diff-block-head"><h3>{row.title}</h3><StatusMark matched={row.oldValue === row.newValue} label={row.title} interactive={false} /></header>
    {isFlagChange(row.oldValue, row.newValue) ? <div className={`config-compare__value-change${row.oldValue === row.newValue ? " is-same" : ""}`}>
      <ValueSide version={left} value={row.oldValue} tone="old" /><span className="config-compare__arrow" aria-hidden="true"><ArrowRight size={14} /></span><ValueSide version={right} value={row.newValue} tone="new" />
    </div> : <div className="config-compare__diff-viewer"><ReactDiffViewer hideSummary oldValue={row.oldValue} newValue={row.newValue} splitView compareMethod={DiffMethod.WORDS} styles={diffViewerStyles}
      renderGutter={({ type }) => <td hidden data-config-diff-change={type !== 0} />}
      leftTitle={`v${left.versionNumber} · ${left.name || "Older version"}`} rightTitle={`v${right.versionNumber} · ${right.name || "Newer version"}`} showDiffOnly={false} /></div>}
  </section>)}</div>;
}

// Settings such as "Always include" arrive as "true"/"false" ("" when the skill is absent); text fields always use the diff viewer.
const flagOf = (value: string) => value.trim().toLowerCase();
const isFlagChange = (oldValue: string, newValue: string) => [oldValue, newValue].every((value) => ["true", "false", ""].includes(flagOf(value))) && [oldValue, newValue].some((value) => flagOf(value) !== "");

function ValueSide({ version, value, tone }: { version: ConfigVersion; value: string; tone: "old" | "new" }) {
  const flag = flagOf(value);
  return <div className={`config-compare__value is-${tone}`}>
    <span className="agent-hub__hint">v{version.versionNumber} · {version.name || (tone === "old" ? "Older version" : "Newer version")}</span>
    {flag ? <span className={"config-compare__value-flag"}>{flag === "true" ? <Check size={13} strokeWidth={3} /> : <X size={13} strokeWidth={3} />}{flag === "true" ? "Yes" : "No"}</span>
      : <span className="agent-hub__hint">Not included</span>}
  </div>;
}

const diffColours = {
  diffViewerBackground: "var(--ah-card)", diffViewerColor: "var(--ah-text)", diffViewerTitleBackground: "var(--ah-subtle)", diffViewerTitleColor: "var(--ah-muted)", diffViewerTitleBorderColor: "var(--ah-border)",
  addedBackground: "var(--ah-ok-soft)", addedColor: "var(--ah-text)", wordAddedBackground: "var(--ah-ok-line)", addedGutterBackground: "var(--ah-ok-soft)", addedGutterColor: "var(--ah-muted)",
  removedBackground: "var(--ah-err-soft)", removedColor: "var(--ah-text)", wordRemovedBackground: "var(--ah-err-line)", removedGutterBackground: "var(--ah-err-soft)", removedGutterColor: "var(--ah-muted)",
  gutterBackground: "var(--ah-card)", gutterBackgroundDark: "var(--ah-card)", gutterColor: "var(--ah-faint)", emptyLineBackground: "var(--ah-subtle)", codeFoldBackground: "var(--ah-subtle)", codeFoldGutterBackground: "var(--ah-subtle)", codeFoldContentColor: "var(--ah-muted)",
};
const diffViewerStyles = {
  // The page's own colours already follow light and dark.
  variables: { light: diffColours, dark: diffColours },
  contentText: { fontFamily: "var(--ah-mono)", fontSize: "12.5px", lineHeight: "20px" },
  lineNumber: { fontSize: "11.5px" },
  gutter: { minWidth: "36px", padding: "0 8px" },
  marker: { width: "24px", paddingLeft: "6px" },
  titleBlock: { padding: "8px 12px", fontFamily: "inherit", fontSize: "12px", fontWeight: 550 },
};

function DiffDialog({ open, onOpenChange, comparison, diffKey, icon, title, subtitle }: { open: boolean; onOpenChange: (open: boolean) => void; comparison: ConfigComparison; diffKey: string; icon: React.ReactNode; title: string; subtitle: string }) {
  const { left, right } = comparison.versions;
  const [changes, setChanges] = React.useState<HTMLElement[]>([]);
  const [activeChange, setActiveChange] = React.useState(-1);
  React.useEffect(() => { setActiveChange(-1); }, [changes]);
  React.useEffect(() => {
    const target = changes[activeChange];
    if (!target) return;
    target.dataset.configDiffActive = "true";
    return () => { delete target.dataset.configDiffActive; };
  }, [changes, activeChange]);
  const navigateChange = (direction: -1 | 1) => {
    const index = activeChange < 0 ? (direction === 1 ? 0 : changes.length - 1) : activeChange + direction;
    const target = changes[index];
    const scroller = target?.closest<HTMLElement>(".config-compare__diff");
    if (!target || !scroller) return;
    setActiveChange(index);
    scroller.scrollTo({ top: scroller.scrollTop + target.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 16, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return <SolidDialog open={open} onOpenChange={onOpenChange} showHeader={false} ariaLabel={`${title} differences`} className="agent-hub agent-ed__dialog config-compare__dialog">
    <SolidDialogHeader className="config-compare__dialog-header">
      <span className="agent-hub__icon-tile agent-hub__icon-tile--sm" aria-hidden="true">{icon}</span>
      <div className="config-compare__dialog-heading"><SolidDialogTitle>{title}</SolidDialogTitle><SolidDialogDescription>{subtitle}</SolidDialogDescription></div>
      <nav className="config-compare__diff-navigation" aria-label="Changes">
        <span className="config-compare__diff-position" role="status" aria-live="polite">{activeChange < 0 ? `${changes.length} change${changes.length === 1 ? "" : "s"}` : `${activeChange + 1} / ${changes.length}`}</span>
        <button type="button" className="agent-ed__icon-btn" aria-label="Previous change" title="Previous change" disabled={!changes.length || activeChange === 0} onClick={() => navigateChange(-1)}><ArrowUp size={16} /></button>
        <button type="button" className="agent-ed__icon-btn" aria-label="Next change" title="Next change" disabled={!changes.length || activeChange === changes.length - 1} onClick={() => navigateChange(1)}><ArrowDown size={16} /></button>
      </nav>
      <div className="config-compare__dialog-versions" aria-label={`Comparing version ${left.versionNumber} with version ${right.versionNumber}`}>
        <span className="config-compare__version-badge">v{left.versionNumber}</span><ArrowRight size={13} /><span className="config-compare__version-badge is-newer">v{right.versionNumber}</span>
      </div>
      <SolidDialogClose aria-label="Close" />
    </SolidDialogHeader>
    <SolidDialogBody>{open && <DiffContent comparison={comparison} diffKey={diffKey} onChanges={setChanges} />}</SolidDialogBody>
  </SolidDialog>;
}

function ComparisonRowView({ row, comparison, kind }: { row: ComparisonRow; comparison: ConfigComparison; kind: "prompt" | "skill" | "tool" }) {
  const [open, setOpen] = React.useState(false);
  const matched = row.status === "matched";
  const label = row.right?.label || row.left?.label || "Configuration";
  const item = kind === "tool" ? "Tool" : "Skill";
  const subtitle = kind === "prompt" ? "What changed in the instructions" : `${item} ${row.status === "added" ? "added" : row.status === "removed" ? "removed" : "changes"}`;
  return <div className={`config-compare__row is-${row.status}`}>
    {(["left", "right"] as const).map((side) => <React.Fragment key={side}>
      {side === "right" && <div className="config-compare__center"><StatusMark matched={matched} label={label} disabled={!row.diffKey} aria-haspopup="dialog" onClick={() => setOpen(true)} />
        {!matched && row.diffKey && <DiffDialog open={open} onOpenChange={setOpen} comparison={comparison} diffKey={row.diffKey} title={label} subtitle={subtitle} icon={kind === "prompt" ? <FileText size={16} /> : kind === "tool" ? <Wrench size={16} /> : <Puzzle size={16} />} />}</div>}
      <div className={`config-compare__cell${!row[side] ? " is-absent" : ""}`}>
        {row[side] ? <><div className="config-compare__cell-title"><strong>{row[side]!.label}</strong>{((side === "right" && row.status === "added") || (side === "left" && row.status === "removed")) && <span className={`agent-hub__tag`}>{row.status === "added" ? "Added" : "Removed"}</span>}</div>
          {row[side]!.summary && <p>{row[side]!.summary}</p>}</> : <span className="agent-ed__sr">Not included in this version</span>}
      </div>
    </React.Fragment>)}
  </div>;
}

export function AgentConfigComparisonPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const agentId = Number(params.get("agentId"));
  const leftVersionId = Number(params.get("leftVersionId"));
  const rightVersionId = Number(params.get("rightVersionId"));
  const valid = [agentId, leftVersionId, rightVersionId].every((id) => Number.isSafeInteger(id) && id > 0) && leftVersionId !== rightVersionId;
  const [comparison, setComparison] = React.useState<ConfigComparison | null>(null);
  const [error, setError] = React.useState("");
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setComparison(null); setError("");
    if (!valid) return;
    void loadConfigComparison({ agentId, leftVersionId, rightVersionId }, controller.signal)
      .then((result) => { if (active) setComparison(result); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "The comparison could not be loaded."); });
    return () => { active = false; controller.abort(); };
  }, [valid, agentId, leftVersionId, rightVersionId, attempt]);
  const back = () => navigate(valid ? `/admin/core/solid-core/agent-registry/editor/${agentId}?tab=config-versions` : "/admin/core/solid-core/agent-registry/list");
  if (!comparison) {
    const failed = error || (!valid ? "Pick two different versions on the Versions page of an agent." : "");
    return <main className="agent-hub config-compare"><button type="button" className="agent-hub__btn agent-hub__btn--sm" onClick={back}><ArrowLeft size={15} /> Back to agent</button><div className="config-compare__empty" role={failed ? "alert" : "status"}>{failed || "Loading comparison…"}
      {error && <button type="button" className="agent-ed__link" onClick={() => setAttempt((value) => value + 1)}>Try again</button>}</div></main>;
  }
  const { systemPrompt, skills, tools, generalConfiguration, modelConfiguration } = comparison.sections;
  const changedSkills = skills?.rows.filter((row) => row.status !== "matched") ?? [];
  const changedTools = tools?.rows.filter((row) => row.status !== "matched") ?? [];
  const generalChanges = generalConfiguration?.fields.filter((field) => field.status !== "matched") ?? [];
  const modelChanges = modelConfiguration.groups.reduce((total, group) => total + group.fields.filter((field) => field.status !== "matched").length, 0);
  return <main className="agent-hub config-compare"><div className="config-compare__page">
    <header className="config-compare__page-header"><div><h1>Compare versions</h1><p className="agent-hub__meta">{comparison.agent.title || comparison.agent.name}</p></div><button type="button" className="agent-hub__btn agent-hub__btn--sm" onClick={back}><ArrowLeft size={14} /> Back to agent</button></header>
    <div className="agent-hub__card">
      <div className="config-compare__version-headers"><VersionHeader version={comparison.versions.left} side="Older" /><span className="config-compare__center"><span className="config-compare__arrow"><ArrowRight size={14} /></span></span><VersionHeader version={comparison.versions.right} side="Newer" /></div>
      <section className="config-compare__section"><SectionHeader icon={<FileText size={15} />} title="Instructions" changes={systemPrompt.status === "matched" ? 0 : 1} />{systemPrompt.status === "matched" ? null : <ComparisonRowView comparison={comparison} row={systemPrompt} kind="prompt" />}</section>
      <section className="config-compare__section"><SectionHeader icon={<Puzzle size={15} />} title={skills?.title ?? "Skills"} changes={changedSkills.length} />{!skills ? <p className="config-compare__none">Skill comparison is not available yet.</p> : changedSkills.length ? <div className="config-compare__rows">{changedSkills.map((row) => <ComparisonRowView key={row.id} comparison={comparison} row={row} kind="skill" />)}</div> : null}</section>
      <section className="config-compare__section"><SectionHeader icon={<Wrench size={15} />} title={tools?.title ?? "Tools"} changes={changedTools.length} />{!tools ? <p className="config-compare__none">Tool comparison is not available yet.</p> : changedTools.length ? <div className="config-compare__rows">{changedTools.map((row) => <ComparisonRowView key={row.id} comparison={comparison} row={row} kind="tool" />)}</div> : null}</section>
      <section className="config-compare__section">
        <SectionHeader icon={<Settings size={15} />} title={generalConfiguration?.title ?? "General configuration"} changes={generalChanges.length} />
        {!generalConfiguration ? <p className="config-compare__none">General configuration comparison is not available yet.</p>
          : generalChanges.length ? <div className="config-compare__rows">{generalChanges.map((field) => <div className={`config-compare__row config-compare__general-row is-${field.status}`} key={field.key}>
            <div className="config-compare__cell"><small>{field.label}</small><strong>{field.left ?? field.emptyLabel ?? "Not set"}</strong></div>
            <div className="config-compare__center"><StatusMark matched={false} label={field.label} interactive={false} /></div>
            <div className="config-compare__cell"><small>{field.label}</small><strong>{field.right ?? field.emptyLabel ?? "Not set"}</strong></div>
          </div>)}</div> : null}
      </section>
      <section className="config-compare__section"><SectionHeader icon={<Cpu size={15} />} title={modelConfiguration.title} changes={modelChanges} />{modelChanges === 0 ? null : modelConfiguration.groups.map((group) => <div className="config-compare__model-group" key={group.id}><h3>{group.title}</h3><div className="config-compare__rows">{group.fields.map((field) => <div className={`config-compare__row config-compare__model-row is-${field.status}`} key={field.key}>
        <div className="config-compare__cell"><small>{field.label}</small><strong>{field.left ?? "—"}</strong></div><div className="config-compare__center"><StatusMark matched={field.status === "matched"} label={field.label} interactive={false} /></div><div className="config-compare__cell"><small>{field.label}</small><strong>{field.right ?? "—"}</strong></div>
      </div>)}</div></div>)}</section>
    </div>
  </div></main>;
}
