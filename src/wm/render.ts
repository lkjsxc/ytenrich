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

/** Maximize and collapse after New tab, as lava89's tile bar; the one in force is marked and undoes it. */
function tileButtons(p: PaneNode, ctx: RenderCtx, dir: Dir | undefined): HTMLElement[] {
  const can = ctx.tile(p);
  const out: HTMLElement[] = [];
  if (can.max && !p.fold)
    out.push(
      h(
        'button',
        {
          class: p.max ? 'icon tile-btn on' : 'icon tile-btn',
          title: p.max ? 'Restore tile  Alt+Shift+F' : 'Maximize tile  Alt+Shift+F',
          onclick: can.toggleMax,
        },
        maximizeIcon(p.max === true),
      ),
    );
  if ((can.fold || p.fold) && dir) {
    const way = dir === 'row' ? (p.fold ? 'right' : 'left') : p.fold ? 'down' : 'up';
    out.push(
      h(
        'button',
        {
          class: p.fold ? 'icon tile-btn on' : 'icon tile-btn',
          title: p.fold ? 'Expand tile' : 'Collapse tile',
          onclick: can.toggleFold,
        },
        foldIcon(way),
      ),
    );
  }
  return out;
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
  const add: HTMLElement = h(
    'button',
    { class: 'icon add', title: 'New tab', onclick: () => ctx.onAdd(p) },
    '+',
  );
  const bar = strip([menu, add, tileButtons(p, ctx, dir), p.tabs.map(tab)]);
  // A collapsed tile has no body: its tab in front waits as a tab behind another does. A press on its bar opens it.
  const body = p.fold
    ? null
    : h('div', {
        class: ctx.isNative(p.active) ? 'body native' : 'body own',
        'data-view': p.active,
      });
  if (body) out.bodies.set(p.active, body);
  else bar.addEventListener('click', (e) => e.target === bar && ctx.tile(p).toggleFold());
  // A double-click on the bar's empty space opens a New tab there, as lava89's. Both presses must land on this very
  // bar: the click that opens a collapsed tile draws a new one, and its second press is not a New tab.
  let downs = 0;
  bar.addEventListener('pointerdown', (e) => {
    downs = e.target === bar ? downs + 1 : 0;
  });
  bar.addEventListener('dblclick', (e) => {
    if (e.target === bar && downs >= 2 && !p.fold) ctx.onAdd(p);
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
