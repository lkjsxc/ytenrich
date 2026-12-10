// The suggestion list under a search field: Search's own (`search-start.ts`, always shown) and a search tab's query
// field (`search-bar.ts`, a dropdown while typing). Empty field: the searches made here (each removable). Typed: the
// recent ones that match, the channels you open and YouTube's own suggestions (`search-suggest.ts`). The arrows
// choose a row, Enter searches it or the typed text.
import { h, replaceChildren } from '../shared/h.ts';
import { closeIcon } from '../shared/icons.ts';
import { forgetSearch, forgetSearches, loadSearches, onSearches } from '../shared/search-recent.ts';
import { youtubeSuggestions } from '../youtube/suggest.ts';
import type { ViewEnv } from './registry.ts';
import { type ChannelName, type Suggestion, suggestions } from './search-suggest.ts';

const WAIT_MS = 120; // typing pauses this long before YouTube is asked
const CHANNELS = 200; // channels of the record matched against what is typed
const CACHE = 40; // YouTube's answers kept for this field (Backspace asks nothing again)

type Env = Pick<ViewEnv, 'call' | 'settings' | 'scanner'>;
export type SuggestList = {
  /** The list, then (Search only) the quiet line under it. */
  readonly el: HTMLElement;
  /** Arrows, Enter and Escape in the field; true when the key was the list's. */
  key(ev: KeyboardEvent): boolean;
  /** The field's text changed. */
  typed(): void;
  /** The channels you open change as you watch: read them again (on focus). */
  reload(): void;
  dispose(): void;
};

/** `quiet`: say why the list is empty (Search); a dropdown just stays closed. */
export function createSuggestList(
  field: HTMLInputElement,
  env: Env,
  /** Searches `text`, or with `channel` (a channel row whose id the record has) opens that channel's page. */
  go: (text: string, channel?: string) => void,
  quiet: boolean,
): SuggestList {
  let recent: string[] = [];
  let channels: ChannelName[] = [];
  let youtube: string[] = [];
  let rows: Suggestion[] = [];
  let at = -1; // the row the arrows chose
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ask: AbortController | undefined;
  const answers = new Map<string, string[]>(); // bound: CACHE

  const list = h('div', { class: 'slist', role: 'listbox', 'aria-label': 'Suggestions' });
  const line = h('p', { class: 'sstate' });
  const el = h('div', { class: 'ssug' }, list, quiet ? line : null);
  // The arrows' row; the pointer only tints (CSS), so Enter never takes a row the mouse happens to rest on.
  const mark = (): void =>
    list.querySelectorAll('.srow').forEach((r, i) => {
      r.classList.toggle('at', i === at);
      r.setAttribute('aria-selected', String(i === at));
    });
  const row = (s: Suggestion, i: number): HTMLElement =>
    h(
      'div',
      { class: `srow ${s.from}`, role: 'option', 'aria-selected': String(i === at) },
      h(
        'button',
        { type: 'button', class: 'sgo', onclick: () => go(s.text, s.channel) },
        h('span', { class: 'skind', 'aria-hidden': 'true' }),
        h('span', { class: 'stext' }, s.text),
        // A channel row opens the channel's page once a tile has shown its id, else searches its name.
        s.from === 'channel'
          ? h('span', { class: 'sfrom' }, s.channel ? 'Go to channel' : 'Channel')
          : null,
      ),
      s.from === 'recent'
        ? h(
            'button',
            {
              type: 'button',
              class: 'sx',
              title: 'Remove from recent searches',
              'aria-label': `Remove ${s.text} from recent searches`,
              onclick: () => void forgetSearch(s.text),
            },
            closeIcon(),
          )
        : null,
    );
  const paint = (): void => {
    const empty = !field.value.trim();
    rows = suggestions(field.value, recent, channels, empty ? [] : youtube);
    at = Math.min(at, rows.length - 1);
    const head =
      empty && rows.length
        ? h(
            'div',
            { class: 'shead' },
            h('span', null, 'Recent'),
            h(
              'button',
              { type: 'button', class: 'slink', onclick: () => void forgetSearches() },
              'Clear',
            ),
          )
        : null;
    replaceChildren(list, head, rows.map(row));
    mark();
    el.toggleAttribute('data-empty', !rows.length);
    // Recent searches need the record (Settings → Stats: Enable stats).
    line.textContent = !empty
      ? ''
      : env.settings.get().statsEnabled
        ? rows.length
          ? ''
          : 'Your searches show here.'
        : 'Recent searches are kept while stats are on.';
    line.hidden = !line.textContent;
  };
  const typed = (): void => {
    at = -1;
    clearTimeout(timer);
    ask?.abort();
    const text = field.value.trim();
    const known = answers.get(text);
    youtube = known ?? (text ? youtube : []);
    paint();
    // The Firefox build declares no data collection (manifest.ts), and typed text sent to a server is search terms in
    // Mozilla's categories: there the list holds only what is on this device.
    if (!text || known || !env.scanner || __FIREFOX__) return;
    timer = setTimeout(() => {
      const mine = (ask = new AbortController());
      void youtubeSuggestions(text, mine.signal).then((found) => {
        if (mine.signal.aborted) return;
        if (answers.size >= CACHE) answers.delete(answers.keys().next().value ?? '');
        answers.set(text, found);
        if (field.value.trim() === text) (youtube = found), paint();
      });
    }, WAIT_MS);
  };
  const reload = (): void =>
    void env
      .call('channels', { sort: 'opened', limit: CHANNELS })
      .then((all) => {
        channels = all.filter((c) => c.opened > 0).map((c) => ({ name: c.name, id: c.id }));
        paint();
      })
      .catch(() => undefined);
  const key = (ev: KeyboardEvent): boolean => {
    if (ev.isComposing || ev.keyCode === 229) return false;
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      const n = rows.length;
      if (n) at = ev.key === 'ArrowDown' ? (at + 1) % n : at <= 0 ? n - 1 : at - 1;
      mark();
      return true;
    }
    if (ev.key === 'Enter') {
      const row = rows[at];
      const text = (row?.text ?? field.value).trim();
      if (text) go(text, row?.channel);
      return true;
    }
    return false;
  };

  void loadSearches().then((l) => ((recent = l), paint()));
  reload();
  const offs = [onSearches((l) => ((recent = l), paint())), env.settings.subscribe(paint)];
  paint();
  return {
    el,
    key,
    typed,
    reload,
    dispose() {
      clearTimeout(timer);
      ask?.abort();
      for (const off of offs) off();
    },
  };
}
