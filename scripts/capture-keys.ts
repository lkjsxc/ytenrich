// Tab search and keys captures: node scripts/capture-keys.ts <out-dir>. Live youtube.com: Alt+Shift+O opens the
// field over the current tile, typing filters it, Enter on the last row searches YouTube; Alt+Shift+→ / W / T act.

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { launch, tabs } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/keys';
mkdirSync(out, { recursive: true });
const { ctx, page } = await launch(
  { introDone: true, thumbnailsEnabled: true },
  { desktopUa: true, width: 1440, height: 900 },
);
try {
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  await page.goto('https://www.youtube.com/', { waitUntil: 'domcontentloaded' });
  await page.locator('ytenrich-root .pane').first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(3000);
  const facts: Record<string, unknown> = { start: await tabs(page) };
  await page
    .locator('ytenrich-root .pane')
    .last()
    .click({ position: { x: 200, y: 200 } });
  await page.keyboard.press('Alt+Shift+O');
  const field = page.locator('ytenrich-root .tsearch input');
  await field.waitFor();
  await page.screenshot({ path: `${out}/palette-empty.png` });
  await field.fill('lofi');
  await page.screenshot({ path: `${out}/palette-typed.png` });
  facts.rows = await page.locator('ytenrich-root .titem').allTextContents();
  await page.keyboard.press('Escape');
  facts.closedByEscape = (await field.count()) === 0;
  await page.keyboard.press('Alt+Shift+ArrowRight');
  facts.afterNext = await tabs(page);
  await page.keyboard.press('Alt+Shift+W');
  facts.afterClose = await tabs(page);
  await page.keyboard.press('Alt+Shift+T');
  facts.afterReopen = await tabs(page);
  await page.keyboard.press('Alt+Shift+O');
  await field.fill('lofi hip hop');
  await page.locator('ytenrich-root .titem', { hasText: 'Search YouTube for' }).click();
  await page.waitForURL(/\/results\?search_query=lofi/, { timeout: 30_000 });
  facts.searched = page.url();
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${out}/after-search.png` });
  const head = page.locator('ytd-search ytd-search-header-renderer');
  facts.chipsHidden = !(await head.isVisible());
  const inner = page.locator('ytenrich-search');
  await inner.locator('.sfilters').click();
  await head.waitFor({ state: 'visible' });
  await page.screenshot({ path: `${out}/filters-open.png` });
  await inner.locator('.squery').fill('jazz piano');
  await inner.locator('.squery').press('Enter');
  await page.waitForURL(/search_query=jazz\+piano/, { timeout: 30_000 });
  facts.requeried = page.url();
  await page.waitForTimeout(3000); // the tab title follows the navigation's end
  facts.pageTab = await page.evaluate(
    () =>
      document.querySelector('ytenrich-root')?.shadowRoot?.querySelector('.tab[data-view="page"]')
        ?.textContent,
  );
  console.log(JSON.stringify(facts, null, 1));
  assert.equal(facts.closedByEscape, true);
  assert.equal(facts.chipsHidden, true);
} finally {
  await ctx.close();
}
