// Volume boost captures: node scripts/capture-volume.ts <out-dir> [prefix] [profile-dir]. Live youtube.com, signed
// out, a watch page with the boost saved at 400% before the page loads: the state before and after the first click,
// the top bar's panel open, 1200% from its pick, 900 wide, and back to 100%. The page's Web Audio constructors are
// wrapped (MAIN world, before YouTube) so analysers can tap the source and the limiter's output: `ratio` is the
// measured loudness after the boost over before it (the boost, less what the limiter takes off loud parts).
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/volume';
const prefix = process.argv[3] ?? 'vol';
const profile = process.argv[4] ? resolve(process.argv[4]) : undefined;
const video = process.env.YTE_VIDEO ?? 'dQw4w9WgXcQ';
mkdirSync(out, { recursive: true });

const { ctx, page, sw, errors } = await launch(
  { introDone: true, volumeBoost: 400, volumeAuto: false },
  { desktopUa: true, width: 1440, height: 900, ...(profile ? { profile } : {}) },
);
const shot = (name: string) => page.screenshot({ path: `${out}/${prefix}-${name}.png` });
await page.addInitScript(() => {
  const w = window as unknown as Record<string, unknown>;
  const src = AudioContext.prototype.createMediaElementSource;
  AudioContext.prototype.createMediaElementSource = function (this: AudioContext, el) {
    const node = src.call(this, el);
    const a = this.createAnalyser();
    node.connect(a);
    w.__yteIn = a;
    return node;
  };
  const comp = AudioContext.prototype.createDynamicsCompressor;
  AudioContext.prototype.createDynamicsCompressor = function (this: AudioContext) {
    const node = comp.call(this);
    const a = this.createAnalyser();
    node.connect(a);
    w.__yteOut = a;
    return node;
  };
});
/** RMS over 2 s of the source and of the limiter's output, and the page's state. */
const measure = () =>
  page.evaluate(async () => {
    const w = window as unknown as Record<string, AnalyserNode | undefined>;
    const rms = (a?: AnalyserNode) => {
      if (!a) return 0;
      const buf = new Float32Array(a.fftSize);
      a.getFloatTimeDomainData(buf);
      return Math.sqrt(buf.reduce((s, x) => s + x * x, 0) / buf.length);
    };
    let i = 0;
    let o = 0;
    let peak = 0;
    for (let n = 0; n < 20; n++) {
      await new Promise((r) => setTimeout(r, 100));
      i += rms(w.__yteIn);
      o += rms(w.__yteOut);
      const buf = new Float32Array(w.__yteOut?.fftSize ?? 1);
      w.__yteOut?.getFloatTimeDomainData(buf);
      peak = Math.max(peak, ...buf.map(Math.abs));
    }
    const v = document.querySelector<HTMLVideoElement>('#movie_player video');
    const html = document.documentElement;
    return {
      gain: html.getAttribute('ytenrich-gain'),
      state: html.getAttribute('ytenrich-gain-state'),
      label: document.querySelector('ytenrich-volume .act')?.textContent ?? null,
      playing: v ? !v.paused && v.currentTime > 0 : false,
      ad: Boolean(document.querySelector('#movie_player.ad-showing')),
      ratio: i ? Number((o / i).toFixed(2)) : null,
      peak: Number(peak.toFixed(2)),
    };
  });
try {
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  await page.goto(`https://www.youtube.com/watch?v=${video}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('ytenrich-volume', { timeout: 60_000 });
  await page.waitForTimeout(6000);
  await shot('saved-400-before-click');
  console.log(JSON.stringify({ step: 'loaded, no click yet', ...(await measure()) }));
  await page.mouse.click(720, 19); // the top bar's empty middle: a click that does nothing else
  await page.waitForTimeout(1500);
  console.log(JSON.stringify({ step: 'after a click', ...(await measure()) }));
  await page.click('ytenrich-volume .act');
  await page.waitForTimeout(500);
  await shot('panel-400');
  await page.click('ytenrich-volume .picks button:last-child');
  await page.waitForTimeout(800);
  await shot('panel-1200');
  console.log(JSON.stringify({ step: '1200% picked', ...(await measure()) }));
  const saved = await sw.evaluate(() => chrome.storage.local.get('settings'));
  console.log(JSON.stringify({ saved }));
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    // Quiet input (YouTube's own volume at 10%, which it would undo on the element): the limiter idles, so the ratio
    // is the boost itself.
    (
      document.getElementById('movie_player') as unknown as { setVolume?(n: number): void }
    )?.setVolume?.(10);
  });
  await page.click('ytenrich-volume .act');
  await page.click('ytenrich-volume .picks button:nth-child(4)');
  await page.waitForTimeout(500);
  console.log(JSON.stringify({ step: '400%, player at 10%', ...(await measure()) }));
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 900, height: 900 });
  await page.waitForTimeout(800);
  await shot('boosted-900');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.click('ytenrich-volume .act');
  await page.click('ytenrich-volume .picks button:nth-child(3)');
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape');
  await shot('back-100');
  console.log(JSON.stringify({ step: '100% picked', ...(await measure()) }));
  console.log(JSON.stringify({ errors }));
} finally {
  await ctx.close();
}
