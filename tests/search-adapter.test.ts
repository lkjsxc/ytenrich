import { afterEach, expect, it, vi } from 'vitest';
import { hideOverexposed } from '../src/content/features/hide-overexposed.ts';
import { startSearch } from '../src/content/features/search.ts';
import type { Runtime } from '../src/content/runtime.ts';
import type { SearchFrame } from '../src/content/search-results.ts';
import { call } from '../src/shared/protocol.ts';
import { type SearchRequest, searchReply } from '../src/shared/search-protocol.ts';
import { rankSearch } from '../src/shared/search-rank.ts';
import { extractItem } from '../src/youtube/extract.ts';
import { activeSearchRoot, searchHits, searchPageQuery } from '../src/youtube/search.ts';
import {
  background,
  fixturePage,
  fragment,
  route,
  row,
  runtime,
  seed,
  URL_CAT,
} from './search-adapter-fixture.ts';

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const begin = (rt: ReturnType<typeof runtime>, url = URL_CAT, nav = 2) => {
  document.dispatchEvent(new Event('yt-navigate-start'));
  rt.page.set(route(url, nav));
  document.dispatchEvent(new Event('yt-navigate-finish'));
};
const last = (frames: (SearchFrame | null)[]) => frames.at(-1);

it('replays saved results through typed IPC, follows continuation and leaves the native DOM alone', async () => {
  const bg = await background();
  const root = fixturePage();
  const first = searchHits(root)![0]!.hit;
  const shorts = document.createElement('div');
  shorts.innerHTML = fragment('search-shorts');
  const local = searchHits(shorts)![0]!.hit;
  const past = Date.now() - 10_000;
  // Shorts lack channel in the saved DOM: the prior local row supplies the known channel for personalization.
  await seed(bg.db, [row(first, past), row({ ...local, channel: 'Fan' }, past)], past, [
    first.channel,
    'Fan',
  ]);
  const rt = runtime(route(URL_CAT, 1));
  const frames: (SearchFrame | null)[] = [];
  const fetch = vi.fn(() => {
    throw Error('unexpected network');
  });
  const xhr = vi.fn(() => {
    throw Error('unexpected XHR');
  });
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('XMLHttpRequest', xhr);
  const beacon = vi.spyOn(navigator, 'sendBeacon').mockImplementation(() => false);
  const original = root.innerHTML;
  dispose = startSearch(rt, (frame) => frames.push(frame));
  begin(rt);
  await vi.waitFor(() => expect(last(frames)?.ranking.native[0]?.row?.id).toBe(first.id));
  expect(root.innerHTML).toBe(original);
  expect(last(frames)?.ranking.native.map((p) => p.hit.id)).toEqual([first.id]);
  expect(last(frames)?.ranking.order).toEqual([0]);
  root.append(shorts);
  const continued = root.innerHTML;
  await vi.waitFor(() => expect(last(frames)?.native).toHaveLength(6));
  const final = last(frames)!;
  expect(final.native.map((h) => h.el)).toEqual(searchHits(root)!.map((h) => h.el));
  expect(final.ranking.native.map((p) => p.hit.id)).toEqual(searchHits(root)!.map((h) => h.hit.id));
  expect([...final.ranking.order].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  const at = final.native.findIndex((h) => h.hit.id === local.id);
  expect(final.ranking.native[at]?.row?.channel).toBe('Fan');
  expect(root.innerHTML).toBe(continued);
  expect(fetch).not.toHaveBeenCalled();
  expect(xhr).not.toHaveBeenCalled();
  expect(beacon).not.toHaveBeenCalled();
  expect(bg.messages.filter((m) => m.type === 'searchRank')).toHaveLength(2);
  // Real background mutation path re-ranks: an open is marked, Not interested leaves the order.
  const framesBefore = frames.length;
  await call('opened', first);
  await vi.waitFor(() => expect(last(frames)?.ranking.native[0]?.opened).toBe(true));
  expect(frames.slice(framesBefore)).not.toContain(null); // the list stays on screen meanwhile
  await call('dismissed', { id: local.id });
  await vi.waitFor(() => expect(last(frames)?.ranking.order).not.toContain(at));
  await call('clear', null);
  await vi.waitFor(() => expect(last(frames)?.ranking.native.every((r) => !r.row)).toBe(true));
  rt.settings.set({ ...rt.settings.get(), statsEnabled: false });
  expect(last(frames)).toBeNull();
  expect(root.innerHTML).toBe(continued);
});

it('rejects stale replies across navigation, filter, unknown root and consent; failure leaves native untouched', async () => {
  await background();
  const root = fixturePage();
  const original = root.innerHTML;
  const rt = runtime(route(URL_CAT, 1));
  const pending: {
    q: SearchRequest;
    resolve: (r: ReturnType<typeof searchReply>) => void;
    reject: (e: Error) => void;
  }[] = [];
  const mockCall = ((_type: 'searchRank', q: SearchRequest) =>
    new Promise<ReturnType<typeof searchReply>>((resolve, reject) =>
      pending.push({ q, resolve, reject }),
    )) as typeof call;
  const frames: (SearchFrame | null)[] = [];
  dispose = startSearch({ ...rt, call: mockCall }, (frame) => frames.push(frame));
  await vi.waitFor(() => expect(pending).toHaveLength(1));
  // A filtered search is YouTube's own order: no request, and the stale reply draws nothing.
  begin(rt, `${URL_CAT}&sp=EgIQAQ`, 2);
  pending[0]!.resolve(searchReply(pending[0]!.q, rankSearch('cat', pending[0]!.q.native)));
  await new Promise((r) => setTimeout(r, 50));
  expect(pending).toHaveLength(1);
  expect(frames).toEqual([]);
  begin(rt, URL_CAT, 3);
  await vi.waitFor(() => expect(pending).toHaveLength(2));
  pending[1]!.resolve(searchReply(pending[1]!.q, rankSearch('cat', pending[1]!.q.native)));
  await vi.waitFor(() => expect(last(frames)?.native).toHaveLength(1));
  expect(last(frames)?.ranking.order).toEqual([0]);
  const hidden = document.createElement('ytd-search');
  root.parentElement!.append(hidden);
  rt.tick();
  await vi.waitFor(() => expect(last(frames)).toBeNull());
  expect(activeSearchRoot()).toBeNull();
  hidden.remove();
  rt.tick();
  await vi.waitFor(() => expect(pending).toHaveLength(3));
  pending[2]!.reject(Error('offline IPC'));
  await vi.waitFor(() => expect(rt.log.write).toHaveBeenCalled());
  expect(last(frames)).toBeNull();
  rt.settings.set({ ...rt.settings.get(), statsEnabled: false });
  expect(root.innerHTML).toBe(original);
});

it('exempts active native search hits from automatic hide/dim but retains explicit dismissal and watch behavior', async () => {
  await background();
  const root = fixturePage();
  const el = searchHits(root)![0]!.el;
  const watch = document.querySelector('ytd-watch-flexy yt-lockup-view-model')!;
  const rt = runtime(route(URL_CAT, 1));
  const native = { ...extractItem(el)!, el, surface: 'search' as const };
  const related = { ...extractItem(watch)!, el: watch, surface: 'watch' as const };
  el.setAttribute('ytenrich-hidden', '');
  el.setAttribute('ytenrich-dismissed', '');
  dispose = hideOverexposed.start(rt as unknown as Runtime);
  await vi.waitFor(() => expect(el.hasAttribute('ytenrich-hidden')).toBe(false));
  await vi.waitFor(() => expect(rt.suppressed.size).toBe(0));
  rt.suppressed.add(native.id);
  rt.suppressed.add(related.id);
  rt.item(native);
  rt.item(related);
  expect(el.hasAttribute('ytenrich-hidden')).toBe(false);
  expect(el.hasAttribute('ytenrich-dismissed')).toBe(true);
  expect(watch.hasAttribute('ytenrich-hidden')).toBe(true);
  expect(rt.hidden.get()).toBe(1);
  rt.settings.set({ ...rt.settings.get(), hideMode: 'dim' });
  expect(el.hasAttribute('ytenrich-dim')).toBe(false);
  expect(watch.hasAttribute('ytenrich-dim')).toBe(true);
});

it('recognizes explicit filter/sort and opaque operators, which keep YouTube’s order', () => {
  for (const u of [
    `${URL_CAT}&sp=x`,
    `${URL_CAT}&sort=2`,
    `${URL_CAT}&foo=x`,
    `${URL_CAT}+-dog`,
    `${URL_CAT}+OR+dog`,
    `${URL_CAT}+channel:foo`,
  ]) {
    expect(searchPageQuery(u)?.compose).toBe(false);
  }
  expect(searchPageQuery(URL_CAT)?.compose).toBe(true);
  expect(searchPageQuery(`${URL_CAT}&search_query=dog`)).toBeNull();
});
