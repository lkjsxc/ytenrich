// The suggestion list that drops down under a search tab's query field (`search-bar.ts`) while typing. Empty field:
// the searches made here (each removable). Typed: the recent ones that match, the channels you open and YouTube's own
// suggestions (`search-source.ts`). The arrows choose a row, Enter searches it or the typed text.
import { h, replaceChildren } from '../shared/h.ts';
import { closeIcon } from '../shared/icons.ts';
import { createSuggestSource, type SuggestEnv } from './search-source.ts';
import type { Suggestion } from './search-suggest.ts';

export type SuggestList = {
  readonly el: HTMLElement;
  /** Arrows and Enter in the field; true when the key was the list's. */
  key(ev: KeyboardEvent): boolean;
  /** The field's text changed. */
  typed(): void;
  /** The channels you open change as you watch: read them again (on focus). */
  reload(): void;
  dispose(): void;
};

/** Ctrl, Cmd or Alt held: the search gets a tab of its own. */
export const ownTab = (e: KeyboardEvent | MouseEvent): boolean =>
  e.ctrlKey || e.metaKey || e.altKey;

export function createSuggestList(
  field: HTMLInputElement,
  env: SuggestEnv,
  /** Searches `text`, or with `channel` (a channel row whose id the record has) opens that channel's page. */
  go: (text: string, channel: string | undefined, fresh: boolean) => void,
): SuggestList {
  let rows: Suggestion[] = [];
  let at = -1; // the row the arrows chose
  const list = h('div', { class: 'slist', role: 'listbox', 'aria-label': 'Suggestions' });
  const el = h('div', { class: 'ssug' }, list);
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
        {
          type: 'button',
          class: 'sgo',
          onclick: (e: Event) => go(s.text, s.channel, ownTab(e as MouseEvent)),
        },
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
              onclick: () => source.forget(s.text),
            },
            closeIcon(),
          )
        : null,
    );
  const paint = (): void => {
    rows = source.rows(field.value);
    at = Math.min(at, rows.length - 1);
    const head =
      !field.value.trim() && rows.length
        ? h(
            'div',
            { class: 'shead' },
            h('span', null, 'Recent'),
            h('button', { type: 'button', class: 'slink', onclick: () => source.clear() }, 'Clear'),
          )
        : null;
    replaceChildren(list, head, rows.map(row));
    mark();
    el.toggleAttribute('data-empty', !rows.length);
  };
  const source = createSuggestSource(env, () => paint());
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
      if (text) go(text, row?.channel, ownTab(ev));
      return true;
    }
    return false;
  };
  paint();
  return {
    el,
    key,
    typed() {
      at = -1;
      source.typed(field.value);
      paint();
    },
    reload: source.reload,
    dispose: source.dispose,
  };
}
