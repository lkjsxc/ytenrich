import { afterEach, expect, it, vi } from 'vitest';
import { hideOverexposed } from '../src/content/features/hide-overexposed.ts';
import { type SearchPicksFrame, startSearchPicks } from '../src/content/features/search-picks.ts';
import type { Runtime } from '../src/content/runtime.ts';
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
const last = (frames: (SearchPicksFrame | null)[]) => frames.at(-1);

it('replays saved results through typed IPC, deduplicates continuation and makes no network or DOM changes', async () => {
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
  const frames: (SearchPicksFrame | null)[] = [];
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
  dispose = startSearchPicks(rt, (frame) => frames.push(frame));
  begin(rt);
  await vi.waitFor(() =>
    expect(last(frames)?.ranking.picks.map((p) => p.hit.id)).toContain(first.id),
  );
  expect(root.innerHTML).toBe(original);
  expect(last(frames)?.ranking.native.map((p) => p.hit.id)).toEqual([first.id]);
  expect(last(frames)?.ranking.picks.some((p) => p.hit.id === local.id)).toBe(false);
  root.append(shorts);
  const continued = root.innerHTML;
  await vi.waitFor(() => expect(last(frames)?.native).toHaveLength(6));
  const final = last(frames)!;
  expect(final.native.map((h) => h.el)).toEqual(searchHits(root)!.map((h) => h.el));
  expect(final.ranking.native.map((p) => p.hit.id)).toEqual(searchHits(root)!.map((h) => h.hit.id));
  const selected = final.ranking.picks.filter((p) => p.hit.id === local.id);
  expect(selected).toHaveLength(1);
  expect(selected[0]?.nativeIndex).toBe(1);
  expect(root.innerHTML).toBe(continued);
  expect(fetch).not.toHaveBeenCalled();
  expect(xhr).not.toHaveBeenCalled();
  expect(beacon).not.toHaveBeenCalled();
  expect(bg.messages.filter((m) => m.type === 'searchRank')).toHaveLength(2);
  expect(bg.messages.every((m) => m.type === 'searchRank' && !m.req.allowLocal)).toBe(true);
  // Real background mutation path invalidates the content frame and recomputes without the opened/dismissed id.
  await call('opened', first);
  await vi.waitFor(() => {
    expect(last(frames)?.ranking.picks.some((p) => p.hit.id === first.id)).toBe(false);
  });
  await call('dismissed', { id: local.id });
  await vi.waitFor(() =>
    expect(last(frames)?.ranking.picks.some((p) => p.hit.id === local.id)).toBe(false),
  );
  await call('clear', null);
  await vi.waitFor(() => expect(last(frames)?.ranking.picks).toEqual([]));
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
  const frames: (SearchPicksFrame | null)[] = [];
  dispose = startSearchPicks({ ...rt, call: mockCall }, (frame) => frames.push(frame));
  await vi.waitFor(() => expect(pending).toHaveLength(1));
  begin(rt, `${URL_CAT}&sp=EgIQAQ`, 2);
  pending[0]!.resolve(searchReply(pending[0]!.q, rankSearch('cat', pending[0]!.q.native)));
  await vi.waitFor(() => expect(pending).toHaveLength(2));
  expect(frames).toEqual([]);
  expect(pending[1]!.q.allowLocal).toBe(false);
  pending[1]!.resolve(searchReply(pending[1]!.q, rankSearch('cat', pending[1]!.q.native)));
  await vi.waitFor(() => expect(last(frames)?.native).toHaveLength(1));
  expect(last(frames)?.ranking.picks).toEqual([]);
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

it('recognizes explicit filter/sort and opaque operators without permitting local additions', () => {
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
