// Home captures: node scripts/capture-home.ts <out-dir> <prefix> [profile-dir] [empty]. Live youtube.com Home at 1440×900 and
// 900×900: opened once so the collector records the feed, then again. With a profile dir the profile is kept, so a
// later build can open the layout and view state an earlier one saved.
import { mkdirSync } from 'node:fs';
import { launch, tiles } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/home';
const prefix = process.argv[3] ?? 'home';
const profile = process.argv[4] || undefined;
const seed = process.argv[5] !== 'empty'; // `empty`: Home as a new signed-out profile first sees it
if (profile) mkdirSync(profile, { recursive: true });
mkdirSync(out, { recursive: true });

const { ctx, page } = await launch(
  { introDone: true, thumbnailsEnabled: true },
  { desktopUa: true, width: 1440, height: 900, ...(profile ? { profile } : {}) },
);
try {
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  // Signed out, a fresh profile's YouTube Home is empty: a search and a video give the collector recommendations.
  const seeds = [
    'https://www.youtube.com/results?search_query=lofi+hip+hop',
    'https://www.youtube.com/results?search_query=bread+recipe',
  ];
  for (const url of seed ? seeds : []) {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(6000);
  }
  for (let i = 0; i < 2; i++) {
    await page.goto('https://www.youtube.com/', { waitUntil: 'domcontentloaded' });
    await page.locator('ytenrich-root .tab.active[data-view=home]').waitFor({ timeout: 60_000 });
    await page.waitForTimeout(8000); // the feed loads and the collector records it
  }
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${out}/${prefix}-1440x900.png` });
  const cards = await page.evaluate(() =>
    [
      ...(document
        .querySelector('ytenrich-root')
        ?.shadowRoot?.querySelectorAll('.body[data-view="home"] .hpart') ?? []),
    ].map((p) => p.querySelectorAll('.rcard, .ccard').length),
  );
  console.log(JSON.stringify({ prefix, tiles: await tiles(page), homeParts: cards }));
  if (!seed) process.exit(0);
  // A video from Home's list: the Player comes forward in the main tile, the side pane stays as it is.
  await page
    .locator('ytenrich-root .body[data-view="home"] a.rcard[href*="/watch"]')
    .first()
    .click();
  await page.waitForURL((u) => u.pathname === '/watch');
  await page.waitForTimeout(8000);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${out}/${prefix}-watch-1440x900.png` });
  await page.goto('https://www.youtube.com/', { waitUntil: 'domcontentloaded' });
  await page.locator('ytenrich-root .tab.active[data-view=home]').waitFor({ timeout: 60_000 });
  await page.waitForTimeout(4000);
  await page.setViewportSize({ width: 900, height: 900 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${prefix}-900x900.png` });
} finally {
  await ctx.close();
}
