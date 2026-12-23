// YouTube's own top-right controls (signed out: ⋮ settings and Sign in; signed in: Create, the bell, the avatar) as
// plain data, for ytenrich's top bar to draw in its own place while the masthead is hidden (`wm/topbar.ts`). YouTube
// draws them seconds into a load, so until then they come from the page's own data (`account-data.ts`). What a press does
// is in `masthead-press.ts`.
import {
  ACCOUNT_ATTR,
  type ControlKind,
  guessSignIn,
  parseAccount,
  signInHref,
} from './account-data.ts';
import { LOGO_SVG, MASTHEAD_ACTIONS, MASTHEAD_END, NOTIFICATION_BELL } from './selectors.ts';

export type MastheadAction = {
  /** Which control this is, however it changes (its kind; an unknown one's place too): the bar keeps one element each. */
  readonly key: string;
  readonly kind: ControlKind;
  readonly label: string;
  /** The unread count on the bell ("3", "9+"), else "". */
  readonly badge: string;
  /** The signed-in account's picture, else "". */
  readonly avatar: string;
  /** A plain link (Sign in): followed as is. */
  readonly href: string;
  /** YouTube's own icon, a copy: for a control ytenrich has no icon for. */
  icon(): SVGElement | null;
};

const html = document.documentElement;
const MENU_CONTROL = 'ytd-topbar-menu-button-renderer';

/** The unread count a control carries ("3", "9+"), else "". */
export const badgeOf = (el: Element): string =>
  [...el.querySelectorAll('[class*="badge" i]')]
    .map((b) => b.textContent?.trim() ?? '')
    .find((t) => /^\d+\+?$/.test(t)) ?? '';

/** A copy of YouTube's icon, sized by the bar: YouTube's newer icons carry an inline `width: 100%; height: 100%`,
 * which drew the bell across the whole button, larger than every other icon in the bar (owner Post 305760). */
const sized = (svg: SVGElement | null | undefined): SVGElement | null => {
  const art = svg?.cloneNode(true) as SVGElement | undefined;
  art?.removeAttribute('style');
  return art ?? null;
};

export type Native = MastheadAction & { readonly target: HTMLElement };
const signedIn = (): boolean => parseAccount(html.getAttribute(ACCOUNT_ATTR))?.signedIn === true;

const read = (el: Element, i: number): Native | null => {
  if ((el as HTMLElement).hidden) return null;
  const target = el.querySelector<HTMLElement>('button, a[href]');
  if (!target) return null;
  const text = el.querySelector('[class*="ButtonTextContent"]')?.textContent?.trim() ?? '';
  const href = target instanceof HTMLAnchorElement ? target.href : '';
  // Create (upload, go live): the one text button that is not a link (Sign in is). It opens YouTube Studio's world,
  // not something to browse, and the owner found it unneeded (Post 288283), so the bar leaves it out.
  if (text && !href) return null;
  // The avatar is lazy (yt-img-shadow): inside the hidden masthead it never comes into view, so its img may have no
  // src, or an empty one (which reads back as the page's own address). Only a real picture's address counts.
  const img = el.querySelector<HTMLImageElement>('img');
  const avatar = /^https:\/\//.test(img?.getAttribute('src') ?? '') ? (img?.src ?? '') : '';
  const kind: ControlKind = signInHref(href)
    ? 'signin'
    : el.matches(NOTIFICATION_BELL)
      ? 'bell'
      : img
        ? 'account'
        : !href && el.matches(MENU_CONTROL)
          ? signedIn()
            ? 'account' // its picture is not stamped yet
            : 'menu'
          : 'other';
  // YouTube drops its bell on a narrow window by a media query; this bar has room for it at any width.
  if (kind === 'other' && getComputedStyle(el).display === 'none') return null;
  return {
    key: kind === 'other' ? `other${i}` : kind,
    kind,
    label: (kind === 'signin' && text) || target.getAttribute('aria-label') || text || 'Menu',
    badge: badgeOf(el),
    avatar,
    href,
    icon: () => sized(el.querySelector('svg')),
    target,
  };
};

/** YouTube's own controls as it has drawn them so far, each with the element a press goes to. */
export const natives = (): Native[] =>
  [...document.querySelectorAll(MASTHEAD_ACTIONS)]
    .map(read)
    .filter((a): a is Native => a !== null)
    // One of a kind keeps its name; a second one YouTube might add is a control of its own.
    .map((a, i, all) =>
      all.findIndex((b) => b.key === a.key) === i ? a : { ...a, key: `other${i}`, kind: 'other' },
    );

/** The controls before YouTube draws them: from the page's data, or, before that too, Sign in alone in the page's
 * language with YouTube's ⋮ beside it. */
const early = (): MastheadAction[] => {
  const account = parseAccount(html.getAttribute(ACCOUNT_ATTR));
  if (!account) return [];
  const link = account.signedIn ? null : guessSignIn(html.lang, new URL(location.href));
  const known =
    account.controls ??
    (link ? [{ kind: 'menu' as const, label: 'Settings', avatar: '', href: '' }, link] : []);
  return known.map((c) => ({
    ...c,
    key: c.kind,
    label: c.label || 'Menu',
    badge: '',
    icon: () => null,
  }));
};

/** The controls to show now, left to right. YouTube's take the place of the early ones once the last of them (Sign in,
 * or the account) is there, so none comes and goes as YouTube fills its masthead in. */
export function mastheadActions(): MastheadAction[] {
  const drawn = natives();
  const first = drawn.some((a) => a.kind === 'signin' || a.kind === 'account') ? [] : early();
  const shown = first.length ? first : drawn;
  // An account whose picture YouTube has not loaded keeps the one the page's data named.
  return shown.map((a) =>
    a.kind === 'account' && !a.avatar
      ? { ...a, avatar: early().find((e) => e.kind === 'account')?.avatar ?? '' }
      : a,
  );
}

/** Calls `changed` when the controls may have: the page's data arrived, or YouTube's masthead did something. `look`
 * (from DOM ticks) finds the masthead, which comes late and may be rebuilt. */
export function watchMasthead(changed: () => void): { look(): void; dispose(): void } {
  let end: Element | null = null;
  let frame = 0;
  const soon = (): void => {
    frame ||= requestAnimationFrame(() => ((frame = 0), changed()));
  };
  const account = new MutationObserver(changed);
  account.observe(html, { attributes: true, attributeFilter: [ACCOUNT_ATTR, 'lang'] });
  const masthead = new MutationObserver(soon);
  return {
    look() {
      if (end?.isConnected) return;
      masthead.disconnect();
      end = document.querySelector(MASTHEAD_END);
      if (!end) return;
      masthead.observe(end, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['src', 'href', 'hidden', 'aria-label'],
      });
      changed();
    },
    dispose() {
      cancelAnimationFrame(frame);
      account.disconnect();
      masthead.disconnect();
    },
  };
}

/** A copy of YouTube's logo drawing, once the masthead has rendered: sized by the bar (YouTube's inline style would
 * stretch it), its wordmark in the bar's text colour (it has no fill of its own; the mark's red and white stay). */
export const logoSvg = (): SVGElement | null => sized(document.querySelector<SVGElement>(LOGO_SVG));
