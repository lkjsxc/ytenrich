// Search, ytenrich's own start of a search (roadmap step 2): it replaces YouTube's box at the top. One field first,
// as lava89's search tab opens; under it the searches made here (each removable), and while typing the recent ones
// that match, the channels you open and YouTube's own suggestions. Enter, or a row, searches: YouTube's results open
// as a search tab of their own (`wm/routes.ts`) and this tab stays for the next search.
import { h, replaceChildren } from '../shared/h.ts';
import { closeIcon } from '../shared/icons.ts';
import { forgetSearch, forgetSearches, loadSearches, onSearches } from '../shared/search-recent.ts';
import type { Disposer } from '../shared/signal.ts';
import { goSearch } from '../youtube/goto.ts';
import { youtubeSuggestions } from '../youtube/suggest.ts';
import type { ViewEnv } from './registry.ts';
import { type Suggestion, suggestions } from './search-suggest.ts';

const WAIT_MS = 120; // typing pauses this long before YouTube is asked
const CHANNELS = 200; // channels of the record matched against what is typed
const CACHE = 40; // YouTube's answers kept for this tab (Backspace asks nothing again)

export function mountSearchStart(el: HTMLElement, env: ViewEnv): Disposer {
  let recent: string[] = [];
  let channels: string[] = [];
  let youtube: string[] = [];
  let rows: Suggestion[] = [];
  let at = -1; // the row the arrows chose
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ask: AbortController | undefined;
  const answers = new Map<string, string[]>(); // bound: CACHE

  const go = (text: string): void => {
    const q = text.trim();
    if (!q || !env.scanner) return; // the options page has no YouTube to search
    goSearch(q);
    field.select(); // the next search replaces it
  };
  const field = h('input', {
    type: 'search',
    class: 'squery',
    placeholder: 'Search YouTube',
    'aria-label': 'Search YouTube',
    'data-autofocus': '',
    oninput: () => typed(),
    onfocus: () => loadChannels(), // the channels you open change as you watch
    onkeydown: (e) => {
      const ev = e as KeyboardEvent;
      if (ev.isComposing || ev.keyCode === 229) return;
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        const n = rows.length;
        if (n) at = ev.key === 'ArrowDown' ? (at + 1) % n : at <= 0 ? n - 1 : at - 1;
        mark();
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        go(rows[at]?.text ?? field.value);
      } else if (ev.key === 'Escape' && field.value) {
        ev.preventDefault();
        field.value = '';
        typed();
      }
    },
  });
  const list = h('div', { class: 'slist', role: 'listbox', 'aria-label': 'Suggestions' });
  const quiet = h('p', { class: 'sstate' });
  el.replaceChildren(
    h(
      'div',
      { class: 'search sstart' },
      h(
        'div',
        { class: 'sbar' },
        h('label', { class: 'sbox' }, h('span', { class: 'sglyph', 'aria-hidden': 'true' }), field),
      ),
      list,
      quiet,
    ),
  );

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
        { type: 'button', class: 'sgo', onclick: () => go(s.text) },
        h('span', { class: 'skind', 'aria-hidden': 'true' }),
        h('span', { class: 'stext' }, s.text),
        s.from === 'channel' ? h('span', { class: 'sfrom' }, 'Your channel') : null,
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
    // Recent searches need the record (Settings → Stats: Enable stats).
    quiet.textContent = !empty
      ? ''
      : env.settings.get().statsEnabled
        ? rows.length
          ? ''
          : 'Your searches show here.'
        : 'Recent searches are kept while stats are on.';
    quiet.hidden = !quiet.textContent;
  };
  function typed(): void {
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
  }
  const loadChannels = (): void =>
    void env
      .call('channels', { sort: 'opened', limit: CHANNELS })
      .then((all) => {
        channels = all.filter((c) => c.opened > 0).map((c) => c.name);
        paint();
      })
      .catch(() => undefined);

  void loadSearches().then((list) => ((recent = list), paint()));
  loadChannels();
  const offs = [onSearches((list) => ((recent = list), paint())), env.settings.subscribe(paint)];
  paint();
  return () => {
    clearTimeout(timer);
    ask?.abort();
    for (const off of offs) off();
  };
}
