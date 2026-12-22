import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  LOWERED_LIFT,
  MAX_LIFT,
  rankSearch,
  type SearchHit,
  type SearchSignals,
} from '../src/shared/search-rank.ts';
import { emptyStat } from '../src/shared/stats-rules.ts';
import type { ChannelStat, VideoStat } from '../src/shared/types.ts';
import { anchorsIn, extractItem, itemRootOf } from '../src/youtube/extract.ts';

const NOW = 1_800_000_000_000;
const hit = (id: string, title = 'Cat training', channel = 'fan'): SearchHit => ({
  id,
  title,
  channel,
  kind: 'video',
});
const record = (h: SearchHit, change: Partial<VideoStat> = {}): VideoStat => ({
  ...emptyStat(h.id, NOW - 3600_000),
  ...h,
  seen: 1,
  offers: 1,
  via: 'home',
  ...change,
});
const fan: ChannelStat = {
  name: 'fan',
  seen: 40,
  opened: 12,
  dismissed: 0,
  videos: 40,
  lastSeen: NOW - 3600_000,
  icon: '',
};
const signals = (
  records: readonly VideoStat[] = [],
  extra: Partial<SearchSignals> = {},
): SearchSignals => ({
  records,
  channels: new Map([['fan', fan]]),
  taste: new Map(),
  suppressed: new Set(),
  asOf: NOW,
  ...extra,
});
const nativeFixture = (file: string): SearchHit[] => {
  const host = document.createElement('div');
  host.innerHTML = readFileSync(`tests/fixtures/${file}`, 'utf8');
  const roots = new Set([...anchorsIn(host)].map(itemRootOf));
  return [...roots].flatMap((root) => {
    const item = root && extractItem(root);
    return item ? [{ id: item.id, kind: item.kind, title: item.title, channel: item.channel }] : [];
  });
};
/** The For you order as ids. */
const ids = (result: ReturnType<typeof rankSearch>, native: readonly SearchHit[]): string[] =>
  result.order.map((i) => native[i]!.id);
const stranger = (id: string, title = 'Cat training'): SearchHit => hit(id, title, 'stranger');

// Saved, trimmed live video and Shorts results. Synthetic history below is deliberately separate from that DOM.
const cats = (): SearchHit[] => [
  ...nativeFixture('search-video.html'),
  ...nativeFixture('search-shorts.html'),
];

