import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

it.each([1, 2, 3])('applies all video upgrades together from v%i', async (version) => {
  vi.resetModules();
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  const { done, openDb } = await import('../src/background/db.ts');
  const req = indexedDB.open('ytenrich', version);
  req.onupgradeneeded = () => {
    const db = req.result;
    const videos = db.createObjectStore('videos', { keyPath: 'id' });
    const row = { seen: 10, opened: 2, lastSeen: 100, ...(version > 1 ? { openedAt: 80 } : {}) };
    videos.put({ ...row, id: 'video', channel: version < 3 ? '121K' : '' });
    videos.put({ ...row, id: 'song', origin: 'music', channel: 'Artist' });
    db.createObjectStore('days', { keyPath: 'day' });
    if (version > 1) {
      const channels = db.createObjectStore('channels', { keyPath: 'name' });
      if (version < 3) channels.put({ name: '121K' });
    }
  };
  (await done(req)).close();
  const db = await openDb();
  const rows = (name: string) => done(db.transaction(name).objectStore(name).getAll());
  const time = version === 1 ? 100 : 80;
  expect(await rows('videos')).toMatchObject([
    { origin: 'youtube', id: 'video', openedAt: time, channel: '' },
  ]);
  expect(await rows('channels')).toEqual([]);
  expect(await rows('music-videos')).toMatchObject([
    { origin: 'music', id: 'song', openedAt: time },
  ]);
  expect(await rows('opens')).toMatchObject([{ origin: 'youtube', video: 'video', time }]);
  expect(await rows('music-opens')).toMatchObject([{ origin: 'music', video: 'song', time }]);
  if (version === 1)
    expect(await rows('music-channels')).toMatchObject([
      { name: 'Artist', opened: 2, origin: 'music' },
    ]);
  db.close();
});
