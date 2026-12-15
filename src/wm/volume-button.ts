// The volume in ytenrich's top bar (`topbar.ts`), left of YouTube's controls: a speaker that reads the boost while
// there is one ("400%"), and opens a panel with Even out loudness (on by default: quiet videos raised toward the
// rest), the sound now, and a 100–1200% boost slider with quick picks. They are Settings → Playback: Even out
// loudness and Volume boost; the audio itself is `youtube/gain.ts`.
import { h, svg } from '../shared/h.ts';
import {
  BOOST_MAX,
  BOOST_MIN,
  BOOST_PRESETS,
  BOOST_STEP,
  clampBoost,
  GAIN_LEVEL_ATTR,
  GAIN_STATE_ATTR,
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
  off: 'On top of YouTube’s own volume.',
};
const AUTO_HINT =
  'Quiet videos are raised toward the loudness of the rest, slowly and at most 4×. Loud videos stay as YouTube sends them.';

/** `preview` while the slider moves (heard at once), `save` when it is let go or a pick is pressed; `saveAuto` (and
 * `previewAuto`, at once) from the Even out loudness switch. */
export function createVolumeButton(
  preview: (percent: number) => void,
  save: (percent: number) => void,
  previewAuto: (on: boolean) => void,
  saveAuto: (on: boolean) => void,
): VolumeButton {
  let value = BOOST_MIN;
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
  const range = h('input', {
    type: 'range',
    min: BOOST_MIN,
    max: BOOST_MAX,
    step: BOOST_STEP,
    'aria-label': 'Volume boost',
    oninput: () => {
      show(clampBoost(Number(range.value)));
      preview(value);
    },
    onchange: () => save(clampBoost(Number(range.value))),
  });
  const picks = BOOST_PRESETS.map((p) =>
    h('button', { type: 'button', onclick: () => (show(p), preview(p), save(p)) }, `${p}%`),
  );
  const panel = h(
    'div',
    { class: 'panel', role: 'dialog', 'aria-label': 'Volume boost', hidden: true },
    h(
      'label',
      { class: 'auto', title: AUTO_HINT },
      auto,
      h('span', null, 'Even out loudness'),
      now,
    ),
    h('div', { class: 'head' }, h('span', null, 'Volume boost'), readout),
    range,
    h('div', { class: 'picks' }, picks),
    note,
  );
  const button = h(
    'button',
    {
      type: 'button',
      class: 'act',
      title: 'Volume boost',
      'aria-label': 'Volume boost',
      'aria-expanded': 'false',
      onclick: () => toggle(panel.hidden !== false),
    },
    speaker(),
    label,
  );
  const el = document.createElement('ytenrich-volume');
  el.append(button, panel);

  const html = document.documentElement;
  const state = (): void => {
    const s = html.getAttribute(GAIN_STATE_ATTR);
    note.textContent = s === 'waiting' ? NOTE.waiting : s === 'on' ? NOTE.on : NOTE.off;
    // Only a boost the user set waits visibly; the leveller waits quietly (the sound is YouTube's own until then).
    el.toggleAttribute('waiting', s === 'waiting' && value > BOOST_MIN);
    const level = html.getAttribute(GAIN_LEVEL_ATTR);
    now.textContent = level && auto.checked ? `now ${level}%` : '';
  };
  function show(percent: number): void {
    value = percent;
    readout.textContent = `${percent}%`;
    label.textContent = percent > BOOST_MIN ? `${percent}%` : '';
    el.toggleAttribute('boosted', percent > BOOST_MIN);
    if (Number(range.value) !== percent) range.value = String(percent);
    for (const [i, b] of picks.entries()) b.toggleAttribute('on', BOOST_PRESETS[i] === percent);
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
  const watch = new MutationObserver(state);
  watch.observe(html, { attributes: true, attributeFilter: [GAIN_STATE_ATTR, GAIN_LEVEL_ATTR] });
  show(value);
  state();
  return {
    el,
    set(percent, on) {
      show(clampBoost(percent));
      auto.checked = on;
      state();
    },
    dispose() {
      toggle(false);
      watch.disconnect();
      el.remove();
    },
  };
}
