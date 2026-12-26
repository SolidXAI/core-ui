const prefix = "/admin/core/solid-core/external-connection";
export const externalConnectionReturnKey = "solidx.externalConnection.return";

/** Only accept a stored path pointing to this connection's native form or custom editor. */
export function externalConnectionCompletionPath(connectionId: string | null, stored: string | null): string {
  const validId = typeof connectionId === "string" && /^[1-9]\d*$/.test(connectionId);
  const savedId = /^\/admin\/core\/solid-core\/external-connection\/(?:form|editor)\/([1-9]\d*)(?:\?|$)/.exec(stored || "");
  if (savedId && validId && savedId[1] === connectionId) return stored!;
  return validId ? `${prefix}/editor/${connectionId}` : `${prefix}/hub`;
}
