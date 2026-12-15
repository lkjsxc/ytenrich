// Tab reorder, live: node scripts/capture-reorder.ts <out-dir>. Signed out at 1440×900 on Home: drags the main
// tile's first tab along its own bar to the far end, at the bar's middle and at its lower edge (where a drop counted
// as the tile's top edge and split it, before the bar's measured height was used), and prints each layout after.
import { mkdirSync } from 'node:fs';
import { launch } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/reorder';
mkdirSync(out, { recursive: true });
const { ctx, page, errors } = await launch(
  { introDone: true },
  { desktopUa: true, width: 1440, height: 900 },
);
const layout = () =>
  page.evaluate(() =>
    [...(document.querySelector('ytenrich-root')?.shadowRoot?.querySelectorAll('.pane') ?? [])].map(
      (p) => [...p.querySelectorAll('.tab')].map((t) => t.getAttribute('data-view')).join('|'),
    ),
  );
const geometry = () =>
  page.evaluate(() => {
    const pane = document.querySelector('ytenrich-root')?.shadowRoot?.querySelector('.pane');
    const bar = pane?.querySelector('.strip')?.getBoundingClientRect();
    const tabs = [...(pane?.querySelectorAll('.strip > .tab') ?? [])].map((t) =>
      t.getBoundingClientRect(),
    );
    const first = tabs[0];
    const last = tabs[tabs.length - 1];
    return bar && first && last
      ? { top: bar.top, bottom: bar.bottom, from: first.left + first.width / 2, to: last.right - 4 }
      : null;
  });
const drag = async (fy: number) => {
  const g = await geometry();
  if (!g) return null;
  const y = g.top + (g.bottom - g.top) * fy;
  await page.mouse.move(g.from, (g.top + g.bottom) / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(g.from + ((g.to - g.from) * i) / 10, y);
  await page.mouse.up();
  await page.waitForTimeout(600);
  return layout();
};
try {
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  await page.goto('https://www.youtube.com/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('ytenrich-root', { timeout: 60_000 });
  await page.waitForTimeout(4000);
  const facts: Record<string, unknown> = { start: await layout(), bar: await geometry() };
  facts.middle = await drag(0.5);
  facts.lower = await drag(0.92);
  await page.screenshot({ path: `${out}/reorder-after.png` });
  console.log(JSON.stringify({ ...facts, errors }));
} finally {
  await ctx.close();
}
