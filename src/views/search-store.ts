// The stored form of the search tabs' last results (one key per query, `results:<query>`), so a search tab still shows
// its list after a reload. Data only (cards and channel links, derived from the record). On load only the newest
// `KEEP_QUERIES` whose search tab is in a saved layout stay; the rest are removed, so a closed tab's results go.
import { RESULTS_PREFIX } from '../shared/search-protocol.ts';
import type { SearchCard, SearchChannelLink } from './search-cards.ts';

export type SearchSnapshot = {
  readonly cards: readonly SearchCard[];
  readonly channels: readonly SearchChannelLink[];
};
/** What one key holds: `at` orders the queries when too many are kept. */
export type StoredResults = SearchSnapshot & { readonly at: number };

export const KEEP_QUERIES = 24; // the oldest goes first
const MAX_CARDS = 100; // a results page that was scrolled far; more is not worth a reload's wait or the storage
const TAB = 'search~q:'; // `wm/routes.ts` searchTab, read here without importing the WM

const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const str = (v: unknown): v is string => typeof v === 'string';
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A path on youtube.com or an address there; nothing else becomes a link. */
export function youtubeHref(href: unknown): href is string {
  if (!str(href)) return false;
  if (href.startsWith('/') && !href.startsWith('//')) return true;
  try {
    return new URL(href).origin === 'https://www.youtube.com';
  } catch {
    return false;
  }
}

function card(v: unknown): v is SearchCard {
  if (!obj(v) || !str(v.key) || !youtubeHref(v.href) || !num(v.now)) return false;
  const { rank, line } = v;
  if (!obj(line) || !str(line.age) || !str(line.views)) return false;
  if (!obj(rank) || !num(rank.nativeIndex) || !obj(rank.hit)) return false;
  const { hit, row } = rank;
  return (
    str(hit.id) && str(hit.kind) && str(hit.title) && str(hit.channel) && (row === null || obj(row))
  );
}

const channel = (v: unknown): v is SearchChannelLink =>
  obj(v) && str(v.name) && youtubeHref(v.href);

/** A stored value, checked: malformed cards and links are dropped, and an entry with none is no entry. */
export function parseStored(v: unknown): StoredResults | null {
  if (!obj(v) || !num(v.at) || !Array.isArray(v.cards) || !Array.isArray(v.channels)) return null;
  const cards = v.cards.filter(card).slice(0, MAX_CARDS);
  const channels = v.channels.filter(channel).map(({ name, href }) => ({ name, href }));
  return cards.length || channels.length ? { at: v.at, cards, channels } : null;
}

/** The queries of every search tab in the stored layouts (any value under `layout:*`). */
export function openQueries(storage: Record<string, unknown>): Set<string> {
  const out = new Set<string>(); // bound: the search tabs of the saved layouts
  const walk = (v: unknown): void => {
    if (str(v)) {
      if (!v.startsWith(TAB)) return;
      try {
        out.add(decodeURIComponent(v.slice(TAB.length)));
      } catch {
        // not a query this build wrote
      }
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (obj(v)) Object.values(v).forEach(walk);
  };
  for (const [key, value] of Object.entries(storage)) if (key.startsWith('layout:')) walk(value);
  return out;
}

/** Of everything in storage: the results to keep (oldest first) and the keys to remove. */
export function sortStored(storage: Record<string, unknown>): {
  kept: [string, SearchSnapshot][];
  stale: string[];
} {
  const open = openQueries(storage);
  const valid: [string, StoredResults][] = []; // bound: the results keys in storage
  const stale: string[] = [];
  for (const [key, value] of Object.entries(storage)) {
    if (!key.startsWith(RESULTS_PREFIX)) continue;
    const query = key.slice(RESULTS_PREFIX.length);
    const stored = parseStored(value);
    if (stored && open.has(query)) valid.push([query, stored]);
    else stale.push(key);
  }
  valid.sort((a, b) => a[1].at - b[1].at);
  const over = Math.max(0, valid.length - KEEP_QUERIES);
  stale.push(...valid.slice(0, over).map(([q]) => RESULTS_PREFIX + q));
  return {
    kept: valid.slice(over).map(([q, { cards, channels }]) => [q, { cards, channels }]),
    stale,
  };
}

/** What one query's key holds. */
export const storedForm = (snap: SearchSnapshot, at: number): StoredResults => ({
  at,
  cards: snap.cards.slice(0, MAX_CARDS),
  channels: snap.channels.map(({ name, href }) => ({ name, href })),
});
