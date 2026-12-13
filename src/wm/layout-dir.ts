// Tiles by direction, as i3 finds them: where each pane sits in the workspace (a unit square divided by the
// split sizes, so a maximized or collapsed tile still has its place), and the tile beside one on a side.
import * as L from './layout.ts';

export type Way = 'left' | 'right' | 'up' | 'down';
type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };

const E = 1e-6;

/** Each pane's box in the unit square. */
export function boxes(root: L.LayoutNode, box: Box = { x: 0, y: 0, w: 1, h: 1 }): Map<string, Box> {
  if (root.type === 'pane') return new Map([[root.id, box]]);
  const out = new Map<string, Box>();
  let at = 0;
  root.children.forEach((child, i) => {
    const s = root.sizes[i] ?? 0;
    const part =
      root.dir === 'row'
        ? { x: box.x + at * box.w, y: box.y, w: s * box.w, h: box.h }
        : { x: box.x, y: box.y + at * box.h, w: box.w, h: s * box.h };
    at += s;
    for (const [id, b] of boxes(child, part)) out.set(id, b);
  });
  return out;
}

/** The tile touching `paneId`'s side `way`: the one level with its middle, else the one sharing most of the side. */
export function neighbor(root: L.LayoutNode, paneId: string, way: Way): L.PaneNode | undefined {
  const all = boxes(root);
  const a = all.get(paneId);
  if (!a) return undefined;
  const across = way === 'left' || way === 'right';
  const edge = (b: Box): boolean =>
    way === 'left'
      ? Math.abs(b.x + b.w - a.x) < E
      : way === 'right'
        ? Math.abs(a.x + a.w - b.x) < E
        : way === 'up'
          ? Math.abs(b.y + b.h - a.y) < E
          : Math.abs(a.y + a.h - b.y) < E;
  const span = (b: Box): [number, number] => (across ? [b.y, b.y + b.h] : [b.x, b.x + b.w]);
  const [from, to] = span(a);
  const mid = (from + to) / 2;
  let best: L.PaneNode | undefined;
  let score = E;
  for (const p of L.panes(root)) {
    const b = all.get(p.id);
    if (!b || p.id === paneId || !edge(b)) continue;
    const [lo, hi] = span(b);
    const shared = Math.min(hi, to) - Math.max(lo, from);
    const s = shared + (lo <= mid && mid <= hi ? 1 : 0); // level with the middle wins; a tie, the first
    if (s > score) (best = p), (score = s);
  }
  return best;
}

/** The zone a tab moved toward `way` splits off to, when no tile is there. */
export const zoneOf = (way: Way): L.Zone =>
  way === 'up' ? 'top' : way === 'down' ? 'bottom' : way;
