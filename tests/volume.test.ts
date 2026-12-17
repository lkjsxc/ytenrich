import { describe, expect, it } from 'vitest';
import {
  clampBoost,
  fromSlider,
  gainFactor,
  heard,
  readVolume,
  splitVolume,
  stepVolume,
  toSlider,
  writeVolume,
} from '../src/shared/volume.ts';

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

describe('one volume, 0–1200%', () => {
  it('is YouTube’s own volume up to 100%, then YouTube’s at 100% and the boost', () => {
    expect(splitVolume(0)).toEqual({ player: 0, boost: 100 });
    expect(splitVolume(37)).toEqual({ player: 37, boost: 100 });
    expect(splitVolume(100)).toEqual({ player: 100, boost: 100 });
    expect(splitVolume(410)).toEqual({ player: 100, boost: 400 });
    expect(heard({ volume: 37, muted: false }, 100)).toBe(37);
    expect(heard({ volume: 50, muted: false }, 400)).toBe(200);
    expect(heard({ volume: 50, muted: true }, 400)).toBe(0);
  });
  it('reads and writes YouTube’s volume; absent is its default, 100', () => {
    expect(readVolume(null)).toEqual({ volume: 100, muted: false });
    expect(readVolume('37')).toEqual({ volume: 37, muted: false });
    expect(readVolume('0 muted')).toEqual({ volume: 0, muted: true });
    expect(readVolume('loud')).toEqual({ volume: 100, muted: false });
    expect(writeVolume({ volume: 36.6, muted: true })).toBe('37 muted');
  });
  it('gives the slider’s first half to 0–100% and its second to 100–1200%, both ways', () => {
    expect(fromSlider(0)).toBe(0);
    expect(fromSlider(42)).toBe(42);
    expect(fromSlider(100)).toBe(100);
    expect(fromSlider(200)).toBe(1200);
    for (const p of [0, 42, 100, 200, 400, 800, 1200]) expect(fromSlider(toSlider(p))).toBe(p);
  });
  it('steps by key: 5% up to 100%, 25% past it, within 0–1200%', () => {
    expect(stepVolume(97, 1)).toBe(100);
    expect(stepVolume(100, 1)).toBe(125);
    expect(stepVolume(125, -1)).toBe(100);
    expect(stepVolume(100, -1)).toBe(95);
    expect(stepVolume(2, -1)).toBe(0);
    expect(stepVolume(1200, 1)).toBe(1200);
  });
});
