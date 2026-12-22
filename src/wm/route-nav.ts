// The address side of route tabs (`routes.ts`): which tab shows the page now, which tab holds YouTube's page element,
// and where a click on a route tab goes. Only youtube.com's workspace (`watch`) follows the address.
import type { Runtime } from '../content/runtime.ts';
import type { ViewDef } from '../views/registry.ts';
import { goSearch, goWatch } from '../youtube/goto.ts';
import { pageVideoId } from '../youtube/route.ts';
import { searchQuery } from '../youtube/search.ts';
import type { Playback } from '../youtube/session.ts';
import * as L from './layout.ts';
import { show, toFront } from './layout-tile.ts';
import type { ProjEntry } from './projector.ts';
import { HOME, type Route, routeLayout, routeTab, searchTab, tabQuery } from './routes.ts';
import { lastAddress } from './tab-history.ts';

export type RouteNav = {
  route(): Route;
  /** `root` with the address's tab in front (`routes.ts`); a new address takes a maximize to its tab's tile. */
  layout(root: L.LayoutNode): L.LayoutNode;
  /** What the Player's tile shows, for the playback session: the video may be kept (`allow`), and whether Home or the
   * Player is in front (`front`). `shown`: the layout as drawn, without absent optional tabs. */
  tell(shown: L.LayoutNode): void;
  /** `root` with Home in front, opened if it was closed; the address stays. */
  home(root: L.LayoutNode): L.LayoutNode;
  /** The tab YouTube's page element (`page` slot) goes to: a search tab or Page; none on Home and watch pages. */
  pageHost(): string | undefined;
  /** A click on a route tab that does not show the address now: go there. Home and other tabs are left alone: Home is
   * ytenrich's own list, so opening it never leaves the page (owner Post 354486: it really went to YouTube's home,
   * which emptied the page you had open and filled Back with Home). `back`: the Player comes back from under Home, which
   * left the page as it was, so the page stays too; a second click goes to the video's own page. */
  go(tab: string, back?: boolean): void;
  /** A click in ytenrich's lists on the video being watched, while another tab covers its Player: the Player comes
   * forward as it is (the address does not change, so no navigation would bring it). */
  picks(el: HTMLElement, root: () => L.LayoutNode, show: (tab: string) => void): () => void;
  dispose(): void;
};

export function createRouteNav(rt: Pick<Runtime, 'page' | 'playback'>): RouteNav {
  let lastWatch: string | undefined; // the video Player shows again once its page was left
  let lastFront: string | undefined; // the tab of the last address laid out
  const note = (): void => {
    const p = rt.page.get();
    if (p.kind === 'watch') lastWatch = p.url;
  };
  note();
  const off = rt.page.subscribe(note);
  const route = (): Route => ({ kind: rt.page.get().kind, query: searchQuery() });
  return {
    route,
    layout(root) {
      // Searches and pages open beside a playing video; what follows a video Home paused joins it in its tile.
      const r = route();
      const playing = Boolean(rt.playback.kept.get()) && !rt.playback.held.get();
      const next = routeLayout(root, r, playing);
      const front = routeTab(r, next);
      if (front === lastFront) return next;
      lastFront = front; // autoplay's next video keeps the same tab: the maximize stays
      return toFront(next, front);
    },
    tell(shown) {
      const pane = L.paneOfView(shown, 'player');
      const kind = pane?.active.split('~')[0];
      rt.playback.allow(Boolean(pane));
      rt.playback.front(kind === HOME || kind === 'player' ? kind : undefined);
    },
    home(root) {
      const next = routeLayout(root, { kind: 'home', query: '' });
      return show(next, routeTab({ kind: 'home', query: '' }, next) ?? HOME);
    },
    pageHost() {
      const r = route();
      if (r.kind === 'search' && r.query) return searchTab(r.query);
      return ['home', 'watch', 'shorts'].includes(r.kind) ? undefined : 'page';
    },
    go(tab, back = false) {
      const r = route();
      const query = tabQuery(tab);
      if (query) {
        if (routeTab(r) !== tab) goSearch(query);
      } else if (tab === 'player' && r.kind !== 'watch' && !(back && r.kind !== 'home'))
        goWatch(lastWatch ?? lastAddress('player'));
    },
    picks(el, root, show) {
      const pick = (e: MouseEvent): void => {
        if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        const link = e.composedPath().find((n) => n instanceof HTMLAnchorElement);
        const { kind, videoId, url } = rt.page.get();
        if (!link || kind !== 'watch' || !L.behind(root(), 'player')) return;
        const to = new URL(link.href);
        const list = (u: URL): string | null => u.searchParams.get('list');
        if (pageVideoId(to) !== videoId || list(to) !== list(new URL(url))) return;
        e.preventDefault();
        e.stopPropagation();
        show('player');
      };
      el.addEventListener('click', pick, true);
      return () => el.removeEventListener('click', pick, true);
    },
    dispose: off,
  };
}

/** The Player tab of a video behind another tab of its pane: ▶ while it plays, ❚❚ while Home holds it paused, which
 * the tooltip says a click plays on (routes.css, tiles.css). `watching`: the address is the video's own page. */
export function markPlayer(
  el: HTMLElement | undefined,
  root: L.LayoutNode,
  playback: Playback,
  watching: boolean,
): void {
  const tab = el?.querySelector<HTMLElement>('.tab[data-view="player"]');
  if (!tab) return;
  const on = (watching || Boolean(playback.kept.get())) && L.behind(root, 'player');
  const held = on && playback.held.get();
  tab.classList.toggle('playing', on);
  tab.classList.toggle('held', held);
  tab.dataset.tip ??= tab.title;
  tab.title = held
    ? `${tab.dataset.tip}\nPaused while Home is in front: click to play on`
    : tab.dataset.tip;
}

/** What the projector places: every drawn native view, with YouTube's page element in `pageAt`'s tab (first, so it
 * wins the slot). Page itself, when it does not hold the page now, says what it is for (`.empty`). */
export function slotEntries(
  views: readonly ViewDef[],
  drawn: ReadonlySet<string>,
  bodies: ReadonlyMap<string, HTMLElement>,
  pageAt: string | undefined,
): ProjEntry[] {
  const entries: ProjEntry[] = views.flatMap((v) =>
    v.slot && drawn.has(v.id) && v.id !== 'page'
      ? [{ slot: v.slot, part: v.part, body: bodies.get(v.id) ?? null }]
      : [],
  );
  if (pageAt && drawn.has(pageAt))
    entries.unshift({ slot: 'page', body: bodies.get(pageAt) ?? null });
  else bodies.get('page')?.classList.add('empty');
  return entries;
}
