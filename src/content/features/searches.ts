// Remembers each search made on youtube.com (the results page's query) for the search panel's recent searches, only while
// the record is on (`shared/search-recent.ts`).
import { rememberSearch } from '../../shared/search-recent.ts';
import { searchQuery } from '../../youtube/search.ts';
import type { Feature } from '../features.ts';

export const searches: Feature = {
  id: 'searches',
  start(rt) {
    const note = (): void => {
      const query = rt.page.get().kind === 'search' ? searchQuery() : '';
      if (query && rt.settings.get().statsEnabled) void rememberSearch(query);
    };
    note();
    return rt.page.subscribe(note);
  },
};
