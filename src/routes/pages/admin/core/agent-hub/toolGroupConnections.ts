/** Pure helpers for settings that hold a shared external connection. The saved value is the connection's slug. */
export const SHARED_CONNECTION = "sharedExternalConnection";

/** A connection the signed-in user may use, as Core lists it. */
export type AvailableConnection = {
  id: number; slug: string; name: string; providerCode: string; externalAccountName?: string | null; status: string; ownershipType: "personal" | "shared";
};

export const AVAILABLE_PAGE_SIZE = 100;
/** Only shared connections of one provider: a tool group serves everybody, so nobody's own connection belongs there. */
export const sharedConnectionsPath = (providerCode: string, offset = 0) =>
  `external-connection-execution/available-connections?${new URLSearchParams({ ownershipType: "shared", providerCode, limit: String(AVAILABLE_PAGE_SIZE), offset: String(offset) })}`;

const nameOf = ({ name, slug, externalAccountName }: AvailableConnection) => externalAccountName ? `${name} (${externalAccountName})` : name || slug;

/** What the picker offers. One that has to be connected again is shown but cannot be picked, unless it is already chosen. */
export function connectionOptions(connections: AvailableConnection[], chosen: string, required = false): { value: string; label: string; disabled?: boolean }[] {
  const options = connections.map((connection) => {
    const ready = connection.status === "connected";
    return { value: connection.slug, label: ready ? nameOf(connection) : `${nameOf(connection)}: needs to be connected again`, disabled: !ready && connection.slug !== chosen };
  });
  // The chosen one stays readable when this user cannot see it.
  if (chosen && !options.some((option) => option.value === chosen)) options.unshift({ value: chosen, label: chosen, disabled: false });
  return [{ value: "", label: required ? "Choose a connection" : "No connection" }, ...options];
}

/** What the user should know about the choice, if anything. */
export function connectionHint(connections: AvailableConnection[], chosen: string): string {
  if (!chosen) return connections.length ? "" : "There is no shared connection for this provider that you may use.";
  const connection = connections.find((item) => item.slug === chosen);
  if (!connection) return "You cannot see this connection. It may have been removed, its provider may be switched off, or you may not have access to it.";
  return connection.status === "connected" ? "" : "This connection has to be connected again before the tools can use it.";
}
