// Part of smoke-browse: where a search starts. ytenrich's top bar (38px, New tab and Search at its right end) stands
// in for YouTube's masthead, and `/` opens the search panel under the bar's search button with its field focused, as
// lava89's tab search: typed, a search for the text first, then YouTube's suggestions, then matching tabs and views.
// Escape closes it, and no tile changed.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { tiles } from './smoke-lib.ts';

export async function checkSearchStart(page: Page, panes: number): Promise<void> {
  await page.mouse.click(5, 300); // the Home tile: nothing focused that takes `/` as a character
  const before = (await tiles(page)).map((t) => t.active ?? '');
  await page.keyboard.press('/');
  await page.keyboard.type('lofi', { delay: 60 });
  const start = await page
    .waitForFunction(
      () => {
        const sh = document.querySelector('ytenrich-root')?.shadowRoot;
        const kinds = [...(sh?.querySelectorAll('.tsearch .titem') ?? [])].map((r) =>
          r.getAttribute('data-kind'),
        );
        const focused = sh?.activeElement?.closest('.tsearch') !== null;
        const panel = sh?.querySelector('.tsearch')?.getBoundingClientRect();
        const button = document
          .querySelector('ytenrich-find button[aria-label=Search]')
          ?.getBoundingClientRect();
        return kinds.includes('youtube')
          ? { kinds, focused, under: Math.round((panel?.right ?? 0) - (button?.right ?? 0)) }
          : null;
      },
      null,
      { timeout: 10_000 },
    )
    .then((h) => h.jsonValue() as Promise<{ kinds: string[]; focused: boolean; under: number }>)
    .catch(() => ({ kinds: [] as string[], focused: false, under: Number.NaN }));
  const box = await page.evaluate(() => ({
    masthead: getComputedStyle(document.querySelector('#masthead-container')!).display,
    bar: document.querySelector('ytenrich-topbar')?.getBoundingClientRect().height ?? 0,
    host: document.querySelector('ytenrich-root')?.getBoundingClientRect().top ?? 0,
  }));
  await page.screenshot({ path: 'tmp/smoke-browse-search-start.png' });
  await page.keyboard.press('Escape');
  const open = await page.locator('ytenrich-root .tsearch').count();
  const front = (await tiles(page)).map((t) => t.active ?? '');
  console.log(JSON.stringify({ searchStart: { ...start, box, open, front } }));
  assert(start.focused, '/ focuses the search panel’s field');
  assert.equal(start.kinds[0], 'search', 'Typed, the first row searches the text');
  assert(start.kinds.includes('youtube'), 'YouTube’s suggestions follow');
  assert(
    Math.abs(start.under) <= 1,
    'The panel hangs under the search button, right edges together',
  );
  assert.equal(box.masthead, 'none', 'ytenrich’s top bar stands in for YouTube’s masthead');
  assert.equal(box.bar, 38, 'The top bar is 38px');
  assert.equal(box.host, 38, 'The tiles start under the top bar');
  assert.equal(open, 0, 'Escape closes the panel');
  assert.deepEqual(front, before, 'Opening search changes no tile');
  assert.equal(front.length, panes, 'Every tile is still there');
}
