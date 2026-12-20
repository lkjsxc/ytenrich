// Notifications, live: node scripts/capture-notifications.ts <out-dir> [cycles]. Signed out, fresh profile, 1440×900.
// 1. The bell as YouTube draws it signed in (tests/fixtures/masthead-bell.html, read from a signed-in youtube.com
//    2026-12-20) is put in the hidden masthead: the bar's copy must draw at the size of its own icons (owner Post
//    305760: the bell was larger than every other icon).
// 2. The Notifications tab is closed and opened again `cycles` times (default 20) from the New tab page, each time
//    checked to show its note, and the page's DOM counters and JS heap (after GC) are compared with the same cycles
//    of the Stats tab, so growth that only Notifications shows stands out from YouTube's own. With the bell in place
//    first, each view of the tab presses it as signed in; nothing answers, so the tab must say its read did not open.
// `YTE_DIST=<dir>` runs another build (a release's) for a before/after comparison.
import { mkdirSync, readFileSync } from 'node:fs';
import { Window } from 'happy-dom';
import type { Page } from 'playwright';
import { launch } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/notifications';
const cycles = Number(process.argv[3] ?? 20);
const withBellCycles = Math.min(cycles, 10); // each waits out the reader's 6 s
mkdirSync(out, { recursive: true });
type Tree = string | { tag: string; ns: string; attrs: [string, string][]; kids: Tree[] };
const toTree = (n: Node): Tree =>
  n.nodeType === 3
    ? (n.textContent ?? '')
    : {
        tag: (n as Element).localName,
        ns: (n as Element).namespaceURI ?? 'http://www.w3.org/1999/xhtml',
        attrs: [...(n as Element).attributes].map((a) => [a.name, a.value]),
        kids: [...n.childNodes].filter((k) => k.nodeType === 1 || k.nodeType === 3).map(toTree),
      };
const fixture = new Window().document;
fixture.body.innerHTML = readFileSync('tests/fixtures/masthead-bell.html', 'utf8');
const BELL = toTree(fixture.body.firstElementChild as unknown as Node);

const { ctx, page, errors } = await launch(
  { introDone: true },
  { desktopUa: true, width: 1440, height: 900 },
);
const root = page.locator('ytenrich-root');
// Signed out YouTube never draws the bell. A plain element of its name, and spans for YouTube's components inside it
// (each would restamp itself empty on upgrade), keep the measured markup: the button, the icon and its wrappers.
await page.addInitScript(() => {
  const define = customElements.define.bind(customElements);
  customElements.define = (name, ctor, opts) =>
    define(
      name,
      name === 'ytd-notification-topbar-button-renderer' ? class extends HTMLElement {} : ctor,
      opts,
    );
});

async function counters(p: Page): Promise<Record<string, number>> {
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('Performance.enable');
  const { metrics } = await cdp.send('Performance.getMetrics');
  const dom = await cdp.send('Memory.getDOMCounters');
  await cdp.detach();
  const heap = metrics.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0;
  return {
    heapMb: Math.round(heap / 1e5) / 10,
    nodes: dom.nodes,
    listeners: dom.jsEventListeners,
    documents: dom.documents,
  };
}

/** Icon sizes in the bar, by button label. */
const icons = (): Promise<Record<string, string>> =>
  page.evaluate(() => {
    const out: Record<string, string> = {};
    for (const b of document.querySelectorAll<HTMLElement>(
      'ytenrich-topbar button, ytenrich-topbar a',
    )) {
      const svg = b.querySelector('svg');
      if (!svg) continue;
      const r = svg.getBoundingClientRect();
      out[b.getAttribute('aria-label') || b.title || b.className] =
        `${Math.round(r.width)}x${Math.round(r.height)}`;
    }
    return out;
  });

