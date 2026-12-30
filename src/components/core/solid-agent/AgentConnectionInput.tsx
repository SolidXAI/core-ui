import { useEffect } from "react";
import qs from "qs";
import { userApi } from "../../../redux/api/userApi";
import { connectionChoices } from "../../../routes/pages/admin/core/agent-hub/toolGroupConnections";
import { CONNECTIONS_PATH, useAvailableConnections } from "../../../routes/pages/admin/core/agent-hub/useAvailableConnections";
import type { AgentInputDefinition } from "./embed/agentEmbedProtocol";

const CREATE_CONNECTION = "ExternalConnectionController.create";

/** Picks the external connection a chat works with: the user's own or a shared one. The value is its slug. */
export function AgentConnectionInput({ id, field, value, onChange }: { id: string; field: AgentInputDefinition; value: string; onChange: (value: string) => void }) {
    const { connections, problem } = useAvailableConnections(field.providerCode ?? "", false);
    const groups = connectionChoices(connections ?? [], field.access === "write" ? "write" : "read");
    const pickable = groups.some((group) => group.options.some((option) => !option.disabled));
    const nothing = !!connections && !pickable;
    const permission = userApi.useCheckIfPermissionExistsQuery(qs.stringify({ permissionNames: [CREATE_CONNECTION] }, { encodeValuesOnly: true }), { skip: !nothing });
    const mayCreate = Array.isArray(permission.data?.data) && permission.data.data.includes(CREATE_CONNECTION);

    // A default this user cannot use must not look chosen.
    const known = !connections || !value || groups.some((group) => group.options.some((option) => option.value === value && !option.disabled));
    useEffect(() => { if (!known) onChange(""); }, [known]);

    return <>
        <select id={id} value={known ? value : ""} disabled={!pickable} aria-describedby={`${id}-hint`} onChange={(event) => onChange(event.target.value)}>
            <option value="">{!connections && !problem ? "Loading connections…" : nothing ? "No connection to choose" : field.optional ? "Use the agent's connection" : "Choose a connection"}</option>
            {groups.map((group) => <optgroup key={group.label} label={group.label}>
                {group.options.map((option) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
            </optgroup>)}
        </select>
        <small id={`${id}-hint`}>
            {problem ? `Connections could not be loaded. ${problem}`
                : nothing ? <>You have no {field.providerCode} connection with the access this agent needs. {mayCreate
                    ? <><a href={CONNECTIONS_PATH} target="_blank" rel="noopener noreferrer">Connect an account</a>, then come back here.</>
                    : "Ask an admin for access to one."}</>
                    : <>Provider: {field.providerCode}. This cannot be changed after the chat starts.</>}
        </small>
    </>;
}
