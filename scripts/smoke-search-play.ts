// A video chosen from search results while another one plays (owner Post 376191), and a search typed in a search tab
// (Post 376208). The playing video is opened from results first: that arms YouTube's miniplayer, which then took the
// next pick without a page (0.2.40: the pick stopped, the old address came back, or the player left its tile).
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { launch, searchFor } from './smoke-lib.ts';

const PLAYING = 'aqz-KE-bpKQ'; // Big Buck Bunny: no advertisement before it (signed out, measured 2026-12-24)
const CARD = 'ytenrich-search a.rcard:visible';
const { ctx, page, errors } = await launch(
  {},
  {
    width: 2560,
    height: 1300,
    dark: true,
    desktopUa: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
  },
);
page.setDefaultTimeout(20_000);

/** Every drawn frame in which the player stands anywhere but in its tile; and page loads (each clears it). */
const watchFrames = (p: Page) =>
  p.addInitScript(() => {
    const facts = { out: [] as string[], frames: 0, theirs: 0 };
    Object.assign(window, { smokePlay: facts });
    const box = (el: Element | null | undefined): number[] => {
      const b = el?.getBoundingClientRect();
      return b ? [b.left, b.top, b.width, b.height].map(Math.round) : [];
    };
    const look = (): void => {
      const player = box(document.querySelector('#movie_player'));
      const root = document.querySelector('ytenrich-root')?.shadowRoot;
      const tile = box(root?.querySelector('.body[data-view="player"]'));
      facts.frames++;
      const list = document.querySelector(
        'ytd-page-manager > ytd-search[ytenrich-slot]:not([hidden])',
      );
      if (list && !list.hasAttribute('ytenrich-for-you')) facts.theirs++;
      const off = player[2] && tile[2] && player.some((v, i) => Math.abs(v - tile[i]!) > 2);
      if (off && facts.out.length < 20) facts.out.push(`${player} for ${tile}`);
    };
    // After the frame's own callbacks: what is about to be drawn.
    const loop = (): void => {
      const c = new MessageChannel();
      c.port1.onmessage = look;
      c.port2.postMessage(0);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
const plays = (id: string) =>
  page
    .waitForFunction((v) => {
      const player = document.querySelector<
        HTMLElement & { getVideoData?: () => { video_id: string } }
      >('#movie_player');
      const video = player?.querySelector('video');
      return (
        location.pathname === '/watch' &&
        new URL(location.href).searchParams.get('v') === v &&
        player?.getVideoData?.().video_id === v &&
        Boolean(video && !video.paused && video.currentTime > 1)
      );
    }, id)
    .then(() => true)
    .catch(() => false);
const searchTabs = () =>
  page.evaluate(() =>
    [
      ...(document
        .querySelector('ytenrich-root')
        ?.shadowRoot?.querySelectorAll<HTMLElement>('.tab[data-view^="search~q:"]') ?? []),
    ].map((t) => decodeURIComponent((t.dataset.view ?? '').slice(9))),
  );
const results = async (query: string) => {
  await page
    .waitForURL((u) => u.searchParams.get('search_query') === query)
    .catch(async (e) => {
      // Once (2026-12-25, not repeated in 40 tries) Enter in the tab's field left the address as it was: say what stood.
      const field = await page.locator('ytenrich-search .squery').first().inputValue();
      console.log(
        JSON.stringify({ stuck: { query, at: page.url(), field, tabs: await searchTabs() } }),
      );
      await page.screenshot({ path: 'tmp/smoke-search-play-stuck.png' });
      throw e;
    });
  await page.waitForFunction(
    (q) =>
      document
        .querySelector('ytenrich-search')
        ?.shadowRoot?.querySelector<HTMLInputElement>('.squery')?.value === q,
    query,
  );
  // The page has changed once its tab is in front; until then the last search's cards stay on screen.
  await page
    .locator(`ytenrich-root .tab.active[data-view="search~q:${encodeURIComponent(query)}"]`)
    .waitFor();
  await page.locator(CARD).nth(5).waitFor();
};
const idOf = (href: string | null): string =>
  new URL(href ?? '', page.url()).searchParams.get('v') ?? '';

try {
  await watchFrames(page);
  const first = 'big buck bunny 60fps 4k official blender foundation short film';
  await page.goto(`https://www.youtube.com/results?search_query=${first.replaceAll(' ', '+')}`);
  await page.locator(`${CARD}[href*="${PLAYING}"]`).first().click();
  assert(await plays(PLAYING), 'The first video plays');

  await searchFor(page, 'jazz piano');
  await results('jazz piano');
  await page.waitForTimeout(1500); // as a person looks the list over: YouTube arms its miniplayer meanwhile
  const card = page.locator(`${CARD}[href*="/watch?v="]:not([href*="list="])`).nth(2);
  const picked = idOf(await card.getAttribute('href'));
  await page.evaluate(() => {
    (window as unknown as { smokePlay: { out: string[] } }).smokePlay.out.length = 0;
  });
  await card.click();
  const pickedPlays = await plays(picked);
  await page.waitForTimeout(1500);
  const frames = await page.evaluate(
    () => (window as unknown as { smokePlay: { out: string[]; frames: number } }).smokePlay,
  );
  await page.screenshot({ path: 'tmp/smoke-search-play.png' });
  console.log(JSON.stringify({ pick: { picked, at: page.url(), pickedPlays, frames } }));
  assert(pickedPlays, 'The chosen video opens its own page and plays');
  assert.deepEqual(frames.out, [], 'The player is never drawn outside its tile');

  // Back on the search: its cards from the first frame, never YouTube's own list (owner Post 376615).
  type Facts = { smokePlay: { theirs: number } };
  await page.evaluate(() => void ((window as unknown as Facts).smokePlay.theirs = 0));
  await page.goBack();
  await results('jazz piano');
  await page.waitForTimeout(4000); // past YouTube's own refill of the list
  const theirs = await page.evaluate(() => (window as unknown as Facts).smokePlay.theirs);
  console.log(JSON.stringify({ back: { theirs } }));
  assert.equal(theirs, 0, 'YouTube’s list never shows on return');

  // Typed in the tab's own field: the same tab, in the same place. Ctrl+Enter: one more.
  await searchFor(page, 'jazz piano');
  await results('jazz piano');
  const before = await searchTabs();
  const field = page.locator('ytenrich-search .squery');
  await field.fill('piano concerto');
  await field.press('Enter');
  await results('piano concerto');
  const typed = await searchTabs();
  await page.goBack();
  await results('jazz piano');
  const back = await searchTabs();
  await field.fill('string quartet');
  await field.press('Control+Enter');
  await results('string quartet');
  const own = await searchTabs();
  console.log(JSON.stringify({ tabs: { before, typed, back, own } }));
  assert.deepEqual(
    typed,
    before.map((q) => (q === 'jazz piano' ? 'piano concerto' : q)),
  );
  assert.deepEqual(back, before, 'Back returns to the earlier search in its tab');
  assert.deepEqual([...own].sort(), [...before, 'string quartet'].sort(), 'Ctrl+Enter adds a tab');

  // A Short opens in the player without loading the page anew.
  await searchFor(page, 'funny cat shorts');
  await results('funny cat shorts');
  const short = page.locator('ytenrich-search .sshorts a.rcard:visible').first();
  const shortId = idOf(await short.getAttribute('href'));
  const born = await page.evaluate(() => performance.timeOrigin);
  await short.click();
  const shortPlays = await plays(shortId);
  const kept = (await page.evaluate(() => performance.timeOrigin)) === born;
  console.log(JSON.stringify({ short: { shortId, shortPlays, kept }, errors }));
  assert(shortPlays, 'The Short plays in the Player');
  assert(kept, 'The page was not loaded anew');
  assert.deepEqual(errors, []);
} finally {
  await ctx.close();
}