const tab = (view: string) => root.locator(`.tab[data-view="${view}"]`);
async function close(view: string): Promise<void> {
  const x = tab(view).first().locator('.x');
  for (let i = 0; i < 3 && (await tab(view).count()); i++) await x.click();
}
async function open(view: string, title: string): Promise<boolean> {
  await tab('stats').count(); // a pane to open in: the current tile
  await page.keyboard.press('Alt+Shift+N');
  await root.locator('button.ncard', { hasText: title }).first().click();
  await tab(view).first().waitFor({ timeout: 5000 });
  if (view !== 'notifications') return true;
  // Signed out (no bell YouTube would answer) the tab says so; signed in it lists rows or "No notifications."
  const note = root.locator('.view:has(.nhead) > p').filter({ hasText: /\S/ }).first();
  const text = await note.innerText({ timeout: 8000 }).catch(() => '');
  const ok = /Sign in to YouTube|No notifications|did not open|Reading/.test(text);
  if (!ok) misses.push(text.slice(0, 80));
  return ok;
}

async function churn(view: string, title: string, n = cycles): Promise<Record<string, unknown>> {
  const samples = [await counters(page)];
  let ok = 0;
  for (let i = 1; i <= n; i++) {
    await close(view);
    if (await open(view, title)) ok++;
    if (i % 10 === 0 || i === n) samples.push(await counters(page));
  }
  return { ok: `${ok}/${n}`, samples };
}

const facts: Record<string, unknown> = {};
const misses: string[] = []; // opens whose tab showed no note, what it showed
try {
  await page.goto('https://www.youtube.com/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('ytenrich-topbar', { timeout: 60_000 });
  await page.waitForTimeout(6000);
  facts.signedOut = await icons();
  // YouTube enforces Trusted Types on every HTML parser, so the markup goes in as a tree, element by element.
  await page.evaluate((tree) => {
    const make = (n: Tree): Node => {
      if (typeof n === 'string') return document.createTextNode(n);
      const inner = n.tag.includes('-') && n.tag !== 'ytd-notification-topbar-button-renderer';
      const el = document.createElementNS(n.ns, inner ? 'span' : n.tag);
      for (const [k, v] of n.attrs) el.setAttribute(k, v);
      el.append(...n.kids.map(make));
      return el;
    };
    document.querySelector('ytd-masthead #end #buttons')?.prepend(make(tree));
  }, BELL);
  await page.mouse.wheel(0, 200); // a scanner tick: the bar reads YouTube's controls again
  await page.waitForTimeout(1500);
  facts.withBell = await icons();
  await page.locator('ytenrich-topbar').screenshot({ path: `${out}/bar-with-bell.png` });
  // Maximized, the tab's read must leave the tile maximized (its Escape closes YouTube's menu, not the tile), and an
  // unanswered read must say so rather than "Sign in".
  await tab('notifications').first().click();
  await page.keyboard.press('Alt+Shift+F');
  const maxed = () => root.locator('button[title^="Restore tile"]').count();
  facts.maximized = await maxed(); // its first view started a read, which YouTube does not answer here
  facts.noteAtMax = await root.locator('.view:has(.nhead) > p').first().innerText();
  await page.waitForTimeout(7500);
  facts.maximizedAfterRead = await maxed();
  facts.noteWithBell = await root.locator('.view:has(.nhead) > p').first().innerText();
  if (await maxed()) await page.keyboard.press('Alt+Shift+F');
  // Signed in, each view of the tab presses the bell; here nothing answers, so each read ends as not read.
  facts.notificationsWithBell = await churn('notifications', 'Notifications', withBellCycles);
  await page.evaluate(() =>
    document.querySelector('ytd-masthead ytd-notification-topbar-button-renderer')?.remove(),
  );
  await page.mouse.wheel(0, -200);
  await page.waitForTimeout(1000);
  await page.waitForTimeout(6500); // the churn's last read waits out its 6 s
  await tab('notifications').first().click();
  const refresh = root.locator('.nhead button').first();
  if (await refresh.isVisible()) await refresh.click(); // no bell now
  await page.waitForTimeout(1000);
  facts.note = await root.locator('.view:has(.nhead) > p').first().innerText();
  await page.screenshot({ path: `${out}/notifications.png` });
  facts.stats = await churn('stats', 'Stats');
  facts.notifications = await churn('notifications', 'Notifications');
  facts.stats2 = await churn('stats', 'Stats');
  facts.misses = misses;
  facts.errors = errors;
  console.log(JSON.stringify(facts, null, 1));
} finally {
  await ctx.close();
}
