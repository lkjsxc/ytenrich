// Home, the tab youtube.com's home page brings forward: where to start. Videos left unfinished first (going Home stops
// a video, and it waits here), then Shorts for you. ytenrich's Videos list sits beside it in the default layout, so
// Home does not repeat it.

import { h } from '../shared/h.ts';
import type { Disposer } from '../shared/signal.ts';
import { mountContinue } from './continue.ts';
import { recoSpec } from './reco-spec.ts';
import { mountRecommended } from './recommended.ts';
import type { ViewEnv } from './registry.ts';

export function mountHome(el: HTMLElement, env: ViewEnv): Disposer {
  // The parts keep their own saved state and never rename the Home tab.
  const part = (name: string): ViewEnv => ({
    ...env,
    instance: `${env.instance}/${name}`,
    setTitle: undefined,
  });
  const resume = h('section', { class: 'hpart' });
  const shorts = h('section', { class: 'hpart' });
  el.replaceChildren(
    h('h3', { class: 'hhead' }, 'Continue'),
    resume,
    h('h3', { class: 'hhead' }, 'Shorts'),
    shorts,
  );
  const off = [
    mountContinue(resume, part('continue')),
    mountRecommended(shorts, part('shorts'), recoSpec({ kind: 'short' }), false),
  ];
  return () => {
    for (const d of off) d();
  };
}
