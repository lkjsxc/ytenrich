import { afterEach, expect, it, vi } from 'vitest';
import type { Runtime } from '../src/content/runtime.ts';
import { DEFAULT_SETTINGS } from '../src/shared/settings.ts';
import { createSignal } from '../src/shared/signal.ts';
import { createWmController } from '../src/wm/controller.ts';
import * as L from '../src/wm/layout.ts';

// A tile keeps the tabs of optional views (Playlist, Chapters) while YouTube has nothing for them, and does not draw
// them: a drop on its bar and the tab keys go by the tabs on screen.
const SIDE = ['playlist', 'details', 'chapters', 'comments', 'chat'];
const all = (sel: string): HTMLElement[] => [
  ...document.querySelector('ytenrich-root')!.shadowRoot!.querySelectorAll<HTMLElement>(sel),
];
const tabs = (): HTMLElement[] => all('.cell:last-child .tab');
const names = (): string[] => tabs().map((t) => t.dataset.view!);
const front = (): string => tabs().find((t) => t.classList.contains('active'))!.dataset.view!;

/** The Player's tile, and beside it (from x = 1000) one with `SIDE`, its tabs 100px wide. */
function open() {
  vi.stubGlobal('chrome', {
    storage: { local: { get: () => Promise.resolve({}), set: () => Promise.resolve() } },
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const x = all('.pane').indexOf(this.closest('.pane') as HTMLElement) * 1000;
    if (this.matches('.tab'))
      return new DOMRect(x + [...this.parentElement!.children].indexOf(this) * 100, 0, 100, 30);
    return new DOMRect(x, 0, 1000, this.matches('.bar') ? 30 : 500);
  });
  const stored = L.split('row', [L.pane(['player']), L.pane(SIDE, 'details')]);
  let saved: L.LayoutNode = stored;
  const rt = {
    settings: createSignal(DEFAULT_SETTINGS),
    page: createSignal({ kind: 'watch', nav: 0, url: 'https://www.youtube.com/watch?v=A' }),
    playback: { kept: createSignal(undefined), held: createSignal(false), allow() {}, front() {} },
    scanner: { onTick: () => () => {} },
    log: { entries: createSignal([]) },
  } as unknown as Runtime;
  const space = {
    index: 1,
    stored,
    save: (v: unknown) => (saved = v as L.LayoutNode),
    watch: () => () => {},
  };
  const projector = { sync() {}, refresh() {}, reconcile() {}, release() {}, dispose() {} };
  wm = createWmController(rt, 'watch', space, projector);
  return () => L.paneOfView(saved, 'details')!.tabs;
}
let wm: { dispose(): void } | undefined;
afterEach(() => {
  wm?.dispose();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

/** Presses `view`'s tab and lets go, at `x` on the bar when given (a drag). */
function press(view: string, x?: number): void {
  const tab = tabs().find((t) => t.dataset.view === view)!;
  tab.setPointerCapture = () => {};
  const at = (clientX: number) => ({
    button: 0,
    clientX,
    clientY: 15,
    bubbles: true,
    composed: true,
  });
  tab.dispatchEvent(new PointerEvent('pointerdown', at(1000)));
  if (x !== undefined) tab.dispatchEvent(new PointerEvent('pointermove', at(x)));
  tab.dispatchEvent(new Event('lostpointercapture'));
}
const key = (code: string, ctrlKey = false): boolean =>
  window.dispatchEvent(
    new KeyboardEvent('keydown', { code, ctrlKey, altKey: true, shiftKey: true }),
  );

it('drops a tab at the caret while a tab before it is hidden', () => {
  const stored = open();
  expect(names()).toEqual(['details', 'comments', 'chat']);
  press('details', 1190); // the caret stands between Comments and Chat
  expect(names()).toEqual(['comments', 'details', 'chat']);
  press('chat', 1010); // and before the first tab
  expect(names()).toEqual(['chat', 'comments', 'details']);
  expect(stored()).toEqual(['playlist', 'chapters', 'chat', 'comments', 'details']);
});

it('steps, numbers and closes the tabs on screen, not the hidden ones', () => {
  const stored = open();
  press('details');
  key('ArrowRight');
  expect(front()).toBe('comments');
  key('Digit3', true); // Chat's tooltip says Ctrl+Alt+Shift+3
  expect(front()).toBe('chat');
  key('KeyW');
  expect(stored()).toEqual(['playlist', 'details', 'chapters', 'comments']);
});
