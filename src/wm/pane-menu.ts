// A tile's … menu, in groups as lava89's: open | the tile's shape | splits | close | the layout.
import type * as L from './layout.ts';
import type { MenuItem } from './menus.ts';

type Run = () => void;
export type PaneMenuOps = Record<
  'add' | 'search' | 'vtabs' | 'right' | 'down' | 'reopen' | 'close' | 'reset' | 'docs' | 'keys',
  Run
>;
/** What the tile can do now (`layout-tile.ts`): maximize, collapse, and their toggles. */
type Can = { max: boolean; fold: boolean; toggleMax: Run; toggleFold: Run };

const group = (items: MenuItem[]): MenuItem[] =>
  items.map((it, i) => (i === 0 ? { ...it, sep: true } : it));

export const paneMenu = (p: L.PaneNode, can: Can, ops: PaneMenuOps): MenuItem[] => [
  { label: 'New tab', key: 'Alt+Shift+N', run: ops.add },
  { label: 'Search tabs', key: 'Alt+Shift+O', run: ops.search },
  ...group([
    ...(can.max
      ? [
          {
            label: `${p.max ? 'Restore' : 'Maximize'} tile`,
            key: 'Alt+Shift+F',
            run: can.toggleMax,
          },
        ]
      : []),
    ...((can.fold && !p.max) || p.fold
      ? [{ label: p.fold ? 'Expand tile' : 'Collapse tile', run: can.toggleFold }]
      : []),
    { label: 'Vertical tabs', checked: p.vtabs === true, run: ops.vtabs },
  ]),
  ...group([
    { label: 'Split right', run: ops.right, disabled: p.tabs.length < 2 },
    { label: 'Split down', run: ops.down, disabled: p.tabs.length < 2 },
  ]),
  ...group([
    { label: 'Reopen closed tab', key: 'Alt+Shift+T', run: ops.reopen },
    { label: 'Close pane', run: ops.close },
  ]),
  ...group([
    { label: 'Reset layout', run: ops.reset },
    { label: 'Docs', run: ops.docs },
    { label: 'Keys', run: ops.keys },
  ]),
];
