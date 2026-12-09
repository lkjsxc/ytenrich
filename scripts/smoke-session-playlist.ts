// The playlist page's header lives inside the Page tile at the tile's width: stacked on top in a narrow tile, as a
// sidebar in a tile wider than YouTube's 1080px switch (docs/youtube-dom.md, Browse pages).
import assert from 'node:assert/strict';
import type { Page } from 'playwright';

/** The header copy on screen and the Page tile, as [x, y, w, h]. */
const header = (page: Page) =>
  page.evaluate(() => {
    const slot = document.querySelector('ytd-browse[page-subtype=playlist][ytenrich-slot=page]');
    const shown = [...(slot?.querySelectorAll(':scope > :is(#header, .page-header-sidebar)') ?? [])]
      .map((e) => e.querySelector('h1') ?? e)
      .find((e) => e.getBoundingClientRect().height > 0);
    const box = (e: Element): [number, number, number, number] => {
      const r = e.getBoundingClientRect();
      return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
    };
    return slot && shown ? { tile: box(slot), title: box(shown) } : null;
  });

/** Asserts the title sits inside the Page tile and captures it at the current width and at a wide window. */
export async function playlistHeader(page: Page, shot: string) {
  const facts = [];
  const original = page.viewportSize();
  assert(original);
  for (const [size, path] of [
    [original, `${shot}.png`],
    [{ width: 3440, height: 1440 }, `${shot}-wide.png`],
  ] as const) {
    await page.setViewportSize(size);
    await page.waitForFunction(
      (w) => document.querySelector('[ytenrich-slot=page]')?.getBoundingClientRect().right === w,
      size.width,
    );
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(done)));
    const fact = await header(page);
    assert(fact, 'The playlist page shows its header');
    const [tx, ty, tw, th] = fact.tile;
    const [x, y, w, h] = fact.title;
    assert(
      x >= tx && y >= ty && x + w <= tx + tw && y + h <= ty + th,
      `The playlist title is inside the Page tile at ${size.width}px: ${JSON.stringify(fact)}`,
    );
    await page.screenshot({ path });
    facts.push({ label: `playlist header ${size.width}`, ...fact });
  }
  await page.setViewportSize(original);
  return facts;
}
