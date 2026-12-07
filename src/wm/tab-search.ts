// Tab search, as lava89 has it: Alt+Shift+O (or the tile menu) opens a small field over the current tile. It
// filters the tabs open in this workspace and, under them, every view a new tab could be (the New tab page's
// choices); with text typed, the last row searches YouTube for it. The arrows walk the list; Enter takes the
// chosen row (the first at the start): an open tab comes to the front, a view opens in this tile.
import { h, replaceChildren } from '../shared/h.ts';
import type { Choice } from './launcher.ts';
import { openPopover } from './menus.ts';

export type TabFinder = {
  /** The tile the field opens over. */
  anchor(): HTMLElement;
  /** Every open tab of the workspace with its title, in tile order. */
  tabs(): readonly { tab: string; title: string; elsewhere?: boolean }[];
  choices(): readonly Choice[];
  show(tab: string): void;
  /** A new tab of this view in the current tile, in front. */
  open(kind: string): void;
  /** YouTube's results for the text (absent where there is no search to drive). */
  search?(text: string): void;
};
type Hit = { title: string; hint: string; open: boolean; go(): void };

/** Every word typed occurs in the text searched. */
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

/** What the typed text finds: open tabs first, then views, then a YouTube search. Exported for tests. */
export function tabHits(api: Omit<TabFinder, 'anchor'>, typed: string): Hit[] {
  const text = typed.trim();
  const tabs = api
    .tabs()
    .filter(({ tab, title }) => matchesWords(`${title} ${tab}`, text))
    .map(
      ({ tab, title, elsewhere }): Hit => ({
        title,
        hint: elsewhere ? 'other tile' : '',
        open: true,
        go: () => api.show(tab),
      }),
    );
  const kinds = api
    .choices()
    .filter((c) => (text ? true : !c.open) && matchesWords(`${c.title} ${c.hint}`, text))
    .sort((a, b) => titleRank(b.title, text) - titleRank(a.title, text))
    .map((c): Hit => ({ title: c.title, hint: c.hint, open: false, go: () => api.open(c.kind) }));
  const search = api.search;
  const youtube: Hit[] =
    text && search
      ? [{ title: `Search YouTube for “${text}”`, hint: '', open: false, go: () => search(text) }]
      : [];
  return [...tabs, ...kinds, ...youtube];
}

let closeSearch: (() => void) | undefined;
/** Opens the field over the current tile, or closes it when it is open (the same key twice). */
export function openTabSearch(layer: HTMLElement, api: TabFinder): void {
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
  const draw = (): void => {
    hits = tabHits(api, field.value);
    at = Math.min(at, Math.max(0, hits.length - 1));
    replaceChildren(
      list,
      hits.length
        ? hits.map((hit, i) =>
            h(
              'button',
              {
                class: `titem${i === at ? ' on' : ''}${hit.open ? ' open' : ''}${
                  !hit.open && hits[i - 1]?.open ? ' first' : ''
                }`,
                role: 'option',
                'aria-selected': i === at,
                tabindex: -1,
                onclick: () => pick(hit),
                // The pointer moves the one selection; there is no second, hover-only grey row.
                onmousemove: () => {
                  if (at === i) return;
                  for (const [j, row] of [...list.children].entries()) {
                    row.classList.toggle('on', j === i);
                    row.setAttribute('aria-selected', String(j === i));
                  }
                  at = i;
                },
              },
              h('span', { class: 'clip' }, hit.title),
              hit.hint ? h('span', { class: 'muted clip' }, hit.hint) : null,
            ),
          )
        : h('div', { class: 'empty' }, 'Nothing matches.'),
    );
    list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  };
  const field = h('input', {
    type: 'search',
    placeholder: 'Search tabs, views and YouTube',
    'aria-label': 'Search tabs, views and YouTube',
    oninput: () => {
      at = 0;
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
  const el = h('div', { class: 'tsearch' }, field, list);
  const close = openPopover(layer, api.anchor(), el, () => {
    closeSearch = undefined;
  });
  closeSearch = close;
  draw();
  field.focus({ preventScroll: true });
}
