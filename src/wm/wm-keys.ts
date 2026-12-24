// The keys that move around the tiles, as lava89 has them: Alt+Shift+←/→ the tab beside, Alt+Shift+↑/↓ the next
// tile, Alt+Shift+Enter sends the tab in front to the next tile, Alt+Shift+N a New tab, Alt+Shift+W closes the tab
// in front, Alt+Shift+T reopens the last closed one, Alt+Shift+O searches the tabs, Alt+Shift+F maximizes the tile
// or restores it (as Escape does, outside YouTube's player and fields). By direction, as i3 has them (layout-dir.ts):
// Alt+Shift+H/J/K/L the tile to the left, below, above, to the right; with Ctrl the tab in front moves there, or
// splits off on that side when no tile is. Alt+Shift+- / = make the tile narrower or wider, Alt+Shift+[ / ] shorter
// or taller (layout-grow.ts: along the nearest split). Only Alt+Shift chords: YouTube gives most single keys a meaning.
// The current tile is the one last pressed or focused (its frame or a projected element), or the one a key went to.
import { isOwnEscape } from '../youtube/escape.ts';
import * as L from './layout.ts';
import * as D from './layout-dir.ts';
import * as G from './layout-grow.ts';
import * as T from './layout-tile.ts';

export type WmKeyOps = {
  root(): L.LayoutNode;
  shown(): L.LayoutNode; // `root` without the tabs that are hidden now: what the keys walk and act on
  set(next: L.LayoutNode | null): void;
  /** Elements that stand for a pane: its frame in the WM, and the native element projected into it. */
  paneAt(target: EventTarget | null): string | undefined;
  newTab(pane: L.PaneNode): void;
  close(view: L.ViewId): void;
  focus(view: L.ViewId): void;
  show(view: L.ViewId): void; // a tab forward, as a click on it (a route tab goes to its address)
  search(pane: L.PaneNode): void;
  maximize(pane: L.PaneNode): void;
  /** Restores a maximized tile; false when none is. */
  restore(): boolean;
  /** The current tile changed (it is marked). */
  moved(): void;
};
export type WmKeys = {
  /** The tile keys act on: the last pressed or focused one that still exists, else the first. */
  current(): L.PaneNode | undefined;
  /** Remembers a tab before it closes, so Alt+Shift+T can bring it back where it was. */
  closing(view: L.ViewId): void;
  /** Brings the last closed tab back where it was. */
  reopen(): void;
  dispose(): void;
};

const CLOSED_MAX = 20; // the closed-tab stack keeps the latest 20

type Closed = { view: L.ViewId; pane: string; index: number };
export const ACTIONS: Record<string, string> = {
  ArrowLeft: 'tabPrev',
  ArrowRight: 'tabNext',
  ArrowUp: 'tilePrev',
  ArrowDown: 'tileNext',
  Enter: 'send',
  KeyN: 'new',
  KeyW: 'close',
  KeyT: 'reopen',
  KeyO: 'search',
  KeyF: 'max',
  KeyH: 'left',
  KeyJ: 'down',
  KeyK: 'up',
  KeyL: 'right',
  Minus: 'narrower',
  Equal: 'wider',
  BracketLeft: 'shorter',
  BracketRight: 'taller',
};
const WAYS = new Set(['left', 'down', 'up', 'right']);

