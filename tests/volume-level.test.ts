import { describe, expect, it } from 'vitest';
import { AUTO_MAX, AUTO_TARGET_DB, autoRaise, nextLoudness } from '../src/shared/volume.ts';

describe('Even out loudness', () => {
  it('raises only quiet tracks, toward the target, at most AUTO_MAX', () => {
    expect(autoRaise(undefined)).toBe(1);
    expect(autoRaise(-14)).toBe(1); // loud: left as YouTube sends it
    expect(autoRaise(AUTO_TARGET_DB)).toBe(1);
    expect(autoRaise(AUTO_TARGET_DB - 0.5)).toBe(1); // within 1 dB: left alone
    expect(autoRaise(AUTO_TARGET_DB - 6)).toBeCloseTo(2, 1);
    expect(autoRaise(-60)).toBe(AUTO_MAX);
  });
  it('skips silence, settles fast at first and slowly after', () => {
    let s: { est: number | undefined; blocks: number } = { est: undefined, blocks: 0 };
    s = nextLoudness(s.est, s.blocks, -80);
    expect(s.est).toBeUndefined();
    for (let i = 0; i < 12; i++) s = nextLoudness(s.est, s.blocks, -30);
    expect(s.est).toBeCloseTo(-30, 5);
    const settled = s.est!;
    s = nextLoudness(s.est, s.blocks, -10); // one loud moment barely moves it
    expect(s.est! - settled).toBeLessThan(1);
    s = nextLoudness(s.est, s.blocks, Number.NaN);
    expect(s.blocks).toBe(13);
  });
});
