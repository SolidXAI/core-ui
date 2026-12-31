/** Pure helpers for choosing an external connection, in a tool group or when a chat starts. The value is the connection's slug. */
export const SHARED_CONNECTION = "sharedExternalConnection";

/** A connection the signed-in user may use, as Core lists it. */
export type AvailableConnection = {
  id: number; slug: string; name: string; providerCode: string; externalAccountName?: string | null; status: string; ownershipType: "personal" | "shared"; canRead?: boolean; canWrite?: boolean;
};

export const AVAILABLE_PAGE_SIZE = 100;
/** The connections of one provider this user may use. A tool group serves everybody, so only shared ones belong there. */
export const availableConnectionsPath = (providerCode: string, sharedOnly: boolean, offset = 0) =>
  `external-connection-execution/available-connections?${new URLSearchParams({ ...(sharedOnly ? { ownershipType: "shared" } : {}), providerCode, limit: String(AVAILABLE_PAGE_SIZE), offset: String(offset) })}`;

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

/** What a user can start a chat with: their own connections and the shared ones, where they have the access the agent needs. */
export function connectionChoices(connections: AvailableConnection[], access: "read" | "write"): { label: string; options: { value: string; label: string; disabled: boolean }[] }[] {
  const usable = connections.filter((connection) => access === "write" ? connection.canWrite : connection.canRead);
  return ([["Your connections", "personal"], ["Shared connections", "shared"]] as const).map(([label, ownership]) => ({
    label, options: usable.filter((connection) => connection.ownershipType === ownership).map((connection) => {
      const ready = connection.status === "connected";
      return { value: connection.slug, label: ready ? nameOf(connection) : `${nameOf(connection)}: needs to be connected again`, disabled: !ready };
    }),
  })).filter((group) => group.options.length);
}

/** What the user should know about the choice, if anything. */
export function connectionHint(connections: AvailableConnection[], chosen: string): string {
  if (!chosen) return connections.length ? "" : "There is no shared connection for this provider that you may use.";
  const connection = connections.find((item) => item.slug === chosen);
  if (!connection) return "You cannot see this connection. It may have been removed, its provider may be switched off, or you may not have access to it.";
  return connection.status === "connected" ? "" : "This connection has to be connected again before the tools can use it.";
}