export function mountWmKeys(ops: WmKeyOps): WmKeys {
  let cur: string | undefined;
  const closed: Closed[] = []; // bound: CLOSED_MAX
  const current = (): L.PaneNode | undefined => {
    const all = L.panes(ops.shown());
    return all.find((p) => p.id === cur) ?? all[0];
  };
  const go = (id: string | undefined): void => {
    if (!id || id === cur) return;
    cur = id;
    ops.moved();
  };
  const track = (e: Event): void => go(ops.paneAt(e.composedPath()[0] ?? null));
  const step = <T>(list: readonly T[], at: number, dir: number): T | undefined =>
    list.length ? list[(at + dir + list.length) % list.length] : undefined;

  const run: Record<string, (p: L.PaneNode) => void> = {
    tabPrev: (p) => tab(p, -1),
    tabNext: (p) => tab(p, 1),
    tilePrev: (p) => tile(p, -1),
    tileNext: (p) => tile(p, 1),
    send(p) {
      const all = L.panes(ops.shown());
      const next = step(all, all.indexOf(p), 1);
      if (!next || next === p || !p.active) return;
      ops.set(L.moveView(ops.root(), p.active, next.id, 'center'));
      go(L.paneOfView(ops.root(), p.active)?.id);
    },
    new: (p) => ops.newTab(p),
    close: (p) => p.active && ops.close(p.active),
    reopen: () => reopen(),
    search: (p) => ops.search(p),
    max: (p) => ops.maximize(p),
    narrower: (p) => size(p, 'row', -G.STEP),
    wider: (p) => size(p, 'row', G.STEP),
    shorter: (p) => size(p, 'col', -G.STEP),
    taller: (p) => size(p, 'col', G.STEP),
  };
  function size(p: L.PaneNode, dir: L.Dir, delta: number): void {
    if (!T.maximized(ops.root())) ops.set(G.grow(ops.root(), p.id, dir, delta));
  }
  function reopen(): void {
    const last = closed.pop();
    if (!last) return;
    const root = ops.root();
    if (L.views(root).includes(last.view)) {
      ops.set(L.activate(root, last.view));
      return;
    }
    const into = L.panes(root).find((x) => x.id === last.pane) ?? current();
    if (!into) return;
    const added = L.addView(root, into.id, last.view, 'center');
    ops.set(L.activate(L.moveView(added, last.view, into.id, 'center', last.index), last.view));
    go(L.paneOfView(ops.root(), last.view)?.id);
    ops.focus(last.view);
  }
  function tab(p: L.PaneNode, dir: number): void {
    const next = step(p.tabs, p.tabs.indexOf(p.active), dir);
    if (next && next !== p.active) ops.show(next);
  }
  function tile(p: L.PaneNode, dir: number): void {
    const all = L.panes(ops.shown());
    to(step(all, all.indexOf(p), dir));
  }
  function to(next: L.PaneNode | undefined): void {
    if (!next) return;
    go(next.id);
    if (T.maximized(ops.root())) ops.set(T.toFront(ops.root(), next.active)); // the next tile, maximized
    ops.focus(next.active);
  }
  /** Alt+Shift+H/J/K/L: the tile on that side; with Ctrl the tab in front goes there, else splits off that way. */
  function toward(p: L.PaneNode, way: D.Way, move: boolean): void {
    const next = D.neighbor(ops.shown(), p.id, way);
    if (!move) return void to(next);
    if (!p.active || (!next && p.tabs.length < 2)) return;
    ops.set(L.moveView(ops.root(), p.active, next?.id ?? p.id, next ? 'center' : D.zoneOf(way)));
    go(L.paneOfView(ops.root(), p.active)?.id);
    ops.focus(p.active);
  }

  // Escape restores a maximized tile when nothing else wants it: not in a field or fullscreen, not in a page element
  // (YouTube's player and dialogs use Escape), only after the page's own handlers (bubbling).
  const onEscape = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || e.defaultPrevented || isOwnEscape(e)) return; // ours closes a YouTube menu
    const t = e.composedPath()[0];
    const field =
      t instanceof HTMLElement &&
      (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if (field || document.fullscreenElement) return;
    const ours = e
      .composedPath()
      .some((n) => n instanceof Element && n.localName === 'ytenrich-root');
    if (t instanceof Element && t !== document.body && t !== document.documentElement && !ours)
      return;
    if (ops.restore()) e.preventDefault();
  };
  const key = (e: KeyboardEvent): void => {
    if (!e.altKey || !e.shiftKey || e.metaKey || e.defaultPrevented) return;
    const action = ACTIONS[e.code];
    const p = current();
    const way = WAYS.has(action ?? '');
    if (!action || !p || (e.ctrlKey && !way)) return; // Ctrl only moves a tab by direction
    // Moving between tabs and tiles repeats while held; everything else (a tab moved too) acts once per press.
    const held = /^(tab|tile|narrower|wider|shorter|taller)/.test(action) || (way && !e.ctrlKey);
    if (e.repeat && !held) return;
    e.preventDefault();
    e.stopPropagation();
    if (way) toward(p, action as D.Way, e.ctrlKey);
    else run[action]!(p);
  };
  window.addEventListener('keydown', key, true);
  window.addEventListener('keydown', onEscape);
  window.addEventListener('pointerdown', track, true);
  window.addEventListener('focusin', track, true);
  return {
    current,
    reopen,
    closing(view) {
      const p = L.paneOfView(ops.root(), view);
      if (!p) return;
      closed.push({ view, pane: p.id, index: p.tabs.indexOf(view) });
      if (closed.length > CLOSED_MAX) closed.shift();
    },
    dispose() {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('keydown', onEscape);
      window.removeEventListener('pointerdown', track, true);
      window.removeEventListener('focusin', track, true);
    },
  };
}
