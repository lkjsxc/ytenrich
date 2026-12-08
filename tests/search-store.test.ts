import { describe, expect, it } from 'vitest';
import type { SearchCard } from '../src/views/search-cards.ts';
import {
  KEEP_QUERIES,
  openQueries,
  parseResults,
  storedForm,
  youtubeHref,
} from '../src/views/search-store.ts';

const card = (id: string, href = `/watch?v=${id}`): SearchCard => ({
  key: id,
  href,
  now: 1,
  line: { age: '1 day ago', views: '3 views' },
  rank: {
    hit: { id, kind: 'video' as const, title: `t ${id}`, channel: 'c' },
    nativeIndex: 0,
    relevance: 0 as const,
    preference: null,
    lift: 1,
    row: null,
    opened: false,
    lowered: false,
    dismissed: false,
  },
});
const snap = (...ids: string[]) => ({ cards: ids.map((i) => card(i)), channels: [] });

describe('search results in storage', () => {
  it('links only to youtube.com', () => {
    expect(youtubeHref('/watch?v=abc')).toBe(true);
    expect(youtubeHref('https://www.youtube.com/@x')).toBe(true);
    expect(youtubeHref('//evil.example/x')).toBe(false);
    expect(youtubeHref('https://evil.example/watch')).toBe(false);
    expect(youtubeHref('javascript:alert(1)')).toBe(false);
  });

  it('drops malformed entries and cards, and keeps the newest queries', () => {
    const many = Array.from({ length: KEEP_QUERIES + 3 }, (_, i) => [`q${i}`, snap(`v${i}`)]);
    const parsed = parseResults([
      ...many,
      ['bad', { cards: [card('x', 'https://evil.example/')], channels: [] }],
      ['', snap('y')],
      'junk',
    ]);
    expect(parsed.map(([q]) => q)).toEqual(many.slice(-KEEP_QUERIES + 3).map(([q]) => q));
    expect(parseResults({})).toEqual([]);
  });

  it('keeps only queries whose search tab is in a saved layout', () => {
    const layout = {
      t: 'split',
      children: [{ tabs: ['player', 'search~q:lofi%20radio', 'search~q:%E3%81%82'] }],
    };
    const open = openQueries({ 'layout:watch': layout, settings: { x: 'search~q:no' } });
    expect([...open]).toEqual(['lofi radio', 'あ']);
    const stored = storedForm(
      [
        ['gone', snap('a')],
        ['lofi radio', snap('b')],
      ],
      open,
    );
    expect(stored.map(([q]) => q)).toEqual(['lofi radio']);
    expect(parseResults(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
  });
});
