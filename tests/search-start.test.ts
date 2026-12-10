import { describe, expect, it } from 'vitest';
import { RECENT_MAX, withSearch } from '../src/shared/search-recent.ts';
import { suggestions } from '../src/views/search-suggest.ts';
import { channelIdIn } from '../src/youtube/extract.ts';
import { parseSuggestions } from '../src/youtube/suggest.ts';

describe('Search tab', () => {
  it('reads YouTube’s suggestion answer (as measured live 2026-12-10)', () => {
    const body =
      'window.google.ac.h(["lo",[["lofi",0,[512]],["lofi girl",0,[512,433]],["love",0,[512]]],{"k":1,"q":"x"}])';
    expect(parseSuggestions(body)).toEqual(['lofi', 'lofi girl', 'love']);
    expect(parseSuggestions('<html>')).toEqual([]);
    expect(parseSuggestions('f({"a":1})')).toEqual([]);
    expect(parseSuggestions('f(["x",[[1],["ok"]]])')).toEqual(['ok']);
  });
  it('reads a channel id from a tile’s channel link (as measured live 2026-12-11)', () => {
    const id = 'UCSJ4gkVC6NrvII8umztf0Ow';
    expect(channelIdIn(`/channel/${id}`)).toBe(id);
    expect(channelIdIn(`/channel/${id}/videos`)).toBe(id);
    expect(channelIdIn('/@LofiGirl')).toBe('');
    expect(channelIdIn('/channel/UCshort')).toBe('');
    expect(channelIdIn(`/watch?v=x&c=/channel/${id}`)).toBe('');
  });
  it('keeps recent searches newest first, each once, bounded', () => {
    expect(withSearch(['jazz', 'Lofi'], ' lofi  girl ')).toEqual(['lofi girl', 'jazz', 'Lofi']);
    expect(withSearch(['jazz', 'Lofi'], 'LOFI')).toEqual(['LOFI', 'jazz']);
    expect(withSearch(['a'], '   ')).toEqual(['a']);
    const many = Array.from({ length: RECENT_MAX }, (_, i) => `q${i}`);
    expect(withSearch(many, 'new')).toHaveLength(RECENT_MAX);
    expect(withSearch(many, 'new').at(-1)).toBe(`q${RECENT_MAX - 2}`);
  });
  it('lists recent searches when empty; while typing, record first, then YouTube, each text once', () => {
    const recent = ['lofi girl', 'jazz piano', 'study lofi beats', 'cats'];
    expect(suggestions('  ', recent, [{ name: 'Lofi Girl' }], ['x']).map((s) => s.from)).toEqual([
      'recent',
      'recent',
      'recent',
      'recent',
    ]);
    expect(
      suggestions(
        'lofi',
        recent,
        [{ name: 'Lofi Girl' }, { name: 'Chillhop', id: 'UC0123456789abcdefghij-_' }],
        ['lofi', 'lofi girl'],
      ),
    ).toEqual([
      { text: 'lofi girl', from: 'recent' },
      { text: 'study lofi beats', from: 'recent' },
      { text: 'lofi', from: 'youtube' },
    ]);
    expect(
      suggestions(
        'chill',
        [],
        [{ name: 'Lofi Girl' }, { name: 'Chillhop', id: 'UC0123456789abcdefghij-_' }],
        ['chill music'],
      ),
    ).toEqual([
      { text: 'Chillhop', from: 'channel', channel: 'UC0123456789abcdefghij-_' },
      { text: 'chill music', from: 'youtube' },
    ]);
  });
});
