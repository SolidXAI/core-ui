import React from "react";
import { requestExternal } from "../external-connections/externalConnectionApi";
import { AVAILABLE_PAGE_SIZE, availableConnectionsPath, type AvailableConnection } from "./toolGroupConnections";

export const CONNECTIONS_PATH = "/admin/core/solid-core/external-connection/hub";

async function loadConnections(providerCode: string, sharedOnly: boolean, signal: AbortSignal): Promise<AvailableConnection[]> {
  const records: AvailableConnection[] = [];
  for (;;) {
    const page = await requestExternal<{ records: AvailableConnection[]; meta: { totalRecords: number } }>(availableConnectionsPath(providerCode, sharedOnly, records.length), "GET", undefined, signal);
    records.push(...page.records);
    if (page.records.length < AVAILABLE_PAGE_SIZE || records.length >= page.meta.totalRecords) return records;
  }
}

/** The connections of a provider that the signed-in user may use. `connections` is undefined until they are loaded. */
export function useAvailableConnections(providerCode: string, sharedOnly: boolean): { connections?: AvailableConnection[]; problem: string } {
  const [connections, setConnections] = React.useState<AvailableConnection[]>();
  const [problem, setProblem] = React.useState("");
  const [version, setVersion] = React.useState(0);
  // A connection added or connected again in another tab shows up when the user comes back.
  React.useEffect(() => {
    const refresh = () => setVersion((current) => current + 1);
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  React.useEffect(() => {
    if (!providerCode) return;
    const controller = new AbortController();
    loadConnections(providerCode, sharedOnly, controller.signal)
      .then((records) => { if (!controller.signal.aborted) { setConnections(records); setProblem(""); } })
      .catch((reason) => { if (!controller.signal.aborted) setProblem(reason instanceof Error ? reason.message : "Connections could not be loaded."); });
    return () => controller.abort();
  }, [providerCode, sharedOnly, version]);
  return { connections, problem };
}
