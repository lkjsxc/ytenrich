// ytenrich's own top bar on youtube.com, in place of YouTube's masthead (hidden while it shows, youtube.css), 38px like
// lava89's: ☰ (the guide tile), the logo (Home), the workspace chips, then at the right end the volume, New tab and
// Search (`find-button.ts`), then YouTube's own controls mirrored (the bell with its count, the account; signed out ⋮
// and one filled Sign in), each opening YouTube's real menu under it (`youtube/masthead-actions.ts`). Settings → Top
// bar and Search turns it off.
import { h, svg } from '../shared/h.ts';
import {
  isOpen,
  logoSvg,
  type MastheadAction,
  mastheadActions,
} from '../youtube/masthead-actions.ts';

export type TopBar = {
  readonly el: HTMLElement;
  /** On: in the page, with `chips` (after the logo) and `find` (New tab and Search, at the right end) moved into it.
   * Off: out of the page (YouTube's masthead is back). */
  show(on: boolean, chips: HTMLElement, find: HTMLElement): void;
  /** Catches up with YouTube's controls (they render late, and change with the account and the bell's count). */
  sync(): void;
  dispose(): void;
};

const ATTR = 'ytenrich-topbar';
/** YouTube's masthead (and its search box) is hidden behind ytenrich's bar now. */
export const topBarShown = (): boolean => document.documentElement.hasAttribute(ATTR);

const guideIcon = (): SVGElement =>
  svg(
    'svg',
    {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 2,
      'stroke-linecap': 'round',
    },
    svg('path', { d: 'M4 6.5h16M4 12h16M4 17.5h16' }),
  );

/** The account while YouTube's own picture has not loaded (it is lazy, and its masthead is hidden). */
const accountIcon = (): SVGElement =>
  svg(
    'svg',
    { class: 'face', viewBox: '0 0 24 24', stroke: 'currentColor', 'stroke-width': 1.6 },
    svg('circle', { cx: 12, cy: 12, r: 9.2 }),
    svg('circle', { cx: 12, cy: 10, r: 3.2 }),
    svg('path', {
      d: 'M6.2 18.4c1.3-2.2 3.4-3.4 5.8-3.4s4.5 1.2 5.8 3.4',
      'stroke-linecap': 'round',
    }),
  );

const actionEl = (a: MastheadAction): HTMLElement => {
  if (a.href) return h('a', { class: 'signin', href: a.href, rel: 'nofollow' }, a.text || a.label);
  let wasOpen = false;
  const el: HTMLButtonElement = h(
    'button',
    {
      type: 'button',
      class: a.avatar ? 'act avatar' : a.text ? 'act wide' : 'act',
      title: a.label,
      'aria-label': a.badge ? `${a.label} (${a.badge})` : a.label,
      onpointerdown: () => void (wasOpen = isOpen(a.key)),
      onclick: () => {
        if (!wasOpen) a.press(el.getBoundingClientRect());
        wasOpen = false;
      },
    },
    a.avatar ? h('img', { src: a.avatar, alt: '' }) : a.account ? accountIcon() : a.icon(),
    !a.avatar && a.text ? h('span', null, a.text) : null,
    a.badge ? h('b', { class: 'count' }, a.badge) : null,
  );
  return el;
};

/** `extra` sits first at the right end, before New tab and Search (the volume, `volume-button.ts`). */
export function createTopBar(home: () => boolean, extra?: HTMLElement): TopBar {
  const logo = h('a', {
    class: 'logo',
    href: '/',
    title: 'Home',
    'aria-label': 'YouTube Home',
    onclick: (ev: Event) => {
      const e = ev as MouseEvent;
      if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (home()) e.preventDefault(); // YouTube's own logo link, in the app; else a page load of /
    },
  });
  // The trusted click is caught by `youtube/guide.ts` (as on YouTube's ☰): the guide tile opens, comes forward or closes.
  const guide = h(
    'button',
    { type: 'button', class: 'guide', 'ytenrich-guide': '', title: 'Guide', 'aria-label': 'Guide' },
    guideIcon(),
  );
  const gap = h('span', { class: 'gap' });
  const end = h('span', { class: 'end' });
  const el = document.createElement('ytenrich-topbar');
  el.append(guide, logo, gap, extra ?? '', end);
  let drawn = ''; // the actions' keys last drawn
  const sync = (): void => {
    if (!logo.firstChild) {
      const art = logoSvg();
      if (art) logo.append(art);
    }
    const actions = mastheadActions();
    const keys = actions.map((a) => a.key).join('\n');
    if (keys === drawn) return;
    drawn = keys;
    end.replaceChildren(...actions.map(actionEl));
  };
  return {
    el,
    show(on, chips, find) {
      const html = document.documentElement;
      if (!on) {
        el.remove();
        html.removeAttribute(ATTR);
        return;
      }
      if (chips.parentElement !== el) gap.before(chips);
      if (find.parentElement !== el) end.before(find);
      if (!el.isConnected) (document.body ?? html).append(el);
      html.setAttribute(ATTR, '');
      sync();
    },
    sync() {
      if (el.isConnected) sync();
    },
    dispose() {
      el.remove();
      document.documentElement.removeAttribute(ATTR);
    },
  };
}
