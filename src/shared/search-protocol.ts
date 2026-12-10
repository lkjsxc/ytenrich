import type { SearchHit, SearchRanking } from './search-rank.ts';

export const SEARCH_NATIVE_LIMIT = 3000;
export const SEARCH_SCAN_LIMIT = 4000;
export const SEARCH_QUERY_LIMIT = 1024;

export type SearchRequest = {
  readonly nav: number;
  readonly query: string;
  readonly revision: number;
  readonly asOf: number;
  readonly native: readonly SearchHit[];
};
export type SearchReply = Pick<SearchRequest, 'nav' | 'query' | 'revision' | 'asOf'> & {
  readonly ranking: SearchRanking;
};

export function searchReply(q: SearchRequest, ranking: SearchRanking): SearchReply {
  const { nav, query, revision, asOf } = q;
  return { nav, query, revision, asOf, ranking };
}

/** One storage key per open search tab, its last results (`views/search-store.ts`); Clear statistics removes them. */
export const RESULTS_PREFIX = 'results:';

export async function clearSearchResults(): Promise<void> {
  const all = await chrome.storage.local.get(null);
  await chrome.storage.local.remove([
    ...Object.keys(all).filter((k) => k.startsWith(RESULTS_PREFIX)),
    SEARCHES_KEY,
  ]);
}

/** The searches made on this device, newest first (`views/search-recent.ts`); Clear statistics removes them. */
export const SEARCHES_KEY = 'searches';
