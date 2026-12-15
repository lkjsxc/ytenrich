// New tab and Search at the right end of ytenrich's top bar (`topbar.ts`), as lava89's bar has them: one size and
// rhythm, icons only. Search opens the search panel under its button (`tab-search.ts`; owner Post 288283: lava89's
// search in place of the bar-like box), as does `/`, YouTube's own key for its box. New tab opens one in the current
// tile, as Alt+Shift+N does.
import { h, svg } from '../shared/h.ts';

export type FindButton = {
  readonly el: HTMLElement;
  /** Shown while the top bar is (tiling on, Settings → Top bar and Search on); `/` works only then. */
  show(on: boolean): void;
  dispose(): void;
};

/** Text fields keep `/` as a character. */
const typing = (e: KeyboardEvent): boolean => {
  const t = e.composedPath()[0];
  return (
    t instanceof HTMLElement &&
    (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))
  );
};

const icon = (...d: string[]): SVGElement =>
  svg(
    'svg',
    {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
    },
    ...d.map((p) => svg('path', { d: p })),
  );

export function createFindButton(open: (from: HTMLElement) => void, add: () => void): FindButton {
  const el = document.createElement('ytenrich-find');
  const search: HTMLElement = h(
    'button',
    {
      type: 'button',
      class: 'act',
      title: 'Search (/)',
      'aria-label': 'Search',
      // The press must not take the keyboard: the panel's field gets it.
      onpointerdown: (e: Event) => e.preventDefault(),
      onclick: () => open(search),
    },
    icon('M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Z', 'M15.3 15.3 20 20'),
  );
  el.append(
    h(
      'button',
      {
        type: 'button',
        class: 'act',
        title: 'New tab (Alt+Shift+N)',
        'aria-label': 'New tab',
        onclick: add,
      },
      icon('M12 5v14M5 12h14'),
    ),
    search,
  );
  let on = false;
  const onKey = (e: KeyboardEvent): void => {
    if (!on || e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation(); // YouTube would focus its hidden box
    open(search);
  };
  window.addEventListener('keydown', onKey, true);
  return {
    el,
    show(next) {
      on = next;
      el.hidden = !on;
    },
    dispose() {
      window.removeEventListener('keydown', onKey, true);
      el.remove();
    },
  };
}
