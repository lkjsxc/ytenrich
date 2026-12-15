// Search entry captures: node scripts/capture-search-start.ts <out-dir> [prefix] [profile-dir]. Live youtube.com,
// signed out, 1440×900 then 900×900: Home with the top bar, the search started ("/" opens the search panel under the
// bar's search button, or YouTube's own box in a build without it) with "lofi" typed, and the results it opens. A kept `profile-dir`
// (`YTE_DIST` built it with an older release) shows what a returning user gets.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch, tabs } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/search-start';
const prefix = process.argv[3] ?? 'start';
const profile = process.argv[4] ? resolve(process.argv[4]) : undefined;
mkdirSync(out, { recursive: true });

const { ctx, page, errors } = await launch(
  { introDone: true },
  { desktopUa: true, width: 1440, height: 900, ...(profile ? { profile } : {}) },
);
const shot = (name: string) => page.screenshot({ path: `${out}/${prefix}-${name}.png` });
const own = () =>
  page.evaluate(() => Boolean(document.querySelector('ytenrich-find:not([hidden])')));
try {
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  for (const width of [1440, 900]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('https://www.youtube.com/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('ytenrich-root', { timeout: 60_000 });
    await page.waitForTimeout(4000);
    await shot(`home-${width}`);
    const mine = await own();
    if (mine) await page.keyboard.press('/');
    else await page.click('ytd-masthead input.ytSearchboxComponentInput');
    await page.waitForTimeout(300);
    await page.keyboard.type('lofi', { delay: 90 });
    await page.waitForTimeout(2500);
    await shot(`typed-${width}`);
    const rows = await page.evaluate(
      () =>
        document.querySelector('ytenrich-root')?.shadowRoot?.querySelectorAll('.tsearch .titem')
          .length ?? 0,
    );
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/results\?/, { timeout: 30_000 });
    await page.waitForTimeout(5000);
    await shot(`results-${width}`);
    console.log(
      JSON.stringify({ width, own: mine, rows, tabs: await tabs(page), url: page.url() }),
    );
  }
  console.log(JSON.stringify({ errors }));
} finally {
  await ctx.close();
}
