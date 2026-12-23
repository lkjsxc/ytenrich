// Room at the Page tile's sides, live and signed out: node scripts/capture-edges.ts <out-dir> [widths] [themes] [pages].
// For each page and window width: a picture, and how far each block's box starts and ends from the tile's edges.
import { mkdirSync } from 'node:fs';
import { launch } from './smoke-lib.ts';

const PAGES: Record<string, string> = {
  posts: '/@MrBeast/posts',
  home: '/@MrBeast',
  videos: '/@MrBeast/videos',
  shorts: '/@YouTube/shorts',
  own: '/@lkjsxc/posts',
  playlists: '/@YouTube/playlists',
  playlist: '/playlist?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI',
  hashtag: '/hashtag/music',
  subscriptions: '/feed/subscriptions',
  history: '/feed/history',
};
const list = (arg: string | undefined, all: string) =>
  (arg && arg !== 'all' ? arg : all).split(',');
const out = process.argv[2] ?? 'tmp/edges';
const widths = list(process.argv[3], '2560,1440,900').map(Number);
const themes = list(process.argv[4], 'dark,light');
const pages = list(process.argv[5], Object.keys(PAGES).join(','));
mkdirSync(out, { recursive: true });

/** Boxes inside the tile, as [name, room at the left, room at the right]. */
const measure = () => {
  const slot = document.querySelector<HTMLElement>('[ytenrich-slot="page"]');
  if (!slot) return null;
  const s = slot.getBoundingClientRect();
  const right = s.left + slot.clientWidth;
  const names = [
    '#page-header-banner',
    '#page-header-container',
    '#page-header',
    'yt-page-header-renderer',
    'tp-yt-paper-tabs#tabs',
    '#tabsContainer',
    'yt-tab-shape',
    'ytd-two-column-browse-results-renderer',
    '#primary',
    'ytd-section-list-renderer',
    'ytd-item-section-renderer',
    'ytd-backstage-post-thread-renderer',
    'ytd-rich-grid-renderer',
    'ytd-rich-item-renderer',
    'ytd-shelf-renderer',
    'ytd-playlist-video-renderer',
    '#cinematic-container',
    'ytd-feed-filter-chip-bar-renderer',
    'chip-bar-view-model',
    'ytd-message-renderer',
    'ytd-background-promo-renderer',
  ];
  const boxes = names.flatMap((n) => {
    const el = [...slot.querySelectorAll<HTMLElement>(n)].find((e) => e.offsetWidth > 0);
    if (!el) return [];
    const b = el.getBoundingClientRect();
    return [`${n} ${Math.round(b.left - s.left)}..${Math.round(right - b.right)}`];
  });
  return {
    tag: `${slot.localName}[${slot.getAttribute('page-subtype')}]`,
    tile: Math.round(s.width),
    pad: getComputedStyle(slot).padding,
    sideways: slot.scrollWidth - slot.clientWidth,
    // The grid's first row: the room before its first item and after its last (24 each when the row is full).
    row: (() => {
      const items = [...slot.querySelectorAll<HTMLElement>('ytd-rich-item-renderer')].map((e) =>
        e.getBoundingClientRect(),
      );
      const row = items.filter((b) => b.width && b.top === items[0]?.top);
      const last = row.at(-1);
      return last
        ? `${Math.round((row[0]?.left ?? 0) - s.left)}..${Math.round(right - last.right)}`
        : '';
    })(),
    boxes,
  };
};

for (const theme of themes) {
  const { ctx, page } = await launch(
    { introDone: true },
    { desktopUa: true, dark: theme === 'dark', width: widths[0], height: 1400 },
  );
  try {
    const pref = `hl=en&gl=US${theme === 'dark' ? '&f6=400' : ''}`;
    await ctx.addCookies([{ name: 'PREF', value: pref, domain: '.youtube.com', path: '/' }]);
    for (const name of pages) {
      await page.goto(`https://www.youtube.com${PAGES[name] ?? name}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForSelector('[ytenrich-slot="page"]', { timeout: 30_000 });
      await page.waitForTimeout(3000);
      for (const width of widths) {
        await page.setViewportSize({ width, height: 1400 });
        await page.waitForTimeout(900);
        const file = `${name.replace(/\W+/g, '_')}-${width}-${theme}`;
        const clip = await page.locator('[ytenrich-slot="page"]').first().boundingBox();
        await page.screenshot({ path: `${out}/${file}.png`, ...(clip ? { clip } : {}) });
        console.log(JSON.stringify({ file, ...(await page.evaluate(measure)) }));
      }
    }
  } finally {
    await ctx.close();
  }
}
