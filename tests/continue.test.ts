import { describe, expect, it } from 'vitest';
import {
  clock,
  forget,
  MAX_UNFINISHED,
  parseUnfinished,
  remember,
  resumeUrl,
  type Unfinished,
  unfinished,
} from '../src/shared/continue.ts';
import { leftAgo } from '../src/views/continue.ts';

const item = (id: string, t = 60, duration = 600, at = 1): Unfinished => ({
  id,
  title: `T ${id}`,
  channel: 'C',
  t,
  duration,
  at,
});

describe('Continue', () => {
  it('keeps begun, unfinished, finite videos only', () => {
    expect(unfinished(60, 600)).toBe(true);
    expect(unfinished(5, 600)).toBe(false);
    expect(unfinished(580, 600)).toBe(false);
    expect(unfinished(60, Number.POSITIVE_INFINITY)).toBe(false);
    expect(unfinished(60, Number.NaN)).toBe(false);
  });
  it('puts the latest first, once per video, bounded; a finished one leaves', () => {
    let list = remember([item('aaaaaa'), item('bbbbbb')], item('bbbbbb', 90));
    expect(list.map((u) => [u.id, u.t])).toEqual([
      ['bbbbbb', 90],
      ['aaaaaa', 60],
    ]);
    list = remember(list, item('aaaaaa', 595));
    expect(list.map((u) => u.id)).toEqual(['bbbbbb']);
    for (let i = 0; i < 40; i++) list = remember(list, item(`vid${String(i).padStart(4, '0')}`));
    expect(list).toHaveLength(MAX_UNFINISHED);
    expect(forget(list, list[0]!.id)).toHaveLength(MAX_UNFINISHED - 1);
  });
  it('drops malformed stored entries', () => {
    expect(parseUnfinished([item('aaaaaa'), { id: 'x' }, null, 'no'])).toEqual([item('aaaaaa')]);
    expect(parseUnfinished('nope')).toEqual([]);
  });
  it('formats times and the resume address', () => {
    expect(clock(75)).toBe('1:15');
    expect(clock(3725)).toBe('1:02:05');
    expect(resumeUrl({ id: 'dQw4w9WgXcQ', t: 75.8 })).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=72s',
    );
    const now = Date.UTC(2026, 11, 8, 12);
    expect(leftAgo(now - 20_000, now)).toBe('just now');
    expect(leftAgo(now - 12 * 60_000, now)).toBe('12 min ago');
    expect(leftAgo(now - 3 * 3_600_000, now)).toBe('3 h ago');
    expect(leftAgo(now - 30 * 3_600_000, now)).toBe('yesterday');
    expect(leftAgo(now - 5 * 86_400_000, now)).toBe('5 days ago');
  });
});
