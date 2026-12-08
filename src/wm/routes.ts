// Route tabs: on youtube.com one workspace holds every page, and a navigation only brings forward the tab that shows
// the new address, wherever the user put it. Player shows watch pages, Home the home page, one search tab per query
// its results, and Page every other page. A missing route tab opens in the main pane; nothing else moves.
import type { PageKind } from '../shared/types.ts';
import * as L from './layout.ts';

export const HOME = 'home';
export const SEARCH = 'search';
const QUERY = `${SEARCH}~q:`;

/** One search tab per query: the words ride in the tab id, so the layout keeps them and no lookup is async. */
export const searchTab = (query: string): string => `${QUERY}${encodeURIComponent(query)}`;
/** The query a search tab holds ('' for anything else). */
export function tabQuery(tab: string): string {
  if (!tab.startsWith(QUERY)) return '';
  try {
    return decodeURIComponent(tab.slice(QUERY.length));
  } catch {
    return '';
  }
}

export type Route = { readonly kind: PageKind; readonly query: string };

/** The tab that shows `route`; tabs of a kind that holds no page of its own (Home) match by kind. */
export function routeTab(route: Route, root: L.LayoutNode | null = null): string | undefined {
  switch (route.kind) {
    case 'watch':
      return 'player';
    case 'shorts':
      return undefined; // the Shorts player has its own family, or opens in the watch player
    case 'home':
      return (root && L.views(root).find((t) => t.split('~')[0] === HOME)) || HOME;
    case 'search':
      return route.query ? searchTab(route.query) : 'page';
    default:
      return 'page';
  }
}

/** Where a missing route tab opens: with Player, else Home, else Page, else a search tab, else the largest pane. */
export function mainPane(root: L.LayoutNode): L.PaneNode {
  const all = L.panes(root);
  const has = (p: L.PaneNode, test: (t: string) => boolean): boolean => p.tabs.some(test);
  const largest = (): L.PaneNode => {
    let best = { pane: all[0]!, area: -1 };
    const visit = (n: L.LayoutNode, area: number): void => {
      if (n.type === 'split') n.children.forEach((c, i) => visit(c, area * (n.sizes[i] ?? 0)));
      else if (area > best.area) best = { pane: n, area };
    };
    visit(root, 1);
    return best.pane;
  };
  return (
    all.find((p) => has(p, (t) => t === 'player')) ??
    all.find((p) => has(p, (t) => t.split('~')[0] === HOME)) ??
    all.find((p) => has(p, (t) => t === 'page')) ??
    all.find((p) => has(p, (t) => t.startsWith(QUERY))) ??
    largest()
  );
}

/** Brings the route's tab forward in its pane, adding it to the main pane first when the layout lacks it. Home goes
 * to the front of the strip, the rest to its end. Returns `root` itself when nothing changes. */
export function routeLayout(root: L.LayoutNode, route: Route): L.LayoutNode {
  const tab = routeTab(route, root);
  if (!tab) return root;
  const at = L.paneOfView(root, tab);
  if (at) return at.active === tab ? root : L.activate(root, tab);
  const main = mainPane(root);
  const added = L.addView(root, main.id, tab, 'center');
  return tab === HOME ? L.moveView(added, tab, main.id, 'center', 0) : added;
}
