/** Shared UI configuration; the backend remains responsible for validating all input and credentials. */
export type ConnectionKind = "provider" | "connection";
export const OAUTH = "oauth2_authorization_code";
export const API_KEY = "api_key";
export type AuthenticationType = typeof OAUTH | typeof API_KEY;
/** What the provider calls its key and where to create one. The key itself is never sent to the browser. */
/** Something the provider needs next to the key. A fixed field cannot change once a key has been verified with it. */
export type ApiKeyField = { name: string; label: string; type: "site" | "email" | "identifier"; placeholder?: string; fixed?: boolean };
export type CredentialFields = Record<string, string>;
export type ApiKeyInfo = { label: string; fields?: ApiKeyField[]; guide: { url: string; linkLabel: string; text: string } };
export const methodLabel = (type: AuthenticationType, key?: ApiKeyInfo | null) => type === API_KEY ? key?.label ?? "API key or token" : "OAuth sign-in";
export type ProviderOption = { id: number; name: string; slug?: string; code: string; authenticationTypes?: AuthenticationType[]; apiKey?: ApiKeyInfo | null };
export type Provider = ProviderOption & {
  description?: string | null; authenticationTypes: AuthenticationType[]; connectionCounts?: Partial<Record<AuthenticationType, number>>; clientId: string; authorizationUrl: string;
  tokenUrl: string; revocationUrl?: string | null; profileUrl: string; baseUrl: string; scopes: string; isActive: boolean;
};
export type Connection = {
  id: number; name: string; slug?: string; providerId: number; authenticationType?: AuthenticationType; apiKey?: ApiKeyInfo | null; credentialFields?: CredentialFields | null; provider?: { id: number; name: string; code?: string }; ownershipType: "personal" | "shared";
  status: string; hasCredential?: boolean; canRefresh?: boolean; providerActive?: boolean; remoteRevocationSupported?: boolean; accessTokenExpiresAt?: string | null; externalAccountName?: string | null;
  externalAccountId?: string | null; grantedScopes?: string | null; lastConnectedAt?: string | null; lastError?: string | null;
};
export type ProviderDraft = Omit<Provider, "id" | "description" | "revocationUrl" | "connectionCounts" | "apiKey"> & { description: string; revocationUrl: string; clientSecret: string };
export const endpointFields = [
  ["authorizationUrl", "Authorization URL"], ["tokenUrl", "Token URL"], ["revocationUrl", "Revocation URL"],
  ["profileUrl", "Account identity URL"], ["baseUrl", "API base URL"],
] as const;
/** Public definitions loaded from SolidX Core. Never include client credentials. */
export type ProviderDefinition = Pick<ProviderDraft, "name" | "code" | "description" | "scopes" | "authorizationUrl" | "tokenUrl" | "revocationUrl" | "profileUrl" | "baseUrl"> & {
  apiKey?: ApiKeyInfo; requiredScopes: string[]; pkce: boolean; refresh: "required" | "optional" | "none"; unknownExpiry: boolean; rotatingRefresh: boolean;
  configuration?: { endpointMode: "editable" | "tenant"; tenantDefault?: string; tenantLabel?: string };
  guide: { portal: string; portalLabel: string; docs: string; create: string; permissions: string; client: string; lifecycle: string; callbackNote?: string; links?: { label: string; url: string }[]; steps?: { title: string; text: string; links?: { label: string; url: string }[]; copies?: { label: string; value: string }[]; callback?: boolean; endpoints?: boolean; scopes?: boolean }[] };
};
export const findPreset = (definitions: ProviderDefinition[], code: string) => definitions.find(p => p.code === code);
export const presetOptions = (definitions: ProviderDefinition[]) => [...definitions.map(p => ({ value: p.code, label: p.name })), { value: "other", label: "Other" }];
export const otherProvider = (): ProviderDraft => ({
  name: "", code: "", description: "", authenticationTypes: [OAUTH], clientId: "", clientSecret: "",
  scopes: "openid", authorizationUrl: "", tokenUrl: "", revocationUrl: "", profileUrl: "", baseUrl: "", isActive: true,
});
export const newProvider = (definition?: ProviderDefinition): ProviderDraft => !definition ? otherProvider() : ({
  ...otherProvider(), name: definition.name, code: definition.code, description: definition.description,
  scopes: definition.scopes, authorizationUrl: definition.authorizationUrl, tokenUrl: definition.tokenUrl,
  profileUrl: definition.profileUrl, baseUrl: definition.baseUrl, revocationUrl: definition.revocationUrl,
});
export function tenantEndpoints(definition: ProviderDefinition, tenant: string) {
  const defaultTenant = definition.configuration?.tenantDefault;
  if (!defaultTenant) throw new Error("Provider does not configure a tenant");
  return { authorizationUrl: definition.authorizationUrl.replace("/" + defaultTenant + "/", "/" + tenant + "/"),
    tokenUrl: definition.tokenUrl.replace("/" + defaultTenant + "/", "/" + tenant + "/") };
}
export const missingScopes = (definitions: ProviderDefinition[], code: string, scopes: string) => (findPreset(definitions, code)?.requiredScopes ?? ["openid"]).filter(s => !scopes.trim().split(/\s+/).includes(s));
export const providerDraft = ({ connectionCounts: _counts, ...p }: Provider): ProviderDraft => ({ ...p, authenticationTypes: p.authenticationTypes ?? [OAUTH], description: p.description ?? "", clientId: p.clientId ?? "",
  authorizationUrl: p.authorizationUrl ?? "", tokenUrl: p.tokenUrl ?? "", revocationUrl: p.revocationUrl ?? "", profileUrl: p.profileUrl ?? "", scopes: p.scopes ?? "", clientSecret: "" });
