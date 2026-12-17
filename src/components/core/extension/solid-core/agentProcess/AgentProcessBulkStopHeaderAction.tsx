import { useMemo, useState } from "react";
import { useDispatch } from "react-redux";
import { closePopup } from "../../../../../redux/features/popupSlice";
import {
  SolidButton,
  SolidDialogBody,
  SolidDialogClose,
  SolidDialogFooter,
  SolidDialogHeader,
  SolidDialogSeparator,
  SolidDialogTitle,
} from "../../../../shad-cn-ui";
import { stopSelectedAgentHubProcesses, type StopSelectedAgentHubProcessesResult } from "../../../solid-agent/processes/agentHubProcessApi";

type AgentProcessRecord = {
  processId?: string;
  status?: string;
};

type Props = {
  selectedRecords?: AgentProcessRecord[];
};

export default function AgentProcessBulkStopHeaderAction({ selectedRecords = [] }: Props) {
  const dispatch = useDispatch();
  const [isStopping, setIsStopping] = useState(false);
  const [result, setResult] = useState<StopSelectedAgentHubProcessesResult | null>(null);
  const [error, setError] = useState("");

  const eligibleCount = useMemo(
    () => new Set(
      selectedRecords
        .filter((record) => String(record?.status ?? "").toLowerCase() === "ready")
        .map((record) => String(record?.processId ?? "").trim())
        .filter(Boolean),
    ).size,
    [selectedRecords],
  );

  const dismiss = () => dispatch(closePopup());

  const confirmStop = async () => {
    setIsStopping(true);
    setError("");
    try {
      const stopResult = await stopSelectedAgentHubProcesses({ selectedRecords });
      setResult(stopResult);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to stop the selected processes.");
    } finally {
      setIsStopping(false);
    }
  };

  return (
    <>
      <SolidDialogHeader>
        <SolidDialogTitle>{result ? "Stop request complete" : "Stop selected processes?"}</SolidDialogTitle>
        <SolidDialogClose aria-label="Close" onClick={dismiss} />
      </SolidDialogHeader>
      <SolidDialogSeparator />
      <SolidDialogBody>
        <div className="flex flex-col gap-5">
          {result ? (
            <div className="flex flex-col gap-2 *:m-0 text-sm">
              <p>{result.stopped} {result.stopped === 1 ? "process is" : "processes are"} draining.</p>
              {result.failed > 0 && <p className="text-destructive">{result.failed} process stop request(s) failed.</p>}
              {result.skipped > 0 && <p className="text-muted-foreground">{result.skipped} selected row(s) were skipped because they were not ready or had no runtime process ID.</p>}
            </div>
          ) : (
            <div className="flex flex-col gap-2 *:m-0 text-sm">
              <p>This will stop accepting new work for {eligibleCount} selected ready {eligibleCount === 1 ? "process" : "processes"} and drain their active sessions before exiting.</p>
              {eligibleCount === 0 && (
                <p className="text-muted-foreground">Select at least one ready process with a runtime process ID.</p>
              )}
              {error && <p className="text-destructive">{error}</p>}
            </div>
          )}
          <SolidDialogFooter>
            {result ? (
              <SolidButton variant="outline" onClick={dismiss}>Close</SolidButton>
            ) : (
              <>
                <SolidButton variant="outline" onClick={dismiss} disabled={isStopping}>Cancel</SolidButton>
                <SolidButton
                  variant="destructive"
                  onClick={confirmStop}
                  disabled={eligibleCount === 0}
                  loading={isStopping}
                >
                  {isStopping ? "Stopping…" : `Stop ${eligibleCount} ${eligibleCount === 1 ? "process" : "processes"}`}
                </SolidButton>
              </>
            )}
          </SolidDialogFooter>
        </div>
      </SolidDialogBody>
    </>
  );
}
