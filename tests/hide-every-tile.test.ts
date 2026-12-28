// Hiding against the real background: a setting switched on reaches every tile, and settled videos show again.
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { hideOverexposed } from '../src/content/features/hide-overexposed.ts';
import { createRuntime, type Runtime } from '../src/content/runtime.ts';
import { call } from '../src/shared/protocol.ts';
import { patchSettings } from '../src/shared/settings.ts';
import { emptyStat } from '../src/shared/stats-rules.ts';

type Changed = (changes: Record<string, { newValue: unknown }>, area: string) => void;
type Answer = (msg: unknown, sender: object, reply: (r: unknown) => void) => boolean;
const HOME = 'https://www.youtube.com/';
let rt: Runtime;
let stop = (): void => undefined;

const at = (url: string): void =>
  (window as unknown as { happyDOM: { setURL(url: string): void } }).happyDOM.setURL(url);
const go = (url: string): void => {
  at(url);
  document.dispatchEvent(new Event('yt-navigate-finish'));
};
const settled = (ms = 400): Promise<void> => new Promise((done) => setTimeout(done, ms));
const tile = (id: string): string =>
  `<ytd-rich-item-renderer><a id="thumbnail" href="/watch?v=${id}">${id}</a></ytd-rich-item-renderer>`;
const marks = (name = 'hidden'): boolean[] =>
  [...document.querySelectorAll('ytd-rich-item-renderer')].map((el) =>
    el.hasAttribute(`ytenrich-${name}`),
  );

beforeEach(async () => {
  vi.resetModules();
  const stored: Record<string, unknown> = {};
  const changed = new Set<Changed>();
  let answer: Answer = () => false;
  const on = { addListener: () => undefined };
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  vi.stubGlobal('chrome', {
    action: { onClicked: on },
    storage: {
      local: {
        get: async (key: string) => ({ [key]: stored[key] }),
        set: async (values: Record<string, unknown>) => {
          Object.assign(stored, values);
          for (const [key, newValue] of Object.entries(values))
            for (const fn of [...changed]) fn({ [key]: { newValue } }, 'local');
        },
        remove: async (key: string) => void delete stored[key],
      },
      session: { get: async () => ({}), set: async () => undefined, remove: async () => undefined },
      onChanged: {
        addListener: (fn: Changed) => changed.add(fn),
        removeListener: (fn: Changed) => changed.delete(fn),
      },
    },
    runtime: {
      onInstalled: on,
      onMessage: { addListener: (fn: Answer) => (answer = fn) },
      sendMessage: (msg: unknown) => new Promise((done) => answer(msg, {}, done)),
    },
  });
  await import('../src/background/index.ts');
  const now = Date.now();
  const seen = { seen: 9, lastSeen: now, firstShown: now - 3 * 864e5, lastShown: now };
  await call('restore', { store: 'videos', rows: [{ ...emptyStat('overshown1', now), ...seen }] });
  at(HOME);
});
afterEach(() => {
  stop();
  rt.dispose();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});
const start = async (...ids: string[]): Promise<void> => {
  document.body.innerHTML = ids.map(tile).join('');
  rt = createRuntime();
  stop = hideOverexposed.start(rt);
  await settled();
};

it('hiding switched on hides both tiles of a video listed twice', async () => {
  await start('overshown1', 'othervideo', 'overshown1');
  await patchSettings({ hideMode: 'hide' });
  await settled();
  expect(marks()).toEqual([true, false, true]);
  expect(rt.hidden.get()).toBe(1);
});
it('hiding switched on beside a video reaches the Home page kept behind it', async () => {
  await start('overshown1', 'othervideo');
  go(`${HOME}watch?v=othervideo`);
  await patchSettings({ hideMode: 'hide' });
  await settled();
  go(HOME);
  expect(marks()).toEqual([true, false]);
});
it.each(['clear', 'opened'] as const)('%s in another tab shows the video again', async (type) => {
  await patchSettings({ hideMode: 'dim' });
  await start('overshown1');
  expect(marks('dim')).toEqual([true]);
  if (type === 'clear') await call(type, null);
  else await call(type, { id: 'overshown1', kind: 'video', title: '', channel: '' });
  await settled();
  go(`${HOME}watch?v=othervideo`);
  go(HOME);
  document.body.insertAdjacentHTML('beforeend', tile('overshown1'));
  await settled(50);
  expect(marks('dim')).toEqual([false, false]);
});
