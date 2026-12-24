// A press on one of the top bar's copies of YouTube's controls (`masthead-actions.ts`): clicks YouTube's own, so the real
// menu opens (switch account, sign out, notifications), pinned under ytenrich's button (`html[ytenrich-pop]`,
// topbar.css), else YouTube would centre it on the window.
import type { ControlKind } from './account-data.ts';
import { type Native, natives } from './masthead-actions.ts';
import { POPUP_DROPDOWN } from './selectors.ts';

const MENU_WIDTH = { bell: 480, other: 300 };
const EDGE = 8;
/** `right` for a menu under `anchor`: its right edge at the button's, but never past either side of the window. */
export const popRight = (anchor: DOMRect, width: number, kind: ControlKind): number =>
  Math.round(
    Math.max(
      EDGE,
      Math.min(
        width - anchor.right,
        width - EDGE - (kind === 'bell' ? MENU_WIDTH.bell : MENU_WIDTH.other),
      ),
    ),
  );

const POP = 'ytenrich-pop';
const ANSWER_MS = 1000;
const KEEP_MS = 10_000; // a menu that opens later than this is no longer what was asked for
const html = document.documentElement;
let unanswered = 0;
let expires = 0;
let openKey = ''; // the action whose menu is open, until YouTube closes it
/** What a pressed button shows: its press is kept, its menu is open, or neither. */
export type PressState = 'waiting' | 'open' | '';
type Say = (now: PressState) => void;
let openSay: Say | undefined;
let waiting: { key: string; anchor: () => DOMRect; say: Say } | undefined; // a press before its control exists

const onClosed = (): void => {
  openKey = '';
  openSay?.('');
  openSay = undefined;
  html.removeAttribute(POP);
};
window.addEventListener('iron-overlay-closed', onClosed, true);

const open = (a: Native, anchor: DOMRect, say: Say): void => {
  html.style.setProperty('--ytenrich-pop-top', `${Math.round(anchor.bottom + 4)}px`);
  html.style.setProperty('--ytenrich-pop-right', `${popRight(anchor, innerWidth, a.kind)}px`);
  html.setAttribute(POP, '');
  a.target.click();
  openSay?.(''); // the menu that was open gave way to this one
  openKey = a.key;
  openSay = say;
  say('open');
  // YouTube may not answer (it draws a control a moment before it listens): then nothing is open to be pinned, and the
  // next menu, a video's, must not be.
  clearTimeout(unanswered);
  unanswered = window.setTimeout(() => menuShown() || onClosed(), ANSWER_MS);
};
const menuShown = (): boolean =>
  [...document.querySelectorAll(POPUP_DROPDOWN)].some((menu) => menu.checkVisibility());
const ELSEWHERE = ['pointerdown', 'keydown', 'yt-navigate-start']; // the user has moved on
/** Lets a kept press go. */
export const settle = (): void => {
  clearTimeout(expires);
  for (const type of ELSEWHERE) window.removeEventListener(type, settle, true);
  waiting?.say('');
  waiting = undefined;
};

/** Opens YouTube's menu for `key` under `anchor` (the caller skips a press that began while it was open: `isOpen`).
 * Before YouTube's control exists the press is kept, and passed on once it does (`answerPress`), unless something
 * else is pressed or typed first, or it takes too long; `say` tells the button what to show. */
export function press(key: string, anchor: () => DOMRect, say: Say): void {
  settle();
  const native = natives().find((a) => a.key === key);
  if (native) {
    open(native, anchor(), say);
    return;
  }
  say('waiting');
  waiting = { key, anchor, say };
  for (const type of ELSEWHERE) window.addEventListener(type, settle, true);
  expires = window.setTimeout(settle, KEEP_MS);
}

/** YouTube's controls changed: passes a kept press on if its control is there now. */
export function answerPress(): void {
  const native = waiting && natives().find((a) => a.key === waiting?.key);
  if (!native || !waiting) return;
  const { anchor, say } = waiting;
  settle();
  open(native, anchor(), say);
}

/** Whether `key`'s menu was open when a press began (read on pointerdown: the press itself closes it). Asked of the
 * menu itself: a press YouTube did not answer must not make the next one look like a closing one. */
export const isOpen = (key: string): boolean => openKey === key && menuShown();
