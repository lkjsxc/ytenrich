import { afterEach, expect, it, vi } from 'vitest';
import * as L from '../src/wm/layout.ts';
import * as T from '../src/wm/layout-tile.ts';
import { tabHits } from '../src/wm/tab-hits.ts';
import { mountWmKeys, type WmKeys } from '../src/wm/wm-keys.ts';
import { pressEscape } from '../src/youtube/escape.ts';

let keys: WmKeys | undefined;
afterEach(() => keys?.dispose());

const press = (code: string, repeat = false) =>
  window.dispatchEvent(
    new KeyboardEvent('keydown', { code, altKey: true, shiftKey: true, repeat }),
  );

function setup() {
  let root: L.LayoutNode = L.split('row', [L.pane(['page', 'stats']), L.pane(['history'])]);
  const search = vi.fn();
  keys = mountWmKeys({
    root: () => root,
    shown: () => root,
    set: (next) => void (root = next ?? root),
    paneAt: () => undefined,
    newTab: vi.fn(),
    close: (view) => {
      keys!.closing(view);
      root = L.removeView(root, view) ?? root;
    },
    focus: vi.fn(),
    show: (view) => void (root = L.activate(root, view)),
    search,
    maximize: (p) => void (root = T.setMax(root, p.max ? undefined : p.id)),
    restore: () => Boolean(T.maximized(root)) && ((root = T.setMax(root, undefined)), true),
    moved: vi.fn(),
  });
  return { root: () => root, search };
}

it('walks the tabs of the current tile and the tiles, as lava89’s Alt+Shift keys do', () => {
  const s = setup();
  press('ArrowRight');
  expect(L.panes(s.root())[0]!.active).toBe('stats');
  press('ArrowRight', true); // moving repeats while held
  expect(L.panes(s.root())[0]!.active).toBe('page');
  press('ArrowDown');
  press('KeyO');
  expect(s.search).toHaveBeenCalledWith(expect.objectContaining({ tabs: ['history'] }));
});

it('reopens a closed tab at its place in its tile', () => {
  const s = setup();
  press('KeyW');
  expect(L.views(s.root())).toEqual(['stats', 'history']);
  press('KeyT');
  expect(L.panes(s.root())[0]).toMatchObject({ tabs: ['page', 'stats'], active: 'page' });
});

it('sends the tab in front to the next tile, and reopens a closed tab where it was', () => {
  const s = setup();
  press('Enter');
  expect(L.paneOfView(s.root(), 'page')?.tabs).toEqual(['history', 'page']);
  press('KeyW'); // the current tile followed the sent tab
  expect(L.views(s.root())).not.toContain('page');
  press('KeyT');
  expect(L.paneOfView(s.root(), 'page')?.tabs).toEqual(['history', 'page']);
  press('KeyT', true); // acting keys do not repeat
  expect(L.views(s.root()).filter((v) => v === 'page')).toHaveLength(1);
});

it('search: empty, recent searches then open tabs then views; typed, a YouTube search first', () => {
  const api = {
    tabs: () => [{ tab: 'stats', title: 'Stats' }],
    choices: () => [
      { kind: 'history', title: 'History', hint: 'what you watched', native: false, open: false },
      { kind: 'stats', title: 'Stats', hint: 'numbers', native: false, open: true },
    ],
    show: vi.fn(),
    open: vi.fn(),
    search: vi.fn(),
  };
  expect(tabHits(api, '').map((x) => x.title)).toEqual(['Stats', 'History']);
  const forget = vi.fn();
  const recent = [{ text: 'lofi', from: 'recent' as const }];
  const empty = tabHits(api, '', recent, { forget });
  expect(empty.map((x) => [x.title, x.kind])).toEqual([
    ['lofi', 'recent'],
    ['Stats', 'tab'],
    ['History', 'view'],
  ]);
  empty[0]!.forget?.();
  expect(forget).toHaveBeenCalledWith('lofi');
  const hits = tabHits(api, 'hist', [
    { text: 'hist', from: 'youtube' }, // the typed text again: one row
    { text: 'history of jazz', from: 'youtube' },
    { text: 'Histeria', from: 'channel', channel: 'UC1' },
  ]);
  expect(hits.map((x) => [x.title, x.kind])).toEqual([
    ['hist', 'search'],
    ['history of jazz', 'youtube'],
    ['Histeria', 'channel'],
    ['History', 'view'],
  ]);
  hits[0]!.go();
  expect(api.search).toHaveBeenCalledWith('hist');
  hits[2]!.go();
  expect(api.search).toHaveBeenCalledWith('Histeria', 'UC1');
  // A tab or view named exactly what was typed comes before the search.
  expect(tabHits(api, 'stats').map((x) => x.kind)).toEqual(['tab', 'view', 'search']);
  // The search tab of the typed words is not a row of its own: the search brings it forward.
  const searched = { ...api, tabs: () => [{ tab: 'search~q:hist', title: 'hist' }] };
  expect(tabHits(searched, 'hist').map((x) => x.kind)).toEqual(['search', 'view']);
  // Where there is no YouTube to search (YouTube Music), only tabs and views.
  const { search: _, ...music } = api;
  expect(tabHits(music, 'hist').map((x) => x.title)).toEqual(['History']);
});

