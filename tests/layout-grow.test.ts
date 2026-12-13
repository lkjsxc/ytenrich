import { expect, it } from 'vitest';
import * as L from '../src/wm/layout.ts';
import { along, grow, MIN, regrow } from '../src/wm/layout-grow.ts';

const a = L.pane(['a']);
const b = L.pane(['b']);
const c = L.pane(['c']);
const col = L.split('col', [b, c], [0.5, 0.5]);
// a | (b over c)
const root = L.split('row', [a, col], [0.6, 0.4]);
const r2 = (xs: readonly number[]) => xs.map((x) => Math.round(x * 100) / 100);

it('finds the nearest split on an axis, holding the tile or the part of the tree with it', () => {
  expect(along(root, a.id, 'row')).toMatchObject({ split: { id: root.id }, index: 0 });
  expect(along(root, a.id, 'col')).toBeUndefined();
  expect(along(root, c.id, 'col')).toMatchObject({ split: { id: col.id }, index: 1 });
  expect(along(root, c.id, 'row')).toMatchObject({ split: { id: root.id }, index: 1 }); // the column holds c
});

it('grows a tile by taking room from its siblings in proportion, none below the minimum', () => {
  expect(r2(regrow([0.5, 0.3, 0.2], 0, 0.1))).toEqual([0.6, 0.23, 0.17]); // each gives in proportion to its room above the minimum;
  expect(r2(regrow([0.5, 0.3, 0.2], 0, 0.5))).toEqual([0.8, 0.1, 0.1]);
  expect(r2(regrow([0.8, 0.1, 0.1], 0, 0.05))).toEqual([0.8, 0.1, 0.1]);
});

it('shrinks a tile by giving its room to its siblings in proportion, down to the minimum', () => {
  expect(r2(regrow([0.4, 0.4, 0.2], 0, -0.1))).toEqual([0.3, 0.47, 0.23]);
  expect(regrow([0.15, 0.85], 0, -0.1)[0]).toBeCloseTo(MIN);
});

it('resizes along the axis asked, and leaves the tree alone when no split runs that way', () => {
  const wider = grow(root, c.id, 'row', 0.05) as L.SplitNode;
  expect(r2(wider.sizes)).toEqual([0.55, 0.45]);
  const taller = grow(root, c.id, 'col', 0.05) as L.SplitNode;
  expect(r2((taller.children[1] as L.SplitNode).sizes)).toEqual([0.45, 0.55]);
  expect(grow(root, a.id, 'col', 0.05)).toBe(root);
});
