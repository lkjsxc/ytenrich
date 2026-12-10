import { describe, expect, it } from 'vitest';
import * as L from '../src/wm/layout.ts';
import { watchPreset } from '../src/wm/presets.ts';
import {
  mainPane,
  routeLayout,
  routeTab,
  searchStartLayout,
  searchTab,
  tabQuery,
} from '../src/wm/routes.ts';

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
      `home|search|player|${searchTab('lofi')}|${searchTab('jazz')}>home`,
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
    const side = L.paneOfView(start, 'recommended')!.id;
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
  it('Search comes forward where it is, else joins the main pane right after Home', () => {
    const start = watchPreset(1600);
    const moved = L.moveView(start, 'search', L.paneOfView(start, 'stats')!.id, 'center');
    const front = searchStartLayout(L.activate(moved, 'stats'));
    expect(L.paneOfView(front, 'search')?.active).toBe('search');
    expect(L.panes(front).map((p) => p.id)).toEqual(L.panes(moved).map((p) => p.id));
    // A layout saved before Search existed: it joins Home's pane after Home, in front.
    const old = L.split('row', [L.pane(['home', 'player', 'page']), L.pane(['stats'])]);
    expect(shape(searchStartLayout(old))).toEqual({
      row: ['home|search|player|page>search', 'stats>stats'],
    });
    const bare = L.split('row', [L.pane(['history']), L.pane(['stats', 'log'])], [0.3, 0.7]);
    expect(shape(searchStartLayout(bare))).toEqual({
      row: ['history>history', 'stats|log|search>search'],
    });
  });
  it('while a video plays, Search never covers it: it moves beside the player and stays', () => {
    const start = go(watchPreset(1600), 'watch');
    const side = searchStartLayout(start, true);
    expect(L.paneOfView(side, 'player')?.active).toBe('player');
    expect(L.paneOfView(side, 'player')?.tabs).not.toContain('search');
    expect(L.paneOfView(side, 'search')?.active).toBe('search');
    // Searching from there opens the results beside it, in the same pane.
    const results = routeLayout(side, { kind: 'search', query: 'lofi' }, true);
    expect(L.paneOfView(results, searchTab('lofi'))?.id).toBe(L.paneOfView(side, 'search')?.id);
    // Already beside the player, it only comes forward.
    const again = searchStartLayout(L.activate(results, 'recommended'), true);
    expect(L.paneOfView(again, 'search')?.id).toBe(L.paneOfView(side, 'search')?.id);
  });
  it('while a video plays, Home never covers it either: it moves beside the player, to the front of its strip', () => {
    const start = go(watchPreset(1600), 'watch');
    const home = routeLayout(start, { kind: 'home', query: '' }, true);
    expect(L.paneOfView(home, 'player')?.active).toBe('player');
    expect(L.paneOfView(home, 'player')?.tabs).not.toContain('home');
    const side = L.paneOfView(home, 'home');
    expect(side?.active).toBe('home');
    expect(side?.tabs[0]).toBe('home');
    // Nothing plays: Home comes forward where it is, as before.
    expect(L.paneOfView(go(start, 'home'), 'home')?.tabs).toContain('player');
    // Once beside the player it stays there, and Search started from Home opens with it.
    const again = routeLayout(L.activate(home, 'recommended'), { kind: 'home', query: '' }, true);
    expect(L.paneOfView(again, 'home')?.id).toBe(side?.id);
    expect(L.paneOfView(searchStartLayout(again, true), 'search')?.id).toBe(side?.id);
  });
});
