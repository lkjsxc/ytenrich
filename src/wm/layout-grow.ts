// Resizing a tile from the keys, as i3's resize grows or shrinks a window (pure): the tile, or the part of the tree
// holding it, takes a step more or less of the nearest split on that axis, and its siblings give or take that room
// in proportion, none below a minimum share.
import * as L from './layout.ts';

/** A key press moves this share of the split. */
export const STEP = 0.05;
/** No tile of a split is resized below this share of it. */
export const MIN = 0.1;

/** The nearest split of `dir` holding `paneId`, and which of its children holds it. */
export function along(
  root: L.LayoutNode,
  paneId: string,
  dir: L.Dir,
): { split: L.SplitNode; index: number } | undefined {
  if (root.type === 'pane') return undefined;
  for (const [index, child] of root.children.entries()) {
    if (!L.panes(child).some((p) => p.id === paneId)) continue;
    return along(child, paneId, dir) ?? (root.dir === dir ? { split: root, index } : undefined);
  }
  return undefined;
}

/** New sizes with child `i` changed by `delta` (positive grows), the others in proportion; unchanged at a limit. */
export function regrow(sizes: readonly number[], i: number, delta: number): number[] {
  const sum = sizes.reduce((a, b) => a + b, 0) || 1;
  const s = sizes.map((x) => x / sum);
  const me = s[i] ?? 0;
  const n = s.length;
  const target = Math.min(Math.max(me + delta, MIN), 1 - MIN * (n - 1));
  const need = target - me;
  if (n < 2 || Math.abs(need) < 1e-9) return s;
  const room = s.reduce((a, x, j) => (j === i ? a : a + Math.max(x - MIN, 0)), 0);
  const rest = 1 - me;
  if (need > 0 && room <= 0) return s;
  const give = need > 0 ? Math.min(need, room) : need;
  return s.map((x, j) => {
    if (j === i) return me + give;
    return need > 0 ? x - (give * Math.max(x - MIN, 0)) / room : x - (give * x) / rest;
  });
}

/** `paneId` grown (positive `delta`) or shrunk along the nearest split of `dir`; the same tree when none is. */
export function grow(root: L.LayoutNode, paneId: string, dir: L.Dir, delta: number): L.LayoutNode {
  const at = along(root, paneId, dir);
  return at ? L.resize(root, at.split.id, regrow(at.split.sizes, at.index, delta)) : root;
}
