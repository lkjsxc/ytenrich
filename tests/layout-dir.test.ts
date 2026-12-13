import { expect, it } from 'vitest';
import * as L from '../src/wm/layout.ts';
import { boxes, neighbor, zoneOf } from '../src/wm/layout-dir.ts';

const a = L.pane(['a']);
const b = L.pane(['b']);
const c = L.pane(['c']);
const d = L.pane(['d']);
// a | (b over c over d), a taking 0.6 of the width; the column 0.2 / 0.5 / 0.3
const root = L.split('row', [a, L.split('col', [b, c, d], [0.2, 0.5, 0.3])], [0.6, 0.4]);

it('places each pane by the split sizes', () => {
  const at = boxes(root);
  expect(at.get(a.id)).toEqual({ x: 0, y: 0, w: 0.6, h: 1 });
  expect(at.get(c.id)?.x).toBeCloseTo(0.6);
  expect(at.get(c.id)?.y).toBeCloseTo(0.2);
  expect(at.get(c.id)?.h).toBeCloseTo(0.5);
});

it('finds the tile on a side: the one level with the middle, else none at the edge', () => {
  expect(neighbor(root, a.id, 'right')?.id).toBe(c.id); // a's middle (0.5) is in c
  expect(neighbor(root, a.id, 'left')).toBeUndefined();
  expect(neighbor(root, a.id, 'up')).toBeUndefined();
  expect(neighbor(root, b.id, 'left')?.id).toBe(a.id);
  expect(neighbor(root, b.id, 'down')?.id).toBe(c.id);
  expect(neighbor(root, d.id, 'up')?.id).toBe(c.id);
  expect(neighbor(root, d.id, 'down')).toBeUndefined();
});

it('prefers the tile sharing most of the side when none is level with the middle', () => {
  const left = L.split('col', [L.pane(['x']), L.pane(['y'])], [0.7, 0.3]);
  const right = L.split('col', [L.pane(['p']), L.pane(['q'])], [0.5, 0.5]);
  const r = L.split('row', [left, right]);
  const [x, y, , q] = L.panes(r);
  expect(neighbor(r, y!.id, 'right')?.id).toBe(q!.id);
  expect(neighbor(r, x!.id, 'right')?.tabs).toEqual(['p']); // x's middle 0.35 lies in p
});

it('names the zone a tab splits off to', () => {
  expect(['left', 'right', 'up', 'down'].map((w) => zoneOf(w as never))).toEqual([
    'left',
    'right',
    'top',
    'bottom',
  ]);
});
