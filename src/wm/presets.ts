import type { PageKind, WmFamily } from '../shared/types.ts';
import { SITE } from '../youtube/site.ts';
import { NEW_TAB } from './launcher.ts';
import { type LayoutNode, pane, split } from './layout.ts';

export const GUIDE_PX = 240; // YouTube's guide renderer width

/** youtube.com is one workspace: every page is a tab of it (`wm/routes.ts`), so moving between Home, a search and a
 * video changes what a tile shows, not the layout. The Shorts player keeps its own family (when Shorts are not
 * opened in the watch player). YouTube Music is one family: its player stays while its pages change. */
export function familyOf(kind: PageKind, site = SITE): WmFamily {
  if (site === 'music') return 'music';
  return kind === 'shorts' ? 'shorts' : 'watch';
}

/** The main tile: Home, Search and the video; search tabs and Page join it as the address asks for them. */
const MAIN = ['home', 'search', 'player'];
/** Below this width the default is two rows: the main tile over one pane with every other tab. */
export const NARROW = 760;

/** Default youtube.com workspace: the main tile over details | comments+chat | history (the guide behind it),
 * ytenrich's Channels on the right (Home already lists the Videos; YouTube's own list is Default · Videos, via `+`),
 * with the playlist in front of them while one is playing. */
export function watchPreset(width = globalThis.innerWidth || 1600): LayoutNode {
  const rest = [
    'playlist',
    'recommended-channels',
    'recommended',
    'channel-videos',
    'stats',
    'settings',
    'log',
  ];
  if (width < NARROW)
    return split(
      'col',
      [
        pane(MAIN),
        pane(
          [
            ...rest.slice(0, 4),
            'details',
            'chapters',
            'comments',
            'chat',
            'history',
            'guide',
            ...rest.slice(4),
          ],
          'recommended-channels',
        ),
      ],
      [0.56, 0.44],
    );
  return split(
    'row',
    [
      split(
        'col',
        [
          pane(MAIN),
          split('row', [
            pane(['details', 'chapters']),
            pane(['comments', 'chat']),
            pane(['history', 'guide']),
          ]),
        ],
        [0.7, 0.3],
      ),
      pane(rest),
    ],
    [0.66, 0.34],
  );
}

/** Default for the Shorts player (a narrow column): recently recommended videos beside it. */
export function shortsPreset(): LayoutNode {
  return split(
    'row',
    [pane(['page']), pane(['recommended', 'stats', 'history', 'settings', 'log'])],
    [0.5, 0.5],
  );
}

/** YouTube Music's player column: the cover or video over Up next, with Lyrics and Related behind it. */
const listening = (): LayoutNode =>
  split('col', [pane(['music-player']), pane(['queue', 'lyrics', 'related'])], [0.45, 0.55]);
/** Below this width the guide is left out of the Music default (☰ brings it): the page and the queue need the room. */
export const MUSIC_GUIDE_MIN = 1100;
/** Default for YouTube Music: guide | the app's page (Settings and Log behind it) | the player over Up next. The
 * last column exists only while something is loaded in the player; until then the page has its room. */
export function musicPreset(width = globalThis.innerWidth || 1600): LayoutNode {
  const page = pane(['page', 'settings', 'log']);
  if (width < MUSIC_GUIDE_MIN) return split('row', [page, listening()], [0.58, 0.42]);
  const f = GUIDE_PX / width;
  return split('row', [pane(['guide']), page, listening()], [f, (1 - f) * 0.6, (1 - f) * 0.4]);
}
/** Music workspace 2, for reading along: the player over Up next | Lyrics at full height | the page. */
const musicLyrics = (): LayoutNode =>
  split(
    'row',
    [
      split('col', [pane(['music-player']), pane(['queue', 'related'])], [0.5, 0.5]),
      pane(['lyrics']),
      pane(['page']),
    ],
    [0.3, 0.36, 0.34],
  );
/** Music workspace 3: the player large (a video, or the cover), everything else as tabs beside it. Like the app's
 * own player page: the page is behind Up next while something plays, and comes forward on a navigation. */
const musicWide = (): LayoutNode =>
  split(
    'row',
    [pane(['music-player']), pane(['queue', 'lyrics', 'related', 'page'])],
    [0.62, 0.38],
  );

const BELOW = [
  'playlist',
  'recommended-channels',
  'recommended',
  'channel-videos',
  'history',
  'stats',
  'settings',
  'log',
];
/** Watch workspaces 2–4: the player over the other tabs, and `tabs` at full height beside them. */
const beside = (tabs: string[]): LayoutNode =>
  split(
    'row',
    [
      split('col', [pane(MAIN), pane(BELOW.filter((t) => !tabs.includes(t)))], [0.6, 0.4]),
      pane(tabs),
    ],
    [0.58, 0.42],
  );
/** Watch workspace 5: the player across the whole width, details and Recommended below it. */
const wide = (): LayoutNode =>
  split(
    'col',
    [
      pane(MAIN),
      split('row', [
        pane(['details', 'chapters']),
        pane(['playlist', 'recommended-channels', 'recommended', 'channel-videos']),
      ]),
    ],
    [0.68, 0.32],
  );
/** youtube.com workspaces by number: 1 the default, 2 details, 3 comments, 4 history, 5 the wide player. */
const WATCH: readonly (() => LayoutNode)[] = [
  watchPreset,
  () => beside(['details', 'chapters']),
  () => beside(['comments', 'chat']),
  () => beside(['history']),
  wide,
];

const PRESETS: Record<WmFamily, () => LayoutNode> = {
  watch: watchPreset,
  shorts: shortsPreset,
  music: musicPreset,
};
const BY_SPACE: Partial<Record<WmFamily, readonly (() => LayoutNode)[]>> = {
  watch: WATCH,
  music: [musicPreset, musicLyrics, musicWide],
};
/** Every family has `SPACES` workspaces (`wm/spaces.ts`). Those without a layout of their own start as a New tab page. */
export const presetOf = (family: WmFamily, space = 1): LayoutNode =>
  space === 1 ? PRESETS[family]() : (BY_SPACE[family]?.[space - 1]?.() ?? pane([NEW_TAB]));
