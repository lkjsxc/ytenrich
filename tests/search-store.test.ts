import { describe, expect, it } from 'vitest';
import type { SearchCard } from '../src/views/search-cards.ts';
import {
  KEEP_QUERIES,
  openQueries,
  parseStored,
  sortStored,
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

  it('keeps the newest well-formed results of open search tabs, and removes the rest', () => {
    const tabs = Array.from({ length: KEEP_QUERIES + 2 }, (_, i) => `search~q:q${i}`);
    const storage: Record<string, unknown> = {
      'layout:watch': { tabs: [...tabs, 'search~q:bad'] },
    };
    tabs.forEach((_, i) => {
      storage[`results:q${i}`] = { at: i, ...snap(`v${i}`) };
    });
    storage['results:bad'] = { at: 99, cards: [card('x', 'https://evil.example/')], channels: [] };
    storage['results:closed'] = { at: 99, ...snap('c') };
    const { kept, stale } = sortStored(storage);
    expect(kept.map(([q]) => q)).toEqual(tabs.slice(2).map((t) => t.slice('search~q:'.length)));
    expect(stale.sort()).toEqual(['results:bad', 'results:closed', 'results:q0', 'results:q1']);
    expect(kept[0]?.[1]).toEqual(snap('v2'));
  });

  it('reads the queries of the search tabs in saved layouts', () => {
    const layout = {
      t: 'split',
      children: [{ tabs: ['player', 'search~q:lofi%20radio', 'search~q:%E3%81%82'] }],
    };
    const open = openQueries({ 'layout:watch': layout, settings: { x: 'search~q:no' } });
    expect([...open]).toEqual(['lofi radio', 'あ']);
  });

  it('stores what it reads back', () => {
    const stored = storedForm(snap('a', 'b'), 5);
    expect(parseStored(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
    expect(parseStored({ at: 1, cards: [], channels: [] })).toBeNull();
    expect(parseStored({ cards: [], channels: [] })).toBeNull();
  });
});
