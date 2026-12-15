// Maximize and collapse a tile, live: node scripts/capture-tiles.ts <out-dir> [prefix] [profile-dir]. Signed out,
// 1440×900 then 900×900, on a playing video: the Player tile's maximize (its … menu) fills the workspace (the video
// plays on), Alt+Shift+F restores it; a tile beside the player collapses to its bar, the accent icon after "…" opens
// it, and so does a press on the bar; Home
// maximized, a search from Search takes the maximize to its tab.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch, searchFor } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/tiles';
const prefix = process.argv[3] ?? 'tiles';
const profile = process.argv[4] ? resolve(process.argv[4]) : undefined;
mkdirSync(out, { recursive: true });

const { ctx, page, errors } = await launch(
  { introDone: true, statsEnabled: true },
  { desktopUa: true, width: 1440, height: 900, ...(profile ? { profile } : {}) },
);
const shot = (name: string) => page.screenshot({ path: `${out}/${prefix}-${name}.png` });
const layout = () =>
  page.evaluate(() =>
    [...(document.querySelector('ytenrich-root')?.shadowRoot?.querySelectorAll('.pane') ?? [])].map(
      (p) =>
        `${p.className}:${[...p.querySelectorAll('.tab')].map((t) => (t.classList.contains('active') ? `*${t.textContent}` : t.textContent)).join('|')}`,
    ),
  );
const playing = () =>
  page.evaluate(() => {
    const v = document.querySelector<HTMLVideoElement>('#movie_player video');
    const r = document.querySelector('#movie_player')?.getBoundingClientRect();
    return v
      ? { paused: v.paused, t: Math.round(v.currentTime), w: Math.round(r?.width ?? 0) }
      : null;
  });
const root = page.locator('ytenrich-root');
const paneWith = (view: string) =>
  root.locator('.pane', { has: page.locator(`.tab[data-view^="${view}"]`) });
const facts: Record<string, unknown> = {};
/** A tile's … menu item, as lava89's head has only "…" (and the accent undo while maximized or collapsed). */
const fromMenu = async (pane: ReturnType<typeof paneWith>, item: string) => {
  await pane.locator('.icon[title="Pane menu"]').click();
  const menu = await root.locator('.menu button').allTextContents();
  if (!menu.some((m) => m.includes(item))) throw new Error(`no ${item} in ${menu.join('/')}`);
  await root.locator('.menu button', { hasText: item }).click();
};
try {
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  await page.goto('https://www.youtube.com/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('ytenrich-root', { timeout: 60_000 });
  await page.waitForTimeout(3000);
  await searchFor(page, 'lofi girl');
  await page.waitForURL(/\/results\?/, { timeout: 30_000 });
  await page.waitForTimeout(5000);
  await page.locator('ytenrich-search a.rcard').first().click();
  await page.waitForURL(/\/watch\?/, { timeout: 30_000 });
  await page.waitForTimeout(8000);
  const has = true;
  for (const width of process.env.W ? [Number(process.env.W)] : [1440, 900]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(800);
    const f: Record<string, unknown> = { start: await layout(), play: await playing() };
    await shot(`start-${width}`);
    if (has) {
      await fromMenu(paneWith('player'), 'Maximize tile');
      await page.waitForTimeout(1500);
      f.max = { layout: await layout(), play: await playing() };
      await shot(`max-${width}`);
      await page.keyboard.press('Alt+Shift+F');
      await page.waitForTimeout(1000);
      f.restored = await layout();
      const other = root.locator('.pane', { hasNot: page.locator('.tab[data-view="player"]') });
      await fromMenu(other.first(), 'Collapse tile');
      await page.waitForTimeout(800);
      await shot(`fold-${width}`);
      await root.locator('.pane.folded .tile-btn.on').click(); // the accent undo after "…"
      await page.waitForTimeout(800);
      f.undoFold = await layout();
      await fromMenu(other.first(), 'Collapse tile');
      await page.waitForTimeout(1500);
      f.fold = { layout: await layout(), play: await playing() };
      await shot(`fold-${width}`);
      await root.locator('.pane.folded .tab').first().click();
      await page.waitForTimeout(1000);
      f.unfolded = await layout();
      await root.locator('.tab[data-view^="home"]').click(); // Home beside the playing video, then maximized
      await page.waitForURL((u) => u.pathname === '/', { timeout: 30_000 });
      await page.waitForTimeout(3000);
      await fromMenu(paneWith('home'), 'Maximize tile');
      await page.waitForTimeout(1500);
      await shot(`home-max-${width}`);
      f.focus = await page.evaluate(() => {
        const a = document.activeElement;
        const inner = a?.shadowRoot?.activeElement;
        return `${a?.tagName}.${a?.className}/${inner?.tagName}.${inner?.className}`;
      });
      await page.keyboard.press('/');
      await page.waitForTimeout(1000);
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.type(`jazz piano ${width}`, { delay: 40 });
      f.typed = await layout();
      await shot(`typed-${width}`);
      await page.keyboard.press('Enter');
      await page.waitForURL(/\/results\?/, { timeout: 30_000, waitUntil: 'commit' });
      await page.waitForTimeout(8000);
      f.searchMax = { layout: await layout(), play: await playing() };
      await shot(`search-max-${width}`);
      await root.locator('.pane.maxed .icon[title="Pane menu"]').click();
      await page.waitForTimeout(300);
      await shot(`menu-${width}`);
      await page.keyboard.press('Escape');
      await root.locator('.pane.maxed .tile-btn.on').click();
      await page.waitForTimeout(1500);
      f.end = await layout();
      await shot(`end-${width}`);
    }
    facts[width] = f;
  }
  facts.errors = errors;
  console.log(JSON.stringify(facts, null, 1));
} finally {
  await ctx.close();
}
