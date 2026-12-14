import React from "react";
import { useDispatch } from "react-redux";
import { Link, useSearchParams } from "react-router-dom";
import { solidPost } from "../../../../http/solidHttp";
import { useBulkUpdateSolidSettingsMutation, useGetSolidSettingsQuery } from "../../../../redux/api/solidSettingsApi";
import { getSettingsMap } from "../../../../helpers/settingsPayload";
import { showToast } from "../../../../redux/features/toastSlice";
import { SolidButton, SolidInput } from "../../../../components/shad-cn-ui";
import SolidXGenAiCodeBuilderConfigWidget from "../../../../components/core/extension/solid-core/settings/solidXGenAiCodeBuilderConfigWidget";
import "./AgentProvidersPage.css";

const SETTING_KEY = "solidXGenAiCodeBuilderConfig";

type AiConfig = {
  providers?: Record<string, { type?: string; apiKey?: string; name?: string }>;
  models?: { default?: { providerId?: string; model?: string }; fast?: { providerId?: string; model?: string } };
};
type TestResult = { ok: boolean; latencyMs?: number; model?: string; error?: string };

function parseConfig(value: unknown): AiConfig {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return parsed && typeof parsed === "object" ? parsed as AiConfig : {};
  } catch {
    return {};
  }
}

function errorText(error: unknown): string {
  const data = (error as any)?.response?.data ?? (error as any)?.data;
  const message = data?.message ?? data?.detail ?? (error instanceof Error ? error.message : "");
  return Array.isArray(message) ? message.join(" ") : String(message || "The request failed.");
}

/**
 * AI providers for AgentHub, without leaving AgentHub: the same editor as Settings > AI Settings, plus a
 * Test connection button that has AgentHub make one small call with each saved provider.
 */
export function AgentProvidersPage() {
  const dispatch = useDispatch();
  // ?tab=default or ?tab=fast opens the provider editor on that model, e.g. from the create dialog.
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const initialTab = requestedTab === "default" || requestedTab === "fast" ? requestedTab : undefined;
  const { data: settings, isLoading, isError, refetch } = useGetSolidSettingsQuery(undefined);
  const [bulkUpdate, { isLoading: saving }] = useBulkUpdateSolidSettingsMutation();
  const savedValue = getSettingsMap(settings)[SETTING_KEY];
  const canView = savedValue !== undefined;
  const [draft, setDraft] = React.useState<unknown>(undefined);
  const value = draft === undefined ? savedValue : draft;
  const dirty = draft !== undefined && JSON.stringify(parseConfig(draft)) !== JSON.stringify(parseConfig(savedValue));
  const saved = parseConfig(savedValue);
  const [testModels, setTestModels] = React.useState<Record<string, string>>({});
  const [testing, setTesting] = React.useState<string | null>(null);
  const [results, setResults] = React.useState<Record<string, TestResult>>({});

  const save = async () => {
    const formData = new FormData();
    formData.append("settings", JSON.stringify([{ key: SETTING_KEY, value: JSON.stringify(parseConfig(value)), type: "system" }]));
    try {
      await bulkUpdate({ data: formData }).unwrap();
      setDraft(undefined);
      setResults({});
      window.dispatchEvent(new CustomEvent("solid:settings-updated"));
      dispatch(showToast({ severity: "success", summary: "AI providers saved", detail: "Agents that use a changed provider switch to it automatically, usually within a minute." }));
      await refetch();
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Could not save AI providers", detail: errorText(error) }));
    }
  };

  const defaultModelFor = (providerId: string) => {
    const { default: main, fast } = saved.models ?? {};
    return main?.providerId === providerId ? main.model ?? "" : fast?.providerId === providerId ? fast.model ?? "" : "";
  };
  const test = async (providerId: string) => {
    const model = (testModels[providerId] ?? defaultModelFor(providerId)).trim();
    if (!model) {
      setResults((current) => ({ ...current, [providerId]: { ok: false, error: "Enter a model ID to test with." } }));
      return;
    }
    setTesting(providerId);
    try {
      const response = await solidPost("/agent-process/manager/providers/test", { providerId, model });
      setResults((current) => ({ ...current, [providerId]: response.data?.data ?? response.data }));
    } catch (error) {
      setResults((current) => ({ ...current, [providerId]: { ok: false, error: errorText(error) } }));
    } finally {
      setTesting(null);
    }
  };

  const savedProviders = Object.entries(saved.providers ?? {}).filter(([, entry]) => typeof entry?.apiKey === "string" && entry.apiKey.trim());

  return <main className="agent-providers">
    <header className="agent-providers__header">
      <div><h1>AI providers</h1><p>The model providers and default models AgentHub agents use. These are the same settings as Settings, under AI Settings.</p></div>
      <div className="agent-providers__actions">
        <Link to="/admin/core/settings">Open in Settings</Link>
        <SolidButton type="button" variant="secondary" disabled={!dirty || saving} onClick={() => setDraft(undefined)}>Discard</SolidButton>
        <SolidButton type="button" loading={saving} disabled={!dirty || saving} onClick={() => void save()}>Save</SolidButton>
      </div>
    </header>
    {isLoading ? <p className="agent-providers__hint">Loading…</p>
      : isError ? <p className="agent-providers__hint">Settings could not be loaded. Try refreshing this page.</p>
      : !canView ? <p className="agent-providers__hint">You need permission to view encrypted settings to manage AI providers. Ask an administrator.</p>
      : <>
        <section className="agent-providers__section">
          <SolidXGenAiCodeBuilderConfigWidget initialTab={initialTab} setting={{ key: SETTING_KEY }} value={value} settingsMap={getSettingsMap(settings)}
            formValues={{ [SETTING_KEY]: value }} editable updateValue={(_key: string, next: unknown) => setDraft(next)} updateFileValue={() => undefined} />
        </section>
        <section className="agent-providers__section" aria-labelledby="agent-providers-test-title">
          <h2 id="agent-providers-test-title">Test connection</h2>
          <p className="agent-providers__hint">AgentHub makes one short model call with the saved provider, the way an agent would.{dirty && " Save your changes first to test them."}</p>
          {!savedProviders.length ? <p className="agent-providers__hint">No saved provider has an API key yet.</p>
            : <div className="agent-providers__tests">{savedProviders.map(([providerId, entry]) => {
              const result = results[providerId];
              return <div className="agent-providers__test" key={providerId}>
                <strong>{entry.name || providerId}</strong>
                <SolidInput aria-label={`Model to test ${providerId} with`} placeholder="Model ID" value={testModels[providerId] ?? defaultModelFor(providerId)}
                  onChange={(event) => setTestModels((current) => ({ ...current, [providerId]: event.target.value }))} />
                <SolidButton type="button" size="sm" variant="secondary" loading={testing === providerId} disabled={dirty || testing !== null}
                  onClick={() => void test(providerId)}>Test</SolidButton>
                {result && <span role="status" className={result.ok ? "agent-providers__ok" : "agent-providers__fail"}>
                  {result.ok ? `Connected (${result.latencyMs} ms)` : result.error}</span>}
              </div>;
            })}</div>}
        </section>
      </>}
  </main>;
}
