// What a tab view is and what it receives (`registry.ts` lists them).
import type { Page } from '../content/route-signal.ts';
import type { Scanner } from '../content/scanner.ts';
import type { Log } from '../shared/log.ts';
import type { call } from '../shared/protocol.ts';
import type { Settings } from '../shared/settings.ts';
import type { Disposer, Signal } from '../shared/signal.ts';
import type { WmFamily } from '../shared/types.ts';
import type { NativeSlot } from '../youtube/selectors.ts';

export type ViewEnv = {
  readonly call: typeof call;
  readonly log: Log;
  readonly settings: Signal<Settings>;
  /** Present inside YouTube only (the options page has no page items). */
  readonly scanner?: Scanner;
  /** The page being shown, inside YouTube only: it changes on every in-app navigation. */
  readonly page?: Pick<Signal<Page>, 'get' | 'subscribe'>;
  /** The channel the page is about ('' if none), inside YouTube only. */
  readonly channel?: Pick<Signal<string>, 'get' | 'subscribe'>;
  /** Unique name of this tab (`<host>:<view id>`): the key of its saved state (`shared/view-state.ts`). */
  readonly instance: string;
  /** Renames this tab (the WM strip only). */
  readonly setTitle?: (title: string) => void;
};
export type ViewDef = {
  readonly id: string;
  readonly title: string;
  /** One line for the New tab page. */
  readonly hint: string;
  /** Native YouTube element projected into the pane (content script only). */
  readonly slot?: NativeSlot;
  /** Shows only one part of the slot's element (CSS on `[ytenrich-part]`); views of one slot take turns. */
  readonly part?: string;
  /** The tab exists only while the slot's element does (the playlist panel). */
  readonly optional?: boolean;
  /** Layout families the view exists in (default: all). */
  readonly families?: readonly WmFamily[];
  /** Made only by an address (a search tab per query): New tab and tab search do not offer it, and a bare tab of it
   * (the Search tab before 0.2.32) is dropped from a saved layout. */
  readonly byAddress?: boolean;
  /** Own view rendered by ytenrich into the pane body. */
  readonly mount?: (el: HTMLElement, env: ViewEnv) => Disposer;
};
