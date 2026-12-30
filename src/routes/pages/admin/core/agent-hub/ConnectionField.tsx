import React from "react";
import { requestExternal } from "../external-connections/externalConnectionApi";
import type { ProviderDefinition } from "../external-connections/externalConnectionData";
import { EditorSelect } from "./EditorKit";
import { AVAILABLE_PAGE_SIZE, connectionHint, connectionOptions, sharedConnectionsPath, type AvailableConnection } from "./toolGroupConnections";
import type { ConfigurationField } from "./toolsHubData";

const CONNECTIONS_PATH = "/admin/core/solid-core/external-connection/hub";

async function loadSharedConnections(providerCode: string, signal: AbortSignal): Promise<AvailableConnection[]> {
  const records: AvailableConnection[] = [];
  for (;;) {
    const page = await requestExternal<{ records: AvailableConnection[]; meta: { totalRecords: number } }>(sharedConnectionsPath(providerCode, records.length), "GET", undefined, signal);
    records.push(...page.records);
    if (page.records.length < AVAILABLE_PAGE_SIZE || records.length >= page.meta.totalRecords) return records;
  }
}

/** Picks a shared external connection for a tool group. The value is its slug. */
export function ConnectionField({ field, value, error, disabled, onChange }: {
  field: ConfigurationField; value: string; error?: string; disabled: boolean; onChange: (value: string) => void;
}) {
  const id = React.useId();
  const hintId = React.useId();
  const label = field.displayName || field.name;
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
    const controller = new AbortController();
    loadSharedConnections(field.providerCode ?? "", controller.signal)
      .then((records) => { if (!controller.signal.aborted) { setConnections(records); setProblem(""); } })
      .catch((reason) => { if (!controller.signal.aborted) setProblem(reason instanceof Error ? reason.message : "Connections could not be loaded."); });
    return () => controller.abort();
  }, [field.providerCode, version]);

  const hint = problem ? `Connections could not be loaded. ${problem}` : connections ? connectionHint(connections, value) : "Loading connections…";
  return <div className="agent-ed__field">
    <label className="agent-ed__label" htmlFor={id}>{label}{field.required && <b aria-hidden="true"> *</b>}</label>
    <EditorSelect id={id} label={label} value={value} disabled={disabled} invalid={Boolean(error)} describedBy={hintId} onChange={onChange}
      options={connectionOptions(connections ?? [], value, field.required)} />
    <span className="agent-hub__hint" id={hintId}>{field.description && `${field.description} `}{hint && `${hint} `}
      <a className="agent-ed__link" href={CONNECTIONS_PATH} target="_blank" rel="noopener noreferrer">Manage connections</a></span>
    {error && <span className="agent-ed__error" role="alert">{error}</span>}
  </div>;
}

let definitions: Promise<ProviderDefinition[]> | undefined;
/** The same for everybody and fixed until Core is updated, so all rows share one request. A failed one is tried again. */
const loadDefinitions = () => definitions ??= requestExternal<ProviderDefinition[]>("external-connection-provider/definitions")
  .catch((error) => { definitions = undefined; throw error; });

/** Which provider a connection setting is for. Somebody who may not list the providers types its code. */
export function ProviderInput({ label, value, invalid, describedBy, onChange }: {
  label: string; value: string; invalid: boolean; describedBy?: string; onChange: (value: string) => void;
}) {
  const [providers, setProviders] = React.useState<ProviderDefinition[]>();
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    let active = true;
    loadDefinitions().then((list) => { if (active) setProviders(list); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  if (failed) {
    return <input className="agent-ed__input" value={value} placeholder="Provider code, such as google" aria-label={`Provider of ${label}`}
      aria-invalid={invalid} aria-describedby={describedBy} onChange={(event) => onChange(event.target.value.trim().toLowerCase())} />;
  }
  const known = (providers ?? []).map((provider) => ({ value: provider.code, label: provider.name }));
  const options = value && !known.some((option) => option.value === value) ? [{ value, label: value }, ...known] : known;
  return <EditorSelect label={`Provider of ${label}`} value={value} invalid={invalid} describedBy={describedBy} onChange={onChange}
    options={options.length ? options : [{ value: "", label: providers ? "No providers" : "Loading…", disabled: true }]} />;
}
