// The video a session smoke selects next.
import type { Page } from 'playwright';

/** A visible recorded (not live) video on the page other than `exclude`: a live stream stalls headless Chromium. */
export async function recordedLink(page: Page, exclude: string) {
  await page.evaluate((id) => {
    const live = /\bwatching\b|\bLIVE\b|Premieres?\b|Waiting\b/;
    const links = document.querySelectorAll<HTMLAnchorElement>(
      '[ytenrich-slot=page] a[href^="/watch?v="]',
    );
    const pick = [...links].find(
      (a) =>
        !a.href.includes(id) &&
        a.checkVisibility() &&
        !live.test(
          a.closest(
            'ytd-rich-item-renderer, ytd-grid-video-renderer, ytd-video-renderer, yt-lockup-view-model, ytd-channel-video-player-renderer',
          )?.textContent ?? 'LIVE',
        ),
    );
    pick?.setAttribute('smoke-pick', '');
  }, exclude);
  return page.locator('[smoke-pick]').first();
}
