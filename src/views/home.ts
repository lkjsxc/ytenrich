// Home, the tab youtube.com's home page brings forward: where to start, recommended Videos (owner, 2026-12-09: Videos
// are Home's default, not a fixed Shorts list; going Home while a video plays opens Home beside it, playing on). That
// list is an ordinary Recommended list: its sliders switch it to Shorts or Mix lists. As in lava89, the tab starts with
// its content, the list's own filter row, with no heading over it. The big Continue that stood above it is gone
// (owner Post 288283: not needed); Continue is a New tab choice of its own.

import { h } from '../shared/h.ts';
import type { Disposer } from '../shared/signal.ts';
import { dropViewState } from '../shared/view-state.ts';
import { searchFresh } from '../wm/search-line.ts';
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
      if (ev.key === 'Enter' && !ev.isComposing && text) ev.preventDefault(), searchFresh(text);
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
  // The list keeps its own saved state and never renames the Home tab.
  const part = (name: string): ViewEnv => ({
    ...env,
    instance: `${env.instance}/${name}`,
    setTitle: undefined,
  });
  // 0.2.25's fixed Shorts part; its state is not read any more.
  dropViewState(`${env.instance}/shorts`);
  const list = h('section', { class: 'hpart' });
  const start = firstRun(env); // one node: the list repaints often, and what is typed in it must stay
  el.replaceChildren(list);
  return mountRecommended(list, part('list'), recoSpec(), { notes: false, start: () => start });
}
