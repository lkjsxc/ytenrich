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
const html = document.documentElement;
let openKey = ''; // the action whose menu is open, until YouTube closes it
let waiting: { key: string; anchor: () => DOMRect; done: () => void } | undefined; // a press before its control exists

const onClosed = (): void => {
  openKey = '';
  html.removeAttribute(POP);
};
window.addEventListener('iron-overlay-closed', onClosed, true);

const open = (a: Native, anchor: DOMRect): void => {
  html.style.setProperty('--ytenrich-pop-top', `${Math.round(anchor.bottom + 4)}px`);
  html.style.setProperty('--ytenrich-pop-right', `${popRight(anchor, innerWidth, a.kind)}px`);
  html.setAttribute(POP, '');
  a.target.click();
  openKey = a.key;
};
/** Lets a kept press go. */
export const settle = (): void => {
  window.removeEventListener('pointerdown', settle, true);
  waiting?.done();
  waiting = undefined;
};

/** Opens YouTube's menu for `key` under `anchor` (the caller skips a press that began while it was open: `isOpen`).
 * Before YouTube's control exists the press is kept, and passed on once it does (`answerPress`), unless something
 * else is pressed first; `busy` says while it waits. */
export function press(key: string, anchor: () => DOMRect, busy: (on: boolean) => void): void {
  settle();
  const native = natives().find((a) => a.key === key);
  if (native) {
    open(native, anchor());
    return;
  }
  busy(true);
  waiting = { key, anchor, done: () => busy(false) };
  window.addEventListener('pointerdown', settle, true);
}

/** YouTube's controls changed: passes a kept press on if its control is there now. */
export function answerPress(): void {
  const native = waiting && natives().find((a) => a.key === waiting?.key);
  if (!native || !waiting) return;
  const { anchor } = waiting;
  settle();
  open(native, anchor());
}

/** Whether `key`'s menu was open when a press began (read on pointerdown: the press itself closes it). Asked of the
 * menu itself: a press YouTube did not answer must not make the next one look like a closing one. */
export const isOpen = (key: string): boolean =>
  openKey === key &&
  [...document.querySelectorAll(POPUP_DROPDOWN)].some((menu) => menu.checkVisibility());
