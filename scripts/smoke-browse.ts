// Live smoke for the one youtube.com workspace: Home -> search -> watch -> search -> Home -> a search tab -> a
// channel, by YouTube's own links. Every step keeps the tiles where they are (pane ids and rects), and every search
// keeps its tab until it is closed; the tab that shows the address comes forward and holds YouTube's page.
import assert from 'node:assert/strict';
import { cardsShown, launch, rect, searchFor, tabCenter, tabs, tiles } from './smoke-lib.ts';
import { checkSearchStart } from './smoke-search-start.ts';
import { checkChannelSides } from './smoke-sides.ts';

const { ctx, page, sw, errors, welcome: openWelcome, installed } = await launch();
const LOFI = 'search~q:lofi%20hip%20hop';
const JAZZ = 'search~q:jazz%20piano';

const geometry = async (): Promise<string> =>
  (await tiles(page)).map((t) => `${t.id}@${t.rect}`).join(' ');
const front = async (): Promise<string[]> => (await tiles(page)).map((t) => t.active ?? '');
const search = async (text: string): Promise<void> => {
  await searchFor(page, text);
  await page.waitForURL((url) => url.pathname === '/results');
  await page.waitForTimeout(6000);
};
try {
  // The welcome page states what is recorded, and its switch turns stats off and on again.
  const consent = { installed, before: false, after: false };
  {
    const welcome = await openWelcome();
    await welcome.waitForLoadState();
    const on = () =>
      sw.evaluate(
        async () =>
          ((await chrome.storage.local.get('settings')).settings as { statsEnabled?: boolean })
            ?.statsEnabled !== false,
      );
    consent.before = await on();
    await welcome.locator('button:has-text("Turn stats off")').click();
    await welcome.waitForTimeout(500);
    consent.after = (await welcome.locator('button:has-text("Turn stats on")').count()) === 1;
    assert(consent.after, 'The welcome switch offers to turn statistics back on');
    assert.equal(await on(), false);
    await welcome.locator('button:has-text("Turn stats on")').click();
    await welcome.waitForTimeout(300);
    assert.equal(await on(), true);
    await welcome.close();
  }

  await page.goto('https://www.youtube.com/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(7000);
  const layout = await geometry();
  const home = { tabs: await tabs(page), front: await front() };
  assert(home.front.includes('home'), 'Home comes forward on the home page');
  assert(home.tabs.split('|').includes('player'), 'Home shares its workspace with the player');
  await page.screenshot({ path: 'tmp/smoke-browse-home.png' });

  await checkSearchStart(page, (await front()).length);

  await search('lofi hip hop');
  const results = {
    tabs: await tabs(page),
    front: await front(),
    slot: await rect(page, '[ytenrich-slot=page]'),
    body: await rect(page, `shadow:.body[data-view="${LOFI}"]`),
    tag: await page.evaluate(() =>
      document.querySelector('[ytenrich-slot=page]')?.tagName.toLowerCase(),
    ),
  };
  assert(results.front.includes(LOFI), 'The search tab comes forward');
  assert.equal(results.tag, 'ytd-search');
  assert(results.slot && results.slot === results.body, "The search tab holds YouTube's results");
  assert.equal(await geometry(), layout, 'Searching keeps every tile');
  await page.screenshot({ path: 'tmp/smoke-browse-search.png' });
  // More results load on scroll inside the tab.
  const count = () =>
    page
      .locator('[ytenrich-slot=page] a[href^="/watch?"]')
      .evaluateAll(
        (links) =>
          new Set(links.map((l) => new URL((l as HTMLAnchorElement).href).searchParams.get('v')))
            .size,
      );
  const before = await count();
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => {
      const s = document.querySelector('[ytenrich-slot=page]');
      s?.scrollTo(0, s.scrollHeight);
    });
    await page.waitForTimeout(3500);
  }
  const infinite = { before, after: await count() };
  assert(infinite.after > infinite.before, 'Scrolling the search tab loads more results');

  const origin = await page.evaluate(() => performance.timeOrigin);
  await page.evaluate(() => document.querySelector('[ytenrich-slot=page]')?.scrollTo(0, 0));
  await page.waitForTimeout(500);
  await page.locator('ytenrich-search .rcard:not(.tall):visible').first().click();
  await page.waitForURL((url) => url.pathname === '/watch');
  await page.waitForTimeout(6000);
  const watch = {
    tabs: await tabs(page),
    front: await front(),
    player: await rect(page, '[ytenrich-slot=player]'),
  };
  assert(watch.front.includes('player'), 'Player comes forward on the watch page');
  assert(watch.tabs.split('|').includes(LOFI), 'The search tab stays after opening a result');
  assert.equal(watch.player, await rect(page, 'shadow:.body[data-view=player]'));
  assert.equal(await page.evaluate(() => performance.timeOrigin), origin, 'SPA navigation');
  assert.equal(await geometry(), layout, 'Watching keeps every tile');
  await page.screenshot({ path: 'tmp/smoke-browse-watch.png' });

  await search('jazz piano');
  const second = { tabs: await tabs(page), front: await front(), url: page.url() };
  assert(second.front.includes(JAZZ), 'A new search opens its own tab');
  assert(second.tabs.split('|').includes(LOFI), 'The first search tab stays');

  await page.click('ytenrich-topbar .logo'); // the bar is on here (checkSearchStart)
  await page.waitForTimeout(2000);
  assert(second.url === page.url(), 'Home leaves the page as it is');
  const back = { tabs: await tabs(page), front: await front() };
  assert(back.front.includes('home'), 'Home comes forward again');
  for (const t of [LOFI, JAZZ]) assert(back.tabs.split('|').includes(t), `${t} stays on Home`);
  assert.equal(await geometry(), layout, 'Home keeps every tile');
  const shown = await page.evaluate(
    () =>
      document.querySelector('ytenrich-root')?.shadowRoot?.querySelector('.tab.playing') !== null,
  );

  // A search tab clicked away from its results goes back to them.
  const at = await tabCenter(page, LOFI);
  assert(at, 'The lofi tab is on screen');
  await page.mouse.click(at.x, at.y);
  await page.waitForURL((url) => url.searchParams.get('search_query') === 'lofi hip hop');
  await page.waitForTimeout(5000);
  const again = { front: await front(), slot: await rect(page, '[ytenrich-slot=page]') };
  assert(again.front.includes(LOFI) && again.slot, 'The search tab shows its results again');

  // Tabs are saved: a reload keeps both searches.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(7000);
  const reloaded = await tabs(page);
  for (const t of [LOFI, JAZZ]) assert(reloaded.split('|').includes(t), `${t} survives a reload`);
  // ...and their last results: the jazz tab shows its kept cards the moment it comes forward, before its search runs.
  const kept = cardsShown(page, JAZZ);
  // Home shares that pane while a video plays, so the jazz tab may sit past the strip's edge: scrolled to, as a person would.
  await page.locator(`ytenrich-root .tab[data-view="${JAZZ}"]`).click();
  const keptCards = await kept;
  assert(keptCards > 0, 'A search tab keeps its last results across a reload');
  await page.waitForURL((url) => url.searchParams.get('search_query') === 'jazz piano');

  await page.goto('https://www.youtube.com/@YouTube/videos', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(7000);
  const channel = {
    tabs: await tabs(page),
    front: await front(),
    tag: await page.locator('[ytenrich-slot=page]').evaluate((e) => e.localName),
    slot: await rect(page, '[ytenrich-slot=page]'),
    body: await rect(page, 'shadow:.body[data-view=page]'),
  };
  assert(channel.front.includes('page') && channel.tag === 'ytd-browse', 'Page shows the channel');
  assert.equal(channel.slot, channel.body, 'Page fills its tile');
  await checkChannelSides(page);
  // Home's frosted-glass band (signed in only) must not cover the tab strips: force its mode and hit-test the strip.
  const frostedCovered = await page.evaluate(() => {
    const f = document.querySelector('ytd-app #frosted-glass');
    f?.classList.replace('none', 'with-chipbar');
    return document.elementFromPoint(400, 70)?.tagName.toLowerCase() !== 'ytenrich-root';
  });
  assert.equal(frostedCovered, false, 'Native frosted glass leaves the tile tabs clickable');
  await page.screenshot({ path: 'tmp/smoke-browse-channel.png' });
  console.log(
    JSON.stringify(
      {
        consent,
        layout,
        home,
        results,
        infinite,
        watch,
        second,
        back,
        shown,
        again,
        reloaded,
        keptCards,
        channel,
        errors,
      },
      null,
      1,
    ),
  );
  assert.deepEqual(errors, [], 'No extension errors or unexpected warnings');
} catch (error) {
  console.error(
    JSON.stringify({ url: page.url(), tabs: await tabs(page).catch(() => ''), errors }),
  );
  await page.screenshot({ path: 'tmp/smoke-browse-fail.png' }).catch(() => undefined);
  throw error;
} finally {
  await ctx.close();
}
