// The last results each query showed, so its search tab keeps its list after YouTube's results page is gone (a
// video opened from it, Home, another search, a reload). Data only, no native elements; kept in storage for the
// queries whose search tab is open (`search-store.ts`), and written a moment after the list stops changing.
import { SEARCH_RESULTS_KEY } from '../shared/search-protocol.ts';
import {
  KEEP_QUERIES,
  openQueries,
  parseResults,
  type SearchSnapshot,
  storedForm,
} from './search-store.ts';

export type { SearchSnapshot } from './search-store.ts';

const SAVE_MS = 1500; // a results page repaints on every scroll that loads more
const snapshots = new Map<string, SearchSnapshot>(); // bound: KEEP_QUERIES
const listeners = new Set<(query: string) => void>(); // bound: one per mounted search tab
let timer: ReturnType<typeof setTimeout> | undefined;
let written = ''; // our last write, to tell its echo from a foreign change
let loading: Promise<void> | undefined;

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

/** Takes in what storage holds; what this page saw itself stays newer. */
function adopt(value: unknown): void {
  const live = [...snapshots];
  snapshots.clear();
  for (const [q, s] of [...parseResults(value), ...live]) put(q, s);
  for (const q of snapshots.keys()) notify(q);
}

function load(): void {
  const area = storage();
  if (loading || !area) return;
  loading = area.get(SEARCH_RESULTS_KEY).then((all) => adopt(all[SEARCH_RESULTS_KEY]));
  chrome.storage.onChanged.addListener((changes, name) => {
    const c = changes[SEARCH_RESULTS_KEY];
    if (name !== 'local' || !c || JSON.stringify(c.newValue) === written) return;
    const cleared = !Array.isArray(c.newValue) || !c.newValue.length; // Clear statistics
    if (!cleared) return adopt(c.newValue);
    const gone = [...snapshots.keys()];
    written = '';
    snapshots.clear();
    gone.forEach(notify);
  }); // one for the page's life
  window.addEventListener('pagehide', () => timer !== undefined && void save());
}

async function save(): Promise<void> {
  clearTimeout(timer);
  timer = undefined;
  const area = storage();
  if (!area) return;
  const stored = storedForm(snapshots, openQueries(await area.get(null)));
  const text = JSON.stringify(stored);
  if (text === written) return;
  written = text;
  await area.set({ [SEARCH_RESULTS_KEY]: stored });
}

export function keepResults(query: string, snap: SearchSnapshot): void {
  if (!query) return;
  load();
  const same = JSON.stringify(snapshots.get(query)) === JSON.stringify(snap);
  put(query, snap);
  if (same) return;
  notify(query);
  clearTimeout(timer);
  timer = setTimeout(() => void save(), SAVE_MS);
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
