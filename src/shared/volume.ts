// Volume boost (owner request: up to 1200%): the shared names and math between the content script, which owns the
// setting and the top bar's control, and the MAIN-world audio stage (`youtube/gain.ts`), which only reads the page.

/** On <html>: the boost as a factor of the player's own volume (1–12), written by the content script. */
export const GAIN_ATTR = 'ytenrich-gain';
/** On <html>, written by the audio stage: `on` (boosting), `waiting` (the browser holds page audio until the next
 * click or key), absent (not routed: no boost asked for yet, or no player). */
export const GAIN_STATE_ATTR = 'ytenrich-gain-state';
export type GainState = 'on' | 'waiting';
/** On <html>, written by the content script: present while Even out loudness is on (`volumeAuto`). */
export const GAIN_AUTO_ATTR = 'ytenrich-gain-auto';
/** On <html>, written by the audio stage while it is routed: the sound now as a percent of YouTube's own (the boost
 * times the level's raise), in steps of 5. */
export const GAIN_LEVEL_ATTR = 'ytenrich-gain-level';
/** Even out loudness raises a quiet video at most this much (4×, +12 dB); the boost multiplies on top of it. */
export const AUTO_MAX = 4;
/** The loudness it raises a quiet video toward: the mean square of what is heard at the user's full volume, in dBFS.
 * YouTube turns loud videos down (measured 2026-12-16: a pop video heard at -16…-23, about -19 dBFS) and never up;
 * a whispered one it had turned down by 17 dB was heard at -31…-35. Within 1 dB of it nothing is changed. */
export const AUTO_TARGET_DB = -21;

export const BOOST_MIN = 100;
export const BOOST_MAX = 1200;
export const BOOST_STEP = 25;
/** The quick picks under the slider: silence, half, YouTube's full volume, and past it. */
export const VOLUME_PICKS: readonly number[] = [0, 50, 100, 400, 1200];

/** A percent as the control and the setting keep it: whole steps of 25 within 100–1200. */
export const clampBoost = (percent: number): number =>
  Number.isFinite(percent)
    ? Math.min(BOOST_MAX, Math.max(BOOST_MIN, Math.round(percent / BOOST_STEP) * BOOST_STEP))
    : BOOST_MIN;

/** The attribute's text read back as a factor; anything unreadable is no boost. */
export const gainFactor = (attr: string | null): number => {
  const n = Number(attr);
  return Number.isFinite(n) && attr ? Math.min(BOOST_MAX, Math.max(BOOST_MIN, n * 100)) / 100 : 1;
};

/** The level's raise for a track measured at `db` dBFS: up to the target, never down, at most `AUTO_MAX`. */
export const autoRaise = (db: number | undefined): number => {
  const raise = db === undefined ? 1 : 10 ** ((AUTO_TARGET_DB - db) / 20);
  return raise < 1.12 ? 1 : Math.min(AUTO_MAX, raise);
};

/** One block (a quarter second) of the running loudness estimate: silence (under -50 dBFS) is skipped; the first
 * 3 s of sound move it fast, later blocks slowly (about 6 s), so one loud or quiet moment does not swing it. */
export function nextLoudness(
  est: number | undefined,
  blocks: number,
  db: number,
): { est: number | undefined; blocks: number } {
  if (!Number.isFinite(db) || db < -50) return { est, blocks };
  if (est === undefined) return { est: db, blocks: 1 };
  const alpha = blocks < 12 ? 0.25 : 0.04;
  return { est: est + alpha * (db - est), blocks: blocks + 1 };
}

// The volume control (`views/volume-control.ts`) is one volume from 0 to 1200% (owner Post 305760: a control that started at 100% made no
// sense): up to 100% it is YouTube's own volume, set through the player (`youtube/player-volume.ts`); past it YouTube's
// is at 100% and the rest is the boost. Its slider gives the first half to 0–100% and the second to 100–1200%.

/** On <html>, written by the MAIN world: YouTube's own volume, 0–100, with ` muted` while the player is muted. */
export const VOLUME_ATTR = 'ytenrich-volume';
/** On <html>, written by the content script with the event of the same name: YouTube's volume to set, 0–100. */
export const VOLUME_SET = 'ytenrich-volume-set';
export const SLIDER_MAX = 200;

export type PlayerVolume = { readonly volume: number; readonly muted: boolean };
/** The attribute's text; absent or unreadable is YouTube's default, 100. */
export function readVolume(attr: string | null): PlayerVolume {
  const m = /^(\d{1,3})( muted)?$/.exec(attr ?? '');
  return m
    ? { volume: Math.min(100, Number(m[1])), muted: Boolean(m[2]) }
    : { volume: 100, muted: false };
}
export const writeVolume = (v: PlayerVolume): string =>
  `${Math.round(Math.min(100, Math.max(0, v.volume)))}${v.muted ? ' muted' : ''}`;

/** What is heard, in percent of YouTube's full volume: its slider times the boost (0 while muted). */
export const heard = (v: PlayerVolume, boost: number): number =>
  v.muted ? 0 : Math.round((v.volume * clampBoost(boost)) / 100);

/** A percent as YouTube's volume and the boost: up to 100% the first, past it YouTube's at 100% and the boost. */
export const splitVolume = (percent: number): { player: number; boost: number } =>
  percent > BOOST_MIN
    ? { player: 100, boost: clampBoost(percent) }
    : { player: Math.max(0, Math.round(percent)), boost: BOOST_MIN };

/** The slider's position (0–200) as a percent: linear to 100, then even steps of loudness ratio to 1200. */
export const fromSlider = (pos: number): number =>
  pos <= 100
    ? Math.max(0, Math.round(pos))
    : clampBoost(BOOST_MIN * (BOOST_MAX / BOOST_MIN) ** ((Math.min(SLIDER_MAX, pos) - 100) / 100));
export const toSlider = (percent: number): number =>
  percent <= BOOST_MIN
    ? Math.max(0, percent)
    : 100 +
      (100 * Math.log(Math.min(BOOST_MAX, percent) / BOOST_MIN)) / Math.log(BOOST_MAX / BOOST_MIN);
/** A key's step from `percent` (`dir` ±1): 5% up to 100%, 25% past it, within 0–1200. */
export const stepVolume = (percent: number, dir: number): number =>
  dir > 0
    ? Math.min(BOOST_MAX, percent < 100 ? Math.min(100, percent + 5) : percent + 25)
    : percent > 100
      ? percent - 25
      : Math.max(0, percent - 5);
/** The keys that step the volume (the slider's own step would stall where the boost's steps begin). */
export const volumeKeyDir = (key: string): number =>
  /^(ArrowUp|ArrowRight|PageUp)$/.test(key)
    ? 1
    : /^(ArrowDown|ArrowLeft|PageDown)$/.test(key)
      ? -1
      : 0;

/** The boost for the audio stage, heard at once (also while the slider is dragged, before it is saved). */
export const writeGain = (percent: number): void =>
  document.documentElement.setAttribute(GAIN_ATTR, String(percent / 100));
/** YouTube's own volume (0–100), set by the MAIN world. */
export const writePlayerVolume = (percent: number): void => {
  document.documentElement.setAttribute(VOLUME_SET, String(Math.round(percent)));
  document.dispatchEvent(new Event(VOLUME_SET));
};
/** Even out loudness, at once. */
export const writeAuto = (on: boolean): void => {
  document.documentElement.toggleAttribute(GAIN_AUTO_ATTR, on);
};
