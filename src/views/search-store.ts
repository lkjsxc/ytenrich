// The stored form of the search tabs' last results (one storage key, `SEARCH_RESULTS_KEY`), so a search tab still
// shows its list after a reload. Data only (cards and channel links, derived from the record); only queries whose
// search tab is still in a saved layout are kept, so closing the tab forgets its query at the next write or load.
import type { SearchCard, SearchChannelLink } from './search-cards.ts';

export type SearchSnapshot = {
  readonly cards: readonly SearchCard[];
  readonly channels: readonly SearchChannelLink[];
};
/** Oldest first, like the in-memory map. */
export type StoredResults = readonly (readonly [string, SearchSnapshot])[];

export const KEEP_QUERIES = 24; // the oldest goes first
const MAX_CARDS = 200; // a results page that was scrolled far; more is not worth a reload's wait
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

function snapshot(v: unknown): SearchSnapshot | null {
  if (!obj(v) || !Array.isArray(v.cards) || !Array.isArray(v.channels)) return null;
  const cards = v.cards.filter(card).slice(0, MAX_CARDS);
  const channels = v.channels.filter(channel).map(({ name, href }) => ({ name, href }));
  return cards.length || channels.length ? { cards, channels } : null;
}

/** Stored values are checked: anything malformed is dropped, and at most `KEEP_QUERIES` stay (the newest). */
export function parseResults(value: unknown): [string, SearchSnapshot][] {
  if (!Array.isArray(value)) return [];
  const out: [string, SearchSnapshot][] = []; // bound: KEEP_QUERIES
  for (const entry of value.slice(-KEEP_QUERIES)) {
    if (!Array.isArray(entry) || !str(entry[0]) || !entry[0]) continue;
    const snap = snapshot(entry[1]);
    if (snap) out.push([entry[0], snap]);
  }
  return out;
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

/** What to store: the entries whose query still has a tab, cards trimmed, oldest first. */
export const storedForm = (
  entries: Iterable<readonly [string, SearchSnapshot]>,
  open: ReadonlySet<string>,
): StoredResults =>
  [...entries]
    .filter(([q]) => open.has(q))
    .slice(-KEEP_QUERIES)
    .map(([q, s]) => [
      q,
      {
        cards: s.cards.slice(0, MAX_CARDS),
        channels: s.channels.map(({ name, href }) => ({ name, href })),
      },
    ]);
