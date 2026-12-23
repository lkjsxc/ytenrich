import type { NextVideoContext } from '../shared/types.ts';
import { anchorsIn, extractItem, itemRootOf } from './extract.ts';
import { WATCH_OWNER_NAME } from './selectors.ts';

const PLAYER = '#movie_player';
const WATCH = 'ytd-watch-flexy';
const PLAYLIST = 'ytd-playlist-panel-renderer#playlist:not([hidden])';
const CANCEL = '.ytp-autonav-endscreen-upnext-cancel-button, .ytp-upnext-cancel-button';
const DURATION = 'yt-thumbnail-badge-view-model, ytd-thumbnail-overlay-time-status-renderer';
const COVERED = 'ytenrich-covered';
const RELATED_LIMIT = 150;

export const endedPlayer = (): HTMLElement | null => document.querySelector(PLAYER);

export function canShowWatchEnd(player: HTMLElement, id: string): boolean {
  if (!player.matches('.ended-mode:not(.ad-showing)')) return false;
  const watch = watchPage(id);
  if (!watch || watch.querySelector(PLAYLIST)) return false;
  return watch.contains(player) || Boolean(player.closest('ytd-miniplayer'));
}

/** Puts `view` over the player, whose own controls rest until `uncoverPlayer` (youtube.css). */
export function coverPlayer(player: HTMLElement, view: HTMLElement): void {
  player.setAttribute(COVERED, '');
  player.append(view);
}
export function uncoverPlayer(view: HTMLElement): void {
  view.parentElement?.removeAttribute(COVERED);
  view.remove();
}

/** Cancels this countdown through YouTube's own control, keeping the Autoplay preference. */
export function cancelWatchAutoplay(player: HTMLElement): void {
  for (const cancel of player.querySelectorAll<HTMLButtonElement>(CANCEL)) {
    if (cancel.checkVisibility()) {
      cancel.click();
      return;
    }
  }
}

export function replayWatch(player: HTMLElement): void {
  player.querySelector<HTMLButtonElement>('.ytp-play-button')?.click();
}

function watchPage(id: string): Element | null {
  return document.querySelector(`${WATCH}[video-id="${CSS.escape(id)}"]`);
}

function durationOf(root: Element): number | undefined {
  for (const badge of root.querySelectorAll(DURATION)) {
    const text = badge.textContent?.trim() ?? '';
    if (/^(?:\d+:)?\d{1,2}:\d{2}$/.test(text))
      return text.split(':').reduce((seconds, part) => seconds * 60 + Number(part), 0);
  }
}

/** Whether YouTube's related list has another page to load. */
export const relatedGoesOn = (id: string): boolean =>
  Boolean(watchPage(id)?.querySelector('#related ytd-continuation-item-renderer'));

/** `shown`: the videos on screen already, left out so that the related ones after them fit. */
export function nextVideoContext(id: string, shown: ReadonlySet<string>): NextVideoContext {
  const watch = watchPage(id);
  const related = new Map<string, NextVideoContext['related'][number]>(); // bound: RELATED_LIMIT
  const list = watch?.querySelector('#related');
  if (list) {
    const roots = new Set<Element>(); // bound: roots of links in this related list
    for (const a of anchorsIn(list)) {
      const root = itemRootOf(a);
      if (!root || roots.has(root)) continue;
      roots.add(root);
      const item = extractItem(root);
      if (!item?.title || item.id === id || item.kind !== 'video' || shown.has(item.id)) continue;
      const { title, channel } = item;
      related.set(item.id, {
        id: item.id,
        kind: 'video',
        surface: 'watch',
        title,
        channel,
        duration: durationOf(root),
      });
      if (related.size >= RELATED_LIMIT) break;
    }
  }
  return {
    id,
    title: watch?.querySelector('ytd-watch-metadata h1')?.textContent?.trim() ?? '',
    channel: watch?.querySelector(WATCH_OWNER_NAME)?.textContent?.trim() ?? '',
    related: [...related.values()],
    shown: [...shown],
  };
}
