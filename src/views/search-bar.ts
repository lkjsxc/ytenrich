// The head of the search page, as lava89's search tab has it: this tab's query in a field with a search glyph
// (Enter searches again; it follows YouTube's own box), Filters with the Recommended tabs' sliders, that shows YouTube's filters only
// when wanted, and the order switch, quiet at the end. Under it one quiet line
// when there is nothing to show.
import { h } from '../shared/h.ts';
import { filterIcon } from '../shared/icons.ts';

export type SearchBarActions = {
  setMode(on: boolean): void;
  search(text: string): void;
  filters(open: boolean): void;
};
export type SearchBar = {
  readonly el: HTMLElement;
  readonly state: HTMLElement;
  update(on: boolean, query: string, filters: boolean, empty: boolean): void;
};

const WHY =
  'YouTube’s results for what you typed, reordered by your record on this device: channels you open move up, ' +
  'videos shown to you again and again without an open move down. Nothing leaves your browser.';

export function createSearchBar(act: SearchBarActions, kept = false): SearchBar {
  const mode = (label: string, on: boolean, title: string): HTMLButtonElement =>
    h('button', { type: 'button', class: 'chip', title, onclick: () => act.setMode(on) }, label);
  const mine = mode('For you', true, WHY);
  const theirs = mode('YouTube order', false, 'YouTube’s own results page, as YouTube orders it');
  let open = false;
  const field = h('input', {
    type: 'search',
    class: 'squery',
    placeholder: 'Search YouTube',
    'aria-label': 'Search YouTube',
    onkeydown: (e) => {
      const ev = e as KeyboardEvent;
      if (ev.key !== 'Enter' || ev.isComposing || ev.keyCode === 229) return;
      const text = field.value.trim();
      if (text) ev.preventDefault(), act.search(text);
    },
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
    'label',
    { class: 'sbox' },
    h('span', { class: 'sglyph', 'aria-hidden': 'true' }),
    field,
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
    update(on, query, filters, empty) {
      open = filters;
      const typing = (field.getRootNode() as Document | ShadowRoot).activeElement === field;
      if (!typing && field.value !== query) field.value = query;
      toggle.classList.toggle('open', filters);
      toggle.setAttribute('aria-expanded', String(filters));
      // YouTube's order shows its own box and filters; kept results have no filters (they are YouTube's page).
      box.hidden = !on && !kept;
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