/** Keep the server's order so an unchanged choice is not seen as an edit. */
export const toggleMethod = (types: AuthenticationType[], type: AuthenticationType) => ([OAUTH, API_KEY] as const).filter(t => t === type ? !types.includes(t) : types.includes(t));
export const validCode = (code: string) => /^[a-z][a-z0-9-]{0,63}$/.test(code);
export const modelPath = (kind: ConnectionKind) => kind === "provider" ? "external-connection-provider" : "external-connection";
export const controllerName = (kind: ConnectionKind) => kind === "provider" ? "ExternalConnectionProviderController" : "ExternalConnectionController";
export const hubPath = (kind: ConnectionKind) => `/admin/core/solid-core/${modelPath(kind)}/hub`;
export const editorPath = (kind: ConnectionKind, id: string | number) => `/admin/core/solid-core/${modelPath(kind)}/editor/${id}`;
export const permissionNames = [
  "external-connection:shared:create",
  ...["findMany", "findOne", "create", "update", "partialUpdate", "options", "callbackUrl", "definitions"].map(m => `ExternalConnectionProviderController.${m}`),
  ...["findMany", "findOne", "create", "update", "authorize", "refresh", "test", "revoke", "setCredential"].map(m => `ExternalConnectionController.${m}`),
];
export const statuses = ["pending", "connected", "expired", "error", "revoked"] as const;
export const statusLabel = (s: string) => s ? s[0].toUpperCase() + s.slice(1) : "Unknown";
export const statusTone = (s: string) => ["connected", "active"].includes(s) ? "ok" : ["pending", "expired"].includes(s) ? "warn" : s === "error" ? "err" : "muted";
export const formatDate = (date?: string | null) => date && Number.isFinite(Date.parse(date)) ? new Date(date).toLocaleString() : "—";
export const scopeLabel = (scope: string) => scope === "https://www.googleapis.com/auth/userinfo.email" ? "email" : scope === "https://www.googleapis.com/auth/userinfo.profile" ? "profile" : scope;
export const scopesOf = (scopes?: string | null) => Array.from(new Set((scopes ?? "").trim().split(/\s+/).filter(Boolean).map(scopeLabel)));
/** Preserve the sidebar selection and its hub action, not form-specific query parameters. */
export function menuContext(search: string) {
  const input = new URLSearchParams(search), output = new URLSearchParams();
  for (const key of ["menuItemId", "menuItemName", "actionId", "actionName"]) {
    const value = input.get(key); if (value) output.set(key, value);
  }
  return output.size ? `?${output}` : "";
}
export type LifecycleAction = "authorize" | "credential" | "test" | "refresh" | "revoke" | "rotate";
export const lifecycleInfo: Record<LifecycleAction, { title: string; description: string }> = {
  authorize: { title: "Connect / Reconnect", description: "Continue to the external provider to select your account and approve access. You will return to this connection." },
  credential: { title: "Enter key", description: "SolidX checks the key with the provider before saving it. If the check fails, nothing changes." },
  test: { title: "Test connection", description: "Verify access to the linked account. SolidX refreshes the access token if necessary." },
  refresh: { title: "Refresh token", description: "Request a fresh access token using the stored refresh token." },
  revoke: { title: "Revoke connection", description: "Remove the stored credentials and revoke the grant with the provider when supported. You will need to authorize again." },
  rotate: { title: "Rotate client secret", description: "Enter the new client secret from the provider. The old secret is never displayed." },
};

