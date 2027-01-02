// The browser starts the background for a message: the stored settings judge that message too, not the defaults.
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { call } from '../src/shared/protocol.ts';
import { emptyStat } from '../src/shared/stats-rules.ts';

type Answer = (msg: unknown, sender: object, reply: (r: unknown) => void) => boolean;
let answer: Answer;
let stored: Record<string, unknown>;

/** A new background over the same stores, as after the browser stopped the idle one. */
const startBackground = async (): Promise<void> => {
  vi.resetModules();
  await import('../src/background/index.ts');
};

beforeEach(async () => {
  stored = { settings: { hideMode: 'hide' } };
  const on = { addListener: () => undefined };
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  vi.stubGlobal('chrome', {
    action: { onClicked: on },
    storage: {
      local: {
        // Storage answers from another process, after the message that started the background.
        get: (key: string) =>
          new Promise((done) => setTimeout(() => done({ [key]: stored[key] }), 20)),
        set: async (values: object) => void Object.assign(stored, values),
      },
      onChanged: on,
    },
    runtime: {
      onInstalled: on,
      onMessage: { addListener: (fn: Answer) => (answer = fn) },
      sendMessage: (msg: unknown) => new Promise((done) => answer(msg, {}, done)),
    },
  });
  await startBackground();
  const now = Date.now();
  const shown = { seen: 9, lastSeen: now, firstShown: now - 3 * 864e5, lastShown: now };
  await call('restore', { store: 'videos', rows: [{ ...emptyStat('overshown1', now), ...shown }] });
});
afterEach(() => vi.unstubAllGlobals());

it('Stats counts the over-exposed videos on the request that starts the background', async () => {
  await startBackground();
  expect((await call('overview', null)).suppressed).toBe(1);
});

it('Recommended leaves an over-exposed video out on that request as well', async () => {
  await startBackground();
  const query = {
    kinds: ['video'],
    channel: '',
    group: false,
    opened: false,
    order: 'newest',
    text: '',
  } as const;
  expect((await call('recommend', { query, limit: 10 })).rows).toEqual([]);
});
