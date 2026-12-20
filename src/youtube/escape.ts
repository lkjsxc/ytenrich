// The Escape ytenrich presses to close a YouTube menu it opened unseen (one-click Not interested, `menu.ts`; the
// Notifications tab, `notifications.ts`): YouTube's overlay closes on it. ytenrich's own Escape handlers (restore a
// maximized tile, close the ended view) skip it, else reading the bell un-maximized the tile it was read for.
const pressed = new WeakSet<Event>(); // bound: weak, each entry goes with its event once dispatched

export function pressEscape(): void {
  const e = new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true });
  pressed.add(e);
  document.dispatchEvent(e);
}

/** Whether `e` is that Escape rather than the user's. */
export const isOwnEscape = (e: Event): boolean => pressed.has(e);
