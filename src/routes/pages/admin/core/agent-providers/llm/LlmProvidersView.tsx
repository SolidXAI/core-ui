import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import type { SolidAiConfig } from "../../../../../../components/common/SolidSettings/LlmSettings/AiModelConfigTab";
import { SolidButton, SolidInput, SolidMessage } from "../../../../../../components/shad-cn-ui";
import { DefaultModelsDialog } from "./DefaultModelsDialog";
import { ProviderCard } from "./ProviderCard";
import { ProviderDialog } from "./ProviderDialog";
import { SLOT_LABELS, groupProviders, removeProvider, setModelsEnabled, slotProblems, slotsUsing, type SlotName } from "./llmConfig";

type Dialog = { kind: "provider"; key: string | null } | { kind: "defaults" } | null;

/**
 * LLM Engine Setup as the Providers page's API keys tab shows it: the providers that can be used as cards, the ones still
 * to be set up below them, and the default models. Every change is handed to `onCommit` as the whole new config, and is
 * saved at once (nothing is saved until you press Add, Save or flip a model's switch).
 */
export function LlmProvidersView({ config, canEdit, saving, onCommit }: {
  config: SolidAiConfig;
  canEdit: boolean;
  saving: boolean;
  /** Saves the config. Resolves true when it was saved. `quiet`: no "saved" message (for a model's switch). */
  onCommit: (next: SolidAiConfig, options?: { quiet?: boolean; message?: string }) => Promise<boolean>;
}) {
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null);
  const { configured, toConfigure } = useMemo(() => groupProviders(config, query), [config, query]);
  const problems = useMemo(() => slotProblems(config), [config]);
  const slotsSet = (["default", "fast"] as SlotName[]).filter(slot => config.models[slot].providerId);
  const none = !configured.length && !toConfigure.length;

  const commit = async (next: SolidAiConfig, message: string) => { if (await onCommit(next, { message })) setDialog(null); };
  const cards = (rows: typeof configured) => <div className="llm-cards">
    {rows.map(row => <ProviderCard key={row.key} row={row} usedAs={slotsUsing(config, row.key)} locked={saving} canEdit={canEdit}
      onEdit={() => setDialog({ kind: "provider", key: row.key })}
      onToggleModels={(ids, enabled) => void onCommit(setModelsEnabled(config, row.key, ids, enabled), { quiet: true })} />)}
  </div>;

  return <div className="llm-view">
    <div className="llm-toolbar">
      <div className="llm-search">
        <Search size={14} aria-hidden />
        <SolidInput aria-label="Search providers" placeholder="Search providers" value={query} onChange={event => setQuery(event.target.value)} />
      </div>
      <SolidButton type="button" variant="outline" disabled={!canEdit || saving} onClick={() => setDialog({ kind: "defaults" })}>Default models</SolidButton>
      <SolidButton type="button" variant="primary" leftIcon={<Plus size={14} />} disabled={!canEdit || saving} onClick={() => setDialog({ kind: "provider", key: null })}>Add provider</SolidButton>
    </div>

    {Object.keys(problems).length > 0 && <SolidMessage severity="warn">
      <span>Default models need attention: {(Object.keys(problems) as SlotName[]).map(slot => `${SLOT_LABELS[slot]} (${problems[slot]})`).join("; ")}. </span>
      {canEdit && <button type="button" className="llm-link" onClick={() => setDialog({ kind: "defaults" })}>Open default models</button>}
    </SolidMessage>}
    {Object.keys(problems).length === 0 && slotsSet.length === 0 && <SolidMessage severity="info">
      No default models are chosen yet. SolidX's built-in agent and its code builder use them: set them up under Default models once a provider has an API key.
    </SolidMessage>}

    {none ? <p className="prov-hint">No providers match "{query.trim()}".</p> : <>
      {configured.length > 0 && cards(configured)}
      {toConfigure.length > 0 && <>
        <h2 className="llm-heading">To be configured</h2>
        {cards(toConfigure)}
      </>}
    </>}

    <ProviderDialog open={dialog?.kind === "provider"} config={config} editKey={dialog?.kind === "provider" ? dialog.key : null} locked={saving}
      onClose={() => setDialog(null)}
      onSave={next => void commit(next, "Provider saved")}
      onRemove={key => void commit(removeProvider(config, key), "Provider removed")} />
    <DefaultModelsDialog open={dialog?.kind === "defaults"} config={config} locked={saving} onClose={() => setDialog(null)}
      onSave={next => void commit(next, "Default models saved")} />
  </div>;
}
