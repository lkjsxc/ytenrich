// Search ranking lifecycle. Presentation follows Claude’s design and never moves native results.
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
import { createSearchPicksRenderer } from '../search-picks-render.ts';
import {
  type Render,
  sameHits,
  sameReply,
  searchDeadline,
  searchPicksFrame,
} from '../search-results.ts';

export type { SearchPicksFrame } from '../search-results.ts';

type SearchRuntime = Pick<Runtime, 'page' | 'settings' | 'scanner' | 'call' | 'log'>;
export function startSearchPicks(
  rt: SearchRuntime,
  render: Render = createSearchPicksRenderer(),
): () => void {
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
      render(null);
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
      !settings.searchPicks ||
      page.kind !== 'search' ||
      page.url !== location.href
    )
      return null;
    return searchPageQuery(page.url);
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
      const continuation = next.length > hits.length && sameHits(hits, next.slice(0, hits.length));
      hits = next;
      invalidate(continuation);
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
      allowLocal: false,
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
        const nextFrame = searchPicksFrame(sentRoot, sentHits, reply.ranking, query.compose, req);
        if (!nextFrame) return clear();
        published = true;
        render(nextFrame);
      })
      .catch((e: unknown) => {
        if (!disposed && revision === req.revision) {
          clear();
          rt.log.write('warn', 'search-picks', String(e));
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
  const changed = (): void => (invalidate(), schedule());
  d.add(onSearchChanged(changed));
  d.add(
    rt.settings.subscribe((next) => {
      const changed =
        next.statsEnabled !== settings.statsEnabled ||
        next.searchPicks !== settings.searchPicks ||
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
  };
}
export const searchPicks: Feature = { id: 'search-picks', start: startSearchPicks };
