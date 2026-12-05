import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { channelScore, rankVideos, videoScore } from '../src/shared/recommend.ts';
import { rankSearch, type SearchHit, type SearchSignals } from '../src/shared/search-rank.ts';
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
const picks = (result: ReturnType<typeof rankSearch>): string[] =>
  result.picks.map((p) => p.hit.id);

// Saved, trimmed live video and Shorts results. Synthetic history below is deliberately separate from that DOM.
const cats = (): SearchHit[] => [
  ...nativeFixture('search-video.html'),
  ...nativeFixture('search-shorts.html'),
];

describe('search ranking', () => {
  it('preserves the actual extracted native result sequence on cold start, even with neutral prior offers', () => {
    const native = cats();
    expect(native).toHaveLength(6);
    const cold = rankSearch('cat', native);
    const neutral = rankSearch('cat', native, signals(native.map((h) => record(h, { offers: 5 }))));
    for (const out of [cold, neutral]) {
      expect(out.native.map((r) => r.hit)).toEqual(native);
      expect(out.native.map((r) => r.nativeIndex)).toEqual([0, 1, 2, 3, 4, 5]);
      expect(out.native.every((r) => r.relevance === 3)).toBe(true);
      expect(out.picks).toEqual([]);
    }
  });

  it('measures coverage and in-tier agreement with the existing score on saved search DOM', () => {
    const native = cats();
    const first = record(native[0]!, { offers: 3 });
    const second = record(native[1]!, { offers: 5 });
    const s = signals([first, second], { channels: new Map(), taste: new Map([['cat', 2]]) });
    const result = rankSearch('cat', native, s);
    expect(result.native.map((r) => r.hit)).toEqual(native); // all native pairs retain order
    expect(result.native.filter((r) => r.priorOffer)).toHaveLength(2);
    expect(result.native.filter((r) => r.eligible)).toHaveLength(6);
    expect(result.native[0]?.score).toBe(videoScore(first, undefined, NOW, s.taste));
    expect(result.native[1]?.score).toBe(videoScore(second, undefined, NOW, s.taste));
    expect(rankVideos([first, second], s.channels, NOW, s.taste).map((r) => r.id)).toEqual(
      picks(result).slice(0, 2),
    );
    expect(picks(result)).toEqual([native[1], native[0], ...native.slice(2, 5)].map((h) => h!.id));
  });

  it('makes full query relevance primary over any preference, and requires stronger lexical evidence for local additions', () => {
    const native = [
      hit('partial', 'Cat toys'),
      hit('cross', 'Cat toys', 'fan training'),
      hit('terms', 'Training your cat'),
      hit('phrase', 'Cat training at home', 'less-loved'),
      hit('substring', 'Concatenate training'),
    ];
    const lessLoved = { ...fan, name: 'less-loved', opened: 2, seen: 5 };
    const cross = { ...fan, name: 'fan training' };
    const s = signals([record(hit('local-cross', 'Cat toys', 'fan training'))], {
      channels: new Map([
        [fan.name, fan],
        [lessLoved.name, lessLoved],
        [cross.name, cross],
      ]),
    });
    const result = rankSearch(' CAT  training ', native, s, true);
    expect(result.native.map((r) => r.relevance)).toEqual([0, 1, 2, 3, 0]);
    expect(result.native[3]?.score).toBeLessThan(result.native[2]!.score!);
    expect(picks(result)).toEqual(['phrase', 'terms', 'cross']);
    const exactChannel = record(hit('local-channel', 'New upload', 'Cat training'));
    expect(
      picks(
        rankSearch(
          'cat training',
          [],
          signals([exactChannel], {
            channels: new Map([['Cat training', { ...fan, name: 'Cat training' }]]),
          }),
          true,
        ),
      ),
    ).toEqual(['local-channel']);
  });

  it('normalizes width/case/spacing, supports CJK substring matches and fails closed on blank or symbol-only queries', () => {
    const native = [hit('japanese', 'Rust 入門：猫の例'), hit('wrong', 'Trust 入門')];
    expect(picks(rankSearch('ＲＵＳＴ　入門', native, signals()))).toEqual(['japanese']);
    expect(picks(rankSearch('猫', native, signals()))).toEqual(['japanese']);
    for (const q of ['', '　 ', '+++', 'unrelated']) {
      const out = rankSearch(q, native, signals([record(hit('local'))]), true);
      expect(out.native.map((r) => r.hit)).toEqual(native);
      expect(out.picks).toEqual([]);
    }
  });

  it('limits local additions, deduplicates picks, and resolves ties by native position then local id', () => {
    const native = ['z', 'y', 'x', 'w'].map((id) => hit(id));
    const rows = [
      ...native.map((h) => record(h)),
      ...['c', 'b', 'a'].map((id) => record(hit(id), { offers: 5 })),
    ];
    const result = rankSearch('cat training', [...native, native[0]!], signals(rows), true);
    expect(result.native).toHaveLength(5);
    expect(picks(result)).toEqual(['a', 'b', 'z', 'y', 'x']);
    expect(picks(rankSearch('cat training', native, signals([...rows].reverse()), true))).toEqual(
      picks(result),
    );
    expect(picks(rankSearch('cat training', native, signals(rows)))).toEqual(['z', 'y', 'x', 'w']);
    expect(
      picks(
        rankSearch('cat training', [hit('z')], signals([record(hit('a')), record(hit('z'))]), true),
      ),
    ).toEqual(['z', 'a']);
  });

  it('excludes opened, dismissed, suppressed, Mix, music, non-offers, search-only and post-cutoff local rows', () => {
    const rows = [
      record(hit('opened'), { opened: 1 }),
      record(hit('dismissed'), { dismissedAt: NOW - 1 }),
      record(hit('suppressed')),
      record(hit('mix'), { kind: 'mix' }),
      record(hit('music'), { origin: 'music' }),
      record(hit('unoffered'), { seen: 0, offers: 0, via: '' }),
      record(hit('search-only'), { via: 'search', surfaces: { search: 2 } }),
      record(hit('recent'), { lastSeen: NOW, offers: 5 }),
      record(hit('invalid'), { offers: Number.NaN }),
      record(hit('fatigued'), { seen: 100 }),
      record(hit('stale'), { lastSeen: NOW - 3600_000 * 24 * 30 }),
      record(hit('earlier-home'), { via: 'search', surfaces: { home: 1 } }),
    ];
    const s = signals(rows, { suppressed: new Set(['suppressed']) });
    expect(picks(rankSearch('cat training', [], s, true))).toEqual(['earlier-home']);
    const native = rows.slice(0, 3).map((r) => hit(r.id));
    const result = rankSearch('cat training', native, s);
    expect(result.native.map((r) => r.hit)).toEqual(native);
    expect(result.picks).toEqual([]);
    const fresh = rankSearch('cat training', [hit('recent')], s).native[0]!;
    expect(fresh.priorOffer).toBe(false);
    expect(fresh.score).toBe(channelScore(fan)); // not today's synthetic freshness/insistence
    expect(rankSearch('cat training', [hit('invalid')], s).native[0]?.score).toBeNull();
  });

  it('uses live title and channel, does not leak extra fields, and does not mutate its inputs', () => {
    const native = Object.freeze([
      { ...hit('live'), title: 'Cat training live', extra: 'ignored' },
    ]);
    const row = Object.freeze(record(hit('live', 'Unrelated saved title', 'different')));
    const result = rankSearch('cat training', native, signals([row]));
    expect(result.native[0]?.hit).toEqual(hit('live', 'Cat training live'));
    expect(result.native[0]?.score).toBe(videoScore({ ...row, title: native[0]!.title }, fan, NOW));
    expect(row.title).toBe('Unrelated saved title');
  });
});
