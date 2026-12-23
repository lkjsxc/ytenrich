import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as L from '../src/wm/layout.ts';
import { routeLayout, searchTab } from '../src/wm/routes.ts';
import { searchFresh, searchFrom } from '../src/wm/search-line.ts';

const went = vi.hoisted(() => vi.fn());
vi.mock('../src/youtube/goto.ts', () => ({ goSearch: went }));
beforeEach(() => went.mockClear());

const go = (root: L.LayoutNode, query: string): L.LayoutNode =>
  routeLayout(root, { kind: 'search', query }, true);
const start = (...queries: string[]): L.LayoutNode =>
  L.split('row', [L.pane(['player']), L.pane(['stats', ...queries.map(searchTab), 'log'])]);
const tabs = (root: L.LayoutNode): string[] =>
  L.panes(root)[1]!.tabs.map((t) => decodeURIComponent(t.replace('search~q:', '')));

describe('a search typed in a search tab', () => {
  it('replaces that tab where it stands, and Back and Forward stay in it', () => {
    let root = L.activate(start('one a', 'other a'), searchTab('one a'));
    searchFrom('one a', ' two a ');
    expect(went).toHaveBeenLastCalledWith('two a');
    root = go(root, 'two a');
    expect(tabs(root)).toEqual(['stats', 'two a', 'other a', 'log']);
    expect(L.panes(root)[1]!.active).toBe(searchTab('two a'));
    searchFrom('two a', 'three a');
    root = go(root, 'three a');
    root = go(root, 'two a'); // Back
    root = go(root, 'one a'); // Back
    root = go(root, 'three a'); // Forward by two
    expect(tabs(root)).toEqual(['stats', 'three a', 'other a', 'log']);
  });
  it('opens beside with a modifier or from the top bar, even for words an earlier tab went through', () => {
    let root = start('one b');
    searchFrom('one b', 'two b', true);
    root = go(root, 'two b');
    expect(tabs(root)).toEqual(['stats', 'one b', 'log', 'two b']);
    searchFrom('two b', 'three b');
    root = go(root, 'three b');
    searchFresh('two b');
    root = go(root, 'two b');
    expect(tabs(root)).toEqual(['stats', 'one b', 'log', 'three b', 'two b']);
  });
  it('brings an open tab of the same words forward and closes nothing', () => {
    const root = L.activate(start('one c', 'two c'), searchTab('one c'));
    searchFrom('one c', 'two c');
    const next = go(root, 'two c');
    expect(tabs(next)).toEqual(['stats', 'one c', 'two c', 'log']);
    expect(L.panes(next)[1]!.active).toBe(searchTab('two c'));
    searchFrom('two c', 'three c'); // the tab typed in goes, not its neighbour of the same line
    expect(tabs(go(next, 'three c'))).toEqual(['stats', 'one c', 'three c', 'log']);
  });
});
