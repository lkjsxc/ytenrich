// Home, the tab youtube.com's home page brings forward: where to start. Videos left unfinished first (a video closed
// before its end waits here; going Home while one plays opens Home beside it, playing on), then recommended Videos (owner, 2026-12-09: Videos are Home's default, not a fixed
// Shorts list). That list is an ordinary Recommended list: its sliders switch it to Shorts or Mix lists, and the
// heading follows what it lists. The default layouts open Channels beside Home, not the same Videos again.

import { h } from '../shared/h.ts';
import type { Disposer } from '../shared/signal.ts';
import { dropViewState } from '../shared/view-state.ts';
import { goSearch } from '../youtube/goto.ts';
import { mountContinue } from './continue.ts';
import { recoSpec } from './reco-spec.ts';
import { mountRecommended } from './recommended.ts';
import type { ViewEnv } from './registry.ts';

/** A new profile has nothing to recommend (signed out, YouTube's own home page is empty too): how to start. */
function firstRun(env: ViewEnv): HTMLElement {
  const field = h('input', {
    type: 'search',
    class: 'squery',
    placeholder: 'Search YouTube',
    'aria-label': 'Search YouTube',
    onkeydown: (e) => {
      const ev = e as KeyboardEvent;
      const text = field.value.trim();
      if (ev.key === 'Enter' && !ev.isComposing && text) ev.preventDefault(), goSearch(text);
    },
  });
  return h(
    'div',
    { class: 'hstart' },
    h('p', null, 'Nothing to recommend yet. Search for something you like, or open any video.'),
    h(
      'p',
      { class: 'muted' },
      'The videos YouTube shows you then collect here, in your order: channels you open move up, ' +
        'videos you keep passing by move down. Nothing leaves your browser.',
    ),
    // The options page has no YouTube search box to drive.
    env.scanner
      ? h('label', { class: 'sbox' }, h('span', { class: 'sglyph', 'aria-hidden': 'true' }), field)
      : null,
  );
}

export function mountHome(el: HTMLElement, env: ViewEnv): Disposer {
  // The parts keep their own saved state and never rename the Home tab.
  const part = (name: string, setTitle?: (title: string) => void): ViewEnv => ({
    ...env,
    instance: `${env.instance}/${name}`,
    setTitle,
  });
  // 0.2.25's fixed Shorts part; its state is not read any more.
  dropViewState(`${env.instance}/shorts`);
  const resume = h('section', { class: 'hpart' });
  const list = h('section', { class: 'hpart' });
  const listHead = h('h3', { class: 'hhead' }, 'Videos');
  const start = firstRun(env); // one node: the list repaints often, and what is typed in it must stay
  el.replaceChildren(h('h3', { class: 'hhead' }, 'Continue'), resume, listHead, list);
  const off = [
    mountContinue(resume, part('continue')),
    mountRecommended(
      list,
      part('list', (title) => (listHead.textContent = title)),
      recoSpec(),
      { notes: false, start: () => start },
    ),
  ];
  return () => {
    for (const d of off) d();
  };
}
