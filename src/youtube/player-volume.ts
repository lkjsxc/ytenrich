// MAIN world, with the audio stage (`gain.ts`): YouTube's own volume for the top bar's speaker, which runs from 0 to
// 1200% (shared/volume.ts). Reported on <html ytenrich-volume> from the player when its media's volume changes (its
// own slider, keys, a new video), and before any player exists from what YouTube keeps for the next one
// (`yt-player-volume` in localStorage). Set on <html ytenrich-volume-set> with the event of that name: through the
// player when there is one, and in that record, so the next page starts there too.
// YouTube Music keeps a volume of its own (measured 2026-12-22: its bar's slider, 0–100 on a curve, 50 plays at 20, kept
// in the PREF cookie; the player API moved neither and was undone by a reload), so there it is that slider's number, set
// through the bar.
import { readVolume, VOLUME_ATTR, VOLUME_SET, writeVolume } from '../shared/volume.ts';

type Player = {
  getVolume(): number;
  isMuted(): boolean;
  setVolume(v: number): void;
  unMute(): void;
};
const STORE = 'yt-player-volume'; // {"data":"{\"volume\":37,\"muted\":false}","expiration":…,"creation":…}
const KEEP_MS = 30 * 24 * 3600 * 1000; // as long as YouTube keeps it

const html = document.documentElement;
const player = (): Partial<Player> | null =>
  document.getElementById('movie_player') as Partial<Player> | null;

function stored(): { volume: number; muted: boolean } | undefined {
  try {
    const data = JSON.parse(JSON.parse(localStorage.getItem(STORE) ?? 'null')?.data ?? 'null');
    return typeof data?.volume === 'number'
      ? { volume: data.volume, muted: data.muted === true }
      : undefined;
  } catch {
    return undefined;
  }
}
/** Keeps `volume` for the next player and the next page, as YouTube's own slider does (measured 2026-12-17: its
 * volume key wrote both storages, a 30-day record in localStorage; the player API's `setVolume` writes neither). */
function store(volume: number): void {
  const now = Date.now();
  const data = JSON.stringify({ volume, muted: false });
  try {
    localStorage.setItem(STORE, JSON.stringify({ data, expiration: now + KEEP_MS, creation: now }));
    sessionStorage.setItem(STORE, JSON.stringify({ data, creation: now }));
  } catch {
    // storage full or blocked: the player's own default stays
  }
}

type MusicBar = HTMLElement & { updateVolume?(v: number): void };
const music = location.hostname === 'music.youtube.com';
const musicBar = (): MusicBar | null =>
  music ? document.querySelector('ytmusic-player-bar') : null;
const musicVolume = (): number | undefined =>
  musicBar()?.querySelector<HTMLElement & { value?: number }>('#volume-slider')?.value;

function report(): void {
  const p = player();
  const bar = musicVolume();
  const now =
    typeof bar === 'number'
      ? { volume: bar, muted: bar > 0 && p?.isMuted?.() === true } // at 0 the app also mutes
      : typeof p?.getVolume === 'function'
        ? { volume: p.getVolume(), muted: p.isMuted?.() === true }
        : stored();
  if (!now || !Number.isFinite(now.volume)) return;
  const text = writeVolume(now);
  if (html.getAttribute(VOLUME_ATTR) !== text) html.setAttribute(VOLUME_ATTR, text);
}

document.addEventListener(VOLUME_SET, () => {
  const { volume } = readVolume(html.getAttribute(VOLUME_SET));
  const bar = musicBar();
  if (bar?.updateVolume) {
    bar.updateVolume(volume);
    requestAnimationFrame(report); // its slider follows in the app's own update
    return;
  }
  const p = player();
  if (typeof p?.setVolume === 'function') {
    p.setVolume(volume);
    if (volume > 0 && p.isMuted?.()) p.unMute?.();
  }
  store(volume);
  report();
});
// Media events do not bubble: the capture phase on the document sees them.
document.addEventListener(
  'volumechange',
  (e) => {
    if (!(e.target as Element | null)?.closest?.('#movie_player')) return;
    if (music) requestAnimationFrame(report);
    else report();
  },
  true,
);
report();
