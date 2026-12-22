// The Keys tab: every key ytenrich adds (wm/key-list.ts), grouped, each chord drawn as key caps. It opens from a
// tile's … menu, the New tab page and tab search, so the keys are found in the product and not only in the README.
import { h } from '../shared/h.ts';
import { chordParts, KEY_GROUPS, type KeyRow } from '../wm/key-list.ts';

const cap = (key: string): HTMLElement => h('kbd', null, key);

export function chord(keys: string): HTMLElement {
  const { caps, alts } = chordParts(keys);
  const out: (HTMLElement | string)[] = caps.map(cap);
  for (const alt of alts) out.push(h('span', { class: 'kalt' }, '/'), cap(alt));
  return h('span', { class: 'kchord' }, out);
}

export const keyRow = (r: KeyRow): HTMLElement =>
  h('div', { class: 'krow' }, chord(r.keys), h('span', null, r.what));

export function mountKeys(el: HTMLElement): () => void {
  el.replaceChildren(
    h(
      'div',
      { class: 'keys' },
      h('h2', null, 'Keys'),
      h(
        'p',
        { class: 'muted' },
        'They act on the current tile: the one you last clicked or went to, whose tab in front keeps the blue mark. On a Mac, Alt is Option.',
      ),
      KEY_GROUPS.map((g) => h('section', null, h('h3', null, g.title), g.rows.map(keyRow))),
    ),
  );
  return () => undefined;
}
