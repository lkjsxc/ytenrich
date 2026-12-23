// A native miniplayer may load a selected/next video without navigating. Return that loaded video to watch,
// so its companions and the existing History/Stats open follow it; never issue a second playback request.
// During ads the title link has no content URL, so MAIN reads only the native content-video ID.
type Player = HTMLElement & { getVideoData?: () => { video_id?: string } };
type Playlist = Element & { data?: { playlistId?: string } };
let frame = 0; // bound: one media-triggered frame, coalescing metadata and playing events
let asked: string | undefined; // bound: the one loaded video Expand was pressed for
let mixVideo: string | undefined; // bound: one native same-Mix continuation while search is open

const SESSION = '[ytenrich-wm][ytenrich-session]';
const loaded = (player: Player | null): string | undefined => {
  try {
    return player?.getVideoData?.().video_id;
  } catch {
    return undefined;
  }
};
type App = Element & { onYtNavigate?: (event: { detail: unknown }) => void };
const LEAVE_MS = 1500; // YouTube takes ~150 ms to close its miniplayer (measured 2026-12-24)
let leaving: (() => void) | undefined; // bound: the one pick that waits for the miniplayer to close

/** A picked video opens its page like any other. While its miniplayer is active YouTube's router loads a watch
 * endpoint into it instead, without a page (read in its router and measured 2026-12-24): the old video's page came
 * back, or the player stayed out of its tile for seconds. So the miniplayer closes first and the router is asked
 * once the player has left it. Answers whether it took the pick. */
export function pickFromMiniplayer(id: string, detail: unknown): boolean {
  const player = document.querySelector<Player>('ytd-miniplayer #movie_player');
  const app = document.querySelector<App>('ytd-app');
  const close = player?.querySelector<HTMLElement>('.ytp-miniplayer-close-button');
  if (!player || !close || typeof app?.onYtNavigate !== 'function') return false;
  if (!document.documentElement.matches(SESSION) || document.fullscreenElement) return false;
  if (loaded(player) === id) return false; // the kept video itself: YouTube expands it, playing on
  leaving?.();
  const go = (): void => {
    stop();
    app.onYtNavigate?.({ detail });
  };
  const left = new MutationObserver(() => {
    if (!player.closest('ytd-miniplayer')) go();
  });
  const late = setTimeout(go, LEAVE_MS);
  const stop = (): void => {
    left.disconnect();
    clearTimeout(late);
    leaving = undefined;
  };
  leaving = stop; // a newer pick replaces this one
  left.observe(app, { childList: true, subtree: true });
  close.click();
  return true;
}

const navigation = (event: Event): void => {
  const endpoint = (event as CustomEvent).detail?.endpoint?.watchEndpoint;
  if (typeof endpoint?.videoId !== 'string') return;
  // The playlist manager's own next video is no pick: it stays in the miniplayer until `restore`.
  const next = event.target instanceof Element && event.target.matches('yt-playlist-manager');
  if (!next && pickFromMiniplayer(endpoint.videoId, (event as CustomEvent).detail)) {
    event.stopImmediatePropagation();
    return;
  }
  mixVideo = undefined;
  if (
    location.pathname !== '/results' ||
    !document.documentElement.matches(SESSION) ||
    !(event.target instanceof Element) ||
    !event.target.matches('yt-playlist-manager')
  )
    return;
  const list = document.querySelector<Playlist>(
    'ytd-watch-flexy ytd-playlist-panel-renderer#playlist:not([hidden])',
  )?.data?.playlistId;
  if (list?.startsWith('RD') && endpoint.playlistId === list) mixVideo = endpoint.videoId;
};
const restore = (): void => {
  frame = 0;
  if (!document.documentElement.matches(SESSION) || document.fullscreenElement) return;
  const player = document.querySelector<Player>('ytd-miniplayer #movie_player');
  const id = loaded(player);
  if (
    !id ||
    id === asked ||
    !/^[\w-]{6,64}$/.test(id) ||
    id === document.querySelector('ytd-watch-flexy')?.getAttribute('video-id') ||
    (location.pathname === '/results' && id === mixVideo)
  )
    return;
  const expand = player?.querySelector<HTMLElement>('.ytp-miniplayer-expand-watch-page-button');
  if (!expand) return;
  asked = id; // a second press while YouTube still moves the player starts the trip again
  expand.click();
};
const changed = (event: Event): void => {
  if (
    event.target instanceof HTMLVideoElement &&
    event.target.closest('ytd-miniplayer #movie_player') &&
    document.documentElement.matches(SESSION)
  )
    frame ||= requestAnimationFrame(restore);
};
for (const event of ['loadedmetadata', 'playing']) document.addEventListener(event, changed, true);
window.addEventListener('yt-navigate', navigation, true);
document.addEventListener('yt-navigate-finish', () => {
  cancelAnimationFrame(frame);
  frame = 0;
  asked = undefined;
  if (location.pathname !== '/results') mixVideo = undefined;
});
