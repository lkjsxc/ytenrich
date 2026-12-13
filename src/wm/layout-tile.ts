// Maximize and collapse a tile, and its tabs in a column, as lava89 has them (pure). Maximized, a pane fills the
// workspace alone and the others keep their tabs behind it; collapsed, a pane is its bar alone and its siblings take
// its room, keeping its share for when it opens. All are flags on the pane, so they are saved with the layout and
// kept through a reload.
import * as L from './layout.ts';

export const maximized = (root: L.LayoutNode): L.PaneNode | undefined =>
  L.panes(root).find((p) => p.max);

const strip = ({ max: _m, fold: _f, ...p }: L.PaneNode): L.PaneNode => p;

function mapPanes(node: L.LayoutNode, fn: (p: L.PaneNode) => L.PaneNode): L.LayoutNode {
  if (node.type === 'pane') return fn(node);
  return { ...node, children: node.children.map((c) => mapPanes(c, fn)) };
}

/** `paneId` maximized (and open), or none. A lone pane is never maximized: there is nothing to fill. */
export function setMax(root: L.LayoutNode, paneId: string | undefined): L.LayoutNode {
  const on = root.type === 'split' ? paneId : undefined;
  return mapPanes(root, (p) => {
    const { max: _m, ...rest } = p;
    return p.id === on ? { ...strip(p), max: true } : rest;
  });
}

/** The siblings of `paneId` in its split (none for the root). */
function siblings(root: L.LayoutNode, paneId: string): readonly L.LayoutNode[] | undefined {
  if (root.type === 'pane') return undefined;
  if (root.children.some((c) => c.type === 'pane' && c.id === paneId))
    return root.children.filter((c) => c.type !== 'pane' || c.id !== paneId);
  for (const c of root.children) {
    const found = siblings(c, paneId);
    if (found) return found;
  }
  return undefined;
}

const open = (n: L.LayoutNode): boolean => n.type === 'split' || !n.fold;

/** A pane may collapse while another tile of its split stays open. */
export const canFold = (root: L.LayoutNode, paneId: string): boolean =>
  Boolean(siblings(root, paneId)?.some(open));

export function setFold(root: L.LayoutNode, paneId: string, fold: boolean): L.LayoutNode {
  if (fold && !canFold(root, paneId)) return root;
  return mapPanes(root, (p) => {
    if (p.id !== paneId) return p;
    const { fold: _f, ...rest } = p;
    return fold ? { ...strip(p), fold: true } : rest;
  });
}

/** `paneId`'s tabs in a column at its left (`on`), or back in a row; no other tile changes. */
export function setVtabs(root: L.LayoutNode, paneId: string, on: boolean): L.LayoutNode {
  return mapPanes(root, (p) => {
    if (p.id !== paneId) return p;
    const { vtabs: _v, ...rest } = p;
    return on ? { ...rest, vtabs: true } : rest;
  });
}

/** What is drawn: the maximized pane alone, else the whole tree. */
export const drawn = (root: L.LayoutNode): L.LayoutNode => maximized(root) ?? root;

/**
 * After an edit from `prev` to `next`: a tab brought forward in another pane (tab search, tile keys, a reopen, a
 * navigation) takes the maximize there, a new split shows every tile again, and a collapsed pane that a tab was
 * dropped or opened into opens. A collapse that no longer has an open sibling is undone.
 */
export function follow(prev: L.LayoutNode, next: L.LayoutNode): L.LayoutNode {
  const before = new Map(L.panes(prev).map((p) => [p.id, p]));
  // A tab came forward here: one dropped or opened into it, or another chosen while the old one stays (a pane that
  // only lost its front tab shows the next one without anything coming forward).
  const added = (p: L.PaneNode): boolean => !before.get(p.id)?.tabs.includes(p.active);
  const chosen = (p: L.PaneNode): boolean => {
    const was = before.get(p.id);
    return Boolean(was && was.active !== p.active && p.tabs.includes(was.active));
  };
  const changed = (p: L.PaneNode): boolean => added(p) || chosen(p);
  let out = next;
  for (const p of L.panes(out)) if (p.fold && changed(p)) out = setFold(out, p.id, false);
  const max = maximized(out);
  if (max) {
    const grew = L.panes(out).length > L.panes(prev).length;
    const others = L.panes(out).filter((p) => p.id !== max.id && before.has(p.id));
    const moved = others.find(added) ?? others.find(chosen);
    if (grew) out = setMax(out, undefined);
    else if (moved) out = setMax(out, moved.id);
  }
  for (const p of L.panes(out)) if (p.fold && !canFold(out, p.id)) out = setFold(out, p.id, false);
  return out;
}

/** `view` in front of its pane (a press on its tab, tab search): its tile opens if collapsed and takes a maximize. */
export function show(root: L.LayoutNode, view: L.ViewId): L.LayoutNode {
  const p = L.paneOfView(root, view);
  const next = toFront(L.activate(root, view), view);
  return p?.fold ? setFold(next, p.id, false) : next;
}

/** While another tile is maximized, the maximize moves to the tile showing `view` (the address's tab). */
export function toFront(root: L.LayoutNode, view: L.ViewId | undefined): L.LayoutNode {
  const max = maximized(root);
  const p = view ? L.paneOfView(root, view) : undefined;
  return max && p && p.id !== max.id ? setMax(root, p.id) : root;
}
