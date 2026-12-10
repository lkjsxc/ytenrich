// Search tab field captures: node scripts/capture-search-suggest.ts <out-dir> [prefix] [profile-dir]. Live youtube.com,
// signed out, 1440×900 then 900×900: a search for "lofi" opens its search tab, then its own field is edited to "jazz"
// (the suggestion list under it, where the build has one), ↓ ↓ Enter opens the chosen search, and YouTube's order
// shows the field too. A kept `profile-dir` (`YTE_DIST` built it with an older release) shows a returning user's.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch, searchFor, tabs } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/search-suggest';
const prefix = process.argv[3] ?? 'suggest';
const profile = process.argv[4] ? resolve(process.argv[4]) : undefined;
mkdirSync(out, { recursive: true });

const { ctx, page, errors } = await launch(
  { introDone: true, statsEnabled: true },
  { desktopUa: true, width: 1440, height: 900, ...(profile ? { profile } : {}) },
);
const shot = (name: string) => page.screenshot({ path: `${out}/${prefix}-${name}.png` });
const field = page.locator('ytenrich-search input.squery');
const drop = () =>
  page.evaluate(() => {
    const d = document.querySelector('ytenrich-search')?.shadowRoot?.querySelector('.sdrop');
    return d && getComputedStyle(d).display !== 'none'
      ? [...d.querySelectorAll('.srow')].map((r) => `${r.className.slice(5)}:${r.textContent}`)
      : null;
  });
try {
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  for (const width of [1440, 900]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('https://www.youtube.com/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('ytenrich-root', { timeout: 60_000 });
    await page.waitForTimeout(3000);
    await searchFor(page, 'lofi');
    await page.waitForURL(/\/results\?/, { timeout: 30_000 });
    await page.waitForTimeout(5000);
    await shot(`results-${width}`);
    await field.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('jazz', { delay: 90 });
    await page.waitForTimeout(2000);
    await shot(`typed-${width}`);
    const rows = await drop();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(200);
    await shot(`arrow-${width}`);
    await page.keyboard.press('Enter');
    await page.waitForURL((u) => /search_query=jazz/.test(u.href), { timeout: 30_000 });
    await page.waitForTimeout(5000);
    await shot(`chosen-${width}`);
    const chosen = page.url();
    await page.locator('ytenrich-search button.chip', { hasText: 'YouTube order' }).click();
    await page.waitForTimeout(1500);
    await shot(`youtube-order-${width}`);
    const fieldInOrder = await field.isVisible();
    await page.locator('ytenrich-search button.chip', { hasText: 'For you' }).click();
    console.log(
      JSON.stringify({ width, rows, chosen, fieldInOrder, tabs: await tabs(page) }),
    );
  }
  console.log(JSON.stringify({ errors }));
} finally {
  await ctx.close();
}
