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
/** The quick picks under the slider. */
export const BOOST_PRESETS: readonly number[] = [100, 200, 400, 800, 1200];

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
