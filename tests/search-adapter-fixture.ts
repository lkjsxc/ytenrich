import { readFileSync } from 'node:fs';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { vi } from 'vitest';
import type { Page } from '../src/content/route-signal.ts';
import type { RecoItem, Scanner } from '../src/content/scanner.ts';
import { call, type Message, type Reply } from '../src/shared/protocol.ts';
import type { SearchHit } from '../src/shared/search-rank.ts';
import { DEFAULT_SETTINGS, type Settings } from '../src/shared/settings.ts';
import { createSignal } from '../src/shared/signal.ts';
import { emptyStat } from '../src/shared/stats-rules.ts';
import type { VideoStat } from '../src/shared/types.ts';

export const URL_CAT = 'https://www.youtube.com/results?search_query=cat';
export const fragment = (name: string): string =>
  readFileSync(`tests/fixtures/${name}.html`, 'utf8');
export function fixturePage(): Element {
  document.body.innerHTML = `<ytd-page-manager><ytd-watch-flexy hidden>${fragment('watch-related')}</ytd-watch-flexy>
    <ytd-search><section>${fragment('search-video')}</section></ytd-search></ytd-page-manager>`;
  return document.querySelector('ytd-search')!;
}
export function route(url: string, nav: number): Page {
  vi.stubGlobal('location', new URL(url));
  return { kind: 'search', url, nav, videoId: undefined };
}

type Receiver = (
  msg: Message,
  sender: chrome.runtime.MessageSender,
  respond: (r: Reply<unknown>) => void,
) => boolean;
type StorageListener = (
  changes: Record<string, chrome.storage.StorageChange>,
  area: string,
) => void;
export async function background() {
  vi.resetModules();
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  const store: Record<string, unknown> = { settings: { hideMode: 'hide', hideThreshold: 5 } };
  const listeners = new Set<StorageListener>();
  let receive: Receiver;
  const messages: Message[] = [];
  const send = (msg: Message): Promise<Reply<unknown>> => {
    messages.push(msg);
    return new Promise((resolve) => {
      receive(msg, { tab: { id: 1 } as chrome.tabs.Tab, frameId: 0, url: URL_CAT }, resolve);
    });
  };
  const set = async (patch: Record<string, unknown>): Promise<void> => {
    const changes: Record<string, chrome.storage.StorageChange> = {};
    for (const [key, value] of Object.entries(patch)) {
      changes[key] = { oldValue: store[key], newValue: value };
      store[key] = value;
    }
    for (const fn of listeners) fn(changes, 'local');
  };
  vi.stubGlobal('chrome', {
    runtime: {
      onMessage: {
        addListener: (fn: Receiver) => {
          receive = fn;
        },
      },
      onInstalled: { addListener: () => {} },
      sendMessage: send,
    },
    storage: {
      local: {
        get: async (key: string | null) => (key === null ? { ...store } : { [key]: store[key] }),
        set,
        remove: async (keys: string | string[]) => {
          const changes: Record<string, chrome.storage.StorageChange> = {};
          for (const key of [keys].flat()) {
            changes[key] = { oldValue: store[key] };
            delete store[key];
          }
          for (const fn of listeners) fn(changes, 'local');
        },
      },
      onChanged: {
        addListener: (fn: StorageListener) => listeners.add(fn),
        removeListener: (fn: StorageListener) => listeners.delete(fn),
      },
    },
    action: { onClicked: { addListener: () => {} } },
  });
  const db = await import('../src/background/db.ts');
  await import('../src/background/index.ts');
  return { db, set, messages, store };
}

export function runtime(initial: Page) {
  const page = createSignal(initial);
  const settings = createSignal<Settings>({ ...DEFAULT_SETTINGS, hideMode: 'hide' });
  const ticks = new Set<() => void>();
  const items = new Set<(item: RecoItem) => void>();
  const indexed = new Map<string, RecoItem>();
  const scanner: Scanner = {
    onItem(fn) {
      items.add(fn);
      return () => {
        items.delete(fn);
      };
    },
    onSeen: () => () => {},
    onTick(fn) {
      ticks.add(fn);
      return () => {
        ticks.delete(fn);
      };
    },
    pageItems: () => indexed,
    dispose: () => {},
  };
  return {
    page,
    settings,
    scanner,
    call,
    hidden: createSignal(0),
    suppressed: new Set<string>(),
    log: { entries: createSignal<readonly never[]>([]), write: vi.fn() },
    tick: () => {
      for (const fn of ticks) fn();
    },
    item: (item: RecoItem) => {
      indexed.set(item.id, item);
      for (const fn of items) fn(item);
    },
  };
}
export const cat = (id: string, channel = 'Fan'): SearchHit => ({
  id,
  kind: 'video',
  title: 'Cat training',
  channel,
});
export const row = (hit: SearchHit, time: number, extra: Partial<VideoStat> = {}): VideoStat => ({
  ...emptyStat(hit.id, time),
  ...hit,
  offers: 1,
  seen: 1,
  via: 'home',
  ...extra,
});
export async function seed(
  db: Awaited<ReturnType<typeof background>>['db'],
  rows: VideoStat[],
  time: number,
  channels: string[],
): Promise<void> {
  const tx = (await db.openDb()).transaction([db.VIDEOS, db.CHANNELS], 'readwrite');
  for (const r of rows) tx.objectStore(db.VIDEOS).put(r);
  for (const name of channels)
    tx.objectStore(db.CHANNELS).put({
      name,
      seen: 40,
      opened: 12,
      dismissed: 0,
      videos: 40,
      lastSeen: time,
      icon: '',
    });
  await db.complete(tx);
}
