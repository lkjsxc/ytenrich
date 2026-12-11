// The volume boost's audio stage in Firefox: node scripts/capture-volume-firefox.ts [video-id]. Playwright's Firefox
// cannot load the extension, so this injects the Firefox build's MAIN-world `gain.js` (pnpm build --firefox) into a
// live watch page itself, sets <html ytenrich-gain> as the content script would, and reads the state and the levels
// (analysers on the source and the limiter, as capture-volume.ts) before and after a click.
import { readFileSync } from 'node:fs';
import { firefox } from 'playwright';

const video = process.argv[2] ?? 'dQw4w9WgXcQ';
// Firefox's own autoplay rules stand, so the context waits for the click as for a user. Headless Firefox needs a sound
// server to run any AudioContext at all (PULSE_SERVER at a null sink); without one it reports `waiting` throughout.
const browser = await firefox.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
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
  const comp = BaseAudioContext.prototype.createDynamicsCompressor;
  BaseAudioContext.prototype.createDynamicsCompressor = function (this: BaseAudioContext) {
    const node = comp.call(this);
    const a = this.createAnalyser();
    node.connect(a);
    w.__yteOut = a;
    return node;
  };
});
await page.addInitScript({ content: readFileSync('dist-firefox/gain.js', 'utf8') });
const measure = () =>
  page.evaluate(async () => {
    const w = window as unknown as Record<string, AnalyserNode | undefined>;
    const level = (a?: AnalyserNode): [number, number] => {
      if (!a) return [0, 0];
      const buf = new Float32Array(a.fftSize);
      a.getFloatTimeDomainData(buf);
      return [
        Math.sqrt(buf.reduce((s, x) => s + x * x, 0) / buf.length),
        Math.max(...buf.map(Math.abs)),
      ];
    };
    let i = 0;
    let o = 0;
    let peak = 0;
    for (let n = 0; n < 20; n++) {
      await new Promise((r) => setTimeout(r, 100));
      i += level(w.__yteIn)[0];
      const [rms, p] = level(w.__yteOut);
      o += rms;
      peak = Math.max(peak, p);
    }
    const v = document.querySelector<HTMLVideoElement>('#movie_player video');
    return {
      state: document.documentElement.getAttribute('ytenrich-gain-state'),
      playing: v ? !v.paused && v.currentTime > 0 : false,
      ratio: i ? Number((o / i).toFixed(2)) : null,
      peak: Number(peak.toFixed(2)),
    };
  });
try {
  await page
    .context()
    .addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  await page.goto(`https://www.youtube.com/watch?v=${video}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#movie_player video', { timeout: 60_000 });
  await page.evaluate(() => document.documentElement.setAttribute('ytenrich-gain', '4'));
  await page.waitForTimeout(6000);
  console.log(
    JSON.stringify({ browser: 'firefox', step: '400%, no click yet', ...(await measure()) }),
  );
  await page.mouse.click(640, 10);
  await page.waitForTimeout(1500);
  console.log(JSON.stringify({ step: 'after a click', ...(await measure()) }));
  await page.evaluate(() => document.documentElement.setAttribute('ytenrich-gain', '12'));
  await page.waitForTimeout(500);
  console.log(JSON.stringify({ step: '1200%', ...(await measure()) }));
  await page.evaluate(() => {
    const v = document.querySelector<HTMLVideoElement>('#movie_player video');
    if (v) v.volume = 0.1; // quiet input: the limiter idles, so the ratio is the boost itself
    document.documentElement.setAttribute('ytenrich-gain', '4');
  });
  await page.waitForTimeout(500);
  console.log(JSON.stringify({ step: '400%, player at 10%', ...(await measure()) }));
  await page.evaluate(() => document.documentElement.setAttribute('ytenrich-gain', '1'));
  await page.waitForTimeout(500);
  console.log(JSON.stringify({ step: '100%', ...(await measure()) }));
  await page.screenshot({ path: 'tmp/volume/firefox-watch.png' });
} finally {
  await browser.close();
}
