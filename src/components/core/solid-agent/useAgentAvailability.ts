import { useEffect, useState } from "react";
import { solidGet } from "../../../http/solidHttp";
import { getSettingsMap } from "../../../helpers/settingsPayload";

export type AgentAvailability = {
    ready: boolean;
    enabled: boolean;
    launcherEnabled: boolean;
    loadFailed: boolean;
    /** AgentHub manager URL. Worker URLs come from authentication. */
    agentUrl: string | null;
    canUse: boolean;
};

const UNAVAILABLE: AgentAvailability = { ready: true, enabled: false, launcherEnabled: false, loadFailed: true, agentUrl: null, canUse: false };

/** Solid's response interceptor wraps bodies as { data: <payload> }; descend until `user` shows up. */
function unwrapUser(body: any): any {
    let node = body;
    for (let i = 0; i < 4 && node; i++) {
        if (node.user) return node.user;
        node = node.data;
    }
    return null;
}

function urlSetting(value: unknown): string | null {
    return typeof value === "string" && value.trim() ? value.trim() : null;
}

let cached: Promise<AgentAvailability> | null = null;

async function loadAvailability(): Promise<AgentAvailability> {
    const config = { params: { agentAvailabilityRefresh: Date.now() } };
    const [settingsRes, meRes] = await Promise.all([solidGet("/setting/wrapped", config), solidGet("/iam/me", config)]);
    const settings = getSettingsMap(settingsRes?.data);
    const enabled = settings.solidxAgentHubEnabled === true || settings.solidxAgentHubEnabled === "true";
    const launcherEnabled = settings.solidAgentEnabled === true || settings.solidAgentEnabled === "true";
    const agentUrl = urlSetting(settings.solidxAgentHubBackendUrl);
    const canUse = unwrapUser(meRes?.data)?.canUseAgent === true;
    return { ready: true, enabled, launcherEnabled, loadFailed: false, agentUrl, canUse };
}

/**
 * AgentHub integration availability, with separate admin launcher visibility, and
 * `canUseAgent` (agent:invoke) from /iam/me. Concurrent mounts share one request;
 * later mounts get current settings and permission values.
 */
export function useAgentAvailability(enabled = true): AgentAvailability {
    const [state, setState] = useState<AgentAvailability>({ ...UNAVAILABLE, ready: false, loadFailed: false });

    useEffect(() => {
        if (!enabled) return;
        let alive = true;
        cached ??= loadAvailability().catch(() => {
            cached = null; // retry on the next mount
            return UNAVAILABLE;
        });
        const request = cached;
        request.then((result) => {
            if (cached === request) cached = null;
            if (alive) setState(result);
        });
        return () => {
            alive = false;
        };
    }, [enabled]);

    return state;
}

/** Forget the cached availability (e.g. after logout or a settings change). */
export function resetAgentAvailability() {
    cached = null;
}
