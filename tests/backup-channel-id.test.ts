import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';

it('keeps a channel’s YouTube id through a backup round trip', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  const repo = await import('../src/background/stats-repo.ts');
  const { dump, restore } = await import('../src/background/backup.ts');
  await repo.offer([
    {
      id: 'video',
      kind: 'video',
      surface: 'home',
      title: 'Title',
      channel: 'Lofi Girl',
      channelId: 'UCSJ4gkVC6NrvII8umztf0Ow',
    },
  ]);
  const saved = (await dump('channels', null, 100)).rows;
  expect(saved).toMatchObject([{ id: 'UCSJ4gkVC6NrvII8umztf0Ow' }]);
  await repo.clear();
  await restore('channels', saved);
  expect((await dump('channels', null, 100)).rows).toEqual(saved);
});
