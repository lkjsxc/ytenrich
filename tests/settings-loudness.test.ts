import { afterEach, expect, it, vi } from 'vitest';
import { loadSettings, patchSettings, SETTINGS_KEY } from '../src/shared/settings.ts';

afterEach(() => vi.unstubAllGlobals());

it('leaves the sound as YouTube’s until Even out loudness is turned on, and keeps that choice', async () => {
  let store: Record<string, unknown> = { [SETTINGS_KEY]: { tabWidth: 120 } }; // set up before the default changed
  const local = {
    get: async () => store,
    set: async (patch: Record<string, unknown>) => void (store = { ...store, ...patch }),
  };
  vi.stubGlobal('chrome', { storage: { local } });
  expect((await loadSettings()).volumeAuto).toBe(false);
  await patchSettings({ volumeAuto: true });
  await patchSettings({ tabWidth: 95 });
  expect(store[SETTINGS_KEY]).toEqual({ volumeAuto: true });
  expect((await loadSettings()).volumeAuto).toBe(true);
});