/** Connection controller method, and so the permission, behind each action. */
export const actionMethod = (action: LifecycleAction) => action === "credential" ? "setCredential" : action;
/** Wording depends on the method and on what is stored. */
export function actionInfo(action: LifecycleAction, record?: Pick<Connection, "authenticationType" | "hasCredential" | "remoteRevocationSupported">) {
  if (action === "credential" && record?.hasCredential) return { ...lifecycleInfo.credential, title: "Replace key" };
  if (action === "revoke" && record?.authenticationType === API_KEY) return { title: "Disconnect", description: "Remove the stored key from SolidX. The key keeps working until you delete it at the provider." };
  if (action === "revoke" && record?.remoteRevocationSupported === false) return { title: "Disconnect locally", description: "Remove the stored credentials from SolidX. To revoke the remote grant, remove the app in the provider settings." };
  if (action === "test" && record?.authenticationType === API_KEY) return { ...lifecycleInfo.test, description: "Verify that the stored key still works and belongs to the linked account." };
  return lifecycleInfo[action];
}
/** A chosen expiry date means the end of that day, in the user's time zone. */
export const credentialPayload = (secret: string, expires: string, fields: CredentialFields = {}) => ({ secret: secret.trim(), ...(Object.keys(fields).length ? { fields: Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, value.trim()])) } : {}), ...(expires ? { expiresAt: new Date(`${expires}T23:59:59`).toISOString() } : {}) });

/** Core's own fixed messages about the site or email. Any other server text stays hidden. */
export const credentialFieldError = (body: unknown) => {
  const { data, message } = (body ?? {}) as { data?: { message?: unknown }; message?: unknown };
  return [data?.message, message].find((m): m is string => typeof m === "string" && /^(?:Enter a valid [\w ]{1,60}|No supported site was found at this address|The [\w ]{1,60} cannot be changed; create a new connection)$/.test(m));
};
/** Labels of what still has to be filled in before the key can be checked. */
export const missingKeyInput = (info: ApiKeyInfo | null | undefined, secret: string, fields: CredentialFields) => [
  ...(info?.fields ?? []).filter(f => !fields[f.name]?.trim()).map(f => f.label), ...(secret.trim() ? [] : [info?.label ?? "API key or token"])];
export const keyInputStarted = (secret: string, fields: CredentialFields) => Boolean(secret.trim()) || Object.values(fields).some(v => v.trim());

export type ConnectionDraft = { name: string; slug?: string; providerId: string; authenticationType: AuthenticationType | ""; ownershipType: "personal" | "shared" };
/** Explicit payloads keep immutable fields and the client secret out of ordinary updates. */
export function providerSavePayload(draft: ProviderDraft, creating: boolean) {
  const oauth = draft.authenticationTypes.includes(OAUTH);
  const editable = { name: draft.name, description: draft.description || null, isActive: draft.isActive, authenticationTypes: draft.authenticationTypes };
  return creating ? { ...editable, ...(draft.slug?.trim() ? { slug: draft.slug.trim() } : {}), code: draft.code, baseUrl: draft.baseUrl,
    ...(oauth ? { clientId: draft.clientId, clientSecret: draft.clientSecret, scopes: draft.scopes, authorizationUrl: draft.authorizationUrl, tokenUrl: draft.tokenUrl,
      revocationUrl: draft.revocationUrl || null, profileUrl: draft.profileUrl } : {}) } : editable;
}
export function connectionSavePayload(draft: ConnectionDraft, creating: boolean) {
  return creating ? { name: draft.name, ...(draft.slug?.trim() ? {slug: draft.slug.trim()} : {}), providerId: Number(draft.providerId), ...(draft.authenticationType ? { authenticationType: draft.authenticationType } : {}), ownershipType: draft.ownershipType } : { name: draft.name };
}
export function connectionLifecycleActions(record?: Pick<Connection, "hasCredential" | "status" | "canRefresh" | "providerActive" | "authenticationType">): LifecycleAction[] {
  if (record?.providerActive === false) return record.hasCredential ? ["revoke"] : [];
  if (record?.authenticationType === API_KEY) return record.hasCredential && record.status !== "revoked" ? ["test", "credential", "revoke"] : ["credential"];
  if (!record?.hasCredential || record.status === "revoked") return ["authorize"];
  return [...(record.canRefresh === false && ["expired", "error"].includes(record.status) ? ["authorize"] as const : []),
    "test", ...(record.canRefresh !== false ? ["refresh"] as const : []), "revoke"];
}

export const ACTIVITY_PAGE_SIZE = 25;
export const emptyActivityFilters = { providerSlug: "", connectionSlug: "", status: "", eventType: "", actorUserId: "", from: "", to: "" };
const day = (s:string, next=false) => { const d=new Date(`${s}T00:00:00`); if(next)d.setDate(d.getDate()+1); return d.toISOString(); };
export function activityQuery(filters: typeof emptyActivityFilters, offset: number, connectionSlug?: string) {
  const p = new URLSearchParams({limit:String(ACTIVITY_PAGE_SIZE),offset:String(offset)});
  for (const [key, value] of Object.entries(filters)) if(value) p.set(key,key==="from"?day(value):key==="to"?day(value,true):value);
  if(connectionSlug)p.set("connectionSlug",connectionSlug);
  return p.toString();
}
