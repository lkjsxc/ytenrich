import type { SearchReply, SearchRequest } from '../shared/search-protocol.ts';
import type { SearchRanking } from '../shared/search-rank.ts';
import type { Settings } from '../shared/settings.ts';
import { type NativeSearchHit, type SearchPageQuery, searchPageQuery } from '../youtube/search.ts';
import type { Page } from './route-signal.ts';

export type SearchFrame = {
  readonly root: Element;
  readonly nav: number;
  readonly revision: number;
  readonly ranking: SearchRanking;
  /** One element per ranking.native entry, in native order, including repeated ids. */
  readonly native: readonly NativeSearchHit[];
};
export type Render = ((frame: SearchFrame | null) => void) & {
  /** Draws the last results of `query` until the first frame of this visit. False: none kept, or no place yet. */
  hold?: (root: Element, query: string) => boolean;
  dispose?: () => void;
};

export const sameHits = (a: readonly NativeSearchHit[], b: readonly NativeSearchHit[]): boolean =>
  a.length === b.length &&
  a.every((h, i) => {
    const n = b[i]!;
    return (
      h.el === n.el &&
      h.href === n.href &&
      h.dismissed === n.dismissed &&
      h.hit.id === n.hit.id &&
      h.hit.kind === n.hit.kind &&
      h.hit.title === n.hit.title &&
      h.hit.channel === n.hit.channel
    );
  });

export function sameReply(r: SearchReply, q: SearchRequest): boolean {
  return r.nav === q.nav && r.query === q.query && r.revision === q.revision && r.asOf === q.asOf;
}

/** Validate the reply against the exact DOM order; results marked Not interested on the page leave the order. */
export function searchFrame(
  root: Element,
  native: readonly NativeSearchHit[],
  ranking: SearchRanking,
  identity: Pick<SearchRequest, 'nav' | 'revision'>,
): SearchFrame | null {
  if (
    ranking.native.length !== native.length ||
    ranking.native.some((r, i) => r.nativeIndex !== i || r.hit.id !== native[i]?.hit.id) ||
    ranking.order.some((i) => !native[i])
  )
    return null;
  const order = ranking.order.filter((i) => !native[i]!.dismissed);
  return {
    root,
    nav: identity.nav,
    revision: identity.revision,
    native,
    ranking: { native: ranking.native, order },
  };
}

/** A lost IPC reply cannot hold the next search hostage. No polling or automatic retries. */
export async function searchDeadline<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Error('searchRank timed out')), 5000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** The search ytenrich ranks on `page`; null for other pages and while the address is already another page's. */
export function rankedQuery(page: Page): SearchPageQuery | null {
  if (page.kind !== 'search' || page.url !== location.href) return null;
  const query = searchPageQuery(page.url);
  return query?.compose ? query : null; // a sort, filter or operator is its own order
}

/** What on the results page can change the hits. */
export const RESULT_CHANGES: MutationObserverInit = {
  subtree: true,
  childList: true,
  characterData: true,
  attributes: true,
  attributeFilter: ['href', 'title', 'hidden', 'ytenrich-dismissed'],
};

export const otherRanking = (a: Settings, b: Settings): boolean =>
  a.statsEnabled !== b.statsEnabled ||
  a.hideMode !== b.hideMode ||
  a.hideThreshold !== b.hideThreshold;
