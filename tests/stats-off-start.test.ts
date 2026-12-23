import { expect, it, vi } from 'vitest';
import { stats } from '../src/content/features/stats.ts';
import { createRuntime } from '../src/content/runtime.ts';

it.each([
  [false, 0],
  [true, 1],
])('a watch page loaded with stats stored as %s records %i opens', async (statsEnabled, opens) => {
  history.replaceState(null, '', '/watch?v=abcdefghijk');
  const sent = vi.fn(async (_message: { type: string }) => ({ ok: null }));
  vi.stubGlobal('chrome', {
    runtime: { sendMessage: sent },
    storage: {
      local: { get: async () => ({ settings: statsEnabled ? {} : { statsEnabled } }) },
      onChanged: { addListener: () => {}, removeListener: () => {} },
    },
  });
  const rt = createRuntime();
  const dispose = stats.start(rt);
  await vi.waitFor(() => expect(rt.settings.get().statsEnabled).toBe(statsEnabled));
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(sent.mock.calls.filter(([m]) => m.type === 'opened')).toHaveLength(opens);
  dispose();
  rt.dispose();
  vi.unstubAllGlobals();
});
