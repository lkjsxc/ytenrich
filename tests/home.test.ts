import { describe, expect, it } from 'vitest';
import type * as L from '../src/wm/layout.ts';
import { homePreset } from '../src/wm/presets.ts';

const shape = (n: L.LayoutNode): unknown =>
  n.type === 'pane' ? n.tabs.join('|') : { [n.dir]: n.children.map(shape) };

describe('home preset', () => {
  it('lands on Continue, recommended Videos and Shorts at every width', () => {
    expect(shape(homePreset(1600))).toEqual({
      row: [
        { col: ['continue', 'history|guide'] },
        'recommended|stats|settings|log',
        'recommended-shorts',
      ],
    });
    expect(shape(homePreset(1000))).toEqual({
      row: [
        { col: ['continue', 'history|guide'] },
        'recommended|recommended-shorts|stats|settings|log',
      ],
    });
    expect(shape(homePreset(700))).toEqual({
      col: ['continue', 'recommended|recommended-shorts|guide|history|stats|settings|log'],
    });
  });
});
