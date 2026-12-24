// Even out loudness, live: node scripts/capture-level.ts <out-dir>. Signed out, fresh profile, the leveller
// turned on, no boost: a loud music video, then a quiet one (YTE_QUIET, else the first result for "asmr whisper"),
// each after a click so page audio may start. Analysers tap the source and the limiter's output (the page's Web Audio
// constructors wrapped, MAIN world, before YouTube): `inDb` is the track before the player's volume, `outDb` the
// limiter's output (heard while raised; straight to the speakers otherwise, `inDb` at the player's volume), `level` the stage's report, sampled over 20 s, with the panel open at the end.
import { mkdirSync } from 'node:fs';
import { launch, searchFor } from './smoke-lib.ts';

const out = process.argv[2] ?? 'tmp/level';
mkdirSync(out, { recursive: true });
const { ctx, page, errors } = await launch(
  { introDone: true, volumeAuto: true },
  { desktopUa: true, width: 1440, height: 900 },
);
await page.addInitScript(() => {
  const w = window as unknown as Record<string, unknown>;
  const src = AudioContext.prototype.createMediaElementSource;
  AudioContext.prototype.createMediaElementSource = function (this: AudioContext, el) {
    const node = src.call(this, el);
    const a = this.createAnalyser();
    a.fftSize = 8192;
    node.connect(a);
    w.__yteIn = a;
    return node;
  };
  const comp = AudioContext.prototype.createDynamicsCompressor;
  AudioContext.prototype.createDynamicsCompressor = function (this: AudioContext) {
    const node = comp.call(this);
    const a = this.createAnalyser();
    a.fftSize = 8192;
    node.connect(a); // the limiter's output: what is heard while a raise or boost is on
    w.__yteOut = a;
    return node;
  };
});
const sample = () =>
  page.evaluate(async () => {
    const w = window as unknown as Record<string, AnalyserNode | undefined>;
    const db = (a?: AnalyserNode) => {
      if (!a) return null;
      const buf = new Float32Array(a.fftSize);
      a.getFloatTimeDomainData(buf);
      const ms = buf.reduce((s, x) => s + x * x, 0) / buf.length;
      return ms > 0 ? 10 * Math.log10(ms) : -120;
    };
    const rows: { t: number; inDb: number | null; outDb: number | null; level: string | null }[] =
      [];
    const v = document.querySelector<HTMLVideoElement>('#movie_player video');
    for (let n = 0; n < 20; n++) {
      await new Promise((r) => setTimeout(r, 1000));
      const vol = v?.volume || 1;
      const i = db(w.__yteIn);
      rows.push({
        t: Math.round(v?.currentTime ?? 0),
        inDb: i === null ? null : Math.round((i - 20 * Math.log10(vol)) * 10) / 10, // before YouTube's volume
        outDb: db(w.__yteOut) === null ? null : Math.round(db(w.__yteOut)! * 10) / 10,
        level: document.documentElement.getAttribute('ytenrich-gain-level'),
      });
    }
    return {
      volume: v?.volume,
      ad: Boolean(document.querySelector('#movie_player.ad-showing')),
      state: document.documentElement.getAttribute('ytenrich-gain-state'),
      rows,
    };
  });
const facts: Record<string, unknown> = {};
const play = async (label: string) => {
  await page.waitForTimeout(4000);
  await page.mouse.click(720, 19); // the top bar's empty middle: a click that does nothing else
  facts[label] = await sample();
};
try {
  await ctx.addCookies([{ name: 'PREF', value: 'hl=en&gl=US', domain: '.youtube.com', path: '/' }]);
  await page.goto('https://www.youtube.com/watch?v=dQw4w9WgXcQ', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('ytenrich-volume', { timeout: 60_000 });
  await play('loud');
  if (process.env.YTE_QUIET) {
    await page.goto(`https://www.youtube.com/watch?v=${process.env.YTE_QUIET}`);
  } else {
    await searchFor(page, 'asmr whisper');
    await page.waitForURL(/\/results\?/, { timeout: 30_000 });
    await page.waitForTimeout(5000);
    await page.locator('ytenrich-search a.rcard').first().click();
    await page.waitForURL(/\/watch\?/, { timeout: 30_000 });
  }
  facts.quietUrl = page.url();
  await play('quiet');
  await page.click('ytenrich-volume .act');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/level-panel.png` });
  facts.errors = errors;
  console.log(JSON.stringify(facts));
} finally {
  await ctx.close();
}
