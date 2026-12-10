// The address side of route tabs (`routes.ts`): which tab shows the page now, which tab holds YouTube's page element,
// and where a click on a route tab goes. Only youtube.com's workspace (`watch`) follows the address.
import type { Runtime } from '../content/runtime.ts';
import type { ViewDef } from '../views/registry.ts';
import { goHome, goSearch, goWatch } from '../youtube/goto.ts';
import { searchQuery } from '../youtube/search.ts';
import type * as L from './layout.ts';
import { toFront } from './layout-tile.ts';
import type { ProjEntry } from './projector.ts';
import { HOME, type Route, routeLayout, routeTab, searchTab, tabQuery } from './routes.ts';
import { lastAddress } from './tab-history.ts';

export type RouteNav = {
  route(): Route;
  /** `root` with the address's tab in front (`routes.ts`); a new address takes a maximize to its tab's tile. */
  layout(root: L.LayoutNode): L.LayoutNode;
  /** The tab YouTube's page element (`page` slot) goes to: a search tab or Page; none on Home and watch pages. */
  pageHost(): string | undefined;
  /** A click on a route tab that does not show the address now: go there. Other tabs are left alone. */
  go(tab: string): void;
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
      const next = routeLayout(root, route(), Boolean(rt.playback.kept.get()));
      const front = routeTab(route(), next);
      if (front === lastFront) return next;
      lastFront = front; // autoplay's next video keeps the same tab: the maximize stays
      return toFront(next, front);
    },
    pageHost() {
      const r = route();
      if (r.kind === 'search' && r.query) return searchTab(r.query);
      return ['home', 'watch', 'shorts'].includes(r.kind) ? undefined : 'page';
    },
    go(tab) {
      const r = route();
      const query = tabQuery(tab);
      if (tab.split('~')[0] === HOME) {
        if (r.kind !== 'home') goHome();
      } else if (query) {
        if (routeTab(r) !== tab) goSearch(query);
      } else if (tab === 'player' && r.kind !== 'watch')
        goWatch(lastWatch ?? lastAddress('player'));
    },
    dispose: off,
  };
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
