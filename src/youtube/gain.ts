// MAIN world, youtube.com and YouTube Music: the player's sound past YouTube's own (Settings → Playback, the top bar's
// speaker), read from <html ytenrich-gain> (the boost) and <html ytenrich-gain-auto> (Even out loudness), reported on
// <html ytenrich-gain-state> and <html ytenrich-gain-level> (shared/volume.ts). The watch player's media goes through
// Web Audio: MediaElementSource → Gain → DynamicsCompressor (a limiter: ×12 would clip loud parts into noise) →
// speakers, an analyser on the source. In the page's world so that Firefox puts no wrapper between media and graph.
// Even out loudness measures what is heard every quarter second with the user's volume slider divided back out, and
// raises a quiet video (or one YouTube turned down too far) toward a common level, slowly, at most 4×; a new video
// starts from its own sound. Limits: a media element feeds one source node for its
// life, so once routed it stays (with no raise, straight to the speakers). A context made before a click or key is
// held and would silence routed media: nothing is routed until it runs (`waiting`). Low latency: routed sound is late
// to the picture by the graph's latency (measured 2026-12-16, Chromium: 42 ms `interactive`, 95 ms `playback`).
import {
  autoRaise,
  GAIN_ATTR,
  GAIN_AUTO_ATTR,
  GAIN_LEVEL_ATTR,
  GAIN_STATE_ATTR,
  type GainState,
  gainFactor,
  nextLoudness,
} from '../shared/volume.ts';
import { armWake, disarmWake } from './gain-wake.ts';
import './player-volume.ts';

const MEDIA = '#movie_player video';
type YouTubePlayer = { getVolume(): number; isMuted(): boolean };
const BLOCK_MS = 250;
/** Past this the limiter path is taken (and kept for the video: switching paths is a click in the sound). */
const ENGAGE = 1.05;

type Route = {
  source: MediaElementAudioSourceNode;
  gain: GainNode;
  meter: AnalyserNode;
  boosted: boolean;
  /** The running loudness of this video (dBFS) and how many blocks of sound made it. */
  est: number | undefined;
  blocks: number;
};
const routes = new WeakMap<HTMLMediaElement, Route>(); // bound: one per media element, dropped with the element
let ctx: AudioContext | undefined; // one per page
let limiter: DynamicsCompressorNode | undefined;
/** The compressor's own fixed make-up gain at this threshold and ratio (+3.4 dB, measured live 2026-12-11: ×5.9
 * heard at a 400% gain); divided out so a boost below the limit sounds as large as its label. */
const MAKEUP = 1.48;
let media: HTMLVideoElement | undefined; // the watch player's media last seen playing or loading
let timer = 0; // the loudness meter's interval, while Even out loudness has a routed player
let buf: Float32Array<ArrayBuffer> | undefined;

const html = document.documentElement;
const report = (state: GainState | null): void => {
  if (html.getAttribute(GAIN_STATE_ATTR) === state) return;
  if (state) html.setAttribute(GAIN_STATE_ATTR, state);
  else html.removeAttribute(GAIN_STATE_ATTR);
};
const reportLevel = (factor: number | null): void => {
  const text = factor === null ? null : String(Math.round((factor * 100) / 5) * 5);
  if (html.getAttribute(GAIN_LEVEL_ATTR) !== text)
    text === null
      ? html.removeAttribute(GAIN_LEVEL_ATTR)
      : html.setAttribute(GAIN_LEVEL_ATTR, text);
};

const context = (): AudioContext => {
  if (ctx) return ctx;
  ctx = new AudioContext({ latencyHint: 'interactive' });
  limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6; // with the node's own make-up gain, loud parts peak just under full scale
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.15;
  limiter.connect(ctx.destination);
  ctx.addEventListener('statechange', apply);
  return ctx;
};

const auto = (): boolean => html.hasAttribute(GAIN_AUTO_ATTR);
const current = (): HTMLVideoElement | undefined =>
  media?.isConnected ? media : (document.querySelector<HTMLVideoElement>(MEDIA) ?? undefined);

