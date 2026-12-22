// Search is an explicit intent: YouTube's order is the base, and your record moves a result along it, never in or
// out of the results (except what you marked Not interested). The lift is bounded so the query stays in charge.
import { channelScore } from './recommend.ts';
import { affinity, type Taste } from './taste.ts';
import type { ChannelStat, VideoStat } from './types.ts';

export type SearchHit = Readonly<Pick<VideoStat, 'id' | 'kind' | 'title' | 'channel'>>;
export type SearchSignals = {
  /** Rows of the supplied native ids (and any others), from the YouTube store only. */
  readonly records: readonly VideoStat[];
  readonly channels: ReadonlyMap<string, ChannelStat>;
  readonly taste: Taste;
  /** Over-exposed: shown again and again and never opened (the Recommended list hides these). */
  readonly suppressed: ReadonlySet<string>;
  /** Fixed search-start time; a later sighting must not make its own result rank higher. */
  readonly asOf: number;
};
export type SearchRelevance = 0 | 1 | 2 | 3;
export type SearchRank = {
  readonly hit: SearchHit;
  /** Zero-based index in the supplied native hits. */
  readonly nativeIndex: number;
  readonly relevance: SearchRelevance;
  /** Channel liking × title taste (0.5 for an unknown channel and neutral title), null without a record. */
  readonly preference: number | null;
  /** How far along YouTube's order the result moves: above 1 up, below 1 down. */
  readonly lift: number;
  /** The row as it was before this search, for the card's record line ('shown 4× …'). */
  readonly row: VideoStat | null;
  readonly opened: boolean;
  readonly lowered: boolean;
  readonly dismissed: boolean;
};
export type SearchRanking = {
  readonly native: readonly SearchRank[];
  /** Native indices in For you order, without results marked Not interested. */
  readonly order: readonly number[];
};

const NEUTRAL = 0.5; // channelScore of an unknown channel × neutral title taste
export const MAX_LIFT = 4; // the 9th result of a well-liked channel can reach the top three, not the top
const MIN_LIFT = 0.5;
export const LOWERED_LIFT = 0.25;
// ー (the long vowel mark of カレー) has Script=Common, so it is named here.
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}ー]/u;
const WORD = /[\p{L}\p{N}\p{M}]/u;
const norm = (s: string): string => s.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ');
const wordEdge = (s: string): boolean => WORD.test(s) && !CJK.test(s);

/** Literal query phrases/terms, with word boundaries outside CJK (cat is not concatenate). */
function contains(text: string, term: string): boolean {
  const chars = [...term];
  const left = wordEdge(chars[0] ?? '');
  const right = wordEdge(chars.at(-1) ?? '');
  for (let i = text.indexOf(term); i !== -1; i = text.indexOf(term, i + 1)) {
    const before = text.slice(0, i).match(/.$/u)?.[0] ?? '';
    const after = text.slice(i + term.length).match(/^./u)?.[0] ?? '';
    if ((!left || !wordEdge(before)) && (!right || !wordEdge(after))) return true;
  }
  return false;
}

function relevance(phrase: string, terms: readonly string[], hit: SearchHit): SearchRelevance {
  if (!terms.length || !hit.title.trim()) return 0;
  const title = norm(hit.title);
  const channel = norm(hit.channel);
  if (contains(title, phrase)) return 3;
  if (terms.every((t) => contains(title, t)) || channel === phrase) return 2;
  return terms.every((t) => contains(title, t) || contains(channel, t)) ? 1 : 0;
}

/** Shown before and never opened, as Recommended's fatigue but gentler: search is asked for, a feed is not. */
const fatigue = (row: VideoStat | undefined): number =>
  row && !row.opened ? 1 + 0.08 * Math.max(0, row.seen - 2) : 1;

/** Only a result that visibly matches the words typed may move up; any result may move down. */
function liftOf(rel: SearchRelevance, preference: number | null, row?: VideoStat): number {
  const pull = (preference ?? NEUTRAL) / NEUTRAL / fatigue(row);
  const lift = Math.min(MAX_LIFT, Math.max(MIN_LIFT, pull));
  return rel === 0 || row?.opened ? Math.min(1, lift) : lift;
}

function assess(
  hit: SearchHit,
  nativeIndex: number,
  rel: SearchRelevance,
  row: VideoStat | undefined,
  signals: SearchSignals | undefined,
): SearchRank {
  // Project fields explicitly so native DOM objects never ride along.
  const { id, kind, title, channel } = hit;
  const base = { hit: { id, kind, title, channel }, nativeIndex, relevance: rel, row: row ?? null };
  const opened = Boolean(row?.opened);
  const dismissed = Boolean(row?.dismissedAt);
  if (!signals) return { ...base, preference: null, lift: 1, opened, lowered: false, dismissed };
  const candidate = channel ? signals.channels.get(channel) : undefined;
  const c = candidate?.origin === 'music' ? undefined : candidate;
  const pull = channelScore(c) * affinity(signals.taste, title);
  const preference = Number.isFinite(pull) ? pull : null;
  const lowered = signals.suppressed.has(id) && !opened;
  const lift = lowered ? LOWERED_LIFT : liftOf(rel, preference, row);
  return { ...base, preference, lift, opened, lowered, dismissed };
}

/** Every native hit annotated in native order, and the For you order: (native position) ÷ lift, ties by position. */
export function rankSearch(
  query: string,
  native: readonly SearchHit[],
  signals?: SearchSignals,
): SearchRanking {
  const phrase = norm(query);
  const terms = /[\p{L}\p{N}]/u.test(phrase) ? phrase.split(' ') : [];
  const records = new Map<string, VideoStat>(); // bound: supplied rows
  for (const row of signals?.records ?? []) if (row.origin !== 'music') records.set(row.id, row);
  const annotated = native.map((hit, i) =>
    assess(hit, i, relevance(phrase, terms, hit), records.get(hit.id), signals),
  );
  const key = (r: SearchRank): number => (r.nativeIndex + 1) / r.lift;
  const order = annotated
    .filter((r) => !r.dismissed)
    .sort((a, b) => key(a) - key(b) || a.nativeIndex - b.nativeIndex)
    .map((r) => r.nativeIndex);
  return { native: annotated, order };
}
