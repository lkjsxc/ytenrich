import { IDBFactory, IDBIndex, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { emptyStat } from '../src/shared/stats-rules.ts';
import type { StatsQuery } from '../src/shared/types.ts';

const q: StatsQuery = {
  channel: 'Videos',
  sort: 'lastSeen',
  filter: 'all',
  kind: 'all',
  search: '',
  limit: 3,
};

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function seed(shape: 'recent' | 'tied' | 'split' | 'older') {
  const { CHANNELS, complete, openDb, VIDEOS } = await import('../src/background/db.ts');
  const tx = (await openDb()).transaction([VIDEOS, CHANNELS], 'readwrite');
  // The cumulative counter still includes pruned rows.
  tx.objectStore(CHANNELS).add({ name: q.channel, videos: 5000, opened: 0 });
  const store = tx.objectStore(VIDEOS);
  const now = Date.now();
  for (let i = 600; i > 0; i--) {
    const id = String(i).padStart(3, '0');
    // In the split tie, two leaders are early by primary key and the others are all late.
    const newest = shape === 'tied' || (shape === 'split' && (i <= 2 || i > 300));
    const time = newest ? now + 1 : now - 600 + i;
    store.add({ ...emptyStat(id, time), channel: q.channel });
    if (shape === 'older') {
      store.add({ ...emptyStat('other-' + id, now + i), channel: 'Elsewhere' });
    }
  }
  if (shape === 'recent') {
    for (const id of ['c', 'b', 'a']) {
      store.add({
        ...emptyStat(id, now + 1),
        channel: q.channel,
        firstSeen: now - 2 * 86_400_000,
        seen: 5,
      });
    }
    store.add({ ...emptyStat('z', now + 2), channel: q.channel });
    store.add({ ...emptyStat('newest', now + 3), channel: 'Elsewhere' });
  }
  await complete(tx);
  return (await import('../src/background/stats-read.ts')).query;
}

it('reads a bounded recent page and restores channel order at a timestamp tie', async () => {
  const query = await seed('recent');
  const reads = vi.spyOn(IDBIndex.prototype, 'getAll');
  const page = await query(q, 5);
  expect(page.rows.map((row) => row.id)).toEqual(['z', 'a', 'b']);
  expect(page.suppressed).toEqual(['a', 'b']);
  expect(page.more).toBe(true);
  expect(reads).not.toHaveBeenCalled();
});

it('keeps the earliest primary keys when a tie extends past the bounded read', async () => {
  const query = await seed('tied');
  const reads = vi.spyOn(IDBIndex.prototype, 'getAll');
  const page = await query(q, 5);
  expect(reads).toHaveBeenCalledTimes(1);
  expect(reads.mock.calls[0]?.[1]).toBeLessThan(600);
  expect(page.rows.map((row) => row.id)).toEqual(['001', '002', '003']);
  expect(page.more).toBe(true);
  expect(await query({ ...q, limit: 0 }, 5)).toEqual({ rows: [], suppressed: [], more: true });
});

it('does not truncate a tie when only two of its leaders are in the first batch', async () => {
  const query = await seed('split');
  const page = await query(q, 5);
  expect(page.rows.map((row) => row.id)).toEqual(['001', '002', '301']);
  expect(page.more).toBe(true);
});

it('finds old channel rows below newer videos from other channels', async () => {
  const query = await seed('older');
  const page = await query(q, 5);
  expect(page.rows.map((row) => row.id)).toEqual(['600', '599', '598']);
  expect(page.more).toBe(true);
  const exact = await query({ ...q, search: '  600  ' }, 5);
  expect(exact.rows.map((row) => row.id)).toEqual(['600']);
  expect(exact.more).toBe(false);
});

it('checks for an extra hit even if an outdated counter suggests many more videos', async () => {
  const query = await seed('tied');
  const { complete, openDb, VIDEOS } = await import('../src/background/db.ts');
  const tx = (await openDb()).transaction(VIDEOS, 'readwrite');
  tx.objectStore(VIDEOS).delete(IDBKeyRange.lowerBound('004'));
  await complete(tx);
  const page = await query(q, 5);
  expect(page.rows.map((row) => row.id)).toEqual(['001', '002', '003']);
  expect(page.more).toBe(false);
});
