// Back and Forward per tab, as lava89 has them: Alt+←/→ and the mouse's side buttons move the focused tile's route
// tab through the addresses it showed, skipping what other tabs showed in between. The history is the browser's own
// (the Navigation API's entries, which survive a reload): a step is a `history.go` over the entries in between, so
// YouTube's router makes the trip as it does for the toolbar's Back, and the toolbar keeps the browser's order.
// At either end of a tab's own history, in own views and without the Navigation API (older Firefox), the keys stay
// the browser's: Back from a first video still returns to the results it was opened from.
import { pageKind } from '../youtube/route.ts';
import { HOME, searchTab } from './routes.ts';

export type HistoryEntry = { readonly url: string };

/** The route tab that shows `url` (`routes.ts` routeTab, by address), undefined for Shorts and other sites. */
export function tabOfUrl(url: string): string | undefined {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return undefined;
  }
  if (u.origin !== 'https://www.youtube.com') return undefined;
  switch (pageKind(u)) {
    case 'watch':
      return 'player';
    case 'shorts':
      return undefined;
    case 'home':
      return HOME;
    case 'search': {
      const q = (u.searchParams.get('search_query') ?? '').trim();
      return q ? searchTab(q) : 'page';
    }
    default:
      return 'page';
  }
}

/** What makes two addresses of one tab different stops (a video's start time does not). */
function stop(url: string): string {
  const u = new URL(url);
  if (pageKind(u) === 'watch') return `${u.pathname}?v=${u.searchParams.get('v')}`;
  u.searchParams.delete('pp');
  u.hash = '';
  return u.pathname + u.search;
}

const sameTab = (shown: string | undefined, tab: string): boolean =>
  shown !== undefined && (shown === tab || (shown === HOME && tab.split('~')[0] === HOME));

/** The entry `tab` shows now: its latest at or before the current one (-1: none). */
function shownAt(entries: readonly HistoryEntry[], current: number, tab: string): number {
  for (let i = Math.min(current, entries.length - 1); i >= 0; i--)
    if (sameTab(tabOfUrl(entries[i]?.url ?? ''), tab)) return i;
  return -1;
}

/** How far to go (`history.go`) for `tab` to show its previous (`dir` -1) or next (1) address, null if none. */
export function tabStep(
  entries: readonly HistoryEntry[],
  current: number,
  tab: string,
  dir: -1 | 1,
): number | null {
  const shown = shownAt(entries, current, tab);
  if (dir < 0 && shown < 0) return null;
  const here = shown >= 0 ? stop(entries[shown]!.url) : '';
  const from = dir < 0 ? shown - 1 : Math.max(shown, current) + 1;
  for (let i = from; i >= 0 && i < entries.length; i += dir) {
    const url = entries[i]!.url;
    if (sameTab(tabOfUrl(url), tab) && stop(url) !== here) return i - current;
  }
  return null;
}

/** Tabs whose content is an address: they have a history of their own. */
export const hasOwnHistory = (tab: string): boolean =>
  tab === 'player' || tab === 'page' || tab.split('~')[0] === HOME || tab.startsWith(searchTab(''));

type Nav = { entries(): HistoryEntry[]; currentEntry: { index: number } | null };
const navigationApi = (): Nav | undefined => {
  const nav = (globalThis as { navigation?: Nav }).navigation;
  return nav?.entries && nav.currentEntry ? nav : undefined;
};

/** The address `tab` shows in this browser tab's history (after a reload too), else its next one, if any. */
export function lastAddress(tab: string): string | undefined {
  const nav = navigationApi();
  if (!nav?.currentEntry) return undefined;
  const entries = nav.entries();
  const now = nav.currentEntry.index;
  const at = shownAt(entries, now, tab);
  return at >= 0
    ? entries[at]?.url
    : entries[now + (tabStep(entries, now, tab, 1) ?? -now - 1)]?.url;
}

const editable = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** `focused`: the active tab of the tile the keys act on (`wm-keys.ts` current). */
export function mountTabHistory(focused: () => string | undefined): () => void {
  const go = (dir: -1 | 1): boolean => {
    const nav = navigationApi();
    const tab = focused();
    const index = nav?.currentEntry?.index ?? -1;
    if (!nav || !tab || index < 0 || !hasOwnHistory(tab)) return false;
    const delta = tabStep(nav.entries(), index, tab, dir);
    if (delta) history.go(delta);
    return Boolean(delta);
  };
  const key = (e: KeyboardEvent): void => {
    if (!e.altKey || e.shiftKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    if (editable(e.composedPath()[0] ?? null)) return; // a word to the side, on macOS
    const dir = e.code === 'ArrowLeft' ? -1 : e.code === 'ArrowRight' ? 1 : 0;
    if (dir && go(dir)) e.preventDefault(), e.stopPropagation();
  };
  // Side buttons: 3 Back, 4 Forward. The browser goes on mouseup, so both halves are taken when the tab steps.
  let taken = false;
  const down = (e: MouseEvent): void => {
    if (e.button !== 3 && e.button !== 4) return;
    taken = go(e.button === 3 ? -1 : 1);
    if (taken) e.preventDefault();
  };
  const up = (e: MouseEvent): void => {
    if ((e.button === 3 || e.button === 4) && taken) e.preventDefault();
  };
  window.addEventListener('keydown', key, true);
  window.addEventListener('mousedown', down, true);
  window.addEventListener('mouseup', up, true);
  return () => {
    window.removeEventListener('keydown', key, true);
    window.removeEventListener('mousedown', down, true);
    window.removeEventListener('mouseup', up, true);
  };
}
