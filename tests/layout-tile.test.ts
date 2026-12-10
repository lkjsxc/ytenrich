import { expect, it } from 'vitest';
import * as L from '../src/wm/layout.ts';
import { parseLayout } from '../src/wm/layout-parse.ts';
import * as T from '../src/wm/layout-tile.ts';

const three = (): L.LayoutNode =>
  L.split('row', [
    L.pane(['player', 'home']),
    L.split('col', [L.pane(['page']), L.pane(['stats'])]),
  ]);
const paneOf = (root: L.LayoutNode, view: string): L.PaneNode => L.paneOfView(root, view)!;

it('maximizes one tile at a time, draws it alone, and keeps the flags through a save', () => {
  let root = three();
  root = T.setMax(root, paneOf(root, 'page').id);
  root = T.setMax(root, paneOf(root, 'player').id);
  expect(L.panes(root).filter((p) => p.max)).toHaveLength(1);
  expect(T.drawn(root)).toBe(paneOf(root, 'player'));
  expect(T.maximized(parseLayout(JSON.parse(JSON.stringify(root)))!)?.tabs).toEqual([
    'player',
    'home',
  ]);
  expect(T.maximized(T.setMax(L.pane(['home']), undefined))).toBeUndefined();
  expect(T.setMax(L.pane(['home']), 'x')).toEqual(expect.not.objectContaining({ max: true }));
});

it('collapses a tile only while another tile of its split stays open', () => {
  let root = three();
  root = T.setFold(root, paneOf(root, 'page').id, true);
  expect(paneOf(root, 'page').fold).toBe(true);
  expect(T.canFold(root, paneOf(root, 'stats').id)).toBe(false); // the last open tile of its split
  expect(T.setFold(root, paneOf(root, 'stats').id, true)).toBe(root);
  expect(T.canFold(root, paneOf(root, 'player').id)).toBe(true); // its sibling, the column, is open
  expect(T.canFold(L.pane(['home']), 'x')).toBe(false);
});

it('moves the maximize to a tile whose tab comes forward, and a new split shows every tile', () => {
  const base = three();
  const maxed = T.setMax(base, paneOf(base, 'player').id);
  expect(T.maximized(T.follow(maxed, L.activate(maxed, 'stats')))?.tabs).toEqual([
    'player',
    'home',
  ]);
  expect(T.maximized(T.show(maxed, 'stats'))?.tabs).toEqual(['stats']); // tab search
  const forward = T.follow(
    maxed,
    L.activate(L.addView(maxed, paneOf(maxed, 'page').id, 'x', 'center'), 'x'),
  );
  expect(T.maximized(forward)?.tabs).toEqual(['page', 'x']); // a route tab opened beside the player
  const split = T.follow(maxed, L.moveView(maxed, 'home', paneOf(maxed, 'player').id, 'right'));
  expect(T.maximized(split)).toBeUndefined();
  expect(T.maximized(T.toFront(maxed, 'page'))?.tabs).toEqual(['page']);
  expect(T.toFront(maxed, 'player')).toBe(maxed);
});

it('opens a collapsed tile when a tab comes forward in it or one is dropped into it', () => {
  const base = three();
  const folded = T.setFold(base, paneOf(base, 'player').id, true);
  expect(paneOf(T.follow(folded, L.activate(folded, 'home')), 'home').fold).toBeUndefined();
  const dropped = L.moveView(folded, 'stats', paneOf(folded, 'player').id, 'center');
  expect(paneOf(T.follow(folded, dropped), 'player').fold).toBeUndefined();
  expect(paneOf(T.show(folded, 'player'), 'player').fold).toBeUndefined();
  // Closing its open sibling leaves it the lone tile: it opens.
  const alone = L.closePane(
    L.closePane(folded, paneOf(folded, 'page').id)!,
    paneOf(folded, 'stats').id,
  )!;
  expect(T.follow(folded, alone)).toEqual(expect.not.objectContaining({ fold: true }));
});
