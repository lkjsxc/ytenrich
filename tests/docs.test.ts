import { describe, expect, it } from 'vitest';
import { SETTINGS_SCHEMA } from '../src/shared/settings.ts';
import { GUIDE } from '../src/views/docs/guide.ts';
import { type Inline, inline, parseGuide } from '../src/views/docs/parse.ts';
import { chordParts, KEY_GROUPS } from '../src/wm/key-list.ts';

const blocks = GUIDE.flatMap((p) => p.sections.flatMap((s) => s.blocks));
const inlines: Inline[] = blocks.flatMap((b) =>
  b.kind === 'p' ? b.text : b.kind === 'ul' ? b.items.flat() : [],
);

describe('guide text', () => {
  it('reads parts, sections, lists, keys and links', () => {
    const [part] = parseGuide(`
=== home | Home
First.
## Pausing
- [Alt+Shift+↑ / ↓] moves
- see {volume}.
@keys
`);
    expect(part?.sections).toEqual([
      { heading: '', blocks: [{ kind: 'p', text: ['First.'] }] },
      {
        heading: 'Pausing',
        blocks: [
          {
            kind: 'ul',
            items: [
              [{ keys: 'Alt+Shift+↑ / ↓' }, ' moves'],
              ['see ', { to: 'volume' }, '.'],
            ],
          },
          { kind: 'list', of: 'keys' },
        ],
      },
    ]);
    expect(inline('plain')).toEqual(['plain']);
  });
  it('links only to parts it has, each once', () => {
    const ids = GUIDE.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const i of inlines) if (typeof i === 'object' && 'to' in i) expect(ids).toContain(i.to);
  });
  it('names only keys ytenrich has', () => {
    const known = new Set<string>([
      'Enter', // a list's own key
      ...KEY_GROUPS.flatMap((g) => g.rows).flatMap((r) => {
        const { caps, alts } = chordParts(r.keys);
        const mods = caps.slice(0, -1);
        return [r.keys, ...[caps.at(-1) ?? '', ...alts].map((k) => [...mods, k].join('+'))];
      }),
    ]);
    for (const i of inlines)
      if (typeof i === 'object' && 'keys' in i) expect(known).toContain(i.keys);
  });
  it('leaves no markup of another kind in the text', () => {
    for (const i of inlines)
      if (typeof i === 'string') expect(i).not.toMatch(/\*\*|`|^#|[{}[\]]|Post \d/);
  });
  it('has the lists drawn from the keys and the settings', () => {
    expect(blocks.flatMap((b) => (b.kind === 'list' ? [b.of] : []))).toEqual(['keys', 'settings']);
    expect(SETTINGS_SCHEMA.length).toBeGreaterThan(15);
  });
});
