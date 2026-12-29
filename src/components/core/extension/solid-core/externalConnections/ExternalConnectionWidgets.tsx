import { useEffect, useState } from "react";
import { getSession } from "../../../../../adapters/auth";
import { env } from "../../../../../adapters/env";
import { DefaultShortTextFormEditWidget, DefaultShortTextFormViewWidget } from "../../../form/fields/SolidShortTextField";
import { DefaultSelectionStaticFormViewWidget } from "../../../form/fields/SolidSelectionStaticField";
import { SolidButton, SolidDialogBody, SolidDialogFooter, SolidDialogHeader, SolidDialogTitle, SolidDialogClose } from "../../../../shad-cn-ui";
import { useDispatch } from "react-redux";
import { closePopup } from "../../../../../redux/features/popupSlice";

import { externalConnectionReturnKey, externalConnectionCompletionPath } from "../../../../../helpers/externalConnectionNavigation";

async function request(path: string, method = "GET", body?: object) {
    const session = await getSession();
    if (!session?.user?.accessToken) throw new Error("Sign in again to continue.");
    const response = await fetch(`${env("NEXT_PUBLIC_BACKEND_API_URL")}/api/${path}`, {
        method, credentials: "include",
        headers: { Authorization: `Bearer ${session.user.accessToken}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw new Error("Request unsuccessful. Check the connection configuration and permissions.");
    const payload = await response.json();
    return payload.data ?? payload;
}

function CallbackUrl({ code }: { code: string }) {
    const [url, setUrl] = useState("");
    const [message, setMessage] = useState("");
    useEffect(() => {
        setUrl(""); setMessage("");
        if (!/^[a-z][a-z0-9-]{0,63}$/.test(code || "")) return;
        let active = true;
        const timer = window.setTimeout(() => {
            request(`external-connection-provider/callback-url?code=${encodeURIComponent(code)}`)
                .then(data => { if (active) setUrl(data.callbackUrl); })
                .catch(() => { if (active) setMessage("Callback URL unavailable. Check server callback configuration."); });
        }, 350);
        return () => { active = false; window.clearTimeout(timer); };
    }, [code]);
    return <div className="mt-2 text-sm">
        {url && <><div className="font-medium">OAuth redirect URI</div><code className="break-all">{url}</code>
            <SolidButton type="button" variant="surface" label="Copy" onClick={async () => {
                try { await navigator.clipboard.writeText(url); setMessage("Copied"); }
                catch { setMessage("Select and copy the URL above."); }
            }} /></>}
        {message && <div role="status">{message}</div>}
    </div>;
}
export function ExternalProviderCodeEdit(props: any) {
    return <><DefaultShortTextFormEditWidget {...props} /><CallbackUrl code={props.formik.values.code} /></>;
}
export function ExternalProviderCodeView(props: any) {
    return <><DefaultShortTextFormViewWidget {...props} /><CallbackUrl code={props.formik?.values?.code ?? props.fieldContext?.data?.code} /></>;
}

export function ExternalProviderRelationView({ formik, fieldContext }: any) {
    const value = formik.values.provider || fieldContext.data?.provider;
    return <div><div className="form-field-label">Provider</div><div>{value?.name || value?.solidManyToOneLabel || "—"}</div></div>;
}
export function ExternalProviderRelationEdit(props: any) {
    const { formik, fieldContext } = props;
    const existing = Boolean(fieldContext.data?.id) || fieldContext.field.attrs.readonly;
    const [options, setOptions] = useState<any[]>([]);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(!existing);
    useEffect(() => {
        if (existing) return;
        let active = true;
        async function load() {
            try {
                const rows: any[] = [];
                for (let offset = 0; ; offset += 100) {
                    const page = await request(`external-connection-provider/options?limit=100&offset=${offset}`);
                    if (!active) return;
                    rows.push(...page.records);
                    if (rows.length >= page.meta.totalRecords || page.records.length < 100) break;
                }
                setOptions(rows);
            } catch { if (active) setError("Unable to load active providers."); }
            finally { if (active) setLoading(false); }
        }
        load();
        return () => { active = false; };
    }, [existing]);
    if (existing || fieldContext.readOnly) return <ExternalProviderRelationView {...props} />;
    return <div>
        <label htmlFor="external-provider" className="form-field-label">Provider *</label>
        <select id="external-provider" className="block w-full rounded border p-2 bg-transparent" disabled={loading} value={formik.values.provider?.solidManyToOneValue || ""}
            onBlur={() => formik.setFieldTouched("provider", true)}
            onChange={e => {
                const item = options.find(p => String(p.id) === e.target.value);
                formik.setFieldValue("provider", item ? { ...item, solidManyToOneLabel: item.name, solidManyToOneValue: item.id } : {});
            }}>
            <option value="">{loading ? "Loading providers…" : "Select an active provider"}</option>
            {options.map(p => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
        </select>
        {error && <div role="alert">{error}</div>}
        {formik.touched.provider && formik.errors.provider && <div role="alert">{String(formik.errors.provider)}</div>}
    </div>;
}
export function ExternalConnectionStatusView(props: any) {
    const expiry = props.fieldContext.data?.accessTokenExpiresAt;
    return <><DefaultSelectionStaticFormViewWidget {...props} />
        {expiry && <div className="text-sm">Access token expires: {new Date(expiry).toLocaleString()}</div>}
    </>;
}
export function ExternalConnectionCard({ rowData }: any) {
    const provider = rowData.code !== undefined;
    return <article className="p-4 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
            <span className="font-semibold break-all">{rowData.name}</span>
            <span className="rounded-full border px-2 py-1 text-xs capitalize">{provider ? (rowData.isActive ? "Active" : "Inactive") : rowData.status}</span>
        </div>
        <div className="text-sm">{provider ? rowData.code : rowData.provider?.name || rowData.ownershipType}</div>
        <div className="text-sm break-all">{provider ? rowData.description : rowData.externalAccountName}</div>
    </article>;
}

export function externalConnectionFormLayout(event: any) {
    const layout = event.formViewLayout;
    const data = event.formData;
    const existing = Boolean(data?.id);
    const provider = event.viewMetadata?.model?.singularName === "externalConnectionProvider" ||
        layout.attrs?.name === "external-provider-form";
    const immutable = provider ? ["code", "authenticationTypes", "clientId", "authorizationUrl", "tokenUrl", "revocationUrl", "profileUrl", "baseUrl", "scopes"] : ["provider", "authenticationType", "ownershipType", "status", "grantedScopes", "externalAccountId", "externalAccountName", "lastConnectedAt", "lastError"];
    const createHidden = ["status", "grantedScopes", "externalAccountId", "externalAccountName", "lastConnectedAt", "lastError"];
    const transform = (node: any): any => {
        const name = node.attrs?.name;
        if (node.type === "field" && ((provider && existing && name === "clientSecret") || (!provider && !existing && createHidden.includes(name)))) return null;
        const children = node.children?.map(transform).filter(Boolean);
        if (node.type === "group" && children?.length === 0) return null;
        return { ...node, attrs: { ...node.attrs, ...(node.type === "field" && existing && immutable.includes(name) ? { readonly: true } : {}) }, ...(children ? { children } : {}) };
    };
    const updated = transform(layout);
    updated.attrs.formButtons = (layout.attrs.formButtons || []).filter((button: any) => {
        if (!existing) return false;
        // Keys are entered in the connection editor, never through this form.
        if (data.authenticationType === "api_key" && ["ExternalConnectionAuthorize", "ExternalConnectionRefresh"].includes(button.attrs.action)) return false;
        if (button.attrs.action === "ExternalConnectionRefresh") return data.hasCredential && data.canRefresh !== false && data.status !== "revoked";
        if (["ExternalConnectionTest", "ExternalConnectionRevoke"].includes(button.attrs.action)) return data.hasCredential && data.status !== "revoked";
        if (button.attrs.action === "ExternalConnectionAuthorize") return !data.hasCredential || (data.canRefresh === false && ["expired", "error"].includes(data.status));
        return true;
    });
    return { layoutChanged: true, newLayout: updated };
}

const lifecycle: Record<string, { label: string; endpoint: string; description: string }> = {
    ExternalConnectionAuthorize: { label: "Connect / Reconnect", endpoint: "authorize", description: "Continue to the external provider and approve access." },
    ExternalConnectionRefresh: { label: "Refresh token", endpoint: "refresh", description: "Request a fresh access token using the managed connection." },
    ExternalConnectionTest: { label: "Test connection", endpoint: "test", description: "Verify the connection against the external provider." },
    ExternalConnectionRevoke: { label: "Revoke connection", endpoint: "revoke", description: "Revoke this connection and remove its stored credentials. Reconnecting will require authorization." },
    ExternalProviderRotateSecret: { label: "Rotate client secret", endpoint: "", description: "Enter the replacement client secret. The existing secret is never displayed." },
};
export function ExternalConnectionAction({ action, params, formik }: any) {
    const config = lifecycle[action];
    const dispatch = useDispatch();
    const [secret, setSecret] = useState("");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [done, setDone] = useState(false);
    const rotate = action === "ExternalProviderRotateSecret";
    if (!config) return null;
    const run = async () => {
        setBusy(true); setMessage("");
        try {
            const id = String(params?.id);
            if (!/^\d+$/.test(id)) throw new Error("Save the record first.");
            if (formik?.dirty) throw new Error("Save or discard your edits before continuing.");
            const result = rotate
                ? await request(`external-connection-provider/${id}`, "PATCH", { clientSecret: secret })
                : await request(`external-connection/${id}/${config.endpoint}`, "POST");
            setSecret("");
            if (config.endpoint === "authorize") {
                const target = new URL(result.authorizationUrl);
                if (target.protocol !== "https:") throw new Error("Invalid authorization URL.");
                sessionStorage.setItem(externalConnectionReturnKey, window.location.pathname + window.location.search);
                window.location.assign(target.href);
                return;
            }
            setDone(true);
            setMessage(result.ok === false || result.status === "error" || result.status === "expired" ? "Operation unsuccessful. Reload to see the connection status." : "Operation completed.");
        } catch (e) { setMessage(e instanceof Error ? e.message : "Request unsuccessful."); }
        finally { setBusy(false); }
    };
    return <>
        <SolidDialogHeader><SolidDialogTitle>{config.label}</SolidDialogTitle><SolidDialogClose /></SolidDialogHeader>
        <SolidDialogBody>
            <p>{config.description}</p>
            {rotate && !done && <label className="block mt-3">New client secret<input type="password" autoComplete="new-password" className="block w-full border rounded p-2" value={secret} onChange={e => setSecret(e.target.value)} disabled={busy} /></label>}
            {message && <p role="status" className="mt-2">{message}</p>}
        </SolidDialogBody>
        <SolidDialogFooter>
            <SolidButton type="button" variant="surface" label={done ? "Reload record" : "Cancel"} disabled={busy} onClick={() => done ? window.location.reload() : dispatch(closePopup())} />
            {!done && <SolidButton type="button" label={busy ? "Working…" : config.label} disabled={busy || (rotate && !secret)} onClick={run} />}
        </SolidDialogFooter>
    </>;
}
export function ExternalConnectionOAuthComplete() {
    useEffect(() => {
        const id = new URLSearchParams(window.location.search).get("connectionId");
        const saved = sessionStorage.getItem(externalConnectionReturnKey);
        sessionStorage.removeItem(externalConnectionReturnKey);
        const target = externalConnectionCompletionPath(id, saved);
        window.location.replace(target);
    }, []);
    return <p role="status">Returning to your external connection…</p>;
}
