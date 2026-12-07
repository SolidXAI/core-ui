import React from "react";
import { useDispatch } from "react-redux";
import { closePopup } from "../../../../../redux/features/popupSlice";
import { solidPost } from "../../../../../http/solidHttp";
import {
  SolidButton,
  SolidDialogBody,
  SolidDialogClose,
  SolidDialogFooter,
  SolidDialogHeader,
  SolidDialogSeparator,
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
    .filter((session) => ["awaiting_input", "queued"].includes(session.status ?? "") && Number.isSafeInteger(Number(session.id)) && Number(session.id) > 0)
    .map((session) => Number(session.id));
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [result, setResult] = React.useState<{ cancelled: number; skipped: number } | null>(null);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    if (!result) return;
    const timeoutId = window.setTimeout(() => window.location.reload(), 2500);
    return () => window.clearTimeout(timeoutId);
  }, [result]);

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
    } catch (requestError: any) {
      setError(requestError?.response?.data?.message ?? requestError?.message ?? "Could not cancel the selected sessions.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const close = () => dispatch(closePopup());

  return (
    <>
      <SolidDialogHeader>
        <SolidDialogTitle>Cancel Selected</SolidDialogTitle>
        <SolidDialogClose aria-label="Close" onClick={close} />
      </SolidDialogHeader>
      <SolidDialogSeparator />
      <SolidDialogBody>
        <div className="space-y-5">
          {result ? (
            <div className="space-y-2 text-sm">
              <p>{result.cancelled} session{result.cancelled === 1 ? "" : "s"} cancelled.</p>
              {result.skipped > 0 && <p className="text-muted-foreground">{result.skipped} selected row(s) were skipped because they were no longer queued or awaiting input.</p>}
              <p className="text-muted-foreground">Refreshing this page to clear the selected rows…</p>
            </div>
          ) : (
            <div className="space-y-2 text-sm">
              <p>Cancel {eligibleIds.length} selected queued or awaiting input session{eligibleIds.length === 1 ? "" : "s"}? Pending human requests will also be cancelled.</p>
              {sessions.length !== eligibleIds.length && (
                <p className="text-muted-foreground">{sessions.length - eligibleIds.length} selected session{sessions.length - eligibleIds.length === 1 ? "" : "s"} will be skipped.</p>
              )}
              {error && <p role="alert" className="text-destructive">{error}</p>}
            </div>
          )}
          <SolidDialogFooter>
            {result ? (
              <SolidButton variant="outline" onClick={() => window.location.reload()}>Refresh now</SolidButton>
            ) : (
              <>
                <SolidButton variant="outline" onClick={close} disabled={isSubmitting}>Cancel</SolidButton>
                <SolidButton variant="destructive" onClick={cancelSelected} disabled={isSubmitting || eligibleIds.length === 0} loading={isSubmitting}>
                  {isSubmitting ? "Cancelling…" : `Cancel ${eligibleIds.length} ${eligibleIds.length === 1 ? "session" : "sessions"}`}
                </SolidButton>
              </>
            )}
          </SolidDialogFooter>
        </div>
      </SolidDialogBody>
    </>
  );
}
