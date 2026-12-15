// The controller's keys and tile menu, as lava89 has them: the Alt+Shift keys (wm-keys.ts), Back and Forward of the
// current tile's tab (tab-history.ts), numbered tabs (tab-number.ts), tab search (tab-search.ts) over the current tile, and the tile menu.
import { kindOf, type ViewDef } from '../views/registry.ts';
import type { SuggestSource } from '../views/search-source.ts';
import { goChannel, goSearch } from '../youtube/goto.ts';
import type { Choice } from './launcher.ts';
import * as L from './layout.ts';
import * as T from './layout-tile.ts';
import { openMenu } from './menus.ts';
import type { Rendered } from './render.ts';
import { mountTabHistory } from './tab-history.ts';
import { mountTabNumbers } from './tab-number.ts';
import { openTabSearch } from './tab-search.ts';
import { mountWmKeys, type WmKeys } from './wm-keys.ts';

export type KeyDeps = {
  root(): L.LayoutNode;
  set(next: L.LayoutNode | null): void;
  rendered(): Rendered | undefined;
  layer: HTMLElement;
  views: readonly ViewDef[];
  title(view: L.ViewId): string;
  /** A New tab in `pane`, in front. */
  add(pane: L.PaneNode): void;
  /** A new tab of view `kind` in `pane`, in front. */
  open(pane: L.PaneNode, kind: string): void;
  close(view: L.ViewId): void;
  focus(view: L.ViewId): void;
  reset(): void;
  /** On youtube.com: what the search panel offers as you type (and so it searches YouTube). */
  suggest?(changed: () => void): SuggestSource;
};
export type ControllerKeys = WmKeys & {
  /** Every view a new tab could be, and whether it is open (New tab page and tab search). */
  choices(): Choice[];
  menu(pane: L.PaneNode, button: HTMLElement): void;
  /** The search panel over the current tile, or hanging under `from` (the top bar's button). */
  find(from?: HTMLElement): void;
  /** Marks the current tile (`.pane.cur`, the one the keys act on); after each render. */
  mark(): void;
  /** What the pane's bar offers (`render.ts`): maximize, collapse, and their toggles. */
  tile(pane: L.PaneNode): { max: boolean; fold: boolean; toggleMax(): void; toggleFold(): void };
};

