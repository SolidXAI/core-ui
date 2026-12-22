import React from "react";
import { ArrowLeft, Ellipsis, ExternalLink, Eye, FlaskConical, GitBranch, LayoutGrid, List, Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { useDispatch } from "react-redux";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { createSolidEntityApi } from "../../../../redux/api/solidEntityApi";
import { solidPost } from "../../../../http/solidHttp";
import { useGetSolidSettingsQuery } from "../../../../redux/api/solidSettingsApi";
import { hasAnyRole } from "../../../../helpers/rolesHelper";
import { useSession } from "../../../../hooks/useSession";
import { getSettingsMap } from "../../../../helpers/settingsPayload";
import { showToast } from "../../../../redux/features/toastSlice";
import { AgentRegistryAuditPanel } from "./AgentRegistryAuditPanel";
import { AgentDeploymentPanel, type AgentDeployment } from "./AgentDeploymentPanel";
import { AgentPersonaHistory } from "./AgentPersonaHistory";
import { AgentConfigVersionsPanel } from "./AgentConfigVersionsPanel";
import { AgentOldDataCleanupDialog } from "./AgentOldDataCleanupDialog";
import { AgentHubTagsField, agentHubTagsFrom, agentHubTagsPayload, type AgentHubTag } from "./AgentHubTagsField";
import { AgentHubModuleField, agentHubModuleFrom, agentHubModulePayload, type AgentHubModule } from "./AgentHubModuleField";
import { AgentResourceCardWidget, AgentResourceRowWidget } from "../../../../components/core/extension/solid-core/agentRegistry/card/AgentResourceCardWidget";
import { AgentSessionsPanel } from "../../../../components/core/extension/solid-core/agentToolRegistry/AgentToolSessionsPanel";
import { AgentProcessesPanel } from "../../../../components/core/extension/solid-core/agentToolRegistry/AgentProcessesPanel";
import type { SolidKanbanCardWidgetProps } from "../../../../types/solid-core";
import { SolidWorkflowStatusPill } from "../../../../components/core/form/SolidDraftPublishWorkflow";
import { useModelsDevCatalog } from "../../../../hooks/useModelsDevModels";
import { isOtherProvider } from "../../../../components/common/SolidSettings/LlmSettings/AiModelConfigTab";
import { PROVIDER_LABELS, buildModelOptions, type AiModelConfig, type AiProviderConfig, type ProviderModelOption } from "./agentModelOptions";
import { SolidAutocomplete, SolidButton, SolidCodeEditor, SolidDialog, SolidDialogBody, SolidDropdownMenu, SolidDropdownMenuContent, SolidDropdownMenuItem, SolidDropdownMenuTrigger, SolidIconPicker, SolidInput, SolidSegmentedControl, SolidTabGroup } from "../../../../components/shad-cn-ui";
import { listProviders, providerModels } from "./agent-providers/providersApi";
import { SolidAgentEmbedded } from "../../../../components/core/solid-agent/SolidAgentEmbedded";
import { SolidAgentMarkdown } from "../../../../components/core/solid-agent/SolidAgentMarkdown";
import { AgentEmbeddingPanel } from "../../../../components/core/solid-agent/embed/AgentEmbeddingPanel";
import "./AgentRegistryEditorPage.css";

type Item = { id: number; name?: string; title?: string; displayName?: string; description?: string; iconName?: string; key?: string; module?: { id?: number; displayName?: string }; [key: string]: any };
type Link = { id: number; agentSkillRegistry?: Item; agentToolRegistry?: Item; roleMetadata?: Item; secret?: Item; envVarName?: string; alwaysInclude?: boolean; requiresApproval?: boolean };
type Input = { name: string; description: string; dataType: string; defaultValue?: unknown; optional: boolean };
type Agent = Item & AgentDeployment & {
  configVersion?: number;
  systemPrompt?: string; requiredInputs?: string; reasoningModelKey?: string; fastModelKey?: string; status?: string;
  stepLimit?: number; turnStepLimit?: number; costLimit?: number; webhookUrl?: string | null;
  agentSkills?: Link[]; agentTools?: Link[]; agentRoles?: Link[]; agentSecrets?: Link[];
  tags?: AgentHubTag[];
};
const generationFields = [
  ["temperatureReasoningModel", "Temperature", 2], ["topPReasoningModel", "Top P", 1],
  ["reasoningEffortReasoningModel", "Reasoning effort", null],
  ["temperatureFastModel", "Temperature", 2], ["topPFastModel", "Top P", 1],
  ["reasoningEffortFastModel", "Reasoning effort", null],
] as const;
type GenerationField = typeof generationFields[number][0];
type GenerationSettings = Record<GenerationField, number | string | null>;
const reasoningEfforts = ["none", "minimal", "low", "medium", "high", "xhigh", "max"] as const;
function generationSettingsFrom(record: Partial<Agent>): GenerationSettings {
  return Object.fromEntries(generationFields.map(([key, , max]) => [
    key, record[key] == null ? null : max === null ? String(record[key]) : Number(record[key]),
  ])) as GenerationSettings;
}


const OTHER_MODEL = "__other_model__";
const ACTIVATION_WAIT_MS = 10_000;
const activationWaitKey = (agentId: number | string) => `agent-activation-wait:${agentId}`;
const savedActivationReadyAt = (agentId: number | string) => Number(sessionStorage.getItem(activationWaitKey(agentId))) || null;

function SearchableSelect({ value, options, placeholder, disabled, onChange }: {
  value: string;
  options: { label: string; value: string }[];
  placeholder: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const [query, setQuery] = React.useState("");
  const selectedLabel = options.find((option) => option.value === value)?.label;
  const selected = React.useMemo(() => selectedLabel ? { label: selectedLabel, value } : null, [selectedLabel, value]);
  const suggestions = options.filter((option) =>
    `${option.label} ${option.value}`.toLowerCase().includes(query.trim().toLowerCase()));

  return <SolidAutocomplete
    className="solid-standard-autocomplete w-full"
    value={selected}
    suggestions={suggestions}
    completeMethod={({ query: next }) => setQuery(next)}
    onChange={(event) => onChange(event.value?.value ?? "")}
    field="label"
    placeholder={placeholder}
    disabled={disabled}
    dropdown
    forceSelection
    portal
  />;
}

function ModelPicker({ value, options, providers, providerConfig, onChange }: {
  value: string;
  options: ProviderModelOption[];
  providers: { label: string; value: string }[];
  providerConfig: Record<string, AiProviderConfig>;
  onChange: (value: string) => void;
}) {
  const separator = value.indexOf(":");
  const provider = separator < 0 ? "" : value.slice(0, separator);
  const model = separator < 0 ? "" : value.slice(separator + 1);
  const availableModels = options.filter((option) => option.provider === provider);
  const [otherSelected, setOtherSelected] = React.useState(false);
  const showOther = !!provider && (otherSelected || (!!model && !availableModels.some((option) => option.model === model)));

  return <div className="agent-editor__stack">
    <div className="agent-editor__field"><span>Provider *</span>
      <SearchableSelect value={provider} options={providers} placeholder="Select provider"
        onChange={(next) => { setOtherSelected(false); onChange(`${next}:`); }} />
      {providerConfig[provider]?.type === "bedrock" && providerConfig[provider]?.region &&
        <small><em>Region: {providerConfig[provider].region}</em></small>}
    </div>
    <div className="agent-editor__field"><span>Model *</span>
      {isOtherProvider(provider) ? <SolidInput className="w-full" aria-label="Model ID" placeholder="Enter model ID" value={model}
        onChange={(event) => onChange(`${provider}:${event.target.value}`)} /> : <>
      <SearchableSelect value={showOther ? OTHER_MODEL : model}
        options={[...availableModels.map((option) => ({ label: option.model, value: option.model })), { label: "Other", value: OTHER_MODEL }]}
        placeholder="Select model" disabled={!provider}
        onChange={(next) => {
          setOtherSelected(next === OTHER_MODEL);
          onChange(`${provider}:${next === OTHER_MODEL ? "" : next}`);
        }} />
      {showOther && <SolidInput className="w-full" aria-label="Custom model ID" placeholder="Enter model ID" value={model}
        onChange={(event) => onChange(`${provider}:${event.target.value}`)} />}
      </>}
    </div>
  </div>;
}

type Option = { label: string; value: string };

/**
 * The CLI (ACP) providers: every one AgentHub knows, and the ones turned on on the Providers page, which an agent can
 * be set to run on. `null` while loading.
 */
function useCliProviders(): { ids: Set<string>; enabled: Option[] } | null {
  const [providers, setProviders] = React.useState<{ ids: Set<string>; enabled: Option[] } | null>(null);
  React.useEffect(() => {
    let live = true;
    listProviders().then(({ providers: all }) => {
      const cli = all.filter((provider) => provider.source !== "native" && provider.id !== "solidx");
      if (live) setProviders({ ids: new Set(cli.map((provider) => provider.id)),
        enabled: cli.filter((provider) => provider.enabled !== false).map((provider) => ({ label: provider.name, value: provider.id })) });
    }).catch(() => live && setProviders({ ids: new Set(), enabled: [] }));
    return () => { live = false; };
  }, []);
  return providers;
}

/** An agent set to a CLI provider keeps it in its reasoning model key, as `<cli>:<model>`; no model is the CLI's default. */
function CliModelPicker({ value, providers, onChange }: { value: string; providers: Option[]; onChange: (value: string) => void }) {
  const separator = value.indexOf(":");
  const provider = separator < 0 ? "" : value.slice(0, separator);
  const model = separator < 0 ? "" : value.slice(separator + 1);
  const [models, setModels] = React.useState<Option[]>([]);
  React.useEffect(() => {
    setModels([]);
    if (!provider) return;
    let live = true;
    providerModels(provider).then(({ models: found }) => live && setModels(found.map((item) => ({ label: item.name || item.id, value: item.id }))))
      .catch(() => undefined);
    return () => { live = false; };
  }, [provider]);
  const modelOptions = [{ label: "CLI default", value: "" }, ...models,
    ...(model && !models.some((option) => option.value === model) ? [{ label: model, value: model }] : [])];
  return <div className="agent-editor__stack">
    <div className="agent-editor__field"><span>CLI provider *</span>
      <SearchableSelect value={provider} options={providers} placeholder="Select CLI provider" onChange={(next) => onChange(next ? `${next}:` : "")} />
    </div>
    <div className="agent-editor__field"><span>Model</span>
      <SearchableSelect value={model} options={modelOptions} placeholder="CLI default" disabled={!provider}
        onChange={(next) => onChange(`${provider}:${next}`)} />
    </div>
  </div>;
}

const entityApi = createSolidEntityApi("agentRegistry");
const skillApi = createSolidEntityApi("agentSkillRegistry");
const toolApi = createSolidEntityApi("agentToolRegistry");
const roleApi = createSolidEntityApi("roleMetadata");
const secretApi = createSolidEntityApi("secret");
const agentSkillApi = createSolidEntityApi("agentSkill");
const agentToolApi = createSolidEntityApi("agentTool");
const agentRoleApi = createSolidEntityApi("agentRole");
const agentSecretApi = createSolidEntityApi("agentSecret");
const jobApi = createSolidEntityApi("agentJob");

const skillFields = ["id", "name", "iconName", "description", "type"];
const toolFields = [...skillFields, "status", "lastLoadError"];

function fieldsQuery(fields: string[]): string {
  return fields.map((name) => `fields=${encodeURIComponent(name)}`).join("&");
}

const detailFields = [
  "id", "name", "title", "description", "iconName", "systemPrompt", "requiredInputs",
  ...generationFields.map(([key]) => key),
  "reasoningModelKey", "fastModelKey", "status", "stepLimit", "turnStepLimit", "costLimit", "webhookUrl", "configVersion",
  "isBuiltin",
  "runner", "minProcesses", "maxProcesses", "processCpu", "processMemory",
];

const detailQuery = [
  "agentRoles", "agentRoles.roleMetadata", "agentSecrets", "agentSecrets.secret", "tags", "module",
].map((name, index) => `populate[${index}]=${name}`).join("&") + "&" + fieldsQuery(detailFields);

// Group by link ID to project summary columns without populating full registry records.
function resourceLinksQuery(id: string, relation: string, registry: string, setting: string, fields: string[]): string {
  return [
    `filters[id][$eq]=${encodeURIComponent(id)}`,
    `groupBy[0]=${relation}.id`, `groupBy[1]=${relation}.${setting}`,
    ...fields.map((field, index) => `aggregates[${index}]=${relation}.${registry}.${field}:max`),
  ].join("&");
}

function resourceLinksFrom(result: any, relation: string, registry: string, setting: string, fields: string[]): Link[] {
  return items(result?.groupMeta).flatMap((group) => {
    const [linkId, enabled] = String(group.groupValue ?? "").split("_");
    const resource = Object.fromEntries(fields.map((field) => [field, group[`${relation}_${registry}_${field}_max`]]));
    if (!Number(linkId) || !Number(resource.id)) return [];
    return [{ id: Number(linkId), [registry]: { ...resource, id: Number(resource.id) }, [setting]: enabled === "true" || enabled === "1" }];
  });
}

function recordFrom(value: any): any {
  let result = value;
  for (let i = 0; i < 3 && result && typeof result === "object"; i += 1) {
    if ("id" in result || "name" in result) return result;
    result = result.data;
  }
  return undefined;
}

function items(value: any): any[] { return Array.isArray(value) ? value : value ? [value] : []; }

function agentFormFromRecord(record: Agent) {
  const skills = items(record.agentSkills);
  const tools = items(record.agentTools);
  const secrets = items(record.agentSecrets);
  return {
    name: record.name ?? "", title: record.title ?? "", description: record.description ?? "", iconName: record.iconName ?? "",
    inputs: parseInputs(record.requiredInputs), reasoningModelKey: record.reasoningModelKey ?? "", fastModelKey: record.fastModelKey ?? "",
    ...generationSettingsFrom(record),
    systemPrompt: record.systemPrompt ?? "", runner: record.runner ?? null, minProcesses: record.minProcesses ?? 0,
    maxProcesses: record.maxProcesses ?? null, processCpu: record.processCpu ?? null, processMemory: record.processMemory ?? null,
    stepLimit: record.stepLimit ?? 100, turnStepLimit: record.turnStepLimit ?? 20,
    costLimit: Number(record.costLimit ?? 3), webhookUrl: record.webhookUrl ?? "", tags: agentHubTagsFrom(record.tags), moduleId: agentHubModuleFrom(record.module)?.id ?? null, skillIds: skills.map((link) => link.agentSkillRegistry?.id).filter(Boolean),
    toolIds: tools.map((link) => link.agentToolRegistry?.id).filter(Boolean),
    roleIds: items(record.agentRoles).map((link) => link.roleMetadata?.id).filter(Boolean),
    secretIds: secrets.map((link) => link.secret?.id).filter(Boolean),
    alwaysIncludeValues: Object.fromEntries(skills.map((link) => [link.agentSkillRegistry?.id, link.alwaysInclude !== false]).filter(([key]) => key)),
    requiresApprovalValues: Object.fromEntries(tools.map((link) => [link.agentToolRegistry?.id, link.requiresApproval === true]).filter(([key]) => key)),
    secretEnvVarNames: Object.fromEntries(secrets.map((link) => [link.secret?.id, link.envVarName ?? link.secret?.key ?? link.secret?.name ?? ""]).filter(([key]) => key)),
  };
}

function parseInputs(value: unknown): Input[] {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    if (Array.isArray(parsed)) return parsed.map((input) => ({
      name: String(input.name ?? input.variableName ?? ""), description: String(input.description ?? ""),
      dataType: String(input.dataType ?? input.type ?? "string"), defaultValue: input.defaultValue ?? null,
      optional: input.optional === true,
    }));
    // Existing agent definitions may use a name-keyed object.
    if (parsed && typeof parsed === "object") return Object.entries(parsed).map(([name, definition]: [string, any]) => ({
      name, description: String(definition?.description ?? ""),
      dataType: String(definition?.dataType ?? definition?.type ?? "string"), defaultValue: definition?.defaultValue ?? null,
      optional: definition?.optional === true,
    }));
  } catch { /* Keep malformed historical values from crashing the editor. */ }
  return [];
}

function parseDefaultValue(raw: string, dataType: string): unknown {
  if (dataType === "string" || dataType === "date" || dataType === "datetime") return raw;
  if (dataType === "boolean") {
    if (raw !== "true" && raw !== "false") throw new Error(`Default value must be true or false for ${dataType}.`);
    return raw === "true";
  }
  if (dataType === "number" || dataType === "integer") {
    const value = Number(raw);
    if (!Number.isFinite(value) || (dataType === "integer" && !Number.isSafeInteger(value))) throw new Error(`Default value must be a valid ${dataType}.`);
    return value;
  }
  const value = JSON.parse(raw);
  if (dataType === "array" && !Array.isArray(value)) throw new Error("Default value must be a JSON array.");
  if (dataType === "object" && (!value || typeof value !== "object" || Array.isArray(value))) throw new Error("Default value must be a JSON object.");
  return value;
}

function formatDefaultValue(value: unknown): string {
  if (value == null) return "";
  return typeof value === "string" ? value : JSON.stringify(value);
}

function apiError(error: any): string {
  const value = error?.data?.data?.message ?? error?.data?.message ?? error?.message;
  return Array.isArray(value) ? value.join("; ") : typeof value === "string" ? value : "The save failed.";
}

function useCatalog(api: typeof skillApi, query = "offset=0&limit=1000") {
  const { data, isLoading, refetch } = api.useGetSolidEntitiesQuery(query);
  return { records: items(data?.records) as Item[], isLoading, refetch };
}

function ResourcePreviewDialog({ item, kind, onClose }: { item: Item; kind: "skill" | "tool"; onClose: () => void }) {
  const api = kind === "skill" ? skillApi : toolApi;
  const field = kind === "skill" ? "body" : "sourceCode";
  const { currentData, isFetching, isError, refetch } = api.useGetSolidEntityByIdQuery(
    { id: item.id, qs: fieldsQuery(["id", field]) }, { refetchOnMountOrArgChange: true });
  const record = recordFrom(currentData);
  const content = record?.[field] ?? "";

  return <SolidDialog open onOpenChange={(open) => { if (!open) onClose(); }} header={item.name ?? `View ${kind}`}
    style={{ width: "min(64rem, 94vw)", maxWidth: "94vw" }}>
    <SolidDialogBody className="agent-editor__resource-preview-body">
      {isFetching ? <div className="agent-editor__empty" role="status">Loading {kind}…</div>
        : isError || !record ? <div className="agent-editor__empty"><p role="alert">This {kind} could not be loaded.</p><SolidButton variant="secondary" onClick={() => void refetch()}>Retry</SolidButton></div>
        : !content ? <div className="agent-editor__empty">No {kind === "skill" ? "skill body" : "source code"} available.</div>
        : kind === "skill" ? <SolidAgentMarkdown text={content} />
        : <SolidCodeEditor value={content} language="python" readOnly fontSize={12} height="min(65vh, 42rem)" />}
    </SolidDialogBody>
  </SolidDialog>;
}

type ResourceView = "card" | "list";

const itemLabel = (item: Item) => String(item.name ?? item.displayName ?? item.key ?? "");
const itemMatches = (item: Item, query: string) => `${itemLabel(item)} ${item.key ?? ""} ${item.description ?? ""}`.toLowerCase().includes(query);

function AddLinksDialog({ label, options, selected, createUrl, onClose, onConfirm, onRefresh }: {
  label: string; options: Item[]; selected: Item[]; createUrl?: string;
  onClose: () => void; onConfirm: (ids: number[]) => void;
  onRefresh?: () => void;
}) {
  const [search, setSearch] = React.useState("");
  const [picked, setPicked] = React.useState<number[]>([]);
  const plural = label.toLowerCase();
  const singular = plural.slice(0, -1);
  const typedName = search.trim();
  const query = typedName.toLowerCase();
  const linkedIds = new Set(selected.map((item) => item.id));
  const pickedIds = new Set(picked);
  const visible = options.filter((item) => !linkedIds.has(item.id) && itemMatches(item, query));
  const visiblePicked = visible.filter((item) => pickedIds.has(item.id)).length;
  const allPicked = visible.length > 0 && visiblePicked === visible.length;
  const canCreate = Boolean(createUrl && query) && ![...options, ...selected].some((item) => itemLabel(item).toLowerCase() === query);
  const togglePicked = (id: number) => setPicked((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  const toggleAll = () => {
    const ids = visible.map((item) => item.id);
    setPicked((current) => allPicked ? current.filter((id) => !ids.includes(id)) : Array.from(new Set([...current, ...ids])));
  };
  return <SolidDialog open onOpenChange={(next) => { if (!next) onClose(); }} header={`Add ${plural}`} style={{ width: "min(34rem, 94vw)" }}
    footer={<><SolidButton type="button" variant="secondary" onClick={onClose}>Cancel</SolidButton>
      <SolidButton type="button" disabled={!picked.length} onClick={() => { onConfirm(picked); onClose(); }}>{picked.length ? `Add ${picked.length} ${picked.length === 1 ? singular : plural}` : `Add ${plural}`}</SolidButton></>}>
    <SolidDialogBody><div className="agent-editor__add-dialog">
      <div className="agent-editor__lookup-search"><SolidInput autoFocus value={search} placeholder={`Search ${plural}…`} aria-label={`Search ${plural}`} onChange={(event) => setSearch(event.target.value)} />
        {onRefresh && <button type="button" className="agent-editor__icon-button" aria-label={`Refresh ${plural}`} title={`Refresh ${plural}`} onClick={onRefresh}><RefreshCw size={15} /></button>}</div>
      <div className="agent-editor__add-options" role="group" aria-label={`Available ${plural}`}>
        {visible.length > 0 && <label className="agent-editor__add-option agent-editor__add-option--all">
          <input type="checkbox" checked={allPicked} ref={(element) => { if (element) element.indeterminate = visiblePicked > 0 && !allPicked; }} onChange={toggleAll} />
          <span><strong>Select all ({visible.length})</strong></span>
        </label>}
        {visible.map((item) => <label className="agent-editor__add-option" key={item.id}>
          <input type="checkbox" checked={pickedIds.has(item.id)} onChange={() => togglePicked(item.id)} />
          <span><strong title={itemLabel(item)}>{itemLabel(item)}</strong>{item.description && <small title={item.description}>{item.description}</small>}</span>
        </label>)}
        {!visible.length && !canCreate && <p className="agent-editor__add-empty">No available {plural} found.</p>}
        {canCreate && <a className="agent-editor__add-create" href={`${createUrl}?name=${encodeURIComponent(typedName)}`} target="_blank" rel="noopener noreferrer">
          <Plus size={16} aria-hidden="true" /><strong>Create a new {singular} "{typedName}"</strong><ExternalLink size={14} aria-hidden="true" />
        </a>}
      </div>
    </div></SolidDialogBody>
  </SolidDialog>;
}

function LinkPicker({ label, description, options, selected, onAdd, onAddMany, onRemove, createUrl, onRefresh, render, renderSettings, linkFor, onView, editUrlFor, compact, view, onViewChange, renderRow, readOnly = false }: {
  label: string; description: string; options: Item[]; selected: Item[];
  onAdd?: (id: number) => void; onAddMany?: (ids: number[]) => void; onRemove: (id: number) => void; createUrl?: string;
  onRefresh?: () => void;
  render: (item: Item, link?: Link) => React.ReactNode;
  renderSettings?: (item: Item, link?: Link) => React.ReactNode;
  linkFor?: (id: number) => Link | undefined;
  onView?: (item: Item) => void;
  editUrlFor?: (item: Item) => string;
  compact?: boolean;
  view?: ResourceView;
  onViewChange?: (view: ResourceView) => void;
  renderRow?: (item: Item) => React.ReactNode;
  readOnly?: boolean;
}) {
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [addOpen, setAddOpen] = React.useState(false);
  const pickerRef = React.useRef<HTMLDivElement>(null);
  const showAssociatedCount = label === "Skills" || label === "Tools" || label === "Secrets";
  const typedName = search.trim();
  const query = typedName.toLowerCase();
  const available = options.filter((item) => !selected.some((selectedItem) => selectedItem.id === item.id) && itemMatches(item, query)).slice(0, 20);
  const visibleSelected = selected.filter((item) => itemMatches(item, query));
  const isList = view === "list" && Boolean(renderRow);
  const closeSearch = () => { setSearchOpen(false); setSearch(""); };

  React.useEffect(() => {
    if (!open) return;
    const dismiss = (event: Event) => {
      if (!pickerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  return <section className="agent-editor__section">
    <div className="agent-editor__picker-bar">
    <div className="agent-editor__picker-heading"><div className="agent-editor__picker-title"><h2>{label}</h2>
        {showAssociatedCount && <div className="agent-editor__linked-count" role="status">
          ({query ? `${visibleSelected.length} of ${selected.length}` : selected.length})
        </div>}
      </div>
      <p title={description}>{description}</p>
    </div>
    {onAddMany ? <div className="agent-editor__picker-actions">
      {searchOpen && <SolidInput className="agent-editor__list-search" autoFocus value={search} placeholder={`Search linked ${label.toLowerCase()}…`} aria-label={`Search linked ${label.toLowerCase()}`}
        onChange={(event) => setSearch(event.target.value)} onBlur={() => { if (!search.trim()) closeSearch(); }} onKeyDown={(event) => { if (event.key === "Escape") closeSearch(); }} />}
      <button type="button" className="agent-editor__icon-button" aria-label={searchOpen ? "Close search" : `Search linked ${label.toLowerCase()}`} title={searchOpen ? "Close search" : `Search linked ${label.toLowerCase()}`} aria-expanded={searchOpen}
        onMouseDown={(event) => event.preventDefault()} onClick={() => { if (searchOpen) closeSearch(); else setSearchOpen(true); }}><Search size={16} /></button>
      {!readOnly && <button type="button" className="agent-editor__icon-button" aria-label={`Add ${label.toLowerCase()}`} title={`Add ${label.toLowerCase()}`} aria-haspopup="dialog" onClick={() => setAddOpen(true)}><Plus size={16} /></button>}
    </div> : !readOnly ? <div className="agent-editor__picker" ref={pickerRef}>
      <SolidInput value={search} placeholder={`Search and add ${label.toLowerCase()}…`} aria-label={`Search ${label.toLowerCase()}`}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onChange={(event) => { setSearch(event.target.value); setOpen(true); }} />
      {open && <div className="agent-editor__picker-results">
        {available.length ? available.map((item) => <button type="button" key={item.id} onClick={() => { onAdd?.(item.id); setSearch(""); setOpen(false); }}>
          <strong>{item.name ?? item.displayName ?? item.key}</strong><span>{item.description}</span>
        </button>) : <p>No available {label.toLowerCase()} found.</p>}
      </div>}
    </div> : null}
    {view && onViewChange && renderRow && <div className="agent-editor__view-toggle" role="group" aria-label={`${label} view`}>
      <button type="button" aria-label="List view" title="List view" aria-pressed={view === "list"} onClick={() => onViewChange("list")}><List size={16} /></button>
      <button type="button" aria-label="Card view" title="Card view" aria-pressed={view === "card"} onClick={() => onViewChange("card")}><LayoutGrid size={16} /></button>
    </div>}
    </div>
    {visibleSelected.length ? <div className={isList ? "agent-editor__list" : "agent-editor__cards"}>{visibleSelected.map((item) => <div className={`agent-editor__linked-card${compact || isList ? " agent-editor__linked-card--compact" : ""}`} key={item.id}>
      <div className="agent-editor__card-content">{isList ? renderRow?.(item) : render(item, linkFor?.(item.id))}</div>
      {renderSettings?.(item, linkFor?.(item.id))}
      {onView && editUrlFor ? <SolidDropdownMenu>
        <SolidDropdownMenuTrigger asChild><button type="button" className="agent-editor__resource-menu-trigger" aria-label={`Actions for ${item.name ?? item.displayName ?? item.key}`}><Ellipsis size={18} /></button></SolidDropdownMenuTrigger>
        <SolidDropdownMenuContent className="agent-editor__resource-menu">
          <SolidDropdownMenuItem onSelect={() => onView(item)}><Eye size={16} /> View</SolidDropdownMenuItem>
          {item.type !== "solidx" && !readOnly && <SolidDropdownMenuItem asChild><a href={editUrlFor(item)} target="_blank" rel="noopener noreferrer"><Pencil size={16} /> Edit</a></SolidDropdownMenuItem>}
          {!readOnly && <SolidDropdownMenuItem className="agent-editor__resource-delete" onSelect={() => onRemove(item.id)}><Trash2 size={16} /> Delete</SolidDropdownMenuItem>}
        </SolidDropdownMenuContent>
      </SolidDropdownMenu> : !readOnly ? <button type="button" aria-label={`Remove ${item.name ?? item.displayName ?? item.key}`} onClick={() => onRemove(item.id)}><Trash2 size={16} /></button> : null}
    </div>)}</div> : <div className="agent-editor__empty">{selected.length ? `No linked ${label.toLowerCase()} match "${typedName}".` : `No ${label.toLowerCase()} linked yet.`}</div>}
    {!readOnly && addOpen && onAddMany && <AddLinksDialog label={label} options={options} selected={selected} createUrl={createUrl} onClose={() => setAddOpen(false)} onConfirm={onAddMany} onRefresh={onRefresh} />}
  </section>;
}

export function AgentRegistryEditorPage() {
  const { id = "new" } = useParams<{ id: string }>();
  const { data: session } = useSession();
  const isAdmin = hasAnyRole(session?.user?.roles, ["Admin"]);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const agentResult = entityApi.useGetSolidEntityByIdQuery({ id, qs: detailQuery }, { skip: id === "new" });
  const skillLinks = entityApi.useGetSolidEntitiesQuery(
    resourceLinksQuery(id, "agentSkills", "agentSkillRegistry", "alwaysInclude", skillFields), { skip: id === "new" });
  const toolLinks = entityApi.useGetSolidEntitiesQuery(
    resourceLinksQuery(id, "agentTools", "agentToolRegistry", "requiresApproval", toolFields), { skip: id === "new" });
  const isLoading = agentResult.isLoading || skillLinks.isLoading || toolLinks.isLoading;
  const isFetching = agentResult.isFetching || skillLinks.isFetching || toolLinks.isFetching;
  const isError = agentResult.isError || skillLinks.isError || toolLinks.isError;
  const response = React.useMemo(() => {
    const agent = recordFrom(agentResult.currentData);
    if (!agent || !skillLinks.currentData || !toolLinks.currentData) return undefined;
    return { ...agent,
      agentSkills: resourceLinksFrom(skillLinks.currentData, "agentSkills", "agentSkillRegistry", "alwaysInclude", skillFields),
      agentTools: resourceLinksFrom(toolLinks.currentData, "agentTools", "agentToolRegistry", "requiresApproval", toolFields),
    };
  }, [agentResult.currentData, skillLinks.currentData, toolLinks.currentData]);
  const { data: settings, isError: settingsError } = useGetSolidSettingsQuery(undefined);
  const skills = useCatalog(skillApi, `offset=0&limit=1000&populate[0]=tags&${fieldsQuery(skillFields)}`);
  const tools = useCatalog(toolApi, `offset=0&limit=1000&populate[0]=tags&${fieldsQuery(toolFields)}`);
  const roles = useCatalog(roleApi, "offset=0&limit=1000&populate[0]=module");
  const secrets = useCatalog(secretApi, "offset=0&limit=1000&fields[0]=id&fields[1]=key&fields[2]=displayName&fields[3]=description");
  const [createAgent, { isLoading: creating }] = entityApi.useCreateSolidEntityMutation();
  const [updateAgent, { isLoading: updating }] = entityApi.useUpdateSolidEntityMutation();
  const [createSkillLink] = agentSkillApi.useCreateSolidEntityMutation();
  const [deleteSkillLink] = agentSkillApi.useDeleteSolidEntityMutation();
  const [updateSkillLink] = agentSkillApi.useUpdateSolidEntityMutation();
  const [createToolLink] = agentToolApi.useCreateSolidEntityMutation();
  const [deleteToolLink] = agentToolApi.useDeleteSolidEntityMutation();
  const [updateToolLink] = agentToolApi.useUpdateSolidEntityMutation();
  const [createRoleLink] = agentRoleApi.useCreateSolidEntityMutation();
  const [deleteRoleLink] = agentRoleApi.useDeleteSolidEntityMutation();
  const [createSecretLink] = agentSecretApi.useCreateSolidEntityMutation();
  const [deleteSecretLink] = agentSecretApi.useDeleteSolidEntityMutation();
  const [updateSecretLink] = agentSecretApi.useUpdateSolidEntityMutation();
  const record = recordFrom(response) as Agent | undefined;
  const [tab, setTab] = React.useState(searchParams.get("tab") === "config-versions" ? "config-versions" : "basics");
  const [previewSystemPrompt, setPreviewSystemPrompt] = React.useState(false);
  const [oldDataDialogOpen, setOldDataDialogOpen] = React.useState(false);
  const [cleanupVersion, setCleanupVersion] = React.useState(0);
  const jobs = jobApi.useGetSolidEntitiesQuery(
    `offset=0&limit=1000&filters[agent][id][$eq]=${encodeURIComponent(id)}&${fieldsQuery(["id", "status"])}`,
    { skip: id === "new" || tab !== "jobs" });
  const refetch = () => {
    void agentResult.refetch(); void skillLinks.refetch(); void toolLinks.refetch();
    if (tab === "jobs") void jobs.refetch();
  };

  const TEST_AGENT_PREFS_KEY = "solid-agent.test-dialog";
  const readTestAgentPrefs = (agentId?: string | number): { open: boolean; mode: "docked" | "maximized" } => {
    try {
      const raw = localStorage.getItem(`${TEST_AGENT_PREFS_KEY}.${agentId ?? "global"}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          open: parsed.open === true,
          mode: parsed.mode === "maximized" ? "maximized" : "docked",
        };
      }
    } catch {
      // ignore
    }
    return { open: false, mode: "docked" };
  };

  const writeTestAgentPrefs = (agentId: string | number | undefined, prefs: Partial<{ open: boolean; mode: "docked" | "maximized" }>) => {
    try {
      const key = `${TEST_AGENT_PREFS_KEY}.${agentId ?? "global"}`;
      const current = readTestAgentPrefs(agentId);
      localStorage.setItem(key, JSON.stringify({ ...current, ...prefs }));
    } catch {
      // ignore
    }
  };

  const [testAgentOpen, setTestAgentOpen] = React.useState(() => readTestAgentPrefs(id).open);
  const [preview, setPreview] = React.useState<{ item: Item; kind: "skill" | "tool" } | null>(null);
  const [testAgentWindowMode, setTestAgentWindowMode] = React.useState<"docked" | "maximized">(() => readTestAgentPrefs(id).mode);
  const [name, setName] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [iconName, setIconName] = React.useState("");
  const [inputs, setInputs] = React.useState<Input[]>([]);
  const [reasoningModelKey, setReasoningModelKey] = React.useState("");
  const [fastModelKey, setFastModelKey] = React.useState("");
  const [generationSettings, setGenerationSettings] = React.useState<GenerationSettings>(() => generationSettingsFrom({}));
  const [systemPrompt, setSystemPrompt] = React.useState("");
  const [stepLimit, setStepLimit] = React.useState(100);
  const [turnStepLimit, setTurnStepLimit] = React.useState(20);
  const [costLimit, setCostLimit] = React.useState(3);
  const [webhookUrl, setWebhookUrl] = React.useState("");
  const [deployment, setDeployment] = React.useState<AgentDeployment>({ runner: null, minProcesses: 0, maxProcesses: null, processCpu: null, processMemory: null });
  const [tags, setTags] = React.useState<AgentHubTag[]>([]);
  const [module, setModule] = React.useState<AgentHubModule | null>(null);
  const [creatingTag, setCreatingTag] = React.useState(false);
  const [skillIds, setSkillIds] = React.useState<number[]>([]);
  const [toolIds, setToolIds] = React.useState<number[]>([]);
  const [roleIds, setRoleIds] = React.useState<number[]>([]);
  const [secretIds, setSecretIds] = React.useState<number[]>([]);
  const [alwaysIncludeValues, setAlwaysIncludeValues] = React.useState<Record<number, boolean>>({});
  const [requiresApprovalValues, setRequiresApprovalValues] = React.useState<Record<number, boolean>>({});
  const [secretEnvVarNames, setSecretEnvVarNames] = React.useState<Record<number, string>>({});
  const [resourceView, setResourceView] = React.useState<ResourceView>("list");
  const [pendingSecret, setPendingSecret] = React.useState<Item | null>(null);
  const [secretEnvVarDraft, setSecretEnvVarDraft] = React.useState("");
  const [secretEnvVarError, setSecretEnvVarError] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [auditVersion, setAuditVersion] = React.useState(0);
  const [confirmRefresh, setConfirmRefresh] = React.useState(false);
  const [activateDialogOpen, setActivateDialogOpen] = React.useState(false);
  const [includeVersionDetails, setIncludeVersionDetails] = React.useState(false);
  const [versionName, setVersionName] = React.useState("");
  const [versionDescription, setVersionDescription] = React.useState("");
  const [activating, setActivating] = React.useState(false);
  const [activationReadyAt, setActivationReadyAt] = React.useState<number | null>(() => id === "new" ? null : savedActivationReadyAt(id));
  const [countdownNow, setCountdownNow] = React.useState(Date.now());
  const baseline = React.useRef("");

  React.useEffect(() => {
    if (id === "new") {
      setActivationReadyAt(null);
      return;
    }
    const readyAt = savedActivationReadyAt(id);
    setActivationReadyAt(readyAt !== null && readyAt > Date.now() ? readyAt : null);
    if (readyAt !== null && readyAt <= Date.now()) sessionStorage.removeItem(activationWaitKey(id));
  }, [id]);

  React.useEffect(() => {
    if (!activationReadyAt) return;
    const tick = () => {
      const now = Date.now();
      setCountdownNow(now);
      if (now >= activationReadyAt) {
        sessionStorage.removeItem(activationWaitKey(id));
        setActivationReadyAt(null);
      }
    };
    tick();
    const timer = window.setInterval(tick, 100);
    return () => window.clearInterval(timer);
  }, [activationReadyAt, id]);

  const currentForm = () => JSON.stringify({ name, title, description, iconName, inputs, reasoningModelKey, fastModelKey, ...generationSettings, systemPrompt, ...deployment,
    stepLimit: Number(stepLimit), turnStepLimit: Number(turnStepLimit), costLimit: Number(costLimit), webhookUrl: webhookUrl.trim(), tags, moduleId: module?.id ?? null, skillIds, toolIds, roleIds, secretIds,
    alwaysIncludeValues, requiresApprovalValues, secretEnvVarNames });

  React.useEffect(() => {
    if (!record) return;
    baseline.current = JSON.stringify(agentFormFromRecord(record));
    setName(record.name ?? ""); setTitle(record.title ?? ""); setDescription(record.description ?? "");
    setIconName(record.iconName ?? ""); setInputs(parseInputs(record.requiredInputs));
    setReasoningModelKey(record.reasoningModelKey ?? ""); setFastModelKey(record.fastModelKey ?? "");
    setGenerationSettings(generationSettingsFrom(record));
    setSystemPrompt(record.systemPrompt ?? ""); setStepLimit(record.stepLimit ?? 100);
    setTurnStepLimit(record.turnStepLimit ?? 20); setCostLimit(Number(record.costLimit ?? 3));
    setWebhookUrl(record.webhookUrl ?? "");
    setDeployment({ runner: record.runner ?? null, minProcesses: record.minProcesses ?? 0, maxProcesses: record.maxProcesses ?? null,
      processCpu: record.processCpu ?? null, processMemory: record.processMemory ?? null });
    setTags(agentHubTagsFrom(record.tags));
    setModule(agentHubModuleFrom(record.module));
    setSkillIds(items(record.agentSkills).map((link) => link.agentSkillRegistry?.id).filter(Boolean));
    setToolIds(items(record.agentTools).map((link) => link.agentToolRegistry?.id).filter(Boolean));
    setRoleIds(items(record.agentRoles).map((link) => link.roleMetadata?.id).filter(Boolean));
    setSecretIds(items(record.agentSecrets).map((link) => link.secret?.id).filter(Boolean));
    setAlwaysIncludeValues(Object.fromEntries(items(record.agentSkills).map((link) => [link.agentSkillRegistry?.id, link.alwaysInclude !== false]).filter(([key]) => key)));
    setRequiresApprovalValues(Object.fromEntries(items(record.agentTools).map((link) => [link.agentToolRegistry?.id, link.requiresApproval === true]).filter(([key]) => key)));
    setSecretEnvVarNames(Object.fromEntries(items(record.agentSecrets).map((link) => [link.secret?.id, link.envVarName ?? link.secret?.key ?? link.secret?.name ?? ""]).filter(([key]) => key)));
  }, [record?.id, response]);

  React.useEffect(() => {
    if (!record?.id) return;
    const prefs = readTestAgentPrefs(record.id);
    if (prefs.open) {
      setTestAgentOpen(true);
      if (prefs.mode) setTestAgentWindowMode(prefs.mode);
    }
  }, [record?.id]);

  const isDirty = Boolean(record?.id) && currentForm() !== baseline.current;
  const requestRefresh = () => isDirty ? setConfirmRefresh(true) : void refetch();
  const openAgentTest = () => {
    setTestAgentWindowMode("docked");
    setTestAgentOpen(true);
    writeTestAgentPrefs(record?.id ?? id, { open: true, mode: "docked" });
  };

  React.useEffect(() => {
    const refresh = () => { skills.refetch(); tools.refetch(); };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [skills.refetch, tools.refetch]);

  const configValue = getSettingsMap(settings).solidXGenAiCodeBuilderConfig;
  let aiConfig: { providers?: Record<string, AiProviderConfig>; models?: { default?: AiModelConfig; main?: AiModelConfig; fast?: AiModelConfig } } = {};
  try {
    aiConfig = (typeof configValue === "string" ? JSON.parse(configValue) : configValue) ?? {};
  } catch { /* Invalid configuration has no enabled providers. */ }
  const { catalog: modelsCatalog } = useModelsDevCatalog();
  const savedModelKeys = [record?.reasoningModelKey, record?.fastModelKey].filter((key): key is string => !!key);
  const modelOptions = buildModelOptions(
    aiConfig.providers ?? {},
    { Reasoning: aiConfig.models?.default ?? aiConfig.models?.main, Fast: aiConfig.models?.fast },
    modelsCatalog,
    savedModelKeys,
  );
  const providerOptions = Object.entries(aiConfig.providers ?? {})
    .filter(([, entry]) => typeof entry?.apiKey === "string" && entry.apiKey.trim().length > 0)
    .map(([provider]) => ({ label: modelsCatalog?.[provider]?.name ?? PROVIDER_LABELS[provider] ?? provider, value: provider }));
  const cliProviders = useCliProviders();
  const [runsOnChoice, setRunsOnChoice] = React.useState<"native" | "cli" | null>(null);
  // Native agents call an API-key model; a CLI agent's reasoning model key names its CLI provider instead.
  const runsOn = runsOnChoice ?? (cliProviders?.ids.has(reasoningModelKey.split(":")[0]) ? "cli" : "native");
  const isCliAgent = runsOn === "cli";
  const isValidCliKey = (value: string) => !!cliProviders?.enabled.some((provider) => provider.value === value.split(":")[0]) && value.includes(":");
  const isValidModelKey = (value: string) => {
    const separator = value.indexOf(":");
    return separator > 0 && providerOptions.some((provider) => provider.value === value.slice(0, separator)) &&
      !!value.slice(separator + 1).trim();
  };
  const toggle = (setter: React.Dispatch<React.SetStateAction<number[]>>, value: number) =>
    setter((current) => current.includes(value) ? current.filter((id) => id !== value) : [...current, value]);
  const addAll = (setter: React.Dispatch<React.SetStateAction<number[]>>, values: number[]) =>
    setter((current) => Array.from(new Set([...current, ...values])));

  const syncLinks = async (agentId: number, previous: Link[] | undefined, selected: number[], field: string,
    create: any, remove: any, update: any, extra: Record<string, unknown> | ((targetId: number) => Record<string, unknown>) = {}) => {
    const links = items(previous) as Link[];
    const oldIds = links.map((link) => (link as any)[field]?.id).filter(Boolean);
    for (const link of links) {
      if (!selected.includes((link as any)[field]?.id)) await remove(link.id).unwrap();
    }
    for (const targetId of selected) {
      const values = typeof extra === "function" ? extra(targetId) : extra;
      if (!oldIds.includes(targetId)) {
        await create({ agentRegistryId: agentId, [`${field}Id`]: targetId, ...values }).unwrap();
        continue;
      }
      const existing = links.find((link) => (link as any)[field]?.id === targetId);
      if (existing && Object.entries(values).some(([key, value]) => (existing as any)[key] !== value)) {
        await update({ id: existing.id, data: { agentRegistryId: agentId, [`${field}Id`]: targetId, ...values } }).unwrap();
      }
    }
  };

  const save = async (nextStatus?: "draft" | "active" | "disabled", versionDetails: { name?: string; description?: string } = {}): Promise<boolean> => {
    if (nextStatus === "active" && activationReadyAt && Date.now() < activationReadyAt) return false;
    if (creatingTag) return false;
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = "Name is required.";
    if (!title.trim()) next.title = "Title is required.";
    if (!module) next.module = "Module is required. Select a module before saving this agent.";
    if (!systemPrompt.trim()) next.systemPrompt = "Persona instructions are required.";
    if (isCliAgent ? !isValidCliKey(reasoningModelKey) : !isValidModelKey(reasoningModelKey)) {
      next.reasoningModelKey = isCliAgent ? "Choose a CLI provider that is turned on." : "Choose an enabled reasoning provider and model.";
    }
    if (!isCliAgent && !isValidModelKey(fastModelKey)) next.fastModelKey = "Choose an enabled fast provider and model.";
    for (const [key, label, max] of generationFields) {
      const value = generationSettings[key];
      if (value === null) continue;
      if (max === null ? !reasoningEfforts.includes(value as typeof reasoningEfforts[number])
        : typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > max) {
        next[key] = max === null ? "Choose a valid reasoning effort." : `${label} must be between 0 and ${max}.`;
      }
    }
    if (inputs.some((input) => !input.name.trim() || !input.dataType)) next.inputs = "Each input needs a name and data type.";
    if (new Set(inputs.map((input) => input.name.trim().toLowerCase())).size !== inputs.length) next.inputs = "Input names must be unique.";
    if (stepLimit < 1 || turnStepLimit < 1 || costLimit < 0) next.limits = "Step limits must be positive and cost limit cannot be negative.";
    if (deployment.minProcesses != null && deployment.maxProcesses != null && deployment.minProcesses > deployment.maxProcesses) next.deployment = "Minimum processes cannot exceed maximum processes.";
    const envNames = secretIds.map((id) => secretEnvVarNames[id] ?? "");
    if (envNames.some((value) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(value) || ["APP_ENCRYPTION_KEY", "DATABASE_URL", "AGENT_HUB_MANAGER_INTERNAL_TOKEN", "AGENT_HUB_BRIDGE_PROCESS_KEY"].includes(value)) || new Set(envNames).size !== envNames.length) {
      next.secrets = "Each linked secret needs a valid, unique environment variable name. Use the pencil icon to update it.";
    }
    setErrors(next);
    if (Object.keys(next).length) {
      setTab(next.secrets ? "secrets" : next.systemPrompt ? "persona" : next.limits && isAdmin ? "policies" : "basics");
      dispatch(showToast({ severity: "error", summary: "Missing information", detail: Object.values(next).join(" ") }));
      return false;
    }
    let normalizedInputs: Input[];
    try {
      normalizedInputs = inputs.map((input) => ({ ...input, name: input.name.trim(), description: input.description.trim(),
        defaultValue: input.defaultValue === "" || input.defaultValue == null ? null : parseDefaultValue(String(input.defaultValue), input.dataType) }));
    } catch (error) {
      next.inputs = error instanceof Error ? error.message : "Check the default input values.";
      setErrors(next);
      setTab("basics");
      return false;
    }
    const payload = {
      name: name.trim(), title: title.trim(), description: description.trim(), iconName,
      requiredInputs: JSON.stringify(normalizedInputs),
      // A CLI agent has no API-key models: no fast model, and no temperature or effort to set for one.
      reasoningModelKey, fastModelKey: isCliAgent ? "" : fastModelKey,
      ...(isCliAgent ? Object.fromEntries(generationFields.map(([field]) => [field, null])) : generationSettings), systemPrompt, stepLimit: Number(stepLimit),
      turnStepLimit: Number(turnStepLimit), costLimit: Number(costLimit), webhookUrl: webhookUrl.trim() || null,
      runner: deployment.runner ?? null, minProcesses: Number(deployment.minProcesses ?? 0),
      maxProcesses: deployment.maxProcesses ?? null, processCpu: deployment.processCpu ?? null,
      processMemory: deployment.processMemory ?? null,
      ...agentHubTagsPayload(tags),
      ...agentHubModulePayload(module),
      status: nextStatus === "active" ? record?.status ?? "draft" : nextStatus ?? "draft",
    };
    let newlyCreatedId: number | undefined;
    let scalarSaved = false;
    let activationAttempted = false;
    try {
      const result = record?.id ? await updateAgent({ id: record.id, data: payload }).unwrap() : await createAgent(payload).unwrap();
      scalarSaved = true;
      const savedId = Number(record?.id ?? recordFrom(result)?.id);
      if (!savedId) throw new Error("Agent saved, but its ID was not returned.");
      if (!record?.id) newlyCreatedId = savedId;
      await syncLinks(savedId, record?.agentSkills, skillIds, "agentSkillRegistry", createSkillLink, deleteSkillLink, updateSkillLink,
        (targetId) => ({ alwaysInclude: alwaysIncludeValues[targetId] ?? true }));
      await syncLinks(savedId, record?.agentTools, toolIds, "agentToolRegistry", createToolLink, deleteToolLink, updateToolLink,
        (targetId) => ({ requiresApproval: requiresApprovalValues[targetId] ?? false }));
      await syncLinks(savedId, record?.agentRoles, roleIds, "roleMetadata", createRoleLink, deleteRoleLink, undefined);
      await syncLinks(savedId, record?.agentSecrets, secretIds, "secret", createSecretLink, deleteSecretLink, updateSecretLink,
        (targetId) => ({ envVarName: secretEnvVarNames[targetId] ?? "" }));
      if (nextStatus === "active") {
        activationAttempted = true;
        await solidPost(`/agent-registry/${savedId}/activate`, versionDetails);
        // Activation bypasses the entity API, so mark the agent lists (the chat's agent switcher included) stale.
        dispatch(entityApi.util.invalidateTags([{ type: "agentRegistry", id: "LIST" }]));
      }
      if (!nextStatus || nextStatus === "draft") {
        const readyAt = Date.now() + ACTIVATION_WAIT_MS;
        sessionStorage.setItem(activationWaitKey(savedId), String(readyAt));
        setCountdownNow(Date.now());
        setActivationReadyAt(readyAt);
      } else {
        sessionStorage.removeItem(activationWaitKey(savedId));
        setActivationReadyAt(null);
      }
      dispatch(showToast({ severity: "success", summary: nextStatus === "active" ? "Agent activated" : nextStatus ? "Agent status updated" : "Saved", detail: nextStatus === "active" ? "A new config version was created and the agent was activated." : nextStatus ? `Agent moved to ${nextStatus}.` : "Agent and its associations saved." }));
      setAuditVersion((version) => version + 1);
      if (record?.id) refetch();
      else navigate(`/admin/core/solid-core/agent-registry/editor/${savedId}`, { replace: true });
      return true;
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: activationAttempted ? "Agent saved; activation failed" : scalarSaved ? "Agent saved; links incomplete" : "Save failed", detail: apiError(error) }));
      if (record?.id) refetch();
      else if (newlyCreatedId) navigate(`/admin/core/solid-core/agent-registry/editor/${newlyCreatedId}`, { replace: true });
      return false;
    }
  };

  const isBuiltin = Boolean(record?.isBuiltin ?? (record as any)?.is_builtin);

  const field = (label: string, value: string, setValue: (value: string) => void, key: string, required = false) =>
    <label className="agent-editor__field"><span>{label}{required && " *"}</span>
      <SolidInput value={value} aria-invalid={Boolean(errors[key])} onChange={(event) => { setValue(event.target.value); setErrors((current) => ({ ...current, [key]: "" })); }} />
      {errors[key] && <small className="agent-editor__error">{errors[key]}</small>}
    </label>;
  const linked = (ids: number[], catalog: Item[], fallback: Item[] = []) =>
    ids.map((id) => catalog.find((item) => item.id === id) ?? fallback.find((item) => item.id === id)).filter((item): item is Item => Boolean(item));
  const groups = roles.records.reduce((acc, role) => {
    const key = role.module?.displayName ?? "Default"; (acc[key] ??= []).push(role); return acc;
  }, {} as Record<string, Item[]>);
  const linkForTarget = (links: Link[] | undefined, fieldName: string, targetId: number) =>
    items(links).find((link) => (link as any)[fieldName]?.id === targetId);
  const beginSecretEnvVarEdit = (secret: Item) => {
    setPendingSecret(secret);
    setSecretEnvVarDraft(secretEnvVarNames[secret.id] ?? String(secret.key ?? secret.name ?? secret.displayName ?? ""));
    setSecretEnvVarError("");
  };
  const commitSecretEnvVar = () => {
    const value = secretEnvVarDraft.trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) {
      setSecretEnvVarError("Use a valid environment variable name (letters, numbers, and underscores; it cannot start with a number).");
      return;
    }
    if (["APP_ENCRYPTION_KEY", "DATABASE_URL", "AGENT_HUB_MANAGER_INTERNAL_TOKEN", "AGENT_HUB_BRIDGE_PROCESS_KEY"].includes(value)) {
      setSecretEnvVarError("This environment variable name is reserved by AgentHub.");
      return;
    }
    if (secretIds.some((id) => id !== pendingSecret?.id && secretEnvVarNames[id] === value)) {
      setSecretEnvVarError("Each linked secret must use a different environment variable name.");
      return;
    }
    if (pendingSecret) {
      setSecretEnvVarNames((current) => ({ ...current, [pendingSecret.id]: value }));
      setSecretIds((current) => current.includes(pendingSecret.id) ? current : [...current, pendingSecret.id]);
    }
    setPendingSecret(null);
    setSecretEnvVarError("");
  };
  const linkSetting = (label: string, checked: boolean, onChange: (checked: boolean) => void, hint: string, disabled = false) =>
    <label className="agent-editor__link-setting" title={hint}><input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} /><span><strong>{label}</strong><small>{hint}</small></span></label>;
  const agentStatus = record?.status ?? "draft";
  const activationRemainingMs = Math.max(0, (activationReadyAt ?? 0) - countdownNow);
  const activationRemainingSeconds = Math.ceil(activationRemainingMs / 1000);
  const activationWaiting = agentStatus === "draft" && activationRemainingSeconds > 0;
  const tabs = [
    { value: "basics", label: "Basics", content: <div className="agent-editor__stack">
      <div className="agent-editor__grid">{field("Name", name, setName, "name", true)}{field("Title", title, setTitle, "title", true)}
        {field("Description", description, setDescription, "description")}<div className="agent-editor__field"><span>Icon</span><SolidIconPicker value={iconName} onChange={setIconName} /></div>
        <AgentHubModuleField className="agent-editor__field" value={module} onChange={(value) => { setModule(value); setErrors((current) => ({ ...current, module: "" })); }} disabled={creating || updating || isLoading || isFetching || isError} clearable={false} required error={errors.module} />
      </div>
      <AgentHubTagsField value={tags} onChange={setTags} module={module} disabled={creating || updating || isLoading || isFetching || isError} onBusyChange={setCreatingTag} />
      <section className="agent-editor__section"><div className="agent-editor__section-head"><div><h2>Inputs</h2><p>Define the variables this agent can use. Mark inputs optional or provide a default value when people do not need to enter them.</p></div>
        {inputs.length > 0 && <SolidButton type="button" variant="secondary" onClick={() => setInputs((current) => [...current, { name: "", description: "", dataType: "string", defaultValue: null, optional: false }])}><Plus size={15} /> Add input</SolidButton>}
      </div>
      {!inputs.length ? <div className="agent-editor__empty">This agent has no inputs. <button type="button" onClick={() => setInputs([{ name: "", description: "", dataType: "string", defaultValue: null, optional: false }])}><Plus size={15} /> Add an input variable</button></div>
        : <div className="agent-editor__inputs">{inputs.map((input, index) => <div className="agent-editor__input-row" key={index}>
          <SolidInput aria-label={`Input ${index + 1} name`} placeholder="Variable name" value={input.name} onChange={(event) => setInputs((current) => current.map((item, i) => i === index ? { ...item, name: event.target.value } : item))} />
          <SolidInput aria-label={`Input ${index + 1} description`} placeholder="Description" value={input.description} onChange={(event) => setInputs((current) => current.map((item, i) => i === index ? { ...item, description: event.target.value } : item))} />
          <SolidInput aria-label={`Input ${index + 1} default value`} placeholder="Default value" value={formatDefaultValue(input.defaultValue)} onChange={(event) => setInputs((current) => current.map((item, i) => i === index ? { ...item, defaultValue: event.target.value } : item))} />
          <select aria-label={`Input ${index + 1} data type`} value={input.dataType} onChange={(event) => setInputs((current) => current.map((item, i) => i === index ? { ...item, dataType: event.target.value } : item))}>
            {["string", "number", "integer", "boolean", "date", "datetime", "object", "array"].map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
          <label className="agent-editor__input-optional"><input type="checkbox" checked={input.optional} onChange={(event) => setInputs((current) => current.map((item, i) => i === index ? { ...item, optional: event.target.checked } : item))} /> Optional</label>
          <button type="button" aria-label={`Remove input ${index + 1}`} onClick={() => setInputs((current) => current.filter((_, i) => i !== index))}><Trash2 size={17} /></button>
        </div>)}</div>}
      {errors.inputs && <small className="agent-editor__error">{errors.inputs}</small>}</section>
      <section className="agent-editor__section agent-editor__models"><h2>Models</h2><p>Choose a configured provider and model for each role. Select Other to enter a model ID manually.</p>
        <div className="agent-editor__field"><span>Runs on</span>
          <SolidSegmentedControl value={runsOn} options={[{ label: "Native (API key)", value: "native" }, { label: "CLI provider (ACP)", value: "cli" }]}
            onChange={(next: "native" | "cli") => { if (next === runsOn) return; setRunsOnChoice(next); setReasoningModelKey(""); setErrors((current) => ({ ...current, reasoningModelKey: "" })); }} />
          {isCliAgent && <small className="agent-editor__hint">New chats with this agent start on the chosen CLI. Users can switch to any other enabled provider in the chat, SolidX included: it then runs on the models chosen in LLM Engine Setup.</small>}
        </div>
        <div className="agent-editor__grid">
        {([["Reasoning model", reasoningModelKey, setReasoningModelKey, "reasoningModelKey"], ["Fast model", fastModelKey, setFastModelKey, "fastModelKey"]] as const).map(([label, value, setter, key]) =>
          isCliAgent && key === "fastModelKey"
            ? <div className="agent-editor__field" key={key}><span>{label}</span>
                <p className="agent-editor__hint">Not used on the CLI: it runs the whole chat. On SolidX the agent uses LLM Engine Setup's Fast model.</p></div>
            : <div className="agent-editor__field" key={key}><span>{label}</span>
            {isCliAgent
              ? <CliModelPicker value={value} providers={cliProviders?.enabled ?? []} onChange={setter} />
              : <ModelPicker value={value} options={modelOptions} providers={providerOptions} providerConfig={aiConfig.providers ?? {}} onChange={setter} />}
            {errors[key] && <small className="agent-editor__error">{errors[key]}</small>}
            {value && !isCliAgent && <div className="agent-editor__generation-settings">
              <p className="agent-editor__hint">Advanced settings · Leave blank for provider defaults.</p>
              {generationFields.filter(([field]) => field.endsWith(key === "reasoningModelKey" ? "ReasoningModel" : "FastModel")).map(([field, fieldLabel, max]) =>
                <label className="agent-editor__field" key={field}><span>{fieldLabel}</span>
                  {max === null ? <select aria-label={`${label} ${fieldLabel}`} value={generationSettings[field] ?? ""}
                    onChange={(event) => setGenerationSettings((current) => ({ ...current, [field]: event.target.value || null }))}>
                    <option value="">Provider default</option>
                    {reasoningEfforts.map((effort) => <option key={effort} value={effort}>{effort}</option>)}
                  </select> : <SolidInput aria-label={`${label} ${fieldLabel}`} type="number" min={0} max={max} step="any"
                    placeholder="Provider default" value={generationSettings[field] ?? ""}
                    onChange={(event) => setGenerationSettings((current) => ({ ...current, [field]: event.target.value === "" ? null : Number(event.target.value) }))} />}
                  {errors[field] && <small className="agent-editor__error">{errors[field]}</small>}
                </label>)}
            </div>}</div>)}
      </div>{settingsError ? <p className="agent-editor__hint">Settings could not be loaded. Try refreshing this page.</p>
        : !providerOptions.length && <p className="agent-editor__hint">No enabled providers are available. Check the AI settings and your permission to view encrypted settings.</p>}
        {isCliAgent && cliProviders && !cliProviders.enabled.length && <p className="agent-editor__hint">No CLI providers are turned on. Turn one on on the Agent Providers page.</p>}</section>
      <section className="agent-editor__section agent-editor__workflow" aria-labelledby="agent-lifecycle-title">
        <div className="agent-editor__section-head"><div><h2 id="agent-lifecycle-title">Agent lifecycle</h2><p>Track this agent through its available stages. Select a stage to update its status.</p></div><div className="agent-editor__workflow-meta">{record?.configVersion != null && <span className="agent-editor__config-version" aria-label={`Configuration version ${record.configVersion}`}>Config v{record.configVersion}</span>}<SolidWorkflowStatusPill label={agentStatus} /></div></div>
        <div className="agent-editor__workflow-stages" aria-label={`Current agent stage: ${agentStatus}`}>
          {([[
            "draft", "Draft", "Editable configuration; not available to users."],
            ["active", "Active", "Available to authorized users and the AgentHub runtime."],
            ["disabled", "Disabled", "Unavailable for new interactions."],
          ] as const).map(([value, label, description], index) => <React.Fragment key={value}>
            {index > 0 && <div className="agent-editor__workflow-connector" aria-hidden="true" />}
            <button type="button" className={`agent-editor__workflow-stage${agentStatus === value ? " is-current" : ""}`} aria-current={agentStatus === value ? "step" : undefined}
              aria-pressed={agentStatus === value} disabled={creating || updating || activating || agentStatus === value || (value === "active" && activationWaiting)} onClick={() => {
                if (value === "active") {
                  setIncludeVersionDetails(false);
                  setVersionName("");
                  setVersionDescription("");
                  setActivateDialogOpen(true);
                } else void save(value);
              }}>
              {value === "active" && activationWaiting ? <span className="agent-editor__activation-countdown" aria-label={`Active available in ${activationRemainingSeconds} seconds`}>
                <svg viewBox="0 0 36 36" aria-hidden="true"><circle className="agent-editor__activation-countdown-track" cx="18" cy="18" r="15" /><circle className="agent-editor__activation-countdown-progress" cx="18" cy="18" r="15" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - activationRemainingMs / ACTIVATION_WAIT_MS * 100} /></svg>
                <span>{activationRemainingSeconds}</span>
              </span> : <span className="agent-editor__workflow-stage-mark">{index + 1}</span>}
              <div className="agent-editor__workflow-stage-copy"><strong>{label}</strong><small>{description}</small><small className="agent-editor__workflow-stage-cta">{agentStatus === value ? "Current stage" : value === "active" && activationWaiting ? `Available in ${activationRemainingSeconds}s` : "Click to move to this stage"}</small></div>
              {agentStatus === value && <span className="agent-editor__workflow-current">Current</span>}
            </button>
          </React.Fragment>)}
        </div>
        <small className="agent-editor__workflow-save-hint">Changing stage saves the current form and its linked skills, tools, roles, and secrets.</small>
      </section>
      <AgentDeploymentPanel value={deployment} onChange={setDeployment} />
    </div> },
    { value: "persona", label: "System Prompt", content: <section className="agent-editor__section agent-editor__persona"><div className="agent-editor__section-head"><div><h2>System prompt *</h2><p>Describe the agent's role, behavior, and instructions in Markdown.</p></div>
      <div className="agent-editor__persona-actions"><button type="button" className="agent-editor__persona-preview-toggle" aria-pressed={previewSystemPrompt} aria-label={previewSystemPrompt ? "Edit system prompt" : "Preview system prompt"} title={previewSystemPrompt ? "Edit system prompt" : "Preview system prompt"} onClick={() => setPreviewSystemPrompt((current) => !current)}>
        {previewSystemPrompt ? <Pencil size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
      </button>{record?.id && <AgentPersonaHistory agentId={record.id} savedPrompt={record.systemPrompt ?? ""} refreshVersion={auditVersion} />}</div></div>
      {previewSystemPrompt ? <div className="agent-editor__persona-preview" role="region" aria-label="System prompt preview">{systemPrompt.trim() ? <SolidAgentMarkdown text={systemPrompt} /> : <p className="agent-editor__hint">Nothing to preview yet.</p>}</div>
        : <SolidCodeEditor value={systemPrompt} readOnly={isBuiltin} onChange={(value) => { setSystemPrompt(value ?? ""); setErrors((current) => ({ ...current, systemPrompt: "" })); }} language="markdown" wordWrap="on" fontSize={11} height="max(34rem, calc(100dvh - 18rem))" />}
      {errors.systemPrompt && <small className="agent-editor__error">{errors.systemPrompt}</small>}</section> },
    { value: "skills", label: "Skills", content: <LinkPicker label="Skills" description="Skills available to this agent." readOnly={isBuiltin} options={skills.records} selected={linked(skillIds, skills.records, items(record?.agentSkills).map((link) => link.agentSkillRegistry).filter(Boolean))}
      onRefresh={() => void skills.refetch()} onAddMany={(ids) => addAll(setSkillIds, ids)} onRemove={(id) => toggle(setSkillIds, id)} createUrl="/admin/core/solid-core/agent-skill-registry/editor/new"
      onView={(item) => setPreview({ item, kind: "skill" })} editUrlFor={(item) => `/admin/core/solid-core/agent-skill-registry/editor/${item.id}`}
      linkFor={(id) => linkForTarget(record?.agentSkills, "agentSkillRegistry", id)}
      view={resourceView} onViewChange={setResourceView} renderRow={(item) => <AgentResourceRowWidget rowData={item} />}
      render={(item) => <AgentResourceCardWidget {...({ rowData: item } as SolidKanbanCardWidgetProps)} />}
      renderSettings={(item) => <div className="agent-editor__link-settings">{linkSetting("Always include", alwaysIncludeValues[item.id] ?? true,
          (checked) => setAlwaysIncludeValues((current) => ({ ...current, [item.id]: checked })), "Add the full skill to the agent prompt. Turn off to load it on demand.", isBuiltin)}</div>} /> },
    { value: "tools", label: "Tools", content: <LinkPicker label="Tools" description="Tools available to this agent." readOnly={isBuiltin} options={tools.records} selected={linked(toolIds, tools.records, items(record?.agentTools).map((link) => link.agentToolRegistry).filter(Boolean))}
      onRefresh={() => void tools.refetch()} onAddMany={(ids) => addAll(setToolIds, ids)} onRemove={(id) => toggle(setToolIds, id)} createUrl="/admin/core/solid-core/agent-tool-registry/editor/new"
      onView={(item) => setPreview({ item, kind: "tool" })} editUrlFor={(item) => `/admin/core/solid-core/agent-tool-registry/editor/${item.id}`}
      linkFor={(id) => linkForTarget(record?.agentTools, "agentToolRegistry", id)}
      view={resourceView} onViewChange={setResourceView} renderRow={(item) => <AgentResourceRowWidget rowData={item} />}
      render={(item) => <AgentResourceCardWidget {...({ rowData: item } as SolidKanbanCardWidgetProps)} />}
      renderSettings={(item) => <div className="agent-editor__link-settings">{linkSetting("Require approval", requiresApprovalValues[item.id] ?? false,
          (checked) => setRequiresApprovalValues((current) => ({ ...current, [item.id]: checked })), "Pause before running this tool until a user approves it.")}</div>} /> },
    { value: "policies", label: "Policies", content: <div className="agent-editor__stack"><section className="agent-editor__section"><h2>Roles</h2><p>Grant the agent the roles it may use.</p>
      {Object.entries(groups).map(([groupName, groupRoles]) => <fieldset className="agent-editor__role-group" key={groupName}><legend>{groupName}</legend>
        {(groupRoles ?? []).map((role) => <label key={role.id}><input type="checkbox" checked={roleIds.includes(role.id)} onChange={() => toggle(setRoleIds, role.id)} /> {role.name}</label>)}
      </fieldset>)}{!roles.records.length && <div className="agent-editor__empty">No roles available.</div>}</section>
      <section className="agent-editor__section"><h2>Execution limits</h2><div className="agent-editor__grid">
        {[["Step limit", stepLimit, setStepLimit], ["Turn step limit", turnStepLimit, setTurnStepLimit], ["Cost limit", costLimit, setCostLimit]].map(([label, value, setter]) =>
          <label className="agent-editor__field" key={label as string}><span>{label as string}</span><input type="number" min={label === "Cost limit" ? 0 : 1} step={label === "Cost limit" ? 0.01 : 1} value={value as number} onChange={(event) => (setter as (value: number) => void)(Number(event.target.value))} />{label === "Cost limit" && <small className="agent-editor__hint">Cost is an estimate and is not guaranteed to be correct.</small>}</label>)}
      </div>{errors.limits && <small className="agent-editor__error">{errors.limits}</small>}</section>
      <section className="agent-editor__section"><h2>Session completion webhook</h2><p>AgentHub sends signed session summary events to this URL when a session finishes.</p>
        <label className="agent-editor__field"><span>Webhook URL</span><input type="url" value={webhookUrl} placeholder="https://your-service.example/api/webhooks/agenthub/session-finished" onChange={(event) => setWebhookUrl(event.target.value)} /></label>
      </section></div> },
    { value: "secrets", label: "Secrets", content: <LinkPicker label="Secrets" description="Grant access to existing secrets. Secret values are never shown here." options={secrets.records} selected={linked(secretIds, secrets.records, items(record?.agentSecrets).map((link) => link.secret).filter(Boolean))}
      onRefresh={() => void secrets.refetch()}
      onAddMany={(ids) => { ids.forEach((secretId) => { const secret = secrets.records.find((item) => item.id === secretId); if (secret) { setSecretIds((current) => Array.from(new Set([...current, secretId]))); setSecretEnvVarNames((current) => ({ ...current, [secretId]: String(secret.key ?? secret.name ?? secret.displayName ?? "") })); } }); }}
      createUrl="/admin/core/solid-core/secret/form/new" onRemove={(id) => toggle(setSecretIds, id)}
      compact
      renderSettings={() => errors.secrets ? <small className="agent-editor__error">{errors.secrets}</small> : null}
      render={(item) => <div className="agent-editor__secret"><strong title={item.displayName ?? item.name ?? item.key}>{item.displayName ?? item.name ?? item.key}</strong>
        <button type="button" aria-label={`Edit environment variable name for ${item.displayName ?? item.key}`} onClick={() => beginSecretEnvVarEdit(item)}><Pencil size={16} /></button></div>} /> },
    ...(record?.id ? [{ value: "processes", label: "Processes", content: <AgentProcessesPanel key={cleanupVersion} agentId={record.id} agentLabel={record.name ?? record.title} /> }] : []),
    ...((record?.id ? [
      ["jobs", "Jobs", jobs.currentData?.records],
    ] : []) as [string, string, Item[]][]).map(([value, label, related]) => ({ value, label, content: <section className="agent-editor__section"><h2>{label}</h2>
      {jobs.isLoading || jobs.isFetching ? <div className="agent-editor__empty">Loading jobs…</div>
        : jobs.isError ? <div className="agent-editor__empty">Jobs could not be loaded.</div>
        : items(related).length ? <div className="agent-editor__related">{items(related).map((item) => <article key={item.id}><strong>{item.name ?? item.title ?? `#${item.id}`}</strong><span>{item.status ?? ""}</span></article>)}</div>
        : <div className="agent-editor__empty">No {label.toLowerCase()} for this agent yet.</div>}</section> })),
    ...(record?.id ? [{ value: "sessions", label: "Sessions", content: <AgentSessionsPanel key={cleanupVersion} agentId={record.id} agentLabel={record.name ?? record.title} /> }] : []),
    ...(record?.id ? [{ value: "config-versions", label: "Version History", content: <AgentConfigVersionsPanel agentId={record.id} active={tab === "config-versions"} /> }] : []),
    ...(record?.id ? [{ value: "embedding", label: "Embedding", content: <AgentEmbeddingPanel agentId={record.id}
      fields={parseInputs(record.requiredInputs)} active={record.status === "active"}
      hubUrl={String(getSettingsMap(settings).solidxAgentHubBackendUrl ?? "")} /> }] : []),
  ];
  const visibleTabs = isAdmin ? tabs : tabs.filter(({ value }) => !["policies", "processes", "jobs", "sessions", "embedding"].includes(value));
  const content = <SolidTabGroup tabs={visibleTabs} value={tab} onValueChange={setTab} className="agent-editor__tabs" listClassName="agent-editor__tab-list" panelClassName="agent-editor__tab-panel" />;
  return <main className="agent-editor"><header className="agent-editor__header"><div className="agent-editor__heading-with-refresh"><h1>{record?.id ? "Edit Agent" : "Create Agent"}</h1>{isBuiltin && <span className="agent-editor__config-version">Built-in</span>}{record?.id && <button type="button" className={`agent-editor__refresh${isFetching ? " is-loading" : ""}`} aria-label="Refresh agent" title="Refresh agent" disabled={isFetching || updating} onClick={requestRefresh}><RefreshCw size={14} /></button>}</div><div className="agent-editor__actions">
    <SolidButton variant="secondary" leftIcon={<ArrowLeft size={16} />} onClick={() => navigate(-1)}>Back</SolidButton>
    {record?.id && <SolidButton variant="secondary" leftIcon={<FlaskConical size={16} />} onClick={openAgentTest}>Test Agent</SolidButton>}
    {record?.id && isAdmin && <SolidButton variant="secondary" leftIcon={<Trash2 size={16} />} onClick={() => setOldDataDialogOpen(true)}>Delete Old Data</SolidButton>}
    <SolidButton loading={creating || updating} disabled={creatingTag || isLoading || isFetching || isError || (id !== "new" && !record?.id)} onClick={() => void save()}>Save Agent</SolidButton>
  </div></header>
    {preview && <ResourcePreviewDialog item={preview.item} kind={preview.kind} onClose={() => setPreview(null)} />}
    {record?.id && isAdmin && <AgentOldDataCleanupDialog agentId={record.id} open={oldDataDialogOpen}
      onOpenChange={setOldDataDialogOpen} onDeleted={() => {
        setCleanupVersion((version) => version + 1);
        void agentResult.refetch();
        if (tab === "jobs") void jobs.refetch();
      }} />}
    <SolidDialog open={confirmRefresh} onOpenChange={setConfirmRefresh} header="Discard unsaved changes?" style={{ width: "min(28rem, 94vw)" }}
      footer={<><SolidButton type="button" variant="secondary" onClick={() => setConfirmRefresh(false)}>Cancel</SolidButton><SolidButton type="button" disabled={isFetching} onClick={() => { setConfirmRefresh(false); void refetch(); }}>Refresh and discard</SolidButton></>}>
      <SolidDialogBody><p>You have unsaved changes. Refreshing will discard them and load the latest agent content.</p></SolidDialogBody>
    </SolidDialog>
    <SolidDialog open={activateDialogOpen} onOpenChange={(open) => { if (!activating) setActivateDialogOpen(open); }} header="Activate agent with a new config version?" style={{ width: "min(34rem, 94vw)" }}
      footer={<><SolidButton type="button" variant="secondary" disabled={activating} onClick={() => setActivateDialogOpen(false)}>Cancel</SolidButton><SolidButton type="button" loading={activating || creating || updating} disabled={creatingTag || creating || updating || activating || activationWaiting} onClick={async () => {
        setActivating(true);
        const saved = await save("active", includeVersionDetails ? { name: versionName.trim(), description: versionDescription.trim() } : {});
        setActivating(false);
        if (saved) setActivateDialogOpen(false);
      }}>Create version and activate</SolidButton></>}>
      <SolidDialogBody><div className="agent-editor__activation-dialog">
        <div className="agent-editor__activation-intro">
          <span className="agent-editor__activation-icon"><GitBranch size={18} /></span>
          <div><strong>A new config version will be created</strong><p>Activating saves this agent as the next version and makes it available to users.</p></div>
        </div>
        <label className={`agent-editor__version-details-toggle${includeVersionDetails ? " is-selected" : ""}`}>
          <input type="checkbox" checked={includeVersionDetails} onChange={(event) => setIncludeVersionDetails(event.target.checked)} />
          <span className="agent-editor__version-details-copy"><strong>Add a name and description</strong><small>Optional details help identify this version later.</small></span>
        </label>
        {includeVersionDetails && <div className="agent-editor__version-details-fields">
          <label className="agent-editor__field"><span>Version name <small>Optional</small></span><SolidInput autoFocus placeholder="e.g. Updated support workflow" value={versionName} onChange={(event) => setVersionName(event.target.value)} /><small className="agent-editor__hint">A _yyyymmdd_hhmm date and time suffix is always added to the name.</small></label>
          <label className="agent-editor__field"><span>Description <small>Optional</small></span><textarea placeholder="What changed in this version?" value={versionDescription} rows={3} onChange={(event) => setVersionDescription(event.target.value)} /></label>
        </div>}
      </div></SolidDialogBody>
    </SolidDialog>
    {isLoading ? <div className="agent-editor__empty">Loading agent…</div> : isError || (id !== "new" && !record?.id) ?
    <div className="agent-editor__empty">This agent could not be loaded.</div> : record?.id ?
    <AgentRegistryAuditPanel modelSingularName="agentRegistry" recordId={record.id} refreshVersion={auditVersion} modelUserKey={record.name}>{content}</AgentRegistryAuditPanel> : content}
    <SolidDialog open={Boolean(pendingSecret)} onOpenChange={(open) => { if (!open) { setPendingSecret(null); setSecretEnvVarError(""); } }}
      header="Set secret environment variable" style={{ width: "min(34rem, 94vw)" }}
      footer={<div className="agent-editor__secret-dialog-actions"><SolidButton type="button" variant="secondary" onClick={() => { setPendingSecret(null); setSecretEnvVarError(""); }}>Cancel</SolidButton>
        <SolidButton type="button" onClick={commitSecretEnvVar}>Use secret</SolidButton></div>}>
      <SolidDialogBody className="agent-editor__secret-dialog-body"><div className="agent-editor__secret-dialog"><p>Choose the environment variable name AgentHub will set for <strong>{pendingSecret?.displayName ?? pendingSecret?.name ?? pendingSecret?.key}</strong>. The default is the secret name.</p>
        <label className="agent-editor__field"><span>Environment variable name</span><SolidInput autoFocus value={secretEnvVarDraft} aria-invalid={Boolean(secretEnvVarError)} onChange={(event) => { setSecretEnvVarDraft(event.target.value); setSecretEnvVarError(""); }} />
          {secretEnvVarError && <small className="agent-editor__error">{secretEnvVarError}</small>}</label></div></SolidDialogBody>
    </SolidDialog>
    {record?.id && <SolidDialog
      open={testAgentOpen}
      dismissible={false}
      onOpenChange={(open) => {
        setTestAgentOpen(open);
        writeTestAgentPrefs(record.id, { open });
      }}
      onHide={() => {
        setTestAgentOpen(false);
        writeTestAgentPrefs(record.id, { open: false });
      }}
      showHeader={false}
      overlayClassName="agent-editor__test-dialog-overlay"
      ariaLabel={`Test ${record.name ?? "SolidX Agent"}`}
      className="agent-editor__test-dialog"
      style={testAgentWindowMode === "maximized"
        ? { position: "fixed", inset: 16, width: "auto", maxWidth: "none", height: "auto", maxHeight: "none", transform: "none", borderRadius: 14, padding: 0, display: "flex", flexDirection: "column", overflow: "hidden" }
        : { position: "fixed", top: 16, right: 16, bottom: 16, left: "auto", width: "min(28rem, calc(100vw - 32px))", maxWidth: "none", height: "auto", maxHeight: "none", transform: "none", borderRadius: 14, padding: 0, display: "flex", flexDirection: "column", overflow: "hidden" }}
    >
      <div className="agent-editor__test-dialog-body">
        <SolidAgentEmbedded agentRuntime="agentHub" agentId={record.id} agentVersion={record.configVersion} title={record.name ?? "SolidX Agent"} requiredInputs={parseInputs(record.requiredInputs)} height="100%" className="agent-editor__test-chat"
          windowControls={{
            mode: testAgentWindowMode,
            onDock: () => { setTestAgentWindowMode("docked"); writeTestAgentPrefs(record.id, { mode: "docked" }); },
            onMaximize: () => { setTestAgentWindowMode("maximized"); writeTestAgentPrefs(record.id, { mode: "maximized" }); },
            onRestore: () => { setTestAgentWindowMode("docked"); writeTestAgentPrefs(record.id, { mode: "docked" }); },
            onClose: () => { setTestAgentOpen(false); writeTestAgentPrefs(record.id, { open: false }); },
          }} />
      </div>
    </SolidDialog>}
  </main>;
}
