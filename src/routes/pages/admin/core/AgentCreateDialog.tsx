import React from "react";
import { Link } from "react-router-dom";
import { solidGet, solidPost } from "../../../../http/solidHttp";
import { SolidButton, SolidDialog, SolidDialogBody, SolidInput } from "../../../../components/shad-cn-ui";
import { SolidMaterialSymbol } from "../../../../components/common/SolidMaterialSymbol";
import { AgentHubModuleField, type AgentHubModule } from "./AgentHubModuleField";
import "./AgentCreateDialog.css";

type AgentTemplate = { key: string; title: string; description: string; iconName: string };
type TemplatesResponse = { templates: AgentTemplate[]; defaultModule: string | null; mainModelReady?: boolean };
export type CreatedAgent = { id: number; missing: { kind: string; name: string }[] };

function errorMessage(error: unknown): string {
  const data = (error as any)?.response?.data;
  const message = data?.message ?? data?.error ?? (error instanceof Error ? error.message : "");
  return Array.isArray(message) ? message.join(" ") : String(message || "The agent could not be created.");
}

/**
 * The short way to start an agent: a name, an optional description and a template. Core fills in the default
 * model, the creator's roles and the default module, so the editor opens on a draft that can be tested at once.
 */
export function AgentCreateDialog({ open, onCreated, onCancel, onUseFullForm }: {
  open: boolean;
  onCreated: (agent: CreatedAgent) => void;
  onCancel: () => void;
  onUseFullForm: () => void;
}) {
  const [catalog, setCatalog] = React.useState<TemplatesResponse | null>(null);
  const [loadError, setLoadError] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [templateKey, setTemplateKey] = React.useState("blank");
  const [module, setModule] = React.useState<AgentHubModule | null>(null);
  const [error, setError] = React.useState("");
  const [creating, setCreating] = React.useState(false);

  React.useEffect(() => {
    if (!open || catalog) return;
    let active = true;
    solidGet("/agent-registry/templates")
      .then((response) => { if (active) setCatalog(response.data?.data ?? response.data); })
      .catch((reason) => { if (active) setLoadError(errorMessage(reason)); });
    return () => { active = false; };
  }, [open, catalog]);

  const needsModule = catalog !== null && !catalog.defaultModule;
  const create = async () => {
    if (!title.trim()) { setError("Give the agent a name."); return; }
    if (needsModule && !module) { setError("Choose the module this agent belongs to."); return; }
    setError("");
    setCreating(true);
    try {
      const response = await solidPost("/agent-registry/from-template", {
        templateKey, title: title.trim(), description: description.trim() || undefined,
        ...(needsModule && module ? { moduleId: module.id } : {}),
      });
      const result = response.data?.data ?? response.data;
      const id = Number(result?.agent?.id);
      if (!id) throw new Error("The agent was created, but its ID was not returned.");
      onCreated({ id, missing: Array.isArray(result?.missing) ? result.missing : [] });
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setCreating(false);
    }
  };

  return <SolidDialog open={open} onOpenChange={(next) => { if (!next && !creating) onCancel(); }} header="New agent"
    style={{ width: "min(40rem, 94vw)" }} footer={<div className="agent-create__footer">
      <SolidButton type="button" variant="ghost" disabled={creating} onClick={onUseFullForm}>Use the full form</SolidButton>
      <span className="agent-create__spacer" />
      <SolidButton type="button" variant="secondary" disabled={creating} onClick={onCancel}>Cancel</SolidButton>
      <SolidButton type="button" loading={creating} disabled={creating || !catalog || catalog.mainModelReady === false} onClick={() => void create()}>Create agent</SolidButton>
    </div>}>
    <SolidDialogBody><form className="agent-create" onSubmit={(event) => { event.preventDefault(); void create(); }}>
      <label className="agent-create__field"><span>Name *</span>
        <SolidInput autoFocus value={title} placeholder="e.g. Support assistant" onChange={(event) => setTitle(event.target.value)} /></label>
      <label className="agent-create__field"><span>Description <small>Optional</small></span>
        <SolidInput value={description} placeholder="What does this agent help with?" onChange={(event) => setDescription(event.target.value)} /></label>
      {needsModule && <AgentHubModuleField className="agent-create__field" value={module} onChange={setModule} clearable={false} required />}
      <fieldset className="agent-create__templates"><legend>Start from</legend>
        {loadError ? <p className="agent-create__error" role="alert">Templates could not be loaded. {loadError}</p>
          : !catalog ? <p className="agent-create__hint">Loading templates…</p>
          : catalog.templates.map((template) => <label key={template.key} className={`agent-create__template${templateKey === template.key ? " is-selected" : ""}`}>
            <input type="radio" name="agent-template" value={template.key} checked={templateKey === template.key} onChange={() => setTemplateKey(template.key)} />
            <SolidMaterialSymbol name={template.iconName} size={22} aria-hidden="true" />
            <span><strong>{template.title}</strong><small>{template.description}</small></span>
          </label>)}
      </fieldset>
      {catalog?.mainModelReady === false
        ? <div className="agent-create__notice" role="alert"><strong>Choose a default main model first</strong>
          <span>New agents start with it. Pick one, from a provider that has an API key, then come back here.</span>
          <Link to="/admin/core/solid-core/agent-hub/providers?tab=default">Open AI providers, Main Model</Link></div>
        : <p className="agent-create__hint">The agent uses the default main model from Settings, and people with your roles can use it. You can change both in the editor.</p>}
      {error && <p className="agent-create__error" role="alert">{error}</p>}
      <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
    </form></SolidDialogBody>
  </SolidDialog>;
}
