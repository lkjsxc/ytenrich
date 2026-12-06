// Read-only, bounded per-document search snapshots. No query or model is written to storage.
import {
  SEARCH_NATIVE_LIMIT,
  SEARCH_QUERY_LIMIT,
  SEARCH_SCAN_LIMIT,
  type SearchReply,
  type SearchRequest,
  searchReply,
} from '../shared/search-protocol.ts';
import { rankSearch } from '../shared/search-rank.ts';
import type { Taste } from '../shared/taste.ts';
import type { ChannelStat, VideoStat } from '../shared/types.ts';
import { CHANNELS, done, openDb, VIDEOS, walk } from './db.ts';
import { createTasteSample, readRecoChannels } from './reco-signals.ts';
import type { Judge } from './suppress.ts';

const KEEP_MS = 15 * 60_000;
const MAX_SNAPSHOTS = 8;
type Snapshot = {
  records: Map<string, VideoStat>;
  lookedUp: Set<string>;
  channels: Map<string, ChannelStat>;
  channelNames: Set<string>;
  taste: Taste;
};
type Entry = { key: string; expires: number; snapshot: Promise<Snapshot>; tail: Promise<unknown> };
// Bound: MAX_SNAPSHOTS × (SEARCH_SCAN_LIMIT + SEARCH_NATIVE_LIMIT) rows/ids; channel-name bound SEARCH_SCAN_LIMIT + 2 × SEARCH_NATIVE_LIMIT per snapshot.
const snapshots = new Map<string, Entry>();
let epoch = 0;
export function invalidateSearchRanks(): void {
  epoch++;
  snapshots.clear();
}

function prior(s: VideoStat, before: number): boolean {
  return (
    s.origin !== 'music' &&
    s.lastSeen < before &&
    (!s.openedAt || s.openedAt < before) &&
    (!s.dismissedAt || s.dismissedAt < before)
  );
}

async function loadSnapshot(q: SearchRequest): Promise<Snapshot> {
  const tx = (await openDb()).transaction([VIDEOS, CHANNELS]);
  const videos = tx.objectStore(VIDEOS);
  const sample = createTasteSample();
  const records = new Map<string, VideoStat>(); // bound: SEARCH_SCAN_LIMIT
  let scanned = 0;
  await walk(videos.index('lastSeen'), IDBKeyRange.upperBound(q.asOf, true), 'prev', (c) => {
    const s = c.value as VideoStat;
    if (prior(s, q.asOf)) {
      sample.observe(s);
      records.set(s.id, s);
    }
    return ++scanned < SEARCH_SCAN_LIMIT;
  });
  const taste = await sample.finish(videos, q.asOf);
  const channelNames = new Set([...records.values()].map((r) => r.channel).filter(Boolean));
  const channels = await readRecoChannels(tx, channelNames, q.asOf);
  return { records, lookedUp: new Set(), channels, channelNames, taste };
}

/** Read exact native ids, including those older than the recent pool. Keep initial evidence when a continuation
 * later updates the same row's lastSeen. New rows/channels seen after the cutoff cannot contribute positive evidence. */
async function extend(s: Snapshot, q: SearchRequest): Promise<void> {
  const ids = [...new Set(q.native.map((h) => h.id))].filter((id) => !s.lookedUp.has(id));
  if (s.lookedUp.size + ids.length > SEARCH_NATIVE_LIMIT) throw Error('search snapshot id limit');
  const tx = (await openDb()).transaction([VIDEOS, CHANNELS]);
  const videos = tx.objectStore(VIDEOS);
  const rows = await Promise.all(ids.map((id) => done<VideoStat | undefined>(videos.get(id))));
  for (const id of ids) s.lookedUp.add(id);
  for (const row of rows) {
    if (!row || row.origin === 'music') continue;
    // Retain pre-query evidence, but an open/dismiss is authoritative even if the row was touched later.
    if (!s.records.has(row.id) || row.opened || row.dismissedAt) s.records.set(row.id, row);
  }
  const names = new Set(q.native.map((h) => h.channel));
  for (const id of ids) names.add(s.records.get(id)?.channel ?? '');
  const newNames = [...names].filter((n) => n && !s.channelNames.has(n));
  if (s.channelNames.size + newNames.length > SEARCH_SCAN_LIMIT + 2 * SEARCH_NATIVE_LIMIT)
    throw Error('search snapshot channel limit');
  const channels = await readRecoChannels(tx, newNames, q.asOf);
  for (const n of newNames) s.channelNames.add(n);
  for (const [n, c] of channels) s.channels.set(n, c);
}

function valid(q: SearchRequest): boolean {
  return (
    Number.isSafeInteger(q.nav) &&
    Number.isSafeInteger(q.revision) &&
    Number.isFinite(q.asOf) &&
    q.asOf > 1 &&
    q.asOf <= Date.now() &&
    typeof q.query === 'string' &&
    q.query.length <= SEARCH_QUERY_LIMIT &&
    typeof q.allowLocal === 'boolean' &&
    Array.isArray(q.native) &&
    q.native.length <= SEARCH_NATIVE_LIMIT &&
    q.native.every(
      (h) =>
        h &&
        typeof h.id === 'string' &&
        h.id.length > 0 &&
        h.id.length <= 128 &&
        ['video', 'short', 'mix'].includes(h.kind) &&
        typeof h.title === 'string' &&
        h.title.length <= 200 &&
        typeof h.channel === 'string' &&
        h.channel.length <= 200,
    )
  );
}

/** scope is a sender-derived document identity; never trust a caller-supplied tab key. */
export async function searchRank(
  q: SearchRequest,
  scope: string,
  sup: Judge,
  enabled: boolean,
): Promise<SearchReply> {
  if (!valid(q)) throw Error('invalid searchRank request');
  const fallback = () => searchReply(q, rankSearch(q.query, q.native));
  if (!enabled || !scope) return fallback();
  const rev = epoch;
  const key = JSON.stringify([q.nav, q.query, q.asOf]);
  let entry = snapshots.get(scope);
  if (!entry || entry.key !== key || entry.expires < Date.now()) {
    entry = {
      key,
      expires: Date.now() + KEEP_MS,
      snapshot: loadSnapshot(q),
      tail: Promise.resolve(),
    };
    snapshots.delete(scope);
    snapshots.set(scope, entry);
    for (const old of snapshots.keys()) if (snapshots.size > MAX_SNAPSHOTS) snapshots.delete(old);
  }
  const current = entry;
  const work = current.tail.then(async () => {
    const s = await current.snapshot;
    if (rev !== epoch || snapshots.get(scope) !== current) return fallback();
    await extend(s, q);
    if (rev !== epoch || snapshots.get(scope) !== current) return fallback();
    const records = [...s.records.values()];
    const suppressed = new Set(records.filter(sup).map((r) => r.id));
    return searchReply(
      q,
      rankSearch(
        q.query,
        q.native,
        {
          records,
          channels: s.channels,
          taste: s.taste,
          suppressed,
          asOf: q.asOf,
        },
        q.allowLocal,
      ),
    );
  });
  current.tail = work.catch(() => undefined);
  try {
    return await work;
  } catch (e) {
    if (snapshots.get(scope) === current) snapshots.delete(scope);
    throw e;
  }
}
