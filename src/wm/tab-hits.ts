// What the search panel (`tab-search.ts`) lists for the typed text, pure: tabs, views and, on youtube.com, searches.
import type { SuggestSource } from '../views/search-source.ts';
import type { Suggestion } from '../views/search-suggest.ts';
import type { Choice } from './launcher.ts';
import { tabQuery } from './routes.ts';

export type TabFinder = {
  /** What the panel hangs under: the top bar's button (right edges together), else the tile's bar. */
  anchor(): HTMLElement;
  /** Every open tab of the workspace with its title, in tile order. */
  tabs(): readonly { tab: string; title: string; elsewhere?: boolean }[];
  choices(): readonly Choice[];
  show(tab: string): void;
  /** A new tab of this view in the current tile, in front. */
  open(kind: string): void;
  /** YouTube's results for the text, or with `channel` that channel's page (absent where there is nothing to search,
   * YouTube Music). */
  search?(text: string, channel?: string): void;
  /** The recent searches, channels and suggestions for a field, made when the panel opens and dropped when it closes. */
  suggest?(changed: () => void): SuggestSource;
};
export type HitKind = 'search' | Suggestion['from'] | 'tab' | 'view';
export type Hit = {
  title: string;
  hint: string;
  kind: HitKind;
  go(): void;
  /** A recent search: forgets it. */
  forget?(): void;
};

const RECENT = 8; // recent searches on an empty field, before the tabs

/** Every word typed occurs in the text. */
export const matchesWords = (search: string, typed: string): boolean =>
  typed
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => search.toLowerCase().includes(w));

/** Named exactly, then starting so, then anything else. */
const titleRank = (title: string, typed: string): number => {
  const a = title.toLowerCase();
  const b = typed.trim().toLowerCase();
  return b && a === b ? 2 : b && a.startsWith(b) ? 1 : 0;
};

/** What the typed text finds, in the order above (`found`: the suggestion rows for it). Exported for tests. */
export function tabHits(
  api: Omit<TabFinder, 'anchor' | 'suggest'>,
  typed: string,
  found: readonly Suggestion[] = [],
  source?: Pick<SuggestSource, 'forget'>,
): Hit[] {
  const text = typed.trim();
  const tabs = api
    .tabs()
    .filter(({ tab, title }) => matchesWords(`${title} ${tab}`, text))
    .map(
      ({ tab, title, elsewhere }): Hit => ({
        title,
        hint: elsewhere ? 'other tile' : '',
        kind: 'tab',
        go: () => api.show(tab),
      }),
    );
  const views = api
    .choices()
    .filter((c) => (text ? true : !c.open) && matchesWords(`${c.title} ${c.hint}`, text))
    .sort((a, b) => titleRank(b.title, text) - titleRank(a.title, text))
    .map((c): Hit => ({ title: c.title, hint: c.hint, kind: 'view', go: () => api.open(c.kind) }));
  const search = api.search;
  if (!search) return [...tabs, ...views];
  const fold = (s: string): string => s.normalize('NFKC').toLowerCase().trim();
  const rows = found
    .filter((s) => !text || s.from === 'channel' || fold(s.text) !== fold(text))
    .slice(0, text ? undefined : RECENT)
    .map(
      (s): Hit => ({
        title: s.text,
        hint: s.from === 'channel' ? (s.channel ? 'Go to channel' : 'Channel') : '',
        kind: s.from,
        go: () => search(s.text, s.channel),
        ...(s.from === 'recent' && source ? { forget: () => source.forget(s.text) } : {}),
      }),
    );
  if (!text) return [...rows, ...tabs, ...views];
  // The search tab of these very words is what the search row brings forward (it reuses the tab, at its results).
  const same = new Set(
    api
      .tabs()
      .filter(({ tab }) => fold(tabQuery(tab)) === fold(text))
      .map((t) => t.title),
  );
  const named = (hit: Hit): boolean => titleRank(hit.title, text) === 2;
  const other = (x: Hit): boolean => !(x.kind === 'tab' && same.has(x.title));
  const first: Hit = {
    title: text,
    hint: 'Search YouTube',
    kind: 'search',
    go: () => search(text),
  };
  const rest = [...tabs, ...views].filter(other);
  return [...rest.filter(named), first, ...rows, ...rest.filter((x) => !named(x))];
}
