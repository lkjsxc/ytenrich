import { IDBFactory } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';
import { forget, recommend, touch } from '../src/background/recommend.ts';
import * as ranking from '../src/shared/recommend.ts';
import { emptyStat } from '../src/shared/stats-rules.ts';

it('keeps an unaffected ranking and drops every dismissed row from later pages', async ({
  onTestFinished,
}) => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  onTestFinished(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const now = 1_800_000_000_000;
  vi.spyOn(Date, 'now').mockReturnValue(now);
  const ranked = ['a', 'x', 'b', 'x'].map((id) => emptyStat(id, now));
  vi.spyOn(ranking, 'rankNewest').mockReturnValueOnce(ranked);
  const slice = vi.spyOn(ranked, 'slice');
  const query = {
    kinds: ['video'] as const,
    channel: '',
    group: false,
    opened: false,
    order: 'newest' as const,
    text: '',
  };
  const sup = () => false;
  const first = await recommend(query, 2, sup);
  touch();
  forget('absent');
  expect(await recommend(query, 2, sup, true)).toEqual(first);
  expect(slice).toHaveBeenCalledTimes(2);

  forget('x');
  forget('x');
  const more = await recommend(query, 4, sup, true);
  expect(more.rows.map((v) => v.id)).toEqual(['a', 'b']);
  expect(more.more).toBe(false);
  expect(first.rows.map((v) => v.id)).toEqual(['a', 'x']);
  expect(first.more).toBe(true);
});
