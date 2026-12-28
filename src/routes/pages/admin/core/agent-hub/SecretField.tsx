import React from "react";
import { ChevronDown, Eye, EyeOff, KeyRound } from "lucide-react";
import { solidGet, solidPatch, solidPost } from "../../../../../http/solidHttp";
import { createSolidEntityApi } from "../../../../../redux/api/solidEntityApi";
import {
  SolidDropdownMenu, SolidDropdownMenuContent, SolidDropdownMenuItem, SolidDropdownMenuRadioGroup, SolidDropdownMenuRadioItem, SolidDropdownMenuSeparator, SolidDropdownMenuTrigger,
} from "../../../../../components/shad-cn-ui";
import { isPastedSecret, secretKeyFor, secretModuleOf, secretTarget, type PastedSecret } from "./toolGroupSecrets";
import { groupLabel, recordFrom, SECRETS_LIST_PATH, type ConfigurationField, type ToolGroupRecord } from "./toolsHubData";

export const secretApi = createSolidEntityApi("secret");
const SECRETS_QUERY = "offset=0&limit=1000&fields[0]=id&fields[1]=key&fields[2]=displayName";

type SecretOption = { id: number; key: string; displayName?: string };

const fieldLabel = (field: ConfigurationField) => field.displayName || field.name;
const baseKeyOf = (group: ToolGroupRecord, field: ConfigurationField) => secretKeyFor(group.name ?? "", fieldLabel(field));

/**
 * One box for a secret setting. Empty, it takes a pasted value; set, it shows which Secret is used. A saved Secret can
 * be picked at any time. A pasted value stays in the form until the configuration is saved.
 */
export function SecretField({ group, field, value, error, disabled, onChange }: {
  group: ToolGroupRecord; field: ConfigurationField; value: unknown; error?: string; disabled: boolean; onChange: (value: unknown) => void;
}) {
  const label = fieldLabel(field);
  const hintId = React.useId();
  const [revealed, setRevealed] = React.useState(false);
  const [replacing, setReplacing] = React.useState(false);
  const secrets = secretApi.useGetSolidEntitiesQuery(SECRETS_QUERY, { refetchOnMountOrArgChange: true });
  const options = (secrets.data?.records ?? []) as SecretOption[];
  // A secret added in another tab shows up when the user comes back.
  const { refetch } = secrets;
  React.useEffect(() => {
    const refresh = () => { void refetch(); };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refetch]);

  const pasted = isPastedSecret(value) ? value.pasted : "";
  const chosen = isPastedSecret(value) ? "" : String(value ?? "");
  const kept = isPastedSecret(value) ? value.keep ?? "" : "";
  const isMissing = Boolean(chosen && secrets.data && !options.some((secret) => `$${secret.key}` === chosen));
  const target = secretTarget(baseKeyOf(group, field), kept, options.map((secret) => secret.key));

  const choose = (next: unknown) => { setReplacing(false); setRevealed(false); onChange(next); };
  const hint = pasted.trim()
    ? <>
      {target.replaces ? "Replaces the value of " : "Saved encrypted as "}
      <span className="agent-ed__mono-name">{target.key}</span>
      {target.replaces && " everywhere it is used"}
      .
    </>
    : kept ? <>Nothing changes until you paste a new value. <button type="button" className="agent-ed__link" disabled={disabled} onClick={() => choose(kept)}>Keep {kept.slice(1)}</button></>
    : null;

  return <div className="agent-ed__field" role="group" aria-label={label}>
    <span className="agent-ed__label">{label}{field.required && <b aria-hidden="true"> *</b>}</span>
    <div className="secret-field" data-invalid={Boolean(error) || isMissing || undefined} data-disabled={disabled || undefined}>
      <KeyRound size={14} aria-hidden="true" />
      {chosen ? <>
        <span className="agent-ed__mono-name secret-field__name" title={chosen.slice(1)}>{chosen.slice(1)}</span>
        {!disabled &&
          <button
            type="button" className="secret-field__action" aria-label={`Replace the value of ${label}`}
            onClick={() => { setReplacing(true); onChange({ pasted: "", keep: chosen }); }}
          >
            Replace
          </button>}
      </> : <>
        {/* A text area, because an input drops the line breaks of a pasted certificate or private key. */}
        <textarea
          rows={1} className={revealed || !pasted ? undefined : "is-masked"} value={pasted} disabled={disabled}
          autoFocus={replacing} aria-label={label} aria-invalid={Boolean(error)} aria-describedby={hintId}
          placeholder={disabled ? "Not set" : field.placeholder || "Paste the value"} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
          onChange={(event) => onChange({ pasted: event.target.value, ...(kept && { keep: kept }) })}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
        {pasted &&
          <button
            type="button" className="agent-ed__icon-btn" aria-label={revealed ? "Hide value" : "Show value"}
            title={revealed ? "Hide value" : "Show value"} onClick={() => setRevealed(!revealed)}
          >
          {revealed ? <EyeOff size={14} /> : <Eye size={14} />}</button>}
      </>}
      {!disabled && <SolidDropdownMenu>
        <SolidDropdownMenuTrigger asChild>
          <button type="button" className="secret-field__action secret-field__saved" aria-label={`Use a saved secret for ${label}`}>
            {chosen ? "Change" : "Use saved"}
            <ChevronDown size={13} aria-hidden="true" />
          </button>
        </SolidDropdownMenuTrigger>
        <SolidDropdownMenuContent align="end" sideOffset={8} className="agent-hub agent-ed__menu secret-field__menu">
          {options.length ? <SolidDropdownMenuRadioGroup value={chosen || kept} onValueChange={choose}>
            {options.map((secret) => <SolidDropdownMenuRadioItem key={secret.id} value={`$${secret.key}`}>
              <span className="agent-ed__mono-name">{secret.key}</span>
              {secret.displayName?.trim() && secret.displayName !== secret.key && <span className="agent-hub__hint">{secret.displayName}</span>}
            </SolidDropdownMenuRadioItem>)}
          </SolidDropdownMenuRadioGroup>
          : <SolidDropdownMenuItem disabled>
            {secrets.isError ? "Secrets could not be loaded" : secrets.isLoading ? "Loading secrets…" : "No saved secrets yet"}
          </SolidDropdownMenuItem>}
          <SolidDropdownMenuSeparator />
          {!field.required && (chosen || kept) && <SolidDropdownMenuItem onSelect={() => choose("")}>Use no secret</SolidDropdownMenuItem>}
          <SolidDropdownMenuItem asChild><a href={SECRETS_LIST_PATH} target="_blank" rel="noopener noreferrer">Manage secrets</a></SolidDropdownMenuItem>
        </SolidDropdownMenuContent>
      </SolidDropdownMenu>}
    </div>
    {hint && <span className="agent-hub__hint" id={hintId}>{hint}</span>}
    {isMissing && <span className="agent-ed__error" role="alert">This secret no longer exists. Replace it or pick another one.</span>}
    {error && <span className="agent-ed__error" role="alert">{error}</span>}
  </div>;
}

