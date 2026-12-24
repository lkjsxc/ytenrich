// The last results each query showed, so its search tab keeps its list after YouTube's results page is gone (a
// video opened from it, Home, another search, a reload). Data only, no native elements; each query in a storage key
// of its own (`search-store.ts`), written a moment after its list stops changing.
import { RESULTS_PREFIX } from '../shared/search-protocol.ts';
import {
  KEEP_QUERIES,
  parseStored,
  type SearchSnapshot,
  sortStored,
  storedForm,
} from './search-store.ts';

export type { SearchSnapshot } from './search-store.ts';

const SAVE_MS = 1500; // a results page repaints on every scroll that loads more
const snapshots = new Map<string, SearchSnapshot>(); // bound: KEEP_QUERIES
const listeners = new Set<(query: string) => void>(); // bound: one per mounted search tab
const timers = new Map<string, ReturnType<typeof setTimeout>>(); // bound: KEEP_QUERIES (pending writes)
const written = new Map<string, string>(); // bound: KEEP_QUERIES; our last write per key, to tell its echo
let loaded = false;

/** Absent where there is no extension storage to follow (tests without it). */
const storage = (): chrome.storage.LocalStorageArea | undefined =>
  globalThis.chrome?.storage?.onChanged ? chrome.storage.local : undefined;
const notify = (query: string): void => {
  for (const fn of listeners) fn(query);
};

function put(query: string, snap: SearchSnapshot): void {
  snapshots.delete(query);
  snapshots.set(query, snap);
  for (const old of snapshots.keys()) {
    if (snapshots.size <= KEEP_QUERIES) break;
    snapshots.delete(old);
  }
}

function save(query: string): void {
  clearTimeout(timers.get(query));
  timers.delete(query);
  const snap = snapshots.get(query);
  const area = storage();
  if (!snap || !area) return;
  const key = RESULTS_PREFIX + query;
  const value = storedForm(snap, Date.now());
  written.set(key, JSON.stringify(value));
  void area.set({ [key]: value });
}

function load(): void {
  const area = storage();
  if (loaded || !area) return;
  loaded = true;
  void area.get(null).then((all) => {
    const { kept, stale } = sortStored(all);
    if (stale.length) void area.remove(stale);
    for (const [q, s] of kept) if (!snapshots.has(q)) put(q, s); // what this page saw itself is newer
    for (const [q] of kept) notify(q);
  });
  chrome.storage.onChanged.addListener((changes, name) => {
    for (const [key, c] of name === 'local' ? Object.entries(changes) : []) {
      if (!key.startsWith(RESULTS_PREFIX) || JSON.stringify(c.newValue) === written.get(key))
        continue;
      const query = key.slice(RESULTS_PREFIX.length);
      const stored = parseStored(c.newValue);
      if (stored) put(query, { cards: stored.cards, channels: stored.channels });
      else snapshots.delete(query), written.delete(key); // removed: Clear statistics
      notify(query);
    }
  }); // one for the page's life
  window.addEventListener('pagehide', () => [...timers.keys()].forEach(save));
}

export function keepResults(query: string, snap: SearchSnapshot): void {
  if (!query) return;
  load();
  const same = JSON.stringify(snapshots.get(query)) === JSON.stringify(snap);
  put(query, snap);
  if (same) return;
  changed(query);
}

/** The list of `query` is another one now: its tab redraws, and it is written once it stops changing. */
function changed(query: string): void {
  notify(query);
  clearTimeout(timers.get(query));
  timers.set(
    query,
    setTimeout(() => save(query), SAVE_MS),
  );
}

/** A result marked Not interested leaves every kept list, as it leaves the ranking. */
export function dropResult(id: string): void {
  for (const [query, snap] of snapshots) {
    const cards = snap.cards.filter((c) => c.rank.hit.id !== id);
    if (cards.length === snap.cards.length) continue;
    snapshots.set(query, { ...snap, cards });
    changed(query);
  }
}

export function resultsOf(query: string): SearchSnapshot | undefined {
  load();
  return snapshots.get(query);
}

export function onResults(fn: (query: string) => void): () => void {
  load();
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
