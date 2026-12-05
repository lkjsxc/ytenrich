// A native miniplayer may load a selected/next video without navigating. Return that loaded video to watch,
// so its companions and the existing History/Stats open follow it; never issue a second playback request.
// During ads the title link has no content URL, so MAIN reads only the native content-video ID.
type Player = HTMLElement & { getVideoData?: () => { video_id?: string } };
type Playlist = Element & { data?: { playlistId?: string } };
let frame = 0; // bound: one media-triggered frame, coalescing metadata and playing events
let mixVideo: string | undefined; // bound: one native same-Mix continuation while search is open

const navigation = (event: Event): void => {
  const endpoint = (event as CustomEvent).detail?.endpoint?.watchEndpoint;
  if (typeof endpoint?.videoId !== 'string') return;
  mixVideo = undefined;
  if (
    location.pathname !== '/results' ||
    !document.documentElement.matches('[ytenrich-wm][ytenrich-session]') ||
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
  if (
    !document.documentElement.matches('[ytenrich-wm][ytenrich-session]') ||
    document.fullscreenElement
  )
    return;
  const player = document.querySelector<Player>('ytd-miniplayer #movie_player');
  let id: string | undefined;
  try {
    id = player?.getVideoData?.().video_id;
  } catch {
    return;
  }
  if (
    !id ||
    !/^[\w-]{6,64}$/.test(id) ||
    id === document.querySelector('ytd-watch-flexy')?.getAttribute('video-id') ||
    (location.pathname === '/results' && id === mixVideo)
  )
    return;
  player?.querySelector<HTMLElement>('.ytp-miniplayer-expand-watch-page-button')?.click();
};
const changed = (event: Event): void => {
  if (
    event.target instanceof HTMLVideoElement &&
    event.target.closest('ytd-miniplayer #movie_player') &&
    document.documentElement.matches('[ytenrich-wm][ytenrich-session]')
  )
    frame ||= requestAnimationFrame(restore);
};
for (const event of ['loadedmetadata', 'playing']) document.addEventListener(event, changed, true);
window.addEventListener('yt-navigate', navigation, true);
document.addEventListener('yt-navigate-finish', () => {
  cancelAnimationFrame(frame);
  frame = 0;
  if (location.pathname !== '/results') mixVideo = undefined;
});

export {};
