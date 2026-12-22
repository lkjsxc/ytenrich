// The Docs tab (owner Post 354486: a detailed documentation tab like lava89's guide): every part on one page with its
// contents beside it (above it in a narrow tile), and a search that keeps the sections holding every word. The key and
// settings lists are drawn from their own sources, each group a section of its own so a search finds the one it needs.
import { h } from '../../shared/h.ts';
import { DEFAULT_SETTINGS, SETTINGS_SCHEMA, type SettingField } from '../../shared/settings.ts';
import { KEY_GROUPS } from '../../wm/key-list.ts';
import { chord, keyRow } from '../keys.ts';
import { VOLUME_TEXT } from '../settings-entry.ts';
import { GUIDE } from './guide.ts';
import type { Block, Inline, Part } from './parse.ts';

type Drawn = { node: HTMLElement; text: string };
const TITLES: ReadonlyMap<string, string> = new Map(GUIDE.map((p) => [p.id, p.title]));

const initial = (f: SettingField): string => {
  const v = DEFAULT_SETTINGS[f.key];
  return f.type === 'bool' ? (v ? 'on' : 'off') : String(v) || 'empty';
};
type Row = { group: string; title: string; desc: string; from: string };
function settingRows(): Row[] {
  const rows: Row[] = SETTINGS_SCHEMA.map((f) => ({ ...f, from: initial(f) }));
  const at = rows.findIndex((r) => r.group === VOLUME_TEXT.group);
  return rows.toSpliced(at, 0, { ...VOLUME_TEXT, from: '' });
}
const settingRow = (r: Row): HTMLElement =>
  h(
    'div',
    { class: 'dset' },
    h('b', null, r.title || r.group),
    r.from && h('span', { class: 'muted' }, `Default: ${r.from}`),
    h('div', null, r.desc),
  );

/** A generated list as sections of their own, one per group. */
function lists(of: 'keys' | 'settings'): HTMLElement[] {
  const section = (title: string, rows: HTMLElement[]) =>
    h('section', null, h('h3', null, title), rows);
  if (of === 'keys') return KEY_GROUPS.map((g) => section(g.title, g.rows.map(keyRow)));
  const rows = settingRows();
  return [...new Set(rows.map((r) => r.group))].map((group) =>
    section(group, rows.filter((r) => r.group === group).map(settingRow)),
  );
}

export function mountDocs(el: HTMLElement): () => void {
  const go = (id: string): void => {
    if (search.value) (search.value = ''), filter();
    drawn.get(id)?.node.scrollIntoView({ block: 'start' });
  };
  const link = (id: string, cls?: string): HTMLButtonElement =>
    h('button', { class: cls ?? 'dlink', onclick: () => go(id) }, TITLES.get(id) ?? id);
  const words = (text: readonly Inline[]) =>
    text.map((t) => (typeof t === 'string' ? t : 'keys' in t ? chord(t.keys) : link(t.to)));
  const block = (b: Exclude<Block, { kind: 'list' }>): HTMLElement =>
    b.kind === 'p'
      ? h('p', null, words(b.text))
      : h(
          'ul',
          null,
          b.items.map((i) => h('li', null, words(i))),
        );
  function drawPart(p: Part): { node: HTMLElement; sections: Drawn[] } {
    const nodes = p.sections.flatMap((s) => {
      const own = s.blocks.filter((b) => b.kind !== 'list');
      const made = s.blocks.flatMap((b) => (b.kind === 'list' ? lists(b.of) : []));
      return [h('section', null, s.heading && h('h3', null, s.heading), own.map(block)), ...made];
    });
    const sections = nodes.map((node) => ({
      node,
      text: `${p.title} ${node.textContent}`.toLowerCase(),
    }));
    return { node: h('div', { class: 'dpart' }, h('h2', null, p.title), nodes), sections };
  }

  const drawn = new Map(GUIDE.map((p) => [p.id, drawPart(p)])); // bound: the guide's parts
  const entries = new Map(GUIDE.map((p) => [p.id, link(p.id, 'dentry')])); // the same
  const count = h('div', { class: 'scount muted' });
  function filter(): void {
    const wanted = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    let found = 0;
    for (const [id, part] of drawn) {
      let any = false;
      for (const s of part.sections) {
        const hit = wanted.every((w) => s.text.includes(w));
        s.node.hidden = !hit;
        if (hit) (any = true), found++;
      }
      part.node.hidden = !any;
      entries.get(id)!.hidden = !any;
    }
    count.hidden = !wanted.length;
    count.textContent = found ? `${found} section${found > 1 ? 's' : ''} found` : 'Nothing found';
  }
  const search = h('input', {
    type: 'search',
    placeholder: 'Search the docs',
    'aria-label': 'Search the docs',
    oninput: () => {
      filter();
      body.scrollIntoView({ block: 'start' }); // the first result, wherever the text was
    },
  });

  const body = h(
    'div',
    { class: 'docs' },
    h('nav', { class: 'dtoc', 'aria-label': 'Contents' }, [...entries.values()]),
    h(
      'div',
      { class: 'dbody' },
      [...drawn.values()].map((d) => d.node),
    ),
  );
  el.replaceChildren(h('div', { class: 'ssearch' }, search, count), body);
  filter();
  // The part being read is marked in the contents: the last one whose top passed the upper fifth of the tile.
  const seen = new Set<Element>(); // bound: the guide's parts
  const io = new IntersectionObserver(
    (changes) => {
      for (const c of changes) c.isIntersecting ? seen.add(c.target) : seen.delete(c.target);
      const now = [...drawn].findLast(([, d]) => seen.has(d.node))?.[0];
      if (now) for (const [id, e] of entries) e.classList.toggle('on', id === now);
    },
    { rootMargin: '0px 0px -80% 0px' },
  );
  for (const d of drawn.values()) io.observe(d.node);
  return () => io.disconnect();
}
