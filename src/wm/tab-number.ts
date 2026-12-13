// Numbered tabs, as i3 and browsers number them: Ctrl+Alt+Shift+1…8 bring the current tile's first to eighth tab
// forward, Ctrl+Alt+Shift+9 its last. Not Alt+1…8 (Chromium's own tab switching on Linux) nor Alt+Shift+1…9 (the
// workspaces). A tab's tooltip shows its chord.
import * as L from './layout.ts';

const CHORD = 'Ctrl+Alt+Shift+';

/** The tab Ctrl+Alt+Shift+`n` brings forward in `pane`. */
export const numbered = (pane: L.PaneNode, n: number): L.ViewId | undefined =>
  n === 9 ? pane.tabs.at(-1) : pane.tabs[n - 1];

/** The chord for the tab at `index` of `count`, if it has one. */
export function chordOf(index: number, count: number): string | undefined {
  if (index < 8) return `${CHORD}${index + 1}`;
  return index === count - 1 ? `${CHORD}9` : undefined;
}

/** A tab's tooltip: its title, then its chord. */
export function tabTip(root: L.LayoutNode, view: L.ViewId, title: string): string {
  const p = L.paneOfView(root, view);
  const chord = p && chordOf(p.tabs.indexOf(view), p.tabs.length);
  return chord ? `${title}  ${chord}` : title;
}

/** Listens for the chords; `pick` gets the tab to bring forward. Returns the remover. */
export function mountTabNumbers(
  current: () => L.PaneNode | undefined,
  pick: (view: L.ViewId) => void,
): () => void {
  const key = (e: KeyboardEvent): void => {
    if (!e.ctrlKey || !e.altKey || !e.shiftKey || e.metaKey || e.defaultPrevented) return;
    const n = Number(/^Digit([1-9])$/.exec(e.code)?.[1]);
    const p = current();
    const view = n && p ? numbered(p, n) : undefined;
    if (!view) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) pick(view);
  };
  window.addEventListener('keydown', key, true);
  return () => window.removeEventListener('keydown', key, true);
}