/** One block of the meter: what is heard at the user's full volume (their slider divided back out through YouTube's
 * player API; YouTube's turning down of a video is not, so one it turned down too far is raised again). */
function measure(): void {
  const el = current();
  const route = el && routes.get(el);
  const player = document.getElementById('movie_player') as Partial<YouTubePlayer> | null;
  if (!el || !route || el.paused || el.muted || player?.isMuted?.()) return;
  const user = player?.getVolume ? player.getVolume() / 100 : el.volume;
  if (user < 0.02) return;
  buf ??= new Float32Array(route.meter.fftSize);
  route.meter.getFloatTimeDomainData(buf);
  let sum = 0;
  for (const x of buf) sum += x * x;
  const next = nextLoudness(
    route.est,
    route.blocks,
    10 * Math.log10(sum / buf.length / user ** 2 || 1e-12),
  );
  if (next.est !== route.est) Object.assign(route, next), apply();
}
const meter = (on: boolean): void => {
  if (on && !timer) timer = window.setInterval(measure, BLOCK_MS);
  if (!on && timer) window.clearInterval(timer), (timer = 0);
};

function apply(): void {
  const boost = gainFactor(html.getAttribute(GAIN_ATTR));
  const level = auto();
  const el = current();
  let route = el && routes.get(el);
  if (!el || (!route && boost <= 1 && !level)) {
    disarmWake();
    meter(false);
    report(null);
    reportLevel(null);
    return;
  }
  const c = context();
  if (c.state !== 'running') {
    void c.resume().catch(() => {});
    armWake(c);
    report('waiting'); // routed media would fall silent: wait (statechange calls back)
    return;
  }
  disarmWake();
  if (!route) {
    try {
      const source = c.createMediaElementSource(el);
      const tap = c.createAnalyser();
      tap.fftSize = 8192; // about a sixth of a second at 44.1 or 48 kHz
      source.connect(tap);
      route = {
        source,
        gain: c.createGain(),
        meter: tap,
        boosted: false,
        est: undefined,
        blocks: 0,
      };
      route.gain.connect(limiter!);
      source.connect(c.destination);
      routes.set(el, route);
    } catch {
      report(null); // already taken by another graph: the player's own volume stays
      return;
    }
  }
  const factor = Math.min(12, boost * (level ? autoRaise(route.est) : 1));
  // Smoothly, so a raise never jumps; a boost from the slider follows it closely.
  route.gain.gain.setTargetAtTime(factor / MAKEUP, c.currentTime, level ? 0.4 : 0.02);
  // In Even out loudness the limiter path stays for the video once taken; a boost set back to 100% leaves it at once.
  const boosted = factor > ENGAGE || (route.boosted && level);
  if (boosted !== route.boosted) {
    route.source.disconnect(boosted ? c.destination : route.gain); // only that edge
    route.source.connect(boosted ? route.gain : c.destination);
    route.boosted = boosted;
  }
  meter(level);
  report(boosted ? 'on' : null);
  reportLevel(factor);
}

/** A new video in the player (or a new element): its loudness is measured afresh, and without a boost the sound
 * goes straight to the speakers again until it needs raising. */
function restart(el: HTMLVideoElement): void {
  const route = routes.get(el);
  if (!route || !ctx) return;
  route.est = undefined;
  route.blocks = 0;
  if (route.boosted && gainFactor(html.getAttribute(GAIN_ATTR)) <= 1) {
    route.source.disconnect(route.gain);
    route.source.connect(ctx.destination);
    route.boosted = false;
  }
}

const onMedia = (event: Event): void => {
  const t = event.target;
  if (!(t instanceof HTMLVideoElement) || !t.closest('#movie_player')) return;
  if (event.type === 'loadstart') restart(t);
  if (t === media && event.type !== 'loadstart') return;
  media = t;
  apply();
};
// Media events do not bubble: the capture phase on the document sees them.
for (const type of ['play', 'loadstart']) document.addEventListener(type, onMedia, true);
new MutationObserver(apply).observe(html, {
  attributes: true,
  attributeFilter: [GAIN_ATTR, GAIN_AUTO_ATTR],
});
