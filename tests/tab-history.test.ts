import { expect, it } from 'vitest';
import { hasOwnHistory, tabOfUrl, tabStep } from '../src/wm/tab-history.ts';

const Y = 'https://www.youtube.com';
const LOFI = 'search~q:lofi';
const list = (...paths: string[]) => paths.map((p) => ({ url: Y + p }));

it('maps addresses to the route tab that shows them', () => {
  expect(tabOfUrl(`${Y}/`)).toBe('home');
  expect(tabOfUrl(`${Y}/watch?v=abcdefghijk&t=3s`)).toBe('player');
  expect(tabOfUrl(`${Y}/results?search_query=lofi`)).toBe(LOFI);
  expect(tabOfUrl(`${Y}/@chan/videos`)).toBe('page');
  expect(tabOfUrl(`${Y}/shorts/abcdefghijk`)).toBeUndefined();
  expect(tabOfUrl('https://music.youtube.com/')).toBeUndefined();
});

it("steps a tab through its own addresses, over other tabs' ones", () => {
  // 0 home, 1 lofi, 2 video A, 3 channel X, 4 video B, 5 channel Y (current), 6 video C (forward)
  const e = list(
    '/',
    '/results?search_query=lofi',
    '/watch?v=AAAAAAAAAAA',
    '/@x',
    '/watch?v=BBBBBBBBBBB&t=10s',
    '/@y',
    '/watch?v=CCCCCCCCCCC',
  );
  expect(tabStep(e, 5, 'page', -1)).toBe(-2); // Page: @y -> @x
  expect(tabStep(e, 5, 'player', -1)).toBe(-3); // Player shows B; back to A
  expect(tabStep(e, 5, 'player', 1)).toBe(1); // forward to C
  expect(tabStep(e, 5, 'page', 1)).toBeNull();
  expect(tabStep(e, 5, 'home', -1)).toBeNull(); // Home has one address
  expect(tabStep(e, 5, 'home~2', -1)).toBeNull();
  expect(tabStep(e, 5, LOFI, -1)).toBeNull();
  expect(tabStep(e, 5, 'stats', -1)).toBeNull();
  expect(tabStep(e, 3, 'page', 1)).toBe(2); // from @x forward to @y
});

it('skips repeats of the address a tab shows (a start time, a reload)', () => {
  const e = list('/watch?v=AAAAAAAAAAA', '/watch?v=BBBBBBBBBBB', '/watch?v=BBBBBBBBBBB&t=5s');
  expect(tabStep(e, 2, 'player', -1)).toBe(-2);
  const f = list('/results?search_query=lofi', '/results?search_query=lofi&sp=EgIQAQ%3D%3D');
  expect(tabStep(f, 1, LOFI, -1)).toBe(-1); // a filter is a step of its own
});

it('knows which tabs have a history of their own', () => {
  expect(['player', 'page', 'home', 'home~2', LOFI].every(hasOwnHistory)).toBe(true);
  expect(['stats', 'history', 'recommended~1'].some(hasOwnHistory)).toBe(false);
});
