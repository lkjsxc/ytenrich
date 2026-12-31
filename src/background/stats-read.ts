// Stats reads. A recent channel page must include every tie at its cutoff.

import { normDay } from '../shared/stats-rules.ts';
import type { Origin } from '../shared/types.ts';
import {
  type ChannelSort,
  type ChannelStat,
  type DayStat,
  OVERVIEW_DAYS,
  type Overview,
  type StatsPage,
  type StatsQuery,
  type VideoStat,
} from '../shared/types.ts';
import { CHANNELS, DAYS, done, openDb, VIDEOS, walk } from './db.ts';
import { storeOf } from './origin.ts';
import { type Judge, judge, suppressedIds } from './suppress.ts';

const FILTERS: Record<StatsQuery['filter'], (s: VideoStat, sup: Judge) => boolean> = {
  all: () => true,
  pending: (s, sup) => s.opened === 0 && s.dismissedAt === 0 && !sup(s),
  unopened: (s) => s.opened === 0,
  opened: (s) => s.opened > 0,
  suppressed: (s, sup) => sup(s),
  dismissed: (s) => s.dismissedAt > 0,
};

const CHANNEL_BATCH = 256;

function recentPage(q: StatsQuery, needle: string): boolean {
  return (
    q.sort === 'lastSeen' &&
    q.filter === 'all' &&
    q.kind === 'all' &&
    !needle &&
    Number.isSafeInteger(q.limit) &&
    q.limit > 0 &&
    q.limit < CHANNEL_BATCH
  );
}

async function recentChannel(store: IDBObjectStore, q: StatsQuery): Promise<VideoStat[]> {
  const index = store.index('channel');
  const all = () => done<VideoStat[]>(index.getAll(q.channel));
  // Pruning can leave counters out of date. Use the estimate only to choose the cheaper index.
  const channels = store.transaction.objectStore(storeOf(CHANNELS, q.origin));
  const hint = await done<ChannelStat | undefined>(channels.get(q.channel));
  // Keep a single bulk read for channels smaller than twice the maximum walk.
  if (!hint || hint.videos < CHANNEL_BATCH * 4) return all();

  const recent: VideoStat[] = []; // bound: two pages
  let complete = false;
  let newest = 0;
  let visited = 0;
  // Positive timestamps outrank missing values. Finish the cutoff tie and prove one extra hit.
  await walk(store.index('lastSeen'), IDBKeyRange.lowerBound(0, true), 'prev', (cursor) => {
    const row = cursor.value as VideoStat;
    if (!visited) newest = row.lastSeen;
    if (row.channel === q.channel) recent.push(row);
    if (recent.length > q.limit && row.lastSeen < recent[q.limit - 1]!.lastSeen) {
      complete = true;
      return false;
    }
    visited++;
    // Give up early on channels buried below more recent videos.
    if (visited === Math.min(q.limit, 24) && !recent.length) return false;
    return visited < CHANNEL_BATCH * 2 && recent.length < q.limit * 2;
  });
  // Restore ascending primary keys within each timestamp before the stable sort.
  if (complete) return recent.reverse();
  if (recent[q.limit - 1]?.lastSeen === newest) {
    // The first channel keys win a tie at the globally greatest timestamp.
    const first = await done<VideoStat[]>(index.getAll(q.channel, CHANNEL_BATCH));
    if (first.filter((v) => v.lastSeen === newest).length >= q.limit) return first;
  }
  return all();
}

export async function query(q: StatsQuery, threshold: number): Promise<StatsPage> {
  const sup: Judge = q.origin === 'music' ? () => false : await judge(threshold);
  const needle = q.search.trim().toLowerCase();
  const recent = q.channel && recentPage(q, needle);
  const videos = storeOf(VIDEOS, q.origin);
  const scope = recent ? [videos, storeOf(CHANNELS, q.origin)] : videos;
  const store = (await openDb()).transaction(scope).objectStore(videos);
  const match = (s: VideoStat): boolean =>
    (q.kind === 'all' || s.kind === q.kind) &&
    FILTERS[q.filter](s, sup) &&
    (!needle || `${s.title} ${s.channel} ${s.id}`.toLowerCase().includes(needle));
  let rows: VideoStat[] = [];
  if (q.channel) {
    const all = recent
      ? await recentChannel(store, q)
      : await done<VideoStat[]>(store.index('channel').getAll(q.channel));
    rows = all.filter(match).sort((a, b) => (b[q.sort] ?? 0) - (a[q.sort] ?? 0));
  } else {
    // Narrow the walk where the index allows: never-opened rows sort first by `openedAt`, and suppressed
    // rows all have seen ≥ threshold.
    const range =
      q.sort === 'openedAt'
        ? IDBKeyRange.lowerBound(1)
        : q.filter === 'suppressed' && q.sort === 'seen'
          ? IDBKeyRange.lowerBound(threshold)
          : null;
    await walk(store.index(q.sort), range, 'prev', (c) => {
      if (match(c.value as VideoStat)) rows.push(c.value as VideoStat);
      return rows.length <= q.limit;
    });
  }
  const page = rows.slice(0, q.limit);
  return { rows: page, more: rows.length > q.limit, suppressed: page.filter(sup).map((s) => s.id) };
}

export async function overview(threshold: number, origin: Origin = 'youtube'): Promise<Overview> {
  const tx = (await openDb()).transaction(
    [VIDEOS, DAYS, CHANNELS].map((s) => storeOf(s as 'videos' | 'days' | 'channels', origin)),
  );
  const videos = done(tx.objectStore(storeOf(VIDEOS, origin)).count());
  const channels = done(tx.objectStore(storeOf(CHANNELS, origin)).count());
  const days: DayStat[] = [];
  await walk(
    tx.objectStore(storeOf(DAYS, origin)),
    null,
    'prev',
    (c) => days.push(normDay(c.value as DayStat)) < OVERVIEW_DAYS,
  );
  return {
    videos: await videos,
    channels: await channels,
    suppressed: origin === 'music' ? 0 : (await suppressedIds(threshold)).size,
    days,
  };
}

export async function channels(
  sort: ChannelSort,
  limit: number,
  origin: Origin = 'youtube',
): Promise<ChannelStat[]> {
  const index = (await openDb())
    .transaction(storeOf(CHANNELS, origin))
    .objectStore(storeOf(CHANNELS, origin))
    .index(sort);
  const rows: ChannelStat[] = [];
  await walk(index, null, 'prev', (c) => rows.push(c.value as ChannelStat) < limit);
  return rows;
}
