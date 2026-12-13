import { afterEach, expect, it } from 'vitest';
import * as L from '../src/wm/layout.ts';
import { chordOf, mountTabNumbers, numbered, tabTip } from '../src/wm/tab-number.ts';

let off: (() => void) | undefined;
afterEach(() => off?.());

const tabs = Array.from({ length: 10 }, (_, i) => `t${i + 1}`);
const p = L.pane(tabs);

it('numbers the first eight tabs, and 9 is the last', () => {
  expect(numbered(p, 1)).toBe('t1');
  expect(numbered(p, 8)).toBe('t8');
  expect(numbered(p, 9)).toBe('t10');
  expect(numbered(L.pane(['a', 'b']), 3)).toBeUndefined();
  expect(numbered(L.pane(['a', 'b']), 9)).toBe('b');
});

it('shows the chord in the tooltip, where the tab has one', () => {
  expect(chordOf(0, 10)).toBe('Ctrl+Alt+Shift+1');
  expect(chordOf(8, 10)).toBeUndefined();
  expect(chordOf(9, 10)).toBe('Ctrl+Alt+Shift+9');
  expect(tabTip(L.split('row', [L.pane(['x']), p]), 't2', 'Home')).toBe('Home  Ctrl+Alt+Shift+2');
  expect(tabTip(p, 'gone', 'Home')).toBe('Home');
});

it('brings the tab forward on Ctrl+Alt+Shift+digit, and leaves other chords alone', () => {
  const picked: string[] = [];
  off = mountTabNumbers(
    () => p,
    (v) => picked.push(v),
  );
  const press = (code: string, ctrlKey = true) => {
    const e = new KeyboardEvent('keydown', {
      code,
      ctrlKey,
      altKey: true,
      shiftKey: true,
      cancelable: true,
    });
    window.dispatchEvent(e);
    return e.defaultPrevented;
  };
  expect(press('Digit3')).toBe(true);
  expect(press('Digit9')).toBe(true);
  expect(press('Digit2', false)).toBe(false); // Alt+Shift+2 is a workspace
  expect(press('KeyJ')).toBe(false);
  expect(picked).toEqual(['t3', 't10']);
});
