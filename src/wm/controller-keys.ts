// The controller's keys and tile menu, as lava89 has them: the Alt+Shift keys (wm-keys.ts), Back and Forward of the
// current tile's tab (tab-history.ts), tab search (tab-search.ts) over the current tile, and the tile menu.
import { kindOf, type ViewDef } from '../views/registry.ts';
import { searchYouTube } from '../youtube/masthead.ts';
import type { Choice } from './launcher.ts';
import * as L from './layout.ts';
import { openMenu } from './menus.ts';
import type { Rendered } from './render.ts';
import { mountTabHistory } from './tab-history.ts';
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
};
export type ControllerKeys = WmKeys & {
  /** Every view a new tab could be, and whether it is open (New tab page and tab search). */
  choices(): Choice[];
  menu(pane: L.PaneNode, button: HTMLElement): void;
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
    return d.views.filter((v) => v.id !== 'search').map(choice); // a search tab opens by searching
  };
  const bySlot = (el: Element): L.ViewId | undefined => {
    const slot = el.closest('[ytenrich-slot]');
    const name = slot?.getAttribute('ytenrich-slot');
    const part = slot?.getAttribute('ytenrich-part') ?? undefined;
    return d.views.find((v) => v.slot === name && (!v.part || v.part === part))?.id;
  };
  const anchor = (p: L.PaneNode): HTMLElement =>
    d.rendered()?.panes.get(p.id)?.querySelector<HTMLElement>('.strip') ??
    d.rendered()?.panes.get(p.id) ??
    d.layer;
  const search = (p: L.PaneNode): void =>
    openTabSearch(d.layer, {
      anchor: () => anchor(p),
      tabs: () =>
        L.panes(d.root()).flatMap((x) =>
          x.tabs.map((tab) => ({ tab, title: d.title(tab), elsewhere: x.id !== p.id })),
        ),
      choices,
      show: (tab) => {
        d.set(L.activate(d.root(), tab));
        d.focus(tab);
      },
      open: (kind) => d.open(p, kind),
      search: (text) => void searchYouTube(text),
    });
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
  });
  const offHistory = mountTabHistory(() => keys.current()?.active);
  return {
    ...keys,
    dispose() {
      keys.dispose();
      offHistory();
    },
    choices,
    menu(p, button) {
      const splitTo = (zone: L.Zone) => () => d.set(L.moveView(d.root(), p.active, p.id, zone));
      openMenu(d.layer, button, [
        { label: 'Search tabs  Alt+Shift+O', run: () => search(p) },
        { label: 'Split right', run: splitTo('right'), disabled: p.tabs.length < 2 },
        { label: 'Split down', run: splitTo('bottom'), disabled: p.tabs.length < 2 },
        { label: 'Reopen closed tab  Alt+Shift+T', run: () => keys.reopen() },
        {
          label: 'Close pane',
          run: () => {
            for (const tab of p.tabs) keys.closing(tab);
            d.set(L.closePane(d.root(), p.id));
          },
        },
        { label: 'Reset layout', run: d.reset },
      ]);
    },
  };
}
