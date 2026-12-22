// The volume in ytenrich's top bar (`topbar.ts`), left of YouTube's controls: a speaker that reads the volume while it
// is past 100% ("400%"), and opens a panel with Even out loudness (on by default: quiet videos raised toward the
// rest), the sound now, and the one volume from 0 to 1200% (`views/volume-control.ts`, which Settings shows too).
import { h, svg } from '../shared/h.ts';
import { BOOST_MIN, GAIN_LEVEL_ATTR, GAIN_STATE_ATTR, writeAuto } from '../shared/volume.ts';
import { createVolumeControl } from '../views/volume-control.ts';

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

/** `save` keeps the boost, `saveAuto` Even out loudness. */
export function createVolumeButton(
  save: (percent: number) => void,
  saveAuto: (on: boolean) => void,
): VolumeButton {
  const html = document.documentElement;
  let boosted = false;
  const now = h('span', { class: 'now' });
  const auto = h('input', {
    type: 'checkbox',
    checked: true,
    onchange: () => {
      writeAuto(auto.checked);
      saveAuto(auto.checked);
      state();
    },
  });
  const label = h('span', { class: 'pct' });
  const note = h('p', { class: 'note' });
  const el = document.createElement('ytenrich-volume');
  const state = (): void => {
    const s = html.getAttribute(GAIN_STATE_ATTR);
    note.textContent = s === 'waiting' ? NOTE.waiting : s === 'on' ? NOTE.on : NOTE.off;
    // Only a boost the user set waits visibly; the leveller waits quietly (the sound is YouTube's own until then).
    el.toggleAttribute('waiting', s === 'waiting' && boosted);
    const level = html.getAttribute(GAIN_LEVEL_ATTR);
    now.textContent = level && auto.checked ? `now ${level}%` : '';
  };
  const control = createVolumeControl(save, ({ percent, muted, boost }) => {
    boosted = boost > BOOST_MIN;
    label.textContent = boosted && !muted ? `${percent}%` : '';
    el.toggleAttribute('boosted', boosted);
    state();
  });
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
    [...control.parts],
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
  el.append(button, panel);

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
      control.range.focus();
    } else {
      document.removeEventListener('pointerdown', outside, true);
      el.removeEventListener('keydown', onKey);
    }
  }
  const watch = new MutationObserver(state);
  watch.observe(html, {
    attributes: true,
    attributeFilter: [GAIN_STATE_ATTR, GAIN_LEVEL_ATTR],
  });
  return {
    el,
    set(percent, on) {
      auto.checked = on;
      control.set(percent);
    },
    dispose() {
      toggle(false);
      watch.disconnect();
      control.dispose();
      el.remove();
    },
  };
}
