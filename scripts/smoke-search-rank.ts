// Offline Chromium fixture replay using the actual built extension and runtime message handler.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { SearchRequest } from '../src/shared/search-protocol.ts';
import { launch } from './smoke-lib.ts';

const url = 'https://www.youtube.com/results?search_query=cat';
// Keep native structure/text/links, but omit the fixture's remote image sources. The replay has no image loads.
const fixture = (name: string): string =>
  readFileSync(`tests/fixtures/${name}.html`, 'utf8').replace(/\s(?:src|srcset)="[^"]*"/g, '');
const video = fixture('search-video');
const shorts = fixture('search-shorts');
const related = fixture('watch-related');
const { ctx, page, sw, errors } = await launch(
  {
    wmEnabled: false,
    sessionPlayback: false,
    endedRecommendations: false,
    dismissEnabled: false,
    thumbnailsEnabled: false,
    collect: 'shown',
    hideMode: 'hide',
  },
  { args: ['--host-resolver-rules=MAP * ~NOTFOUND'] },
);
try {
  const requests: string[] = [];
  ctx.on('request', (r) => {
    if (/^https?:/.test(r.url()) && r.url() !== url) requests.push(r.url());
  });
  await ctx.route('**/*', async (r) => {
    if (r.request().url() === url) {
      await r.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><html><head><link rel="icon" href="data:,"></head><body>
          <ytd-page-manager><ytd-watch-flexy hidden>${related}</ytd-watch-flexy>
          <ytd-search><section>${video}</section></ytd-search></ytd-page-manager></body></html>`,
      });
    } else await r.abort();
  });

  // Observe only request metadata in the test worker; never replace the real handler or add a DOM output seam.
  await sw.evaluate(() => {
    const g = globalThis as typeof globalThis & { searchProbe: SearchRequest[] };
    g.searchProbe = [];
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg.type === 'searchRank') g.searchProbe.push(msg.req);
      return false;
    });
  });
  const waitFor = (size: number): Promise<SearchRequest> =>
    sw.evaluate(
      (n) =>
        new Promise<SearchRequest>((resolve, reject) => {
          const g = globalThis as typeof globalThis & { searchProbe: SearchRequest[] };
          const until = Date.now() + 10_000;
          const interval = setInterval(() => {
            const latest = g.searchProbe.findLast((r) => r.native.length === n);
            if (latest || Date.now() > until) {
              clearInterval(interval);
              if (latest) resolve(latest);
              else reject(Error(`no searchRank request with ${n} hits`));
            }
          }, 20);
        }),
      size,
    );
  await page.goto(url);
  const first = await waitFor(1);
  assert.equal(first.query, 'cat');
  assert.equal(first.allowLocal, false);
  assert.equal(first.native[0]?.id, 'pXngffZuS5M');

  await page.locator('ytd-search').evaluate((el, html) => {
    el.insertAdjacentHTML('beforeend', html);
  }, shorts);
  const next = await waitFor(6);
  assert.equal(next.asOf, first.asOf);
  assert.equal(next.nav, first.nav);
  assert.ok(next.revision > first.revision);
  const expected = [
    'pXngffZuS5M',
    ...[...shorts.matchAll(/href="\/shorts\/([\w-]+)"/g)].map((m) => m[1]!),
  ];
  assert.deepEqual(
    next.native.map((h) => h.id),
    [...new Set(expected)],
  );
  const actual = await page
    .locator('ytd-search')
    .evaluate((el) =>
      [...el.querySelectorAll('ytd-video-renderer, .ytGridShelfViewModelGridShelfItem')].map((r) =>
        r.querySelector('a[href^="/watch"], a[href^="/shorts/"]')?.getAttribute('href'),
      ),
    );
  assert.equal(actual.length, 6);
  assert.deepEqual(
    actual.map((a) => /(?:v=|\/shorts\/)([\w-]+)/.exec(a ?? '')?.[1]),
    next.native.map((h) => h.id),
  );

  // Wait for the ordinary batched impression writes too. No request is allowed beyond the fulfilled document.
  await page.waitForTimeout(2400);
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      nativeBefore: first.native.length,
      nativeAfter: actual.length,
      extraNetworkRequests: requests.length,
      errors,
    }),
  );
} finally {
  await ctx.close();
}
