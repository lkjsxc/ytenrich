// Continue: remembers where an unfinished watch video was left (`shared/continue.ts`), for Home's Continue tile.
// It follows the watch player's own media events: no polling, no page-world access, nothing leaves the device.
import {
  forget,
  loadUnfinished,
  remember,
  saveUnfinished,
  type Unfinished,
} from '../../shared/continue.ts';
import { adShowing, isWatchMedia, watchLabels } from '../../youtube/watch-media.ts';
import type { Feature } from '../features.ts';

/** A playing video is written at most this often (seconds of playback); pause, leaving and closing write at once. */
const EVERY_S = 20;
/** After a navigation the media may still hold the previous video for a moment (`watchLabels` covers the rest). */
const SETTLE_MS = 1500;

export const resume: Feature = {
  id: 'resume',
  start(rt) {
    let writes = Promise.resolve();
    let last: Unfinished | undefined; // bound: the one latest position, not yet written
    let written = 0;
    let settle = 0;
    const current = (): string | undefined => {
      const page = rt.page.get();
      return rt.playback.kept.get() ?? (page.kind === 'watch' ? page.videoId : undefined);
    };
    const apply = (change: (list: Unfinished[]) => Unfinished[]): void => {
      writes = writes
        .then(async () => saveUnfinished(change(await loadUnfinished())))
        .catch((e: unknown) => rt.log.write('warn', 'resume', String(e)));
    };
    const flush = (): void => {
      const item = last;
      last = undefined;
      if (item) apply((list) => remember(list, item));
    };
    const sample = (media: HTMLVideoElement): Unfinished | undefined => {
      const id = current();
      const labels = watchLabels(media);
      if (!id || !labels || adShowing(media) || performance.now() < settle) return;
      const { currentTime: t, duration } = media;
      return { id, ...labels, t, duration, at: Date.now() };
    };
    const onMedia = (event: Event): void => {
      const media = event.target;
      if (!isWatchMedia(media) || !rt.settings.get().statsEnabled) return;
      const item = sample(media);
      if (!item) return;
      if (event.type === 'ended') {
        last = undefined;
        apply((list) => forget(list, item.id));
        return;
      }
      last = item;
      if (event.type === 'pause' || Math.abs(item.t - written) >= EVERY_S) {
        written = item.t;
        flush();
      }
    };
    const offPage = rt.page.subscribe(() => {
      flush();
      settle = performance.now() + SETTLE_MS;
    });
    const hidden = (): void => {
      if (document.visibilityState === 'hidden') flush();
    };
    for (const type of ['timeupdate', 'pause', 'ended'])
      document.addEventListener(type, onMedia, true);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', flush);
    return () => {
      flush();
      offPage();
      for (const type of ['timeupdate', 'pause', 'ended'])
        document.removeEventListener(type, onMedia, true);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', flush);
    };
  },
};
