import { describe, expect, it } from 'vitest';
import { clampBoost, gainFactor } from '../src/shared/volume.ts';

describe('volume boost', () => {
  it('keeps the percent in whole steps within 100–1200', () => {
    expect(clampBoost(0)).toBe(100);
    expect(clampBoost(310)).toBe(300);
    expect(clampBoost(5000)).toBe(1200);
    expect(clampBoost(Number.NaN)).toBe(100);
  });
  it('reads the attribute as a factor, anything else as no boost', () => {
    expect(gainFactor('4')).toBe(4);
    expect(gainFactor('12')).toBe(12);
    expect(gainFactor('99')).toBe(12);
    expect(gainFactor('0.5')).toBe(1);
    expect(gainFactor(null)).toBe(1);
    expect(gainFactor('')).toBe(1);
    expect(gainFactor('loud')).toBe(1);
  });
});
