// View registry: every tab a WM pane (or the options page) can show.

import type { WmFamily } from '../shared/types.ts';
import { mountContinue } from './continue.ts';
import { mountDocs } from './docs/index.ts';
import { mountHistory } from './history.ts';
import { mountHome } from './home.ts';
import { mountKeys } from './keys.ts';
import { mountLog } from './log.ts';
import { MUSIC_VIEWS } from './music.ts';
import { mountNotifications } from './notifications.ts';
import { recoSpec } from './reco-spec.ts';
import { mountRecommended } from './recommended.ts';
import { mountSearchTab } from './search-tab.ts';
import { mountSettings } from './settings.ts';
import { mountStats } from './stats/index.ts';

import type { ViewDef } from './view-types.ts';

export type { ViewDef, ViewEnv } from './view-types.ts';

const W: readonly WmFamily[] = ['watch'];
/** youtube.com's families: the recommendation lists are of its videos. */
const YT: readonly WmFamily[] = ['watch', 'shorts'];

export const VIEWS: readonly ViewDef[] = [
  { id: 'guide', title: 'Guide', hint: 'YouTube’s navigation menu', slot: 'guide' },
  {
    id: 'page',
    title: 'Page',
    hint: 'The YouTube page itself: channels, feeds, playlists (Home, a search and the video have tabs of their own)',
    slot: 'page',
  },
  {
    id: 'home-videos',
    title: 'Default · Videos',
    hint: 'YouTube’s home feed without Shorts, while its own home page is open (Home in the Guide)',
    slot: 'page',
    part: 'videos',
    families: W,
  },
  {
    id: 'home-shorts',
    title: 'Default · Shorts',
    hint: 'Only the Shorts of YouTube’s home feed, while its own home page is open',
    slot: 'page',
    part: 'shorts',
    families: W,
  },
  { id: 'player', title: 'Player', hint: 'The video player', slot: 'player', families: W },
  {
    id: 'details',
    title: 'Details',
    hint: 'Title, channel, description',
    slot: 'details',
    families: W,
  },
  {
    id: 'chapters',
    title: 'Chapters',
    hint: 'Chapters of this video, shown when it has some: a click jumps there',
    slot: 'chapters',
    optional: true,
    families: W,
  },
  {
    id: 'comments',
    title: 'Comments',
    hint: 'Comments on this video',
    slot: 'comments',
    families: W,
  },
  { id: 'chat', title: 'Chat', hint: 'Live chat or chat replay', slot: 'chat', families: W },
  {
    id: 'videos',
    title: 'Default · Videos',
    hint: 'YouTube’s recommendations for this video',
    slot: 'videos',
    families: W,
  },
  {
    id: 'playlist',
    title: 'Playlist',
    hint: 'The playlist, mix or queue being played (shown only when there is one)',
    slot: 'playlist',
    optional: true,
    families: W,
  },
  {
    id: 'shorts',
    title: 'Default · Shorts',
    hint: 'The Shorts shelf of the recommendations',
    slot: 'shorts',
    families: W,
  },
  ...MUSIC_VIEWS,
  // ytenrich's own recommendations take the plain names; YouTube's own lists are the "Default · …" views.
  {
    id: 'home',
    title: 'Home',
    hint: 'Where to start: videos recommended for you',
    families: W,
    mount: mountHome,
  },
  {
    id: 'search',
    title: 'Search',
    hint: 'A search’s results, in a tab of its own kept until you close it (the top bar’s search or / starts one)',
    families: YT,
    byAddress: true,
    mount: mountSearchTab,
  },
  {
    id: 'recommended',
    title: 'Videos',
    hint: 'Recommended videos you have not opened, in your order (the sliders set what it lists)',
    families: YT,
    mount: (el, env) => mountRecommended(el, env, recoSpec()),
  },
  {
    id: 'continue',
    title: 'Continue',
    hint: 'Videos you left unfinished, each opening where you left it',
    families: YT,
    mount: mountContinue,
  },
  {
    id: 'recommended-live',
    title: 'Live',
    hint: 'Recommended live streams on air now that you have not opened',
    families: YT,
    mount: (el, env) => mountRecommended(el, env, recoSpec({ kind: 'live' })),
  },
  {
    id: 'recommended-shorts',
    title: 'Shorts',
    hint: 'Recommended Shorts you have not opened',
    families: YT,
    mount: (el, env) => mountRecommended(el, env, recoSpec({ kind: 'short' })),
  },
  {
    id: 'recommended-mixes',
    title: 'Mix lists',
    hint: 'Recommended Mix lists (YouTube’s endless radio lists) you have not opened',
    families: YT,
    mount: (el, env) => mountRecommended(el, env, recoSpec({ kind: 'mix' })),
  },
  {
    id: 'recommended-channels',
    title: 'Channels',
    hint: 'Recommendations grouped by the channels you like most',
    families: YT,
    mount: (el, env) => mountRecommended(el, env, recoSpec({ group: true })),
  },
  {
    id: 'channel-videos',
    title: 'This channel',
    hint: 'Unopened videos of the channel of this page: the video’s owner, or the channel page',
    families: YT,
    mount: (el, env) => mountRecommended(el, env, recoSpec({ scope: 'page' })),
  },
  {
    id: 'stats',
    title: 'Stats',
    hint: 'What YouTube shows you and what you open',
    mount: mountStats,
  },
  { id: 'history', title: 'History', hint: 'Videos you opened, by day', mount: mountHistory },
  {
    id: 'notifications',
    title: 'Notifications',
    hint: 'YouTube’s notifications (the bell’s list), its unread count on the tab; signed in only',
    families: YT,
    mount: mountNotifications,
  },
  { id: 'settings', title: 'Settings', hint: 'ytenrich options', mount: mountSettings },
  {
    id: 'docs',
    title: 'Docs',
    hint: 'The whole guide: everything ytenrich does, every key and every setting',
    mount: mountDocs,
  },
  { id: 'keys', title: 'Keys', hint: 'Every key ytenrich adds', mount: mountKeys },
  { id: 'log', title: 'Log', hint: 'ytenrich diagnostics', mount: mountLog },
];

/** Tab ids are `<view id>` or `<view id>~<n>`: own views can be open several times, native ones once. */
export const kindOf = (tab: string): string => tab.split('~')[0] ?? tab;
const BY_ID: ReadonlyMap<string, ViewDef> = new Map(VIEWS.map((v) => [v.id, v]));
export const viewOf = (tab: string): ViewDef | undefined => BY_ID.get(kindOf(tab));
/** First free tab id for another instance of `kind`. */
export function freshTab(kind: string, used: ReadonlySet<string>): string {
  if (!used.has(kind)) return kind;
  for (let n = 2; ; n++) if (!used.has(`${kind}~${n}`)) return `${kind}~${n}`;
}
export const viewsOf = (family: WmFamily): ViewDef[] =>
  VIEWS.filter((v) => !v.families || v.families.includes(family));
