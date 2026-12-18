// Live capture: node scripts/capture-live.ts [out-dir]. A real youtube.com search for live streams (signed out), the
// Live list opened from New tab, then its first card clicked: it must play in the Player tile like any video.
import { mkdirSync } from 'node:fs';
import { homeLogo, launch, searchFor } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/live';
mkdirSync(out, { recursive: true });
const { ctx, page, errors } = await launch(
  { introDone: true, thumbnailsEnabled: true },
  { desktopUa: true, dark: true, width: 1440, height: 900 },
);
const fail = (why: string): never => {
  throw new Error(why);
};
try {
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  await page.goto('https://www.youtube.com/', { waitUntil: 'domcontentloaded' });
  await searchFor(page, 'lofi hip hop radio');
  await page.waitForURL((u) => u.pathname === '/results');
  await page.waitForTimeout(6000); // the collector offers what the page holds, a moment after it rendered
  await homeLogo(page).click();
  await page.waitForURL((u) => u.pathname === '/');
  const lists = page.locator('ytenrich-root .pane', {
    has: page.locator('.tab[data-view=recommended]'),
  });
  await lists.locator('.icon[title="Pane menu"]').click();
  await page.locator('ytenrich-root .menu button', { hasText: 'New tab' }).click();
  await page
    .locator('ytenrich-root .ncard')
    .filter({ hasText: /^\s*Live(?! chat)/ })
    .first()
    .click();
  const cards = page.locator('ytenrich-root .body[data-view=recommended-live] .rcard');
  await cards.first().waitFor({ timeout: 15_000 });
  const listed = await cards.count();
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${out}/live-list.png` });
  const href = (await cards.first().getAttribute('href')) ?? '';
  const id = new URL(href, page.url()).searchParams.get('v') ?? fail(`no video in ${href}`);
  await cards.first().click();
  await page.waitForURL((u) => u.pathname === '/watch' && u.searchParams.get('v') === id);
  const start = Date.now();
  await page
    .waitForFunction(
      () => {
        const v = document.querySelector<HTMLVideoElement>('#movie_player video');
        return (
          v && !document.querySelector('#movie_player.ad-showing') && !v.paused && v.currentTime > 0
        );
      },
      null,
      { timeout: 180_000 },
    )
    .catch(async (e: unknown) => {
      await page.screenshot({ path: `${out}/live-stalled.png` });
      const state = await page.evaluate(() => {
        const v = document.querySelector<HTMLVideoElement>('#movie_player video');
        return {
          url: location.href,
          ad: Boolean(document.querySelector('#movie_player.ad-showing')),
          paused: v?.paused,
          t: v?.currentTime,
          ready: v?.readyState,
          src: Boolean(v?.src),
          err: v?.error?.code,
          cls: document.querySelector('#movie_player')?.className.slice(0, 300),
        };
      });
      console.log(JSON.stringify(state));
      throw e;
    });
  const t0 = await page.evaluate(
    () => document.querySelector<HTMLVideoElement>('#movie_player video')!.currentTime,
  );
  await page.waitForTimeout(3000);
  const t1 = await page.evaluate(
    () => document.querySelector<HTMLVideoElement>('#movie_player video')!.currentTime,
  );
  const player = await page.evaluate(() => {
    const tab =
      document
        .querySelector('ytenrich-root')
        ?.shadowRoot?.querySelector('.tab.active[data-view=player]') ??
      document.querySelector('ytenrich-root .tab.active[data-view=player]');
    const live = Boolean(document.querySelector('#movie_player .ytp-live'));
    return { playerTabFront: Boolean(tab), live };
  });
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${out}/live-playing.png` });
  console.log(
    JSON.stringify({
      listed,
      id,
      waitMs: Date.now() - start,
      advanced: t1 - t0,
      ...player,
      errors,
    }),
  );
  if (!(t1 > t0)) fail('the live stream did not advance');
} finally {
  await ctx.close();
}
