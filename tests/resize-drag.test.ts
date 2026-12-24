import { afterEach, expect, it, vi } from 'vitest';
import type { Runtime } from '../src/content/runtime.ts';
import { DEFAULT_SETTINGS } from '../src/shared/settings.ts';
import { createSignal } from '../src/shared/signal.ts';
import { createWmController } from '../src/wm/controller.ts';
import * as L from '../src/wm/layout.ts';
import { setFold } from '../src/wm/layout-tile.ts';

// Dragging the line between two tiles changes those two alone: a collapsed tile keeps its share, and a tile that is
// not drawn now (YouTube Music's player column while nothing plays) does not undo the drag.
const WIDTH = 1000;
const drawnGrow = (el: Element): number => Number((el as HTMLElement).style.flexGrow);
const cells = (): HTMLElement[] => [
  ...document
    .querySelector('ytenrich-root')!
    .shadowRoot!.querySelectorAll<HTMLElement>('.wm > div > .cell'),
];

function open(stored: L.LayoutNode) {
  vi.stubGlobal('chrome', {
    storage: { local: { get: () => Promise.resolve({}), set: () => Promise.resolve() } },
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return new DOMRect(0, 0, (Number(this.style.flexGrow) || 0) * WIDTH, 500);
  });
  let saved = stored as L.SplitNode;
  const rt = {
    settings: createSignal(DEFAULT_SETTINGS),
    page: createSignal({ kind: 'other', nav: 0, url: 'https://music.youtube.com/' }),
    playback: { kept: createSignal(undefined), held: createSignal(false), allow() {} },
    scanner: { onTick: () => () => {} },
    log: { entries: createSignal([]) },
  } as unknown as Runtime;
  const space = {
    index: 1,
    stored,
    save: (v: unknown) => (saved = v as L.SplitNode),
    watch: () => () => {},
  };
  const projector = { sync() {}, refresh() {}, reconcile() {}, release() {}, dispose() {} };
  const wm = createWmController(rt, 'music', space, projector);
  /** Drags the first line by `dx` pixels. */
  const drag = (dx: number): void => {
    const handle = cells()[0]!.nextElementSibling as HTMLElement;
    handle.setPointerCapture = () => {};
    const at = (clientX: number) => ({ button: 0, pointerId: 1, clientX });
    handle.dispatchEvent(new PointerEvent('pointerdown', at(0)));
    handle.dispatchEvent(new PointerEvent('pointermove', at(dx)));
    handle.dispatchEvent(new Event('lostpointercapture'));
  };
  return { wm, drag, saved: () => saved };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const near = (sizes: readonly number[], want: readonly number[]): void => {
  expect(sizes.map((s) => Number(s.toFixed(6)))).toEqual(want.map((s) => Number(s.toFixed(6))));
};

it('keeps a collapsed tile’s share when the line between two others is dragged', () => {
  const [a, b, c] = [L.pane(['page']), L.pane(['guide']), L.pane(['log'])];
  const f = open(setFold(L.split('row', [a, b, c], [0.4, 0.4, 0.2]), c.id, true));
  f.drag(100);
  near(f.saved().sizes, [0.5, 0.3, 0.2]);
  f.wm.dispose();
});

it('keeps a drag while the player’s column is not drawn, and the column’s part for when it is', () => {
  const player = L.split('col', [L.pane(['music-player']), L.pane(['queue'])]);
  const f = open(L.split('row', [L.pane(['guide']), L.pane(['page']), player], [0.2, 0.48, 0.32]));
  near(cells().map(drawnGrow), [0.2, 0.8]);
  f.drag(100);
  near(cells().map(drawnGrow), [0.3, 0.7]);
  near(f.saved().sizes, [0.3, 0.42, 0.28]);
  f.wm.dispose();
});

it('keeps a drag between tiles that share a row only while the tile over them is not drawn', () => {
  const inner = L.split('row', [L.pane(['page']), L.pane(['log'])], [0.5, 0.5]);
  const column = L.split('col', [L.pane(['queue']), inner], [0.4, 0.6]);
  const f = open(L.split('row', [column, L.pane(['guide'])], [0.8, 0.2]));
  near(cells().map(drawnGrow), [0.4, 0.4, 0.2]);
  f.drag(100);
  near(cells().map(drawnGrow), [0.5, 0.3, 0.2]);
  near(f.saved().sizes, [0.8, 0.2]);
  f.wm.dispose();
});
