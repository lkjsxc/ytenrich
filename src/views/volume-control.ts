// The one volume, 0 to 1200%: a slider, its readout and quick picks, used by the top bar's speaker (`wm/volume-button.ts`)
// and by Settings (owner Posts 305760 and 354486: a control that starts at 100% made no sense, and Settings still had
// one). Up to 100% it is YouTube's own volume (`youtube/player-volume.ts`); past it YouTube's is at 100% and the rest
// is the boost (`youtube/gain.ts`). Both read the page, so the two controls, YouTube's slider and its keys agree.
import { h } from '../shared/h.ts';
import {
  BOOST_MIN,
  fromSlider,
  heard,
  type PlayerVolume,
  readVolume,
  SLIDER_MAX,
  splitVolume,
  stepVolume,
  toSlider,
  VOLUME_ATTR,
  VOLUME_PICKS,
  volumeKeyDir,
  writeGain,
  writePlayerVolume,
} from '../shared/volume.ts';

export type VolumeControl = {
  /** The name and the readout, the slider, the picks. */
  readonly parts: readonly HTMLElement[];
  readonly range: HTMLElement;
  /** The saved boost changed (another tab, Settings, the top bar). */
  set(boost: number): void;
  dispose(): void;
};

/** `save` keeps the boost (once the slider is let go, or at once for a pick or a key); `shown` follows every change. */
export function createVolumeControl(
  save: (boost: number) => void,
  shown: (now: { percent: number; muted: boolean; boost: number }) => void = () => undefined,
): VolumeControl {
  const html = document.documentElement;
  let boost = BOOST_MIN; // the saved boost (or the one being dragged)
  let yt: PlayerVolume = readVolume(html.getAttribute(VOLUME_ATTR));
  const readout = h('b', { class: 'pct' });
  /** Sets the whole volume: YouTube's part at once, the boost heard at once and saved when `keep`. */
  const apply = (percent: number, keep: boolean): void => {
    const part = splitVolume(percent);
    if (part.player !== yt.volume || yt.muted) writePlayerVolume(part.player);
    yt = { volume: part.player, muted: false };
    boost = part.boost;
    writeGain(boost);
    if (keep) save(boost);
    show();
  };
  const range = h('input', {
    type: 'range',
    min: 0,
    max: SLIDER_MAX,
    step: 0.5,
    'aria-label': 'Volume',
    oninput: () => apply(fromSlider(Number(range.value)), false),
    onchange: () => save(boost),
    // The arrows: 5% a press up to 100%, then 25% (`stepVolume`).
    onkeydown: (e: Event) => {
      const dir = volumeKeyDir((e as KeyboardEvent).key);
      if (dir) e.preventDefault(), apply(stepVolume(heard(yt, boost), dir), true);
    },
  });
  const picks = VOLUME_PICKS.map((p) =>
    h('button', { type: 'button', onclick: () => apply(p, true) }, `${p}%`),
  );
  function show(): void {
    const percent = heard(yt, boost);
    readout.textContent = yt.muted ? 'Muted' : `${percent}%`;
    range.setAttribute('aria-valuetext', readout.textContent);
    // Not under the pointer: a drag keeps its own position (the steps past 100% would make the thumb jump).
    if (!range.matches(':active') && Math.abs(toSlider(percent) - Number(range.value)) > 0.25)
      range.value = String(toSlider(percent));
    for (const [i, b] of picks.entries()) b.toggleAttribute('on', VOLUME_PICKS[i] === percent);
    shown({ percent, muted: yt.muted, boost });
  }
  const watch = new MutationObserver(() => {
    yt = readVolume(html.getAttribute(VOLUME_ATTR));
    show();
  });
  watch.observe(html, { attributes: true, attributeFilter: [VOLUME_ATTR] });
  show();
  return {
    parts: [
      h('div', { class: 'head' }, h('span', null, 'Volume'), readout),
      range,
      h('div', { class: 'picks' }, picks),
    ],
    range,
    set(percent) {
      boost = splitVolume(Math.max(BOOST_MIN, percent)).boost;
      show();
    },
    dispose: () => watch.disconnect(),
  };
}
