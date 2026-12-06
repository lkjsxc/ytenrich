import { afterEach, expect, it, vi } from 'vitest';
import { call, SEARCH_REV_KEY } from '../src/shared/protocol.ts';
import {
  SEARCH_NATIVE_LIMIT,
  SEARCH_SCAN_LIMIT,
  type SearchRequest,
} from '../src/shared/search-protocol.ts';
import { background, cat, row, seed } from './search-adapter-fixture.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const request = (
  asOf: number,
  native: SearchRequest['native'] = [],
  revision = 1,
): SearchRequest => ({
  nav: 1,
  query: 'cat training',
  revision,
  asOf,
  native,
  allowLocal: true,
});

it('bounds the recent pool, but reads older loaded native ids by primary key', async () => {
  const bg = await background();
  const now = Date.now();
  const old = cat('older');
  const fresh = Array.from({ length: SEARCH_SCAN_LIMIT }, (_, i) =>
    row({ ...cat(`other-${i}`, ''), title: 'Unrelated' }, now - 1000),
  );
  await seed(bg.db, [row(old, now - 2000), ...fresh], now - 2000, ['Fan']);
  const initial = await call('searchRank', request(now));
  expect(initial.ranking.picks).toEqual([]);
  const loaded = await call('searchRank', request(now, [old], 2));
  expect(loaded.ranking.native[0]?.priorOffer).toBe(true);
  expect(loaded.ranking.picks[0]?.hit.id).toBe(old.id);
  expect(loaded.ranking.picks[0]?.nativeIndex).toBe(0);
  await expect(
    call(
      'searchRank',
      request(
        now,
        Array.from({ length: SEARCH_NATIVE_LIMIT + 1 }, () => old),
      ),
    ),
  ).rejects.toThrow('invalid searchRank request');
  const count = await bg.db.done(
    (await bg.db.openDb()).transaction(bg.db.VIDEOS).objectStore(bg.db.VIDEOS).count(),
  );
  expect(count).toBe(SEARCH_SCAN_LIMIT + 1);
  expect(Object.keys(bg.store)).toEqual(['settings']);
});

it('freezes pre-search evidence during offer/seen batches and ignores post-cutoff channels and rows', async () => {
  const bg = await background();
  const now = Date.now();
  const known = cat('known');
  const late = cat('late', 'Late');
  await seed(bg.db, [row(known, now - 1000)], now - 1000, ['Fan']);
  await seed(bg.db, [row(late, now, { offers: 5 })], now, ['Late']);
  const q = request(now, [known, late]);
  const before = await call('searchRank', q);
  expect(before.ranking.native[0]?.priorOffer).toBe(true);
  expect(before.ranking.native[1]?.priorOffer).toBe(false);
  expect(before.ranking.native[1]?.score).toBe(0.5);
  await call('record', { hidden: 0, items: [{ ...known, surface: 'search' }] });
  await call('offer', { items: [{ ...known, surface: 'search' }] });
  const after = await call('searchRank', { ...q, revision: 2 });
  expect(after.ranking).toEqual(before.ranking);
  expect(bg.store[SEARCH_REV_KEY]).toBeUndefined();
  // Consent is enforced at the background even if the caller has a stale enabled setting.
  await bg.set({ settings: { statsEnabled: false } });
  const disabled = await call('searchRank', { ...q, revision: 3 });
  expect(disabled.ranking.native.every((h) => h.score === null)).toBe(true);
  expect(disabled.ranking.picks).toEqual([]);
});

it('uses the existing suppression judge without deleting native annotations', async () => {
  const bg = await background();
  await bg.set({ settings: { hideMode: 'hide', hideThreshold: 1 } });
  const now = Date.now();
  const h = cat('suppressed');
  await seed(
    bg.db,
    [
      row(h, now - 1000, {
        firstSeen: now - 2 * 86400_000,
        offers: 5,
        seen: 3,
      }),
    ],
    now - 1000,
    ['Fan'],
  );
  const q = request(now, [h]);
  const hidden = await call('searchRank', q);
  expect(hidden.ranking.native[0]?.hit.id).toBe(h.id);
  expect(hidden.ranking.native[0]?.eligible).toBe(false);
  expect(hidden.ranking.picks).toEqual([]);
  await bg.set({ settings: { hideMode: 'off' } });
  const visible = await call('searchRank', { ...q, revision: 2 });
  expect(visible.ranking.picks[0]?.hit.id).toBe(h.id);
});
