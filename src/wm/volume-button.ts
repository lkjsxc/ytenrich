// The volume in ytenrich's top bar (`topbar.ts`), left of YouTube's controls: a speaker that reads the volume while it
// is past 100% ("400%"), and opens a panel with Even out loudness (on by default: quiet videos raised toward the
// rest), the sound now, and one volume from 0 to 1200% with quick picks (owner Post 305760: a control that started at
// 100% made no sense). Up to 100% it is YouTube's own volume (`youtube/player-volume.ts`), where the panel opens;
// past it YouTube's is at 100% and the rest is the boost (Settings → Playback: Volume boost; `shared/volume.ts`).
// The audio itself is `youtube/gain.ts`.
import { h, svg } from '../shared/h.ts';
import {
  BOOST_MIN,
  BOOST_PRESETS,
  fromSlider,
  GAIN_LEVEL_ATTR,
  GAIN_STATE_ATTR,
  heard,
  type PlayerVolume,
  readVolume,
  SLIDER_MAX,
  splitVolume,
  stepVolume,
  toSlider,
  VOLUME_ATTR,
  volumeKeyDir,
} from '../shared/volume.ts';

export type VolumeButton = {
  readonly el: HTMLElement;
  /** The saved boost or Even out loudness changed (Settings, another tab). */
  set(percent: number, auto: boolean): void;
  dispose(): void;
};

const speaker = (): SVGElement =>
  svg(
    'svg',
    {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.8,
      'stroke-linejoin': 'round',
      'stroke-linecap': 'round',
    },
    svg('path', { d: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4z', fill: 'currentColor' }),
    svg('path', { d: 'M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11' }),
  );

const NOTE = {
  on: 'Loud parts are limited instead of clipping.',
  waiting: 'Starts at your next click or key: the browser holds page audio until then.',
  off: 'Up to 100% is YouTube’s own volume; past it ytenrich makes it louder, up to 1200%.',
};
const AUTO_HINT =
  'Quiet videos are raised toward the loudness of the rest, slowly and at most 4×. Loud videos stay as YouTube sends them.';

/** `player` sets YouTube's own volume (0–100); `preview` the boost while the slider moves (heard at once), `save` it
 * when the slider is let go or a pick is pressed; `saveAuto` (and `previewAuto`, at once) from Even out loudness. */
export function createVolumeButton(
  player: (percent: number) => void,
  preview: (percent: number) => void,
  save: (percent: number) => void,
  previewAuto: (on: boolean) => void,
  saveAuto: (on: boolean) => void,
): VolumeButton {
  const html = document.documentElement;
  let boost = BOOST_MIN; // the saved boost (or the one being dragged)
  let yt: PlayerVolume = readVolume(html.getAttribute(VOLUME_ATTR));
  const now = h('span', { class: 'now' });
  const auto = h('input', {
    type: 'checkbox',
    checked: true,
    onchange: () => {
      previewAuto(auto.checked);
      saveAuto(auto.checked);
      state();
    },
  });
  const readout = h('b', { class: 'pct' });
  const label = h('span', { class: 'pct' });
  const note = h('p', { class: 'note' });
  /** Sets the whole volume: YouTube's part at once, the boost heard at once and saved when `keep`. */
  const apply = (percent: number, keep: boolean): void => {
    const part = splitVolume(percent);
    if (part.player !== yt.volume || yt.muted) player(part.player);
    yt = { volume: part.player, muted: false };
    boost = part.boost;
    preview(boost);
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
  const picks = BOOST_PRESETS.map((p) =>
    h('button', { type: 'button', onclick: () => apply(p, true) }, `${p}%`),
  );
  const panel = h(
    'div',
    { class: 'panel', role: 'dialog', 'aria-label': 'Volume', hidden: true },
    h(
      'label',
      { class: 'auto', title: AUTO_HINT },
      auto,
      h('span', null, 'Even out loudness'),
      now,
    ),
    h('div', { class: 'head' }, h('span', null, 'Volume'), readout),
    range,
    h('div', { class: 'picks' }, picks),
    note,
  );
  const button = h(
    'button',
    {
      type: 'button',
      class: 'act',
      title: 'Volume',
      'aria-label': 'Volume',
      'aria-expanded': 'false',
      onclick: () => toggle(panel.hidden !== false),
    },
    speaker(),
    label,
  );
  const el = document.createElement('ytenrich-volume');
  el.append(button, panel);

  const state = (): void => {
    const s = html.getAttribute(GAIN_STATE_ATTR);
    note.textContent = s === 'waiting' ? NOTE.waiting : s === 'on' ? NOTE.on : NOTE.off;
    // Only a boost the user set waits visibly; the leveller waits quietly (the sound is YouTube's own until then).
    el.toggleAttribute('waiting', s === 'waiting' && boost > BOOST_MIN);
    const level = html.getAttribute(GAIN_LEVEL_ATTR);
    now.textContent = level && auto.checked ? `now ${level}%` : '';
  };
  function show(): void {
    const v = heard(yt, boost);
    readout.textContent = yt.muted ? 'Muted' : `${v}%`;
    label.textContent = boost > BOOST_MIN && !yt.muted ? `${v}%` : '';
    el.toggleAttribute('boosted', boost > BOOST_MIN);
    // Not under the pointer: a drag keeps its own position (the steps past 100% would make the thumb jump).
    if (!range.matches(':active') && Math.abs(toSlider(v) - Number(range.value)) > 0.25)
      range.value = String(toSlider(v));
    for (const [i, b] of picks.entries()) b.toggleAttribute('on', BOOST_PRESETS[i] === v);
    state();
  }
  const outside = (e: Event): void => {
    if (!e.composedPath().includes(el)) toggle(false);
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') toggle(false), button.focus();
  };
  function toggle(open: boolean): void {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) {
      document.addEventListener('pointerdown', outside, true);
      el.addEventListener('keydown', onKey);
      range.focus();
    } else {
      document.removeEventListener('pointerdown', outside, true);
      el.removeEventListener('keydown', onKey);
    }
  }
  const watch = new MutationObserver(() => {
    yt = readVolume(html.getAttribute(VOLUME_ATTR));
    show();
  });
  watch.observe(html, {
    attributes: true,
    attributeFilter: [GAIN_STATE_ATTR, GAIN_LEVEL_ATTR, VOLUME_ATTR],
  });
  show();
  return {
    el,
    set(percent, on) {
      boost = splitVolume(Math.max(BOOST_MIN, percent)).boost;
      auto.checked = on;
      show();
    },
    dispose() {
      toggle(false);
      watch.disconnect();
      el.remove();
    },
  };
}