export function createControllerKeys(d: KeyDeps): ControllerKeys {
  const choices = (): Choice[] => {
    const open = new Set(L.views(d.root()).map(kindOf));
    const choice = (v: ViewDef): Choice => ({
      kind: v.id,
      title: v.title,
      hint: v.hint,
      native: !v.mount,
      open: open.has(v.id),
    });
    return d.views.filter((v) => !v.byAddress).map(choice);
  };
  const bySlot = (el: Element): L.ViewId | undefined => {
    const slot = el.closest('[ytenrich-slot]');
    const name = slot?.getAttribute('ytenrich-slot');
    const part = slot?.getAttribute('ytenrich-part') ?? undefined;
    return d.views.find((v) => v.slot === name && (!v.part || v.part === part))?.id;
  };
  // Under the tab row, or under the … button of a column of tabs (whose bottom is the tile's).
  const anchor = (p: L.PaneNode): HTMLElement =>
    d
      .rendered()
      ?.panes.get(p.id)
      ?.querySelector<HTMLElement>(p.vtabs ? '.head > .icon' : '.bar') ??
    d.rendered()?.panes.get(p.id) ??
    d.layer;
  const search = (p: L.PaneNode, from?: HTMLElement): void =>
    openTabSearch(
      d.layer,
      {
        anchor: () => from ?? anchor(p),
        tabs: () =>
          L.panes(d.root()).flatMap((x) =>
            x.tabs.map((tab) => ({ tab, title: d.title(tab), elsewhere: x.id !== p.id })),
          ),
        choices,
        show: (tab) => {
          d.set(T.show(d.root(), tab));
          d.focus(tab);
        },
        open: (kind) => d.open(p, kind),
        ...(d.suggest && {
          search: (text: string, channel?: string) =>
            void (channel ? goChannel(channel) : goSearch(text)),
          suggest: d.suggest,
        }),
      },
      Boolean(from),
    );
  const keys = mountWmKeys({
    root: d.root,
    set: d.set,
    paneAt(target) {
      if (!(target instanceof Element)) return undefined;
      const own = target.closest<HTMLElement>('.pane[data-pane]')?.dataset.pane;
      if (own) return own;
      const view = bySlot(target);
      return view ? L.paneOfView(d.root(), view)?.id : undefined;
    },
    newTab: d.add,
    close: (view) => {
      keys.closing(view);
      d.close(view);
    },
    focus: d.focus,
    search,
    maximize: (p) => tile(p).toggleMax(),
    restore: () => (T.maximized(d.root()) ? (d.set(T.setMax(d.root(), undefined)), true) : false),
    moved: () => mark(),
  });
  function mark(): void {
    const id = keys.current()?.id;
    for (const [pane, el] of d.rendered()?.panes ?? []) el.classList.toggle('cur', pane === id);
  }
  function tile(p: L.PaneNode): ReturnType<ControllerKeys['tile']> {
    const root = d.root();
    return {
      max: root.type === 'split' || p.max === true,
      fold: T.canFold(root, p.id),
      toggleMax: () => d.set(T.setMax(d.root(), p.max ? undefined : p.id)),
      toggleFold: () => d.set(T.setFold(d.root(), p.id, !p.fold)),
    };
  }
  /** The Keys tab in front: the open one wherever it is, else a new one in `p`. */
  function openKeys(p: L.PaneNode): void {
    const open = L.views(d.root()).find((tab) => kindOf(tab) === 'keys');
    if (!open) {
      d.open(p, 'keys');
      return;
    }
    d.set(T.show(d.root(), open));
    d.focus(open);
  }
  const offHistory = mountTabHistory(() => keys.current()?.active);
  const offNumbers = mountTabNumbers(keys.current, (tab) => {
    d.set(T.show(d.root(), tab));
    d.focus(tab);
  });
  return {
    ...keys,
    dispose() {
      keys.dispose();
      offHistory();
      offNumbers();
    },
    choices,
    mark,
    tile,
    find(from) {
      const p = keys.current() ?? L.panes(d.root())[0];
      if (p) search(p, from);
    },
    menu(p, button) {
      const splitTo = (zone: L.Zone) => () => d.set(L.moveView(d.root(), p.active, p.id, zone));
      const can = tile(p);
      openMenu(d.layer, button, [
        { label: 'New tab', key: 'Alt+Shift+N', run: () => d.add(p) },
        { label: 'Search tabs', key: 'Alt+Shift+O', run: () => search(p) },
        ...(can.max
          ? [
              {
                label: `${p.max ? 'Restore' : 'Maximize'} tile`,
                key: 'Alt+Shift+F',
                run: can.toggleMax,
              },
            ]
          : []),
        ...((can.fold && !p.max) || p.fold
          ? [{ label: p.fold ? 'Expand tile' : 'Collapse tile', run: can.toggleFold }]
          : []),
        {
          label: 'Vertical tabs',
          checked: p.vtabs === true,
          run: () => d.set(T.setVtabs(d.root(), p.id, !p.vtabs)),
        },
        { label: 'Split right', run: splitTo('right'), disabled: p.tabs.length < 2 },
        { label: 'Split down', run: splitTo('bottom'), disabled: p.tabs.length < 2 },
        { label: 'Reopen closed tab', key: 'Alt+Shift+T', run: () => keys.reopen() },
        {
          label: 'Close pane',
          run: () => {
            for (const tab of p.tabs) keys.closing(tab);
            d.set(L.closePane(d.root(), p.id));
          },
        },
        { label: 'Reset layout', run: d.reset },
        { label: 'Keys', run: () => openKeys(p) },
      ]);
    },
  };
}