/** Saves the pasted values as Secrets, one by one, and returns the values with their keys instead. Tells the caller about each, so a retry does not save it twice. */
export async function savePastedSecrets(group: ToolGroupRecord, fields: ConfigurationField[], values: Record<string, unknown>,
  onStored: (name: string, reference: string) => void): Promise<Record<string, unknown>> {
  const result = { ...values };
  const pending = fields.filter((field) => isPastedSecret(values[field.name]));
  if (!pending.length) return result;
  const [list, detail] = await Promise.all([
    solidGet(`/secret?${SECRETS_QUERY}`),
    // A group that does not exist yet has no tools to take the module from.
    group.id ? solidGet(`/agent-tool-group/${group.id}?populate[0]=module&populate[1]=tools.module`) : undefined,
  ]);
  const existing = [...((list.data?.data?.records ?? list.data?.records ?? []) as SecretOption[])];
  const moduleUserKey = secretModuleOf(recordFrom(detail));
  for (const field of pending) {
    const { pasted, keep } = values[field.name] as PastedSecret;
    const { key, replaces } = secretTarget(baseKeyOf(group, field), keep, existing.map((secret) => secret.key));
    if (replaces) await solidPatch(`/secret/${existing.find((secret) => secret.key === key)!.id}`, { value: pasted });
    else {
      const label = fieldLabel(field);
      const saved = recordFrom(await solidPost("/secret", {
        key, value: pasted, displayName: group.id ? `${groupLabel(group)}: ${label}` : label, description: group.id ? `Used by the ${groupLabel(group)} tool group.` : "Used by a tool group.",
        valueType: "string", status: "active", redact: true, moduleUserKey,
      }));
      existing.push({ id: saved?.id ?? 0, key });
    }
    result[field.name] = `$${key}`;
    onStored(field.name, `$${key}`);
  }
  return result;
}
