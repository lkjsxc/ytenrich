// Live Watch next check. Optional capture directory and initial video id.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'playwright';
import { launch, rect } from './smoke-lib.ts';

const output = process.argv[2] ?? 'tmp/smoke-ended';
const initial = process.argv[3] ?? 'dQw4w9WgXcQ';
const url = `https://www.youtube.com/watch?v=${initial}`;
const CARD = '[data-ended-card]';
const PLAYER = '#movie_player';
const AUTOPLAY = '.ytp-autonav-toggle-button';

async function playing(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const p = document.querySelector('#movie_player') as
        | (HTMLElement & { getPlayerState?(): number; getVideoData?(): { video_id: string } })
        | null;
      const v = p?.querySelector('video');
      return (
        p?.getVideoData?.().video_id === new URL(location.href).searchParams.get('v') &&
        p?.getPlayerState?.() === 1 &&
        p?.matches('.playing-mode:not(.ad-showing)') &&
        v &&
        !v.paused &&
        v.currentTime > 0.4 &&
        Number.isFinite(v.duration)
      );
    },
    undefined,
    { timeout: 120_000 },
  );
}

async function end(page: Page): Promise<string[]> {
  await page.evaluate(() => {
    const p = document.querySelector('#movie_player') as HTMLElement & {
      getDuration(): number;
      seekTo(time: number, allowSeekAhead: boolean): void;
    };
    // Leave enough content for the native player to buffer the last segment and finish playback.
    const duration = p.getDuration();
    if (duration > 14) p.seekTo(duration - 8, true);
  });
  try {
    await page.locator(CARD).first().waitFor({ timeout: 45_000 });
  } catch (e) {
    const player = await page.evaluate(() => {
      const p = document.querySelector('#movie_player');
      const v = p?.querySelector('video');
      return {
        url: location.href,
        classes: p?.className,
        current: v?.currentTime,
        duration: v?.duration,
        ended: v?.ended,
        paused: v?.paused,
        overlay: Boolean(p?.querySelector('[ytenrich-ended]')),
        watch: document.querySelector('ytd-watch-flexy')?.getAttribute('video-id'),
      };
    });
    throw new Error(`Watch next did not appear. ${JSON.stringify(player)}`, { cause: e });
  }
  const hrefs = await page
    .locator(CARD)
    .evaluateAll((cards) => cards.map((card) => (card as HTMLAnchorElement).href));
  assert(hrefs.length >= 12, `Expected at least 12 videos, got ${hrefs.length}`);
  assert.equal(new Set(hrefs).size, hrefs.length);
  assert(!hrefs.includes(page.url()), 'The ended video has its own replay action');
  assert.equal(await rect(page, '[ytenrich-ended]'), await rect(page, PLAYER));
  return hrefs;
}

async function capture(page: Page, theme: string, layout: string): Promise<void> {
  const path = join(output, `${theme}-${layout}.png`);
  await page
    .getByRole('button', { name: 'No thanks', exact: true })
    .first()
    .click({ timeout: 800 })
    .catch(() => undefined);
  assert.equal(
    await page.locator('[ytenrich-ended]').evaluate((el) => getComputedStyle(el).colorScheme),
    theme,
  );
  await page
    .locator(`${CARD} img`)
    .first()
    .evaluate((el) => (el as HTMLImageElement).decode().catch(() => undefined));
  await page.screenshot({ path });
  console.log(path, await rect(page, '[ytenrich-ended]'));
}

mkdirSync(output, { recursive: true });
for (const dark of [true, false]) {
  const theme = dark ? 'dark' : 'light';
  const { ctx, page, errors } = await launch(
    { introDone: true },
    {
      width: 1440,
      height: 900,
      dark,
      desktopUa: true,
      args: ['--autoplay-policy=no-user-gesture-required'],
    },
  );
  try {
    await ctx.addCookies([
      {
        name: 'PREF',
        value: `hl=en&gl=US${dark ? '&f6=400' : ''}`,
        domain: '.youtube.com',
        path: '/',
      },
    ]);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.locator(dark ? 'html[dark]' : 'html:not([dark])').waitFor({ state: 'attached' });
    await page.locator('[ytenrich-slot=player]').waitFor();
    await playing(page);
    const autoplay = page.locator(AUTOPLAY).first();
    if ((await autoplay.getAttribute('aria-checked')) !== 'true')
      await autoplay.evaluate((el) => (el as HTMLElement).click());
    assert.equal(await autoplay.getAttribute('aria-checked'), 'true');
    const first = await end(page);
    await capture(page, theme, 'watch');

    const watchRect = await rect(page, PLAYER);
    await page.keyboard.press('Alt+Shift+Digit5');
    await page.waitForFunction(
      () => (document.querySelector('#movie_player')?.getBoundingClientRect().width ?? 0) > 1300,
    );
    assert.notEqual(await rect(page, PLAYER), watchRect);
    await capture(page, theme, 'wide');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.keyboard.press('Alt+Shift+Digit1');
    await page.waitForFunction(
      () => (document.querySelector('#movie_player')?.getBoundingClientRect().width ?? 0) < 390,
    );
    await capture(page, theme, 'phone');
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.waitForTimeout(5000); // outlast the native signed-out countdown
    assert.equal(page.url(), url, 'Autoplay stayed on the ended video past the native countdown');
    assert.equal(await autoplay.getAttribute('aria-checked'), 'true');
    if (dark) {
      await page.locator('[ytenrich-ended]').getByRole('button', { name: 'Replay' }).click();
      await page.locator('[ytenrich-ended]').waitFor({ state: 'detached' });
      await playing(page);
      assert.equal(page.url(), url, 'Replay keeps the same video URL');
      continue;
    }
    const player = await page.locator(PLAYER).elementHandle();
    const origin = await page.evaluate(() => performance.timeOrigin);
    const index = await page.locator(CARD).evaluateAll((cards) => {
      const duration = (el: Element) =>
        (el.querySelector('time')?.textContent ?? '')
          .split(':')
          .reduce((s, part) => s * 60 + Number(part), 0) || Infinity;
      // The shortest known clip minimizes exposure to signed-out seek and streaming failures.
      return cards.reduce(
        (best, card, i) => (duration(card) < duration(cards[best]!) ? i : best),
        0,
      );
    });
    const next = first[index];
    assert(next);
    console.log(`Playing ${next}`);
    await page.locator(CARD).nth(index).click();
    await page.waitForURL(next);
    await playing(page);
    assert.equal(await page.evaluate(() => performance.timeOrigin), origin, 'Same tab document');
    assert(
      await player?.evaluate((el) => el === document.querySelector('#movie_player')),
      'Same player',
    );
    await page.evaluate(() => {
      const p = document.querySelector('#movie_player') as HTMLElement & {
        setPlaybackQualityRange?(min: string, max: string): void;
      };
      p.setPlaybackQualityRange?.('medium', 'medium');
    });
    await playing(page);
    const second = await end(page);
    assert.notDeepEqual(second, first, 'The new ending receives a new ranked list');
    await page.keyboard.press('Escape');
    await page.locator('[ytenrich-ended]').waitFor({ state: 'detached' });
    assert(await page.locator(`${PLAYER}.ended-mode`).count(), 'Esc reveals the native end screen');
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({ theme, initial: url, next, first: first.length, second: second.length }),
    );
  } finally {
    await ctx.close();
  }
}
