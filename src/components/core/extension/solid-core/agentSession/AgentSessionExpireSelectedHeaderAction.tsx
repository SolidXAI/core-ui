import React from "react";
import { useDispatch } from "react-redux";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import { closePopup } from "../../../../../redux/features/popupSlice";
import { solidPost } from "../../../../../http/solidHttp";
import {
  SolidDialogBody,
  SolidDialogHeader,
  SolidDialogTitle,
} from "../../../../shad-cn-ui";

type SessionRecord = {
  id: number | string;
  status?: string;
};

type Props = {
  selectedRecords?: SessionRecord[];
  solidListViewMetaData?: { selectedRows?: SessionRecord[] };
};

export default function AgentSessionExpireSelectedHeaderAction({ selectedRecords, solidListViewMetaData }: Props) {
  const dispatch = useDispatch();
  const sessions = Array.isArray(selectedRecords)
    ? selectedRecords
    : solidListViewMetaData?.selectedRows ?? [];
  const eligibleIds = sessions
    .filter((session) => session.status === "awaiting_input" && Number.isSafeInteger(Number(session.id)) && Number(session.id) > 0)
    .map((session) => Number(session.id));
  const sessionApi = React.useMemo(() => createSolidEntityApi("agentSession"), []);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [result, setResult] = React.useState<{ cancelled: number; skipped: number } | null>(null);
  const [error, setError] = React.useState("");

  const cancelSelected = async () => {
    setIsSubmitting(true);
    setError("");
    try {
      const response = await solidPost("/agent-session/cancel-selected", { ids: eligibleIds });
      let payload = response?.data;
      if (payload?.data) payload = payload.data;
      setResult({
        cancelled: Number(payload?.cancelled) || 0,
        skipped: Number(payload?.skipped) || 0,
      });
      dispatch(sessionApi.util.invalidateTags([{ type: "agentSession", id: "LIST" }]));
    } catch (requestError: any) {
      setError(requestError?.response?.data?.message ?? requestError?.message ?? "Could not cancel the selected sessions.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const close = () => dispatch(closePopup());

  return (
    <div className="flex flex-col gap-4">
      <SolidDialogHeader>
        <SolidDialogTitle>Cancel Selected</SolidDialogTitle>
      </SolidDialogHeader>
      <SolidDialogBody>
        {result ? (
          <div className="flex flex-col gap-4">
            <p>{result.cancelled} session{result.cancelled === 1 ? "" : "s"} cancelled. {result.skipped} skipped because they were no longer awaiting input.</p>
            <button type="button" className="rounded-md bg-primary px-4 py-2 text-primary-foreground" onClick={close}>Done</button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <p>Cancel {eligibleIds.length} selected awaiting input session{eligibleIds.length === 1 ? "" : "s"}? Pending human requests will also be cancelled.</p>
            {sessions.length !== eligibleIds.length && (
              <p>{sessions.length - eligibleIds.length} selected session{sessions.length - eligibleIds.length === 1 ? "" : "s"} will be skipped.</p>
            )}
            {error && <p role="alert" className="text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="rounded-md border px-4 py-2" onClick={close} disabled={isSubmitting}>Cancel</button>
              <button type="button" className="rounded-md bg-destructive px-4 py-2 text-destructive-foreground disabled:opacity-50" onClick={cancelSelected} disabled={isSubmitting || eligibleIds.length === 0}>
                {isSubmitting ? "Cancelling…" : "Cancel selected"}
              </button>
            </div>
          </div>
        )}
      </SolidDialogBody>
    </div>
  );
}
