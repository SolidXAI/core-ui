const QUARTER_HOUR_MS = 15 * 60_000;

type TimedEvent = { createdAt?: string | null; eventData?: unknown };

function emittedAt({ eventData }: TimedEvent): number | null {
  try {
    const data = typeof eventData === "string" ? JSON.parse(eventData) : eventData;
    return typeof data?.timestamp === "number" ? data.timestamp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * How far `createdAt` is off for these events, in milliseconds. The agent runtime stores it in UTC, while a backend
 * using wall-clock storage reads it as local time. Events also carry the exact moment they were emitted, which gives
 * the difference; it is a whole time zone offset, so it applies to events without that moment too.
 */
export function eventTimeShift(events: TimedEvent[]): number {
  for (const event of events) {
    const emitted = emittedAt(event);
    const stored = Date.parse(event.createdAt ?? "");
    if (emitted !== null && Number.isFinite(stored)) return (Math.round((emitted - stored) / QUARTER_HOUR_MS) || 0) * QUARTER_HOUR_MS;
  }
  return 0;
}
