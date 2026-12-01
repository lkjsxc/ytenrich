// Live Watch next lifecycle check. Optional initial video id.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { launch } from './smoke-lib.ts';

const initial = process.argv[2] ?? 'dQw4w9WgXcQ';
const url = `https://www.youtube.com/watch?v=${initial}`;
const PLAYER = '#movie_player';
const CARD = '[data-ended-card]';
const OVERLAY = '[ytenrich-ended]';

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

async function end(page: Page) {
  await page.evaluate(() => {
    const p = document.querySelector('#movie_player') as HTMLElement & {
      getDuration(): number;
      seekTo(time: number, allowSeekAhead: boolean): void;
    };
    const duration = p.getDuration();
    // Leave enough content for the native player to buffer the last segment and finish.
    if (duration > 14) p.seekTo(duration - 8, true);
  });
  await page.locator(CARD).first().waitFor({ timeout: 45_000 });
  const cards = await page.locator(CARD).evaluateAll((els) =>
    els.map((el) => {
      const a = el as HTMLAnchorElement;
      return { href: a.href, duration: Number(a.dataset.duration) || Infinity };
    }),
  );
  assert(cards.length >= 12, `Expected at least 12 videos, got ${cards.length}`);
  assert.equal(new Set(cards.map(({ href }) => href)).size, cards.length);
  assert(cards.every(({ href }) => href !== page.url()));
  return cards;
}

const { ctx, page, errors } = await launch(
  { introDone: true },
  { desktopUa: true, args: ['--autoplay-policy=no-user-gesture-required'] },
);
try {
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('[ytenrich-slot=player]').waitFor();
  await playing(page);
  const autoplay = page.locator('.ytp-autonav-toggle-button').first();
  if ((await autoplay.getAttribute('aria-checked')) !== 'true')
    await autoplay.evaluate((el) => (el as HTMLElement).click());
  assert.equal(await autoplay.getAttribute('aria-checked'), 'true');
  const first = await end(page);
  await page.waitForTimeout(5000); // outlast the native signed-out countdown
  assert.equal(page.url(), url);
  assert.equal(await autoplay.getAttribute('aria-checked'), 'true');

  const player = await page.locator(PLAYER).elementHandle();
  const origin = await page.evaluate(() => performance.timeOrigin);
  // A shorter suggestion limits exposure to slow signed-out seeking.
  const index = first.reduce(
    (best, card, i) => (card.duration < first[best]!.duration ? i : best),
    0,
  );
  const next = first[index];
  assert(next);
  console.log(`Playing ${next.href}`);
  await page.locator(CARD).nth(index).click();
  await page.waitForURL(next.href);
  await playing(page);
  assert.equal(await page.evaluate(() => performance.timeOrigin), origin, 'Same document');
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
  assert.notDeepEqual(
    second.map(({ href }) => href),
    first.map(({ href }) => href),
  );
  await page.keyboard.press('Escape');
  await page.locator(OVERLAY).waitFor({ state: 'detached' });
  assert(await page.locator(`${PLAYER}.ended-mode`).count());
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ first: first.length, second: second.length, samePlayer: true }));
} finally {
  await ctx.close();
}
