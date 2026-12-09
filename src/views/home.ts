// Home, the tab youtube.com's home page brings forward: where to start. Videos left unfinished first (going Home stops
// a video, and it waits here), then recommended Videos (owner, 2026-12-09: Videos are Home's default, not a fixed
// Shorts list). That list is an ordinary Recommended list: its sliders switch it to Shorts or Mix lists, and the
// heading follows what it lists.

import { h } from '../shared/h.ts';
import type { Disposer } from '../shared/signal.ts';
import { dropViewState } from '../shared/view-state.ts';
import { mountContinue } from './continue.ts';
import { recoSpec } from './reco-spec.ts';
import { mountRecommended } from './recommended.ts';
import type { ViewEnv } from './registry.ts';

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
  el.replaceChildren(h('h3', { class: 'hhead' }, 'Continue'), resume, listHead, list);
  const off = [
    mountContinue(resume, part('continue')),
    mountRecommended(
      list,
      part('list', (title) => (listHead.textContent = title)),
      recoSpec(),
      false,
    ),
  ];
  return () => {
    for (const d of off) d();
  };
}
