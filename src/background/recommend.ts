// Recommended view query: the newest recommendations a tab asks for, ranked by the user's own record.
import { groupByChannel, PER_CHANNEL, rankNewest, rankVideos } from '../shared/recommend.ts';
import { applyOffer } from '../shared/stats-rules.ts';
import type {
  ChannelStat,
  NextVideoContext,
  RecoPage,
  RecoQuery,
  VideoStat,
} from '../shared/types.ts';
import { CHANNELS, done, openDb, VIDEOS, walk } from './db.ts';
import { createTasteSample, readRecoChannels } from './reco-signals.ts';
import type { Judge } from './suppress.ts';

const POOL = 2000; // newest candidates considered per query
const SCAN = 4000; // maximum rows read for the taste model when a channel's own rows are the pool
const STOCK = 1500; // fresh candidates worth holding; below it, pages are asked to collect more
const FRESH_MS = 72 * 3600_000;
// A row is live as of the tile that last showed it. Streams end, and an ended one stays `live` until a tile shows it
// again (then without its badge, as a video), so a live row no tile has shown for LIVE_MS is taken as over.
const LIVE_MS = 6 * 3600_000;

const RELATED = 150; // maximum live watch cards merged into the pool

type Ranking = { ranked: VideoStat[]; channels: Map<string, ChannelStat> };

async function rankAll(
  q: RecoQuery,
  sup: Judge,
  limit: number,
  next?: NextVideoContext,
): Promise<Ranking> {
  const tx = (await openDb()).transaction([VIDEOS, CHANNELS]);
  const videos = tx.objectStore(VIDEOS);
  // Opened ones only when asked; over-exposed and dismissed ones never; with a search, only rows that match it.
  const words = q.text.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (s: VideoStat): boolean => {
    const hay = `${s.title} ${s.channel}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  };
  const now = Date.now();
  const shown = new Set(next?.shown); // bound: the cards of one Watch next
  const fits = (s: VideoStat): boolean =>
    (!next || (s.id !== next.id && !shown.has(s.id) && Boolean(s.title) && Boolean(s.via))) &&
    q.kinds.includes(s.kind) &&
    (s.kind !== 'live' || now - s.lastSeen < LIVE_MS) &&
    !s.dismissedAt &&
    (s.opened ? q.opened : !sup(s)) &&
    (!words.length || matches(s));
  let pool: VideoStat[] = []; // bound: POOL, or one channel's rows
  const sample = q.order === 'newest' ? undefined : createTasteSample();
  let scanned = 0;
  const related = new Map(
    (next?.related ?? []).slice(0, RELATED).map((item) => [item.id, item] as const),
  ); // bound: RELATED candidate cards
  await Promise.all(
    [...related.values()].map(async (item) => {
      const saved = await done<VideoStat | undefined>(videos.get(item.id));
      const row = saved?.via ? saved : applyOffer(saved, item, now);
      const candidate = {
        ...row,
        title: item.title || row.title,
        channel: item.channel || row.channel,
        duration: item.duration || row.duration,
      };
      if (fits(candidate)) pool.push(candidate);
    }),
  );
  // For one channel the channel index supplies the pool, so only ranked queries need this scan.
  if (!q.channel || sample) {
    await walk(videos.index('lastSeen'), null, 'prev', (c) => {
      const s = c.value as VideoStat;
      sample?.observe(s);
      if (q.channel) return ++scanned < SCAN && !sample?.full;
      if (!related.has(s.id) && fits(s)) pool.push(s);
      return pool.length < POOL;
    });
  }
  if (q.channel)
    pool = (await done<VideoStat[]>(videos.index('channel').getAll(q.channel))).filter(fits);
  const taste = sample ? await sample.finish(videos) : undefined;
  const channels =
    q.order === 'newest' && !q.group
      ? new Map<string, ChannelStat>()
      : await readRecoChannels(
          tx,
          pool.map((v) => v.channel),
        );
  const ordered =
    q.order === 'newest'
      ? rankNewest(pool)
      : rankVideos(
          next ? pool.sort((a, b) => a.id.localeCompare(b.id)) : pool,
          channels,
          now,
          taste,
          !q.channel,
          next && { ...next, related: new Set(related.keys()), limit },
        );
  const ranked = q.group ? groupByChannel(ordered, q.channel ? Infinity : PER_CHANNEL) : ordered;
  return { ranked, channels };
}

// The last rankings are kept until the record changes (or a minute passes, since freshness moves the order): a
// tab's refreshes then cost one slice. A list's next page goes on with the ranking it shows even when the record
// changed meanwhile (for up to KEEP_MS): its order holds, and scrolling never waits for a full re-rank.
// Bound: MEMO_MAX queries, each holding up to POOL rows or one channel's rows.
const MEMO_MS = 60_000;
const KEEP_MS = 15 * 60_000;
const MEMO_MAX = 8;
const memo = new Map<string, { at: number; rev: number; ranking: Ranking }>();
let rev = 0;
/** The record or the settings changed: rankings are stale. */
export const touch = (): void => void rev++;
/** A dismissed video leaves the rankings kept for next pages. */
export function forget(id: string): void {
  for (const { ranking } of memo.values()) {
    const { ranked } = ranking;
    const first = ranked.findIndex((v) => v.id === id);
    if (first < 0) continue;
    const kept = ranked.slice(0, first);
    for (let i = first + 1; i < ranked.length; i++) {
      const row = ranked[i]!;
      if (row.id !== id) kept.push(row);
    }
    ranking.ranked = kept;
  }
}

export async function recommend(
  q: RecoQuery,
  limit: number,
  sup: Judge,
  more = false,
  next?: NextVideoContext,
): Promise<RecoPage> {
  if (next) {
    const { ranked } = await rankAll(q, sup, limit, next);
    return {
      rows: ranked.slice(0, limit),
      more: ranked.length > limit,
      suppressed: [],
      channels: [],
    };
  }
  const key = JSON.stringify(q);
  let hit = memo.get(key);
  const age = hit ? Date.now() - hit.at : Infinity;
  if (!hit || (more ? age > KEEP_MS : hit.rev !== rev || age > MEMO_MS)) {
    hit = { at: Date.now(), rev, ranking: await rankAll(q, sup, limit) };
    memo.delete(key);
    memo.set(key, hit);
    for (const old of memo.keys()) if (memo.size > MEMO_MAX) memo.delete(old);
  }
  const { ranked, channels } = hit.ranking;
  const rows = ranked.slice(0, limit);
  const shown = new Set(rows.map((v) => v.channel));
  return {
    rows,
    more: ranked.length > limit,
    suppressed: [],
    channels: q.group ? [...channels.values()].filter((c) => shown.has(c.name)) : [],
  };
}

/** Whether the stock of fresh candidates is low, so pages may load more of YouTube's lists. */
const STOCK_MS = 20_000; // collectors ask every couple of seconds while loading; one count serves them all
let stock: { at: number; low: boolean } | undefined;
export async function wanted(sup: Judge): Promise<boolean> {
  if (stock && Date.now() - stock.at < STOCK_MS) return stock.low;
  const index = (await openDb()).transaction(VIDEOS).objectStore(VIDEOS).index('lastSeen');
  let fresh = 0;
  await walk(index, IDBKeyRange.lowerBound(Date.now() - FRESH_MS), 'prev', (c) => {
    const s = c.value as VideoStat;
    if (!s.opened && !s.dismissedAt && !sup(s)) fresh++;
    return fresh < STOCK;
  });
  stock = { at: Date.now(), low: fresh < STOCK };
  return stock.low;
}
