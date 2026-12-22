// The Docs tab, live: node scripts/capture-docs.ts <out-dir> [dark]. Signed out on a watch page, 1440×900: the default
// layout holds it in the right column (contents above the text), a contents entry goes to its part, a search keeps the
// sections that hold every word, a link leaves the search; maximized, the contents stand beside the text and mark the
// part being read; then a narrow window, and Docs from a tile's … menu.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { launch } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/docs';
const dark = process.argv[3] === 'dark';
mkdirSync(out, { recursive: true });
const { ctx, page, errors } = await launch(
  { introDone: true },
  { desktopUa: true, width: 1440, height: 900, dark },
);
const shot = (name: string) =>
  page.screenshot({ path: `${out}/${dark ? 'dark' : 'light'}-${name}.png` });
const root = page.locator('ytenrich-root');
const docs = root.locator('.view:has(.docs)');
const field = docs.locator('input[type=search]');
const top = (text: string) =>
  docs
    .locator('.dpart > h2', { hasText: text })
    .evaluate((e) => Math.round(e.getBoundingClientRect().top));
const facts: Record<string, unknown> = {};
try {
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  await page.goto('https://www.youtube.com/watch?v=dQw4w9WgXcQ', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('ytenrich-root .pane', { timeout: 60_000 });
  await page.waitForTimeout(4000);
  await root.locator('.tab[data-view="docs"]').click();
  await page.waitForTimeout(600);
  facts.parts = await docs.locator('.dpart').count();
  await shot('column');
  await docs.locator('.dentry', { hasText: 'Volume' }).click();
  await page.waitForTimeout(400);
  facts.volumeTop = await top('Volume');
  await shot('column-volume');
  await field.fill('home pause');
  await page.waitForTimeout(300);
  facts.search = await docs.locator('.scount').textContent();
  facts.searchParts = await docs.locator('.dpart:visible > h2').allTextContents();
  facts.firstTop = await top(((facts.searchParts as string[])[0] ?? '') as string);
  await shot('search');
  await docs.locator('.dlink:visible, .dentry:visible').first().click();
  assert.equal(await field.inputValue(), '', 'A link leaves the search');
  assert.equal(await docs.locator('.dpart:visible').count(), facts.parts);
  await page.keyboard.press('Alt+Shift+F');
  await page.waitForTimeout(500);
  await docs.locator('.dentry', { hasText: 'Settings' }).click();
  await page.waitForTimeout(500);
  facts.marked = await docs.locator('.dentry.on').allTextContents();
  await shot('wide-settings');
  await docs.locator('.dentry').nth(1).click();
  await page.waitForTimeout(500);
  await shot('wide');
  await page.keyboard.press('Alt+Shift+F');
  await page.setViewportSize({ width: 600, height: 900 });
  await page.waitForTimeout(1500);
  await shot('narrow');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(800);
  await docs.locator('xpath=ancestor::*[contains(@class,"pane")][1]').first().waitFor();
  await page.keyboard.press('Alt+Shift+W');
  await page.waitForTimeout(500);
  assert.equal(await docs.count(), 0, 'Closed');
  await root.locator('.icon[title="Pane menu"]').first().click();
  await root.locator('.menu button', { hasText: 'Docs' }).click();
  await page.waitForTimeout(600);
  assert(await docs.isVisible(), 'The … menu opens Docs');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(facts, null, 1));
} finally {
  await ctx.close();
}
