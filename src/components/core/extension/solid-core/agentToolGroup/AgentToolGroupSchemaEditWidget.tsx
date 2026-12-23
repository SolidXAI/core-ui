import { valuesLostBySchemaChange } from "../../../../../routes/pages/admin/core/agent-hub/toolGroupConfiguration";
import { configurationFields, configurationValues } from "../../../../../routes/pages/admin/core/agent-hub/toolsHubData";
import type { SolidFormFieldWidgetProps } from "../../../../../types/solid-core";
import { SolidMessage } from "../../../../shad-cn-ui/SolidMessage";
import { DefaultJsonFormEditWidget } from "../../../form/fields/SolidJsonField";

function isJson(text: unknown): boolean {
  if (typeof text !== "string" || !text.trim()) return true;
  try { JSON.parse(text); return true; } catch { return false; }
}

/** JSON editor for a tool group's settings. Says which saved values the change removes, before it is saved. */
export function AgentToolGroupSchemaEditWidget(props: SolidFormFieldWidgetProps) {
  const { formik, fieldContext } = props;
  const edited = formik.values[fieldContext.field.attrs.name];
  // Half-typed JSON says nothing about the result yet, and cannot be saved either.
  const lost = isJson(edited)
    ? valuesLostBySchemaChange(configurationFields(fieldContext.data ?? {}), configurationFields({ configurationSchema: edited }), configurationValues(fieldContext.data ?? {}))
    : [];
  return <>
    <DefaultJsonFormEditWidget {...props} />
    {lost.length > 0 && <SolidMessage severity="warn" className="mt-2" text={`Saving removes the saved values for: ${lost.join(", ")}. Every agent that uses this group loses them.`} />}
  </>;
}
