// Search, For you: YouTube's results drawn as the Recommended list's cards, in the ranking's order, inside the
// results page (after the filter chips) so it is the page wherever the page is shown. YouTube's own list stays
// in the DOM, hidden (youtube.css), and comes back with one click on "YouTube order".
import { toggleAttr } from '../shared/dom.ts';
import { h } from '../shared/h.ts';
import { patchSettings } from '../shared/settings.ts';
import historyCss from '../ui/history.css';
import searchCss from '../ui/search.css';
import css from '../ui/ui.css';
import { createSearchView, type SearchCard } from '../views/search-cards.ts';
import { keepResults, resultsOf } from '../views/search-snapshot.ts';
import { searchFrom } from '../wm/search-line.ts';
import { goChannel } from '../youtube/goto.ts';
import {
  FILTERS,
  FOR_YOU,
  filtered,
  hitLine,
  searchChannels,
  searchQuery,
  searchSlot,
} from '../youtube/search.ts';
import type { Runtime } from './runtime.ts';
import type { Render, SearchFrame } from './search-results.ts';

type Env = Pick<Runtime, 'call' | 'log' | 'settings' | 'scanner' | 'page'>;
const TAG = 'ytenrich-search';

export function createSearchRenderer(rt: Env): Render {
  const host = document.createElement(TAG);
  const shadow = host.attachShadow({ mode: 'open' });
  const wrap = h('div', { class: 'inpage' });
  shadow.append(h('style', null, css + historyCss + searchCss), wrap);
  // YouTube's hotkeys see the host as the target, not a control inside it.
  for (const type of ['keydown', 'keypress', 'keyup'] as const)
    shadow.addEventListener(type, (e) => {
      if ((e.target as Element).matches('input, textarea, select')) e.stopPropagation();
    });
  const html = document.documentElement;
  const theme = (): void =>
    host.setAttribute('theme', html.hasAttribute('dark') ? 'dark' : 'light');
  const themes = new MutationObserver(theme);
  themes.observe(html, { attributes: true, attributeFilter: ['dark'] });
  theme();
  let filters = false; // YouTube's filters shown over For you, for this tab's life
  const view = createSearchView(
    { ...rt, instance: 'search' },
    {
      setMode: (on) => void patchSettings({ searchForYou: on }),
      search: (text, fresh) => searchFrom(searchQuery(), text, fresh),
      channel: (id) => void goChannel(id),
      filters: (open) => {
        filters = open;
        paint();
      },
    },
  );
  wrap.append(view.el);
  let frame: SearchFrame | null = null;
  let query = ''; // the search `frame` answers: while a page changes, the address is already the next one's
  let held: Element | null = null; // the page that shows its last results until its first frame
  let nav: number | undefined;
  // The order on screen holds while a page is open: a later YouTube page (or a new record) only adds below it.
  let kept: string[] = []; // bound: native hits of one page (SEARCH_NATIVE_LIMIT)
  const keyOf = (f: SearchFrame, i: number): string => `${i}:${f.native[i]!.hit.id}`;

  const order = (f: SearchFrame): number[] => {
    const index = new Map(f.ranking.order.map((i) => [keyOf(f, i), i])); // bound: f.native
    const held = kept.filter((k) => index.has(k));
    const had = new Set(held); // bound: held
    const added = f.ranking.order.map((i) => keyOf(f, i)).filter((k) => !had.has(k));
    kept = [...held, ...added];
    return kept.map((k) => index.get(k)!);
  };

  const cards = (f: SearchFrame): SearchCard[] => {
    const now = Date.now();
    return order(f).map((i) => {
      const n = f.native[i]!;
      const r = f.ranking.native[i]!;
      return { key: keyOf(f, i), href: n.href, rank: r, line: hitLine(n.el), now };
    });
  };

  /** Puts the host in its place on the page; null when the page has none. */
  function place(root: Element): { on: boolean; open: boolean } | null {
    const on = rt.settings.get().searchForYou;
    const slot = searchSlot(root, !on);
    if (!slot) return null;
    if (host.parentElement !== slot.parent || host.nextElementSibling !== slot.before)
      slot.parent.insertBefore(host, slot.before);
    host.toggleAttribute('top', !on);
    toggleAttr(root, FOR_YOU, on);
    // A filter in use stays in sight, so what narrows the results is never hidden.
    const open = filters || filtered();
    toggleAttr(root, FILTERS, on && open);
    return { on, open };
  }

  function paint(): void {
    const f = frame;
    if (!f) return;
    const at = place(f.root);
    if (!at) {
      remove();
      return;
    }
    const { on, open } = at;
    const list = cards(f);
    const channels = searchChannels(f.root).map((c) => ({
      name: c.name,
      href: c.anchor.href,
      anchor: c.anchor,
    }));
    keepResults(query, {
      cards: list,
      channels: channels.map(({ name, href }) => ({ name, href })),
    });
    view.update(on, on ? list : [], on ? channels : [], query, open);
  }

  function remove(): void {
    for (const root of [frame?.root, held]) {
      root?.removeAttribute(FOR_YOU);
      root?.removeAttribute(FILTERS);
    }
    held = null;
    host.remove();
  }

  const offSettings = rt.settings.subscribe(() => {
    if (frame && host.isConnected) paint();
  });

  const render: Render = (next) => {
    if (!next) {
      remove();
      frame = null;
      return;
    }
    if (next.nav !== nav) {
      nav = next.nav;
      if (held !== next.root) kept = []; // back on a search: its order stays as it was left
    }
    if ((frame ? frame.root : held) !== next.root) remove();
    held = null;
    frame = next;
    query = searchQuery();
    paint();
  };
  render.hold = (root, asked) => {
    const last = resultsOf(asked);
    if (!last || !rt.settings.get().searchForYou) return false;
    if (frame && frame.root !== root) remove();
    const at = place(root);
    if (!at) return false;
    frame = null;
    held = root;
    query = asked;
    kept = last.cards.map((c) => c.key);
    view.update(true, last.cards, last.channels, asked, at.open);
    return true;
  };
  render.dispose = () => {
    offSettings();
    themes.disconnect();
    view.dispose();
    remove();
  };
  return render;
}
