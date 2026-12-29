import { IDBFactory, IDBIndex, IDBKeyRange } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';
import { complete, openDb } from '../src/background/db.ts';
import { recommend } from '../src/background/recommend.ts';
import { emptyStat } from '../src/shared/stats-rules.ts';
import * as taste from '../src/shared/taste.ts';

it('stops only the single-channel scan when both title samples fill', async ({
  onTestFinished,
}) => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  onTestFinished(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const now = 1_800_000_000_000;
  vi.spyOn(Date, 'now').mockReturnValue(now);
  const tx = (await openDb()).transaction('videos', 'readwrite');
  const store = tx.objectStore('videos');
  // The first 399 rows count twice. Dismissals fill first, then ignored titles.
  for (let i = 1; i <= 401; i++) {
    store.put({
      ...emptyStat(String(i), now - i),
      title: String(i),
      dismissedAt: i <= 400 ? now : 0,
      seen: i === 400 ? 1 : 2,
    });
  }
  store.put({ ...emptyStat('opened', now - 402), opened: 1, openedAt: now, title: 'Opened' });
  store.put({ ...emptyStat('older', now - 403), channel: 'only', title: 'Older' });
  await complete(tx);

  const learn = vi.spyOn(taste, 'learn');
  let visits = 0;
  const open = IDBIndex.prototype.openCursor;
  vi.spyOn(IDBIndex.prototype, 'openCursor').mockImplementation(function (this: IDBIndex, ...args) {
    const request = open.apply(this, args);
    if (this.name === 'lastSeen')
      request.addEventListener('success', () => {
        if (request.result) visits++;
      });
    return request;
  });
  const query = {
    kinds: ['video'] as const,
    channel: 'only',
    group: false,
    opened: false,
    order: 'ranked' as const,
    text: '',
  };
  const single = await recommend(query, 10, () => false);
  expect(single.rows.map((v) => v.id)).toEqual(['older']);
  const both = Array.from({ length: 399 }, (_, i) => String(i + 1));
  expect(learn).toHaveBeenCalledWith(['Opened'], [...both, '401'], [...both, '400']);
  expect(visits).toBe(401);

  visits = 0;
  const general = await recommend({ ...query, channel: '' }, 10, () => false);
  expect(general.rows.map((v) => v.id)).toContain('older');
  expect(visits).toBe(403);
});
