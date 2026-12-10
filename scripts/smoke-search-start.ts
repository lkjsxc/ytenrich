// Part of smoke-browse: the Search tab stands in for YouTube's search box. `/` brings it forward with its field
// focused, it suggests while typing, and ytenrich's top bar (with the Search button) stands in for the masthead.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { tiles } from './smoke-lib.ts';

export async function checkSearchStart(page: Page, panes: number): Promise<void> {
  await page.mouse.click(5, 300); // the Home tile: nothing focused that takes `/` as a character
  await page.keyboard.press('/');
  await page.keyboard.type('lofi', { delay: 60 });
  const start = await page
    .waitForFunction(
      () => {
        const sh = document.querySelector('ytenrich-root')?.shadowRoot;
        const rows = sh?.querySelectorAll('.sstart .srow').length ?? 0;
        const focused = Boolean(sh?.activeElement?.classList.contains('squery'));
        return rows > 0 ? { rows, focused } : null;
      },
      null,
      { timeout: 10_000 },
    )
    .then((h) => h.jsonValue() as Promise<{ rows: number; focused: boolean }>)
    .catch(() => ({ rows: 0, focused: false }));
  const box = await page.evaluate(() => ({
    masthead: getComputedStyle(document.querySelector('#masthead-container')!).display,
    bar: document.querySelector('ytenrich-topbar')?.getBoundingClientRect().height ?? 0,
    host: document.querySelector('ytenrich-root')?.getBoundingClientRect().top ?? 0,
  }));
  const front = (await tiles(page)).map((t) => t.active ?? '');
  console.log(JSON.stringify({ searchStart: { ...start, box, front } }));
  assert(start.focused, '/ focuses the Search tab’s field');
  assert(start.rows > 0, 'The Search tab suggests while typing');
  assert.equal(box.masthead, 'none', 'ytenrich’s top bar stands in for YouTube’s masthead');
  assert.equal(box.bar, 38, 'The top bar is 38px');
  assert.equal(box.host, 38, 'The tiles start under the top bar');
  assert(front.includes('search'), 'Search comes forward');
  assert.equal(front.length, panes, 'Search opens in a tile that exists');
  await page.screenshot({ path: 'tmp/smoke-browse-search-start.png' });
}
