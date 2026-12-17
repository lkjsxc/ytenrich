// Search, as lava89's tab search: one field in a small panel, from the top bar's search button (under it) or `/`, and
// from Alt+Shift+O or the tile menu (over the current tile). On youtube.com it is also where a search starts (owner
// Post 288283: lava89's search in place of the bar-like one): empty, it lists your recent searches, then the tabs open
// in this workspace, then every view a new tab could be; typed, a search for the text comes first (a tab or view of
// exactly that name before it), then the recent searches, your channels and YouTube's suggestions that match
// (`views/search-source.ts`), then the tabs and views that match. The arrows walk the list; Enter takes the chosen row
// (the first at the start): a search opens its search tab, an open tab comes to the front, a view opens in the tile.
import { h, replaceChildren } from '../shared/h.ts';
import { openPopover } from './menus.ts';
import { type Hit, type TabFinder, tabHits } from './tab-hits.ts';

export type { TabFinder } from './tab-hits.ts';

const keep = (e: Event): void => e.preventDefault(); // a press in the panel leaves the field the keyboard
const forgetButton = (hit: Hit): HTMLElement =>
  h(
    'button',
    {
      type: 'button',
      class: 'tforget',
      title: 'Remove from recent searches',
      'aria-label': `Remove ${hit.title} from recent searches`,
      onpointerdown: keep,
      onclick: (e: Event) => (e.stopPropagation(), hit.forget?.()),
    },
    '×',
  );

let closeSearch: (() => void) | undefined;
/** Opens the panel, or closes it when it is open (the same key twice). `right`: hang from the anchor's right edge. */
export function openTabSearch(layer: HTMLElement, api: TabFinder, right = false): void {
  if (closeSearch) {
    closeSearch();
    return;
  }
  const list = h('div', { class: 'tlist', role: 'listbox' });
  let hits: Hit[] = [];
  let at = 0;
  const pick = (hit: Hit | undefined): void => {
    if (!hit) return;
    close();
    hit.go();
  };
  const select = (i: number): void => {
    at = i;
    for (const [j, row] of [...list.children].entries())
      row.classList.toggle('on', j === i), row.setAttribute('aria-selected', String(j === i));
  };
  /** `reveal`: typing and the arrows bring the selection into view; late results join the list where it was
   * scrolled (lava89's tab search). */
  const draw = (reveal = true): void => {
    const top = list.scrollTop;
    hits = tabHits(api, field.value, source?.rows(field.value), source);
    at = Math.min(at, Math.max(0, hits.length - 1));
    const group = (i: number): boolean =>
      (hits[i]?.kind === 'tab' || hits[i]?.kind === 'view') !==
      (hits[i - 1]?.kind === 'tab' || hits[i - 1]?.kind === 'view');
    replaceChildren(
      list,
      hits.length
        ? hits.map((hit, i) =>
            h(
              'div',
              {
                // The kind is data, not a class: `.tab` and `.view` are the tile bar's tabs and the views (ui.css).
                class: `titem${i === at ? ' on' : ''}${i && group(i) ? ' first' : ''}`,
                'data-kind': hit.kind,
                role: 'option',
                'aria-selected': i === at,
                onpointerdown: keep,
                onclick: () => pick(hit),
                // The pointer moves the one selection; there is no second, hover-only grey row.
                onmousemove: () => at === i || select(i),
              },
              h('i', { class: 'tkind', 'aria-hidden': 'true' }),
              h('span', { class: 'clip' }, hit.title),
              hit.hint ? h('span', { class: 'muted clip' }, hit.hint) : null,
              hit.forget ? forgetButton(hit) : null,
            ),
          )
        : h('div', { class: 'empty' }, 'Nothing matches.'),
    );
    if (reveal) list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
    else list.scrollTop = top;
  };
  const label = api.search ? 'Search YouTube, tabs and views' : 'Search tabs and views';
  const field = h('input', {
    type: 'search',
    placeholder: label,
    'aria-label': label,
    oninput: () => {
      at = 0;
      source?.typed(field.value);
      draw();
    },
    onkeydown: (e) => {
      const ev = e as KeyboardEvent;
      if (ev.isComposing || ev.keyCode === 229) return; // Enter that confirms Japanese input is not a choice
      const dir = ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowUp' ? -1 : 0;
      if (dir && hits.length)
        ev.preventDefault(), (at = (at + dir + hits.length) % hits.length), draw();
      if (ev.key === 'Enter') ev.preventDefault(), pick(hits[at]);
    },
  });
  const source = api.suggest?.(() => draw(false));
  const el = h('div', { class: 'tsearch' }, field, list);
  const closed = (): void => ((closeSearch = undefined), source?.dispose());
  const close = openPopover(layer, api.anchor(), el, closed, right);
  closeSearch = close;
  draw();
  field.focus({ preventScroll: true });
}
