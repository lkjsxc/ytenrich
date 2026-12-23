// The head of the search page, as lava89's search tab has it: this tab's query in a field with a search glyph,
// Filters with the Recommended tabs' sliders, that shows YouTube's filters only when wanted, and the order switch,
// quiet at the end. Under it one quiet line when there is nothing to show. Typing in the field opens the list Search
// has (`search-list.ts`) under it: recent searches, your channels, YouTube's suggestions; Enter or a row searches.
import { h } from '../shared/h.ts';
import { filterIcon } from '../shared/icons.ts';
import { topBarShown } from '../wm/topbar.ts';
import type { ViewEnv } from './registry.ts';
import { createSuggestList, ownTab, type SuggestList } from './search-list.ts';

export type SearchBarActions = {
  setMode(on: boolean): void;
  /** `fresh`: in a tab of its own (Ctrl, Cmd or Alt held), else in this one. */
  search(text: string, fresh: boolean): void;
  /** A channel's page, by its id. */
  channel(id: string): void;
  filters(open: boolean): void;
};
export type SearchBar = {
  readonly el: HTMLElement;
  readonly state: HTMLElement;
  update(on: boolean, query: string, filters: boolean, empty: boolean): void;
  dispose(): void;
};

const WHY =
  'YouTube’s results for what you typed, reordered by your record on this device: channels you open move up, ' +
  'videos shown to you again and again without an open move down. Nothing leaves your browser.';

export function createSearchBar(
  act: SearchBarActions,
  env: Pick<ViewEnv, 'call' | 'settings' | 'scanner'>,
  kept = false,
): SearchBar {
  const mode = (label: string, on: boolean, title: string): HTMLButtonElement =>
    h('button', { type: 'button', class: 'chip', title, onclick: () => act.setMode(on) }, label);
  const mine = mode('For you', true, WHY);
  const theirs = mode('YouTube order', false, 'YouTube’s own results page, as YouTube orders it');
  let open = false; // YouTube's filters
  let listed = false; // the suggestions under the field: from typing (or ↓) until Escape, a search or leaving
  const shut = (): void => {
    listed = false;
    drop.hidden = true;
  };
  // An empty list hides the dropdown by itself (search.css), as YouTube's answers come in after a pause.
  const show = (): void => {
    drop.hidden = !listed;
  };
  const go = (text: string, channel: string | undefined, fresh: boolean): void => {
    shut();
    if (channel) act.channel(channel);
    else act.search(text, fresh);
  };
  const field = h('input', {
    type: 'search',
    class: 'squery',
    placeholder: 'Search YouTube',
    title: 'Enter searches in this tab, Ctrl+Enter in a new one',
    'aria-label': 'Search YouTube',
    'aria-autocomplete': 'list',
    oninput: () => {
      listed = true;
      sug().typed();
      show();
    },
    onfocus: () => sug().reload(),
    onblur: shut,
    onkeydown: (e) => {
      const ev = e as KeyboardEvent;
      if (ev.key === 'Escape' && listed) {
        ev.preventDefault();
        ev.stopPropagation();
        shut();
        return;
      }
      if (ev.key === 'ArrowDown' && !listed) (listed = true), sug().typed();
      if (ev.key === 'Enter' && !listed) {
        const text = field.value.trim();
        if (text && !ev.isComposing && ev.keyCode !== 229)
          ev.preventDefault(), go(text, undefined, ownTab(ev));
        return;
      }
      if (sug().key(ev)) ev.preventDefault();
      show();
    },
  });
  // Made on the first focus: most results pages are only looked at, and the list reads storage and the record.
  let list: SuggestList | undefined;
  const sug = (): SuggestList => {
    if (!list) drop.append((list = createSuggestList(field, env, go)).el);
    return list;
  };
  // A press in the list keeps the field focused, so the list stays until the row's click searches.
  const drop = h('div', {
    class: 'sdrop',
    hidden: true,
    onpointerdown: (e: Event) => e.preventDefault(),
  });
  const toggle = h(
    'button',
    {
      type: 'button',
      class: 'sfilters',
      title: 'YouTube’s filters: type, upload date, duration',
      onclick: () => act.filters(!open),
    },
    filterIcon(),
    'Filters',
  );
  const box = h(
    'div',
    { class: 'sfield' },
    h('label', { class: 'sbox' }, h('span', { class: 'sglyph', 'aria-hidden': 'true' }), field),
    drop,
  );
  const el = h(
    'div',
    { class: 'sbar' },
    box,
    toggle,
    h('div', { class: 'seg-ctl', role: 'group', 'aria-label': 'Order of results' }, mine, theirs),
  );
  const state = h('div', { class: 'sstate' });
  return {
    el,
    state,
    dispose: () => list?.dispose(),
    update(on, query, filters, empty) {
      open = filters;
      const typing = (field.getRootNode() as Document | ShadowRoot).activeElement === field;
      if (!typing && field.value !== query) field.value = query;
      toggle.classList.toggle('open', filters);
      toggle.setAttribute('aria-expanded', String(filters));
      // YouTube's order on its own page has YouTube's box above it, unless ytenrich's top bar hides YouTube's
      // masthead; kept results have no filters (they are YouTube's page, gone).
      box.hidden = !on && !kept && !topBarShown();
      toggle.hidden = !on || kept;
      mine.setAttribute('aria-pressed', String(on));
      theirs.setAttribute('aria-pressed', String(!on));
      mine.classList.toggle('on', on);
      theirs.classList.toggle('on', !on);
      state.textContent = on && empty ? 'Nothing here.' : '';
      state.hidden = !state.textContent;
    },
  };
}
