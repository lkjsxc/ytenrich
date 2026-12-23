import { createDisposables } from '../../shared/signal.ts';
import type { RecoPage, RecoQuery } from '../../shared/types.ts';
import { createEndedView } from '../../views/ended.ts';
import { openVideo } from '../../views/open.ts';
import {
  cancelWatchAutoplay,
  canShowWatchEnd,
  coverPlayer,
  endedPlayer,
  nextVideoContext,
  relatedGoesOn,
  replayWatch,
  uncoverPlayer,
} from '../../youtube/ended.ts';
import { isOwnEscape } from '../../youtube/escape.ts';
import type { Feature } from '../features.ts';
import type { Runtime } from '../runtime.ts';

const PAGE = 24;
const RELATED_MS = 6000; // YouTube answers a related page well within this, or not at all
const SETTLE_MS = 400; // a page's tiles arrive over a few frames

const QUERY: RecoQuery = {
  channel: '',
  group: false,
  kinds: ['video'],
  opened: false,
  order: 'ranked',
  text: '',
};

/** Lets YouTube load the next page of its related list (`collect.ts`); whether new tiles came. */
function loadRelated(rt: Runtime, id: string): Promise<boolean> {
  if (!relatedGoesOn(id)) return Promise.resolve(false);
  return new Promise((resolve) => {
    let timer = setTimeout(() => done(false), RELATED_MS);
    const done = (came: boolean): void => {
      off();
      rt.hungry.set(false);
      resolve(came);
    };
    const off = rt.scanner.onItem(() => {
      clearTimeout(timer);
      timer = setTimeout(() => done(true), SETTLE_MS);
    });
    rt.hungry.set(true);
  });
}

export const ended: Feature = {
  id: 'ended',
  start(rt) {
    const d = createDisposables();
    let player: HTMLElement | null = null; // bound: observer follows the one native player
    let active: { id: string; view: ReturnType<typeof createEndedView> } | undefined;
    const hide = (): void => {
      if (active) uncoverPlayer(active.view.el);
      active?.view.dispose();
    };
    const reset = (): void => {
      hide();
      active = undefined;
    };
    const close = (): void => {
      const focused = active?.view.el.contains(document.activeElement);
      hide();
      if (focused) player?.focus({ preventScroll: true });
    };
    const sync = (): void => {
      const current = rt.settings.get().endedRecommendations ? endedPlayer() : null;
      if (current !== player) {
        reset();
        observer.disconnect();
        player = current;
        if (player) observer.observe(player, { attributes: true, attributeFilter: ['class'] });
      }
      const page = rt.page.get();
      const id = rt.playback.kept.get() ?? (page.kind === 'watch' ? page.videoId : undefined);
      if (
        !player ||
        !id ||
        !canShowWatchEnd(player, id) ||
        (page.kind === 'watch' && new URL(location.href).searchParams.has('list'))
      ) {
        reset();
        return;
      }
      if (!active || active.view.el.isConnected) cancelWatchAutoplay(player);
      if (active?.id === id) return;
      reset();
      const host = player;
      const shown = new Set<string>(); // bound: the cards of this view
      let opened = false; // after everything unopened: the ones you opened before
      /** The next page: the best of what is not on screen yet, from the record and the related list. When both run
       * out, YouTube loads more of the related list; when that ends too, videos opened before follow. */
      const more = async (): Promise<void> => {
        const page = (): Promise<RecoPage> =>
          rt.call('recommend', {
            query: { ...QUERY, opened },
            limit: PAGE,
            next: nextVideoContext(id, shown),
          });
        const on = (): boolean => active?.view === view && view.el.isConnected;
        let { rows } = await page();
        if (!rows.length && on() && (await loadRelated(rt, id))) ({ rows } = await page());
        if (!rows.length && !opened && shown.size && on()) {
          opened = true;
          ({ rows } = await page());
        }
        if (!on()) return;
        for (const row of rows) shown.add(row.id);
        if (shown.size) view.add(rows, rows.length > 0);
        else close();
      };
      const load = (): void =>
        void more().catch((e: unknown) => {
          if (active?.view === view) {
            if (shown.size) view.add([], false);
            else close();
          }
          rt.log.write('warn', 'ended', String(e));
        });
      const view = createEndedView({
        images: !__FIREFOX__ && rt.settings.get().thumbnailsEnabled,
        onPick: (event, item) => openVideo(event, item, {}),
        onMore: load,
        onReplay() {
          close();
          replayWatch(host);
        },
        onClose: close,
      });
      active = { id, view };
      const focus =
        document.activeElement === document.body || host.contains(document.activeElement);
      coverPlayer(host, view.el);
      if (focus) view.focus();
      load();
    };
    const observer = new MutationObserver(sync);
    const onEscape = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || !active?.view.el.isConnected || isOwnEscape(e)) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.matches('input, textarea') || target.isContentEditable)
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    };
    window.addEventListener('keydown', onEscape, true);
    d.add(() => window.removeEventListener('keydown', onEscape, true));
    d.add(() => {
      observer.disconnect();
      reset();
    });
    d.add(rt.page.subscribe(sync));
    d.add(rt.playback.kept.subscribe(sync));
    d.add(rt.scanner.onTick(sync));
    d.add(rt.settings.subscribe(sync));
    sync();
    return d.dispose;
  },
};
