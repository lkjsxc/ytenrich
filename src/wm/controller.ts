// WM controller for a layout family: state, persistence, own views and native projection.
import type { Runtime } from '../content/runtime.ts';
import type { WmFamily } from '../shared/types.ts';
import { kindOf, viewOf, viewsOf } from '../views/registry.ts';
import { createSuggestSource } from '../views/search-source.ts';
import { SITE } from '../youtube/site.ts';
import { chromeInsets, resetPageScroll } from '../youtube/slots.ts';
import { createControllerKeys } from './controller-keys.ts';
import { createHost } from './host.ts';
import { NEW_TAB } from './launcher.ts';
import * as L from './layout.ts';
import { parseLayout } from './layout-parse.ts';
import * as T from './layout-tile.ts';
import { nativeActions } from './native-actions.ts';
import { createOptional, INTRODUCED_KEY, moveDrawn, resizeDrawn } from './optional.ts';
import { createOwnViews, knownTabs } from './own-views.ts';
import { presetOf } from './presets.ts';
import type { Projector } from './projector.ts';
import { type Rendered, renderLayout, retitleTab } from './render.ts';
import { startResize } from './resize.ts';
import { createRouteNav, markPlayer, slotEntries } from './route-nav.ts';
import { tabQuery } from './routes.ts';
import type { Space } from './spaces.ts';
import { revealActive } from './strip.ts';
import { startTabDrag } from './tab-drag.ts';
import type { Wm } from './wm.ts';

