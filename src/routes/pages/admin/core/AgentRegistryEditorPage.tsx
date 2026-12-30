import React from "react";
import {
  Activity, Archive, BookOpen, Brain, Check, ChevronLeft, Cpu, Database, Ellipsis, FileText, FlaskConical, Gauge, GitBranch, Hammer, History, KeyRound, ListChecks, MessagesSquare, Pencil, Radio, RefreshCw, Rocket, Server, Settings, SlidersHorizontal, TextCursorInput, Trash2, TriangleAlert, Users, Wrench, Zap,
} from "lucide-react";
import { useDispatch } from "react-redux";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { createSolidEntityApi } from "../../../../redux/api/solidEntityApi";
import { solidDelete, solidGet, solidPatch, solidPost, solidPut } from "../../../../http/solidHttp";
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
import { AccessPanel, AddItemsDialog, ChannelsPanel, EditorField, EditorSwitch, GroupProblemNotices, InputsPanel, InstructionsPanel, itemLabel, KnowledgePanel, MemoryPanel, ResourcePanel, resourceTypeLabel, SecretsPanel, SectionHead } from "./agent-hub/AgentEditorParts";
import { BackLink, CardHead, EditorModal, EditorSelect, EditorTabs, EmptyState, InfoTip, RemovableIcon, SkeletonRows, Spinner, useLeaveGuard } from "./agent-hub/EditorKit";
import { displayNameOf } from "./agent-hub/displayName";
import { AgentSessionsTable } from "./agent-hub/AgentSessionsTable";
import { AgentTestDock } from "./agent-hub/AgentTestDock";
import { AGENT_HUB_PATH, agentStatusPresentation, assignableRoles, isAdminRole } from "./agent-hub/agentHubData";
import { ToolGroupConfigurationDialog } from "./agent-hub/ToolGroupConfigurationDialog";
import { LinkedSecretsNote } from "./agent-hub/agentSecretLinks";
import { agentGroupProblems, envVarNameFor, groupSecretsToLink, isPlannedTool, SECRETS_LIST_PATH, toolGroupPicker, toolProposalPath, toolStatusPresentation, type ToolGroupRecord, type ToolGroupWithTools } from "./agent-hub/toolsHubData";
import { AgentProcessesPanel } from "../../../../components/core/extension/solid-core/agentToolRegistry/AgentProcessesPanel";
import { useModelsDevCatalog } from "../../../../hooks/useModelsDevModels";
import { isOtherProvider } from "../../../../components/common/SolidSettings/LlmSettings/AiModelConfigTab";
import { PROVIDER_LABELS, buildModelOptions, type AiModelConfig, type AiProviderConfig, type ProviderModelOption } from "./agentModelOptions";
import { listProviders, providerModels } from "./agent-providers/providersApi";
import { SolidAutocomplete, SolidButton, SolidCodeEditor, SolidDialog, SolidDialogBody, SolidDropdownMenu, SolidDropdownMenuContent, SolidDropdownMenuItem, SolidDropdownMenuSeparator, SolidDropdownMenuTrigger, SolidIconPicker, SolidInput, SolidSegmentedControl } from "../../../../components/shad-cn-ui";
import { SolidMaterialSymbol } from "../../../../components/common/SolidMaterialSymbol";
import { SolidAgentMarkdown } from "../../../../components/core/solid-agent/SolidAgentMarkdown";
import { AgentEmbeddingPanel } from "../../../../components/core/solid-agent/embed/AgentEmbeddingPanel";
import { FRESH, useOpening } from "./agent-hub/freshOnOpen";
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

