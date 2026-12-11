// Volume boost (owner request: up to 1200%): the shared names and math between the content script, which owns the
// setting and the top bar's control, and the MAIN-world audio stage (`youtube/gain.ts`), which only reads the page.

/** On <html>: the boost as a factor of the player's own volume (1–12), written by the content script. */
export const GAIN_ATTR = 'ytenrich-gain';
/** On <html>, written by the audio stage: `on` (boosting), `waiting` (the browser holds page audio until the next
 * click or key), absent (not routed: no boost asked for yet, or no player). */
export const GAIN_STATE_ATTR = 'ytenrich-gain-state';
export type GainState = 'on' | 'waiting';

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
