// Native search is a separate page, even when a retained watch player still exists.
import { SEARCH_NATIVE_LIMIT, SEARCH_QUERY_LIMIT } from '../shared/search-protocol.ts';
import type { SearchHit } from '../shared/search-rank.ts';
import { ageOf, anchorsIn, extractItem, itemRootOf, viewsOf } from './extract.ts';
import { NAV_EVENT } from './route.ts';

/** The page manager and its search page (`activeSearchRoot`: one shown `ytd-search` among its children). */
const PAGE_MANAGER = 'ytd-page-manager';
const SEARCH_PAGE = 'ytd-search';
const LIST = 'ytd-section-list-renderer';
const CONTENTS = ':scope > #contents';
/** The filter chips and Filters, above the results column (measured live 2026-12-11: `#container > #header`). */
const HEADER = 'ytd-search-header-renderer';
const CHANNEL_CARDS = 'yt-official-card-view-model, ytd-channel-renderer';
const CHANNEL_LINK = 'a[href^="/@"], a[href^="/channel/"]';
const CHANNEL_NAME = 'ytd-channel-name #text, yt-dynamic-text-view-model';
/** youtube.css hides the native results (not the filter chips, not the loader) while ytenrich draws them. */
export const FOR_YOU = 'ytenrich-for-you';
/** On the results page while For you shows YouTube's filters (its chips and Filters button) above the cards. */
export const FILTERS = 'ytenrich-filters';
const ADS =
  'ytd-search-pyv-renderer, ytd-promoted-sparkles-web-renderer, ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer';
export type NativeSearchHit = {
  readonly hit: SearchHit;
  readonly el: Element;
  readonly href: string;
  readonly dismissed: boolean;
};
export type SearchPageQuery = { readonly query: string; readonly compose: boolean };

/** Extra URL parameters (including filter/sort) or opaque operators disable composition. */
export function searchPageQuery(url: string): SearchPageQuery | null {
  const u = new URL(url);
  if (
    u.pathname !== '/results' ||
    u.hostname !== 'www.youtube.com' ||
    u.searchParams.getAll('search_query').length !== 1
  )
    return null;
  const query = u.searchParams.get('search_query') ?? '';
  if (!query.trim() || query.length > SEARCH_QUERY_LIMIT) return null;
  const compose =
    [...u.searchParams.keys()].every((k) => k === 'search_query') &&
    !/(?:^|\s)[-+]|["“”]|\w+:|\b(?:OR|AND|NOT)\b/u.test(query);
  return { query, compose };
}

/** Only the unique active native page; never inspect retained watch/related or hidden prior pages. Read from the page
 * manager's own children (the pages): asked on every DOM tick, a whole-document query cost 160 ms of a 4.8 s scroll
 * of a long results page (49k elements, measured 2026-12-16). */
export function activeSearchRoot(doc: Document = document): Element | null {
  const manager = doc.querySelector(PAGE_MANAGER); // early in the document: the query stops there
  let found: Element | null = null;
  for (const el of manager?.children ?? []) {
    if (el.localName !== SEARCH_PAGE || el.hasAttribute('hidden')) continue;
    if (found) return null;
    found = el;
  }
  return found;
}

export function inActiveSearch(el: Element, url: string): boolean {
  return new URL(url).pathname === '/results' && Boolean(activeSearchRoot()?.contains(el));
}

/** DOM order, one entry per root (not per id). Unsupported results and ads stay untouched. */
export function searchHits(root: Element): NativeSearchHit[] | null {
  const out: NativeSearchHit[] = []; // bound: SEARCH_NATIVE_LIMIT
  const seen = new Set<Element>(); // bound: native roots visited in this scan
  for (const anchor of anchorsIn(root)) {
    const el = itemRootOf(anchor);
    if (!el || !root.contains(el) || seen.has(el) || el.closest(ADS)) continue;
    seen.add(el);
    const info = extractItem(el);
    if (!info) continue;
    if (out.length >= SEARCH_NATIVE_LIMIT) return null;
    const { id, kind, title, channel } = info;
    out.push({
      hit: { id, kind, title, channel },
      el,
      href: info.anchor.getAttribute('href') ?? '',
      dismissed: el.hasAttribute('ytenrich-dismissed'),
    });
  }
  return out;
}

/** Search snapshots must precede the new page's offer/seen batches. Never alter the native routing events. */
export function onSearchNavigation(start: () => void, finish: () => void): () => void {
  document.addEventListener('yt-navigate-start', start, true);
  document.addEventListener('yt-navigate-cache', start, true);
  window.addEventListener('popstate', start, true);
  document.addEventListener(NAV_EVENT, finish);
  return () => {
    document.removeEventListener('yt-navigate-start', start, true);
    document.removeEventListener('yt-navigate-cache', start, true);
    window.removeEventListener('popstate', start, true);
    document.removeEventListener(NAV_EVENT, finish);
  };
}

/** Where ytenrich's results go: in the results column, after the filter chips and before YouTube's own list, so
 * YouTube's loader (the last item of that list) sits right below them and the next page loads as they end. `top`
 * (YouTube's order, only the search tab's field to show): above the chips, so the query reads first, as in For you. */
export function searchSlot(
  root: Element,
  top = false,
): { parent: Element; before: Element } | null {
  const chips = top ? root.querySelector(HEADER) : null;
  if (chips?.parentElement) return { parent: chips.parentElement, before: chips };
  const list = root.querySelector(LIST);
  const before = list?.querySelector(CONTENTS);
  return list && before ? { parent: list, before } : null;
}

/** The upload-age and view-count texts of a result, read when drawn (they render late). */
export const hitLine = (el: Element): { age: string; views: string } => ({
  age: ageOf(el),
  views: viewsOf(el),
});

export type SearchChannel = {
  readonly name: string;
  readonly href: string;
  readonly anchor: HTMLAnchorElement;
};
/** Channel results (a query naming a channel): at most a few per page. */
export function searchChannels(root: Element): SearchChannel[] {
  const out: SearchChannel[] = []; // bound: the channel cards of one results page
  const hrefs = new Set<string>(); // bound: out
  for (const card of root.querySelectorAll(CHANNEL_CARDS)) {
    const anchor = card.querySelector<HTMLAnchorElement>(CHANNEL_LINK);
    const href = anchor?.getAttribute('href') ?? '';
    const name =
      [...card.querySelectorAll(CHANNEL_NAME)]
        .map((e) => (e.textContent ?? '').trim())
        .find(Boolean) ?? href.replace(/^\/(@?)/, '$1');
    if (!anchor || !name || hrefs.has(href) || card.closest(ADS)) continue;
    hrefs.add(href);
    out.push({ name, href, anchor });
  }
  return out;
}

/** What was searched for, on YouTube's results page; '' anywhere else. */
export const searchQuery = (): string =>
  location.pathname === '/results'
    ? (new URLSearchParams(location.search).get('search_query') ?? '').trim()
    : '';

/** A YouTube filter narrows these results (the `sp` parameter its chips and Filters panel set). */
export const filtered = (): boolean =>
  location.pathname === '/results' && new URLSearchParams(location.search).has('sp');
