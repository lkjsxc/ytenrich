// Home while a video plays: the video pauses in its Player tab and Home takes the main tile over it; the Player tab,
// marked paused, plays it on from there (owner, Post 292855). Closed unfinished, the video waits in Continue (a New
// tab choice, opened here in the lists tile: Home has no Continue since Post 288283), which resumes it where it was left.
import assert from 'node:assert/strict';
import type { Page, Worker } from 'playwright';
import { homeLogo } from './smoke-lib.ts';
import { assertStopped, readyVideo } from './smoke-session-lib.ts';

const RESUME_FROM = 60;

export async function goHomeAndResume(
  page: Page,
  sw: Worker,
  id: string,
): Promise<Record<string, unknown>> {
  await sw.evaluate(() => chrome.storage.local.remove('layout:watch')); // the Player was closed before
  await page.goto(`https://www.youtube.com/watch?v=${id}`, { waitUntil: 'domcontentloaded' });
  const media = await readyVideo(page);
  await page.waitForFunction(() => !document.querySelector('#movie_player.ad-showing'), null, {
    timeout: 90_000,
  });
  await media.evaluate((v, t) => {
    v.currentTime = t;
  }, RESUME_FROM);
  await media.dispose();
  await page.waitForTimeout(2000); // past resume.ts's settle time after the page change
  await homeLogo(page).click();
  await page.waitForURL((url) => url.pathname === '/');
  const main = page.locator('ytenrich-root .pane', { has: page.locator('.tab[data-view=player]') });
  await main.locator('.tab.active[data-view=home]').waitFor(); // over the Player, in its tile
  await main.locator('.tab.held[data-view=player]').waitFor();
  const paused = await page.waitForFunction(
    () => {
      const v = document.querySelector<HTMLVideoElement>('#movie_player video');
      return v?.paused && v.currentTime;
    },
    null,
    { timeout: 15_000 },
  );
  const at = Number(await paused.jsonValue());
  assert(at >= RESUME_FROM, `Home paused the video where it was (${at})`);
  await page.waitForTimeout(1500);
  const still = await page.evaluate(
    () => document.querySelector<HTMLVideoElement>('#movie_player video')?.currentTime ?? 0,
  );
  assert(still - at < 0.3, `It stays paused under Home (${at} → ${still})`);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: 'tmp/smoke-session-home-paused.png' });
  await main.locator('.tab[data-view=player] > span').click(); // the way back plays it on
  await page.waitForURL((url) => url.pathname === '/watch' && url.searchParams.get('v') === id);
  await main.locator('.tab.active[data-view=player]:not(.held)').waitFor();
  await page.waitForFunction(
    (t) => {
      const v = document.querySelector<HTMLVideoElement>('#movie_player video');
      return v && !v.paused && v.currentTime > t + 0.5;
    },
    at,
    { timeout: 15_000 },
  );
  const resumed = await page.evaluate(
    () => document.querySelector<HTMLVideoElement>('#movie_player video')?.currentTime ?? 0,
  );
  assert(
    resumed - at < 8,
    `The Player tab played it on from where Home paused it (${at} → ${resumed})`,
  );
  await page.screenshot({ path: 'tmp/smoke-session-home-resumed.png' });
  await homeLogo(page).click();
  await page.waitForURL((url) => url.pathname === '/');
  await main.locator('.tab.held[data-view=player]').waitFor();
  await page.locator('ytenrich-root .tab[data-view=player] button.x').click();
  await assertStopped(page, true);
  // Continue as a person opens it: New tab from the Videos tile's … menu (Home is in the main tile), then its card.
  const lists = page.locator('ytenrich-root .pane', {
    has: page.locator('.tab[data-view=recommended]'),
  });
  await lists.locator('.icon[title="Pane menu"]').click();
  await page.locator('ytenrich-root .menu button', { hasText: 'New tab' }).click();
  await page.locator('ytenrich-root .ncard', { hasText: 'Continue' }).first().click();
  const card = page.locator(`ytenrich-root a.ccard[href*="v=${id}&t="]`).first();
  await card.waitFor();
  const href = await card.getAttribute('href');
  const left = Number(new URL(href ?? '', page.url()).searchParams.get('t')?.replace('s', ''));
  assert(left >= RESUME_FROM - 5, `Continue keeps where the video was left (${href})`);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: 'tmp/smoke-session-home.png' });
  await page.reload();
  await card.waitFor(); // Continue survives a reload
  await page.screenshot({ path: 'tmp/smoke-session-home-reloaded.png' });
  await card.click();
  await page.waitForURL((url) => url.pathname === '/watch' && url.searchParams.get('v') === id);
  await page.waitForFunction(
    (t) => {
      const v = document.querySelector<HTMLVideoElement>('#movie_player video');
      return (
        v && !document.querySelector('#movie_player.ad-showing') && v.currentTime >= t && !v.paused
      );
    },
    left,
    { timeout: 90_000 },
  );
  // Watched into its last half minute, it counts as finished and leaves Continue.
  await page.waitForFunction(
    () => {
      const v = document.querySelector<HTMLVideoElement>('#movie_player video');
      if (!v || document.querySelector('#movie_player.ad-showing')) return false;
      if (v.duration - v.currentTime > 25) v.currentTime = v.duration - 20;
      return v.duration - v.currentTime <= 25;
    },
    null,
    { timeout: 60_000, polling: 500 },
  );
  await page.waitForTimeout(2000);
  await page.evaluate(() =>
    document.querySelector<HTMLVideoElement>('#movie_player video')?.pause(),
  );
  await homeLogo(page).click();
  await page.waitForURL((url) => url.pathname === '/');
  // Continue may still hold other unfinished videos (the session smoke leaves the one it picked), so wait for the
  // list to render, then for this video's card to go; the empty-state footer only shows when nothing is left.
  await page
    .locator('ytenrich-root .body[data-view^=continue] :is(.ccard, .cfoot p)')
    .first()
    .waitFor();
  await card
    .waitFor({ state: 'detached', timeout: 10_000 })
    .catch(() => assert.fail('A finished video leaves Continue'));
  await page.mouse.move(0, 0);
  await page.screenshot({ path: 'tmp/smoke-session-home-finished.png' });
  return {
    label: 'go home',
    pausedAt: at,
    resumedAt: resumed,
    continued: href,
    finishedLeaves: true,
  };
}
