// The watch player's media as seen from outside: which element it is, whether an advertisement plays, and what
// the video is called. Media events do not bubble, so callers listen in the capture phase on the document.
import { WATCH_OWNER_NAME } from './selectors.ts';

const PLAYER = '#movie_player';

/** The watch player's video (in the watch page or the native miniplayer), not the Shorts player or a preview. */
export const isWatchMedia = (target: EventTarget | null): target is HTMLVideoElement =>
  target instanceof HTMLVideoElement && Boolean(target.closest(PLAYER));

/** While an advertisement plays, the media's time and length are the advertisement's. */
export const adShowing = (media: HTMLVideoElement): boolean =>
  Boolean(media.closest(`${PLAYER}.ad-showing`));

/** Title and channel of the video the player has loaded, while the watch page describes the same one. During a
 * switch the player's own title (`.ytp-title-link`) changes before the page heading: until both agree, the
 * position on the media may belong to either video, so there is no answer. */
export function watchLabels(
  media: HTMLVideoElement,
): { title: string; channel: string } | undefined {
  const player = media.closest(PLAYER)?.querySelector('.ytp-title-link')?.textContent?.trim();
  const heading = document
    .querySelector('ytd-watch-flexy ytd-watch-metadata #title h1')
    ?.textContent?.trim();
  if (!player || player !== heading) return;
  const channel = document.querySelector(WATCH_OWNER_NAME)?.textContent?.trim() ?? '';
  return { title: player.slice(0, 200), channel: channel.slice(0, 120) };
}
