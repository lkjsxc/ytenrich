import { IDBFactory, IDBIndex, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, expect, it, vi } from 'vitest';
import { CHANNELS, complete, openDb, VIDEOS } from '../src/background/db.ts';
import { forget, judge, suppressedIds } from '../src/background/suppress.ts';
import { emptyStat, LIKED_OPENS } from '../src/shared/stats-rules.ts';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('loads liked names from primary keys once and refreshes them after forget', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  const db = await openDb();
  const tx = db.transaction([CHANNELS, VIDEOS], 'readwrite');
  const now = Date.now();
  const videos = ['below', 'at', 'above'].map((channel, i) => {
    tx.objectStore(CHANNELS).put({ name: channel, opened: LIKED_OPENS + i - 1 });
    const video = { ...emptyStat(channel, now), channel, firstSeen: now - 2 * 864e5, seen: 4 };
    tx.objectStore(VIDEOS).put(video);
    return video;
  });
  await complete(tx);

  const keys = vi.spyOn(IDBIndex.prototype, 'getAllKeys');
  const cursors = vi.spyOn(IDBIndex.prototype, 'openCursor');
  expect(videos.map(await judge(4))).toEqual([true, false, false]);
  expect(cursors).not.toHaveBeenCalled();
  expect([...(await suppressedIds(4))]).toEqual(['below']);
  expect((await suppressedIds(Infinity)).size).toBe(0);
  expect(keys).toHaveBeenCalledTimes(1);

  const update = db.transaction(CHANNELS, 'readwrite');
  update.objectStore(CHANNELS).put({ name: 'at', opened: LIKED_OPENS - 1 });
  await complete(update);
  forget();
  expect([...(await suppressedIds(4))]).toEqual(['at', 'below']);
  expect(keys).toHaveBeenCalledTimes(2);
});
