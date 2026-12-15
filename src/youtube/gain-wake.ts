// MAIN world: a held AudioContext (made before the page had a click or key) runs from the next click or key on the
// page, in either world; `gain.ts` waits for one before it routes any media.
let held: AudioContext | undefined;
const wake = (): void => void held?.resume();

export const armWake = (ctx: AudioContext): void => {
  if (held) return;
  held = ctx;
  for (const type of ['pointerdown', 'keydown'])
    window.addEventListener(type, wake, { capture: true, passive: true });
};
export const disarmWake = (): void => {
  if (!held) return;
  held = undefined;
  for (const type of ['pointerdown', 'keydown'])
    window.removeEventListener(type, wake, { capture: true });
};
