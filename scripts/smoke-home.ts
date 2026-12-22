// Live smoke for the Home tab (owner Post 354486): opening it, by its tab or the logo, never leaves the page. Over a
// watch page, a search and a channel the address, the history and the other tiles stay; the video under it pauses and
// the Player plays it on in place; a tab closes with one press; Home stays where it was moved; YouTube's own way to
// its home page (Back) still works. Signed out, needs the network. Prints JSON facts, writes tmp/smoke-home-*.png.
import assert from 'node:assert/strict';
import { launch, searchFor, tiles } from './smoke-lib.ts';
import { readyVideo } from './smoke-session-lib.ts';

const VIDEO = process.argv[2] ?? 'dQw4w9WgXcQ';
const { ctx, page, errors } = await launch(
  { introDone: true },
  { desktopUa: true, args: ['--autoplay-policy=no-user-gesture-required'] },
);
const facts: Record<string, unknown>[] = [];
const tab = (view: string) => page.locator(`ytenrich-root .tab[data-view="${view}"]`).first();
const state = () =>
  page.evaluate(() => {
    const v = document.querySelector<HTMLVideoElement>('#movie_player video');
    return {
      url: location.href,
      history: history.length,
      paused: v?.paused ?? true,
      time: v?.currentTime ?? 0,
      ad: Boolean(document.querySelector('#movie_player.ad-showing')),
    };
  });
const fronts = async (): Promise<string[]> => (await tiles(page)).map((t) => t.active ?? '');
const played = (from: number) =>
  page.waitForFunction(
    (t) => {
      const v = document.querySelector<HTMLVideoElement>('#movie_player video');
      // Below `t`: an advertisement gave way to the next piece, with a clock of its own.
      return (
        v && !v.paused && (v.currentTime > t + 0.3 || (v.currentTime < t && v.currentTime > 0.3))
      );
    },
    from,
    { timeout: 20_000 },
  );
/** Home over the video by `open`, then back by the Player tab: the page is as it was throughout. */
async function homeAndBack(label: string, open: () => Promise<void>): Promise<void> {
  const before = await state();
  const others = (await fronts()).slice(1);
  await open();
  await tab('player').and(page.locator('.held')).waitFor();
  // An advertisement that runs out just now gives way to the next piece, which loads for some seconds before it can be
  // paused; whatever comes, the video ends up paused and stays so.
  await page.waitForFunction(
    () => document.querySelector<HTMLVideoElement>('#movie_player video')?.paused,
    undefined,
    { timeout: 20_000 },
  );
  await page.waitForTimeout(1200);
  const home = await state();
  assert.equal(home.url, before.url, `${label}: Home leaves the address`);
  assert.equal(home.history, before.history, `${label}: Home adds no history entry`);
  assert(home.paused, `${label}: the video under Home pauses`);
  assert.deepEqual(await fronts(), ['home', ...others], `${label}: only the main tile changes`);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `tmp/smoke-home-${label}.png` });
  await tab('player').locator('> span').click();
  await played(home.time);
  const back = await state();
  assert.equal(back.url, before.url, `${label}: the Player comes back in place`);
  assert.equal(back.history, before.history);
  assert(back.time - home.time < 8, `${label}: from where it paused`);
  assert.deepEqual(await fronts(), ['player', ...others]);
  facts.push({ label, pausedAt: home.time, resumedAt: back.time, ad: home.ad });
}
const clickHome = () => tab('home').locator('> span').click();
const clickLogo = () => page.locator('ytenrich-topbar .logo').click();
try {
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  await page.goto('https://www.youtube.com/results?search_query=piano', {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(6000); // the collector gives Home something to list
  await page.goto(`https://www.youtube.com/watch?v=${VIDEO}`, { waitUntil: 'domcontentloaded' });
  await (await readyVideo(page)).dispose();
  assert.equal(
    await tab('details').evaluate((el) => el.nextElementSibling?.textContent),
    'Videos×',
  );
  await homeAndBack('watch', clickHome);
  await homeAndBack('watch-logo', clickLogo);
  await homeAndBack('watch-key', async () => {
    await tab('player').locator('> span').click(); // the tile the keys act on
    await page.keyboard.press('Alt+Shift+ArrowLeft');
  });
  await searchFor(page, 'lofi hip hop');
  await page.waitForURL((u) => u.pathname === '/results');
  await page.waitForTimeout(4000);
  await homeAndBack('search', clickHome);
  await page // the video's own channel link; Details may be behind the search tab
    .locator('ytd-watch-metadata ytd-channel-name a')
    .first()
    .evaluate((a) => (a as HTMLElement).click());
  await page.waitForURL((u) => /^\/(@|channel)/.test(u.pathname));
  await page.waitForTimeout(4000);
  await homeAndBack('channel', clickHome);

  // One press on × closes a tab; the logo opens Home again; Alt+Shift+T brings a closed tab back.
  await clickHome();
  await tab('home').locator('button.x').click();
  assert.equal(await tab('home').count(), 0, 'One press closes the tab');
  await clickLogo();
  await tab('home').and(page.locator('.active')).waitFor();
  await tab('home').locator('button.x').click();
  await page.keyboard.press('Alt+Shift+T');
  await tab('home').waitFor();
  facts.push({ label: 'close', presses: 1, reopened: true });

  // The video picked again from a list, under Home: its Player comes forward as it is.
  await tab('player').locator('> span').click();
  await tab('player').locator('> span').click(); // in front already: to the video's own page
  await page.waitForURL((u) => u.pathname === '/watch');
  await page.waitForTimeout(3000);
  await clickHome();
  await tab('player').and(page.locator('.held')).waitFor();
  const under = await state();
  await tab('history').locator('> span').click();
  await page
    .locator(`ytenrich-root .body[data-view=history] a[href*="v=${VIDEO}"]`)
    .first()
    .click();
  await played(under.time);
  assert.equal((await fronts())[0], 'player', 'The video picked again comes forward');
  facts.push({ label: 'same video', from: under.time, to: (await state()).time });

  // A card of Home plays in the Player, over Home; Back is the browser's: the page before, not a Home in between.
  await clickHome();
  const card = page.locator('ytenrich-root .body[data-view=home] a.rcard[href*="/watch"]').first();
  await card.click();
  await page.waitForURL((u) => u.pathname === '/watch' && u.searchParams.get('v') !== VIDEO);
  await tab('player').and(page.locator('.active')).waitFor({ timeout: 90_000 }); // once YouTube's page is there
  await page.waitForTimeout(3000);
  await page.goBack();
  await page.waitForURL((u) => u.searchParams.get('v') === VIDEO);
  facts.push({ label: 'card and Back', url: page.url() });
  assert.deepEqual(errors, [], 'No extension errors or unexpected warnings');
  console.log(JSON.stringify({ home: facts }, null, 1));
} catch (error) {
  await page.screenshot({ path: 'tmp/smoke-home-failure.png' });
  console.error(JSON.stringify({ facts, now: await state(), fronts: await fronts(), errors }));
  throw error;
} finally {
  await ctx.close();
}
