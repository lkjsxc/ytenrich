// Part of smoke: i3's direction keys on a live watch page. Alt+Shift+J/K go to the tile below and back up, the
// current tile is marked (`.pane.cur`), Ctrl+Alt+Shift+J moves the tab in front into the tile below, and
// Alt+Shift+] / = make that tile taller and wider (then [ and - give the room back), and Ctrl+Alt+Shift+1 / 9
// bring its first and last tab forward (the first tab's tooltip names its chord).
import assert from 'node:assert/strict';
import type { Page } from 'playwright';

type Pane = {
  id: string;
  top: number;
  w: number;
  h: number;
  cur: boolean;
  tip: string;
  tabs: string[];
  active: string;
};
const panes = (page: Page): Promise<Pane[]> =>
  page.evaluate(() =>
    [
      ...(document
        .querySelector('ytenrich-root')
        ?.shadowRoot?.querySelectorAll<HTMLElement>('.pane') ?? []),
    ].map((p) => ({
      id: p.dataset.pane ?? '',
      top: Math.round(p.getBoundingClientRect().top),
      w: Math.round(p.getBoundingClientRect().width),
      h: Math.round(p.getBoundingClientRect().height),
      cur: p.classList.contains('cur'),
      tip: p.querySelector<HTMLElement>('.tab')?.title ?? '',
      tabs: [...p.querySelectorAll<HTMLElement>('.tab')].map((t) => t.dataset.view ?? ''),
      active: p.querySelector<HTMLElement>('.tab.active')?.dataset.view ?? '',
    })),
  );

export async function checkKeys(page: Page): Promise<void> {
  const top = (await panes(page)).reduce((a, b) => (b.top < a.top ? b : a));
  await page.mouse.click(Math.round(page.viewportSize()!.width / 2), top.top + 12); // the top tile's bar
  await page.waitForTimeout(200);
  const start = await panes(page);
  await page.keyboard.press('Alt+Shift+KeyJ');
  await page.waitForTimeout(300);
  const down = await panes(page);
  await page.screenshot({ path: 'tmp/smoke-keys.png' });
  await page.keyboard.press('Alt+Shift+KeyK');
  await page.waitForTimeout(300);
  const up = await panes(page);
  const front = start.find((p) => p.cur)?.active ?? '';
  await page.keyboard.press('Control+Alt+Shift+KeyJ');
  await page.waitForTimeout(500);
  const moved = await panes(page);
  const cur = (list: Pane[]) => list.filter((p) => p.cur);
  for (const k of ['BracketRight', 'Equal']) await page.keyboard.press(`Alt+Shift+${k}`);
  await page.waitForTimeout(400);
  const grown = cur(await panes(page))[0];
  await page.screenshot({ path: 'tmp/smoke-keys-resize.png' });
  for (const k of ['BracketLeft', 'Minus']) await page.keyboard.press(`Alt+Shift+${k}`);
  await page.waitForTimeout(400);
  const back = cur(await panes(page))[0];
  const was = cur(moved)[0];
  await page.keyboard.press('Control+Alt+Shift+Digit1');
  await page.waitForTimeout(300);
  const first = cur(await panes(page))[0];
  await page.keyboard.press('Control+Alt+Shift+Digit9');
  await page.waitForTimeout(300);
  const last = cur(await panes(page))[0];
  const facts = {
    start: cur(start).map((p) => p.top),
    down: cur(down).map((p) => p.top),
    up: cur(up).map((p) => p.top),
    moved: { front, curTabs: cur(moved)[0]?.tabs ?? [], panes: moved.length },
    numbers: { tip: first?.tip, first: first?.active, last: last?.active },
    resize: { was: [was?.w, was?.h], grown: [grown?.w, grown?.h], back: [back?.w, back?.h] },
  };
  console.log(JSON.stringify({ keys: facts }));
  assert.equal(cur(start).length, 1, 'One tile is marked current');
  assert.equal(cur(start)[0]?.id, top.id, 'A click marks its tile current');
  assert(cur(down)[0]!.top > top.top, 'Alt+Shift+J goes to the tile below');
  assert.equal(cur(up)[0]?.id, top.id, 'Alt+Shift+K comes back up');
  assert(cur(moved)[0]?.tabs.includes(front), 'Ctrl+Alt+Shift+J moves the tab in front down');
  assert(cur(moved)[0]!.top > top.top || moved.length < start.length, 'into the tile below');
  assert(grown!.h > was!.h || grown!.w > was!.w, 'Alt+Shift+] / = grow the current tile');
  assert(grown!.h >= was!.h && grown!.w >= was!.w, 'and neither key shrinks it');
  assert(
    Math.abs(back!.h - was!.h) < 3 && Math.abs(back!.w - was!.w) < 3,
    '[ and - give the room back',
  );
  assert.equal(first?.active, was?.tabs[0], 'Ctrl+Alt+Shift+1 brings the first tab forward');
  assert.equal(last?.active, was?.tabs.at(-1), 'Ctrl+Alt+Shift+9 the last');
  assert(first?.tip.endsWith('Ctrl+Alt+Shift+1'), 'the first tab’s tooltip names its chord');
}
