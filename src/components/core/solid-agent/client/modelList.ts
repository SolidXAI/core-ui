import type { ProviderModelInfo } from "../types";

/**
 * The model list after a fetch for ``providerId`` (``fetched`` is null when the fetch failed with nothing cached).
 *
 * Another provider's list never stays. For the same provider a failed or empty fetch keeps what is shown, and a
 * refresh that has not read a model's own effort and Fast choices yet keeps the ones already known, so those
 * controls do not disappear while the runtime fills the list in.
 */
export function nextModelList(
    previous: ProviderModelInfo[],
    fetched: ProviderModelInfo[] | null | undefined,
    sameProvider: boolean,
): ProviderModelInfo[] {
    const next = fetched || [];
    if (!sameProvider) return next;
    if (!next.length) return previous;
    const before = new Map(previous.map((m) => [m.id, m]));
    return next.map((m) => {
        const old = before.get(m.id);
        if (!old) return m;
        return {
            ...m,
            ...(!m.reasoning_efforts?.length && old.reasoning_efforts?.length
                ? { reasoning_efforts: old.reasoning_efforts, default_reasoning: old.default_reasoning } : {}),
            ...(!m.speed_tiers?.length && old.speed_tiers?.length
                ? { speed_tiers: old.speed_tiers, default_speed: old.default_speed } : {}),
        };
    });
}
