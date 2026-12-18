import type { AgentContext, AgentJson, AgentMessageContext } from "../types";
import { validateMessageContext } from "../embed/agentEmbedProtocol";

/** Adapt the SDK's plain context to AgentHub's per-message, namespaced contract. */
export function createMessageContext(context?: AgentContext, namespace = "solidx.context"): AgentMessageContext | undefined {
    if (!context || !Object.keys(context).length) return undefined;
    const result: AgentMessageContext = {
        schemaVersion: 1,
        namespaces: { [namespace]: { context: context as AgentJson, revision: "input" } },
    };
    validateMessageContext(result);
    const serialized = JSON.stringify(context);
    let hash = 2166136261;
    for (let index = 0; index < serialized.length; index++) hash = Math.imul(hash ^ serialized.charCodeAt(index), 16777619);
    result.namespaces[namespace].revision = `${serialized.length}:${hash >>> 0}`;
    return result;
}

export function mergeMessageContexts(...contexts: Array<AgentMessageContext | undefined>): AgentMessageContext | undefined {
    const namespaces = Object.assign({}, ...contexts.map(context => context?.namespaces));
    if (!Object.keys(namespaces).length) return undefined;
    return validateMessageContext({ schemaVersion: 1, namespaces });
}
