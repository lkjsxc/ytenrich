// Run the real Recommended tile against seeded stats without depending on YouTube's feed.
import assert from 'node:assert/strict';
import type { Message, Reply } from '../src/shared/protocol.ts';
import { emptyStat } from '../src/shared/stats-rules.ts';
import { pane, split } from '../src/wm/layout.ts';
import { NAV_EVENT } from '../src/youtube/route.ts';
import { launch } from './smoke-lib.ts';

const { ctx, page, sw, errors, welcome } = await launch(
  { introDone: true, thumbnailsEnabled: false },
  { width: 320, height: 550 },
);
try {
  await sw.evaluate(
    // `introduced`: a layout of this version, which views new to the defaults (`LATE`) do not join.
    (layout) =>
      chrome.storage.local.set({ 'layout:watch': layout, introduced: ['recommended-channels'] }),
    // Home comes forward on the home page; it keeps a thin band so Videos has the width.
    split('col', [pane(['home']), pane(['recommended'])], [0.05, 0.95]),
  );
  const now = Date.now();
  const rows = Array.from({ length: 38 }, (_, i) => ({
    ...emptyStat(`seed${String(i).padStart(7, '0')}`, now - i),
    title: i === 0 ? 'Unmatched video' : `Seeded recommendation ${i}`,
    channel: 'Smoke channel',
    opened: i === 1 ? 1 : 0,
    openedAt: i === 1 ? now : 0,
  }));
  const seed = await welcome();
  const message: Message = { type: 'restore', req: { store: 'videos', rows } };
  const reply: Reply<null> = await seed.evaluate((m) => chrome.runtime.sendMessage(m), message);
  assert.deepEqual(reply, { ok: null });
  await seed.close();
  await page.route('https://www.youtube.com/', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Recommended smoke</title>',
    }),
  );
  await page.goto('https://www.youtube.com/');
  const tile = page.locator('ytenrich-root .body[data-view=recommended]');
  const toggle = tile.locator('.rtoggle');
  const search = tile.getByRole('searchbox');
  const panel = tile.locator('.rpanel');
  const includeOpened = panel.getByRole('checkbox', { name: 'Include opened' });
  const unmatched = tile.getByText('Unmatched video');
  const opened = tile.getByText('Seeded recommendation 1', { exact: true });
  await unmatched.waitFor();
  assert.equal(await opened.count(), 0);
  await toggle.click();
  await includeOpened.check();
  await opened.waitFor();
  await search.fill('Seeded');
  await unmatched.waitFor({ state: 'detached' });

  const scroll = (top: number) =>
    tile.evaluate((el, y) => {
      el.scrollTo(0, y);
      const viewport = el.getBoundingClientRect();
      const bar = el.querySelector('.rbar')!.getBoundingClientRect();
      const panel = el.querySelector('.rpanel')!.getBoundingClientRect();
      return {
        width: viewport.width,
        scrollTop: el.scrollTop,
        barVisible: bar.bottom > viewport.top && bar.top < viewport.bottom,
        panelVisible: panel.bottom > viewport.top && panel.top < viewport.bottom,
      };
    }, top);
  const checkControls = async () => {
    assert.equal(await search.inputValue(), 'Seeded');
    assert(
      await search.evaluate((el) => el.getRootNode() instanceof ShadowRoot && el.matches(':focus')),
    );
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert(await includeOpened.isChecked());
  };
  for (const width of [320, 1000]) {
    await page.setViewportSize({ width, height: 550 });
    const down = await scroll(700);
    assert.equal(down.width, width);
    assert(down.scrollTop > 0, 'The recommendation list scrolls');
    assert.equal(down.barVisible, false, 'The search and filter bar scrolls out of the tile');
    assert.equal(down.panelVisible, false, 'The open filter panel scrolls out of the tile');
    await checkControls();
    await tile.screenshot({ path: `tmp/smoke-recommended-${width}-scrolled.png` });
    const top = await scroll(0);
    assert(top.barVisible && top.panelVisible, 'The bar and panel are visible at the top');
    await checkControls();
    await tile.screenshot({ path: `tmp/smoke-recommended-${width}-top.png` });
    console.log(JSON.stringify({ down, top }));
  }
  await scroll(700);
  await page.evaluate((event) => {
    history.pushState(null, '', '/?smoke=next');
    document.dispatchEvent(new Event(event));
  }, NAV_EVENT);
  assert.equal(await tile.evaluate((el) => el.scrollTop), 0);
  await checkControls();
  assert.deepEqual(errors, [], 'No extension errors or unexpected warnings');
} finally {
  await ctx.close();
}
