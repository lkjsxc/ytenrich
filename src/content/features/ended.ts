import { createDisposables } from '../../shared/signal.ts';
import type { RecoQuery } from '../../shared/types.ts';
import { createEndedView } from '../../views/ended.ts';
import { openVideo } from '../../views/open.ts';
import {
  cancelWatchAutoplay,
  canShowWatchEnd,
  endedPlayer,
  nextVideoContext,
  replayWatch,
} from '../../youtube/ended.ts';
import { isOwnEscape } from '../../youtube/escape.ts';
import type { Feature } from '../features.ts';

const LIMIT = 24;
const QUERY: RecoQuery = {
  channel: '',
  group: false,
  kinds: ['video'],
  opened: false,
  order: 'ranked',
  text: '',
};

export const ended: Feature = {
  id: 'ended',
  start(rt) {
    const d = createDisposables();
    let player: HTMLElement | null = null; // bound: observer follows the one native player
    let active: { id: string; view: ReturnType<typeof createEndedView> } | undefined;
    const hide = (): void => {
      active?.view.el.remove();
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
      const view = createEndedView({
        images: !__FIREFOX__ && rt.settings.get().thumbnailsEnabled,
        onPick: (event, item) => openVideo(event, item, {}),
        onReplay() {
          close();
          replayWatch(host);
        },
        onClose: close,
      });
      active = { id, view };
      const focus =
        document.activeElement === document.body || host.contains(document.activeElement);
      host.append(view.el);
      if (focus) view.focus();
      void rt.call('recommend', { query: QUERY, limit: LIMIT, next: nextVideoContext(id) }).then(
        ({ rows }) => {
          if (active?.view !== view || !view.el.isConnected) return;
          if (rows.length) view.show(rows);
          else close();
        },
        (e: unknown) => {
          if (active?.view === view) close();
          rt.log.write('warn', 'ended', String(e));
        },
      );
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
