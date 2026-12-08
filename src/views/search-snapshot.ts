// The last results each query showed, so its search tab keeps its list after YouTube's results page is gone (a
// video opened from it, Home, another search). Data only, no native elements; for this page's life.
import type { SearchCard, SearchChannelLink } from './search-cards.ts';

export type SearchSnapshot = {
  readonly cards: readonly SearchCard[];
  readonly channels: readonly SearchChannelLink[];
};

const LIMIT = 24; // queries kept; the oldest goes first
const snapshots = new Map<string, SearchSnapshot>(); // bound: LIMIT
const listeners = new Set<(query: string) => void>(); // bound: one per mounted search tab

export function keepResults(query: string, snap: SearchSnapshot): void {
  if (!query) return;
  snapshots.delete(query);
  snapshots.set(query, snap);
  for (const old of snapshots.keys()) {
    if (snapshots.size <= LIMIT) break;
    snapshots.delete(old);
  }
  for (const fn of listeners) fn(query);
}

export const resultsOf = (query: string): SearchSnapshot | undefined => snapshots.get(query);

export function onResults(fn: (query: string) => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
