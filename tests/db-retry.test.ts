import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

it('a request after an interrupted upgrade opens the database again', async () => {
  const idb = new IDBFactory();
  await new Promise<void>((resolve) => {
    const req = idb.open('ytenrich', 3);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('videos', { keyPath: 'id' }).put({ id: 'old', dismissedAt: 5 });
      req.result.createObjectStore('days', { keyPath: 'day' });
      req.result.createObjectStore('channels', { keyPath: 'name' });
    };
    req.onsuccess = () => {
      req.result.close();
      resolve();
    };
  });
  let interrupt = true;
  vi.resetModules();
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  vi.stubGlobal('indexedDB', {
    open: (name: string, version: number) => {
      const req = idb.open(name, version);
      if (interrupt) req.addEventListener('upgradeneeded', () => req.transaction?.abort());
      interrupt = false;
      return req;
    },
  });
  const repo = await import('../src/background/stats-repo.ts');
  const { done, openDb } = await import('../src/background/db.ts');
  await expect(repo.dismissed('first')).rejects.toThrow();
  await repo.dismissed('second');
  const rows = await done((await openDb()).transaction('videos').objectStore('videos').getAll());
  expect(rows.map((v) => [v.id, v.dismissedAt > 0])).toEqual([
    ['old', true],
    ['second', true],
  ]);
});
