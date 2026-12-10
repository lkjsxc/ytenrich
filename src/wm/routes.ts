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

const isRoute = (t: string): boolean => t === 'page' || t.startsWith(QUERY);

/** The largest pane of `among` by area. */
function largest(root: L.LayoutNode, among: (p: L.PaneNode) => boolean): L.PaneNode | undefined {
  let best: { pane: L.PaneNode; area: number } | undefined;
  const visit = (n: L.LayoutNode, area: number): void => {
    if (n.type === 'split') n.children.forEach((c, i) => visit(c, area * (n.sizes[i] ?? 0)));
    else if (among(n) && (!best || area > best.area)) best = { pane: n, area };
  };
  visit(root, 1);
  return best?.pane;
}

/** Where a missing route tab opens: with Player, else Home, else Page, else a search tab, else the largest pane. */
export function mainPane(root: L.LayoutNode): L.PaneNode {
  const all = L.panes(root);
  const has = (p: L.PaneNode, test: (t: string) => boolean): boolean => p.tabs.some(test);
  return (
    all.find((p) => has(p, (t) => t === 'player')) ??
    all.find((p) => has(p, (t) => t.split('~')[0] === HOME)) ??
    all.find((p) => has(p, isRoute)) ??
    largest(root, () => true) ??
    all[0]!
  );
}

/** The Search tab in front (the masthead's Search button, `/`): where it is, else added after Home in the main pane,
 * as the default layouts have it. While a video is on screen (`video`: its watch page, or kept) it never covers it: from the player's pane it moves
 * beside it, where new searches open (`besidePlayer`), and stays there. */
export function searchStartLayout(root: L.LayoutNode, video = false): L.LayoutNode {
  const at = L.paneOfView(root, SEARCH);
  const side = video && (!at || at.tabs.includes('player')) ? besidePlayer(root) : undefined;
  if (side)
    return at
      ? L.moveView(root, SEARCH, side.id, 'center')
      : L.addView(root, side.id, SEARCH, 'center');
  if (at) return L.activate(root, SEARCH);
  const main = mainPane(root);
  const home = main.tabs.findIndex((t) => t.split('~')[0] === HOME);
  const added = L.addView(root, main.id, SEARCH, 'center');
  return home < 0 ? added : L.moveView(added, SEARCH, main.id, 'center', home + 1);
}

/** While a video plays, a new search or page opens beside it, as lava89 opens a preview in the next pane: a pane that
 * already holds one (or Search), else the largest pane without the player. Without such a pane it joins the main pane. */
function besidePlayer(root: L.LayoutNode): L.PaneNode | undefined {
  const free = (p: L.PaneNode): boolean => !p.tabs.includes('player');
  return (
    largest(root, (p) => free(p) && p.tabs.some((t) => isRoute(t) || t === SEARCH)) ??
    largest(root, free)
  );
}

/** Brings the route's tab forward in its pane, adding it first when the layout lacks it: to the main pane, or beside
 * the player while a video plays (`playing`), where Home also moves from the player's pane. Home goes to the front
 * of its strip, the rest to the end. Returns `root` itself when nothing changes. */
export function routeLayout(root: L.LayoutNode, route: Route, playing = false): L.LayoutNode {
  const tab = routeTab(route, root);
  if (!tab) return root;
  const at = L.paneOfView(root, tab);
  // While a video plays Home never covers it, as Search does not: from the player's pane it moves beside the player.
  const side =
    playing && tab.split('~')[0] === HOME && at?.tabs.includes('player') && besidePlayer(root);
  if (side) return L.moveView(root, tab, side.id, 'center', 0);
  if (at) return at.active === tab ? root : L.activate(root, tab);
  const main = (playing && (isRoute(tab) || tab === HOME) && besidePlayer(root)) || mainPane(root);
  const added = L.addView(root, main.id, tab, 'center');
  return tab === HOME ? L.moveView(added, tab, main.id, 'center', 0) : added;
}