it('maximizes the current tile with Alt+Shift+F and restores it with the same key or Escape', () => {
  const s = setup();
  press('KeyF');
  expect(T.maximized(s.root())?.tabs).toEqual(['page', 'stats']);
  press('KeyF');
  expect(T.maximized(s.root())).toBeUndefined();
  press('KeyF');
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  expect(T.maximized(s.root())).toBeUndefined();
});

it('keeps a tile maximized through the Escape ytenrich presses to close a YouTube menu it read', () => {
  const s = setup();
  press('KeyF');
  pressEscape(); // reading the bell for a Notifications tab in this tile
  expect(T.maximized(s.root())?.tabs).toEqual(['page', 'stats']);
});

it('goes to the tile on a side with Alt+Shift+H/J/K/L, and moves the tab there with Ctrl, as i3 does', () => {
  let root: L.LayoutNode = L.split('row', [
    L.pane(['page', 'stats']),
    L.split('col', [L.pane(['history']), L.pane(['player'])]),
  ]);
  const moved = vi.fn();
  keys = mountWmKeys({
    root: () => root,
    shown: () => root,
    set: (next) => void (root = next ?? root),
    paneAt: () => undefined,
    newTab: vi.fn(),
    close: vi.fn(),
    focus: vi.fn(),
    show: (view) => void (root = L.activate(root, view)),
    search: vi.fn(),
    maximize: vi.fn(),
    restore: () => false,
    moved,
  });
  const at = (code: string, ctrlKey = false) =>
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code, altKey: true, shiftKey: true, ctrlKey }),
    );
  at('KeyL');
  expect(keys.current()?.tabs).toEqual(['history']); // two level with the middle: the first
  at('KeyJ');
  expect(keys.current()?.tabs).toEqual(['player']);
  at('KeyJ'); // nothing below: stays
  expect(keys.current()?.tabs).toEqual(['player']);
  expect(moved).toHaveBeenCalledTimes(2);
  at('KeyH', true); // the lone tab joins the tile on the left, in front
  expect(L.paneOfView(root, 'player')).toMatchObject({
    tabs: ['page', 'stats', 'player'],
    active: 'player',
  });
  expect(keys.current()?.tabs).toContain('player');
  at('KeyH', true); // nothing on the left: it splits off there
  expect(root).toMatchObject({ type: 'split', dir: 'row' });
  expect(L.panes(root)[0]?.tabs).toEqual(['player']);
  expect(keys.current()?.tabs).toEqual(['player']);
  at('KeyH', true); // a lone tab with nothing beside it stays
  expect(L.panes(root)).toHaveLength(3);
  at('KeyW', true); // Ctrl only goes with the direction keys
  expect(L.views(root)).toContain('player');
});

it('resizes the current tile: Alt+Shift+= wider, - narrower (repeating), [ and ] only along a column split', () => {
  const s = setup();
  const sizes = () => (s.root() as L.SplitNode).sizes.map((x) => Math.round(x * 100));
  press('Equal');
  expect(sizes()).toEqual([55, 45]);
  press('Minus', true);
  press('Minus', true);
  expect(sizes()).toEqual([45, 55]);
  press('BracketRight'); // no column split holds it
  expect(sizes()).toEqual([45, 55]);
  press('KeyF'); // maximized, nothing resizes
  press('Equal');
  expect(sizes()).toEqual([45, 55]);
});
