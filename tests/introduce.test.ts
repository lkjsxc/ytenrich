import { describe, expect, it, vi } from 'vitest';
import { VIEWS } from '../src/views/registry.ts';
import * as L from '../src/wm/layout.ts';
import { createOptional } from '../src/wm/optional.ts';

vi.stubGlobal('chrome', { storage: { local: { set: vi.fn() } } });
const fronts = (n: L.LayoutNode): string[] =>
  L.panes(n).map((p) => `${p.tabs.join('|')}@${p.active}`);
const introduce = (root: L.LayoutNode): L.LayoutNode =>
  createOptional(
    VIEWS.filter((v) => !v.optional),
    () => {},
    () => () => {},
  ).introduce(root, ['recommended', 'playlist', 'chapters', 'lyrics', 'related']);

describe('views new to the defaults join saved layouts once', () => {
  it('Channels joins in front of Videos, and comes forward where Videos was in front', () => {
    const saved = L.split('row', [
      L.pane(['home', 'player']),
      L.pane(['recommended', 'stats'], 'recommended'),
    ]);
    expect(fronts(introduce(saved))).toEqual([
      'home|player@home',
      'recommended-channels|recommended|stats@recommended-channels',
    ]);
  });
  it('a saved front tab (the Playlist, shown while one plays) stays in front', () => {
    const saved = L.split('row', [
      L.pane(['home', 'player']),
      L.pane(['playlist', 'recommended', 'stats'], 'playlist'),
    ]);
    expect(fronts(introduce(saved))[1]).toBe(
      'playlist|recommended-channels|recommended|stats@playlist',
    );
  });
  it('Notifications joins behind History, which stays in front', () => {
    const saved = L.split('row', [
      L.pane(['home', 'player']),
      L.pane(['details', 'history', 'settings'], 'history'),
    ]);
    expect(fronts(introduce(saved))[1]).toBe('details|history|notifications|settings@history');
  });
});
