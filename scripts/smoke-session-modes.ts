// Additional live session modes. One browser, sequential scenarios; a missing native path is a failure.
import assert from 'node:assert/strict';
import type { ElementHandle } from 'playwright';
import { pane } from '../src/wm/layout.ts';
import { rect } from './smoke-lib.ts';
import { launchSession } from './smoke-session-launch.ts';
import { assertStopped } from './smoke-session-lib.ts';
import { playerState } from './smoke-session-live.ts';
import { chooseWorkingLive, LIVE_QUERY } from './smoke-session-live-pick.ts';
import {
  disableThroughSettings,
  fullscreenRoundTrip,
  functionalSearch,
  noTwoSounds,
  patchSettings,
} from './smoke-session-mode-controls.ts';
import { createModeProof, progress } from './smoke-session-modes-lib.ts';
import {
  finishNavigation,
  installNavigationProof,
  nativeFilter,
  nativeSearch,
  startNavigation,
} from './smoke-session-navigation.ts';
import { playlistHeader } from './smoke-session-playlist.ts';

const original = process.argv[2] ?? 'dQw4w9WgXcQ';
assert.match(original, /^[\w-]{6,}$/);
// 24/7 streams restart under new ids (NASA's ISS M3HKLzjvKPc ended 2026-12), so by default take the first live result.
const liveId = process.env.YTE_LIVE_ID;
if (liveId) assert.match(liveId, /^[\w-]{11}$/, 'YTE_LIVE_ID must be an 11-character video ID');
const { ctx, page, sw, errors } = await launchSession({
  statsEnabled: false,
  introDone: true,
  shortsAsVideos: false,
  closeClicks: 1,
});
page.setDefaultTimeout(30_000);
const facts: unknown[] = []; // bound: the fixed sequence of modes below
let stage = 'start';
const mediaHttp = { errors: 0, lastStatus: 0 };
page.on('response', (response) => {
  if (response.status() < 400) return;
  const url = new URL(response.url());
  if (url.hostname.endsWith('.googlevideo.com') && url.pathname === '/videoplayback') {
    mediaHttp.errors++;
    mediaHttp.lastStatus = response.status();
  }
});
try {
  await ctx.addCookies([
    { name: 'PREF', value: 'hl=en&gl=US&f6=400', domain: '.youtube.com', path: '/' },
  ]);
  await installNavigationProof(page);
  const fresh = async () => {
    await patchSettings(sw, { sessionPlayback: true, shortsAsVideos: false });
    await page.goto(`https://www.youtube.com/watch?v=${original}`, {
      waitUntil: 'domcontentloaded',
    });
    // Workspace choice is per tab; the preceding no-Player case can leave watch on workspace six.
    const spaces = page.locator('ytenrich-spaces');
    if ((await spaces.locator('button.on').textContent()) !== '1')
      await spaces.locator('button').first().click();
    return createModeProof(page);
  };
  let proof = await fresh();
  stage = 'theatre';
  await page.locator('#movie_player .ytp-size-button').first().click();
  await page.waitForFunction(() =>
    document.querySelector('ytd-watch-flexy')?.hasAttribute('theater'),
  );
  facts.push(await proof.check(stage));

  stage = 'fullscreen';
  facts.push(...(await fullscreenRoundTrip(page, proof, stage)));

  // Home is not a browse hop: going Home pauses the video (smoke-session-home.ts).
  stage = 'playlist';
  await nativeSearch(page, 'lofi playlist');
  facts.push(await proof.check('playlist search'));
  await nativeFilter(page, 'Playlists');
  facts.push(await proof.check('playlist filter'));
  const playlist = page.locator('[ytenrich-slot=page] a[href^="/playlist?list="]:visible').first();
  await playlist.waitFor();
  const playlistHref = await playlist.getAttribute('href');
  assert(playlistHref, 'Search exposes a native playlist-page link');
  const list = new URL(playlistHref, page.url()).searchParams.get('list');
  await startNavigation(page);
  await playlist.click();
  await page.waitForURL(
    (url) => url.pathname === '/playlist' && url.searchParams.get('list') === list,
  );
  await finishNavigation(page);
  await page.locator('ytd-browse[page-subtype=playlist][ytenrich-slot=page]').waitFor();
  assert.equal(
    await rect(page, '[ytenrich-slot=page]'),
    await rect(page, 'shadow:.body[data-view=page]'),
  );
  facts.push(await proof.check('playlist beside video'));
  facts.push(...(await playlistHeader(page, 'tmp/smoke-session-playlist')));
  facts.push(await proof.check('playlist header at two widths'));

  stage = 'live result';
  await nativeSearch(page, liveId ?? LIVE_QUERY);
  facts.push(await proof.check('live search'));
  stage = 'live stream startup';
  const startup = await chooseWorkingLive(page, liveId);
  await proof.dispose();
  proof = await createModeProof(page, startup);
  facts.push({ label: 'verified live stream', ...startup.facts });
  stage = 'live fullscreen';
  facts.push(...(await fullscreenRoundTrip(page, proof, 'live-fullscreen')));
  stage = 'live beside a channel search';
  await nativeSearch(page, 'NASA channel');
  facts.push(await proof.check(stage));
  stage = 'retained fullscreen';
  facts.push(...(await fullscreenRoundTrip(page, proof, 'retained-fullscreen', true)));
  stage = 'live beside search';
  await nativeSearch(page, 'lofi music');
  facts.push(await proof.check('live beside search'));
  await page.screenshot({ path: 'tmp/smoke-session-live.png' });

  stage = 'workspace without Player';
  await page.keyboard.press('Alt+Shift+Digit6');
  await assertStopped(page, true);
  // Deliver the saved layout after the switch so the storage update exercises the active controller.
  await sw.evaluate(
    (layout) => chrome.storage.local.set({ 'layout:watch:6': layout }),
    pane(['settings']),
  );
  await page.locator('ytenrich-root .tab[data-view=settings]').waitFor();
  facts.push({ label: stage, stopped: true, page: await functionalSearch(page) });
  await proof.dispose();

  stage = 'disable while retained';
  proof = await fresh();
  await nativeSearch(page, 'lofi music');
  facts.push(await proof.check('before disable'));
  facts.push({ label: stage, stopped: true, ...(await disableThroughSettings(page, sw)) });
  await proof.dispose();

  stage = 'Shorts fallback';
  proof = await fresh();
  await nativeSearch(page, 'cute cat shorts');
  facts.push(await proof.check('before Shorts'));
  const oldSource = await proof.video.evaluate((video) => video.currentSrc);
  const short = page.locator('[ytenrich-slot=page] a[href^="/shorts/"]:visible').first();
  await short.waitFor();
  const shortHref = await short.getAttribute('href');
  assert(shortHref, 'Search exposes a native Shorts link');
  const shortPath = new URL(shortHref, page.url()).pathname;
  await startNavigation(page);
  await short.click();
  await page.waitForURL((url) => url.pathname === shortPath);
  await finishNavigation(page);
  await page.locator('ytd-shorts[ytenrich-slot=page]').waitFor();
  await page.waitForFunction(() => !document.documentElement.hasAttribute('ytenrich-session'));
  assert.equal(await page.locator('ytenrich-root .tab[data-view=player]').count(), 0);
  assert(
    await proof.video.evaluate(
      (video, source) =>
        video.paused ||
        video.ended ||
        !video.isConnected ||
        Boolean(video.closest('ytd-shorts')) ||
        video.currentSrc !== source,
      oldSource,
    ),
    'The original retained playback was stopped or handed to the native Shorts player',
  );
  const shortsVideo = await page
    .locator('ytd-shorts[ytenrich-slot=page] video:visible')
    .first()
    .elementHandle();
  assert(shortsVideo, 'The native Shorts tile contains a video');
  await progress(shortsVideo as ElementHandle<HTMLVideoElement>);
  facts.push({
    label: stage,
    path: shortPath,
    audible: await noTwoSounds(page),
    nativePlaying: true,
  });
  await page.screenshot({ path: 'tmp/smoke-session-shorts.png' });
  await shortsVideo.dispose();
  await proof.dispose();
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ modes: facts, errors }, null, 1));
} catch (error) {
  const state = await page.evaluate(playerState).catch(() => null);
  console.error(
    JSON.stringify({ failedAt: stage, liveId, state, mediaHttp, facts, errors }, null, 1),
  );
  await page
    .screenshot({ path: 'tmp/smoke-session-modes-failure.png', timeout: 5000 })
    .catch(() => {});
  throw error;
} finally {
  await ctx.close();
}
