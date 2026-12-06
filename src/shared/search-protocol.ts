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
  readonly allowLocal: boolean;
};
export type SearchReply = Pick<SearchRequest, 'nav' | 'query' | 'revision' | 'asOf'> & {
  readonly ranking: SearchRanking;
};

export function searchReply(q: SearchRequest, ranking: SearchRanking): SearchReply {
  const { nav, query, revision, asOf } = q;
  return { nav, query, revision, asOf, ranking };
}
