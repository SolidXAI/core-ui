import React from "react";
import { ArrowLeftRight, RefreshCw, RotateCcw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import qs from "qs";
import { createSolidEntityApi } from "../../../../redux/api/solidEntityApi";
import { useDispatch } from "react-redux";
import { SolidButton, SolidDialog, SolidDialogBody } from "../../../../components/shad-cn-ui";
import { solidPost } from "../../../../http/solidHttp";
import { showToast } from "../../../../redux/features/toastSlice";
import { CONFIG_COMPARE_PATH, formatConfigDate, type ConfigVersion } from "./agentConfigComparison";
import "./AgentConfigComparisonPage.css";

const versionApi = createSolidEntityApi("agentConfigVersion");
const PAGE_SIZE = 25;

type VersionRow = ConfigVersion & { configChecksum?: string | null };

export function AgentConfigVersionsPanel({ agentId, active, publishedVersionNumber, canRestore, onRestored }: {
  agentId: number; active: boolean; publishedVersionNumber?: number | null; canRestore?: boolean; onRestored?: () => void;
}) {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [restoring, setRestoring] = React.useState<VersionRow | null>(null);
  const [restoreBusy, setRestoreBusy] = React.useState(false);
  const [offset, setOffset] = React.useState(0);
  const [selected, setSelected] = React.useState<ConfigVersion[]>([]);
  const result = versionApi.useGetSolidEntitiesQuery(qs.stringify({
    offset, limit: PAGE_SIZE, sort: ["versionNumber:DESC", "id:DESC"],
    filters: { agentRegistry: { id: { $eq: agentId } } },
    fields: ["id", "versionNumber", "name", "description", "createdAt", "configChecksum"],
  }), { skip: !active, refetchOnMountOrArgChange: true });
  React.useEffect(() => { setSelected([]); setOffset(0); }, [agentId]);
  const versions: VersionRow[] = [...(result.currentData?.records ?? [])].sort((a, b) => b.versionNumber - a.versionNumber || b.id - a.id);
  const total = Number(result.currentData?.meta?.totalRecords ?? versions.length);
  const toggle = (version: ConfigVersion) => setSelected((current) => current.some((row) => row.id === version.id)
    ? current.filter((row) => row.id !== version.id) : current.length < 2 ? [...current, version] : current);
  const restore = async () => {
    if (!restoring) return;
    setRestoreBusy(true);
    try {
      await solidPost(`/agent-registry/${agentId}/versions/${restoring.id}/restore`, {});
      dispatch(showToast({ severity: "success", summary: "Version restored", detail: `Version ${restoring.versionNumber} is live again as a new version, and the draft was set back to it.` }));
      setRestoring(null);
      void result.refetch();
      onRestored?.();
    } catch (error: any) {
      const detail = error?.response?.data?.message ?? error?.response?.data?.error ?? (error instanceof Error ? error.message : "The version could not be restored.");
      dispatch(showToast({ severity: "error", summary: "Restore failed", detail: Array.isArray(detail) ? detail.join(" ") : String(detail) }));
    } finally {
      setRestoreBusy(false);
    }
  };
  const compare = () => {
    const [left, right] = [...selected].sort((a, b) => a.versionNumber - b.versionNumber || a.id - b.id);
    if (!left || !right) return;
    navigate(`${CONFIG_COMPARE_PATH}?${new URLSearchParams({ agentId: String(agentId), leftVersionId: String(left.id), rightVersionId: String(right.id) })}`);
  };
  return <section className="config-versions">
    <div className="config-versions__toolbar"><div><h2>Config versions</h2><p>Each version stores everything the agent ran on. Select two to compare, or restore an earlier one.</p></div>
      <div className="config-versions__actions">
        {selected.length === 2 && <SolidButton onClick={compare}><ArrowLeftRight size={15} /> Compare</SolidButton>}
        <SolidButton variant="secondary" aria-label="Refresh config versions" disabled={result.isFetching} onClick={() => void result.refetch()}><RefreshCw size={15} /></SolidButton>
      </div>
    </div>
    {result.isFetching ? <div className="config-compare__empty" role="status">Loading config versions…</div>
      : result.isError ? <div className="config-compare__empty" role="alert">Config versions could not be loaded. <button type="button" onClick={() => void result.refetch()}>Retry</button></div>
      : !versions.length ? <div className="config-compare__empty">No versions yet. Publish this agent to create its first version.</div>
      : <div className="config-versions__table-wrap"><table className="config-versions__table"><thead><tr><th><span className="config-compare__sr-only">Select</span></th><th>Version</th><th>Name</th><th>Description</th><th>Published</th>{canRestore && <th><span className="config-compare__sr-only">Actions</span></th>}</tr></thead>
        <tbody>{versions.map((version) => {
          const checked = selected.some((row) => row.id === version.id);
          return <tr key={version.id} className={checked ? "is-selected" : ""}><td><input type="checkbox" aria-label={`Select config version ${version.versionNumber}`} checked={checked} disabled={!checked && selected.length === 2} onChange={() => toggle(version)} /></td>
            <td><span className="config-versions__number">v{version.versionNumber}</span>{version.versionNumber === publishedVersionNumber && <span className="config-versions__live">Live</span>}</td>
            <td><strong>{version.name || `Version ${version.versionNumber}`}</strong>{!version.configChecksum && <small className="config-versions__legacy" title="Published before AgentHub stored configurations. It can be compared for 180 days through the audit log, but not restored.">No stored configuration</small>}</td>
            <td>{version.description || "—"}</td><td><time dateTime={version.createdAt}>{formatConfigDate(version.createdAt)}</time></td>
            {canRestore && <td>{version.configChecksum && version.versionNumber !== publishedVersionNumber
              && <SolidButton variant="secondary" size="sm" onClick={() => setRestoring(version)}><RotateCcw size={14} /> Restore</SolidButton>}</td>}</tr>;
        })}</tbody></table></div>}
    {total > PAGE_SIZE && <div className="config-versions__pagination"><span>{offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total}</span><div className="config-versions__actions">
      <SolidButton variant="secondary" disabled={!offset || result.isFetching} onClick={() => setOffset((value) => Math.max(0, value - PAGE_SIZE))}>Previous</SolidButton>
      <SolidButton variant="secondary" disabled={offset + PAGE_SIZE >= total || result.isFetching} onClick={() => setOffset((value) => value + PAGE_SIZE)}>Next</SolidButton>
    </div></div>}
    <SolidDialog open={Boolean(restoring)} onOpenChange={(open) => { if (!open && !restoreBusy) setRestoring(null); }} header={`Restore version ${restoring?.versionNumber ?? ""}?`} style={{ width: "min(32rem, 94vw)" }}
      footer={<><SolidButton type="button" variant="secondary" disabled={restoreBusy} onClick={() => setRestoring(null)}>Cancel</SolidButton><SolidButton type="button" loading={restoreBusy} disabled={restoreBusy} onClick={() => void restore()}>Restore and publish</SolidButton></>}>
      <SolidDialogBody><p>This publishes version {restoring?.versionNumber} again as a new version, so users get it straight away. History is kept.</p>
        <p>The draft is also set back to version {restoring?.versionNumber}. Any unpublished or unsaved changes in the editor are replaced. Roles are not changed.</p></SolidDialogBody>
    </SolidDialog>
  </section>;
}
