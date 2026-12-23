import React from "react";
import { createSolidEntityApi } from "../../../../redux/api/solidEntityApi";
import { EditorSelect } from "./agent-hub/EditorKit";
import "./AgentHubModuleField.css";

export type AgentHubModule = { id: number; name: string; displayName?: string };

export function agentHubModuleFrom(value: unknown): AgentHubModule | null {
  const module = value as Record<string, unknown> | null | undefined;
  const id = Number(module?.id);
  if (!Number.isInteger(id) || id <= 0 || typeof module?.name !== "string") return null;
  return { id, name: module.name, displayName: typeof module.displayName === "string" ? module.displayName : undefined };
}

// Mirrors the generic many-to-one form field: the backend resolves `moduleId` into the `module` relation.
// An empty moduleId is ignored by the backend, so an existing module can be changed but not cleared.
export function agentHubModulePayload(module: AgentHubModule | null) {
  return module ? { moduleId: module.id } : {};
}

const moduleApi = createSolidEntityApi("moduleMetadata");

export function AgentHubModuleField({ value, onChange, className, disabled = false, clearable = true, required = false, error, native = true }: {
  value: AgentHubModule | null;
  onChange: (module: AgentHubModule | null) => void;
  className?: string;
  disabled?: boolean;
  clearable?: boolean;
  required?: boolean;
  error?: string;
  /** The older editor pages keep the browser dropdown; the Agent Hub pages set this to false. */
  native?: boolean;
}) {
  const { data, isFetching, isError, refetch } = moduleApi.useGetSolidEntitiesQuery(
    "offset=0&limit=1000&fields[0]=id&fields[1]=name&fields[2]=displayName", { skip: disabled });
  const records = data?.records;
  const catalog = (Array.isArray(records) ? records : [])
    .map(agentHubModuleFrom)
    .filter((module): module is AgentHubModule => Boolean(module));
  const options = value && !catalog.some((module) => module.id === value.id) ? [value, ...catalog] : catalog;
  const label = (module: AgentHubModule) => module.displayName || module.name;
  const fieldId = React.useId();
  const sorted = [...options].sort((a, b) => label(a).localeCompare(label(b)));
  const emptyLabel = isFetching ? "Loading modules…" : "No module";
  const choose = (id: string) => onChange(options.find((module) => module.id === Number(id)) ?? null);

  return <label className={["agent-hub-module-field", className].filter(Boolean).join(" ")} htmlFor={fieldId}>
    <span>Module{required && <> <b aria-hidden="true">*</b></>}</span>
    {!native ? <EditorSelect id={fieldId} label="Module" value={String(value?.id ?? "")} disabled={disabled || isFetching} invalid={Boolean(error)} describedBy={error ? `${fieldId}-error` : undefined} onChange={choose}
      options={[{ value: "", label: emptyLabel, disabled: !clearable }, ...sorted.map((module) => ({ value: String(module.id), label: label(module) }))]} />
    : <select id={fieldId} value={value?.id ?? ""} disabled={disabled || isFetching}
      aria-invalid={Boolean(error)} aria-describedby={error ? `${fieldId}-error` : undefined}
      className={error ? "agent-hub-module-field__select--invalid" : undefined}
      onChange={(event) => choose(event.target.value)}>
      <option value="" disabled={!clearable}>{emptyLabel}</option>
      {sorted.map((module) =>
        <option key={module.id} value={module.id}>{label(module)}</option>)}
    </select>}
    {error && <small id={`${fieldId}-error`} className="agent-hub-module-field__error" role="alert">{error}</small>}
    {isError && <small role="alert">Modules could not be loaded. <button type="button" onClick={() => void refetch()}>Retry</button></small>}
  </label>;
}
