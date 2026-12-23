import { useMemo, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { ERROR_MESSAGES } from "../../../../../constants/error-messages";
import { extractSettingsList, getSettingsMap, type AdminSettingDefinition } from "../../../../../helpers/settingsPayload";
import { useBulkUpdateSolidSettingsMutation, useGetSolidSettingsQuery } from "../../../../../redux/api/solidSettingsApi";
import { showToast } from "../../../../../redux/features/toastSlice";
import { SolidMessage, SolidSpinner } from "../../../../../components/shad-cn-ui";
import type { SolidAiConfig } from "../../../../../components/common/SolidSettings/LlmSettings/AiModelConfigTab";
import { LlmProvidersView } from "./llm/LlmProvidersView";
import { parseLlmConfig } from "./llm/llmConfig";

/** The setting that holds the LLM providers (OpenAI, Anthropic, ...), their API keys and the default models. */
export const LLM_ENGINE_SETTING = "solidXGenAiCodeBuilderConfig";

/**
 * "LLM Engine Setup" on the Providers page: the same setting as on SolidX's Settings screen (this is the SolidX native
 * agent's and the code builder's own model setup, not the ACP CLIs'), saved the same way, drawn as provider cards.
 *
 * Who may see or change it is decided by SolidX core, as on the Settings screen: the setting is encrypted, so core sends it
 * only to users allowed to view encrypted settings, and refuses a save from anyone else. Nothing is decided here.
 *
 * Each change is saved at once, one save at a time. While one runs, what was changed is shown as if saved; if it fails the
 * stored config comes back and the reason is shown.
 */
export function LlmEngineSetupPanel() {
  const dispatch = useDispatch();
  const { data: response, isLoading, isError, refetch } = useGetSolidSettingsQuery(undefined);
  const [bulkUpdate] = useBulkUpdateSolidSettingsMutation();
  const [pending, setPending] = useState<SolidAiConfig | null>(null);  // the config being saved
  const [saving, setSaving] = useState(false);
  const running = useRef(false);  // state is not updated until the next render; two quick changes must not both start a save

  const setting = useMemo<AdminSettingDefinition | undefined>(
    () => extractSettingsList(response).find(item => item.key === LLM_ENGINE_SETTING), [response]);
  const settingsMap = useMemo(() => getSettingsMap(response), [response]);
  const stored = useMemo(() => parseLlmConfig(settingsMap[LLM_ENGINE_SETTING] ?? setting?.value ?? null), [settingsMap, setting]);
  const config = pending ?? stored;

  const commit = async (next: SolidAiConfig, options: { quiet?: boolean; message?: string } = {}): Promise<boolean> => {
    if (!setting?.editable || running.current) return false;
    running.current = true;
    setSaving(true);
    setPending(next);
    try {
      const form = new FormData();
      form.append("settings", JSON.stringify([{ key: LLM_ENGINE_SETTING, value: JSON.stringify(next), type: "system" }]));
      const result = await bulkUpdate({ data: form }).unwrap();
      if (result?.statusCode !== 200) throw new Error("not saved");
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("solid:settings-updated"));
      await refetch();
      if (!options.quiet) dispatch(showToast({ severity: "success", summary: "Updated", detail: options.message ?? "LLM Engine Setup updated" }));
      return true;
    } catch (error: any) {
      dispatch(showToast({ severity: "error", summary: ERROR_MESSAGES.FAILED, detail: error?.data?.message || ERROR_MESSAGES.SOMETHING_WRONG }));
      return false;
    } finally {
      setPending(null);
      setSaving(false);
      running.current = false;
    }
  };

  if (isLoading) return <div className="prov-loading"><SolidSpinner size={18} label="Loading LLM Engine Setup" /></div>;
  if (isError) return <div role="alert"><SolidMessage severity="error">Could not load LLM Engine Setup.</SolidMessage></div>;
  if (!setting) {
    return <SolidMessage severity="warn">
      LLM Engine Setup is shown only to administrators who may view encrypted settings. Ask an administrator to change it.
    </SolidMessage>;
  }
  return <>
    {!setting.editable && <SolidMessage severity="info">This setting is read only here.</SolidMessage>}
    <LlmProvidersView config={config} canEdit={!!setting.editable} saving={saving} onCommit={commit} />
  </>;
}
