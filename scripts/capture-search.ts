// Search captures: node scripts/capture-search.ts <out-dir> [query] [prefix]. A live youtube.com search with a
// seeded record (two channels further down the results liked, one shown often and never opened), light and dark.
import { mkdirSync } from 'node:fs';
import { emptyStat } from '../src/shared/stats-rules.ts';
import { launch } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/search';
const query = process.argv[3] ?? 'lofi hip hop';
const prefix = process.argv[4] ?? 'search';
const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
mkdirSync(out, { recursive: true });

type Hit = { id: string; title: string; channel: string };
const hits = (): Hit[] =>
  [
    ...document.querySelectorAll('ytd-search :is(ytd-video-renderer, yt-lockup-view-model)'),
  ].flatMap((el) => {
    if (el.closest('ytd-ad-slot-renderer')) return [];
    const a = el.querySelector<HTMLAnchorElement>('a[href*="/watch?v="]');
    const id = a && new URL(a.href).searchParams.get('v');
    const title = el.querySelector('h3')?.textContent?.trim() ?? '';
    const channel =
      el.querySelector('a[href^="/@"], a[href^="/channel/"]')?.textContent?.trim() ?? '';
    return id ? [{ id, title, channel }] : [];
  });

for (const theme of ['light', 'dark'] as const) {
  const { ctx, page, sw } = await launch(
    { introDone: true, thumbnailsEnabled: true },
    { desktopUa: true, dark: theme === 'dark', width: 1440, height: 900 },
  );
  try {
    await ctx.addCookies([
      { name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' },
    ]);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      (n) =>
        document.querySelectorAll('ytd-search yt-lockup-view-model, ytd-search ytd-video-renderer')
          .length > n,
      12,
      { timeout: 60_000 },
    );
    const ids = (await page.evaluate(hits)).map((h) => h.id);
    await page.waitForTimeout(4000); // the collector records the page's results, channel names included
    // The extension's own reading of each result (its channel names), in YouTube's order.
    const found = await sw.evaluate(async (ids) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('ytenrich');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const store = db.transaction('videos').objectStore('videos');
      const rows = await Promise.all(
        ids.map(
          (id) =>
            new Promise<{ id: string; title: string; channel: string } | undefined>((resolve) => {
              const req = store.get(id);
              req.onsuccess = () => resolve(req.result);
              req.onerror = () => resolve(undefined);
            }),
        ),
      );
      db.close();
      return rows.flatMap((r) => (r ? [{ id: r.id, title: r.title, channel: r.channel }] : []));
    }, ids);
    const tired = found.find((h) => h.channel)?.channel ?? '';
    const channels = [...new Set(found.slice(6).map((h) => h.channel))];
    const liked = channels.filter((c) => c && c !== tired).slice(0, 2);
    const now = Date.now() - 3_600_000;
    await sw.evaluate(
      async ({ found, liked, tired, now, emptyRow }) => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const req = indexedDB.open('ytenrich');
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(['videos', 'channels'], 'readwrite');
          for (const name of liked)
            tx.objectStore('channels').put({
              name,
              opened: 24,
              seen: 40,
              dismissed: 0,
              videos: 40,
              lastSeen: now,
              icon: '',
            });
          if (tired)
            tx.objectStore('channels').put({
              name: tired,
              opened: 0,
              seen: 60,
              dismissed: 0,
              videos: 30,
              lastSeen: now,
              icon: '',
            });
          for (const h of found.filter((h) => h.channel === tired))
            tx.objectStore('videos').put({
              ...emptyRow,
              id: h.id,
              title: h.title,
              channel: h.channel,
              offers: 14,
              seen: 14,
              via: 'home',
              surfaces: { home: 14 },
              firstSeen: now - 6 * 86_400_000,
              lastSeen: now,
            });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        db.close();
      },
      { found, liked, tired, now, emptyRow: emptyStat('x', now) },
    );
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      (n) =>
        document.querySelectorAll('ytd-search yt-lockup-view-model, ytd-search ytd-video-renderer')
          .length > n,
      12,
      { timeout: 60_000 },
    );
    await page.waitForTimeout(5000);
    await page.screenshot({ path: `${out}/${prefix}-${theme}-1440x900.png` });
    console.log(JSON.stringify({ theme, liked, tired, results: found.length }));
    if (theme !== 'light') continue;
    const cards = (): Promise<number> =>
      page.evaluate(
        () =>
          document.querySelector('ytenrich-search')?.shadowRoot?.querySelectorAll('.rcard')
            .length ?? 0,
      );
    const first = await cards();
    // The next YouTube page loads as the list ends.
    for (let i = 0; i < 12; i++) {
      await page.mouse.move(900, 600);
      await page.mouse.wheel(0, 2500);
      await page.waitForTimeout(700);
    }
    await page.waitForTimeout(3000);
    const more = await cards();
    await page.mouse.wheel(0, -1e6);
    const theirs = page.getByRole('button', { name: 'YouTube order' });
    if (await theirs.count()) {
      await theirs.click();
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${out}/${prefix}-${theme}-youtube-order.png` });
      await page.getByRole('button', { name: 'For you', exact: true }).click({ timeout: 10_000 });
      await page.waitForTimeout(1500);
    }
    console.log(JSON.stringify({ cards: first, afterScroll: more, back: await cards() }));
    await page.setViewportSize({ width: 900, height: 900 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/${prefix}-${theme}-900x900.png` });
  } finally {
    await ctx.close();
  }
}
