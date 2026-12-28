import React from "react";
import { useDispatch } from "react-redux";
import { solidPatch } from "../../../../../http/solidHttp";
import { showToast } from "../../../../../redux/features/toastSlice";
import { errorMessage } from "../AgentToolActivationDialog";
import { EditorModal, Spinner } from "./EditorKit";
import { SchemaFieldsEditor } from "./SchemaFieldsEditor";
import { valuesLostBySchemaChange } from "./toolGroupConfiguration";
import { configurationFields, configurationValues, groupLabel, recordFrom, type ConfigurationField, type ToolGroupRecord } from "./toolsHubData";

/** Changes which settings a tool group asks for. Their values are filled in with ToolGroupConfigurationDialog. */
export function ToolGroupFieldsDialog({ group, onClose, onSaved, onApply }: {
  group: ToolGroupRecord; onClose: () => void; onSaved?: () => void;
  /** For a group that does not exist yet: takes the fields instead of saving them. */
  onApply?: (fields: ConfigurationField[]) => void;
}) {
  const dispatch = useDispatch();
  // The editor keeps the fields it opened with, even if the group is loaded again behind it.
  const [{ original, values }] = React.useState(() => ({ original: configurationFields(group), values: configurationValues(group) }));
  const [{ fields, isValid }, setEdited] = React.useState({ fields: original, isValid: true });
  const [showErrors, setShowErrors] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [leaving, setLeaving] = React.useState(false);

  const isDirty = JSON.stringify(fields) !== JSON.stringify(original);
  const lost = valuesLostBySchemaChange(original, fields, values);
  const goneKeys = original.map((field) => field.name).filter((name) => !fields.some((field) => field.name === name));
  const close = () => { if (saving) return; if (isDirty) setLeaving(true); else onClose(); };

  const save = async () => {
    if (saving) return;
    if (!isValid) { setShowErrors(true); return; }
    if (onApply) { onApply(fields); onClose(); return; }
    setSaving(true);
    try {
      const updated = recordFrom(await solidPatch(`/agent-tool-group/${group.id}`, { configurationSchema: JSON.stringify(fields) }));
      dispatch(showToast({ severity: "success", summary: "Fields saved", detail: updated?.configured === false ? "Now check the values and save them, so the tools can be published."
        : "Restart running agents that use these tools to apply the change." }));
      onSaved?.();
      onClose();
    } catch (error) {
      dispatch(showToast({ severity: "error", summary: "Fields not saved", detail: errorMessage(error) }));
      setSaving(false);
    }
  };

  return <EditorModal open title={`${groupLabel(group)} fields`} width="52rem" onClose={close}
    footer={leaving ? <><span className="agent-hub__meta tool-fields__leaving" role="alert">Discard your changes?</span>
      <button type="button" className="agent-hub__btn agent-hub__btn--ghost" onClick={() => setLeaving(false)}>Keep editing</button>
      <button type="button" className="agent-hub__btn agent-hub__btn--danger" onClick={onClose}>Discard changes</button></>
      : <><button type="button" className="agent-hub__btn agent-hub__btn--ghost" disabled={saving} onClick={close}>Cancel</button>
        <button type="button" className="agent-hub__btn agent-hub__btn--primary" disabled={saving || !isDirty} aria-busy={saving} onClick={() => void save()}>{saving && <Spinner />}Save fields</button></>}>
    <p className="agent-ed__modal-text">What these tools need to know, such as a URL or an account. You fill in the values afterwards.</p>
    <SchemaFieldsEditor initialFields={original} showErrors={showErrors} disabled={saving}
      onChange={(next, valid) => { setEdited({ fields: next, isValid: valid }); if (valid) setShowErrors(false); }}>
      {(lost.length > 0 || goneKeys.length > 0) && <div className="agent-ed__callout is-warn" role="status"><span className="agent-ed__row-copy">
        {lost.length > 0 && <span>Saving removes the values of: {lost.join(", ")}.</span>}
        {goneKeys.length > 0 && <span>Tools that read {goneKeys.join(", ")} need their code changed too.</span>}</span></div>}
    </SchemaFieldsEditor>
  </EditorModal>;
}