describe('search ranking', () => {
  it('keeps YouTube’s order on a cold start, on saved search DOM and without any channel evidence', () => {
    const native = cats();
    expect(native).toHaveLength(6);
    const cold = rankSearch('cat', native);
    const neutral = rankSearch(
      'cat',
      native,
      signals(
        native.map((h) => record(h, { offers: 5 })),
        { channels: new Map() },
      ),
    );
    for (const out of [cold, neutral]) {
      expect(out.native.map((r) => r.hit)).toEqual(native);
      expect(out.native.every((r) => r.relevance === 3)).toBe(true);
      expect(out.order).toEqual([0, 1, 2, 3, 4, 5]);
    }
  });

  it('moves a liked channel up along YouTube’s order, never past the first result', () => {
    const native = [...Array.from({ length: 9 }, (_, i) => stranger(`s${i}`)), hit('liked')];
    const out = rankSearch('cat training', native, signals());
    const lift = out.native[9]!.lift;
    expect(lift).toBeGreaterThan(1);
    expect(lift).toBeLessThanOrEqual(MAX_LIFT);
    const at = ids(out, native).indexOf('liked');
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(9);
    expect(ids(out, native)[0]).toBe('s0');
  });

  it('lifts only results that visibly match the words typed; any result may sink', () => {
    const native = [stranger('a'), stranger('b'), hit('offtopic', 'Dog grooming')];
    const out = rankSearch('cat training', native, signals());
    expect(out.native.map((r) => r.relevance)).toEqual([3, 3, 0]);
    expect(out.native[2]!.lift).toBe(1);
    expect(ids(out, native)).toEqual(['a', 'b', 'offtopic']);
    const disliked = { ...fan, name: 'meh', seen: 300, opened: 0, dismissed: 3 };
    const native2 = [stranger('c'), hit('meh', 'Cat training', 'meh'), stranger('d')];
    const sunk = rankSearch(
      'cat training',
      native2,
      signals([], { channels: new Map([['meh', disliked]]) }),
    );
    expect(sunk.native[1]!.lift).toBe(0.5);
    expect(ids(sunk, native2)).toEqual(['c', 'd', 'meh']);
  });

  it('measures relevance with width/case/spacing normalisation, CJK substrings and word edges', () => {
    const native = [
      hit('partial', 'Cat toys'),
      hit('cross', 'Cat toys', 'fan training'),
      hit('terms', 'Training your cat'),
      hit('phrase', 'Cat training at home'),
      hit('substring', 'Concatenate training'),
    ];
    const out = rankSearch(' CAT  training ', native, signals());
    expect(out.native.map((r) => r.relevance)).toEqual([0, 1, 2, 3, 0]);
    const jp = [hit('japanese', 'Rust 入門：猫の例'), hit('wrong', 'Trust 入門')];
    expect(rankSearch('ＲＵＳＴ　入門', jp).native.map((r) => r.relevance)).toEqual([3, 0]);
    expect(rankSearch('猫', jp).native.map((r) => r.relevance)).toEqual([3, 0]);
    for (const q of ['', '　 ', '+++']) {
      const blank = rankSearch(q, jp, signals());
      expect(blank.native.every((r) => r.relevance === 0 && r.lift <= 1)).toBe(true);
      expect(blank.order).toEqual([0, 1]);
    }
  });

  it('matches a Japanese word ending in ー before a digit or Latin letter', () => {
    const others = Array.from({ length: 5 }, (_, i) => stranger(`s${i}`, 'カレーの作り方'));
    const native = [...others, hit('liked', '簡単カレー10選')];
    const out = rankSearch('カレー', native, signals());
    expect(out.native[5]!.relevance).toBe(3);
    expect(ids(out, native).indexOf('liked')).toBeLessThan(5);
    expect(rankSearch('ギター', [hit('tab', 'ギターTAB譜')]).native[0]!.relevance).toBe(3);
  });

  it('does not lift what you opened, sinks the over-exposed and drops what you marked Not interested', () => {
    const native = [stranger('top'), hit('opened'), hit('tired'), hit('gone'), stranger('tail')];
    const rows = [
      record(native[1]!, { opened: 1, openedAt: NOW - 1 }),
      record(native[2]!, { seen: 20 }),
      record(native[3]!, { dismissedAt: NOW - 1 }),
    ];
    const out = rankSearch(
      'cat training',
      native,
      signals(rows, { suppressed: new Set(['tired']) }),
    );
    const [, opened, tired, gone] = out.native;
    expect(opened).toMatchObject({ opened: true, lift: 1 });
    expect(tired).toMatchObject({ lowered: true, lift: LOWERED_LIFT });
    expect(gone?.dismissed).toBe(true);
    expect(ids(out, native)).toEqual(['top', 'opened', 'tail', 'tired']);
  });

  it('sinks a result shown often and never opened, gently', () => {
    const native = [stranger('a'), stranger('seen'), stranger('b')];
    const out = rankSearch('cat training', native, signals([record(native[1]!, { seen: 30 })]));
    expect(out.native[1]!.lift).toBeLessThan(1);
    expect(out.native[1]!.lift).toBeGreaterThanOrEqual(0.5);
    expect(ids(out, native)).toEqual(['a', 'b', 'seen']);
  });

  it('ignores YouTube Music rows and channels, keeps repeated native ids, and orders deterministically', () => {
    const native = [stranger('a'), hit('m'), stranger('a')];
    const music = { ...fan, origin: 'music' as const };
    const out = rankSearch(
      'cat training',
      native,
      signals([record(native[1]!, { origin: 'music', dismissedAt: NOW - 1 })], {
        channels: new Map([['fan', music]]),
      }),
    );
    expect(out.native).toHaveLength(3);
    expect(out.native[1]).toMatchObject({ dismissed: false, row: null, lift: 1 });
    expect(out.order).toEqual([0, 1, 2]);
  });

  it('uses the live title and channel, leaks no extra fields and does not mutate its inputs', () => {
    const native = Object.freeze([
      { ...hit('live'), title: 'Cat training live', extra: 'ignored' },
    ]);
    const row = Object.freeze(record(hit('live', 'Unrelated saved title', 'different')));
    const result = rankSearch('cat training', native, signals([row]));
    expect(result.native[0]?.hit).toEqual(hit('live', 'Cat training live'));
    expect(result.native[0]?.row).toBe(row);
    expect(row.title).toBe('Unrelated saved title');
  });
});
