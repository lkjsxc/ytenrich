// The Search button in the masthead, where YouTube's search box was (the box hides while Settings → Search: Search tab
// is on, `youtube.css`): it brings the Search tab forward. `/`, YouTube's own key for its box, does the same.
import { h } from '../shared/h.ts';

export type FindButton = {
  readonly el: HTMLElement;
  /** Shown while the Search tab replaces YouTube's box (tiling on, the setting on). */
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

export function createFindButton(open: () => void): FindButton {
  const el = document.createElement('ytenrich-find');
  el.append(
    h(
      'button',
      { type: 'button', title: 'Search (/)', 'aria-label': 'Search', onclick: open },
      h('span', { class: 'glyph', 'aria-hidden': 'true' }),
      h('span', { class: 'label' }, 'Search'),
    ),
  );
  let on = false;
  const onKey = (e: KeyboardEvent): void => {
    if (!on || e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation(); // YouTube would focus its hidden box
    open();
  };
  window.addEventListener('keydown', onKey, true);
  return {
    el,
    show(next) {
      on = next;
      el.hidden = !on;
      document.documentElement.toggleAttribute('ytenrich-own-search', on);
    },
    dispose() {
      window.removeEventListener('keydown', onKey, true);
      document.documentElement.removeAttribute('ytenrich-own-search');
      el.remove();
    },
  };
}
