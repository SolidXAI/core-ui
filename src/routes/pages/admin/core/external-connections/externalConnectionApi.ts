import { getSession } from "../../../../../adapters/auth";
import { env } from "../../../../../adapters/env";
import type { ConnectionKind } from "./externalConnectionData";
import { credentialFieldError, modelPath } from "./externalConnectionData";

export async function requestExternal<T>(path: string, method = "GET", body?: object, signal?: AbortSignal): Promise<T> {
  const session = await getSession();
  if (!session?.user?.accessToken) throw new Error("Sign in again to continue.");
  const response = await fetch(`${env("NEXT_PUBLIC_BACKEND_API_URL")}/api/${path}`, {
    method, credentials: "include", signal,
    headers: { Authorization: `Bearer ${session.user.accessToken}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    // Do not surface or log request bodies, tokens, or unsanitized provider responses.
    const key = path.endsWith("/credential");
    const fieldError = key ? credentialFieldError(await response.json().catch(() => undefined)) : undefined;
    const message = fieldError ? `${fieldError}.` : key && response.status === 400 ? "The key was not accepted. Check that you copied all of it and that it has not expired or been deleted."
      : key && response.status === 409 ? "This key belongs to a different external account. Disconnect first, or use a key for the linked account."
      : key && response.status === 503 ? "The provider could not check this key. Try again shortly."
      : response.status === 403 ? "You do not have permission for this operation."
      : response.status === 404 ? "The record could not be found or is not accessible."
      : response.status === 409 ? "Conflict. The slug may already exist, or the connection needs to be authorized again."
      : response.status === 400 ? "Check the required fields, provider URLs, scopes and connection configuration."
      : "The operation could not be completed. Check server configuration and try again.";
    throw new Error(message);
  }
  const payload = await response.json();
  return payload.data ?? payload;
}

/** Pass 1 only implements limit/offset. Read the authorized pages before applying client-side search/filtering. */
export async function loadExternalCollection<T extends { id: number }>(kind: ConnectionKind, signal: AbortSignal, options = false): Promise<T[]> {
  const records = new Map<number, T>();
  const path = modelPath(kind) + (options ? "/options" : "");
  for (let offset = 0; ; offset += 100) {
    const page = await requestExternal<{ records: T[]; meta: { totalRecords: number } }>(`${path}?limit=100&offset=${offset}`, "GET", undefined, signal);
    for (const record of page.records) records.set(record.id, record);
    if (offset + page.records.length >= page.meta.totalRecords || page.records.length < 100) break;
  }
  return Array.from(records.values());
}