/** The shared projector lets the next workspace take over native elements without releasing them for a frame. */
export function createWmController(
  rt: Runtime,
  family: WmFamily,
  at: Space,
  projector: Projector,
): Wm {
  const preset = (): L.LayoutNode => presetOf(family, at.index);
  const VIEWS = viewsOf(family);
  const host = createHost();
  const kinds = new Set(VIEWS.map((v) => v.id));
  const known = knownTabs(kinds);
  const load = (value: unknown): L.LayoutNode | null => {
    const saved = value === undefined ? preset() : parseLayout(value);
    return saved && L.retainViews(saved, known);
  };
  const nav = family === 'watch' ? createRouteNav(rt) : undefined;
  const routed = (node: L.LayoutNode): L.LayoutNode => nav?.layout(node) ?? node;
  let root: L.LayoutNode = routed(load(at.stored) ?? preset());
  let shown = root; // `root` without the optional tabs that have nothing to show now
  let rendered: Rendered | undefined;
  let pageAt: string | undefined; // the tab holding the page in the last render
  let disposed = false;

  const set = (next: L.LayoutNode | null, save = true): void => {
    const has = (node: L.LayoutNode | null): boolean =>
      Boolean(node && L.paneOfView(node, 'player'));
    const closing = nav && has(root) && !has(next);
    root = next && save ? T.follow(root, next) : (next ?? preset()); // a local edit moves the maximize
    if (save) at.save(root);
    if (closing) rt.playback.close();
    render();
  };

  /** `view` in front, as a click on its tab. */
  const show = (view: string): void => {
    const back = view === 'player' && rt.playback.held.get(); // from Home, which left the page as it is
    set(T.show(root, view));
    nav?.go(view, back);
  };
  /** The New tab page `tab` becomes `kind`: a native view moves here, an own view opens (again). */
  const launcher = (tab: string) => ({
    choices: () => keys.choices(),
    pick(kind: string) {
      const native = !viewOf(kind)?.mount;
      const base = native ? (L.removeView(root, kind) ?? root) : root;
      set(L.replaceView(base, tab, native ? kind : own.fresh(kind, new Set(L.views(root)))));
    },
    close: () => set(L.removeView(root, tab)),
  });
  const retitle = (tab: string, title: string): void => retitleTab(rendered?.el, shown, tab, title);
  const own = createOwnViews(rt, family, launcher, retitle);
  const title = (view: string): string => tabQuery(view) || own.title(view);
  const ctx = {
    title,
    pageHost: () => nav?.pageHost(),
    isNative: (v: string) => Boolean(viewOf(v)?.slot) || v === nav?.pageHost(), // a live search
    onTabDown(view: string, e: PointerEvent, tab: HTMLElement) {
      startTabDrag(e, tab, ctx.title(view), {
        panes: rendered?.panes ?? new Map(),
        layer: host.layer,
        onClick: () => (show(view), own.focus(view)),
        onDrop: (paneId, zone, index) => set(moveDrawn(root, shown, view, paneId, zone, index)),
      });
    },
    onClose: (view: string) => (keys.closing(view), set(L.removeView(root, view))),
    onPaneMenu: (p: L.PaneNode, button: HTMLElement) => keys.menu(p, button),
    tile: (p: L.PaneNode) => keys.tile(p),
    onAdd(p: L.PaneNode) {
      const tab =
        p.tabs.find((t) => kindOf(t) === NEW_TAB) ?? own.fresh(NEW_TAB, new Set(L.views(root)));
      set(p.tabs.includes(tab) ? L.activate(root, tab) : L.addView(root, p.id, tab, 'center'));
      own.focus(tab);
    },
    onHandleDown(s: L.SplitNode, index: number, e: PointerEvent, cells: HTMLElement[]) {
      startResize(e, s.dir, index, cells, (a, b) => set(resizeDrawn(root, s, index, a, b)));
    },
  };
  const keys = createControllerKeys({
    root: () => root,
    shown: () => shown,
    set,
    show,
    rendered: () => rendered,
    layer: host.layer,
    views: VIEWS,
    title: (view) => ctx.title(view),
    add: (p) => ctx.onAdd(p),
    open(p, kind) {
      const tab = own.fresh(NEW_TAB, new Set(L.views(root)));
      set(L.addView(root, p.id, tab, 'center'));
      launcher(tab).pick(kind);
    },
    close: (view) => set(L.removeView(root, view)),
    focus: (view) => own.focus(view),
    reset: () => set(routed(preset())),
    ...(SITE === 'youtube' && {
      suggest: (changed: () => void) => createSuggestSource(rt, changed),
    }),
  });

  const playing = (): void =>
    markPlayer(rendered?.el, root, rt.playback, rt.page.get().kind === 'watch');

  function render(): void {
    if (disposed) return;
    host.inset(chromeInsets()); // YouTube Music's player bar comes and goes with its optional views
    shown = optional.visible(root);
    if (nav) nav.tell(shown);
    else rt.playback.allow(false);
    rendered = renderLayout(T.drawn(shown), ctx); // tiles behind a maximized one wait as tabs behind do
    host.root.replaceChildren(rendered.el);
    rendered.el.querySelectorAll<HTMLElement>('.strip').forEach(revealActive);
    keys.mark();
    playing();
    pageAt = nav ? nav.pageHost() : 'page';
    for (const [view, body] of rendered.bodies) {
      const el = own.el(view);
      if (el) body.append(el), (el.hidden = view === pageAt);
    }
    const open = new Set(L.views(root));
    own.sync(open);
    projector.sync(slotEntries(VIEWS, new Set(L.views(shown)), rendered.bodies, pageAt));
  }

  const optional = createOptional(VIEWS, () => render(), rt.scanner.onTick);
  const offStore = at.watch((value) => {
    let next = load(value);
    if (!next || disposed) return;
    // Keep the live page projected when the incoming layout drops its tab.
    if (pageAt && rendered?.bodies.has(pageAt) && !L.paneOfView(next, pageAt)) next = routed(next);
    if (JSON.stringify(next) !== JSON.stringify(root)) set(next, false);
  });
  const offNative = nativeActions(() => root, set, kinds);
  const offPick = nav?.picks(host.root, () => root, show) ?? (() => undefined);
  const offLook = (host.look(rt.settings.get()), rt.settings.subscribe(host.look));
  render();
  projector.refresh();
  void chrome.storage.local.get(INTRODUCED_KEY).then((s) => {
    const next = optional.introduce(root, s[INTRODUCED_KEY]);
    if (next !== root) set(next);
  });

  let navs = rt.page.get().nav;
  const offPage = rt.page.subscribe((p) => {
    if (p.nav === navs) return;
    navs = p.nav;
    if (resetPageScroll() && L.behind(root, 'page')) return set(L.activate(root, 'page')); // Music
    const next = routed(root); // the page may also move to a tab shown already
    if (next !== root || (nav && nav.pageHost() !== pageAt)) set(next, next !== root);
  });

  return {
    family,
    refresh() {
      host.inset(chromeInsets());
      playing();
      projector.refresh();
    },
    find: (from) => keys.find(from),
    newTab: () => ctx.onAdd(keys.current() ?? L.panes(root)[0]!),
    home: () => Boolean(nav && (set(nav.home(root)), true)),
    dispose() {
      disposed = true;
      for (const off of [offStore, offNative, offPick, offLook, offPage, optional.dispose]) off();
      nav?.dispose();
      keys.dispose();
      own.dispose();
      host.dispose();
    },
  };
}
