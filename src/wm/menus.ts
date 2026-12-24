// Single dropdown menu in the overlay layer; closes on outside pointerdown, Escape, or selection.
import { h } from '../shared/h.ts';

export type MenuItem = {
  readonly label: string;
  readonly run: () => void;
  readonly disabled?: boolean;
  /** Its key, shown at the right (keys.css). */
  readonly key?: string;
  /** A toggle: ✓ when on (every item of that menu then leaves room for the mark). */
  readonly checked?: boolean;
  /** A hairline before it: the first of a group (lava89's `.msep`). */
  readonly sep?: boolean;
};

export function openMenu(
  layer: HTMLElement,
  anchor: HTMLElement,
  items: readonly MenuItem[],
): void {
  const origin = layer.getBoundingClientRect();
  const a = anchor.getBoundingClientRect();
  const close = (): void => {
    menu.remove();
    window.removeEventListener('pointerdown', outside, true);
    window.removeEventListener('keydown', key, true);
  };
  const outside = (e: PointerEvent): void => {
    if (!e.composedPath().includes(menu)) close();
  };
  const key = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') e.stopPropagation(), e.preventDefault(), close(); // not also a maximized tile
  };
  const checks = items.some((it) => it.checked !== undefined);
  const menu = h(
    'div',
    { class: 'menu', style: `left:${a.left - origin.left}px;top:${a.bottom - origin.top + 2}px` },
    items.length
      ? items.map((it) => [
          it.sep ? h('hr', { class: 'msep' }) : null,
          h(
            'button',
            { disabled: it.disabled === true, onclick: () => (close(), it.run()) },
            checks ? h('span', { class: 'mcheck' }, it.checked ? '✓' : '') : null,
            h('span', null, it.label),
            it.key ? h('span', { class: 'mkey' }, it.key) : null,
          ),
        ])
      : h('div', { class: 'empty' }, 'Nothing to add'),
  );
  layer.querySelector('.menu')?.remove();
  layer.append(menu);
  // The menu is zoomed by the UI scale, which also scales its own offsets: undo that.
  const zoom = Number(getComputedStyle(menu).zoom) || 1;
  // As lava89's: 4px inside the window, above the anchor when there is no room below it.
  const m = menu.getBoundingClientRect();
  const left = Math.max(4, Math.min(a.left, innerWidth - 4 - m.width));
  const top =
    a.bottom + 2 + m.height > innerHeight - 4 ? Math.max(4, a.top - 2 - m.height) : a.bottom + 2;
  menu.style.left = `${(left - origin.left) / zoom}px`;
  menu.style.top = `${(top - origin.top) / zoom}px`;
  window.addEventListener('pointerdown', outside, true);
  window.addEventListener('keydown', key, true);
}

let current: (() => void) | undefined;
/** Shows the panel `el` under `anchor`, one at a time, as lava89's popovers: it closes on an outside press,
 * Escape, a wheel outside it or a window blur, and gives the keyboard back. Returns what closes it. `right`: its right
 * edge under the anchor's (a button at the top bar's right end, which looks pressed meanwhile and closes it when pressed
 * again), else its left edge; kept 4px inside the window. */
export function openPopover(
  layer: HTMLElement,
  anchor: HTMLElement,
  el: HTMLElement,
  closed?: () => void,
  right = false,
): () => void {
  current?.();
  const inside = (e: Event): boolean =>
    e.composedPath().includes(el) || (right && e.composedPath().includes(anchor));
  const close = (): void => {
    if (current !== close) return;
    current = undefined;
    el.remove();
    if (right) anchor.setAttribute('aria-expanded', 'false');
    window.removeEventListener('pointerdown', away, true);
    window.removeEventListener('wheel', away, true);
    window.removeEventListener('keydown', key, true);
    window.removeEventListener('blur', close);
    closed?.();
  };
  const away = (e: Event): void => void (inside(e) || close());
  const key = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') e.stopPropagation(), e.preventDefault(), close();
  };
  const origin = layer.getBoundingClientRect();
  const a = anchor.getBoundingClientRect();
  layer.append(el);
  const zoom = Number(getComputedStyle(el).zoom) || 1; // the UI scale also scales the offsets: undo that
  const w = el.getBoundingClientRect().width;
  const left = Math.max(4, Math.min(right ? a.right - w : a.left, innerWidth - 4 - w));
  el.style.left = `${(left - origin.left) / zoom}px`;
  el.style.top = `${(a.bottom + 2 - origin.top) / zoom}px`;
  current = close;
  if (right) anchor.setAttribute('aria-expanded', 'true');
  window.addEventListener('pointerdown', away, true);
  window.addEventListener('wheel', away, { capture: true, passive: true });
  window.addEventListener('keydown', key, true);
  window.addEventListener('blur', close);
  return close;
}
