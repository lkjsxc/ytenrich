import { describe, expect, it } from 'vitest';
import * as L from '../src/wm/layout.ts';
import { watchPreset } from '../src/wm/presets.ts';
import { mainPane, routeLayout, routeTab, searchTab, tabQuery } from '../src/wm/routes.ts';

const shape = (n: L.LayoutNode): unknown =>
  n.type === 'pane' ? `${n.tabs.join('|')}>${n.active}` : { [n.dir]: n.children.map(shape) };
const go = (root: L.LayoutNode, kind: string, query = ''): L.LayoutNode =>
  routeLayout(root, { kind: kind as never, query });

describe('route tabs', () => {
  it('keep the query in the tab id, any words included', () => {
    for (const q of ['lofi', 'a~b "c" 日本語 100%', '']) expect(tabQuery(searchTab(q))).toBe(q);
    expect(tabQuery('search~2')).toBe('');
    expect(tabQuery('page')).toBe('');
  });
  it('Home -> search -> watch -> Home changes what the main tile shows, never the layout', () => {
    const start = watchPreset(1600);
    const sizes = JSON.stringify(start).match(/"sizes":\[[^\]]*\]/g);
    const home = go(start, 'home');
    expect(L.paneOfView(home, 'home')?.active).toBe('home');
    const search = go(home, 'search', 'lofi');
    const watch = go(search, 'watch');
    const again = go(go(watch, 'search', 'jazz'), 'home');
    expect(shape(L.panes(again)[0]!)).toBe(
      `home|player|${searchTab('lofi')}|${searchTab('jazz')}>home`,
    );
    expect(L.paneOfView(watch, 'player')?.active).toBe('player');
    expect(JSON.stringify(again).match(/"sizes":\[[^\]]*\]/g)).toEqual(sizes);
    expect(L.panes(again).map((p) => p.id)).toEqual(L.panes(start).map((p) => p.id));
    // The same words again reuse their tab.
    expect(L.views(go(again, 'search', 'lofi')).filter((t) => tabQuery(t))).toHaveLength(2);
  });
  it('a route tab moved elsewhere comes forward there; other panes keep their tab', () => {
    const start = watchPreset(1600);
    const searched = go(start, 'search', 'lofi');
    const side = L.paneOfView(searched, 'recommended')!;
    const moved = L.moveView(searched, searchTab('lofi'), side.id, 'center');
    const watching = go(moved, 'watch');
    expect(L.paneOfView(watching, searchTab('lofi'))?.active).toBe(searchTab('lofi'));
    const back = go(L.activate(watching, 'recommended'), 'search', 'lofi');
    expect(L.paneOfView(back, 'player')?.active).toBe('player');
    expect(L.paneOfView(back, searchTab('lofi'))?.id).toBe(side.id);
  });
  it('a saved layout without route tabs gets them in its player pane; Home in front', () => {
    const old = L.split('row', [L.pane(['player']), L.pane(['recommended', 'stats'])]);
    const home = go(old, 'home');
    expect(shape(home)).toEqual({ row: ['home|player>home', 'recommended|stats>recommended'] });
    expect(shape(go(home, 'channel'))).toEqual({
      row: ['home|player|page>page', 'recommended|stats>recommended'],
    });
    const none = L.split('row', [L.pane(['stats']), L.pane(['history', 'log'])], [0.3, 0.7]);
    expect(mainPane(none).tabs).toEqual(['history', 'log']);
    expect(routeTab({ kind: 'shorts', query: '' })).toBeUndefined();
    expect(go(old, 'shorts')).toBe(old);
    expect(go(go(old, 'watch'), 'watch')).toBe(go(old, 'watch'));
  });
  it('while a video plays, a new search or page opens beside the player and stays there', () => {
    const start = go(watchPreset(1600), 'watch');
    const play = (root: L.LayoutNode, kind: string, query = '') =>
      routeLayout(root, { kind: kind as never, query }, true);
    const searched = play(start, 'search', 'lofi');
    const side = L.paneOfView(start, 'details')!.id;
    expect(L.paneOfView(searched, searchTab('lofi'))?.id).toBe(side);
    expect(L.paneOfView(searched, 'player')?.active).toBe('player');
    const channel = play(searched, 'channel');
    expect(L.paneOfView(channel, 'page')?.id).toBe(side);
    // Stopped (Home), the next search joins the main tile.
    expect(L.paneOfView(go(channel, 'search', 'jazz'), searchTab('jazz'))?.tabs).toContain(
      'player',
    );
    // A layout with the player alone has nowhere beside it: the main pane.
    const alone = play(L.pane(['player']), 'search', 'lofi');
    expect(L.views(alone)).toEqual(['player', searchTab('lofi')]);
  });
  it('Home lives in the Player tile: it comes forward there, and returns there from another tile', () => {
    const start = go(watchPreset(1600), 'watch');
    for (const playing of [false, true]) {
      const home = routeLayout(start, { kind: 'home', query: '' }, playing);
      expect(L.paneOfView(home, 'player')?.active).toBe('home');
    }
    // Moved beside the player (by an earlier release, or by hand): the next Home takes it back, to the front.
    const side = L.paneOfView(start, 'details')!.id;
    const moved = L.moveView(start, 'home', side, 'center');
    const back = routeLayout(moved, { kind: 'home', query: '' }, true);
    const pane = L.paneOfView(back, 'player');
    expect(pane?.tabs[0]).toBe('home');
    expect(pane?.active).toBe('home');
    expect(L.paneOfView(back, 'details')?.tabs).not.toContain('home');
    // Already there and in front: nothing changes.
    expect(routeLayout(back, { kind: 'home', query: '' }, true)).toBe(back);
    // Without a Player tab (a workspace without one), Home comes forward where it is.
    const noPlayer = L.pane(['recommended', 'home']);
    expect(L.paneOfView(go(noPlayer, 'home'), 'home')?.active).toBe('home');
  });
});
