// Performance against plain youtube.com: node scripts/bench.ts [runs] [out.json]. Each run is a fresh signed-out
// profile, alternating plain Chromium and Chromium with dist/ (ytenrich at its defaults, welcome acknowledged), same
// machine and network, so the network's drift falls on both. Per run:
// - watch: navigation start → the first `playing` of the player's media (an advertisement counts: it is what the
//   viewer sees first), and the page's JS heap 20 s later (CDP; content scripts share it);
// - results: a search results page scrolled by the wheel (40 × 300px, 120 ms apart; ytenrich's search tab or
//   YouTube's own list), every frame's interval from requestAnimationFrame meanwhile, and the results YouTube had
//   loaded by the end (ytenrich's denser list reaches further down in the same distance);
// - back: watch → the logo (Home) → 3 s → back to the video (Back; with ytenrich the Player tab): how long the picture stood still from Back, sampled every 100 ms.
// Prints the medians (raw runs to out.json). Headless Chromium here: compare the columns, not with a desktop.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type Page } from 'playwright';
import { chromiumExe } from './smoke-lib.ts';

const RUNS = Number(process.argv[2] ?? 4);
const OUT = process.argv[3] ?? 'tmp/bench/bench.json';
const VIDEO = process.env.YTE_VIDEO ?? 'dQw4w9WgXcQ';
const ext = resolve(process.env.YTE_DIST ?? 'dist');
mkdirSync('tmp/bench', { recursive: true });
type Mode = 'plain' | 'ytenrich';
type Run = { mode: Mode; startMs?: number; heapMb?: number; frames?: Frames; stillMs?: number };
type Frames = { count: number; p50: number; p95: number; over50: number; results: number };

const quantile = (xs: number[], q: number): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0) : Number.NaN;
};

async function open(mode: Run['mode']) {
  const dir = mkdtempSync(resolve('tmp/bench/p-'));
  const ctx = await chromium.launchPersistentContext(dir, {
    headless: true,
    ...(chromiumExe() ? { executablePath: chromiumExe() } : {}),
    viewport: { width: 1440, height: 900 },
    locale: 'en-US',
    args:
      mode === 'ytenrich' ? [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] : [],
  });
  if (mode === 'ytenrich') {
    const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
    await sw.evaluate(() => chrome.storage.local.set({ settings: { introDone: true } }));
    await new Promise((r) => setTimeout(r, 1500));
    for (const p of ctx.pages()) if (p.url().startsWith('https://www.youtube.com')) await p.close();
  }
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  const page = ctx.pages().find((p) => p.url() === 'about:blank') ?? (await ctx.newPage());
  await page.addInitScript(() => {
    const w = window as unknown as { __firstPlaying?: number };
    document.addEventListener(
      'playing',
      (e) => {
        if (e.target instanceof HTMLVideoElement) w.__firstPlaying ??= performance.now();
      },
      true,
    );
  });
  return { ctx, page };
}

async function heapMb(page: Page): Promise<number> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('HeapProfiler.collectGarbage');
  const { metrics } = await cdp.send('Performance.getMetrics');
  const used = metrics.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0;
  return Math.round(used / 1e5) / 10;
}

async function frames(page: Page): Promise<Frames> {
  const box = page.viewportSize() ?? { width: 1440, height: 900 };
  await page.mouse.move(box.width / 2, box.height / 2);
  await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __rec: boolean };
    w.__frames = [];
    w.__rec = true;
    let last = performance.now();
    const tick = (t: number): void => {
      w.__frames.push(t - last);
      last = t;
      if (w.__rec) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  for (let i = 0; i < 40; i++) {
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(120);
  }
  const [xs, results] = await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __rec: boolean };
    w.__rec = false;
    const n = document.querySelectorAll('ytd-video-renderer, yt-lockup-view-model').length;
    return [w.__frames.slice(1), n] as const;
  });
  return {
    count: xs.length,
    p50: Math.round(quantile(xs, 0.5) * 10) / 10,
    p95: Math.round(quantile(xs, 0.95) * 10) / 10,
    over50: xs.filter((x) => x > 50).length,
    results,
  };
}

