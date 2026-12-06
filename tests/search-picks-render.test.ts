import { afterEach, expect, it, vi } from 'vitest';
import {
  createSearchPicksRenderer,
  searchPickRows,
  searchPickTitle,
} from '../src/content/search-picks-render.ts';
import type { SearchPicksFrame } from '../src/content/search-results.ts';
import { rankSearch } from '../src/shared/search-rank.ts';
import { itemRootOf, shortsLinkOf } from '../src/youtube/extract.ts';
import { searchHits } from '../src/youtube/search.ts';
import { fixturePage, fragment } from './search-adapter-fixture.ts';

const STRIP = '[ytenrich-search-picks]';
const MARK = '[ytenrich-search-jump]';
let render: ReturnType<typeof createSearchPicksRenderer> | undefined;
afterEach(() => {
  render?.(null);
  render = undefined;
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

function fixture(indices: number[], nav = 1, revision = 1): SearchPicksFrame {
  const root = fixturePage();
  const shelf = document.createElement('div');
  shelf.innerHTML = fragment('search-shorts');
  root.append(shelf);
  return frame(root, indices, nav, revision);
}
function frame(root: Element, indices: number[], nav = 1, revision = 1): SearchPicksFrame {
  const native = searchHits(root)!;
  const ranking = rankSearch(
    'cat',
    native.map((h) => h.hit),
  );
  return {
    root,
    nav,
    revision,
    native,
    ranking: {
      native: ranking.native,
      picks: indices.map((i) => ({ ...ranking.native[i]!, eligible: true })),
    },
  };
}
const positions = (f: SearchPicksFrame) => searchPickRows(f).map((r) => r.index + 1);

it('drops the first three native positions, requires two remaining picks and caps at four', () => {
  const f = fixture([0, 1, 2, 3]);
  expect(positions(f)).toEqual([]);
  expect(positions(frame(f.root, [3, 4]))).toEqual([4, 5]);
  expect(positions(frame(f.root, [5, 4, 0, 3, 2]))).toEqual([6, 5, 4]);
  expect(positions(frame(f.root, [0, 1, 2]))).toEqual([]);
  render = createSearchPicksRenderer();
  render(f);
  expect(f.root.querySelector(STRIP)).toBeNull();
  for (const id of ['extra000001', 'extra000002']) {
    const copy = f.native[0]!.el.cloneNode(true) as Element;
    for (const a of copy.querySelectorAll('a[href]'))
      a.setAttribute('href', a.getAttribute('href')!.replace(f.native[0]!.hit.id, id));
    f.root.append(copy);
  }
  expect(positions(frame(f.root, [7, 5, 6, 3, 4]))).toEqual([8, 6, 7, 4]);
});

it('skips dismissed, missing and local-only picks before the usefulness gate', () => {
  const f = fixture([4, 5, 0]);
  f.native[4]!.el.setAttribute('ytenrich-dismissed', '');
  expect(positions(f)).toEqual([]);
  const next = frame(f.root, [3, 4, 5, 0]);
  const local = { ...next.ranking.picks[0]!, nativeIndex: null };
  expect(
    positions({ ...next, ranking: { ...next.ranking, picks: [local, ...next.ranking.picks] } }),
  ).toEqual([4, 6]);
});

it('renders exact copy, native hrefs, region/list semantics and leaves native order and count untouched', () => {
  const f = fixture([4, 5, 0, 3, 2]);
  const before = [...f.root.children];
  render = createSearchPicksRenderer();
  render(f);
  const strip = f.root.querySelector(STRIP)!;
  expect(f.root.firstElementChild).toBe(strip);
  expect(strip.getAttribute('role')).toBe('region');
  expect(strip.getAttribute('aria-label')).toBe('For you');
  expect(strip.querySelector('.yte-search-head span')?.textContent).toBe('For you');
  expect(strip.querySelector('.yte-search-head span')?.getAttribute('title')).toBe(
    'Ranked from your viewing on this device. Nothing leaves your browser.',
  );
  expect(strip.querySelector('.yte-search-head button')?.textContent).toBe('Hide');
  const links = [...strip.querySelectorAll('li a')];
  expect(links.map((a) => a.getAttribute('href'))).toEqual([4, 5, 3].map((i) => f.native[i]!.href));
  expect(links.every((a) => itemRootOf(a) === null && !a.hasAttribute('target'))).toBe(true);
  expect(strip.querySelectorAll('li')).toHaveLength(3);
  expect(links.map((a) => a.getAttribute('title'))).toEqual(
    [4, 5, 3].map((i) => f.native[i]!.hit.title),
  );
  expect(links.map((a) => a.textContent)).toEqual(
    [4, 5, 3].map((i) => searchPickTitle(f.native[i]!.hit.title)),
  );
  expect(strip.querySelectorAll('img, svg')).toHaveLength(0);
  expect(shortsLinkOf(links[0]!)).toBeUndefined();
  expect(shortsLinkOf(f.native[4]!.el.querySelector('a'))).toBe(f.native[4]!.hit.id);
  expect(strip.querySelector('li .yte-search-kind')?.textContent).toBe('Short');
  expect([...f.root.children].slice(1)).toEqual(before);
  expect(searchHits(f.root)?.map((h) => h.el)).toEqual(f.native.map((h) => h.el));
  render(null);
  expect([...f.root.children]).toEqual(before);
});

it('trims only trailing hashtags, retaining inline tags and nonempty original titles', () => {
  expect(searchPickTitle('Cat moments #cat #shorts')).toBe('Cat moments');
  expect(searchPickTitle('猫 #猫 #shorts')).toBe('猫');
  expect(searchPickTitle('C# tips #shorts')).toBe('C# tips');
  expect(searchPickTitle('An inline #cat tag')).toBe('An inline #cat tag');
  expect(searchPickTitle('Title #')).toBe('Title #');
  expect(searchPickTitle('#shorts')).toBe('#shorts');
  expect(searchPickTitle('#cat #shorts')).toBe('#cat #shorts');
  expect(searchPickTitle('Title #cat  ')).toBe('Title');
});

it('jumps to the exact occurrence with instant center scrolling and a 1.2s outline; recycled targets are ignored', () => {
  vi.useFakeTimers();
  const f = fixture([4, 5]);
  render = createSearchPicksRenderer();
  render(f);
  const el = f.native[4]!.el;
  const scroll = vi.spyOn(el, 'scrollIntoView').mockImplementation(() => {});
  const jump = f.root.querySelector<HTMLButtonElement>('li button')!;
  expect(jump.textContent).toBe('↓ 5');
  expect(jump.title).toBe('Jump to result 5');
  jump.click();
  expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'instant' });
  expect(f.root.querySelector(MARK)).toBe(el);
  vi.advanceTimersByTime(1199);
  expect(el.matches(MARK)).toBe(true);
  vi.advanceTimersByTime(1);
  expect(el.matches(MARK)).toBe(false);
  el.setAttribute('ytenrich-dismissed', '');
  jump.click();
  expect(scroll).toHaveBeenCalledTimes(1);
  expect(f.root.querySelector(MARK)).toBeNull();
});

it('retains the strip and unchanged rows across revisions, hides for the navigation only and clears on null', () => {
  const f = fixture([4, 5]);
  render = createSearchPicksRenderer();
  render(f);
  const strip = f.root.querySelector(STRIP)!;
  const link = strip.querySelector('li a')!;
  render(frame(f.root, [4, 5, 3], 1, 2));
  expect(f.root.querySelector(STRIP)).toBe(strip);
  expect(strip.querySelector('li a')).toBe(link);
  render(frame(f.root, [3, 4], 1, 1)); // stale revision
  expect(strip.querySelector('li a')).toBe(link);
  strip.querySelector<HTMLButtonElement>('.yte-search-head button')!.click();
  expect(f.root.querySelector(STRIP)).toBeNull();
  render(null);
  render(frame(f.root, [4, 5, 3], 1, 3));
  expect(f.root.querySelector(STRIP)).toBeNull();
  render(frame(f.root, [4, 5], 2, 4));
  expect(f.root.querySelector(STRIP)).not.toBeNull();
  render(null);
  expect(f.root.querySelector(STRIP)).toBeNull();
});
