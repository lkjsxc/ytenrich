// MAIN world, youtube.com and YouTube Music: the volume boost (Settings → Playback: Volume boost, the top bar's
// speaker). The content script writes the factor on <html ytenrich-gain> (shared/volume.ts); this routes the watch
// player's media through Web Audio, MediaElementSource → Gain → DynamicsCompressor (a limiter: ×12 would otherwise
// clip loud parts into noise) → speakers, and reports on <html ytenrich-gain-state>. It runs in the page's world so
// that in Firefox no content-script wrapper sits between the page's media and the graph.
//
// Browser limits: a media element can feed one source node for its life, so once routed it stays routed (at 100% the
// source goes straight to the speakers). A context made before the page had a click or key starts suspended and would
// silence routed media, so nothing is routed until the context runs; until then the state is `waiting` and the next
// click or key starts it. YouTube's own volume and mute act before the boost, so they keep working.
import { GAIN_ATTR, GAIN_STATE_ATTR, type GainState, gainFactor } from '../shared/volume.ts';

const MEDIA = '#movie_player video';

type Route = { source: MediaElementAudioSourceNode; gain: GainNode; boosted: boolean };
const routes = new WeakMap<HTMLMediaElement, Route>(); // bound: one per media element, dropped with the element
let ctx: AudioContext | undefined; // one per page
let limiter: DynamicsCompressorNode | undefined;
/** The compressor's own fixed make-up gain at this threshold and ratio (+3.4 dB, measured live 2026-12-11: ×5.9
 * heard at a 400% gain); divided out so a boost below the limit sounds as large as its label. */
const MAKEUP = 1.48;
let media: HTMLVideoElement | undefined; // the watch player's media last seen playing or loading

const html = document.documentElement;
const report = (state: GainState | null): void => {
  if (html.getAttribute(GAIN_STATE_ATTR) === state) return;
  if (state) html.setAttribute(GAIN_STATE_ATTR, state);
  else html.removeAttribute(GAIN_STATE_ATTR);
};

const context = (): AudioContext => {
  if (ctx) return ctx;
  ctx = new AudioContext({ latencyHint: 'playback' });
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

const wake = (): void => void ctx?.resume();
let armed = false;
/** The browser lets a held context run from a click or key on the page (either world's). */
const armWake = (): void => {
  if (armed) return;
  armed = true;
  for (const type of ['pointerdown', 'keydown'])
    window.addEventListener(type, wake, { capture: true, passive: true });
};
const disarmWake = (): void => {
  if (!armed) return;
  armed = false;
  for (const type of ['pointerdown', 'keydown'])
    window.removeEventListener(type, wake, { capture: true });
};

function apply(): void {
  const factor = gainFactor(html.getAttribute(GAIN_ATTR));
  const el = media?.isConnected
    ? media
    : (document.querySelector<HTMLVideoElement>(MEDIA) ?? undefined);
  let route = el && routes.get(el);
  if (!el || (!route && factor <= 1)) {
    disarmWake();
    report(null);
    return;
  }
  const c = context();
  if (c.state !== 'running') {
    void c.resume().catch(() => {});
    armWake();
    report('waiting'); // routed media would fall silent: wait (statechange calls back)
    return;
  }
  disarmWake();
  if (!route) {
    try {
      const source = c.createMediaElementSource(el);
      route = { source, gain: c.createGain(), boosted: false };
      route.gain.connect(limiter!);
      source.connect(c.destination);
      routes.set(el, route);
    } catch {
      report(null); // already taken by another graph: the player's own volume stays
      return;
    }
  }
  route.gain.gain.value = factor / MAKEUP;
  const boosted = factor > 1;
  if (boosted !== route.boosted) {
    route.source.disconnect(boosted ? c.destination : route.gain); // only that edge
    route.source.connect(boosted ? route.gain : c.destination);
    route.boosted = boosted;
  }
  report(boosted ? 'on' : null);
}

const onMedia = (event: Event): void => {
  const t = event.target;
  if (!(t instanceof HTMLVideoElement) || !t.closest('#movie_player') || t === media) return;
  media = t;
  apply();
};
// Media events do not bubble: the capture phase on the document sees them.
for (const type of ['play', 'loadstart']) document.addEventListener(type, onMedia, true);
new MutationObserver(apply).observe(html, { attributes: true, attributeFilter: [GAIN_ATTR] });
