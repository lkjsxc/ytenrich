// What a layout family's controller (`controller.ts`) offers the WM feature.
import type { WmFamily } from '../shared/types.ts';

export type Wm = {
  readonly family: WmFamily;
  refresh(): void;
  /** The search panel: under the top bar's search button (`from`), or over the current tile (`/`). */
  find(from?: HTMLElement): void;
  /** A New tab in the current tile (the top bar's +). */
  newTab(): void;
  /** Home in front, opened if it was closed, with the page left as it is; false where the family has no Home. */
  home(): boolean;
  dispose(): void;
};
