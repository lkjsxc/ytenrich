// Offline visible search fixture: actual built extension, original saved native renderers, synthetic local history.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { emptyStat } from '../src/shared/stats-rules.ts';
import { launch } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/search-picks-look';
mkdirSync(out, { recursive: true });
const url = 'https://www.youtube.com/results?search_query=cat';
const fixture = (name: string): string =>
  readFileSync(`tests/fixtures/${name}.html`, 'utf8').replace(/\s(?:src|srcset)="[^"]*"/g, '');
const video = fixture('search-video');
const shorts = fixture('search-shorts');
// Trimmed DOM fixtures do not ship YouTube's stylesheet. Supply only native fixture layout and theme tokens;
// the strip itself uses the extension's unmodified production stylesheet.
const style = readFileSync('tests/fixtures/search-picks.css', 'utf8');
const ids = [...new Set([...shorts.matchAll(/href="\/shorts\/([\w-]+)"/g)].map((m) => m[1]!))];
const now = Date.now() - 60_000;
const videoId = 'pXngffZuS5M';
const history = [
  {
    ...emptyStat(videoId, now),
    channel: 'Melodic Wildlife 4K',
    title: 'Cute Cat Videos',
    offers: 1,
    seen: 1,
    via: 'home',
  },
  ...ids.slice(2).map((id) => ({
    ...emptyStat(id, now),
    channel: 'Fixture Shorts',
    title: 'Cat moments',
    kind: 'short',
    offers: 5,
    seen: 1,
    via: 'home',
  })),
];
const { ctx, page, sw, errors } = await launch(
  {
    wmEnabled: false,
    sessionPlayback: false,
    endedRecommendations: false,
    dismissEnabled: false,
    thumbnailsEnabled: false,
    collect: 'shown',
    hideMode: 'off',
    shortsAsVideos: false,
    searchPicks: true,
  },
  { width: 1280, height: 800, args: ['--host-resolver-rules=MAP * ~NOTFOUND'] },
);
try {
  const seedHistory = () =>
    sw.evaluate(
      async ({ history, now }) => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const req = indexedDB.open('ytenrich');
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(['videos', 'channels'], 'readwrite');
          for (const r of history) tx.objectStore('videos').put(r);
          for (const name of ['Melodic Wildlife 4K', 'Fixture Shorts'])
            tx.objectStore('channels').put({
              name,
              opened: 20,
              seen: 40,
              dismissed: 0,
              videos: 40,
              lastSeen: now,
              icon: '',
            });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        db.close();
      },
      { history, now },
    );
  await seedHistory();
  const requests: string[] = [];
  ctx.on('request', (r) => {
    if (/^https?:/.test(r.url()) && r.url() !== url) requests.push(r.url());
  });
  await ctx.route('**/*', async (r) => {
    if (r.request().url() === url)
      await r.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      <link rel="icon" href="data:,"><style>${style}</style></head><body>
      <header class="fixture-bar"><strong>YouTube</strong><div class="fixture-query">cat</div></header>
      <ytd-page-manager><ytd-search><section>${video}</section>${shorts}</ytd-search></ytd-page-manager>
      </body></html>`,
      });
    else await r.abort();
  });
  await page.goto(url);
  const strip = page.locator('[ytenrich-search-picks]');
  await strip.waitFor({ state: 'visible', timeout: 10_000 });
  assert.equal(await strip.locator('li').count(), 3);
  const native = () =>
    page
      .locator('ytd-search')
      .evaluate((el) =>
        [...el.querySelectorAll('ytd-video-renderer, .ytGridShelfViewModelGridShelfItem')].map(
          (r) => r.querySelector('a[href^="/watch"], a[href^="/shorts/"]')?.getAttribute('href'),
        ),
      );
  const expected = ['/watch?v=pXngffZuS5M&pp=ygUDY2F0', ...ids.map((id) => `/shorts/${id}`)];
  assert.deepEqual(await native(), expected);
  const rows = await strip.locator('li').evaluateAll((els) =>
    els.map((el) => ({
      title: el.querySelector('a')?.textContent,
      fullTitle: el.querySelector('a')?.getAttribute('title'),
      href: el.querySelector('a')?.getAttribute('href'),
      jump: el.querySelector('button')?.textContent,
    })),
  );
  assert.deepEqual(
    rows.map((r) => Number(r.jump?.slice(2))),
    [4, 5, 6],
  );
  assert.ok(rows.every((r) => /#(?:shorts|mood|trending)$/.test(r.fullTitle ?? '')));
  assert.ok(rows.every((r) => !r.title?.includes('#') && r.fullTitle?.startsWith(r.title ?? '')));
  assert.ok(
    await strip
      .locator('li')
      .first()
      .evaluate((el) => {
        const [title, meta, jump] = [...el.children].map((c) => c.getBoundingClientRect());
        return (
          !!title &&
          !!meta &&
          !!jump &&
          Math.abs(meta.left - title.right - 12) < 1 &&
          Math.abs(jump.left - meta.right - 12) < 1 &&
          el.getBoundingClientRect().right - jump.right > 200
        );
      }),
  );
  assert.ok(rows.every((r) => expected[Number(r.jump?.slice(2)) - 1] === r.href));
  assert.equal(await strip.locator('img,svg').count(), 0);
  await page.screenshot({ path: join(out, 'search-picks-light-1280x800.png') });
  await page.evaluate(() => document.documentElement.setAttribute('dark', ''));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.screenshot({ path: join(out, 'search-picks-dark-1280x800.png') });
  await page.setViewportSize({ width: 400, height: 800 });
  await page.screenshot({ path: join(out, 'search-picks-dark-400x800.png') });
  assert.ok(await strip.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  const firstJump = strip.locator('li button').first();
  const position = Number((await firstJump.textContent())?.slice(2));
  await firstJump.click();
  assert.equal(
    await page
      .locator('[ytenrich-search-jump]')
      .evaluate((el) =>
        el.querySelector('a[href^="/watch"], a[href^="/shorts/"]')?.getAttribute('href'),
      ),
    expected[position - 1],
  );
  await page.locator('[ytenrich-search-jump]').waitFor({ state: 'detached' });
  await strip.getByRole('button', { name: 'Hide', exact: true }).click();
  await strip.waitFor({ state: 'detached' });
  assert.deepEqual(await native(), expected);
  // Same search's local Hide must survive meaningful revision; a new navigation resets it.
  await sw.evaluate(() => chrome.storage.local.set({ searchRev: crypto.randomUUID() }));
  await page.waitForTimeout(300);
  assert.equal(await strip.count(), 0);
  // Leave the document first: pagehide may flush real impressions after a reload's new cutoff.
  await page.goto('about:blank');
  await page.waitForTimeout(300);
  await seedHistory();
  await page.goto(url);
  await strip.waitFor({ state: 'visible', timeout: 10_000 });
  await sw.evaluate(async () => {
    const { settings } = await chrome.storage.local.get('settings');
    await chrome.storage.local.set({
      settings: { ...(settings as Record<string, unknown>), searchPicks: false },
    });
  });
  await strip.waitFor({ state: 'detached' });
  assert.deepEqual(await native(), expected);
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      nativeCount: expected.length,
      rows,
      extraNetworkRequests: requests.length,
      errors,
      captures: out,
    }),
  );
} finally {
  await ctx.close();
}
