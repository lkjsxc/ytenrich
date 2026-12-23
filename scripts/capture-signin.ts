// The top right from a cold profile: node scripts/capture-signin.ts <out-dir> [url-path]. Live youtube.com, signed out,
// or with YTE_SIGNED_IN=1 with the controls YouTube draws for an account (`signed-in-page.ts`).
// For each width and theme: when ytenrich's bar, its Sign in and YouTube's own Sign in first exist (ms from navigation
// start), every pair of the bar's controls that overlap, and pictures while loading and after.
import { mkdirSync } from 'node:fs';
import { asSignedIn } from './signed-in-page.ts';
import { launch } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/signin';
const path = process.argv[3] ?? '/';
const LANG = process.env.YTE_HL ?? 'en';
mkdirSync(out, { recursive: true });

const run = async (width: number, dark: boolean) => {
  const { ctx, page, errors } = await launch(
    { introDone: true },
    { desktopUa: true, width, height: 900, dark },
  );
  const name = `${width}${dark ? '-dark' : ''}`;
  const shot = (s: string) => page.screenshot({ path: `${out}/${name}-${s}.png` });
  try {
    if (process.env.YTE_SIGNED_IN) await asSignedIn(page);
    await ctx.addCookies([
      {
        name: 'PREF',
        value: `hl=${LANG}&gl=US${dark ? '&f6=400' : ''}`,
        domain: '.youtube.com',
        path: '/',
      },
    ]);
    await page.addInitScript(() => {
      const t: Record<string, number> = {};
      (window as unknown as { __t: typeof t }).__t = t;
      const mark = (k: string, on: unknown): void => {
        if (on && !(k in t)) t[k] = Math.round(performance.now());
      };
      const look = (): void => {
        const q = (s: string) => document.querySelector<HTMLElement>(s);
        const own = q('ytenrich-topbar .signin');
        const r = own?.getBoundingClientRect();
        mark('bar', q('ytenrich-topbar'));
        mark('ownFace', q('ytenrich-topbar .act img'));
        mark('logo', q('ytenrich-topbar .logo svg'));
        mark('ownSignin', own);
        mark(
          'ownSigninHit',
          r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === own,
        );
        mark('ytSignin', q('ytd-masthead #end a[href*="ServiceLogin"]'));
        mark('ytSkeleton', q('#masthead-skeleton-icons'));
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await page.goto(`https://www.youtube.com${path}`, { waitUntil: 'commit' });
    for (const ms of [400, 500, 700, 1200]) {
      await page.waitForTimeout(ms);
      await shot(`load-${await page.evaluate(() => Math.round(performance.now()))}`);
    }
    await page.waitForTimeout(6000);
    await shot('done');
    const facts = await page.evaluate(() => {
      const els = [
        ...document.querySelectorAll<HTMLElement>(
          'ytenrich-topbar > :not(.gap, .end, ytenrich-find, ytenrich-volume, ytenrich-spaces), ytenrich-topbar ytenrich-spaces, ytenrich-topbar :is(.act, .signin)',
        ),
      ].filter((e) => e.checkVisibility());
      const box = els.map((e) => {
        const r = e.getBoundingClientRect();
        return {
          n: e.getAttribute('aria-label') ?? e.textContent?.trim() ?? e.localName,
          b: [r.left, r.top, r.width, r.height].map((x) => Math.round(x * 10) / 10),
          clipped: e.scrollWidth > e.clientWidth + 1,
          hit: e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
        };
      });
      const over: string[] = [];
      for (const [i, a] of box.entries())
        for (const c of box.slice(i + 1)) {
          const [al = 0, , aw = 0] = a.b;
          const [cl = 0, , cw = 0] = c.b;
          if (al < cl + cw - 0.5 && cl < al + aw - 0.5) over.push(`${a.n} × ${c.n}`);
        }
      return { t: (window as unknown as { __t: unknown }).__t, over, box };
    });
    console.log(JSON.stringify({ name, path, LANG, ...facts, errors }));
  } finally {
    await ctx.close();
  }
};
const only = process.env.YTE_WIDTHS?.split(',').map(Number);
for (const [w, dark] of [
  [480, false],
  [800, false],
  [1280, false],
  [1440, false],
  [1440, true],
  [1920, false],
] as const)
  if (!only || only.includes(w)) await run(w, dark);
