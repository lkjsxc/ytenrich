import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { canonical, createWmStore } from '../src/wm/store.ts';

// Storage as Chromium's: objects come back with sorted keys, and change events come later than the write.
type Changes = Record<string, { newValue?: unknown }>;
let listener: (changes: Changes, area: string) => void = () => undefined;
let writes: Changes[] = [];
const back = (value: unknown): unknown => JSON.parse(canonical(value));
const echo = (): void => listener(writes.shift()!, 'local');
const layout = (active: string) => ({ type: 'pane', id: 'p', tabs: ['home', 'player'], active });

beforeEach(() => {
  vi.useFakeTimers();
  writes = [];
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: () => Promise.resolve({}),
        set: (items: Record<string, unknown>) => {
          writes.push(
            Object.fromEntries(Object.entries(items).map(([k, v]) => [k, { newValue: back(v) }])),
          );
          return Promise.resolve();
        },
        remove: () => Promise.resolve(),
      },
      onChanged: {
        addListener: (fn: typeof listener) => void (listener = fn),
        removeListener: () => undefined,
      },
    },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('a late echo of our own write never undoes a newer edit', () => {
  const store = createWmStore();
  const space = store.space('watch', 1);
  const seen = vi.fn();
  space.watch(seen);
  space.save(layout('home') as never);
  vi.advanceTimersByTime(500); // written; its event waits behind a busy page
  space.save(layout('player') as never);
  echo();
  expect(seen).not.toHaveBeenCalled();
  expect(store.get('layout:watch')).toEqual(layout('player'));
  vi.advanceTimersByTime(500);
  echo();
  expect(seen).not.toHaveBeenCalled();
  store.dispose();
});

it('a change made elsewhere arrives, also one back to a layout of ours', () => {
  const store = createWmStore();
  const space = store.space('watch', 1);
  const seen = vi.fn();
  space.watch(seen);
  space.save(layout('home') as never);
  vi.advanceTimersByTime(500);
  echo();
  space.save(layout('home') as never); // the same again: nothing to write, no event to wait for
  vi.advanceTimersByTime(500);
  expect(writes).toEqual([]);
  listener({ 'layout:watch': { newValue: layout('player') } }, 'local');
  listener({ 'layout:watch': { newValue: layout('home') } }, 'local');
  listener({ 'layout:watch': {} }, 'local'); // reset
  expect(seen.mock.calls.map(([v]) => v?.active)).toEqual(['player', 'home', undefined]);
  store.dispose();
});
