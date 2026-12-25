// Live Watch next lifecycle check. Optional initial video id.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { Message } from '../src/shared/protocol.ts';
import { emptyStat } from '../src/shared/stats-rules.ts';
import { launch } from './smoke-lib.ts';

const initial = process.argv[2] ?? 'dQw4w9WgXcQ';
const url = `https://www.youtube.com/watch?v=${initial}`;
const PLAYER = '#movie_player';
const CARD = '[data-ended-card]';
const OVERLAY = '[ytenrich-ended]';

/** The video itself plays. A pre-roll can be a skippable ad of 584 s (measured 2026-12-25), longer than any wait, so
 * YouTube's Skip button is pressed whenever it shows, as a viewer does. */
async function playing(page: Page): Promise<void> {
  let over = false;
  const wait = content(page).finally(() => (over = true));
  const skip = page.locator(':is(.ytp-skip-ad-button, .ytp-ad-skip-button-modern):visible').first();
  const skips = async (): Promise<void> => {
    while (!over) await skip.click({ timeout: 2000 }).catch(() => undefined);
  };
  await Promise.all([wait, skips()]);
}

async function content(page: Page): Promise<void> {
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

/** Opens the video and skips to its end. A signed-out seek can stall for good (measured 2026-12-22), so it may retry. */
async function end(page: Page, tries = 3): Promise<Awaited<ReturnType<typeof listed>>> {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await playing(page);
  await page.evaluate(() => {
    const p = document.querySelector('#movie_player') as HTMLElement & {
      getDuration(): number;
      seekTo(time: number, allowSeekAhead: boolean): void;
    };
    const duration = p.getDuration();
    // Leave enough content for the native player to buffer the last segment and finish.
    if (duration > 14) p.seekTo(duration - 8, true);
  });
  const shown = page.locator(CARD).first().waitFor({ timeout: 70_000 });
  if (
    await shown.then(
      () => true,
      () => false,
    )
  )
    return listed(page);
  assert(tries > 1, 'The video never ended');
  console.log('The seek stalled; again');
  return end(page, tries - 1);
}

async function listed(page: Page) {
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

/** The grid goes on: pages load as its end nears, past the old 24 and the first 1000, none twice. */
async function scrollOn(page: Page, to: number) {
  const list = page.locator('[data-ended-list]');
  let cards = 0;
  const started = Date.now();
  while (cards < to && Date.now() - started < 90_000) {
    cards = await list.evaluate((e) => {
      e.scrollTop = e.scrollHeight;
      return e.querySelectorAll('[data-ended-card]').length;
    });
    await page.waitForTimeout(50);
  }
  const ms = Date.now() - started;
  const hrefs = await page
    .locator(CARD)
    .evaluateAll((els) => els.map((el) => (el as HTMLAnchorElement).href));
  assert(hrefs.length >= to, `Watch next goes on past ${to} videos, got ${hrefs.length}`);
  assert.equal(new Set(hrefs).size, hrefs.length, 'No video twice');
  await page.screenshot({ path: 'tmp/smoke-ended-scrolled.png' });
  await list.evaluate((e) => e.scrollTo({ top: 0 }));
  return { cards: hrefs.length, msPerPage: Math.round(ms / (hrefs.length / 24)) };
}

const { ctx, page, errors, welcome } = await launch(
  { introDone: true },
  { desktopUa: true, args: ['--autoplay-policy=no-user-gesture-required'] },
);
try {
  // A record as months of use leave it: thousands of videos seen and not opened.
  const now = Date.now();
  const rows = Array.from({ length: 5000 }, (_, i) => ({
    ...emptyStat(`seed${String(i).padStart(7, '0')}`, now - i * 60_000),
    title: `Seeded ${['piano', 'bread', 'train', 'garden', 'chess'][i % 5]} video ${i}`,
    channel: `Channel ${i % 300}`,
    via: 'home' as const,
  }));
  const seed = await welcome();
  const message: Message = { type: 'restore', req: { store: 'videos', rows } };
  assert.deepEqual(await seed.evaluate((m) => chrome.runtime.sendMessage(m), message), {
    ok: null,
  });
  await seed.close();
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('[ytenrich-slot=player]').waitFor();
  await playing(page);
  const autoplay = page.locator('.ytp-autonav-toggle-button').first();
  if ((await autoplay.getAttribute('aria-checked')) !== 'true')
    await autoplay.evaluate((el) => (el as HTMLElement).click());
  assert.equal(await autoplay.getAttribute('aria-checked'), 'true');
  const first = await end(page);
  const scrolled = await scrollOn(page, 1200);
  console.log(JSON.stringify({ scrolled }));
  await page.waitForTimeout(5000); // outlast the native signed-out countdown
  assert.equal(page.url(), url);
  assert.equal(await autoplay.getAttribute('aria-checked'), 'true');

  const player = await page.locator(PLAYER).elementHandle();
  const origin = await page.evaluate(() => performance.timeOrigin);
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

  assert.equal(await page.locator(OVERLAY).count(), 0, 'The list leaves with its video');

  // YouTube empties the player about 45 s into a signed-out session's second video, with or without ytenrich (measured
  // 2026-12-22), so a second end needs a fresh document.
  const second = await end(page);
  await page.keyboard.press('Escape');
  await page.locator(OVERLAY).waitFor({ state: 'detached' });
  assert(await page.locator(`${PLAYER}.ended-mode`).count());
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({ scrolled, first: first.length, second: second.length, samePlayer: true }),
  );
} finally {
  await ctx.close();
}
