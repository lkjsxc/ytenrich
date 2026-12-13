// Vertical tabs and the Keys tab, live: node scripts/capture-vtabs.ts <out-dir> [dark]. Signed out, 1440×900: the main
// tile's … menu (each item's key at its right) turns on Vertical tabs; a search and a video join the column; a press
// in another tile greys the column's mark; a tab dragged up the column moves there; narrowed under 520px the column
// becomes a rail of marks; the menu's Keys opens the key list; a double-click on a bar's empty space, in a row of tabs
// and below the rail's, opens a New tab there.
import { mkdirSync } from 'node:fs';
import { launch, searchFor, tabs } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/vtabs';
const dark = process.argv[3] === 'dark';
const pre = dark ? 'dark' : 'light';
mkdirSync(out, { recursive: true });
const { ctx, page, errors } = await launch(
  { introDone: true, statsEnabled: true },
  { desktopUa: true, width: 1440, height: 900, dark },
);
const shot = (name: string) => page.screenshot({ path: `${out}/${pre}-${name}.png` });
const root = page.locator('ytenrich-root');
const main = root.locator('.pane', { has: page.locator('.tab[data-view="home"]') });
const facts: Record<string, unknown> = {};
const menu = async (pane: typeof main, item: string): Promise<void> => {
  await pane.locator('.icon[title="Pane menu"]').click();
  await page.waitForTimeout(300);
  await root.locator('.menu button', { hasText: item }).click();
  await page.waitForTimeout(800);
};
try {
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  await page.goto('https://www.youtube.com/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('ytenrich-root .pane', { timeout: 60_000 });
  await page.waitForTimeout(4000);
  facts.dark = await page.evaluate(() => document.documentElement.hasAttribute('dark'));
  await main.locator('.icon[title="Pane menu"]').click();
  await page.waitForTimeout(300);
  facts.menu = await root.locator('.menu button').allTextContents();
  await shot('menu');
  await root.locator('.menu button', { hasText: 'Vertical tabs' }).click();
  await page.waitForTimeout(800);
  facts.vtabs = await root.locator('.pane.vtabs').count();
  await searchFor(page, 'lofi girl');
  await page.waitForURL(/\/results\?/, { timeout: 30_000 });
  await page.waitForTimeout(5000);
  await page.locator('ytenrich-search a.rcard').first().click();
  await page.waitForURL(/\/watch\?/, { timeout: 30_000 });
  await page.waitForTimeout(8000);
  const column = root.locator('.pane.vtabs');
  facts.column = {
    tabs: await tabs(page),
    strip: await column.locator('.strip').evaluate((s) => s.getBoundingClientRect().width),
  };
  await shot('column');
  const other = root.locator('.pane:not(.vtabs)').last();
  await other.locator('.tab.active').click();
  await page.waitForTimeout(500);
  facts.curElsewhere = (await column.getAttribute('class'))?.includes('cur') === false;
  await shot('column-not-current');
  // Drag the column's last tab to the top of its tabs.
  const items = column.locator('.strip > .tab');
  const last = (await items.last().boundingBox())!;
  const first = (await items.first().boundingBox())!;
  await page.mouse.move(last.x + 40, last.y + last.height / 2);
  await page.mouse.down();
  await page.mouse.move(first.x + 40, first.y + 6, { steps: 8 });
  await shot('column-drag');
  await page.mouse.up();
  await page.waitForTimeout(800);
  facts.dragged = await items.evaluateAll((t) => t.map((x) => (x as HTMLElement).dataset.view));
  await column.locator('.strip > .tab').first().click();
  for (let i = 0; i < 6; i++) await page.keyboard.press('Alt+Shift+Minus');
  await page.waitForTimeout(800);
  facts.rail = await column
    .locator('.strip')
    .evaluate((s) => Math.round(s.getBoundingClientRect().width));
  await shot('rail');
  await menu(other, 'Keys');
  facts.keys = await root.locator('.keys .krow').count();
  await shot('keys');
  // Double-click the bar's empty space: right of a row's last child, below a column's.
  const dblEmpty = async (pane: typeof main): Promise<number> => {
    const bar = pane.locator('.strip');
    const b = (await bar.boundingBox())!;
    const end = (await bar.locator(':scope > *').last().boundingBox())!;
    const down = (await pane.getAttribute('class'))?.includes('vtabs');
    const x = down ? b.x + b.width / 2 : (end.x + end.width + b.x + b.width) / 2;
    const y = down ? (end.y + end.height + b.y + b.height) / 2 : b.y + b.height / 2;
    await page.mouse.dblclick(x, y);
    await page.waitForTimeout(800);
    return pane.locator('.strip > .tab[data-view^="new"]').count();
  };
  facts.dblRow = await dblEmpty(other);
  facts.dblRowActive = await other.locator('.tab.active').getAttribute('data-view');
  await shot('dblclick-row');
  facts.dblColumn = await dblEmpty(column);
  facts.dblColumnActive = await column.locator('.tab.active').getAttribute('data-view');
  await shot('dblclick-column');
  facts.errors = errors;
  console.log(JSON.stringify(facts, null, 1));
} finally {
  await ctx.close();
}
