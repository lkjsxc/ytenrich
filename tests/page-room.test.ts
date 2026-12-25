import { expect, it } from 'vitest';
import * as L from '../src/wm/layout.ts';
import { setFold } from '../src/wm/layout-tile.ts';
import { type RenderCtx, renderLayout } from '../src/wm/render.ts';

// The column beside the player that holds YouTube's page gets room to read (routes.css `.cell.reads`), one a row.
const ctx = (host: string | undefined): RenderCtx => ({
  title: (v) => v,
  isNative: () => true,
  pageHost: () => host,
  onTabDown() {},
  onClose() {},
  onPaneMenu() {},
  onAdd() {},
  tile: () => ({ max: false, fold: false, toggleMax() {}, toggleFold() {} }),
  onHandleDown() {},
});
/** The first tab of every tile inside a widened cell. */
const wide = (root: L.LayoutNode, host: string | undefined): string[] =>
  [...renderLayout(root, ctx(host)).el.querySelectorAll('.cell.reads .pane')].map(
    (p) => p.querySelector<HTMLElement>('.tab')?.dataset.view ?? '',
  );
const side = L.pane(['details', 'page']);
const left = L.split('col', [L.pane(['home', 'player']), L.pane(['recommended'])], [0.7, 0.3]);
const beside = L.split('row', [left, side], [0.69, 0.31]);

it('widens the column with the page, also while another of its tabs is in front', () => {
  expect(wide(beside, 'page')).toEqual(['details']);
});

it('leaves the layout’s own shares on a watch page, and for a tab that does not hold the page', () => {
  expect(wide(beside, undefined)).toEqual([]);
  expect(wide(beside, 'search~q:tea')).toEqual([]);
});

it('never widens the player’s own column, nor a collapsed tile', () => {
  const together = L.split('row', [L.pane(['player', 'page']), L.pane(['details'])], [0.5, 0.5]);
  expect(wide(together, 'page')).toEqual([]);
  expect(wide(setFold(beside, side.id, true), 'page')).toEqual([]);
});
