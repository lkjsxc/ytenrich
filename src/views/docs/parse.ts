// The guide's text format, read into parts and sections (pure; tests/docs.test.ts). Text stays plain so it can be
// written and corrected as text: `=== id | Title` starts a part, `## Heading` a section, `- ` a list item, any other
// line is a paragraph. Inline, `[Alt+Shift+N]` is a key chord and `{home}` a link to another part. `@keys` and
// `@settings` stand for the lists drawn from the key list and the settings schema (index.ts), so those cannot drift.
export type Inline = string | { readonly keys: string } | { readonly to: string };
export type Block =
  | { readonly kind: 'p'; readonly text: readonly Inline[] }
  | { readonly kind: 'ul'; readonly items: readonly (readonly Inline[])[] }
  | { readonly kind: 'list'; readonly of: 'keys' | 'settings' };
export type Section = { readonly heading: string; readonly blocks: readonly Block[] };
export type Part = {
  readonly id: string;
  readonly title: string;
  readonly sections: readonly Section[];
};

const INLINE = /\[([^\]\s]+(?: \/ [^\]\s]+)*)\]|\{([a-z]+)\}/g;

export function inline(text: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push(m[1] ? { keys: m[1] } : { to: m[2] ?? '' });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

type Draft = { heading: string; blocks: Block[] };
export function parseGuide(text: string): Part[] {
  const parts: { id: string; title: string; sections: Draft[] }[] = [];
  let section: Draft | undefined;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const part = /^=== (\w+) \| (.+)$/.exec(line);
    if (part) {
      section = { heading: '', blocks: [] };
      parts.push({ id: part[1] ?? '', title: part[2] ?? '', sections: [section] });
    } else if (!line || !section) {
    } else if (line.startsWith('## ')) {
      section = { heading: line.slice(3), blocks: [] };
      parts.at(-1)?.sections.push(section);
    } else if (line === '@keys' || line === '@settings') {
      section.blocks.push({ kind: 'list', of: line === '@keys' ? 'keys' : 'settings' });
    } else if (line.startsWith('- ')) {
      const last = section.blocks.at(-1);
      const item = inline(line.slice(2));
      if (last?.kind === 'ul') section.blocks[section.blocks.length - 1] = add(last, item);
      else section.blocks.push({ kind: 'ul', items: [item] });
    } else section.blocks.push({ kind: 'p', text: inline(line) });
  }
  return parts.map((p) => ({
    ...p,
    sections: p.sections.filter((s) => s.heading || s.blocks.length),
  }));
}
const add = (ul: Extract<Block, { kind: 'ul' }>, item: Inline[]): Block => ({
  kind: 'ul',
  items: [...ul.items, item],
});
