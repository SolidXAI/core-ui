import React from "react";

/** Query option: load again whenever a page opens, because other pages change the same records. */
export const FRESH = { refetchOnMountOrArgChange: true };

type QueryState = { fulfilledTimeStamp?: number; isFetching: boolean; isError: boolean };

/**
 * True until every query has answered since the record was opened. Pages with a form show their loading state until then:
 * the cached copy can be out of date, and the fresh one would replace anything typed into it.
 */
export function useOpening(recordId: string | undefined, queries: QueryState[]): boolean {
  const opened = React.useRef({ recordId, at: Date.now(), done: false });
  if (opened.current.recordId !== recordId) opened.current = { recordId, at: Date.now(), done: false };
  const current = opened.current;
  if (!current.done) current.done = queries.every((query) => (query.fulfilledTimeStamp ?? 0) >= current.at || (query.isError && !query.isFetching));
  return !current.done;
}
