import { afterEach, expect, it, vi } from 'vitest';
import { createSearchRenderer } from '../src/content/search-render.ts';
import type { SearchFrame } from '../src/content/search-results.ts';
import { rankSearch } from '../src/shared/search-rank.ts';
import { DEFAULT_SETTINGS, type Settings } from '../src/shared/settings.ts';
import { createSignal } from '../src/shared/signal.ts';
import { cardStat } from '../src/views/search-cards.ts';
import { FOR_YOU, searchHits } from '../src/youtube/search.ts';
import { fragment, route, runtime, URL_CAT } from './search-adapter-fixture.ts';

let render: ReturnType<typeof createSearchRenderer> | undefined;
afterEach(() => {
  render?.dispose?.();
  render = undefined;
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

/** A results page as YouTube builds it: chips, then the list whose last item is the loader. */
function page(): Element {
  document.body.innerHTML = `<ytd-page-manager><ytd-search><div id="header"><ytd-search-header-renderer>chips</ytd-search-header-renderer></div><ytd-section-list-renderer>
    <div id="header-container">chips</div>
    <div id="contents"><ytd-item-section-renderer>${fragment('search-video')}${fragment('search-shorts')}</ytd-item-section-renderer>
    <ytd-continuation-item-renderer></ytd-continuation-item-renderer></div>
    </ytd-section-list-renderer></ytd-search></ytd-page-manager>`;
  return document.querySelector('ytd-search')!;
}
function frame(root: Element, order: number[], nav = 1, revision = 1): SearchFrame {
  const native = searchHits(root)!;
  const ranking = rankSearch(
    'cat',
    native.map((h) => h.hit),
  );
  return { root, nav, revision, native, ranking: { native: ranking.native, order } };
}
/** A constructible stand-in: jsdom has no ResizeObserver. */
function resizeObserver(): Pick<ResizeObserver, 'observe' | 'unobserve' | 'disconnect'> {
  return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
}

function setup(on = true) {
  const set = vi.fn(async () => {});
  vi.stubGlobal('chrome', { storage: { local: { get: async () => ({}), set } } });
  vi.stubGlobal('ResizeObserver', vi.fn(resizeObserver));
  const rt = runtime(route(URL_CAT, 1));
  const settings = createSignal<Settings>({ ...DEFAULT_SETTINGS, searchForYou: on });
  render = createSearchRenderer({ ...rt, settings });
  return { set, settings };
}
const shadow = () => document.querySelector('ytenrich-search')!.shadowRoot!;
const titles = (sel: string) =>
  [...shadow().querySelectorAll(`${sel} .rcard b`)].map((b) => b.firstChild?.textContent);

it('draws the results after the chips in the frame’s order, Shorts in their own row, and hides YouTube’s list', () => {
  setup();
  const root = page();
  const f = frame(root, [1, 0, 2, 3, 4, 5]);
  render!(f);
  const host = document.querySelector('ytenrich-search')!;
  expect(host.previousElementSibling?.id).toBe('header-container');
  expect(host.nextElementSibling?.id).toBe('contents');
  expect(root.hasAttribute(FOR_YOU)).toBe(true);
  const videos = f.native.filter((h) => h.hit.kind !== 'short').map((h) => h.hit.title);
  expect(titles('.rgrid:not(.sshorts)')).toEqual(videos);
  expect(titles('.sshorts')).toHaveLength(f.native.length - videos.length);
  // No result count: it would count only the pages loaded so far.
  expect(shadow().querySelector('.sbar')?.textContent).not.toMatch(/results/);
  // jsdom lays out one column, so the Shorts row follows two whole rows: two videos.
  expect(titles('.schans + .rgrid')).toEqual(videos.slice(0, 2));
});

it('keeps the order on screen while more results arrive, and starts over on a new page', () => {
  setup();
  const root = page();
  // The saved page holds one video and five Shorts: their row shows the order.
  const ids = () =>
    [...shadow().querySelectorAll('.sshorts .rcard')].map((c) => c.getAttribute('href'));
  render!(frame(root, [5, 4, 3]));
  const first = ids();
  render!(frame(root, [0, 5, 1, 4, 2, 3], 1, 2)); // a later YouTube page; better results go below
  expect(ids().slice(0, 3)).toEqual(first);
  expect(ids()).toHaveLength(5);
  render!(frame(root, [0, 1, 2], 2, 1));
  expect(ids()).toHaveLength(2);
  expect(ids()).not.toEqual(first);
});

it('switches to YouTube’s order in one click, keeps the switch, and removes everything on null', async () => {
  const { set, settings } = setup();
  const root = page();
  render!(frame(root, [0, 1, 2, 3, 4, 5]));
  const theirs = [...shadow().querySelectorAll('button')].find(
    (b) => b.textContent === 'YouTube order',
  )!;
  theirs.click();
  await vi.waitFor(() => expect(set).toHaveBeenCalled());
  settings.set({ ...settings.get(), searchForYou: false });
  expect(root.hasAttribute(FOR_YOU)).toBe(false);
  expect([...shadow().querySelectorAll<HTMLElement>('.rgrid')].every((g) => g.hidden)).toBe(true);
  expect(theirs.getAttribute('aria-pressed')).toBe('true');
  // Only the field shows: it moves above YouTube's chips, so the query reads first.
  expect(document.querySelector('ytenrich-search')?.nextElementSibling?.localName).toBe(
    'ytd-search-header-renderer',
  );
  expect(shadow().querySelector('.sbar')?.textContent).not.toContain('results');
  render!(null);
  expect(document.querySelector('ytenrich-search')).toBeNull();
  expect(root.hasAttribute(FOR_YOU)).toBe(false);
});

it('fills a card from the tile and the record: views, age, and the video a Mix opens with', () => {
  const root = page();
  const f = frame(root, []);
  const now = 1_800_000_000_000;
  const base = { key: 'k', now, line: { age: '2 days ago', views: '5K views' } };
  const v = cardStat({ ...base, href: f.native[0]!.href, rank: f.ranking.native[0]! });
  expect(v).toMatchObject({
    views: '5K views',
    published: now - 2 * 86_400_000,
    id: f.native[0]!.hit.id,
  });
  const mix = {
    ...f.ranking.native[0]!,
    hit: { id: 'RDabc', kind: 'mix' as const, title: 'Mix', channel: '' },
  };
  expect(cardStat({ ...base, href: '/watch?v=xyz&list=RDabc', rank: mix }).video).toBe('xyz');
});
