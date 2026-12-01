// Watch next captures: node scripts/capture-ended.ts <out-dir> [video id]. Dark and light, at three viewports.
import { mkdirSync } from 'node:fs';
import { launch } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/ended';
const id = process.argv[3] ?? 'dQw4w9WgXcQ';
const SIZES = [
  ['watch', 1440, 900],
  ['wide', 2200, 1200],
  ['phone', 390, 844],
] as const;
mkdirSync(out, { recursive: true });

for (const theme of ['dark', 'light'] as const) {
  const { ctx, page } = await launch(
    { introDone: true },
    {
      desktopUa: true,
      dark: theme === 'dark',
      width: 1440,
      height: 900,
      args: ['--autoplay-policy=no-user-gesture-required'],
    },
  );
  try {
    await ctx.addCookies([
      {
        name: 'PREF',
        value: 'hl=en&gl=US',
        domain: '.youtube.com',
        path: '/',
      },
    ]);
    await page.goto(`https://www.youtube.com/watch?v=${id}`, { waitUntil: 'domcontentloaded' });
    await page.locator('[ytenrich-slot=player]').waitFor();
    await page.waitForFunction(
      () => {
        const p = document.querySelector('#movie_player') as
          | (HTMLElement & { getPlayerState?(): number })
          | null;
        return (
          p?.getPlayerState?.() === 1 &&
          p.matches('.playing-mode:not(.ad-showing)') &&
          (p.querySelector('video')?.currentTime ?? 0) > 0.4
        );
      },
      undefined,
      { timeout: 120_000 },
    );
    await page.evaluate(() => {
      const p = document.querySelector('#movie_player') as HTMLElement & {
        getDuration(): number;
        seekTo(t: number, a: boolean): void;
      };
      p.seekTo(p.getDuration() - 8, true);
    });
    await page.locator('[data-ended-card]').first().waitFor({ timeout: 60_000 });
    for (const [name, width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${out}/${theme}-${name}.png` });
      await page
        .locator('#movie_player')
        .screenshot({ path: `${out}/${theme}-${name}-player.png` });
    }
  } finally {
    await ctx.close();
  }
}
