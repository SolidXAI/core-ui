import { useMemo, useState, type ComponentType } from "react";
import { useDispatch } from "react-redux";
import { ERROR_MESSAGES } from "../../../../../constants/error-messages";
import { getExtensionComponent } from "../../../../../helpers/registry";
import { extractSettingsList, getSettingsMap, type AdminSettingDefinition } from "../../../../../helpers/settingsPayload";
import { useBulkUpdateSolidSettingsMutation, useGetSolidSettingsQuery } from "../../../../../redux/api/solidSettingsApi";
import { showToast } from "../../../../../redux/features/toastSlice";
import { SolidButton, SolidMessage, SolidPanel, SolidSpinner } from "../../../../../components/shad-cn-ui";

/** The setting that holds the LLM providers (OpenAI, Anthropic, ...), their API keys and the model choices. */
export const LLM_ENGINE_SETTING = "solidXGenAiCodeBuilderConfig";

const serialize = (value: unknown) => value === null || value === undefined ? "" : typeof value === "string" ? value : JSON.stringify(value);

/**
 * "LLM Engine Setup" on the Providers page: the same setting and the same editor as SolidX's Settings screen (this is
 * the SolidX native agent's and the code builder's own model setup, not the ACP CLIs'), saved the same way.
 *
 * Who may see or change it is decided by SolidX core, as on the Settings screen: the setting is encrypted, so core sends it
 * only to users allowed to view encrypted settings, and refuses a save from anyone else. Nothing is decided here.
 */
export function LlmEngineSetupPanel() {
  const dispatch = useDispatch();
  const { data: response, isLoading, isError, refetch } = useGetSolidSettingsQuery(undefined);
  const [bulkUpdate] = useBulkUpdateSolidSettingsMutation();
  const [draft, setDraft] = useState<unknown>(undefined);  // what the editor holds until it is saved; undefined: untouched
  const [saving, setSaving] = useState(false);

  const setting = useMemo<AdminSettingDefinition | undefined>(
    () => extractSettingsList(response).find(item => item.key === LLM_ENGINE_SETTING), [response]);
  const settingsMap = useMemo(() => getSettingsMap(response), [response]);
  const saved = settingsMap[LLM_ENGINE_SETTING] ?? setting?.value ?? null;
  const value = draft !== undefined ? draft : saved;
  const changed = draft !== undefined && serialize(draft) !== serialize(saved);

  const save = async () => {
    if (!setting || !changed) return;
    setSaving(true);
    try {
      const form = new FormData();
      form.append("settings", JSON.stringify([{ key: LLM_ENGINE_SETTING, value: serialize(draft), type: "system" }]));
      const result = await bulkUpdate({ data: form }).unwrap();
      if (result?.statusCode === 200) {
        dispatch(showToast({ severity: "success", summary: "Updated", detail: "LLM Engine Setup updated" }));
        if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("solid:settings-updated"));
        setDraft(undefined);
        await refetch();
      } else {
        dispatch(showToast({ severity: "error", summary: ERROR_MESSAGES.FAILED, detail: ERROR_MESSAGES.SOMETHING_WRONG }));
      }
    } catch (error: any) {
      dispatch(showToast({ severity: "error", summary: ERROR_MESSAGES.FAILED, detail: error?.data?.message || ERROR_MESSAGES.SOMETHING_WRONG }));
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) return <div className="prov-loading"><SolidSpinner size={18} label="Loading LLM Engine Setup" /></div>;
  if (isError) return <div role="alert"><SolidMessage severity="error">Could not load LLM Engine Setup.</SolidMessage></div>;
  if (!setting) {
    return <SolidMessage severity="warn">
      LLM Engine Setup is shown only to administrators who may view encrypted settings. Ask an administrator to change it.
    </SolidMessage>;
  }

  const Editor = getExtensionComponent(setting.settingsWidget || "") as ComponentType<any> | null;
  return <SolidPanel className="prov-llm" header={<div className="prov-detail-head">
      <div>
        <h2>{setting.label || "LLM Engine Setup"}</h2>
        <p>{setting.helpText || setting.description || "AI providers, their API keys and the model assignments."}</p>
      </div>
      <SolidButton type="button" size="sm" onClick={() => void save()} disabled={!changed || !setting.editable || saving} loading={saving}>
        Save
      </SolidButton>
    </div>}>
    {!Editor
      ? <SolidMessage severity="error">{`The editor "${setting.settingsWidget ?? ""}" for this setting is not registered.`}</SolidMessage>
      : !setting.editable
        ? <SolidMessage severity="info">This setting is read only here.</SolidMessage>
        : <Editor setting={setting} value={value} settingsMap={settingsMap} formValues={{ [LLM_ENGINE_SETTING]: value }}
            editable updateValue={(_key: string, next: unknown) => setDraft(next)} updateFileValue={() => undefined} />}
  </SolidPanel>;
}
