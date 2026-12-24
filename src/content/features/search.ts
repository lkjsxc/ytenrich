// Search lifecycle: the active results page, its native hits in DOM order, and their For you ranking for the
// renderer (`search-render.ts`). Filtered searches and disabled stats leave YouTube's page as it is.
import { paced } from '../../shared/idle.ts';
import { onSearchChanged } from '../../shared/protocol.ts';
import type { SearchRequest } from '../../shared/search-protocol.ts';
import { createDisposables } from '../../shared/signal.ts';
import {
  activeSearchRoot,
  type NativeSearchHit,
  onSearchNavigation,
  searchHits,
} from '../../youtube/search.ts';
import type { Feature } from '../features.ts';
import type { Runtime } from '../runtime.ts';
import { createSearchRenderer } from '../search-render.ts';
import {
  otherRanking,
  RESULT_CHANGES,
  type Render,
  rankedQuery,
  sameHits,
  sameReply,
  searchDeadline,
  searchFrame,
} from '../search-results.ts';

type SearchRuntime = Pick<Runtime, 'page' | 'settings' | 'scanner' | 'call' | 'log'>;
const TRIES = 3; // rankings asked for before YouTube's own list shows instead
const LOST_MS = 3000; // a navigation that has not finished by then, on the same address, was given up
const REFRESH_GAP_MS = 250; // the least time between two reads of the results (`schedule`)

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
  let [inFlight, dirty, disposed, published] = [false, false, false, false];
  let held: Element | null = null; // the page drawn from its last results, before its first ranking
  let failed = 0;
  let settings = rt.settings.get();
  const clear = (): void => {
    if (published) (published = false), (held = null), draw(null);
  };
  const invalidate = (keep = false): void => {
    revision++;
    dirty = true;
    if (!keep) clear();
  };
  const current = () => {
    return navigating || !settings.statsEnabled ? null : rankedQuery(rt.page.get());
  };
  // A refresh reads every result, and YouTube changes them on almost every frame of a scroll (2026-12-16: 1.7 s of a
  // 4.8 s scroll went to that). Four a second at most, in idle time, is soon enough and leaves the frames alone.
  const refreshes = paced(() => refresh(), REFRESH_GAP_MS);
  const schedule = (): void => void (disposed || refreshes.schedule());
  const mo = new MutationObserver(schedule);
  const setRoot = (next: Element | null): void => {
    if (root === next) return;
    mo.disconnect();
    root = next;
    hits = [];
    invalidate(root !== null && root === held);
    if (root) mo.observe(root, RESULT_CHANGES);
  };
  function refresh(): void {
    const query = current();
    const nextRoot = query ? activeSearchRoot() : null;
    hold();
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
        if (!sameReply(reply, req)) throw Error('searchRank answered another request');
        const live = searchHits(sentRoot);
        if (!live || !sameHits(sentHits, live)) {
          schedule();
          return;
        }
        const frame = searchFrame(sentRoot, sentHits, reply.ranking, req);
        if (!frame) throw Error('searchRank does not match the page');
        published = true;
        held = null;
        failed = 0;
        draw(frame);
      })
      .catch((e: unknown) => {
        if (!disposed && revision === req.revision) {
          // Asked again, with what is on screen kept: nothing else would ask until YouTube changes the page.
          if (++failed < TRIES) dirty = true;
          else clear();
          rt.log.write('warn', 'search', String(e));
        }
      })
      .finally(() => {
        inFlight = false;
        if (dirty && !disposed) schedule();
      });
  }
  /** Back on a search: its last results at once, not YouTube's list until the new ranking (owner Post 376615). */
  function hold(over = false): boolean {
    const query = (published && !over) || failed >= TRIES ? null : current(); // given up: YouTube's list stays
    const at = query && activeSearchRoot();
    if (!at || !draw.hold?.(at, query.query)) return false;
    held = at;
    return (published = true);
  }
  /** The page is left or another one comes: what is drawn stays until `finish` knows which. */
  const leave = (): void => {
    mo.disconnect();
    root = null;
    hits = [];
    invalidate(true);
  };
  const start = (): void => {
    if (!navigating) started = Date.now();
    navigating = true;
    leave();
  };
  const finish = (): void => {
    const page = rt.page.get();
    if (!navigating && nav === page.nav) return;
    // Without a start, retain the older, conservative cutoff.
    if (navigating) asOf = started;
    navigating = false;
    nav = page.nav;
    failed = 0;
    leave();
    // Over what is drawn, not after removing it: a removed field loses its focus and the words being typed.
    if (!hold(true)) clear();
    schedule();
  };
  d.add(onSearchNavigation(start, finish));
  d.add(rt.page.subscribe(finish));
  d.add(
    rt.scanner.onTick(() => {
      const lost = navigating && Date.now() - started > LOST_MS;
      if (lost && rt.page.get().url === location.href) navigating = false;
      if (root !== (current() ? activeSearchRoot() : null)) schedule();
    }),
  );
  const changed = (): void => (invalidate(true), schedule()); // the list on screen stays until the new order
  d.add(onSearchChanged(changed));
  d.add(
    rt.settings.subscribe((next) => {
      const other = otherRanking(next, settings);
      settings = next;
      if (other) invalidate(), schedule();
    }),
  );
  changed();
  return () => {
    disposed = true;
    d.dispose();
    mo.disconnect();
    refreshes.cancel();
    clear();
    if (!render) draw.dispose?.();
  };
}
export const search: Feature = { id: 'search', start: startSearch };
