// Back on a search (owner Post 376615): its last results at once, never YouTube's list until something moves.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { startSearch } from '../src/content/features/search.ts';
import type { SearchRequest } from '../src/shared/search-protocol.ts';
import { rankSearch } from '../src/shared/search-rank.ts';
import { FOR_YOU } from '../src/youtube/search.ts';
import { fragment, route, runtime, URL_CAT } from './search-adapter-fixture.ts';

const WATCH = 'https://www.youtube.com/watch?v=abcdefghijk';
let stop: (() => void) | undefined;
beforeEach(() => {
  vi.stubGlobal('chrome', {
    runtime: { onMessage: { addListener: vi.fn(), removeListener: vi.fn() } },
    storage: {
      local: { get: async () => ({}), set: async () => {} },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  });
  vi.stubGlobal(
    'ResizeObserver',
    vi.fn(function observer() {
      return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
    }),
  );
  document.body.innerHTML = `<ytd-page-manager><ytd-search><ytd-section-list-renderer><div id="contents">${fragment('search-video')}</div></ytd-section-list-renderer></ytd-search></ytd-page-manager>`;
});
afterEach(() => {
  stop?.();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

function open() {
  const rt = runtime(route(URL_CAT, 1));
  const answer = (req: SearchRequest) => ({
    nav: req.nav,
    query: req.query,
    revision: req.revision,
    asOf: req.asOf,
    ranking: rankSearch(req.query, req.native),
  });
  const call = vi.fn(async (_name: string, req: SearchRequest): Promise<unknown> => answer(req));
  stop = startSearch({ ...rt, call: call as unknown as typeof rt.call });
  const root = document.querySelector<HTMLElement>('ytd-search')!;
  const ours = () => root.hasAttribute(FOR_YOU) && Boolean(root.querySelector('ytenrich-search'));
  const leave = () => document.dispatchEvent(new Event('yt-navigate-start'));
  const arrive = (url: string, nav: number) => {
    root.toggleAttribute('hidden', url === WATCH);
    rt.page.set({ ...route(url, nav), kind: url === WATCH ? 'watch' : 'search' });
  };
  return { rt, call, answer, ours, leave, arrive };
}

it('keeps the cards while the page changes and shows them again at once on return', async () => {
  const { call, ours, leave, arrive } = open();
  await vi.waitFor(() => expect(ours()).toBe(true));
  leave();
  expect(ours()).toBe(true); // not YouTube's list for the moment before the video's page
  arrive(WATCH, 2);
  expect(ours()).toBe(false);
  call.mockImplementation(() => new Promise(() => {})); // the ranking takes its time
  leave();
  arrive(URL_CAT, 3);
  expect(ours()).toBe(true);
});

it('asks again after a failed ranking without waiting for the page to change', async () => {
  const { rt, call, answer, ours } = open();
  call.mockReset();
  call.mockRejectedValueOnce(Error('worker asleep')).mockImplementation(async (_n, r) => answer(r));
  await vi.waitFor(() => expect(call).toHaveBeenCalledTimes(2), 3000);
  await vi.waitFor(() => expect(ours()).toBe(true));
  expect(rt.log.write).toHaveBeenCalledTimes(1);
});

it('gives YouTube’s list back when the ranking keeps failing', async () => {
  const { call, ours, leave, arrive } = open();
  await vi.waitFor(() => expect(ours()).toBe(true));
  call.mockReset();
  call.mockRejectedValue(Error('broken'));
  leave();
  arrive(URL_CAT, 2);
  expect(ours()).toBe(true);
  await vi.waitFor(() => expect(ours()).toBe(false), 3000);
  expect(call).toHaveBeenCalledTimes(3);
});

it('goes on ranking after a navigation that never finished', async () => {
  const { rt, call, ours, leave } = open();
  await vi.waitFor(() => expect(ours()).toBe(true));
  const before = call.mock.calls.length;
  const now = Date.now();
  leave();
  rt.tick();
  vi.spyOn(Date, 'now').mockReturnValue(now + 4000);
  rt.tick();
  await vi.waitFor(() => expect(call.mock.calls.length).toBeGreaterThan(before), 3000);
  expect(ours()).toBe(true);
  vi.restoreAllMocks();
});

it('keeps the words being typed when the same search arrives again', async () => {
  const { ours, leave, arrive } = open();
  await vi.waitFor(() => expect(ours()).toBe(true));
  const shadow = document.querySelector('ytenrich-search')!.shadowRoot!;
  const field = shadow.querySelector<HTMLInputElement>('.squery')!;
  leave();
  field.focus();
  field.value = 'dog';
  arrive(URL_CAT, 2);
  expect(shadow.activeElement).toBe(field);
  expect(field.value).toBe('dog');
});
