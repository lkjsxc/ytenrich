// What a search shows must follow the ranking and the record, not a copy of its last results.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { startSearch } from '../src/content/features/search.ts';
import { rankSearch } from '../src/shared/search-rank.ts';
import type { ViewEnv } from '../src/views/registry.ts';
import { keepResults, resultsOf } from '../src/views/search-snapshot.ts';
import { mountSearchTab } from '../src/views/search-tab.ts';
import { FOR_YOU } from '../src/youtube/search.ts';
import { cat, fragment, route, runtime, URL_CAT } from './search-adapter-fixture.ts';

let stop: (() => void) | undefined;
beforeEach(() => {
  const area = { get: async () => ({}), set: async () => {} };
  const event = { addListener: vi.fn(), removeListener: vi.fn() };
  vi.stubGlobal('chrome', {
    runtime: { onMessage: event },
    storage: { local: area, onChanged: event },
  });
  vi.stubGlobal(
    'ResizeObserver',
    vi.fn(function observer() {
      return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
    }),
  );
});
afterEach(() => {
  stop?.();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const keep = (query: string, ...ids: string[]) => {
  const { native } = rankSearch(
    query,
    ids.map((id) => cat(id)),
  );
  const cards = native.map((rank, i) => ({
    key: `${i}:${ids[i]}`,
    href: `/watch?v=${ids[i]}`,
    rank,
    line: { age: '', views: '' },
    now: 1,
  }));
  keepResults(query, { cards, channels: [] });
};

it('leaves YouTube’s list in view once the ranking was given up, though last results are kept', async () => {
  document.body.innerHTML = `<ytd-page-manager><ytd-search><ytd-section-list-renderer><div id="contents">${fragment('search-video')}</div></ytd-section-list-renderer></ytd-search></ytd-page-manager>`;
  keep('cat', 'oldresult01');
  const rt = runtime(route(URL_CAT, 1));
  const call = vi.fn(async () => Promise.reject(Error('broken')));
  stop = startSearch({ ...rt, call: call as unknown as typeof rt.call });
  const root = document.querySelector('ytd-search')!;
  await vi.waitFor(() => expect(root.hasAttribute(FOR_YOU)).toBe(true)); // the last results, meanwhile
  await vi.waitFor(() => expect(root.hasAttribute(FOR_YOU)).toBe(false), 3000);
  await new Promise((r) => setTimeout(r, 600)); // two more reads of the page
  expect(root.hasAttribute(FOR_YOU)).toBe(false);
  expect(call).toHaveBeenCalledTimes(3);
});

it('a result marked Not interested in a kept search tab does not come back', () => {
  keep('dog', 'aaaaaaaaaaa', 'bbbbbbbbbbb');
  const rt = runtime(route(URL_CAT, 1));
  const call = vi.fn(async () => null);
  const env = { ...rt, call, instance: 'watch:search~q:dog' } as unknown as ViewEnv;
  const el = document.createElement('div');
  document.body.append(el);
  stop = mountSearchTab(el, env) as () => void;
  const ids = () =>
    [...el.querySelectorAll<HTMLAnchorElement>('.rcard')].map((c) => c.href.slice(-11));
  expect(ids()).toEqual(['aaaaaaaaaaa', 'bbbbbbbbbbb']);
  el.querySelector<HTMLElement>('.rcard .rno')!.click();
  expect(call).toHaveBeenCalledWith('dismissed', { id: 'aaaaaaaaaaa' });
  rt.settings.set({ ...rt.settings.get(), searchForYou: false }); // YouTube order
  expect(ids()).toEqual(['bbbbbbbbbbb']);
  expect(resultsOf('dog')?.cards.map((c) => c.rank.hit.id)).toEqual(['bbbbbbbbbbb']);
});
