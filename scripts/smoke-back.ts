// Live smoke for Back and Forward per tab (`wm/tab-history.ts`): Page, Player and a search tab each step through
// their own addresses over what other tabs showed in between, by Alt+←/→ and the mouse's side buttons; the toolbar's
// Back keeps the browser's order; own views leave the keys to the browser.
import assert from 'node:assert/strict';
import { launch, tabCenter, tabs } from './smoke-lib.ts';

const { ctx, page, errors } = await launch();
const path = (): string => {
  const u = new URL(page.url());
  return (
    u.pathname +
    (u.searchParams.get('search_query') ? `?q=${u.searchParams.get('search_query')}` : '')
  );
};
const settle = (ms = 5000) => page.waitForTimeout(ms);
/** Presses a tab so its tile is the one the keys act on (Page's and own views' tabs do not navigate). */
const focusTile = async (tab: string): Promise<{ x: number; y: number }> => {
  const at = await tabCenter(page, tab);
  assert(at, `${tab} is on screen`);
  await page.mouse.click(at.x, at.y);
  return at;
};
const side = async (button: 'back' | 'forward', at: { x: number; y: number }): Promise<void> => {
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at });
  for (const type of ['mousePressed', 'mouseReleased'] as const)
    await cdp.send('Input.dispatchMouseEvent', { type, button, clickCount: 1, ...at });
  await cdp.detach();
};
try {
  const api = await page.evaluate(() => 'navigation' in window);
  await page.goto('https://www.youtube.com/@YouTube', { waitUntil: 'domcontentloaded' });
  await settle(6000);
  await page.goto('https://www.youtube.com/@Google', { waitUntil: 'domcontentloaded' });
  await settle(6000);
  await page.fill(
    'ytd-masthead input.ytSearchboxComponentInput, ytd-masthead input#search',
    'lofi',
  );
  await page.keyboard.press('Enter');
  await page.waitForURL((u) => u.pathname === '/results');
  await settle();
  await page.locator('ytenrich-search .rcard:not(.tall):visible').first().click();
  await page.waitForURL((u) => u.pathname === '/watch');
  await settle(6000);
  const start = { path: path(), tabs: await tabs(page) };

  // Own views leave the keys to the browser: with History in front ytenrich takes no step (Page would go to @Google).
  await focusTile('history');
  await page.keyboard.press('Alt+ArrowLeft');
  await settle(3000);
  const ownView = path();
  assert.notEqual(ownView, '/@Google', 'An own view takes no tab step');
  if (ownView !== start.path) {
    await page.goBack().catch(() => undefined); // undo a browser step, if the browser took one
    await page.goForward().catch(() => undefined);
    await settle();
  }

  // Page goes back to its previous page (@YouTube), over the search and the video.
  const at = await focusTile('page');
  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForURL((u) => u.pathname === '/@YouTube');
  await settle();
  const pageBack = path();
  // Forward in Page skips nothing of its own: @Google.
  await focusTile('page');
  await page.keyboard.press('Alt+ArrowRight');
  await page.waitForURL((u) => u.pathname === '/@Google');
  await settle();
  const pageForward = path();
  // The side button acts on the tile under the pointer like Alt+←.
  await side('back', at);
  await page.waitForURL((u) => u.pathname === '/@YouTube', { timeout: 15000 });
  await settle();
  const sideBack = path();
  // Player, clicked away from a video after those reloads, shows its video again (from the history).
  await focusTile('page');
  await page.keyboard.press('Alt+ArrowRight');
  await page.waitForURL((u) => u.pathname === '/@Google');
  await settle();
  await focusTile('player');
  await page.waitForURL((u) => u.pathname === '/watch');
  await settle();
  const player = path();

  console.log(
    JSON.stringify(
      { api, start, ownView, pageBack, pageForward, sideBack, player, errors },
      null,
      1,
    ),
  );
  assert.equal(pageBack, '/@YouTube');
  assert.equal(pageForward, '/@Google');
  assert.equal(sideBack, '/@YouTube');
  assert.deepEqual(errors, [], 'No extension errors or unexpected warnings');
} catch (error) {
  console.error(JSON.stringify({ url: page.url(), errors }));
  await page.screenshot({ path: 'tmp/smoke-back-fail.png' }).catch(() => undefined);
  throw error;
} finally {
  await ctx.close();
}
