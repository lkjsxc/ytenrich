// Channel suggestions, live: node scripts/capture-channel-suggest.ts <out-dir> [prefix] [profile-dir]. Signed out,
// 1440×900 then 900×900: a search for "lofi girl" (results link each channel by id, which is recorded), then a click
// on a Lofi Girl result plays it (the channel is opened), then the search panel with "lofi g" lists the channel; its row
// opens the channel's page in place while the video plays on.
// Then a search's YouTube order shows the search tab's field above YouTube's chips.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch, searchFor, tabs } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/channel-suggest';
const prefix = process.argv[3] ?? 'channel';
const profile = process.argv[4] ? resolve(process.argv[4]) : undefined;
const CHANNEL = 'Lofi Girl';
mkdirSync(out, { recursive: true });

const { ctx, page, errors } = await launch(
  { introDone: true, statsEnabled: true },
  { desktopUa: true, width: 1440, height: 900, ...(profile ? { profile } : {}) },
);
const shot = (name: string) => page.screenshot({ path: `${out}/${prefix}-${name}.png` });
const rows = () =>
  page.evaluate(() =>
    [
      ...(document
        .querySelector('ytenrich-root')
        ?.shadowRoot?.querySelectorAll('.tsearch .titem') ?? []),
    ].map((r) => `${r.className.slice(6)}:${r.textContent}`),
  );
const playing = () =>
  page.evaluate(() => {
    const v = document.querySelector<HTMLVideoElement>('#movie_player video');
    return v ? { paused: v.paused, t: Math.round(v.currentTime) } : null;
  });
try {
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  await page.goto('https://www.youtube.com/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('ytenrich-root', { timeout: 60_000 });
  await page.waitForTimeout(3000);
  await searchFor(page, 'lofi girl');
  await page.waitForURL(/\/results\?/, { timeout: 30_000 });
  await page.waitForTimeout(6000); // the results are recorded, with their channels' ids
  // A click on a result, as a user opens one: the open is filed under the channel the tile named.
  await page.locator('ytenrich-search a.rcard', { hasText: CHANNEL }).first().click();
  await page.waitForURL(/\/watch\?/, { timeout: 30_000 });
  await page.waitForTimeout(8000);
  for (const width of [1440, 900]) {
    await page.setViewportSize({ width, height: 900 });
    await page.keyboard.press('/');
    await page.waitForTimeout(300);
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('lofi g', { delay: 90 });
    await page.waitForTimeout(2500);
    await shot(`typed-${width}`);
    const listed = await rows();
    const row = page
      .locator('ytenrich-root .tsearch .titem[data-kind=channel]', { hasText: 'Go to channel' })
      .first();
    const before = await playing();
    await page.evaluate(() => ((window as unknown as { mark: number }).mark = 1));
    const go = (await row.count()) > 0;
    if (go) await row.click();
    if (go) await page.waitForURL(/\/channel\/UC/, { timeout: 30_000 });
    await page.waitForTimeout(5000);
    const inPlace = await page.evaluate(() => (window as unknown as { mark?: number }).mark === 1);
    await shot(`channel-${width}`);
    console.log(
      JSON.stringify({
        width,
        listed,
        go,
        url: page.url(),
        inPlace,
        before,
        after: await playing(),
        tabs: await tabs(page),
      }),
    );
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await searchFor(page, 'jazz');
  await page.waitForURL(/\/results\?/, { timeout: 30_000 });
  await page.waitForTimeout(4000);
  await page.locator('ytenrich-search button.chip', { hasText: 'YouTube order' }).click();
  for (const width of [1440, 900]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(1500);
    await shot(`youtube-order-${width}`);
    const order = await page.evaluate(() => {
      const host = document.querySelector('ytenrich-search');
      const chips = document.querySelector('ytd-search-header-renderer');
      const field = host?.shadowRoot?.querySelector('.squery')?.getBoundingClientRect();
      return { fieldTop: field?.top, chipsTop: chips?.getBoundingClientRect().top };
    });
    console.log(JSON.stringify({ width, order }));
  }
  console.log(JSON.stringify({ errors }));
} finally {
  await ctx.close();
}
