// Search is an explicit intent, not a feed: preserve every native result and suggest only strong lexical matches.
import { channelScore, videoScore } from './recommend.ts';
import { affinity, type Taste } from './taste.ts';
import type { ChannelStat, VideoStat } from './types.ts';

export type SearchHit = Readonly<Pick<VideoStat, 'id' | 'kind' | 'title' | 'channel'>>;
export type SearchSignals = {
  /** Exact native-id rows plus a bounded pool of local query candidates, from the YouTube store only. */
  readonly records: readonly VideoStat[];
  readonly channels: ReadonlyMap<string, ChannelStat>;
  readonly taste: Taste;
  readonly suppressed: ReadonlySet<string>;
  /** Fixed search-start time; a later sighting must not make its own result rank higher. */
  readonly asOf: number;
};
export type SearchRelevance = 0 | 1 | 2 | 3;
export type SearchRank = {
  readonly hit: SearchHit;
  /** Zero-based index in the supplied native hits, null for a local-only candidate. */
  readonly nativeIndex: number | null;
  readonly relevance: SearchRelevance;
  readonly preference: number | null;
  readonly score: number | null;
  readonly priorOffer: boolean;
  /** Eligible for a separate personalized selection, never a reason to hide a native result. */
  readonly eligible: boolean;
};
export type SearchRanking = {
  readonly native: readonly SearchRank[];
  readonly picks: readonly SearchRank[];
};

export const SEARCH_PICK_LIMIT = 5;
export const SEARCH_LOCAL_LIMIT = 2;
const MIN_PULL = 0.625; // 25% above an unknown channel with neutral title taste (0.5)
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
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

/** Search-only rows may be prior search results, not recommendations. Earlier non-search impressions count too. */
function recommended(row: VideoStat): boolean {
  return Boolean(
    (row.via && row.via !== 'search') ||
      Object.entries(row.surfaces).some(([surface, count]) => surface !== 'search' && count > 0),
  );
}

const offered = (row: VideoStat | undefined, asOf: number): row is VideoStat =>
  Boolean(row?.via && (row.seen > 0 || row.offers > 0) && row.lastSeen < asOf);

function assess(
  hit: SearchHit,
  nativeIndex: number | null,
  rel: SearchRelevance,
  row: VideoStat | undefined,
  signals: SearchSignals | undefined,
): SearchRank {
  // Project fields explicitly so neither raw history nor native DOM objects escape the data API.
  const { id, kind, title, channel } = hit;
  const base = { hit: { id, kind, title, channel }, nativeIndex, relevance: rel };
  if (!signals)
    return { ...base, preference: null, score: null, priorOffer: false, eligible: false };
  const priorOffer = offered(row, signals.asOf);
  const name = channel || (priorOffer ? row.channel : '');
  const candidateChannel = name ? signals.channels.get(name) : undefined;
  const c = candidateChannel?.origin === 'music' ? undefined : candidateChannel;
  const pull = channelScore(c) * affinity(signals.taste, title);
  const preference = Number.isFinite(pull) ? pull : null;
  // No synthetic lastSeen/offers for an unseen hit: it has only learned channel/title evidence.
  const raw = priorOffer ? videoScore({ ...row, title }, c, signals.asOf, signals.taste) : pull;
  const score = Number.isFinite(raw) ? raw : null;
  const eligible =
    Boolean(id && title.trim()) &&
    kind !== 'mix' &&
    rel >= (nativeIndex === null ? 2 : 1) &&
    !row?.opened &&
    !row?.dismissedAt &&
    !signals.suppressed.has(id) &&
    preference !== null &&
    score !== null &&
    preference >= MIN_PULL &&
    score >= MIN_PULL;
  return { ...base, preference, score, priorOffer, eligible };
}

/** Native order is authoritative. Local-only additions must be explicitly allowed (unfiltered search). */
export function rankSearch(
  query: string,
  native: readonly SearchHit[],
  signals?: SearchSignals,
  allowLocal = false,
): SearchRanking {
  const phrase = norm(query);
  const terms = /[\p{L}\p{N}]/u.test(phrase) ? phrase.split(' ') : [];
  const records = new Map<string, VideoStat>(); // bound: supplied native-id rows + local pool
  for (const row of signals?.records ?? []) if (row.origin !== 'music') records.set(row.id, row);
  const annotations = native.map((hit, i) =>
    assess(hit, i, relevance(phrase, terms, hit), records.get(hit.id), signals),
  );
  const nativeIds = new Set(native.map((hit) => hit.id)); // bound: supplied native hits
  const candidates: SearchRank[] = annotations.filter((hit) => hit.eligible);
  if (allowLocal && signals && terms.length) {
    for (const row of records.values()) {
      if (nativeIds.has(row.id) || !offered(row, signals.asOf) || !recommended(row)) continue;
      const hit = assess(row, null, relevance(phrase, terms, row), row, signals);
      if (hit.eligible) candidates.push(hit);
    }
  }
  candidates.sort(
    (a, b) =>
      b.relevance - a.relevance ||
      (b.score ?? 0) - (a.score ?? 0) ||
      (a.nativeIndex ?? native.length) - (b.nativeIndex ?? native.length) ||
      (a.hit.id < b.hit.id ? -1 : a.hit.id > b.hit.id ? 1 : 0),
  );
  const picks: SearchRank[] = [];
  const ids = new Set<string>(); // bound: SEARCH_PICK_LIMIT
  let local = 0;
  for (const hit of candidates) {
    if (ids.has(hit.hit.id) || (hit.nativeIndex === null && local >= SEARCH_LOCAL_LIMIT)) continue;
    ids.add(hit.hit.id);
    if (hit.nativeIndex === null) local++;
    picks.push(hit);
    if (picks.length >= SEARCH_PICK_LIMIT) break;
  }
  return { native: annotations, picks };
}
