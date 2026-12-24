import React from "react";
import { createSolidEntityApi } from "../../../redux/api/solidEntityApi";
import { agentsFromLinks, toolAgentsQuery, toolDeleteSummary, type NamedRecord, type ToolLink } from "../../../routes/pages/admin/core/agent-hub/toolsHubData";
import { SolidConfirmDialog } from "../../shad-cn-ui";

type SolidDeleteDialogProps = React.ComponentProps<typeof SolidConfirmDialog> & {
  modelName: string;
  /** The records about to be deleted. */
  records: (NamedRecord | null | undefined)[];
};

const agentToolApi = createSolidEntityApi("agentTool");

/** Confirms deleting records of any model. Deleting tools also names them and the agents that lose them. */
export function SolidDeleteDialog({ modelName, records, ...dialog }: SolidDeleteDialogProps) {
  return modelName === "agentToolRegistry" ? <ToolDeleteDialog {...dialog} tools={records.filter((record): record is NamedRecord => Boolean(record?.id))} />
    : <SolidConfirmDialog {...dialog} />;
}

function ToolDeleteDialog({ tools, ...dialog }: Omit<SolidDeleteDialogProps, "modelName" | "records"> & { tools: NamedRecord[] }) {
  const links = agentToolApi.useGetSolidEntitiesQuery(toolAgentsQuery(tools.map((tool) => tool.id)), { skip: !dialog.open || !tools.length, refetchOnMountOrArgChange: true });
  const checking = dialog.open && links.isFetching;
  const summary = toolDeleteSummary(tools, agentsFromLinks((links.currentData?.records ?? []) as ToolLink[]));
  return <SolidConfirmDialog {...dialog} title={summary.title} confirmDisabled={checking} message={<>
    <p className="solid-shadcn-dialog-text">This deletes <strong>{summary.tools}</strong>. You cannot undo this.</p>
    <p className="solid-shadcn-dialog-text" role="status">
      {checking ? "Checking which agents are affected…"
        : links.isError ? "Could not check which agents are affected. Any agent that uses a deleted tool loses it."
        : summary.agents ? <>{summary.agentsIntro} <strong>{summary.agents}</strong>.</> : "No agents are affected."}
    </p>
  </>} />;
}
