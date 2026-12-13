import { describe, expect, it } from 'vitest';
import { chordParts, KEY_GROUPS } from '../src/wm/key-list.ts';
import { ACTIONS } from '../src/wm/wm-keys.ts';

const NAMES: Record<string, string> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Enter: 'Enter',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
};
const keyName = (code: string): string => NAMES[code] ?? code.replace(/^Key/, '');

describe('key list', () => {
  const rows = KEY_GROUPS.flatMap((g) => g.rows);
  it('lists every Alt+Shift key the WM handles', () => {
    const listed = new Set(
      rows
        .filter((r) => r.keys.startsWith('Alt+Shift+'))
        .flatMap((r) => {
          const { caps, alts } = chordParts(r.keys);
          return [caps.at(-1) ?? '', ...alts];
        }),
    );
    for (const code of Object.keys(ACTIONS)) expect(listed, code).toContain(keyName(code));
  });
  it('splits a chord into caps and alternatives', () => {
    expect(chordParts('Alt+Shift+- / =')).toEqual({ caps: ['Alt', 'Shift', '-'], alts: ['='] });
    expect(chordParts('/')).toEqual({ caps: ['/'], alts: [] });
  });
});
