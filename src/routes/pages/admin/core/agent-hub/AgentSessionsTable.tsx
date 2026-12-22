import React from "react";
import qs from "qs";
import { ChevronRight, MessagesSquare, RefreshCw } from "lucide-react";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { AgentSessionsPanel } from "../../../../../components/core/extension/solid-core/agentToolRegistry/AgentToolSessionsPanel";
import { SolidMaterialSymbol } from "../../../../../components/common/SolidMaterialSymbol";
import { SectionHead } from "./AgentEditorParts";
import { BackLink, EmptyState, SkeletonRows } from "./EditorKit";
import { compactNumber, sessionStatus } from "./agentEditorData";

const sessionApi = createSolidEntityApi("agentSession");
const PAGE_SIZE = 25;
const TRIGGERS: Record<string, { label: string; icon: string }> = {
  interactive: { label: "Chat", icon: "chat" }, api: { label: "API", icon: "code" }, webhook: { label: "Webhook", icon: "webhook" }, mcp: { label: "MCP", icon: "power" },
};
const triggerOf = (value: unknown) => {
  const trigger = String(value ?? "");
  return TRIGGERS[trigger] ?? (trigger.startsWith("embed:") ? { label: "Web chat", icon: "language" } : { label: trigger || "Unknown", icon: "bolt" });
};
const startedAt = (value: unknown) => {
  const date = new Date(String(value ?? ""));
  if (Number.isNaN(date.getTime())) return "Unknown";
  const today = date.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(undefined, today ? { hour: "2-digit", minute: "2-digit" } : { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
};

/** An agent's sessions; opening one shows its events. */
export function AgentSessionsTable({ agentId, agentName }: { agentId: number; agentName: string }) {
  const [offset, setOffset] = React.useState(0);
  const [openId, setOpenId] = React.useState<number | null>(null);
  const { currentData, isFetching, isError, refetch } = sessionApi.useGetSolidEntitiesQuery(qs.stringify({
    offset, limit: PAGE_SIZE, sort: ["startedAt:desc", "id:desc"], filters: { agent: { id: { $eq: agentId } } },
    fields: ["id", "sessionId", "trigger", "status", "turnCount", "totalInputTokens", "totalOutputTokens", "totalCost", "startedAt", "endedAt"],
  }), { refetchOnMountOrArgChange: true });
  const sessions: any[] = currentData?.records ?? [];
  const total = Number(currentData?.meta?.totalRecords ?? sessions.length);

  if (openId !== null) return <>
    <BackLink label="All sessions" onClick={() => setOpenId(null)} />
    <AgentSessionsPanel agentId={agentId} agentLabel={agentName} initialSessionId={openId} />
  </>;
  return <>
    <SectionHead title="Sessions" meta={`Every conversation and run of ${agentName}.`}>
      <button type="button" className="agent-ed__icon-btn" aria-label="Refresh sessions" title="Refresh sessions" disabled={isFetching} onClick={() => void refetch()}><RefreshCw size={14} /></button></SectionHead>
    {isError ? <EmptyState alert icon={<MessagesSquare size={20} />} title="Sessions could not be loaded" action={<button type="button" className="agent-hub__btn" onClick={() => void refetch()}>Try again</button>} />
      : isFetching && !currentData ? <SkeletonRows label="Loading sessions" count={5} />
      : !sessions.length ? <EmptyState icon={<MessagesSquare size={20} />} title="No sessions yet">Every conversation and run of this agent shows up here.</EmptyState>
      : <div className="agent-hub__card agent-ed__table-wrap"><table className="agent-ed__table">
        <thead><tr><th scope="col">Session</th><th scope="col">Trigger</th><th scope="col">Status</th><th scope="col" className="is-number">Turns</th><th scope="col" className="is-number">Tokens</th><th scope="col" className="is-number">Cost</th><th scope="col">Started</th><th aria-label="Open" /></tr></thead>
        <tbody>{sessions.map((session) => {
          const status = sessionStatus(session.status, Boolean(session.endedAt));
          const trigger = triggerOf(session.trigger);
          const label = session.sessionId ?? `#${session.id}`;
          return <tr key={session.id} onClick={() => setOpenId(session.id)}>
            <td><button type="button" className="agent-ed__session-id" title={label}>{label}</button></td>
            <td><span className="agent-hub__row"><SolidMaterialSymbol name={trigger.icon} size={15} aria-hidden="true" />{trigger.label}</span></td>
            <td><span className={`agent-hub__pill agent-ed__pill--${status.tone}`}>{status.label}</span></td>
            <td className="is-number">{session.turnCount ?? 0}</td>
            <td className="is-number">{compactNumber(Number(session.totalInputTokens ?? 0) + Number(session.totalOutputTokens ?? 0))}</td>
            <td className="is-number">${Number(session.totalCost ?? 0).toFixed(2)}</td>
            <td className="agent-hub__hint">{startedAt(session.startedAt)}</td><td><ChevronRight className="agent-ed__row-go" size={15} aria-hidden="true" /></td></tr>;
        })}</tbody></table>
        {total > PAGE_SIZE && <div className="agent-ed__pager"><span className="agent-hub__hint">{offset + 1}-{Math.min(offset + PAGE_SIZE, total)} of {total}</span>
          <button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={!offset || isFetching} onClick={() => setOffset((value) => Math.max(0, value - PAGE_SIZE))}>Previous</button>
          <button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={offset + PAGE_SIZE >= total || isFetching} onClick={() => setOffset((value) => value + PAGE_SIZE)}>Next</button></div>}
      </div>}
  </>;
}
