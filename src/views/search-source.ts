// What a search field can offer while you type, without the drawing: the searches made here, the channels you open
// and YouTube's own suggestions (`search-suggest.ts` orders them). Shared by a search tab's field (`search-list.ts`)
// and the top bar's search (`wm/find.ts`). YouTube is asked after a pause in typing, and its answers are kept.
import { forgetSearch, forgetSearches, loadSearches, onSearches } from '../shared/search-recent.ts';
import { youtubeSuggestions } from '../youtube/suggest.ts';
import type { ViewEnv } from './registry.ts';
import { type ChannelName, type Suggestion, suggestions } from './search-suggest.ts';

const WAIT_MS = 120; // typing pauses this long before YouTube is asked
const CHANNELS = 200; // channels of the record matched against what is typed
const CACHE = 40; // YouTube's answers kept for this field (Backspace asks nothing again)

export type SuggestEnv = Pick<ViewEnv, 'call' | 'settings' | 'scanner'>;
export type SuggestSource = {
  /** The rows for the field's text now (empty: the recent searches). */
  rows(typed: string): Suggestion[];
  /** The field's text changed: YouTube is asked for it after a pause. */
  typed(text: string): void;
  /** The channels you open change as you watch: read them again (on focus). */
  reload(): void;
  /** Why an empty field lists nothing, else "". */
  note(): string;
  forget(text: string): void;
  clear(): void;
  dispose(): void;
};

/** `changed` runs whenever the rows may differ (an answer, the record, the recent searches). */
export function createSuggestSource(env: SuggestEnv, changed: () => void): SuggestSource {
  let recent: string[] = [];
  let channels: ChannelName[] = [];
  let youtube: string[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ask: AbortController | undefined;
  let last = '';
  const answers = new Map<string, string[]>(); // bound: CACHE
  const reload = (): void =>
    void env
      .call('channels', { sort: 'opened', limit: CHANNELS })
      .then((all) => {
        channels = all.filter((c) => c.opened > 0).map((c) => ({ name: c.name, id: c.id }));
        changed();
      })
      .catch(() => undefined);
  void loadSearches().then((l) => ((recent = l), changed()));
  reload();
  const offs = [onSearches((l) => ((recent = l), changed())), env.settings.subscribe(changed)];
  return {
    rows(typed) {
      const empty = !typed.trim();
      return suggestions(typed, recent, channels, empty ? [] : youtube);
    },
    typed(value) {
      const text = value.trim();
      if (text === last) return;
      last = text;
      clearTimeout(timer);
      ask?.abort();
      const known = answers.get(text);
      youtube = known ?? (text ? youtube : []);
      // The Firefox build declares no data collection (manifest.ts), and typed text sent to a server is search terms
      // in Mozilla's categories: there the list holds only what is on this device.
      if (!text || known || !env.scanner || __FIREFOX__) return;
      timer = setTimeout(() => {
        const mine = (ask = new AbortController());
        void youtubeSuggestions(text, mine.signal).then((found) => {
          if (mine.signal.aborted) return;
          if (answers.size >= CACHE) answers.delete(answers.keys().next().value ?? '');
          answers.set(text, found);
          if (last === text) (youtube = found), changed();
        });
      }, WAIT_MS);
    },
    reload,
    // Recent searches need the record (Settings → Stats: Enable stats).
    note: () =>
      !env.settings.get().statsEnabled
        ? 'Recent searches are kept while stats are on.'
        : recent.length
          ? ''
          : 'Your searches show here.',
    forget: (text) => void forgetSearch(text),
    clear: () => void forgetSearches(),
    dispose() {
      clearTimeout(timer);
      ask?.abort();
      for (const off of offs) off();
    },
  };
}
