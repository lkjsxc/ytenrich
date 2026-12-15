// The searches made on this device, newest first, for the search panel (`wm/tab-search.ts`) and a search tab's field: kept only while the
// record is on (Settings → Stats: Enable stats), each removable there, all removed by Clear statistics.
import { SEARCH_QUERY_LIMIT, SEARCHES_KEY } from './search-protocol.ts';

export const RECENT_MAX = 30; // the oldest goes first

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** `query` at the front of `list`, once (case aside: the latest spelling wins). Pure, tested. */
export function withSearch(list: readonly string[], query: string): string[] {
  const q = query.trim().replace(/\s+/g, ' ');
  if (!q || q.length > SEARCH_QUERY_LIMIT) return [...list];
  return [q, ...list.filter((s) => !same(s, q))].slice(0, RECENT_MAX);
}

/** A stored value, checked. */
export const parseSearches = (v: unknown): string[] =>
  Array.isArray(v)
    ? v.filter((s): s is string => typeof s === 'string' && s.trim() !== '').slice(0, RECENT_MAX)
    : [];

export async function loadSearches(): Promise<string[]> {
  return parseSearches((await chrome.storage.local.get(SEARCHES_KEY))[SEARCHES_KEY]);
}
const save = (list: readonly string[]): Promise<void> =>
  chrome.storage.local.set({ [SEARCHES_KEY]: list });

export async function rememberSearch(query: string): Promise<void> {
  const list = await loadSearches();
  const next = withSearch(list, query);
  if (next.join('\n') !== list.join('\n')) await save(next);
}
export async function forgetSearch(query: string): Promise<void> {
  await save((await loadSearches()).filter((s) => s !== query));
}
export const forgetSearches = (): Promise<void> => chrome.storage.local.remove(SEARCHES_KEY);

/** Calls `fn` with the list whenever it changes, in any tab. */
export function onSearches(fn: (list: string[]) => void): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
    const c = changes[SEARCHES_KEY];
    if (area === 'local' && c) fn(parseSearches(c.newValue));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
