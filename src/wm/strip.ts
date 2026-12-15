// A tile's row of tabs (the scrolling part of its bar, after the fixed head; render.ts): the guarded close button, sideways wheel scrolling and the "more tabs this way" fade.
import { h } from '../shared/h.ts';

const ARM_MS = 2500; // a started close is forgotten after this long without another click

/** × that closes on the n-th click; until then a ring fills around it (`--p` is the filled fraction). */
export function closeButton(need: () => number, run: () => void): HTMLElement {
  let count = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const show = (): void => {
    const left = need() - count;
    el.classList.toggle('arming', count > 0);
    el.style.setProperty('--p', String(count / need()));
    el.title = count ? `Click ${left} more time${left > 1 ? 's' : ''} to close` : 'Close tab';
  };
  const el: HTMLElement = h(
    'button',
    {
      class: 'x',
      title: 'Close tab',
      onpointerdown: (e) => e.stopPropagation(),
      onclick: () => {
        clearTimeout(timer);
        if (++count >= need()) return run();
        timer = setTimeout(() => ((count = 0), show()), ARM_MS);
        show();
      },
    },
    '×',
  );
  return el;
}

/** Marks which sides of a bar hide more tabs; ui.css fades the tabs out toward those sides. */
function fade(strip: HTMLElement): void {
  const max = strip.scrollWidth - strip.clientWidth;
  strip.classList.toggle('more-l', strip.scrollLeft > 1);
  strip.classList.toggle('more-r', strip.scrollLeft < max - 1);
}

const EDGE_PX = 48; // the fade's width (ui.css)
const MARKS_TILE_PX = 520; // a tile narrower than this…
const MARKS_TAB_PX = 88; // …whose tabs would each get less than this room shows them as marks

/** A narrow tile with cramped titles shows each tab as its mark (lava89's marks, owner Post 258380; tiles.css). It
 * counts the room and the tabs, not drawn widths, so turning marks on never turns them off again. */
function fit(strip: HTMLElement): void {
  const pane = strip.closest<HTMLElement>('.pane');
  if (!pane || pane.classList.contains('vtabs') || strip.closest('.folded')) return;
  const tabs = strip.querySelectorAll(':scope > .tab').length;
  const tile = pane.getBoundingClientRect().width;
  pane.classList.toggle(
    'marks',
    tile > 0 && tile < MARKS_TILE_PX && tabs > 1 && strip.clientWidth / tabs < MARKS_TAB_PX,
  );
}

/** Scrolls only the bar (scrollIntoView would also scroll the page, and does nothing before the bar has a size) so
 * its active tab shows clear of the fades. */
export function revealActive(strip: HTMLElement): void {
  const tab = strip.querySelector<HTMLElement>(':scope > .tab.active');
  const b = strip.getBoundingClientRect();
  if (tab && strip.closest('.vtabs')) {
    revealDown(strip, tab, b);
    return;
  }
  if (!tab || !b.width || strip.scrollWidth <= strip.clientWidth) return;
  const t = tab.getBoundingClientRect();
  const scale = b.width / strip.offsetWidth; // the strip's zoom: scrollLeft is in its own pixels
  const edge = Math.min(EDGE_PX * scale, (b.width - t.width) / 2);
  if (t.left < b.left + edge) strip.scrollLeft -= (b.left + edge - t.left) / scale;
  else if (t.right > b.right - edge) strip.scrollLeft += (t.right - b.right + edge) / scale;
}

/** The same in a column of tabs (a tile's vertical tabs), which scrolls top to bottom and has no fades. */
function revealDown(strip: HTMLElement, tab: HTMLElement, b: DOMRect): void {
  if (!b.height || strip.scrollHeight <= strip.clientHeight) return;
  const t = tab.getBoundingClientRect();
  const scale = b.height / strip.offsetHeight;
  if (t.top < b.top) strip.scrollTop -= (b.top - t.top) / scale;
  else if (t.bottom > b.bottom) strip.scrollTop += (t.bottom - b.bottom) / scale;
}

// One observer for the bars of the current layout: a new render drops the old bars (bound: panes on screen). A bar
// that gets its size (a resize, a layout drawn before it was shown) shows its active tab again.
const sizes = new ResizeObserver((entries) => {
  for (const e of entries) {
    fit(e.target as HTMLElement); // marks change the tabs' widths: decide before revealing the one in front
    revealActive(e.target as HTMLElement);
    fade(e.target as HTMLElement);
  }
});
export const forgetStrips = (): void => sizes.disconnect();

/** After the bars were moved in the document (which resets their scroll and fires no resize). */
export const refreshStrips = (root: ParentNode): void =>
  root
    .querySelectorAll<HTMLElement>('.strip')
    .forEach((bar) => (fit(bar), revealActive(bar), fade(bar)));

export function strip(children: (HTMLElement | HTMLElement[])[]): HTMLElement {
  const el = h('div', { class: 'strip' }, children);
  el.addEventListener('scroll', () => fade(el), { passive: true });
  // A vertical wheel scrolls the bar sideways when it holds more tabs than fit.
  el.addEventListener('wheel', (e) => {
    if (!e.deltaY || el.scrollWidth <= el.clientWidth) return;
    e.preventDefault();
    el.scrollLeft += e.deltaY;
  });
  sizes.observe(el);
  return el;
}
