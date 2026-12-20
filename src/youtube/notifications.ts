// The bell's notifications as plain data, for the Notifications tab (`views/notifications.ts`): YouTube's menu is
// opened unseen (as the one-click "Not interested" does, `menu.ts`), read, and closed. Its rows are read by shape
// (the first link, the longest text, the time, the pictures), not by inner names, since YouTube renames them often.

import { pressEscape } from './escape.ts';
import { badgeOf } from './masthead-actions.ts';
import { navigateWatch } from './open.ts';
import {
  MASTHEAD_END,
  NOTIFICATION_BELL,
  NOTIFICATION_EMPTY,
  NOTIFICATION_ITEM,
  NOTIFICATION_MENU,
  NOTIFICATION_SPINNER,
  POPUP_DROPDOWN,
} from './selectors.ts';
import { waitFor } from './wait.ts';

export type Notice = {
  readonly text: string;
  readonly time: string;
  readonly href: string;
  /** The sender's picture and the video's, when YouTube had loaded them ('' if not). */
  readonly avatar: string;
  readonly thumb: string;
  readonly unread: boolean;
  /** YouTube's own row: a click on it navigates in the app and marks it read. */
  readonly el: HTMLElement;
};

const SILENT = 'ytenrich-silent-menu';
const OPEN_MS = 6000; // the list comes over the network on open

const words = (el: Element | null | undefined): string =>
  (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const src = (img: HTMLImageElement | undefined): string =>
  /^https:\/\//.test(img?.getAttribute('src') ?? '') ? (img?.src ?? '') : '';

function read(el: HTMLElement): Notice {
  const link = el.querySelector<HTMLAnchorElement>('a[href]');
  const time = words(el.querySelector('.metadata'));
  const texts = [...el.querySelectorAll('yt-formatted-string, .message, [id*="message"]')]
    .map(words)
    .filter((t) => t && t !== time);
  const text = texts.sort((a, b) => b.length - a.length)[0] ?? words(el);
  const imgs = [...el.querySelectorAll('img')];
  return {
    text,
    time,
    href: link?.href ?? '',
    avatar: imgs.length > 1 ? src(imgs[0]) : '',
    thumb: src(imgs.at(-1)),
    unread: el.classList.contains('unread') || el.hasAttribute('unread'),
    el,
  };
}

const menuShown = (): boolean =>
  [...document.querySelectorAll<HTMLElement>(POPUP_DROPDOWN)].some(
    (d) => d.offsetParent !== null || getComputedStyle(d).display !== 'none',
  ) && document.querySelector(NOTIFICATION_MENU) !== null;

/** The bell's button, while YouTube shows one (signed in). */
export const bell = (): HTMLElement | null =>
  document.querySelector<HTMLElement>(`${NOTIFICATION_BELL} button`);
/** The bell's unread count ("3", "9+"), else "". */
export const unreadCount = (): string => {
  const el = document.querySelector(NOTIFICATION_BELL);
  return el ? badgeOf(el) : '';
};

const loading = (): boolean => {
  const spinner = document.querySelector<HTMLElement>(NOTIFICATION_SPINNER);
  return spinner !== null && !spinner.hidden;
};

/** Opens the bell's menu unseen and reads it: its rows ([] when YouTube says there are none), null when there is no
 * bell (signed out), undefined when it could not be read now (one of the bar's menus is open, or YouTube's did not
 * load in time), so the caller keeps what it had rather than calling an unread menu empty. */
export async function readNotifications(): Promise<Notice[] | null | undefined> {
  const button = bell();
  if (!button) return null;
  const html = document.documentElement;
  if (html.hasAttribute('ytenrich-pop')) return undefined; // the user has a menu of the bar open
  html.setAttribute(SILENT, '');
  try {
    button.click();
    const rows = await waitFor(() => {
      if (!menuShown() || loading()) return undefined;
      const items = [...document.querySelectorAll<HTMLElement>(NOTIFICATION_ITEM)];
      if (items.length) return items;
      return document.querySelector(NOTIFICATION_EMPTY) ? [] : undefined;
    }, OPEN_MS);
    pressEscape();
    return rows?.map(read);
  } finally {
    setTimeout(() => html.removeAttribute(SILENT), 300);
  }
}

/** Opens what a notification points to: YouTube's own row if it is still there (it marks it read), else the link. */
export function openNotice(n: Notice): void {
  const link = n.el.isConnected ? n.el.querySelector<HTMLElement>('a[href]') : null;
  if (link) {
    link.click();
    return;
  }
  if (!n.href) return;
  if (/\/watch\?/.test(n.href) && navigateWatch(n.href)) return;
  location.assign(n.href);
}

/** Calls `cb` when the bell's count changes (and once now); returns the stop. */
export function watchUnread(cb: (count: string) => void): () => void {
  let last = unreadCount();
  cb(last);
  const check = (): void => {
    const now = unreadCount();
    if (now === last) return;
    last = now;
    cb(now);
  };
  // The masthead renders late and the bell appears only signed in: watch its end section, small and seldom changing.
  const obs = new MutationObserver(check);
  const end = (): Element | null => document.querySelector(MASTHEAD_END);
  let target = end();
  const attach = (): void => {
    if (target) obs.observe(target, { subtree: true, childList: true, characterData: true });
  };
  attach();
  const timer = target
    ? 0
    : window.setInterval(() => {
        target = end();
        if (!target) return;
        window.clearInterval(timer);
        attach();
        check();
      }, 1000);
  return () => {
    obs.disconnect();
    window.clearInterval(timer);
  };
}
