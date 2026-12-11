/**
 * A chat's agent URL is the configured backend URL (used only to sign in), plus the agent it talks to
 * when one is given (`<backend>?agentId=5` or `<backend>?agentName=testhub`): required for the Agent Hub, optional for SolidX.
 * Each agent URL has its own login.
 */
export function withAgentId(url: string, agentId?: number): string {
    return agentId === undefined ? url : `${toHttpBase(url)}?agentId=${agentId}`;
}

export function withAgentName(url: string, agentName?: string): string {
    return !agentName ? url : `${toHttpBase(url)}?agentName=${encodeURIComponent(agentName)}`;
}

export function withAgent(url: string, target?: { agentId?: number; agentName?: string }): string {
    if (!target || (target.agentId === undefined && !target.agentName)) return url;
    const base = toHttpBase(url);
    const params = new URLSearchParams();
    if (target.agentId !== undefined) params.set("agentId", String(target.agentId));
    if (target.agentName) params.set("agentName", target.agentName);
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
}

/**
 * The same agent URL, marked to test the agent's unpublished draft (`&preview=1`). The mark makes it a
 * separate agent URL, so a draft test has its own login and never shares a token with the published agent.
 */
export function withPreview(url: string, preview?: boolean): string {
    if (!preview || isPreviewUrl(url)) return url;
    return `${url}${url.includes("?") ? "&" : "?"}preview=1`;
}

/** Whether an agent URL asks for the agent's draft (admins only; AgentHub refuses others). */
export function isPreviewUrl(url: string): boolean {
    return /[?&]preview=1(?:&|$)/.test(url);
}

/** The agent id named by an agent URL, if any. */
export function agentIdOf(url: string): number | undefined {
    const match = url.match(/[?&]agentId=(\d+)/);
    return match ? Number(match[1]) : undefined;
}

/** The agent name named by an agent URL, if any. */
export function agentNameOf(url: string): string | undefined {
    const match = url.match(/[?&]agentName=([^&]+)/);
    return match ? decodeURIComponent(match[1]) : undefined;
}

/** `http(s)://host[:port]` of the sign-in backend, from a configured agent URL (http or ws, trailing slash ok). */
export function toHttpBase(url: string): string {
    return url.trim().split("?")[0].replace(/\/$/, "").replace(/^ws(s?):\/\//i, "http$1://");
}
