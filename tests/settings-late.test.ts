// Settings reach a page late (storage is read after the start) or change while it is open.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { hideOverexposed } from '../src/content/features/hide-overexposed.ts';
import { shorts } from '../src/content/features/shorts.ts';
import { stats } from '../src/content/features/stats.ts';
import { createRuntime, type Runtime } from '../src/content/runtime.ts';
import { SETTINGS_KEY } from '../src/shared/settings.ts';

type Changed = (changes: Record<string, { newValue: unknown }>, area: string) => void;
const HOME = 'https://www.youtube.com/';
const listeners = new Set<Changed>();
let stored: Record<string, unknown> = {};
let rt: Runtime;
let stop = (): void => undefined;

const at = (url: string): void =>
  (window as unknown as { happyDOM: { setURL(url: string): void } }).happyDOM.setURL(url);
const go = (url: string): void => {
  at(url);
  document.dispatchEvent(new Event('yt-navigate-finish'));
};
const change = (value: Record<string, unknown>): void => {
  stored = value;
  for (const fn of [...listeners]) fn({ [SETTINGS_KEY]: { newValue: value } }, 'local');
};
const settled = (ms = 20): Promise<void> => new Promise((done) => setTimeout(done, ms));

beforeEach(() => {
  vi.stubGlobal('chrome', {
    storage: {
      local: { get: async () => ({ [SETTINGS_KEY]: stored }) },
      onChanged: {
        addListener: (fn: Changed) => listeners.add(fn),
        removeListener: (fn: Changed) => listeners.delete(fn),
      },
    },
    runtime: {
      sendMessage: async ({ type }: { type: string }) => {
        if (type === 'record') return { ok: { suppressed: [] } };
        return { ok: type === 'suppressed' && stored.hideMode !== 'off' ? ['overshown1'] : [] };
      },
    },
  });
});
afterEach(() => {
  stop();
  rt.dispose();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([false, true])(
  'a page load on a Short moves it only with shortsAsVideos (%s)',
  async (on) => {
    stored = { shortsAsVideos: on };
    at(`${HOME}shorts/shortvideo1`);
    const replace = vi.spyOn(location, 'replace').mockImplementation(() => undefined);
    rt = createRuntime();
    stop = shorts.start(rt);
    await settled();
    expect(replace.mock.calls.length > 0).toBe(on);
  },
);

/** Home with one over-exposed tile, left for a video and returned to: YouTube shows the same elements again. */
async function backHome(hideMode: 'hide' | 'dim', video: string): Promise<Element> {
  stored = { hideMode };
  at(HOME);
  document.body.innerHTML = `<ytd-rich-item-renderer><h3 title="Shown often"></h3>
    <a id="thumbnail" href="/watch?v=overshown1">Shown often</a></ytd-rich-item-renderer>`;
  rt = createRuntime();
  const off = [hideOverexposed.start(rt), stats.start(rt)];
  stop = () => off.forEach((fn) => fn());
  await settled(350);
  const tile = document.querySelector('ytd-rich-item-renderer') as Element;
  expect(tile.hasAttribute(`ytenrich-${hideMode === 'dim' ? 'dim' : 'hidden'}`)).toBe(true);
  go(`${HOME}watch?v=${video}`);
  go(HOME);
  return tile;
}
it('hiding switched off elsewhere shows the tiles of a page kept from an earlier navigation', async () => {
  const tile = await backHome('hide', 'othervideo');
  expect(tile.hasAttribute('ytenrich-hidden')).toBe(true);
  change({ hideMode: 'off' });
  await settled(350);
  expect(tile.hasAttribute('ytenrich-hidden')).toBe(false);
});
it('a dimmed video that was opened is no longer dimmed on the way back', async () => {
  expect((await backHome('dim', 'overshown1')).hasAttribute('ytenrich-dim')).toBe(false);
});
it('hiding changed to dimming reaches the tiles of a kept page too', async () => {
  const tile = await backHome('hide', 'othervideo');
  change({ hideMode: 'dim' });
  await settled(350);
  expect(tile.hasAttribute('ytenrich-hidden')).toBe(false);
  expect(tile.hasAttribute('ytenrich-dim')).toBe(true);
});
