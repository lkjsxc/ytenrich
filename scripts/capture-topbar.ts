// Top bar captures: node scripts/capture-topbar.ts <out-dir> [prefix] [profile-dir]. Live youtube.com, signed out:
// Home at 1440, 900 and 560 wide (light), 1440 dark, the account menu (⋮ signed out) opened from the bar, ☰ (the
// guide tile), the logo back Home from a search, and Settings → Top bar and Search off. A build without the bar
// (`YTE_DIST`) gives the before pictures of the same moments where they exist.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch, searchFor, tabs } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/topbar';
const prefix = process.argv[3] ?? 'top';
const profile = process.argv[4] ? resolve(process.argv[4]) : undefined;
mkdirSync(out, { recursive: true });

const run = async (dark: boolean) => {
  const { ctx, page, sw, errors } = await launch(
    { introDone: true },
    { desktopUa: true, width: 1440, height: 900, dark, ...(profile ? { profile } : {}) },
  );
  const shot = (name: string) => page.screenshot({ path: `${out}/${prefix}-${name}.png` });
  const bar = () =>
    page.evaluate(() => {
      const el = document.querySelector('ytenrich-topbar');
      const r = el?.getBoundingClientRect();
      const host = document.querySelector('ytenrich-root')?.getBoundingClientRect();
      return {
        bar: r ? [r.left, r.top, r.width, r.height].map(Math.round).join(',') : null,
        hostTop: host ? Math.round(host.top) : null,
        masthead: document.querySelector<HTMLElement>('#masthead-container')?.offsetHeight ?? 0,
        actions: [...(el?.querySelectorAll('.end > *') ?? [])].map(
          (a) => a.getAttribute('aria-label') ?? a.textContent,
        ),
        overflow: el ? el.scrollWidth > el.clientWidth : null,
      };
    });
  try {
    await ctx.addCookies([
      {
        name: 'PREF',
        value: `hl=en&gl=US${dark ? '&f6=400' : ''}`,
        domain: '.youtube.com',
        path: '/',
      },
    ]);
    await page.goto('https://www.youtube.com/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('ytenrich-root', { timeout: 60_000 });
    await page.waitForTimeout(4000);
    if (dark) {
      await shot('home-dark-1440');
      console.log(JSON.stringify({ dark, ...(await bar()) }));
      return;
    }
    for (const width of [1440, 900, 560]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(800);
      await shot(`home-${width}`);
      console.log(JSON.stringify({ width, ...(await bar()) }));
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(500);
    const menu = page.locator('ytenrich-topbar .end .act').last();
    if (await menu.count()) {
      await menu.click();
      await page.waitForTimeout(1500);
      await shot('menu-1440');
      const pop = await page.evaluate(() => {
        const d = [...document.querySelectorAll('ytd-popup-container tp-yt-iron-dropdown')].find(
          (x) => getComputedStyle(x).display !== 'none',
        );
        const r = d?.getBoundingClientRect();
        return r ? [r.left, r.top, r.width, r.height].map(Math.round).join(',') : null;
      });
      await menu.click(); // the same button closes it
      await page.waitForTimeout(600);
      const closed = await page.evaluate(
        () =>
          ![...document.querySelectorAll('ytd-popup-container tp-yt-iron-dropdown')].some(
            (x) => getComputedStyle(x).display !== 'none',
          ),
      );
      console.log(JSON.stringify({ menu: pop, closedBySecondPress: closed }));
      await page.click('ytenrich-topbar .guide');
      await page.waitForTimeout(1500);
      await shot('guide-1440');
      console.log(JSON.stringify({ guide: await tabs(page) }));
      await page.click('ytenrich-topbar .guide');
    }
    await searchFor(page, 'lofi');
    await page.waitForURL(/\/results\?/, { timeout: 30_000 });
    await page.waitForTimeout(4000);
    await shot('results-1440');
    const logo = page.locator('ytenrich-topbar .logo');
    if (await logo.count()) {
      await logo.click();
      await page.waitForURL((u) => u.pathname === '/', { timeout: 30_000 });
      await page.waitForTimeout(2500);
      console.log(JSON.stringify({ logoHome: page.url(), tabs: await tabs(page) }));
      await sw.evaluate(() =>
        chrome.storage.local.set({ settings: { introDone: true, ownSearch: false } }),
      );
      await page.waitForTimeout(2000);
      await shot('setting-off-1440');
      console.log(JSON.stringify({ settingOff: await bar() }));
    }
    console.log(JSON.stringify({ errors }));
  } finally {
    await ctx.close();
  }
};
await run(false);
await run(true);