function ModelPicker({ value, options, providers, providerConfig, invalid, onChange }: {
  value: string;
  options: ProviderModelOption[];
  providers: { label: string; value: string }[];
  providerConfig: Record<string, AiProviderConfig>;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  const separator = value.indexOf(":");
  const provider = separator < 0 ? "" : value.slice(0, separator);
  const model = separator < 0 ? "" : value.slice(separator + 1);
  const availableModels = options.filter((option) => option.provider === provider);
  const providerInvalid = invalid && !providers.some((option) => option.value === provider);
  const modelInvalid = invalid && (!model || !providerInvalid);
  const [otherSelected, setOtherSelected] = React.useState(false);
  const showOther = !!provider && (otherSelected || (!!model && !availableModels.some((option) => option.model === model)));

  return <div className="agent-editor__stack">
    <div className={`agent-editor__field${providerInvalid ? " is-invalid" : ""}`}><span>Provider *</span>
      <SearchableSelect value={provider} options={providers} placeholder="Select provider"
        onChange={(next) => { setOtherSelected(false); onChange(`${next}:`); }} />
      {providerConfig[provider]?.type === "bedrock" && providerConfig[provider]?.region &&
        <small><em>Region: {providerConfig[provider].region}</em></small>}
    </div>
    <div className={`agent-editor__field${modelInvalid ? " is-invalid" : ""}`}><span>Model *</span>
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
function CliModelPicker({ value, providers, invalid, onChange }: { value: string; providers: Option[]; invalid: boolean; onChange: (value: string) => void }) {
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
    <div className={`agent-editor__field${invalid ? " is-invalid" : ""}`}><span>CLI provider *</span>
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
const toolGroupApi = createSolidEntityApi("agentToolGroup");
const roleApi = createSolidEntityApi("roleMetadata");
const secretApi = createSolidEntityApi("secret");
const agentSkillApi = createSolidEntityApi("agentSkill");
const agentToolApi = createSolidEntityApi("agentTool");
const agentRoleApi = createSolidEntityApi("agentRole");
const agentSecretApi = createSolidEntityApi("agentSecret");
const jobApi = createSolidEntityApi("agentJob");

const skillFields = ["id", "name", "displayName", "iconName", "description", "type"];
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

function apiError(error: any): string {
  const value = error?.data?.data?.message ?? error?.data?.message ?? error?.message;
  return Array.isArray(value) ? value.join("; ") : typeof value === "string" ? value : "The save failed.";
}

function useCatalog(api: typeof skillApi, query = "offset=0&limit=1000") {
  const { data, isLoading, refetch } = api.useGetSolidEntitiesQuery(query, FRESH);
  return { records: items(data?.records) as Item[], isLoading, refetch };
}

function ResourcePreviewDialog({ item, kind, onClose }: { item: Item; kind: "skill" | "tool"; onClose: () => void }) {
  const api = kind === "skill" ? skillApi : toolApi;
  const field = kind === "skill" ? "body" : "sourceCode";
  const { currentData, isFetching, isError, refetch } = api.useGetSolidEntityByIdQuery(
    { id: item.id, qs: fieldsQuery(["id", field]) }, { refetchOnMountOrArgChange: true });
  const record = recordFrom(currentData);
  const content = record?.[field] ?? "";

  return <SolidDialog open onOpenChange={(open) => { if (!open) onClose(); }} header={displayNameOf(item) || `View ${kind}`}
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

const TOOL_EDITOR_PATH = "/admin/core/solid-core/agent-tool-registry/editor";
const SKILL_EDITOR_PATH = "/admin/core/solid-core/agent-skill-registry/editor";

const LEGACY_EDITOR_TABS: Record<string, string> = {
  basics: "settings.general", persona: "build.instructions", skills: "build.skills", tools: "build.tools",
  policies: "settings.access", secrets: "settings.secrets", processes: "sessions.processes", jobs: "sessions.jobs",
  sessions: "sessions.sessions", "config-versions": "versions.history", embedding: "channels.embedding",
};

/** Editor tab from the URL: new "area.section" ids, or the ids the editor used before the builder layout. */
function initialEditorTab(value: string | null): string {
  if (!value) return "build.instructions";
  return LEGACY_EDITOR_TABS[value] ?? (/^[a-z]+(\.[a-z]+)?$/.test(value) ? value : "build.instructions");
}

export function AgentRegistryEditorPage() {
  const { id = "new" } = useParams<{ id: string }>();
  const { data: session } = useSession();
  const isAdmin = hasAnyRole(session?.user?.roles, ["Admin"]);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const agentResult = entityApi.useGetSolidEntityByIdQuery({ id, qs: detailQuery }, { skip: id === "new", ...FRESH });
  const skillLinks = entityApi.useGetSolidEntitiesQuery(
    resourceLinksQuery(id, "agentSkills", "agentSkillRegistry", "alwaysInclude", skillFields), { skip: id === "new", ...FRESH });
  const toolLinks = entityApi.useGetSolidEntitiesQuery(
    resourceLinksQuery(id, "agentTools", "agentToolRegistry", "requiresApproval", toolFields), { skip: id === "new", ...FRESH });
  const isOpening = useOpening(id, [agentResult, skillLinks, toolLinks]);
  const isLoading = id !== "new" && isOpening;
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
  const { data: settings, isError: settingsError, isLoading: loadingSettings } = useGetSolidSettingsQuery(undefined);
  const skills = useCatalog(skillApi, `offset=0&limit=1000&populate[0]=tags&${fieldsQuery(skillFields)}`);
  const tools = useCatalog(toolApi, `offset=0&limit=1000&populate[0]=tags&${fieldsQuery(toolFields)}`);
  // No `fields`: the API leaves out populated relations when a query also picks fields.
  const toolGroups = toolGroupApi.useGetSolidEntitiesQuery("offset=0&limit=1000&populate[0]=tools", FRESH);
  const roles = useCatalog(roleApi, "offset=0&limit=1000&populate[0]=module");
  const secrets = useCatalog(secretApi, "offset=0&limit=1000&fields[0]=id&fields[1]=key&fields[2]=displayName&fields[3]=description&fields[4]=status");
  const [createAgent] = entityApi.useCreateSolidEntityMutation();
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
  const [tab, setTab] = React.useState(() => initialEditorTab(searchParams.get("tab")));
  const [oldDataDialogOpen, setOldDataDialogOpen] = React.useState(false);
  const [cleanupVersion, setCleanupVersion] = React.useState(0);
  const jobs = jobApi.useGetSolidEntitiesQuery(
    `offset=0&limit=1000&filters[agent][id][$eq]=${encodeURIComponent(id)}&${fieldsQuery(["id", "status"])}`,
    { skip: id === "new" || tab !== "sessions.jobs", ...FRESH });
  const refetch = () => {
    void agentResult.refetch(); void skillLinks.refetch(); void toolLinks.refetch();
    if (tab === "sessions.jobs") void jobs.refetch();
  };

  const TEST_AGENT_PREFS_KEY = "solid-agent.test-dialog";
  const readTestAgentPrefs = (agentId?: string | number): { open: boolean; mode: "docked" | "maximized" } => {
    try {
      const raw = localStorage.getItem(`${TEST_AGENT_PREFS_KEY}.${agentId ?? "global"}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          open: parsed.open !== false && window.innerWidth >= 1200,
          mode: parsed.mode === "maximized" ? "maximized" : "docked",
        };
      }
    } catch {
      // ignore
    }
    // Beside the editor by default; on smaller screens it would cover the editor, so it opens on request.
    return { open: window.innerWidth >= 1280, mode: "docked" };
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
  // Null follows the saved agent; set once the person picks where the agent runs.
  const [runsOnChoice, setRunsOnChoice] = React.useState<"native" | "cli" | null>(null);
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
  /** Secrets that came along with tools added since the last save. */
  const [autoLinkedSecretIds, setAutoLinkedSecretIds] = React.useState<number[]>([]);
  const [secretEnvVarNames, setSecretEnvVarNames] = React.useState<Record<number, string>>({});
  const [configuringGroup, setConfiguringGroup] = React.useState<ToolGroupRecord | null>(null);
  const [adding, setAdding] = React.useState<"tools" | "skills" | "roles" | "secrets" | null>(null);
  const [auditOpen, setAuditOpen] = React.useState(false);
  const [webChatOpen, setWebChatOpen] = React.useState(false);
  const [pendingSecret, setPendingSecret] = React.useState<Item | null>(null);
  const [secretEnvVarDraft, setSecretEnvVarDraft] = React.useState("");
  const [secretEnvVarError, setSecretEnvVarError] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [auditVersion, setAuditVersion] = React.useState(0);
  const [activateDialogOpen, setActivateDialogOpen] = React.useState(false);
  const [includeVersionDetails, setIncludeVersionDetails] = React.useState(false);
  const [versionName, setVersionName] = React.useState("");
  const [versionDescription, setVersionDescription] = React.useState("");
  const [activating, setActivating] = React.useState(false);
  const [activationReadyAt, setActivationReadyAt] = React.useState<number | null>(() => id === "new" ? null : savedActivationReadyAt(id));
  const [countdownNow, setCountdownNow] = React.useState(Date.now());
  const baseline = React.useRef("");
  // Reloads the form from the saved agent even when a refetch returns identical data.
  const [resetKey, setResetKey] = React.useState(0);
  // One question at a time: archive, move to draft, and anything that would drop unsaved changes.
  const [question, setQuestion] = React.useState<{ title: string; text: string; action: string; keep?: string; run: () => void } | null>(null);
  // Covers the whole save, links included, so a second click cannot start another one.
  const [saving, setSaving] = React.useState(false);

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

  // Fills the form from the saved agent, but only once a save is done and all three requests have answered. Until then
  // they hold a mix of old and new, for example the tools as they were before the save.
  const loaded = React.useRef<{ response: unknown; resetKey: number } | null>(null);
  React.useEffect(() => {
    if (!record || saving || isFetching) return;
    if (loaded.current?.response === response && loaded.current?.resetKey === resetKey) return;
    loaded.current = { response, resetKey };
    baseline.current = JSON.stringify(agentFormFromRecord(record));
    setName(record.name ?? ""); setTitle(record.title ?? ""); setDescription(record.description ?? "");
    setIconName(record.iconName ?? ""); setInputs(parseInputs(record.requiredInputs));
    setReasoningModelKey(record.reasoningModelKey ?? ""); setFastModelKey(record.fastModelKey ?? ""); setRunsOnChoice(null);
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
    setAutoLinkedSecretIds([]);
    setSecretIds(items(record.agentSecrets).map((link) => link.secret?.id).filter(Boolean));
    setAlwaysIncludeValues(Object.fromEntries(items(record.agentSkills).map((link) => [link.agentSkillRegistry?.id, link.alwaysInclude !== false]).filter(([key]) => key)));
    setRequiresApprovalValues(Object.fromEntries(items(record.agentTools).map((link) => [link.agentToolRegistry?.id, link.requiresApproval === true]).filter(([key]) => key)));
    setSecretEnvVarNames(Object.fromEntries(items(record.agentSecrets).map((link) => [link.secret?.id, link.envVarName ?? link.secret?.key ?? link.secret?.name ?? ""]).filter(([key]) => key)));
  }, [record?.id, response, resetKey, saving, isFetching]);

  const adminRoleId = roles.records.find(isAdminRole)?.id;
  React.useEffect(() => {
    if (id === "new" && adminRoleId) setRoleIds((current) => current.includes(adminRoleId) ? current : [adminRoleId, ...current]);
  }, [id, adminRoleId]);

  React.useEffect(() => {
    if (!record?.id) return;
    const prefs = readTestAgentPrefs(record.id);
    setTestAgentOpen(prefs.open);
    setTestAgentWindowMode(prefs.mode);
  }, [record?.id]);

  // Once opened, the chat stays mounted while hidden, so a running turn survives a tab change.
  const testMounted = React.useRef(false);
  if (testAgentOpen) testMounted.current = true;
  const isDirty = Boolean(record?.id) && currentForm() !== baseline.current;
  const discardChanges = () => { setErrors({}); setResetKey((key) => key + 1); };
  // A new agent has nothing saved to compare with, so anything typed or linked counts.
  const hasUnsavedWork = record?.id ? isDirty : Boolean(title.trim() || name.trim() || description.trim() || systemPrompt.trim() || inputs.length || toolIds.length || skillIds.length);
  const askToDiscard = (action: string, run: () => void) => setQuestion({ title: "Discard unsaved changes?", text: "Your changes since the last save are lost.", action, keep: "Keep editing", run });
  const requestRefresh = () => isDirty ? askToDiscard("Discard and refresh", () => { void refetch(); discardChanges(); }) : void refetch();
  const requestBack = () => hasUnsavedWork ? askToDiscard("Discard and leave", () => navigate(AGENT_HUB_PATH)) : navigate(AGENT_HUB_PATH);

  useLeaveGuard(hasUnsavedWork, (leave) => askToDiscard("Discard and leave", leave));
  const openAgentTest = () => {
    setTestAgentWindowMode("docked");
    setTestAgentOpen(true);
    setAuditOpen(false);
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

  const openTab = (value: string) => { setTab(value); setWebChatOpen(false); };
  const startActivationWait = (agentId: number) => {
    const readyAt = Date.now() + ACTIVATION_WAIT_MS;
    sessionStorage.setItem(activationWaitKey(agentId), String(readyAt));
    setCountdownNow(Date.now());
    setActivationReadyAt(readyAt);
  };

  // Opens the section with the first problem and puts the cursor on it.
  const showProblem = (section: string) => {
    openTab(section);
    window.setTimeout(() => {
      const field = document.querySelector<HTMLElement>('.agent-ed__body [aria-invalid="true"], .agent-ed__body .is-invalid textarea, .agent-ed__body [role="alert"]');
      field?.scrollIntoView({ block: "center" });
      field?.focus({ preventScroll: true });
    }, 60);
  };

  /** Checks the form and returns the inputs ready to send, or null after showing what to fix. */
  const validate = (): Input[] | null => {
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = "Name is required.";
    if (!title.trim()) next.title = "Title is required.";
    if (!module) next.module = "Module is required. Select a module before saving this agent.";
    if (!systemPrompt.trim()) next.systemPrompt = "Instructions are required.";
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
      showProblem(next.systemPrompt ? "build.instructions" : next.name || next.title || next.module ? "settings.general"
        : next.reasoningModelKey || next.fastModelKey || generationFields.some(([key]) => next[key]) ? "build.model"
        : next.inputs ? "build.inputs" : next.secrets ? "settings.secrets" : next.limits && isAdmin ? "settings.limits"
        : next.deployment ? "settings.deployment" : "settings.general");
      dispatch(showToast({ severity: "error", summary: "Some fields need attention", detail: Object.values(next).join(" ") }));
      return null;
    }
    try {
      return inputs.map((input) => ({ ...input, name: input.name.trim(), description: input.description.trim(),
        defaultValue: input.defaultValue === "" || input.defaultValue == null ? null : parseDefaultValue(String(input.defaultValue), input.dataType) }));
    } catch (error) {
      next.inputs = error instanceof Error ? error.message : "Check the default input values.";
      setErrors(next);
      showProblem("build.inputs");
      return null;
    }
  };

  const save = async (nextStatus?: "draft" | "active", versionDetails: { name?: string; description?: string } = {}): Promise<boolean> => {
    if (saving || creatingTag || (nextStatus === "active" && activationReadyAt && Date.now() < activationReadyAt)) return false;
    const normalizedInputs = validate();
    if (!normalizedInputs) return false;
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
    setSaving(true);
    try {
      // Not the entity API's update: that reloads the agent at once, before the links below are saved.
      const result = record?.id ? await solidPut(`/agent-registry/${record.id}`, payload) : await createAgent(payload).unwrap();
      scalarSaved = true;
      const savedId = Number(record?.id ?? recordFrom(result)?.id);
      if (!savedId) throw new Error("Agent saved, but its ID was not returned.");
      if (!record?.id) newlyCreatedId = savedId;
      await syncLinks(savedId, record?.agentSkills, skillIds, "agentSkillRegistry", createSkillLink, deleteSkillLink, updateSkillLink,
        (targetId) => ({ alwaysInclude: alwaysIncludeValues[targetId] ?? true }));
      await syncLinks(savedId, record?.agentTools, toolIds, "agentToolRegistry", createToolLink, deleteToolLink, updateToolLink,
        (targetId) => ({ requiresApproval: requiresApprovalValues[targetId] ?? false }));
      await syncLinks(savedId, record?.agentRoles, roleIds, "roleMetadata", createRoleLink, deleteRoleLink, undefined);
      // Adding a tool above also links the secrets of its group, so start from what is linked now.
      const linkedNow = await solidGet(`/agent-secret?offset=0&limit=1000&populate[0]=secret&filters[agentRegistry][id][$eq]=${savedId}`);
      const secretLinks = items(linkedNow.data?.data?.records ?? linkedNow.data?.records) as Link[];
      const knownLinkIds = items(record?.agentSecrets).map((link) => link.id);
      await syncLinks(savedId, secretLinks.filter((link) => knownLinkIds.includes(link.id) || secretIds.includes(link.secret?.id as number)), secretIds,
        "secret", createSecretLink, deleteSecretLink, updateSecretLink, (targetId) => ({ envVarName: secretEnvVarNames[targetId] ?? "" }));
      if (nextStatus === "active") {
        activationAttempted = true;
        await solidPost(`/agent-registry/${savedId}/activate`, versionDetails);
      }
      if (nextStatus === "active") {
        sessionStorage.removeItem(activationWaitKey(savedId));
        setActivationReadyAt(null);
      } else startActivationWait(savedId);
      dispatch(showToast({ severity: "success", ...(nextStatus === "active" ? { summary: "Agent published", detail: "People with access can use the new version now." }
        : nextStatus ? { summary: "Agent moved to draft", detail: "Publish it to make it available again." }
        : !record?.id ? { summary: "Agent created", detail: "It is a draft. Publish it to make it available." }
        : { summary: "Changes saved", detail: agentStatus === "active" ? "The agent is a draft again. Publish it to make it available." : "Publish to make them available." }) }));
      setAuditVersion((version) => version + 1);
      // What is on screen is what was saved, so nothing counts as unsaved while the agent loads again.
      baseline.current = currentForm();
      if (record?.id) refetch();
      else navigate(`/admin/core/solid-core/agent-registry/editor/${savedId}`, { replace: true });
      return true;
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: activationAttempted ? "Agent saved; publishing failed" : scalarSaved ? "Agent saved; links incomplete" : "Save failed", detail: apiError(error) }));
      if (record?.id) refetch();
      else if (newlyCreatedId) navigate(`/admin/core/solid-core/agent-registry/editor/${newlyCreatedId}`, { replace: true });
      return false;
    } finally {
      // The agent lists, such as the chat's agent switcher, are not told about these changes otherwise.
      if (scalarSaved) dispatch(entityApi.util.invalidateTags([{ type: "agentRegistry", id: "LIST" }]));
      setSaving(false);
    }
  };

  /** Changes only the status, so an unfinished agent can still be archived or restored. */
  const changeStatus = async (next: "draft" | "disabled") => {
    if (!record?.id || saving) return;
    if (next === "draft" && isDirty) { void save("draft"); return; }
    setSaving(true);
    try {
      await solidPatch(`/agent-registry/${record.id}`, { status: next });
      if (next === "draft") startActivationWait(record.id);
      dispatch(entityApi.util.invalidateTags([{ type: "agentRegistry", id: "LIST" }]));
      dispatch(showToast({ severity: "success", ...(next === "disabled" ? { summary: "Agent archived", detail: "You can restore it from this page." }
        : agentStatus === "disabled" ? { summary: "Agent restored", detail: "It is a draft. Publish it to make it available." } : { summary: "Agent moved to draft", detail: "Publish it to make it available again." }) }));
      setAuditVersion((version) => version + 1);
      refetch();
      discardChanges();
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Status not changed", detail: apiError(error) }));
    } finally {
      setSaving(false);
    }
  };
  const askToArchive = () => setQuestion({ title: `Archive ${displayTitle}?`, action: "Archive agent", run: () => void changeStatus("disabled"),
    text: `${agentStatus === "active" ? "People can no longer use it in any channel. " : ""}Its sessions and versions are kept, and you can restore it later.${isDirty ? " Your unsaved changes are lost." : ""}` });
  const deleteAgent = async () => {
    if (!record?.id || saving) return;
    setSaving(true);
    try {
      await solidDelete(`/agent-registry/${record.id}`);
      sessionStorage.removeItem(activationWaitKey(record.id));
      dispatch(showToast({ severity: "success", summary: "Agent deleted", detail: `${displayTitle} was deleted.` }));
      navigate(AGENT_HUB_PATH, { replace: true });
      dispatch(entityApi.util.invalidateTags([{ type: "agentRegistry", id: "LIST" }]));
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Agent not deleted", detail: apiError(error) }));
      setSaving(false);
    }
  };
  const askToDelete = () => setQuestion({ title: `Delete ${displayTitle}?`, action: "Delete agent", run: () => void deleteAgent(),
    text: `${agentStatus === "active" ? "This agent is live, and people can no longer use it. " : ""}Its instructions, settings, versions and what it remembers about people are deleted. Past sessions are kept, but no longer belong to an agent. Its tools and skills stay for other agents. You cannot undo this.` });
  const askToUnpublish = () => setQuestion({ title: `Move ${displayTitle} to draft?`, action: "Move to draft", run: () => void changeStatus("draft"),
    text: `People can no longer use it until you publish it again.${isDirty ? " Your unsaved changes are saved too." : ""}` });

  const isBuiltin = Boolean(record?.isBuiltin ?? (record as any)?.is_builtin);

  const linked = (ids: number[], catalog: Item[], fallback: Item[] = []) =>
    ids.map((id) => catalog.find((item) => item.id === id) ?? fallback.find((item) => item.id === id)).filter((item): item is Item => Boolean(item));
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
  const agentStatus = record?.status ?? "draft";
  const activationRemainingMs = Math.max(0, (activationReadyAt ?? 0) - countdownNow);
  const activationRemainingSeconds = Math.ceil(activationRemainingMs / 1000);
  const activationWaiting = agentStatus === "draft" && activationRemainingSeconds > 0;
  const busy = saving || isLoading || isFetching || isError;
  const markError = (key: string) => setErrors((current) => current[key] ? { ...current, [key]: "" } : current);
  const displayTitle = title.trim() || name.trim() || (record?.id ? `Agent #${record.id}` : "New agent");
  const saveDisabled = creatingTag || isLoading || isFetching || isError || (id !== "new" && !record?.id);
  const publishDisabled = saveDisabled || saving || activating || toolGroups.isLoading;
  // Problems show on the page first, not after the person has confirmed.
  const openActivateDialog = () => {
    if (!validate()) return;
    const missingSecrets = Array.from(new Set(groupProblems.flatMap((problem) => problem.missingSecrets)));
    if (missingSecrets.length) {
      openTab("build.tools");
      dispatch(showToast({ severity: "error", summary: "Link the missing secrets first", detail: `This agent's tools need ${missingSecrets.join(", ")}.` }));
      return;
    }
    setIncludeVersionDetails(false);
    setVersionName("");
    setVersionDescription("");
    setActivateDialogOpen(true);
  };
  const saveShortcut = React.useRef<() => void>(() => undefined);
  saveShortcut.current = () => { if ((isDirty || !record?.id) && !saveDisabled && !saving && !question && !activateDialogOpen && !adding && !pendingSecret) void save(); };
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      saveShortcut.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  const linkedSkills = linked(skillIds, skills.records, items(record?.agentSkills).map((link) => link.agentSkillRegistry).filter(Boolean));
  const linkedTools = linked(toolIds, tools.records, items(record?.agentTools).map((link) => link.agentToolRegistry).filter(Boolean));
  const linkedRoles = linked(roleIds, roles.records, items(record?.agentRoles).map((link) => link.roleMetadata).filter(Boolean));
  const linkedSecrets = linked(secretIds, secrets.records, items(record?.agentSecrets).map((link) => link.secret).filter(Boolean));
  const groupProblems = agentGroupProblems(items(toolGroups.data?.records) as ToolGroupWithTools[], toolIds, linkedSecrets.map((secret) => String(secret.key ?? "")));
  /** Tools this agent could not use if it were published now, and why. */
  const unusableTools = linkedTools.flatMap((tool) => {
    if (tool.status && tool.status !== "active") return [{ tool, reason: toolStatusPresentation(tool.status, tool.type).label }];
    return groupProblems.some((problem) => problem.needsSetup && problem.toolIds.includes(tool.id)) ? [{ tool, reason: "Needs setup" }] : [];
  });
  /** Adds the secrets that the groups of these tools use to the form, so nobody has to link them by hand. */
  const linkSecretsOfTools = (ids: number[], groups: any = toolGroups.data, options: Item[] = secrets.records) => {
    const added = groupSecretsToLink(items(groups?.records) as ToolGroupWithTools[], ids, options, secretIds.map((secretId) => ({ id: secretId, envVarName: secretEnvVarNames[secretId] ?? "" })));
    if (!added.length) return;
    addAll(setSecretIds, added.map((secret) => secret.id));
    addAll(setAutoLinkedSecretIds, added.map((secret) => secret.id));
    setSecretEnvVarNames((current) => ({ ...current, ...Object.fromEntries(added.map((secret) => [secret.id, secret.envVarName])) }));
    markError("secrets");
  };
  const onGroupConfigured = async (group: ToolGroupRecord) => {
    // The secret may have been created just now, so both lists are loaded again first.
    const [groups, options] = await Promise.all([toolGroups.refetch(), secrets.refetch()]);
    const tools = (items(groups.data?.records) as ToolGroupWithTools[]).find((item) => item.id === group.id)?.tools ?? [];
    linkSecretsOfTools(tools.map((tool) => tool.id).filter((toolId) => toolIds.includes(toolId)), groups.data, items(options.data?.records) as Item[]);
  };
  const linkSecretsByKey = (keys: string[]) => {
    const found = secrets.records.filter((secret) => secret.key && keys.includes(secret.key));
    addAll(setSecretIds, found.map((secret) => secret.id));
    setSecretEnvVarNames((current) => ({ ...current, ...Object.fromEntries(found.map((secret) => [secret.id, envVarNameFor(secret.key!)])) }));
  };

  const instructionsSection = <InstructionsPanel value={systemPrompt} readOnly={isBuiltin} error={errors.systemPrompt} onChange={(value) => { setSystemPrompt(value); markError("systemPrompt"); }}
    references={[...inputs.filter((input) => input.name.trim()).map((input) => ({ name: input.name.trim(), kind: "Input" as const })), ...linkedTools.map((item) => ({ name: itemLabel(item), kind: "Tool" as const })), ...linkedSkills.map((item) => ({ name: itemLabel(item), kind: "Skill" as const }))]}
    history={record?.id ? <AgentPersonaHistory agentId={record.id} savedPrompt={record.systemPrompt ?? ""} refreshVersion={auditVersion} /> : null} />;
  const toolsSection = <ResourcePanel kind="tool" items={linkedTools} linkedCount={toolIds.length} readOnly={isBuiltin}
    meta={'What the agent can do. Turn on "Ask first" for anything that changes another system.'} footnote="Tools load when the agent starts. Publishing applies changes to new sessions."
    isOn={(item) => requiresApprovalValues[item.id] ?? false} onLabel="Ask first" offLabel="Automatic" switchLabel={(label) => `Ask before running ${label}`}
    onSwitch={(item, on) => setRequiresApprovalValues((current) => ({ ...current, [item.id]: on }))}
    onView={(item) => setPreview({ item, kind: "tool" })} onRemove={(toolId) => toggle(setToolIds, toolId)} onAdd={() => setAdding("tools")}
    editUrlFor={(item) => `${TOOL_EDITOR_PATH}/${item.id}`} createUrl={`${TOOL_EDITOR_PATH}/new`} createLabel="Build a tool"
    notice={!secrets.isLoading &&
      <>
        <LinkedSecretsNote
          secretKeys={linkedSecrets.filter((secret) => autoLinkedSecretIds.includes(secret.id)).map((secret) => String(secret.key ?? ""))}
          onView={() => openTab("settings.secrets")} onDismiss={() => setAutoLinkedSecretIds([])}
        />
        <GroupProblemNotices
          problems={groupProblems} availableSecretKeys={secrets.records.map((secret) => String(secret.key ?? ""))}
          onLink={linkSecretsByKey} onConfigure={setConfiguringGroup} manageUrl={SECRETS_LIST_PATH}
        />
      </>}
    warningFor={(item) => {
      const problem = groupProblems.find((entry) => entry.toolIds.includes(item.id));
      return problem && (problem.missingSecrets.length ? "Missing secret" : "Needs setup");
    }} />;
  const skillsSection = <ResourcePanel kind="skill" items={linkedSkills} linkedCount={skillIds.length} readOnly={isBuiltin}
    meta="Know-how the agent loads when a task calls for it. Keeps instructions short." footnote={'"When needed" lists the skill by name; the agent loads it on its own. "Always loaded" puts it in every prompt.'}
    isOn={(item) => alwaysIncludeValues[item.id] ?? true} onLabel="Always loaded" offLabel="When needed" switchLabel={(label) => `Always load ${label}`} switchDisabled={isBuiltin}
    onSwitch={(item, on) => setAlwaysIncludeValues((current) => ({ ...current, [item.id]: on }))}
    onView={(item) => setPreview({ item, kind: "skill" })} onRemove={(skillId) => toggle(setSkillIds, skillId)} onAdd={() => setAdding("skills")}
    editUrlFor={(item) => `${SKILL_EDITOR_PATH}/${item.id}`} createUrl={`${SKILL_EDITOR_PATH}/new`} createLabel="Write a skill" />;
  const modelsSection = <>
    <SectionHead title="Model" meta={isCliAgent ? "Pick from the CLI providers turned on on the Agent Providers page." : "Pick from the providers and models set up in AI settings."} />
    <section className="agent-hub__card agent-ed__model" aria-label="Runs on">
      <CardHead title="Runs on" sub="Where new chats with this agent start." />
      <div className="agent-ed__form">
        <SolidSegmentedControl value={runsOn} options={[{ label: "Native (API key)", value: "native" }, { label: "CLI provider (ACP)", value: "cli" }]}
          onChange={(next: "native" | "cli") => { if (next === runsOn) return; setRunsOnChoice(next); setReasoningModelKey(""); markError("reasoningModelKey"); }} />
        {isCliAgent && <span className="agent-hub__hint">New chats with this agent start on the chosen CLI. Users can switch to any other enabled provider in the chat, SolidX included: it then runs on the models chosen in LLM Engine Setup.</span>}
      </div>
    </section>
    {isCliAgent && cliProviders && !cliProviders.enabled.length && <div className="agent-ed__callout is-warn">No CLI providers are turned on. Turn one on on the Agent Providers page.</div>}
    {settingsError ? <div className="agent-ed__callout is-err" role="alert">AI settings could not be loaded. Refresh the page to try again.</div>
      : !isCliAgent && !loadingSettings && !providerOptions.length && <div className="agent-ed__callout is-warn">No enabled providers. Check the AI settings and your permission to view encrypted settings.</div>}
    {([["Reasoning model", "Does the work: plans, calls tools, writes answers", <Cpu size={16} key="icon" />, reasoningModelKey, setReasoningModelKey, "reasoningModelKey", "ReasoningModel"],
      ["Fast model", "Small jobs: checks inputs, names sessions, compacts context", <Zap size={16} key="icon" />, fastModelKey, setFastModelKey, "fastModelKey", "FastModel"]] as const).map(([label, hint, icon, value, setter, key, suffix]) =>
      <section className="agent-hub__card agent-ed__model" key={key} aria-label={label}>
        <CardHead icon={icon} title={label} sub={hint} />
        <div className="agent-ed__form">
        {isCliAgent && key === "fastModelKey" ? <span className="agent-hub__hint">Not used on the CLI: it runs the whole chat. On SolidX the agent uses the Fast model from LLM Engine Setup.</span> : <>
        {isCliAgent ? <CliModelPicker value={value} invalid={Boolean(errors[key])} providers={cliProviders?.enabled ?? []} onChange={(next) => { setter(next); markError(key); }} />
          : <ModelPicker
            value={value} invalid={Boolean(errors[key])} options={modelOptions} providers={providerOptions}
            providerConfig={aiConfig.providers ?? {}} onChange={(next) => { setter(next); markError(key); }}
          />}
        {errors[key] && <span className="agent-ed__error" role="alert">{errors[key]}</span>}
        {!isCliAgent && <div className="agent-ed__grid agent-ed__grid--3">{generationFields.filter(([field]) => field.endsWith(suffix)).map(([field, fieldLabel, max]) =>
          <EditorField label={fieldLabel} key={field} error={errors[field]}>
            {max === null ? <EditorSelect label={`${label} ${fieldLabel}`} value={String(generationSettings[field] ?? "")}
              onChange={(effort) => { setGenerationSettings((current) => ({ ...current, [field]: effort || null })); markError(field); }}
              options={[{ value: "", label: "Default" }, ...reasoningEfforts.map((effort) => ({ value: effort, label: effort.charAt(0).toUpperCase() + effort.slice(1) }))]} /> : <input className="agent-ed__input" aria-label={`${label} ${fieldLabel}`} type="number" min={0} max={max} step="any" placeholder="Default" value={generationSettings[field] ?? ""}
              onChange={(event) => { setGenerationSettings((current) => ({ ...current, [field]: event.target.value === "" ? null : Number(event.target.value) })); markError(field); }} />}
          </EditorField>)}</div>}</>}</div>
      </section>)}
  </>;
  const generalSection = <>
    <SectionHead title="General" meta={`How ${displayTitle} is named, described and organized.`} />
    <div className="agent-hub__card">
      <CardHead title="Profile" sub="What people see in the agent list and the chat picker." />
      <div className="agent-ed__form">
        <div className="agent-ed__icon-picker">
          <RemovableIcon label="Remove icon" onRemove={iconName.trim() ? () => setIconName("") : undefined}>
            <span className="agent-ed__avatar" aria-hidden="true"><SolidMaterialSymbol name={iconName.trim() || "smart_toy"} size={22} /></span>
          </RemovableIcon>
          <SolidIconPicker removable={false} value={iconName} onChange={setIconName} />
        </div>
        <div className="agent-ed__grid">
          <EditorField label="Title" required hint="The name people see." error={errors.title}><input className="agent-ed__input" value={title} aria-invalid={Boolean(errors.title)} onChange={(event) => { setTitle(event.target.value); markError("title"); }} /></EditorField>
          <EditorField label="Name" required hint="The unique id used by code and integrations." error={errors.name}><input className="agent-ed__input agent-ed__input--mono" value={name} aria-invalid={Boolean(errors.name)} onChange={(event) => { setName(event.target.value); markError("name"); }} /></EditorField>
        </div>
        <EditorField label="Description" hint="One or two sentences on what the agent is for."><textarea className="agent-ed__input" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} /></EditorField>
      </div>
    </div>
    <div className="agent-hub__card">
      <CardHead title="Organization" sub="Where the agent belongs and how to find it." />
      <div className="agent-ed__form">
        <AgentHubModuleField native={false} className="agent-ed__field" value={module} onChange={(value) => { setModule(value); markError("module"); }} disabled={busy} clearable={false} required error={errors.module} />
        <AgentHubTagsField value={tags} onChange={setTags} module={module} disabled={busy} onBusyChange={setCreatingTag} />
      </div>
    </div>
    {record?.id && <div className="agent-hub__card">
      <CardHead title="Availability" sub={agentStatus === "active" ? "This agent is live." : agentStatus === "disabled" ? "This agent is archived." : "This agent is a draft. Publish it to make it available."} />
      {agentStatus === "active" && <div className="agent-ed__setting"><div className="agent-ed__row-copy"><span className="agent-ed__setting-title">Move back to draft</span><span className="agent-hub__hint">Takes the agent offline until you publish it again.</span></div>
        <button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={saveDisabled || saving} onClick={askToUnpublish}>Move to draft</button></div>}
      <div className="agent-ed__setting"><div className="agent-ed__row-copy">
        <span className="agent-ed__setting-title">{agentStatus === "disabled" ? "Restore this agent" : "Archive this agent"}</span>
        <span className="agent-hub__hint">{agentStatus === "disabled" ? "Brings it back as a draft." : "Takes it offline and lists it under Archived. Sessions and versions are kept."}</span></div>
        {agentStatus === "disabled" ? <button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={saveDisabled || saving} onClick={() => void changeStatus("draft")}>Restore agent</button>
          : <button type="button" className="agent-hub__btn agent-hub__btn--danger agent-hub__btn--sm" disabled={saveDisabled || saving} onClick={askToArchive}>Archive agent</button>}</div>
      {!isBuiltin && <div className="agent-ed__setting"><div className="agent-ed__row-copy"><span className="agent-ed__setting-title">Delete this agent</span><span className="agent-hub__hint">Removes it for good. Archive it instead if you may need it again.</span></div>
        <button type="button" className="agent-hub__btn agent-hub__btn--danger agent-hub__btn--sm" disabled={saveDisabled || saving} onClick={askToDelete}>Delete agent</button></div>}
    </div>}
  </>;
  const limitField = (label: string, hint: string, value: number, setter: (value: number) => void, min: number, step: number) =>
    <EditorField label={label} hint={hint}><input className="agent-ed__input" type="number" min={min} step={step} value={value} onChange={(event) => { setter(Number(event.target.value)); markError("limits"); }} /></EditorField>;
  const limitsSection = <>
    <SectionHead title="Limits" meta="Guardrails so a session cannot run away." />
    <div className="agent-hub__card">
      <CardHead title="Session limits" sub="A session stops when it reaches any of these." />
      <div className="agent-ed__form"><div className="agent-ed__grid agent-ed__grid--3">
        {limitField("Cost per session ($)", "Based on estimated cost.", costLimit, setCostLimit, 0, 0.01)}
        {limitField("Steps per turn", "Model and tool calls in one reply.", turnStepLimit, setTurnStepLimit, 1, 1)}
        {limitField("Steps per session", "Across all turns.", stepLimit, setStepLimit, 1, 1)}
      </div>{errors.limits && <span className="agent-ed__error" role="alert">{errors.limits}</span>}</div>
    </div>
    <div className="agent-hub__card">
      <CardHead title="Completion webhook" sub="AgentHub sends a signed session summary here when a session finishes." />
      <div className="agent-ed__form"><EditorField label="Webhook URL"><input className="agent-ed__input" type="url" value={webhookUrl} placeholder="https://your-service.example/api/webhooks/agenthub/session-finished" onChange={(event) => setWebhookUrl(event.target.value)} /></EditorField></div>
    </div>
    <div className="agent-hub__card" aria-disabled="true">
      <CardHead title="Time and usage limits" sub="These settings cannot be changed yet."><span className="agent-hub__tag">Not available yet</span></CardHead>
      <div className="agent-ed__form"><div className="agent-ed__grid agent-ed__grid--3">
        {["Background run timeout", "Approvals expire after", "Sessions per person per hour"].map((label) => <EditorField label={label} key={label}><input className="agent-ed__input" disabled value="" readOnly /></EditorField>)}
      </div></div>
    </div>
  </>;
  const jobsSection = <>
    <SectionHead title="Jobs" meta={`Background work queued for ${displayTitle}.`} />
    {jobs.isLoading || jobs.isFetching ? <SkeletonRows label="Loading jobs" />
      : jobs.isError ? <EmptyState alert icon={<ListChecks size={20} />} title="Jobs could not be loaded" action={<button type="button" className="agent-hub__btn" onClick={() => void jobs.refetch()}>Try again</button>} />
      : items(jobs.currentData?.records).length ? <div className="agent-hub__card agent-ed__rows">{items(jobs.currentData?.records).map((item) => <div className="agent-ed__row agent-ed__row--tight" key={item.id}><span className="agent-ed__row-copy agent-ed__name">{item.name ?? item.title ?? `Job #${item.id}`}</span><span className="agent-hub__tag">{String(item.status ?? "").replace(/_/g, " ")}</span></div>)}</div>
      : <EmptyState icon={<ListChecks size={20} />} title="No jobs yet">Work the agent does in the background shows up here.</EmptyState>}
  </>;

  // Areas, each with its own sections. `wide` sections hold tables and use the full width.
  type EditorSection = { value: string; label: string; icon?: React.ReactNode; count?: number; errorKeys?: string[]; adminOnly?: boolean; needsRecord?: boolean; wide?: boolean; content: () => React.ReactNode };
  type EditorArea = { value: string; label: string; icon: React.ReactNode; sections: EditorSection[] };
  const areas: EditorArea[] = [
    { value: "build", label: "Build", icon: <Hammer size={14} />, sections: [
      { value: "instructions", label: "Instructions", icon: <FileText size={14} />, errorKeys: ["systemPrompt"], content: () => instructionsSection },
      { value: "inputs", label: "Inputs", icon: <TextCursorInput size={14} />, errorKeys: ["inputs"], count: inputs.length, content: () => <InputsPanel inputs={inputs} error={errors.inputs} onChange={(next) => { setInputs(next); markError("inputs"); }} /> },
      { value: "tools", label: "Tools", icon: <Wrench size={14} />, count: toolIds.length, content: () => toolsSection },
      { value: "skills", label: "Skills", icon: <BookOpen size={14} />, count: skillIds.length, content: () => skillsSection },
      { value: "knowledge", label: "Knowledge", icon: <Database size={14} />, content: () => <KnowledgePanel /> },
      { value: "model", label: "Model", icon: <Cpu size={14} />, errorKeys: ["reasoningModelKey", "fastModelKey", ...generationFields.map(([key]) => key)], content: () => modelsSection },
      { value: "memory", label: "Memory", icon: <Brain size={14} />, content: () => <MemoryPanel /> },
    ] },
    { value: "channels", label: "Channels", icon: <Radio size={14} />, sections: [
      { value: "embedding", label: "Channels", adminOnly: true, needsRecord: true, wide: true, content: () => !record?.id ? null : webChatOpen ? <>
        <BackLink label="All channels" onClick={() => setWebChatOpen(false)} />
        <AgentEmbeddingPanel agentId={record.id} fields={parseInputs(record.requiredInputs)} active={record.status === "active"}
          hubUrl={String(getSettingsMap(settings).solidxAgentHubBackendUrl ?? "")} /></>
        : <ChannelsPanel agentName={displayTitle} active={agentStatus === "active"} webhookUrl={webhookUrl.trim()} onOpenWebChat={() => setWebChatOpen(true)} onOpenWebhook={() => setTab("settings.limits")} /> },
    ] },
    { value: "sessions", label: "Sessions", icon: <MessagesSquare size={14} />, sections: [
      { value: "sessions", label: "Sessions", icon: <MessagesSquare size={14} />, adminOnly: true, needsRecord: true, wide: true, content: () => record?.id ? <AgentSessionsTable key={cleanupVersion} agentId={record.id} agentName={displayTitle} /> : null },
      { value: "jobs", label: "Jobs", icon: <ListChecks size={14} />, adminOnly: true, needsRecord: true, wide: true, content: () => jobsSection },
      { value: "processes", label: "Processes", icon: <Activity size={14} />, adminOnly: true, needsRecord: true, wide: true, content: () => record?.id ? <AgentProcessesPanel key={cleanupVersion} agentId={record.id} agentLabel={record.name ?? record.title} /> : null },
    ] },
    { value: "versions", label: "Versions", icon: <GitBranch size={14} />, sections: [
      { value: "history", label: "Versions", needsRecord: true, wide: true, content: () => record?.id ? <AgentConfigVersionsPanel agentId={record.id} active={tab === "versions.history"}
        liveVersion={agentStatus === "active" ? record.configVersion : null} isDraft={agentStatus === "draft"} publishDisabled={publishDisabled} onPublish={openActivateDialog} /> : null },
    ] },
    { value: "settings", label: "Settings", icon: <Settings size={14} />, sections: [
      { value: "general", label: "General", icon: <SlidersHorizontal size={14} />, errorKeys: ["name", "title", "module"], content: () => generalSection },
      { value: "access", label: "Access", icon: <Users size={14} />, adminOnly: true, content: () => <AccessPanel roles={linkedRoles} agentName={displayTitle} onAdd={() => setAdding("roles")} onRemove={(roleId) => toggle(setRoleIds, roleId)} /> },
      { value: "secrets", label: "Secrets", icon: <KeyRound size={14} />, errorKeys: ["secrets"], count: secretIds.length, content: () => <SecretsPanel secrets={linkedSecrets} envNameOf={(secretId) => secretEnvVarNames[secretId] ?? ""} error={errors.secrets} manageUrl={SECRETS_LIST_PATH}
        onAdd={() => setAdding("secrets")} onEditName={beginSecretEnvVarEdit} onRemove={(secretId) => { toggle(setSecretIds, secretId); markError("secrets"); }} /> },
      { value: "limits", label: "Limits", icon: <Gauge size={14} />, errorKeys: ["limits"], adminOnly: true, content: () => limitsSection },
      { value: "deployment", label: "Deployment", icon: <Server size={14} />, errorKeys: ["deployment"], content: () => <AgentDeploymentPanel value={deployment} agentName={displayTitle} error={errors.deployment}
        onChange={(value) => { setDeployment(value); markError("deployment"); }} onOpenProcesses={isAdmin && record?.id ? () => setTab("sessions.processes") : undefined} /> },
    ] },
  ];
  const visibleAreas = areas
    .map((area) => ({ ...area, sections: area.sections.filter((section) => (isAdmin || !section.adminOnly) && (record?.id || !section.needsRecord)) }))
    .filter((area) => area.sections.length);
  const [activeAreaValue, activeSectionValue] = tab.split(".");
  const activeArea = visibleAreas.find((area) => area.value === activeAreaValue) ?? visibleAreas[0];
  const activeSection = activeArea.sections.find((section) => section.value === activeSectionValue) ?? activeArea.sections[0];
  const status = agentStatusPresentation(agentStatus);
  const typeOf = (item: Item) => resourceTypeLabel(item);
  const addDialogs = {
    tools: { title: `Add tools to ${displayTitle}`, meta: "Pick a whole tool group or single tools.", noun: "tool", nameOf: displayNameOf, options: tools.records.filter((tool) => !isPlannedTool(tool)), linkedIds: toolIds,
      ...(toolGroups.data ? toolGroupPicker(items(toolGroups.data.records) as ToolGroupWithTools[]) : { groupOf: typeOf }),
      createUrl: `${TOOL_EDITOR_PATH}/new`,
      onRefresh: () => { void tools.refetch(); void toolGroups.refetch(); },
      onConfirm: (ids: number[]) => { addAll(setToolIds, ids); linkSecretsOfTools(ids); } },
    skills: { title: `Add skills to ${displayTitle}`, meta: "Pick the know-how this agent can load.", noun: "skill", nameOf: displayNameOf, options: skills.records, linkedIds: skillIds, groupOf: typeOf,
      createUrl: `${SKILL_EDITOR_PATH}/new`, onRefresh: () => void skills.refetch(), onConfirm: (ids: number[]) => addAll(setSkillIds, ids) },
    roles: { title: "Add roles", meta: `Everyone in these roles can use ${displayTitle}.`, noun: "role", options: assignableRoles(roles.records), linkedIds: roleIds, groupOf: (item: Item) => item.module?.displayName ?? "Default",
      onRefresh: () => void roles.refetch(), onConfirm: (ids: number[]) => addAll(setRoleIds, ids) },
    secrets: { title: "Link secrets", meta: "The agent's tools receive these as environment variables.", noun: "secret", verb: "Link" as const, codeOf: (item: Item) => String(item.key ?? ""),
      options: [...secrets.records].sort((a, b) => itemLabel(a).localeCompare(itemLabel(b))), linkedIds: secretIds, groupOf: () => "",
      createUrl: "/admin/core/solid-core/secret/form/new", onRefresh: () => void secrets.refetch(), onConfirm: (ids: number[]) => {
        addAll(setSecretIds, ids);
        setSecretEnvVarNames((current) => ({ ...current, ...Object.fromEntries(secrets.records.filter((secret) => ids.includes(secret.id)).map((secret) => [secret.id, String(secret.key ?? secret.name ?? secret.displayName ?? "")])) }));
      } },
  };
  const addDialog = adding ? addDialogs[adding] : null;
  const showTestChat = Boolean(record?.id) && testAgentOpen && !auditOpen && activeArea.value === "build";
  const hasProblem = (section: EditorSection) => Boolean(section.errorKeys?.some((key) => errors[key]));
  const content = <div className="agent-ed__body" key={activeArea.value}>
    <div className={`agent-ed__pane${activeSection.wide ? " agent-ed__pane--wide" : ""}`} role="tabpanel" aria-label={activeSection.label}>
      <div className="agent-ed__content" key={activeSection.value}>{activeSection.content()}</div>
    </div>
  </div>;
  return <main className="agent-editor agent-hub"><div className="agent-ed__main">
  <header className="agent-ed__top">
    <button type="button" className="agent-ed__icon-btn" aria-label="Back to agents" title="Back to agents" onClick={requestBack}><ChevronLeft size={16} /></button>
    <span className="agent-ed__avatar" aria-hidden="true"><SolidMaterialSymbol name={iconName.trim() || "smart_toy"} size={16} /></span>
    <div className="agent-ed__identity"><h1 title={description.trim() ? `${displayTitle}: ${description.trim()}` : displayTitle}>{displayTitle}</h1>
      {record?.id && <span className={`agent-hub__pill agent-hub__pill--${status.tone}`}>{status.label}{record.configVersion != null ? ` v${record.configVersion}` : ""}</span>}
      {isBuiltin && <span className="agent-hub__tag">Built-in</span>}</div>
    <EditorTabs label="Agent" value={activeArea.value} onChange={(value) => openTab(`${value}.${visibleAreas.find((area) => area.value === value)?.sections[0].value}`)}
      tabs={visibleAreas.map((area) => ({ value: area.value, label: area.label, icon: area.icon, problem: area.value !== activeArea.value && area.sections.some(hasProblem) }))} />
    <div className="agent-ed__actions">
      {auditVersion > 0 && !isDirty && !saving && !isFetching && <span className="agent-ed__saved" role="status"><Check size={13} aria-hidden="true" />Saved</span>}
      {isDirty && !saving && <><span className="agent-ed__saved" role="status">Unsaved changes</span>
        {agentStatus === "active" && <InfoTip label="saving a live agent">Saving moves this live agent back to draft until you publish it.</InfoTip>}</>}
      {record?.id && !showTestChat && <button type="button" className="agent-hub__btn agent-hub__btn--sm" onClick={() => { if (activeArea.value !== "build") openTab("build.instructions"); openAgentTest(); }}><FlaskConical size={13} />Test</button>}
      {isDirty && !saving && <button type="button" className="agent-hub__btn agent-hub__btn--ghost agent-hub__btn--sm" onClick={() => askToDiscard("Discard changes", discardChanges)}>Discard</button>}
      {(id === "new" || record?.id) &&
        <button
          type="button" className="agent-hub__btn agent-hub__btn--primary agent-hub__btn--sm"
          title={id === "new" || isDirty ? "Save (Ctrl or Cmd + S)" : "Nothing to save"}
        disabled={saveDisabled || saving || activating || (id !== "new" && !isDirty)} aria-busy={saving && !activating} onClick={() => void save()}>{saving && !activating && <Spinner />}Save</button>}
      {record?.id && (agentStatus !== "active" || isDirty) &&
        <button
          type="button" className={`agent-hub__btn agent-hub__btn--sm${isDirty ? "" : " agent-hub__btn--primary"}`}
          disabled={publishDisabled} title="Save and publish a new version" onClick={openActivateDialog}
        >
          <Rocket size={13} />
          Publish
        </button>}
      {record?.id && <SolidDropdownMenu>
        <SolidDropdownMenuTrigger asChild><button type="button" className="agent-ed__icon-btn" aria-label="More actions"><Ellipsis size={16} /></button></SolidDropdownMenuTrigger>
        <SolidDropdownMenuContent align="end" className="agent-hub agent-ed__menu">
          <SolidDropdownMenuItem onSelect={() => setAuditOpen((open) => !open)}><History size={14} /> {auditOpen ? "Hide audit trail" : "Audit trail"}</SolidDropdownMenuItem>
          <SolidDropdownMenuItem disabled={isFetching || saving} onSelect={requestRefresh}><RefreshCw size={14} /> Refresh</SolidDropdownMenuItem>
          {agentStatus !== "draft" && <SolidDropdownMenuItem disabled={saving} onSelect={() => agentStatus === "active" ? askToUnpublish() : void changeStatus("draft")}><Pencil size={14} /> {agentStatus === "disabled" ? "Restore as draft" : "Move to draft"}</SolidDropdownMenuItem>}
          {(isAdmin || !isBuiltin || agentStatus !== "disabled") && <SolidDropdownMenuSeparator />}
          {agentStatus !== "disabled" && <SolidDropdownMenuItem className="is-danger" disabled={saving} onSelect={askToArchive}><Archive size={14} /> Archive</SolidDropdownMenuItem>}
          {!isBuiltin && <SolidDropdownMenuItem className="is-danger" disabled={saving || isLoading} onSelect={askToDelete}><Trash2 size={14} /> Delete agent</SolidDropdownMenuItem>}
          {isAdmin && <SolidDropdownMenuItem className="is-danger" onSelect={() => setOldDataDialogOpen(true)}><Trash2 size={14} /> Delete old data</SolidDropdownMenuItem>}
        </SolidDropdownMenuContent>
      </SolidDropdownMenu>}
    </div>
  </header>
  {activeArea.sections.length > 1 && <div className="agent-ed__subtabs"><EditorTabs label={`${activeArea.label} sections`} value={activeSection.value} onChange={(value) => openTab(`${activeArea.value}.${value}`)}
    tabs={activeArea.sections.map((section) => ({ value: section.value, label: section.label, icon: section.icon, count: section.count, problem: hasProblem(section) }))} /></div>}
    {isLoading ? <div className="agent-ed__body"><div className="agent-ed__pane"><SkeletonRows label="Loading agent" count={5} /></div></div> : isError || (id !== "new" && !record?.id) ?
    <div className="agent-ed__body"><div className="agent-ed__pane"><EmptyState alert icon={<Archive size={20} />} title="This agent could not be loaded" action={<button type="button" className="agent-hub__btn" onClick={() => void refetch()}>Try again</button>}>It may have been deleted, or you may not have access to it.</EmptyState></div></div> : record?.id ?
    <AgentRegistryAuditPanel modelSingularName="agentRegistry" recordId={record.id} refreshVersion={auditVersion} modelUserKey={record.name} open={auditOpen} onOpenChange={setAuditOpen}>{content}</AgentRegistryAuditPanel> : content}
  </div>
    {record?.id && (testAgentOpen || testMounted.current) && <AgentTestDock key={record.id} agentId={record.id} agentName={displayTitle} configVersion={record.configVersion} requiredInputs={parseInputs(record.requiredInputs)}
      live={agentStatus === "active"} visible={showTestChat} maximized={testAgentWindowMode === "maximized"} publishDisabled={publishDisabled} onPublish={openActivateDialog}
      onMaximizedChange={(maximized) => { const mode = maximized ? "maximized" : "docked"; setTestAgentWindowMode(mode); writeTestAgentPrefs(record.id, { mode }); }}
      onClose={() => { setTestAgentOpen(false); writeTestAgentPrefs(record.id, { open: false }); }} />}
    {configuringGroup && <ToolGroupConfigurationDialog group={configuringGroup} onClose={() => setConfiguringGroup(null)} onSaved={() => void onGroupConfigured(configuringGroup)} />}
    {addDialog && <AddItemsDialog {...addDialog} onClose={() => setAdding(null)} />}
    {preview && <ResourcePreviewDialog item={preview.item} kind={preview.kind} onClose={() => setPreview(null)} />}
    {record?.id && isAdmin && <AgentOldDataCleanupDialog agentId={record.id} open={oldDataDialogOpen}
      onOpenChange={setOldDataDialogOpen} onDeleted={() => {
        setCleanupVersion((version) => version + 1);
        void agentResult.refetch();
        if (tab === "sessions.jobs") void jobs.refetch();
      }} />}
    <EditorModal open={Boolean(question)} title={question?.title ?? ""} onClose={() => setQuestion(null)}
      footer={<><button type="button" className="agent-hub__btn agent-hub__btn--ghost" onClick={() => setQuestion(null)}>{question?.keep ?? "Cancel"}</button>
        <button type="button" className="agent-hub__btn agent-hub__btn--danger" onClick={() => { const run = question?.run; setQuestion(null); run?.(); }}>{question?.action}</button></>}>
      <p className="agent-ed__modal-text">{question?.text}</p>
    </EditorModal>
    <EditorModal open={activateDialogOpen} title={`Publish ${displayTitle}?`} width="32rem" onClose={() => { if (!activating) setActivateDialogOpen(false); }}
      footer={<><button type="button" className="agent-hub__btn agent-hub__btn--ghost" disabled={activating} onClick={() => setActivateDialogOpen(false)}>Cancel</button><button type="button" className="agent-hub__btn agent-hub__btn--primary" aria-busy={activating || saving} disabled={creatingTag || saving || activating || activationWaiting} onClick={async () => {
        setActivating(true);
        const saved = await save("active", includeVersionDetails ? { name: versionName.trim(), description: versionDescription.trim() } : {});
        setActivating(false);
        if (saved) setActivateDialogOpen(false);
      }}>{activating || saving ? <Spinner /> : <Rocket size={14} />}{activating ? "Publishing…" : activationWaiting ? `Publish in ${activationRemainingSeconds}s` : unusableTools.length ? "Publish anyway" : "Publish"}</button></>}>
      <p className="agent-ed__modal-text">This saves the agent as a new version and makes it available to people who have access.{isDirty ? " Your unsaved changes are included." : ""}{activationWaiting ? " The last save is still settling, so publishing opens in a few seconds." : ""}</p>
      {unusableTools.length > 0 && <section className="agent-ed__publish-issues" aria-label="Tools that will not work">
        <div className="agent-ed__publish-issues-head"><TriangleAlert size={14} aria-hidden="true" />
          {unusableTools.length === 1 ? "1 tool will not work yet" : `${unusableTools.length} tools will not work yet`}</div>
        <ul>{unusableTools.map(({ tool, reason }) => <li key={tool.id}>
          <span className="agent-ed__name" title={tool.name}>{displayNameOf(tool)}</span>
          <span className="agent-hub__tag">{reason}</span>
          <a className="agent-hub__btn agent-hub__btn--sm" href={toolProposalPath(tool.id)} target="_blank" rel="noopener noreferrer">Open tool</a>
        </li>)}</ul>
      </section>}
      <div className="agent-ed__setting agent-ed__setting--boxed"><div className="agent-ed__row-copy"><span className="agent-ed__setting-title">Name this version</span><span className="agent-hub__hint">Optional. Makes it easier to find later.</span></div>
        <EditorSwitch checked={includeVersionDetails} label="Name this version" onChange={setIncludeVersionDetails} /></div>
      {includeVersionDetails && <div className="agent-ed__modal-fields">
        <EditorField label="Version name" hint="The date and time are added to the name."><input className="agent-ed__input" autoFocus placeholder="Updated support workflow" value={versionName} onChange={(event) => setVersionName(event.target.value)} /></EditorField>
        <EditorField label="What changed"><textarea className="agent-ed__input" value={versionDescription} rows={3} onChange={(event) => setVersionDescription(event.target.value)} /></EditorField>
      </div>}
    </EditorModal>
    <EditorModal open={Boolean(pendingSecret)} title="Edit variable name" width="32rem" onClose={() => { setPendingSecret(null); setSecretEnvVarError(""); }}
      footer={<><button type="button" className="agent-hub__btn agent-hub__btn--ghost" onClick={() => { setPendingSecret(null); setSecretEnvVarError(""); }}>Cancel</button><button type="button" className="agent-hub__btn agent-hub__btn--primary" onClick={commitSecretEnvVar}>Use this name</button></>}>
      <EditorField label="Environment variable name" error={secretEnvVarError} hint={`The agent's tools read ${pendingSecret?.displayName ?? pendingSecret?.name ?? pendingSecret?.key ?? "the secret"} from this variable.`}>
        <input className="agent-ed__input agent-ed__input--mono" autoFocus value={secretEnvVarDraft} aria-invalid={Boolean(secretEnvVarError)} onChange={(event) => { setSecretEnvVarDraft(event.target.value); setSecretEnvVarError(""); }}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); commitSecretEnvVar(); } }} /></EditorField>
    </EditorModal>
  </main>;
}
