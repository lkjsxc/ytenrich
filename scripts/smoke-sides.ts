// A channel in the Page tile keeps one margin: its header, tabs, chips and grid start on the same line, the grid's full
// row ends as far from the other side, the glow behind the header leaves no strip, and nothing scrolls sideways.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';

const SIDE = 24;

export async function checkChannelSides(page: Page): Promise<void> {
  const sides = await page.evaluate(() => {
    const slot = document.querySelector<HTMLElement>('[ytenrich-slot=page]');
    if (!slot) return null;
    const left = slot.getBoundingClientRect().left;
    const right = left + slot.clientWidth;
    const room = (els: Element[]) => {
      const boxes = els.map((e) => e.getBoundingClientRect()).filter((b) => b.width);
      const row = boxes.filter((b) => b.top === boxes[0]?.top);
      const [first, last] = [row[0], row.at(-1)];
      return first && last
        ? [Math.round(first.left - left), Math.round(right - last.right)]
        : undefined;
    };
    const all = (sel: string) => room([...slot.querySelectorAll(sel)]);
    return {
      header: all('yt-page-header-renderer'),
      tabs: all('ytd-tabbed-page-header #tabsContainer'),
      chips: all('chip-bar-view-model'),
      row: all('ytd-rich-item-renderer'),
      glow: all('.ytLightContainerShapeMarginContainer'), // absent on a channel with a plain banner
      sideways: slot.scrollWidth - slot.clientWidth,
    };
  });
  assert(sides, 'A page is in the tile');
  for (const part of ['header', 'chips'] as const)
    assert.deepEqual(sides[part], [SIDE, SIDE], `The channel's ${part} keeps the side margin`);
  assert.equal(sides.tabs?.[0], SIDE, "The channel's tabs start at the side margin");
  assert.equal(sides.row?.[0], sides.row?.[1], 'A row of videos has the same room at both sides');
  if (sides.glow) assert.deepEqual(sides.glow, [0, 0], 'The glow fills the tile');
  assert.equal(sides.sideways, 0, 'The page does not scroll sideways');
}
