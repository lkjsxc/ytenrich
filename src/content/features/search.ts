// Search lifecycle: the active results page, its native hits in DOM order, and their For you ranking for the
// renderer (`search-render.ts`). Filtered searches and disabled stats leave YouTube's page as it is.
import { onSearchChanged } from '../../shared/protocol.ts';
import type { SearchRequest } from '../../shared/search-protocol.ts';
import { createDisposables } from '../../shared/signal.ts';
import {
  activeSearchRoot,
  type NativeSearchHit,
  onSearchNavigation,
  searchHits,
  searchPageQuery,
} from '../../youtube/search.ts';
import type { Feature } from '../features.ts';
import type { Runtime } from '../runtime.ts';
import { createSearchRenderer } from '../search-render.ts';
import {
  type Render,
  sameHits,
  sameReply,
  searchDeadline,
  searchFrame,
} from '../search-results.ts';

type SearchRuntime = Pick<Runtime, 'page' | 'settings' | 'scanner' | 'call' | 'log'>;
export function startSearch(rt: SearchRuntime, render?: Render): () => void {
  const draw = render ?? createSearchRenderer(rt);
  const d = createDisposables();
  let root: Element | null = null;
  let hits: NativeSearchHit[] = []; // bound: SEARCH_NATIVE_LIMIT
  let revision = 0;
  let nav = rt.page.get().nav;
  let asOf = Math.floor(performance.timeOrigin);
  let navigating = false;
  let started = asOf;
  let frame = 0;
  let inFlight = false;
  let dirty = false;
  let disposed = false;
  let published = false;
  let settings = rt.settings.get();
  const clear = (): void => {
    if (published) {
      published = false;
      draw(null);
    }
  };
  const invalidate = (keep = false): void => {
    revision++;
    dirty = true;
    if (!keep) clear();
  };
  const current = () => {
    const page = rt.page.get();
    if (
      navigating ||
      !settings.statsEnabled ||
      page.kind !== 'search' ||
      page.url !== location.href
    )
      return null;
    const query = searchPageQuery(page.url);
    return query?.compose ? query : null; // a sort, filter or operator is its own order
  };
  const schedule = (): void => {
    if (!disposed && !frame) frame = requestAnimationFrame(refresh);
  };
  const mo = new MutationObserver(schedule);
  const setRoot = (next: Element | null): void => {
    if (root === next) return;
    mo.disconnect();
    root = next;
    hits = [];
    invalidate();
    if (root)
      mo.observe(root, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['href', 'title', 'hidden', 'ytenrich-dismissed'],
      });
  };
  function refresh(): void {
    frame = 0;
    const query = current();
    const nextRoot = query ? activeSearchRoot() : null;
    setRoot(nextRoot);
    if (!query || !root) return;
    const next = searchHits(root);
    if (!next) {
      if (hits.length || published) {
        hits = [];
        invalidate();
      }
      return;
    }
    if (!sameHits(hits, next)) {
      // The list on screen stays until the next order: YouTube fills in and rewrites tiles as it loads pages.
      hits = next;
      invalidate(true);
    }
    if (!dirty || inFlight) return;
    dirty = false;
    inFlight = true;
    const req: SearchRequest = {
      nav,
      query: query.query,
      revision,
      asOf,
      native: hits.map((h) => h.hit),
    };
    const sentRoot = root;
    const sentHits = hits;
    void searchDeadline(rt.call('searchRank', req))
      .then((reply) => {
        if (
          disposed ||
          revision !== req.revision ||
          current()?.query !== req.query ||
          rt.page.get().nav !== req.nav ||
          root !== sentRoot ||
          activeSearchRoot() !== sentRoot
        )
          return;
        if (!sameReply(reply, req)) return clear();
        const live = searchHits(sentRoot);
        if (!live || !sameHits(sentHits, live)) {
          schedule();
          return;
        }
        const frame = searchFrame(sentRoot, sentHits, reply.ranking, req);
        if (!frame) return clear();
        published = true;
        draw(frame);
      })
      .catch((e: unknown) => {
        if (!disposed && revision === req.revision) {
          clear();
          rt.log.write('warn', 'search', String(e));
        }
      })
      .finally(() => {
        inFlight = false;
        if (dirty && !disposed) schedule();
      });
  }
  const start = (): void => {
    if (!navigating) started = Date.now();
    navigating = true;
    setRoot(null);
    invalidate();
  };
  const finish = (): void => {
    const page = rt.page.get();
    if (!navigating && nav === page.nav) return;
    // Without a start, retain the older, conservative cutoff.
    if (navigating) asOf = started;
    navigating = false;
    nav = page.nav;
    setRoot(null);
    invalidate();
    schedule();
  };
  d.add(onSearchNavigation(start, finish));
  d.add(rt.page.subscribe(finish));
  d.add(
    rt.scanner.onTick(() => {
      if (root !== (current() ? activeSearchRoot() : null)) schedule();
    }),
  );
  const changed = (): void => (invalidate(true), schedule()); // the list on screen stays until the new order
  d.add(onSearchChanged(changed));
  d.add(
    rt.settings.subscribe((next) => {
      const changed =
        next.statsEnabled !== settings.statsEnabled ||
        next.hideMode !== settings.hideMode ||
        next.hideThreshold !== settings.hideThreshold;
      settings = next;
      if (changed) invalidate(), schedule();
    }),
  );
  changed();
  return () => {
    disposed = true;
    d.dispose();
    mo.disconnect();
    cancelAnimationFrame(frame);
    clear();
    if (!render) draw.dispose?.();
  };
}
export const search: Feature = { id: 'search', start: startSearch };
