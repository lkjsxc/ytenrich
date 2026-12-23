// A search tab away from its results page: the query and the last results it showed, as cards, until the tab is
// closed. While YouTube shows this query's results the WM puts the live page in the tab instead (`wm/controller.ts`),
// with its Filters and more results on scroll; the tab's title is the query (`wm/routes.ts`).
import { h } from '../shared/h.ts';
import { patchSettings } from '../shared/settings.ts';
import type { Disposer } from '../shared/signal.ts';
import { tabQuery } from '../wm/routes.ts';
import { searchFrom } from '../wm/search-line.ts';
import { goChannel, goSearch } from '../youtube/goto.ts';
import type { ViewEnv } from './registry.ts';
import { createSearchView } from './search-cards.ts';
import { onResults, resultsOf } from './search-snapshot.ts';

/** The tab id of an instance (`<family>:<tab>`). */
const tabOf = (instance: string): string => instance.slice(instance.indexOf(':') + 1);

export function mountSearchTab(el: HTMLElement, env: ViewEnv): Disposer {
  const query = tabQuery(tabOf(env.instance));
  if (!query) return () => undefined; // never made: a bare search tab is not a known tab (`byAddress`)
  const view = createSearchView(
    env,
    {
      setMode: (on) => void patchSettings({ searchForYou: on }),
      search: (text, fresh) => searchFrom(query, text, fresh),
      channel: (id) => void goChannel(id),
      filters: () => undefined,
    },
    true,
  );
  const load = h(
    'button',
    { type: 'button', class: 'chip', onclick: () => void goSearch(query) },
    'Show results',
  );
  const none = h(
    'p',
    { class: 'muted sstate' },
    'The results of this search show here once it runs again. ',
    load,
  );
  el.replaceChildren(h('div', { class: 'search' }, view.el, none));
  const paint = (): void => {
    const snap = resultsOf(query);
    view.el.hidden = !snap;
    none.hidden = Boolean(snap);
    if (!snap) return;
    const on = env.settings.get().searchForYou;
    const cards = [...snap.cards];
    if (!on) cards.sort((a, b) => a.rank.nativeIndex - b.rank.nativeIndex);
    view.update(on, cards, snap.channels, query, false);
  };
  paint();
  const offResults = onResults((q) => q === query && paint());
  const offSettings = env.settings.subscribe(paint);
  return () => {
    offResults();
    offSettings();
    view.dispose();
  };
}
