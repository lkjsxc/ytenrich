// The Settings view's schema: each setting's group, title, text and kind, in the order the view lists them.
import type { SettingKey } from './settings.ts';

type Kind =
  | { type: 'bool' }
  | { type: 'number'; min: number; max: number; step?: number }
  | { type: 'enum'; options: readonly string[] }
  | { type: 'text'; placeholder: string };
/** `group` and `title` read as "Group: Title" in the Settings view; all three texts are searched. */
export type SettingField = { key: SettingKey; group: string; title: string; desc: string } & Kind;

const field = (key: SettingKey, name: string, desc: string, kind: Kind): SettingField => {
  const [group = '', title = ''] = name.split(': ');
  return { key, group, title, desc, ...kind };
};
const BOOL: Kind = { type: 'bool' };
const num = (min: number, max: number, step?: number): Kind =>
  step ? { type: 'number', min, max, step } : { type: 'number', min, max };

const SCHEMA: readonly SettingField[] = [
  field('wmEnabled', 'Layout: Tiling', 'Tile every YouTube page into panes.', BOOL),
  field(
    'sessionPlayback',
    'Layout: Keep playing while browsing',
    'Keep the video in its tile while you search and visit channels; they open beside it as it plays on. Off stops it when you leave its page, and it waits in Continue (a New tab choice). YouTube Music always keeps playing.',
    BOOL,
  ),
  field(
    'pauseOnHome',
    'Layout: Pause on Home',
    'Going Home (the logo, Home in the guide or the Home tab) pauses the video and shows Home in its place. The Player tab, marked ❚❚, or Back plays it on from where it paused. Off, the video plays on behind Home, its Player tab marked ▶.',
    BOOL,
  ),
  field(
    'shortsAsVideos',
    'Layout: Shorts in the watch player',
    'Open Shorts in the regular watch page, tiled like every other video, instead of the Shorts player.',
    BOOL,
  ),
  field(
    'expandDetails',
    'Layout: Expand details',
    'Open every video with its description expanded.',
    BOOL,
  ),
  field(
    'volumeBoost',
    'Playback: Volume boost',
    'Louder than YouTube’s 100%, up to 1200%, on top of the player’s own volume. Loud parts are limited instead of clipping. The speaker in the top bar sets it too.',
    num(100, 1200),
  ),
  field(
    'volumeAuto',
    'Playback: Even out loudness',
    'Quiet videos are raised toward the loudness of the rest, slowly and at most 4×, so you need not reach for the volume between videos. Loud videos are left as YouTube sends them. Starts at your first click or key on a page. The boost adds on top.',
    BOOL,
  ),
  field(
    'tabWidth',
    'Layout: Tab width',
    'Width of a tab in px before the tab scale (95, as lava89’s). A longer title ends in … and its tooltip has it whole. 0 fits each tab to its title.',
    num(0, 400),
  ),
  field(
    'uiScale',
    'Layout: UI scale',
    'Size of ytenrich’s own UI. 1.00 is normal.',
    num(0.5, 2, 0.05),
  ),
  field(
    'tabScale',
    'Layout: Tab bar scale',
    'Size of the tab bars on top of the UI scale. 1.00 is the same as the rest.',
    num(0.8, 2, 0.05),
  ),
  field(
    'closeClicks',
    'Layout: Clicks to close a tab',
    'Clicks on × that close a tab. 1 closes at once.',
    num(1, 5),
  ),
  field(
    'statsEnabled',
    'Stats: Enable stats',
    'Count recommendations shown and videos opened, and remember where unfinished videos were left (Continue), on this device only.',
    BOOL,
  ),
  field(
    'thumbnailsEnabled',
    'Stats: Images',
    'Show images in Stats, History and Recommended by requesting video IDs from YouTube’s image server.',
    BOOL,
  ),
  field(
    'collect',
    'Recommended: Collect',
    'What feeds the list. more: also load more of YouTube’s hidden lists. page: everything on the page. shown: only what was on screen.',
    { type: 'enum', options: ['more', 'page', 'shown'] },
  ),
  field(
    'recoMeta',
    'Recommended: Exposure line',
    'Show how often and where each video appeared.',
    BOOL,
  ),
  field(
    'endedRecommendations',
    'Recommended: At the end of a video',
    'Show recommended videos when a video finishes. Playlists continue as usual.',
    BOOL,
  ),
  field(
    'ownSearch',
    'Top bar and Search',
    'A slim top bar of ytenrich’s in place of YouTube’s: the guide, Home, workspaces, New tab, Search (or /) with your recent searches and suggestions as you type, and YouTube’s own notifications and account menus. Off brings back YouTube’s top bar and search box.',
    BOOL,
  ),
  field(
    'searchForYou',
    'Search: For you',
    'Show search results as Recommended cards, ordered by your record within YouTube’s results. Off shows YouTube’s own page; the switch above the results flips it too.',
    BOOL,
  ),
  field(
    'hideMode',
    'Over-exposed videos: Mode',
    'What happens to videos recommended again and again over more than a day and never opened. Channels you open get more patience.',
    { type: 'enum', options: ['off', 'dim', 'hide'] },
  ),
  field(
    'hideThreshold',
    'Over-exposed videos: Impressions',
    'A video is over-exposed after this many impressions (three times as many for channels you open).',
    num(2, 100),
  ),
  field(
    'dismissEnabled',
    'Not interested: One-click button',
    'Put ⊘ next to every recommendation’s ⋮ menu.',
    BOOL,
  ),
  field(
    'dismissLabel',
    'Not interested: Extra menu label',
    'Another exact menu text to treat as “Not interested”, for a YouTube language ytenrich does not know.',
    { type: 'text', placeholder: 'exact menu text' },
  ),
];

/**
 * Remote thumbnails send video IDs to i.ytimg.com. The Firefox build declares no data transmission
 * (data_collection_permissions: none), so it neither offers nor loads them (views test `!__FIREFOX__`
 * inline so esbuild drops the image code from that build).
 */
export const SETTINGS_SCHEMA = SCHEMA.filter((f) => !__FIREFOX__ || f.key !== 'thumbnailsEnabled');
