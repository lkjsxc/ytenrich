// Everything the WM keeps in storage (`layout:*`: the layouts, and each family's workspace), mirrored in memory.
// A controller therefore starts on its saved layout at once, and switching workspaces never draws a default first.
import { LAYOUT_PREFIX, layoutKey } from '../shared/layout-store.ts';
import type { Space } from './spaces.ts';

const SAVE_MS = 400; // a layout changes continuously during a drag
const OLD = /^layout:(home|browse|channel)(:|$)/;

export type WmStore = {
  /** Resolves once the stored values are in memory. */
  readonly ready: Promise<void>;
  get(key: string): unknown;
  /** Kept at once, written a moment later. */
  save(key: string, value: unknown): void;
  space(family: string, index: number): Space;
  dispose(): void;
};

/** A value as text that does not depend on key order: Chromium's storage hands objects back with sorted keys. */
export const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  ) ?? '';

export function createWmStore(): WmStore {
  // Bounds of the maps: one entry per `layout:*` key (families × (workspaces + 1)).
  const values = new Map<string, unknown>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  // Our writes whose change event is still to come, oldest first. While YouTube is busy an event comes after the next
  // edit, and taken for a foreign change it undid that edit: a video picked from Home fell behind Home again (measured
  // 2026-12-22). Bound: the writes of a few seconds, as each is `SAVE_MS` apart.
  const sent = new Map<string, string[]>();
  const stored = new Map<string, string>(); // what storage holds, or will after our last write
  const watchers = new Map<string, (value: unknown) => void>();

  const write = (key: string): void => {
    clearTimeout(timers.get(key));
    timers.delete(key);
    const text = canonical(values.get(key));
    if (text === stored.get(key)) return; // no change, so no event would answer it
    stored.set(key, text);
    sent.set(key, [...(sent.get(key) ?? []), text]);
    void chrome.storage.local.set({ [key]: values.get(key) });
  };
  const flush = (): void => [...timers.keys()].forEach(write);
  const save = (key: string, value: unknown): void => {
    values.set(key, value);
    clearTimeout(timers.get(key));
    timers.set(
      key,
      setTimeout(() => write(key), SAVE_MS),
    );
  };
  const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
    for (const [key, c] of area === 'local' ? Object.entries(changes) : []) {
      if (!key.startsWith(LAYOUT_PREFIX)) continue;
      const text = canonical(c.newValue);
      const ours = sent.get(key)?.indexOf(text) ?? -1;
      if (ours >= 0) {
        sent.set(key, sent.get(key)!.slice(ours + 1));
        continue;
      }
      clearTimeout(timers.get(key)); // a foreign change wins over ours still pending
      timers.delete(key);
      stored.set(key, text);
      if (c.newValue === undefined) values.delete(key);
      else values.set(key, c.newValue);
      watchers.get(key)?.(c.newValue);
    }
  };
  chrome.storage.onChanged.addListener(onChanged);
  window.addEventListener('pagehide', flush);
  const ready = chrome.storage.local.get(null).then((all) => {
    for (const [key, value] of Object.entries(all))
      if (key.startsWith(LAYOUT_PREFIX) && !values.has(key))
        values.set(key, value), stored.set(key, canonical(value));
    // Home, search and channel pages had layouts of their own until 0.2.23; they are tabs of one workspace now.
    const gone = Object.keys(all).filter((k) => OLD.test(k));
    if (gone.length) void chrome.storage.local.remove(gone);
  });

  return {
    ready,
    get: (key) => values.get(key),
    save,
    space(family, index) {
      const key = layoutKey(family, index);
      return {
        index,
        stored: values.get(key),
        save: (layout) => save(key, layout),
        watch(fn) {
          watchers.set(key, fn);
          return () => void (watchers.get(key) === fn && watchers.delete(key));
        },
      };
    },
    dispose() {
      flush();
      chrome.storage.onChanged.removeListener(onChanged);
      window.removeEventListener('pagehide', flush);
    },
  };
}
