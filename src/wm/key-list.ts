// Every key ytenrich adds, as the Keys tab lists them (views/keys.ts). A chord is written `Mod+Mod+Key`; alternatives
// after the first are ` / Key` and share its modifiers. The handlers live in wm-keys.ts, tab-number.ts,
// tab-history.ts, find-button.ts and features/wm.ts; tests/key-list.test.ts checks every Alt+Shift action is here.

export type KeyRow = { readonly keys: string; readonly what: string };
export type KeyGroup = { readonly title: string; readonly rows: readonly KeyRow[] };

export const KEY_GROUPS: readonly KeyGroup[] = [
  {
    title: 'Tabs',
    rows: [
      { keys: 'Alt+Shift+← / →', what: 'The tab before or after in the current tile' },
      { keys: 'Ctrl+Alt+Shift+1…8', what: 'The current tile’s first to eighth tab' },
      { keys: 'Ctrl+Alt+Shift+9', what: 'Its last tab' },
      {
        keys: 'Alt+Shift+N',
        what: 'A New tab in the current tile (or double-click a bar’s empty space)',
      },
      { keys: 'Alt+Shift+W', what: 'Close the tab in front' },
      { keys: 'Alt+Shift+T', what: 'Reopen the last closed tab where it was' },
      { keys: 'Alt+Shift+O', what: 'Search the open tabs, every view a tab can be, then YouTube' },
      { keys: 'Alt+Shift+Enter', what: 'Send the tab in front to the next tile' },
    ],
  },
  {
    title: 'Tiles',
    rows: [
      { keys: 'Alt+Shift+↑ / ↓', what: 'The tile before or after' },
      {
        keys: 'Alt+Shift+H / J / K / L',
        what: 'The tile to the left, below, above or to the right',
      },
      {
        keys: 'Ctrl+Alt+Shift+H / J / K / L',
        what: 'Move the tab in front there; with no tile that way it splits off',
      },
      { keys: 'Alt+Shift+F', what: 'Maximize the current tile, or restore it' },
      { keys: 'Esc', what: 'Restore a maximized tile (outside the player and fields)' },
      { keys: 'Alt+Shift+- / =', what: 'Narrower or wider, a step a press (held, it repeats)' },
      { keys: 'Alt+Shift+[ / ]', what: 'Shorter or taller' },
    ],
  },
  {
    title: 'Pages',
    rows: [
      {
        keys: 'Alt+← / →',
        what: 'Back or Forward in the current tile’s tab, as the mouse’s side buttons',
      },
      {
        keys: '/',
        what: 'Search YouTube, tabs and views: the search panel under the top bar’s search button',
      },
      { keys: 'Ctrl+Enter', what: 'In a search tab’s field: search in a new tab, not in this one' },
      { keys: 'Alt+Shift+1…9', what: 'Workspace 1 to 9' },
    ],
  },
];

/** A chord's parts: the first alternative's keys, then each further alternative's last key. */
export function chordParts(keys: string): { caps: string[]; alts: string[] } {
  const [first = '', ...alts] = keys.split(' / ');
  // `+` separates keys; a trailing one would be the key itself, which no chord here uses.
  return { caps: first.split('+'), alts };
}
