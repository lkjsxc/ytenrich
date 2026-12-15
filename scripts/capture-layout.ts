// The default youtube.com layout and the Notifications tab, live: node scripts/capture-layout.ts <out-dir>. Signed out,
// fresh profile, 1440×900 then 700×900: Home, then a playing video, then Notifications brought forward (signed out
// it says it needs a signed-in YouTube).
import { mkdirSync } from 'node:fs';
import { launch, searchFor } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/layout';
mkdirSync(out, { recursive: true });
const { ctx, page, errors } = await launch(
  { introDone: true, statsEnabled: true },
  { desktopUa: true, width: 1440, height: 900 },
);
const shot = (name: string) => page.screenshot({ path: `${out}/layout-${name}.png` });
const root = page.locator('ytenrich-root');
const layout = () =>
  page.evaluate(() =>
    [...(document.querySelector('ytenrich-root')?.shadowRoot?.querySelectorAll('.pane') ?? [])].map(
      (p) =>
        [...p.querySelectorAll('.tab')]
          .map((t) => (t.classList.contains('active') ? `*${t.textContent}` : t.textContent))
          .join('|'),
    ),
  );
const facts: Record<string, unknown> = {};
try {
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  await page.goto('https://www.youtube.com/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('ytenrich-root', { timeout: 60_000 });
  await page.waitForTimeout(6000);
  facts.home = await layout();
  await shot('home-1440');
  await searchFor(page, 'lofi girl');
  await page.waitForURL(/\/results\?/, { timeout: 30_000 });
  await page.waitForTimeout(5000);
  await page.locator('ytenrich-search a.rcard').first().click();
  await page.waitForURL(/\/watch\?/, { timeout: 30_000 });
  await page.waitForTimeout(8000);
  facts.watch = await layout();
  await shot('watch-1440');
  await root.locator('.tab[data-view="notifications"]').click();
  await page.waitForTimeout(2500);
  facts.notifications = await root.locator('.view:has(.nhead)').innerText();
  await shot('notifications-1440');
  await page.setViewportSize({ width: 700, height: 900 });
  await page.waitForTimeout(1500);
  await shot('watch-700');
  facts.errors = errors;
  console.log(JSON.stringify(facts, null, 1));
} finally {
  await ctx.close();
}