/** How long the player's picture stood still while `act` ran and for 6 s after it. */
async function stillDuring(page: Page, act: () => Promise<void>): Promise<number> {
  await page.evaluate(() => {
    const w = window as unknown as { __still: number; __watch: number };
    w.__still = 0;
    let last = -1;
    w.__watch = window.setInterval(() => {
      const v = document.querySelector<HTMLVideoElement>('#movie_player video');
      const t = v?.currentTime ?? -1;
      if (!v || v.paused || t === last) w.__still += 100;
      last = t;
    }, 100);
  });
  await act();
  await page.waitForTimeout(6000);
  return page.evaluate(() => {
    const w = window as unknown as { __still: number; __watch: number };
    window.clearInterval(w.__watch);
    return w.__still;
  });
}

async function run(mode: Run['mode']): Promise<Run> {
  const { ctx, page } = await open(mode);
  const r: Run = { mode };
  try {
    await page.goto(`https://www.youtube.com/watch?v=${VIDEO}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => (window as { __firstPlaying?: number }).__firstPlaying, null, {
      timeout: 60_000,
    });
    r.startMs = Math.round(
      await page.evaluate(() => (window as { __firstPlaying?: number }).__firstPlaying ?? 0),
    );
    await page.waitForTimeout(20_000);
    r.heapMb = await heapMb(page);
    // Wait out an advertisement so Back returns to the video itself.
    await page
      .waitForFunction(() => !document.querySelector('#movie_player.ad-showing'), null, {
        timeout: 90_000,
      })
      .catch(() => undefined);
    await page.locator('a#logo, ytenrich-topbar .logo').first().click();
    if (mode === 'plain') await page.waitForURL((u) => u.pathname === '/', { timeout: 30_000 });
    await page.waitForTimeout(3000);
    r.stillMs = await stillDuring(page, async () => {
      await (mode === 'plain' ? page.goBack() : page.click('.tab[data-view="player"]'));
      await page.waitForURL((u) => u.pathname === '/watch', { timeout: 30_000 });
    });
    await page.goto('https://www.youtube.com/results?search_query=lofi+hip+hop', {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForTimeout(8000);
    r.frames = await frames(page);
  } catch (e) {
    console.error(mode, String(e).split('\n')[0]);
  } finally {
    await ctx.close();
  }
  return r;
}

const runs: Run[] = [];
for (let i = 0; i < RUNS; i++)
  for (const mode of (i % 2 ? ['ytenrich', 'plain'] : ['plain', 'ytenrich']) as Run['mode'][]) {
    const r = await run(mode);
    runs.push(r);
    console.error(JSON.stringify(r));
  }
writeFileSync(OUT, JSON.stringify(runs, null, 1));
const ok = (x: number | undefined): x is number => x !== undefined && !Number.isNaN(x);
const of = (mode: Mode, f: (r: Run) => number | undefined) =>
  runs
    .filter((r) => r.mode === mode)
    .map(f)
    .filter(ok);
const median = (mode: Mode, f: (r: Run) => number | undefined) => quantile(of(mode, f), 0.5);
const row = (label: string, f: (r: Run) => number | undefined) => ({
  label,
  plain: median('plain', f),
  ytenrich: median('ytenrich', f),
});
console.log(
  JSON.stringify(
    [
      row('watch: first playing (ms)', (r) => r.startMs),
      row('watch: JS heap after 20 s (MB)', (r) => r.heapMb),
      row('Back to the video from Home: picture stood still (ms)', (r) => r.stillMs),
      row('results scroll: frame p50 (ms)', (r) => r.frames?.p50),
      row('results scroll: frame p95 (ms)', (r) => r.frames?.p95),
      row('results scroll: frames over 50 ms', (r) => r.frames?.over50),
      row('results scroll: results reached', (r) => r.frames?.results),
    ],
    null,
    1,
  ),
);
