// Which live stream the modes smoke proves on: a LIVE-badged native search result, the first that delivers playing
// content (`waitForLiveContent`). Live ids rotate, and one can sit behind an ad that never ends headless, so an
// unpinned stream that stalls gives way to the next result.
import type { Page } from 'playwright';
import { waitForLiveContent } from './smoke-session-live.ts';
import { finishNavigation, nativeSearch, startNavigation } from './smoke-session-navigation.ts';

const LIVE_TRIES = 3; // unpinned streams tried before the stage fails
/** A search whose first results are 24/7 streams. */
export const LIVE_QUERY = 'lofi hip hop radio';

/** The stream of a live result that never delivered playing content (see `chooseLive`), else undefined. */
export const stalledLive = (e: unknown): string | undefined =>
  e instanceof Error && 'stalled' in e && typeof e.stalled === 'string' ? e.stalled : undefined;

/** Open a LIVE-badged native search result: `pinned` if given, else the first one not in `stalled` (live ids
 * rotate, and one can sit behind an ad that never ends headless: the caller tries the next). */
export async function chooseLive(page: Page, pinned?: string, stalled: readonly string[] = []) {
  const others = stalled.map((s) => `:not([href^="/watch?v=${s}"])`).join('');
  const live = page
    .locator('[ytenrich-slot=page] :is(ytd-video-renderer, yt-lockup-view-model)')
    .filter({
      has: page
        .locator('.badge-style-type-live-now, [overlay-style=LIVE], [aria-label="LIVE"]')
        .or(
          page
            .locator('yt-badge-shape, yt-thumbnail-badge-view-model')
            .filter({ hasText: /^\s*LIVE\s*$/i }),
        ),
    })
    .locator(
      pinned
        ? `a:is([href="/watch?v=${pinned}"], [href^="/watch?v=${pinned}&"]):visible`
        : `a[href^="/watch?v="]${others}:visible`,
    )
    .first();
  await live.waitFor({ timeout: 20_000 }).catch((cause: unknown) => {
    throw new Error(
      `No native LIVE-badged search result${pinned ? ` for ${pinned}` : ''}. Set YTE_LIVE_ID to an available live stream.`,
      { cause },
    );
  });
  const id =
    new URL((await live.getAttribute('href')) ?? '', page.url()).searchParams.get('v') ?? '';
  await startNavigation(page);
  await live.click();
  await page.waitForURL((url) => url.pathname === '/watch' && url.searchParams.get('v') === id);
  await finishNavigation(page);
  const watch = page.locator(`ytd-watch-flexy[video-id="${id}"]:not([hidden])`);
  await watch.waitFor({ state: 'attached', timeout: 20_000 });
  const timeoutMs = 180_000;
  const abort = new AbortController();
  // Real input if YouTube offers Skip. Otherwise the native pod can end naturally within the same budget.
  const skip = watch
    .locator('[ytenrich-slot=player] #movie_player.ad-showing .ytp-skip-ad-button:visible')
    .first();
  const clicked = skip.click({ signal: abort.signal, timeout: timeoutMs }).then(
    () => true,
    () => false,
  );
  const state = await watch
    .evaluateHandle(waitForLiveContent, { id, timeoutMs })
    .catch((cause: unknown) => {
      throw Object.assign(
        new Error(cause instanceof Error ? cause.message : String(cause), { cause }),
        {
          stalled: id,
        },
      );
    })
    .finally(() => abort.abort());
  try {
    const video = await state.evaluateHandle(({ video }) => video);
    const facts = await state.evaluate(({ sawAd, elapsedMs }) => ({ sawAd, elapsedMs }));
    return { id, video, facts: { id, ...facts, skipped: await clicked } };
  } finally {
    await state.dispose();
  }
}

/** `chooseLive`, trying up to LIVE_TRIES results of `query` (searched anew between tries) when none is pinned. */
export async function chooseWorkingLive(page: Page, pinned?: string, query = LIVE_QUERY) {
  const stalled: string[] = [];
  for (;;) {
    try {
      const r = await chooseLive(page, pinned, stalled);
      return { ...r, facts: { ...r.facts, stalled } };
    } catch (e) {
      const id = stalledLive(e);
      if (!id || pinned || stalled.length + 1 >= LIVE_TRIES) throw e;
      console.error(`live ${id} stalled, trying the next LIVE result: ${(e as Error).message}`);
      stalled.push(id);
      await nativeSearch(page, query);
    }
  }
}
