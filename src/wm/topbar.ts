// ytenrich's own top bar on youtube.com, in place of YouTube's masthead (hidden while it shows, youtube.css), 38px like
// lava89's: ☰ (the guide tile), the logo (Home), the workspace chips, then at the right end the volume, New tab and
// Search (`find-button.ts`), then, past a hairline, YouTube's own controls mirrored (the bell with its count, the
// account; signed out a gear for its settings and one filled Sign in), there from the first frames of a load
// (`youtube/masthead-actions.ts`), each opening YouTube's real menu under it (`youtube/masthead-press.ts`). Settings →
// Top bar and Search turns it off.
import { h } from '../shared/h.ts';
import {
  logoSvg,
  type MastheadAction,
  mastheadActions,
  watchMasthead,
} from '../youtube/masthead-actions.ts';
import { answerPress, isOpen, type PressState, press, settle } from '../youtube/masthead-press.ts';
import { bellIcon, faceIcon, gearIcon, guideIcon, logoMark } from './bar-icons.ts';

export type TopBar = {
  readonly el: HTMLElement;
  /** On: in the page, with `chips` (after the logo) and `find` (New tab and Search, at the right end) moved into it.
   * Off: out of the page (YouTube's masthead is back). */
  show(on: boolean, chips: HTMLElement, find: HTMLElement): void;
  /** From DOM ticks: finds YouTube's masthead (it renders late); from then on the bar follows it by itself. */
  sync(): void;
  dispose(): void;
};

const ATTR = 'ytenrich-topbar';
/** YouTube's masthead (and its search box) is hidden behind ytenrich's bar now. */
export const topBarShown = (): boolean => document.documentElement.hasAttribute(ATTR);

type Control = { readonly el: HTMLElement; update(a: MastheadAction): void };

const iconOf = (a: MastheadAction): SVGElement | null =>
  a.kind === 'bell' ? bellIcon() : a.kind === 'menu' ? gearIcon() : a.icon();

const link = (): Control => {
  const el = h('a', { class: 'signin', rel: 'nofollow' });
  return {
    el,
    update(a) {
      if (el.textContent !== a.label) el.textContent = a.label;
      if (el.getAttribute('href') !== a.href) el.href = a.href;
    },
  };
};

const button = (key: string): Control => {
  let wasOpen = false;
  let art = ''; // what is drawn inside, by the values it depends on
  const el: HTMLButtonElement = h('button', {
    type: 'button',
    class: 'act',
    'aria-expanded': 'false',
    onpointerdown: () => void (wasOpen = isOpen(key)),
    onclick: () => {
      const say = (now: PressState): void => {
        if (now === 'waiting') el.setAttribute('aria-busy', 'true');
        else el.removeAttribute('aria-busy');
        el.setAttribute('aria-expanded', String(now === 'open'));
      };
      if (!wasOpen) press(key, () => el.getBoundingClientRect(), say);
      wasOpen = false;
    },
  });
  return {
    el,
    update(a) {
      const name = a.badge ? `${a.label} (${a.badge})` : a.label;
      if (el.getAttribute('aria-label') !== name) {
        el.setAttribute('aria-label', name);
        el.title = a.kind === 'menu' ? `YouTube: ${a.label}` : a.label;
      }
      const next = `${a.avatar}|${a.badge}`;
      if (el.firstChild && next === art) return;
      art = next;
      const face = a.kind === 'account';
      el.replaceChildren(
        ...[
          face && a.avatar ? h('img', { src: a.avatar, alt: '' }) : face ? faceIcon() : iconOf(a),
          a.badge ? h('b', { class: 'count' }, a.badge) : null,
        ].filter((n) => n !== null),
      );
    },
  };
};

/** `extra` sits first at the right end, before New tab and Search (the volume, `volume-button.ts`). */
export function createTopBar(home: () => boolean, extra?: HTMLElement): TopBar {
  const logo = h('a', {
    class: 'logo',
    href: '/',
    title: 'Home',
    'aria-label': 'Home',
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
  logo.append(logoMark());
  let ownLogo = false; // YouTube's drawing has taken the place of the mark
  // One element per control for as long as it is there, updated in place: replaced between a press and its click, it
  // would lose the press. Bound: YouTube's controls.
  let controls = new Map<string, Control>();
  const brand = (): void => {
    const art = ownLogo ? null : logoSvg();
    if (art) logo.replaceChildren(art), (ownLogo = true);
  };
  const draw = (): void => {
    if (!el.isConnected) return;
    brand();
    const next = new Map<string, Control>();
    for (const a of mastheadActions()) {
      const c = controls.get(a.key) ?? (a.href ? link() : button(a.key));
      c.update(a);
      next.set(a.key, c);
    }
    for (const [key, c] of controls) if (!next.has(key)) c.el.remove();
    controls = next;
    // Only what differs moves: an element taken out and put back would lose its focus, or a press in progress.
    [...next.values()].forEach(({ el: c }, i) => {
      if (end.children[i] !== c) end.insertBefore(c, end.children[i] ?? null);
    });
    answerPress();
  };
  const masthead = watchMasthead(draw);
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
      masthead.look();
      draw();
    },
    sync() {
      if (!el.isConnected) return;
      masthead.look();
      brand(); // it comes after the controls, outside the part of the masthead that is watched
    },
    dispose() {
      masthead.dispose();
      settle();
      el.remove();
      document.documentElement.removeAttribute(ATTR);
    },
  };
}
