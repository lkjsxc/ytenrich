// Search, ytenrich's own start of a search (roadmap step 2): it replaces YouTube's box at the top. One field first,
// as lava89's search tab opens; under it the searches made here (each removable), and while typing the recent ones
// that match, the channels you open and YouTube's own suggestions (`search-list.ts`). Enter, or a row, searches:
// YouTube's results open as a search tab of their own (`wm/routes.ts`) and this tab stays for the next search.
import { h } from '../shared/h.ts';
import type { Disposer } from '../shared/signal.ts';
import { goChannel, goSearch } from '../youtube/goto.ts';
import type { ViewEnv } from './registry.ts';
import { createSuggestList } from './search-list.ts';

export function mountSearchStart(el: HTMLElement, env: ViewEnv): Disposer {
  const go = (q: string, channel?: string): void => {
    if (!env.scanner) return; // the options page has no YouTube to search
    if (channel) goChannel(channel);
    else goSearch(q);
    field.select(); // the next search replaces it
  };
  const field = h('input', {
    type: 'search',
    class: 'squery',
    placeholder: 'Search YouTube',
    'aria-label': 'Search YouTube',
    'data-autofocus': '',
    oninput: () => list.typed(),
    onfocus: () => list.reload(),
    onkeydown: (e) => {
      const ev = e as KeyboardEvent;
      if (list.key(ev)) ev.preventDefault();
      else if (ev.key === 'Escape' && field.value) {
        ev.preventDefault();
        field.value = '';
        list.typed();
      }
    },
  });
  const list = createSuggestList(field, env, go, true);
  el.replaceChildren(
    h(
      'div',
      { class: 'search sstart' },
      h(
        'div',
        { class: 'sbar' },
        h('label', { class: 'sbox' }, h('span', { class: 'sglyph', 'aria-hidden': 'true' }), field),
      ),
      list.el,
    ),
  );
  return list.dispose;
}
