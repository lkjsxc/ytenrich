// Background: owns the stats DB and answers typed protocol messages.

import { CONTINUE_KEY } from '../shared/continue.ts';
import {
  type Api,
  type Message,
  type Method,
  type Reply,
  SEARCH_REV_KEY,
  STATS_REV_KEY,
} from '../shared/protocol.ts';
import { clearSearchResults } from '../shared/search-protocol.ts';
import { DEFAULT_SETTINGS, loadSettings, onSettings, type Settings } from '../shared/settings.ts';
import * as backup from './backup.ts';
import * as history from './history.ts';
import { played } from './music-repo.ts';
import { forget, recommend, touch, wanted } from './recommend.ts';
import { invalidateSearchRanks, searchRank } from './search-rank.ts';
import * as read from './stats-read.ts';
import * as repo from './stats-repo.ts';
import { judge, suppressedIds } from './suppress.ts';

// Installing opens YouTube itself: the welcome card above the Recommended lists says what is recorded and holds
// the switch (views/consent.ts `introCard`).
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') void chrome.tabs.create({ url: 'https://www.youtube.com/' });
});

// With hiding off nothing counts as over-exposed, so nothing is held back from Recommended either.
const thresholdOf = (s: Settings): number => (s.hideMode === 'off' ? Infinity : s.hideThreshold);
let threshold = thresholdOf(DEFAULT_SETTINGS);
let statsEnabled = DEFAULT_SETTINGS.statsEnabled;
// Register synchronously on worker startup, then share one read among the first messages.
// A change event during that read already carries newer settings.
let ready: Promise<void> | undefined;
let changed = false;
async function initialize(): Promise<void> {
  const s = await loadSettings();
  if (changed) return;
  threshold = thresholdOf(s);
  statsEnabled = s.statsEnabled;
}
onSettings((s) => {
  changed = true;
  if (threshold !== thresholdOf(s) || statsEnabled !== s.statsEnabled) invalidateSearchRanks();
  statsEnabled = s.statsEnabled;
  threshold = thresholdOf(s);
  touch();
});

const PRUNE_EVERY = 2000; // recorded items between prune passes
let sincePrune = 0;
const countForPrune = (n: number): void => {
  sincePrune += n;
  if (sincePrune <= PRUNE_EVERY) return;
  sincePrune = 0;
  void repo.prune();
};

const REV_MS = 1500; // at most one stats-changed broadcast per window (trailing)
let revTimer: ReturnType<typeof setTimeout> | undefined;
const bumpRev = (): void => {
  if (revTimer) return;
  revTimer = setTimeout(() => {
    revTimer = undefined;
    void chrome.storage.local.set({ [STATS_REV_KEY]: Date.now() });
  }, REV_MS);
};
const MUTATING: ReadonlySet<Method> = new Set([
  'played',
  'record',
  'offer',
  'opened',
  'describe',
  'dismissed',
  'clear',
  'restore',
]);

const SEARCH_CHANGES: ReadonlySet<Method> = new Set(['opened', 'dismissed', 'clear', 'restore']);

function searchScope(sender: chrome.runtime.MessageSender): string {
  if (sender.tab?.id === undefined || sender.frameId !== 0) return '';
  if (!sender.url?.startsWith('https://www.youtube.com/')) return '';
  return JSON.stringify([sender.tab.id, sender.frameId, sender.documentId ?? '']);
}

type Handlers = {
  [K in Method]: (
    req: Api[K]['req'],
    sender: chrome.runtime.MessageSender,
  ) => Promise<Api[K]['res']>;
};
const handlers: Handlers = {
  played: (req) => played(req).then(() => null),
  async record({ items, hidden }) {
    countForPrune(items.length);
    return { suppressed: await repo.record(items, hidden, threshold) };
  },
  async offer({ items }) {
    countForPrune(items.length);
    await repo.offer(items);
    return { want: await wanted(await judge(threshold)) };
  },
  opened: (req) => repo.opened(req).then(() => null),
  describe: ({ id, title }) => repo.describe(id, title).then(() => null),
  dismissed: ({ id }) => repo.dismissed(id).then(() => (forget(id), null)),
  suppressed: async () => [...(await suppressedIds(threshold))],
  history: (q) => history.history(q),
  videoOpens: ({ id, origin }) => history.videoOpens(id, origin),
  query: (q) => read.query(q, threshold),
  recommend: async ({ query, limit, more, next }) =>
    recommend(query, limit, await judge(threshold), more, next),
  async searchRank(req, sender) {
    const scope = searchScope(sender);
    const s = await loadSettings();
    if (!scope || !s.statsEnabled) return searchRank(req, scope, () => false, false);
    const sup = await judge(thresholdOf(s));
    return searchRank(req, scope, sup, statsEnabled && (await loadSettings()).statsEnabled);
  },
  overview: (q) => read.overview(threshold, q?.origin),
  channels: ({ sort, limit, origin }) => read.channels(sort, limit, origin),
  clear: () =>
    Promise.all([
      repo.clear(),
      chrome.storage.local.set({ [CONTINUE_KEY]: [] }),
      clearSearchResults(),
    ]).then(() => null),
  dump: ({ store, after, limit }) => backup.dump(store, after, limit),
  restore: ({ store, rows }) => backup.restore(store, rows).then(() => null),
};

chrome.runtime.onMessage.addListener(
  (msg: Message, sender, sendResponse: (r: Reply<unknown>) => void) => {
    const handler = handlers[msg.type] as
      | ((req: unknown, sender: chrome.runtime.MessageSender) => Promise<unknown>)
      | undefined;
    if (!handler) return false;
    ready ??= initialize().catch((error) => {
      ready = undefined;
      throw error;
    });
    ready
      .then(() => handler(msg.req, sender))
      .then(
        (ok) => {
          if (MUTATING.has(msg.type)) touch(), bumpRev();
          if (SEARCH_CHANGES.has(msg.type)) {
            invalidateSearchRanks();
            void chrome.storage.local.set({ [SEARCH_REV_KEY]: crypto.randomUUID() });
          }
          sendResponse({ ok });
        },
        (e: unknown) => sendResponse({ error: String(e) }),
      );
    return true;
  },
);

chrome.action.onClicked.addListener(() => void chrome.runtime.openOptionsPage());
void repo.prune();
