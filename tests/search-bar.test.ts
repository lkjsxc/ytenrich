import { afterEach, expect, it, vi } from 'vitest';
import { SEARCHES_KEY } from '../src/shared/search-protocol.ts';
import { DEFAULT_SETTINGS, type Settings } from '../src/shared/settings.ts';
import { createSignal } from '../src/shared/signal.ts';
import { createSearchBar } from '../src/views/search-bar.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const tick = () => new Promise((r) => setTimeout(r, 0));

/** A search tab's head with two recent searches and one channel you open; no YouTube (no scanner). */
async function setup() {
  vi.stubGlobal('chrome', {
    storage: {
      local: { get: async () => ({ [SEARCHES_KEY]: ['lofi girl', 'jazz piano'] }), set: vi.fn() },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  });
  const search = vi.fn();
  const channel = vi.fn();
  const env = {
    call: vi.fn(async () => [
      { name: 'Lofi Records', opened: 3 },
      { name: 'Jazz Hop Cafe', opened: 1, id: 'UCSJ4gkVC6NrvII8umztf0Ow' },
    ]),
    settings: createSignal<Settings>({ ...DEFAULT_SETTINGS, statsEnabled: true }),
    scanner: undefined,
  } as never;
  const bar = createSearchBar({ setMode: vi.fn(), search, channel, filters: vi.fn() }, env, true);
  document.body.append(bar.el);
  bar.update(true, 'cats', false, false);
  const field = bar.el.querySelector('input')!;
  const drop = bar.el.querySelector<HTMLElement>('.sdrop')!;
  const key = (k: string) =>
    field.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  const type = async (text: string) => {
    field.value = text;
    field.dispatchEvent(new Event('input'));
    await tick();
  };
  field.focus();
  await tick();
  return { bar, field, drop, key, type, search, channel };
}

it('opens Search’s list under a search tab’s field only while typing', async () => {
  const { drop, type, key, field } = await setup();
  expect(drop.hidden).toBe(true); // focus alone leaves the results in view
  await type('lo');
  expect(drop.hidden).toBe(false);
  const rows = [...drop.querySelectorAll('.srow')].map((r) => [r.className, r.textContent]);
  expect(rows).toEqual([
    ['srow recent', 'lofi girl'],
    ['srow channel', 'Lofi RecordsChannel'],
  ]);
  key('Escape');
  expect(drop.hidden).toBe(true);
  expect(field.value).toBe('lo'); // Escape closes the list, keeping the text
  key('ArrowDown');
  expect(drop.hidden).toBe(false);
  field.dispatchEvent(new Event('blur'));
  expect(drop.hidden).toBe(true);
});

it('searches the row the arrows chose, or the typed text', async () => {
  const { type, key, search, drop } = await setup();
  await type('lo');
  key('ArrowDown');
  key('ArrowDown');
  expect(drop.querySelector('.srow.at')?.textContent).toContain('Lofi Records');
  key('Enter');
  expect(search).toHaveBeenLastCalledWith('Lofi Records', false);
  expect(drop.hidden).toBe(true);
  key('Enter'); // the list is closed: the field's text
  expect(search).toHaveBeenLastCalledWith('lo', false);
});

it('a row clicked searches it; a channel row whose id is known opens the channel', async () => {
  const { type, search, channel, drop } = await setup();
  await type('ja');
  const rows = [...drop.querySelectorAll<HTMLElement>('.srow')];
  expect(rows.map((r) => r.textContent)).toEqual(['jazz piano', 'Jazz Hop CafeGo to channel']);
  rows[0]!.querySelector('button')!.click();
  expect(search).toHaveBeenCalledWith('jazz piano', false);
  rows[1]!.querySelector('button')!.click();
  expect(channel).toHaveBeenCalledWith('UCSJ4gkVC6NrvII8umztf0Ow');
  expect(search).toHaveBeenCalledTimes(1);
});
