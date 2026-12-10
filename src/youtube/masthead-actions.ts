// YouTube's own top-right controls (signed out: ⋮ settings and Sign in; signed in: Create, the bell, the avatar) as
// plain data, for ytenrich's top bar to draw in its own place while the masthead is hidden (`wm/topbar.ts`). A press
// clicks YouTube's control, so the real menu opens (switch account, sign out, notifications, upload); its popup is
// pinned under ytenrich's button (`html[ytenrich-pop]`, youtube.css), else YouTube would centre it on the window.
import { LOGO_SVG, MASTHEAD_ACTIONS } from './selectors.ts';

export type MastheadAction = {
  /** Changes whenever what is drawn would: the bar redraws only then. */
  readonly key: string;
  readonly label: string;
  /** Text YouTube shows on the control ("Create", "Sign in"), else "". */
  readonly text: string;
  /** The unread count on the bell ("3", "9+"), else "". */
  readonly badge: string;
  /** The signed-in account's picture, else "". */
  readonly avatar: string;
  /** A plain link (Sign in): followed as is. */
  readonly href: string;
  /** YouTube's own icon, a copy. */
  icon(): SVGElement | null;
  /** Opens YouTube's menu under `anchor` (the caller skips a press that began while it was open: see `isOpen`). */
  press(anchor: DOMRect): void;
};

const POP = 'ytenrich-pop';
let openKey = ''; // the action whose menu is open, until YouTube closes it

const onClosed = (): void => {
  openKey = '';
  document.documentElement.removeAttribute(POP);
};
window.addEventListener('iron-overlay-closed', onClosed, true);

const read = (el: Element, i: number): MastheadAction | null => {
  if ((el as HTMLElement).hidden || getComputedStyle(el).display === 'none') return null;
  const target = el.querySelector<HTMLElement>('button, a[href]');
  if (!target) return null;
  const text = el.querySelector('[class*="ButtonTextContent"]')?.textContent?.trim() ?? '';
  const badge =
    [...el.querySelectorAll('[class*="badge" i]')]
      .map((b) => b.textContent?.trim() ?? '')
      .find((t) => /^\d+\+?$/.test(t)) ?? '';
  const avatar = el.querySelector<HTMLImageElement>('img[src]')?.src ?? '';
  const href = target instanceof HTMLAnchorElement ? target.href : '';
  const label = target.getAttribute('aria-label') || text || 'Menu';
  const svg = el.querySelector('svg');
  const shape = [...(svg?.querySelectorAll('path') ?? [])].map((p) => p.getAttribute('d')).join('');
  const key = [i, label, text, badge, avatar, href, shape.length].join('|');
  return {
    key,
    label,
    text,
    badge,
    avatar,
    href,
    icon: () => (svg?.cloneNode(true) as SVGElement | undefined) ?? null,
    press(anchor) {
      const html = document.documentElement;
      html.style.setProperty('--ytenrich-pop-top', `${Math.round(anchor.bottom + 4)}px`);
      html.style.setProperty(
        '--ytenrich-pop-right',
        `${Math.max(8, Math.round(innerWidth - anchor.right))}px`,
      );
      html.setAttribute(POP, '');
      target.click();
      openKey = key;
    },
  };
};

/** The controls YouTube shows now, left to right. */
export function mastheadActions(): MastheadAction[] {
  return [...document.querySelectorAll(MASTHEAD_ACTIONS)]
    .map(read)
    .filter((a): a is MastheadAction => a !== null);
}

/** Whether `key`'s menu was open when a press began (read on pointerdown: the press itself closes it). */
export const isOpen = (key: string): boolean => openKey === key;

/** A copy of YouTube's logo drawing, once the masthead has rendered: sized by the bar (YouTube's inline style would
 * stretch it), its wordmark in the bar's text colour (it has no fill of its own; the mark's red and white stay). */
export function logoSvg(): SVGElement | null {
  const art = document.querySelector(LOGO_SVG)?.cloneNode(true) as SVGElement | undefined;
  art?.removeAttribute('style');
  return art ?? null;
}
