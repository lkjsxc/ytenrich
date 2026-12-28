// Hide (or dim) recommendations seen >= threshold times that were never opened.
import { toggleAttr } from '../../shared/dom.ts';
import { onSearchChanged } from '../../shared/protocol.ts';
import { createDisposables } from '../../shared/signal.ts';
import { anchorsIn, extractItem, itemRootOf } from '../../youtube/extract.ts';
import { activeSearchRoot, inActiveSearch } from '../../youtube/search.ts';
import type { Feature } from '../features.ts';
import type { RecoItem } from '../scanner.ts';

export const hideOverexposed: Feature = {
  id: 'hide',
  start(rt) {
    const d = createDisposables();
    let counted = new Set<string>(); // ids hidden in this navigation (bounded by its items)
    let searchRoot: Element | null = null;
    // Explicit search intent wins over automatic fatigue hiding. Do not clear the separate dismissal attribute.
    const syncSearchRoot = (): void => {
      const next = rt.page.get().kind === 'search' ? activeSearchRoot() : null;
      if (next === searchRoot) return;
      searchRoot = next;
      for (const el of next?.querySelectorAll('[ytenrich-hidden], [ytenrich-dim]') ?? []) {
        el.removeAttribute('ytenrich-hidden');
        el.removeAttribute('ytenrich-dim');
      }
    };
    const hits = (id: string, el: Element): boolean =>
      rt.settings.get().hideMode !== 'off' &&
      rt.suppressed.has(id) &&
      !inActiveSearch(el, rt.page.get().url);
    const mark = (el: Element, hit: boolean): void => {
      const mode = rt.settings.get().hideMode;
      toggleAttr(el, 'ytenrich-hidden', hit && mode === 'hide');
      toggleAttr(el, 'ytenrich-dim', hit && mode === 'dim');
    };
    // YouTube keeps a page's tiles for Back, and the scanner lists only what this navigation brought: marked tiles
    // are judged again in the document itself. `all` takes the unmarked ones too: kept tiles, and every tile of an id.
    const rejudge = (all = false): void => {
      const tiles = new Set(document.querySelectorAll('[ytenrich-hidden], [ytenrich-dim]'));
      if (all && rt.settings.get().hideMode !== 'off')
        for (const a of anchorsIn(document.documentElement)) {
          const el = itemRootOf(a);
          if (el) tiles.add(el);
        }
      for (const el of tiles) {
        const id = extractItem(el)?.id;
        mark(el, Boolean(id && hits(id, el)));
      }
    };
    d.add(
      rt.page.subscribe(() => {
        counted = new Set();
        searchRoot = null;
        syncSearchRoot();
        rejudge();
      }),
    );
    d.add(rt.scanner.onTick(syncSearchRoot));
    syncSearchRoot();
    const apply = (item: RecoItem): void => {
      const hit = hits(item.id, item.el);
      if (hit && rt.settings.get().hideMode === 'hide' && !counted.has(item.id)) {
        counted.add(item.id);
        rt.hidden.update((n) => n + 1);
      }
      mark(item.el, hit);
    };
    const applyAll = (): void => {
      for (const item of rt.scanner.pageItems().values()) apply(item);
      rejudge(true);
    };
    const refresh = (then: () => void): void => {
      rt.call('suppressed', null).then(
        (ids) => {
          rt.suppressed.clear();
          for (const id of ids) rt.suppressed.add(id);
          then();
        },
        (e: unknown) => rt.log.write('warn', 'hide', `load suppressed: ${String(e)}`),
      );
    };
    refresh(applyAll);
    let { hideThreshold, hideMode } = rt.settings.get();
    d.add(
      rt.settings.subscribe((s) => {
        // The background judges with the new settings a moment later; `off` there means nothing is suppressed.
        if (s.hideThreshold !== hideThreshold || s.hideMode !== hideMode)
          setTimeout(refresh, 300, applyAll);
        if (s.hideMode !== hideMode) applyAll();
        ({ hideThreshold, hideMode } = s);
      }),
    );
    // An open, a dismissal, a clear or a restore in any tab settles videos; nothing on screen is hidden by it.
    d.add(
      onSearchChanged(() => {
        if (rt.settings.get().hideMode !== 'off') refresh(rejudge);
      }),
    );
    d.add(rt.scanner.onItem(apply));
    return d.dispose;
  },
};
