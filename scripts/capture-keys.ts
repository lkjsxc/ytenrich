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
  console.log(JSON.stringify(facts, null, 1));
  assert.equal(facts.closedByEscape, true);
} finally {
  await ctx.close();
}
