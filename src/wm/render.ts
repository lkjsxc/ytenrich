// Builds pane/split DOM for a layout. Rebuilt only on structural change; resize mutates flex-grow in place.
import { h } from '../shared/h.ts';
import { foldIcon, maximizeIcon } from '../shared/icons.ts';
import type { Dir, LayoutNode, PaneNode, SplitNode, ViewId } from './layout.ts';
import { closeButton, forgetStrips, strip } from './strip.ts';
import { tabTip } from './tab-number.ts';

export type RenderCtx = {
  title(view: ViewId): string;
  isNative(view: ViewId): boolean;
  onTabDown(view: ViewId, e: PointerEvent, tab: HTMLElement): void;
  onClose(view: ViewId): void;
  /** Clicks on × that close a tab (a guard against closing by accident). */
  closeClicks(): number;
  onPaneMenu(pane: PaneNode, button: HTMLElement): void;
  onAdd(pane: PaneNode): void;
  /** Whether the pane may maximize and collapse (not a lone tile; collapse keeps an open sibling), and the toggles. */
  tile(pane: PaneNode): { max: boolean; fold: boolean; toggleMax(): void; toggleFold(): void };
  onHandleDown(split: SplitNode, index: number, e: PointerEvent, cells: HTMLElement[]): void;
};
export type Rendered = {
  el: HTMLElement;
  bodies: Map<ViewId, HTMLElement>;
  panes: Map<string, HTMLElement>;
};

export function renderLayout(root: LayoutNode, ctx: RenderCtx): Rendered {
  const out: Rendered = { el: document.createElement('div'), bodies: new Map(), panes: new Map() };
  forgetStrips();
  out.el = renderNode(root, ctx, out);
  return out;
}

function renderNode(node: LayoutNode, ctx: RenderCtx, out: Rendered, dir?: Dir): HTMLElement {
  return node.type === 'pane' ? renderPane(node, ctx, out, dir) : renderSplit(node, ctx, out);
}

/** As lava89's tile bar: only while the tile is maximized or collapsed does one accent icon follow "…", undoing that
 * state, so the way back is one press and the state shows. Maximize, Collapse and New tab live in the … menu. */
function undoButton(p: PaneNode, ctx: RenderCtx, dir: Dir | undefined): HTMLElement | null {
  const can = ctx.tile(p);
  if (p.max)
    return h(
      'button',
      { class: 'icon tile-btn on', title: 'Restore tile  Alt+Shift+F', onclick: can.toggleMax },
      maximizeIcon(true),
    );
  if (!p.fold || !dir) return null;
  return h(
    'button',
    { class: 'icon tile-btn on', title: 'Expand tile', onclick: can.toggleFold },
    foldIcon(dir === 'row' ? 'right' : 'down'),
  );
}

/** The one glyph a tab shows in the rail a narrow tile's column of tabs becomes (tiles.css): ▶ for the Player, else
 * its title's first letter. Its title stays its tooltip. */
const markOf = (view: ViewId, title: string): string =>
  view === 'player' ? '\u25B6\uFE0E' : (Array.from(title.trim())[0] ?? '').toUpperCase();

function renderPane(p: PaneNode, ctx: RenderCtx, out: Rendered, dir?: Dir): HTMLElement {
  const tab = (view: ViewId): HTMLElement => {
    const close = closeButton(ctx.closeClicks, () => ctx.onClose(view));
    const el: HTMLElement = h(
      'div',
      {
        class: view === p.active ? 'tab active' : 'tab',
        'data-view': view,
        title: tabTip(p, view, ctx.title(view)),
      },
      h('i', { class: 'tmark', 'aria-hidden': 'true' }, markOf(view, ctx.title(view))),
      h('span', null, ctx.title(view)),
      close,
    );
    el.addEventListener('pointerdown', (e) => ctx.onTabDown(view, e, el));
    return el;
  };
  const menu: HTMLElement = h(
    'button',
    { class: 'icon', title: 'Pane menu', onclick: () => ctx.onPaneMenu(p, menu) },
    '…',
  );
  // The head stays in place while the tabs beside it scroll (owner Post 288283: the buttons scrolled out of view).
  const row = strip(p.tabs.map(tab));
  const bar = h(
    'div',
    { class: 'bar' },
    h('div', { class: 'head' }, menu, undoButton(p, ctx, dir)),
    row,
  );
  // A collapsed tile has no body: its tab in front waits as a tab behind another does. A press on its bar opens it.
  const body = p.fold
    ? null
    : h('div', {
        class: ctx.isNative(p.active) ? 'body native' : 'body own',
        'data-view': p.active,
      });
  if (body) out.bodies.set(p.active, body);
  else
    bar.addEventListener(
      'click',
      (e) => (e.target === bar || e.target === row) && ctx.tile(p).toggleFold(),
    );
  // A double-click on the empty space after the tabs opens a New tab there, as lava89's. Both presses must land on
  // this very row: the click that opens a collapsed tile draws a new one, and its second press is not a New tab.
  let downs = 0;
  row.addEventListener('pointerdown', (e) => {
    downs = e.target === row ? downs + 1 : 0;
  });
  row.addEventListener('dblclick', (e) => {
    if (e.target === row && downs >= 2 && !p.fold) ctx.onAdd(p);
  });
  // A collapsed tile is its bar whichever way its tabs run: the column waits until it opens.
  const cls = `pane${p.fold ? ' folded' : p.vtabs ? ' vtabs' : ''}${p.max ? ' maxed' : ''}`;
  const el = h('div', { class: cls, 'data-pane': p.id }, bar, body);
  out.panes.set(p.id, el);
  return el;
}

function renderSplit(s: SplitNode, ctx: RenderCtx, out: Rendered): HTMLElement {
  const el = h('div', { class: `split ${s.dir}` });
  const cells: HTMLElement[] = [];
  s.children.forEach((child, i) => {
    const folded = (n: LayoutNode | undefined): boolean => n?.type === 'pane' && n.fold === true;
    if (i > 0) {
      // Beside a collapsed tile the line stays but does not resize: the collapsed one keeps its share.
      const fixed = folded(child) || folded(s.children[i - 1]);
      const handle = h('div', { class: fixed ? 'handle fixed' : 'handle' });
      if (!fixed)
        handle.addEventListener('pointerdown', (e) => ctx.onHandleDown(s, i - 1, e, cells));
      el.append(handle);
    }
    const cell = h(
      'div',
      {
        class: folded(child) ? 'cell folded' : 'cell',
        style: folded(child) ? 'flex:0 0 auto' : `flex:${s.sizes[i] ?? 1} 1 0px`,
      },
      renderNode(child, ctx, out, s.dir),
    );
    cells.push(cell);
    el.append(cell);
  });
  return el;
}

/** A tab's new title, in its bar and its tooltip (with its chord). */
export function retitleTab(
  el: HTMLElement | undefined,
  root: LayoutNode,
  tab: ViewId,
  title: string,
): void {
  const span = el?.querySelector(`.tab[data-view="${tab}"] > span`);
  if (span) span.textContent = title;
  const mark = span?.previousElementSibling;
  if (mark?.classList.contains('tmark')) mark.textContent = markOf(tab, title);
  span?.parentElement?.setAttribute('title', tabTip(root, tab, title));
}
