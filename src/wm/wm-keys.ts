// The keys that move around the tiles, as lava89 has them: Alt+Shift+←/→ the tab beside, Alt+Shift+↑/↓ the next
// tile, Alt+Shift+Enter sends the tab in front to the next tile, Alt+Shift+N a New tab, Alt+Shift+W closes the tab
// in front, Alt+Shift+T reopens the last closed one, Alt+Shift+O searches the tabs, Alt+Shift+F maximizes the tile
// or restores it (as Escape does, outside YouTube's player and fields). Only Alt+Shift chords: YouTube
// gives most single keys a meaning on its own pages. The current tile is the one last pressed or focused, in
// ytenrich's frame or in a projected YouTube element.
import * as L from './layout.ts';
import * as T from './layout-tile.ts';

export type WmKeyOps = {
  root(): L.LayoutNode;
  set(next: L.LayoutNode | null): void;
  /** Elements that stand for a pane: its frame in the WM, and the native element projected into it. */
  paneAt(target: EventTarget | null): string | undefined;
  newTab(pane: L.PaneNode): void;
  close(view: L.ViewId): void;
  focus(view: L.ViewId): void;
  search(pane: L.PaneNode): void;
  maximize(pane: L.PaneNode): void;
  /** Restores a maximized tile; false when none is. */
  restore(): boolean;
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
const ACTIONS: Record<string, string> = {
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
};

export function mountWmKeys(ops: WmKeyOps): WmKeys {
  let cur: string | undefined;
  const closed: Closed[] = []; // bound: CLOSED_MAX
  const current = (): L.PaneNode | undefined => {
    const all = L.panes(ops.root());
    return all.find((p) => p.id === cur) ?? all[0];
  };
  const track = (e: Event): void => {
    const id = ops.paneAt(e.composedPath()[0] ?? null);
    if (id) cur = id;
  };
  const step = <T>(list: readonly T[], at: number, dir: number): T | undefined =>
    list.length ? list[(at + dir + list.length) % list.length] : undefined;

  const run: Record<string, (p: L.PaneNode) => void> = {
    tabPrev: (p) => tab(p, -1),
    tabNext: (p) => tab(p, 1),
    tilePrev: (p) => tile(p, -1),
    tileNext: (p) => tile(p, 1),
    send(p) {
      const all = L.panes(ops.root());
      const next = step(all, all.indexOf(p), 1);
      if (!next || next === p || !p.active) return;
      ops.set(L.moveView(ops.root(), p.active, next.id, 'center'));
      cur = L.paneOfView(ops.root(), p.active)?.id;
    },
    new: (p) => ops.newTab(p),
    close: (p) => p.active && ops.close(p.active),
    reopen: () => reopen(),
    search: (p) => ops.search(p),
    max: (p) => ops.maximize(p),
  };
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
    cur = L.paneOfView(ops.root(), last.view)?.id;
    ops.focus(last.view);
  }
  function tab(p: L.PaneNode, dir: number): void {
    const next = step(p.tabs, p.tabs.indexOf(p.active), dir);
    if (next && next !== p.active) ops.set(L.activate(ops.root(), next));
  }
  function tile(p: L.PaneNode, dir: number): void {
    const all = L.panes(ops.root());
    const next = step(all, all.indexOf(p), dir);
    if (!next) return;
    cur = next.id;
    if (T.maximized(ops.root())) ops.set(T.toFront(ops.root(), next.active)); // the next tile, maximized
    ops.focus(next.active);
  }

  // Escape restores a maximized tile when nothing else wants it: not in a field, not in fullscreen, not in a page
  // element (YouTube's player and dialogs use Escape), and only after the page's own handlers (bubbling).
  const onEscape = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || e.defaultPrevented || document.fullscreenElement) return;
    const t = e.composedPath()[0];
    if (
      t instanceof HTMLElement &&
      (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
    )
      return;
    const ours = e
      .composedPath()
      .some((n) => n instanceof Element && n.localName === 'ytenrich-root');
    if (t instanceof Element && t !== document.body && t !== document.documentElement && !ours)
      return;
    if (ops.restore()) e.preventDefault();
  };
  const key = (e: KeyboardEvent): void => {
    if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    const action = ACTIONS[e.code];
    const p = current();
    if (!action || !p) return;
    // Moving repeats while held; everything else acts once per press.
    if (e.repeat && !action.startsWith('tab') && !action.startsWith('tile')) return;
    e.preventDefault();
    e.stopPropagation();
    run[action]!(p);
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
