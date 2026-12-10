// The selected stream may report its live ID throughout an ad pod. Start the proof on advancing content.
import type { Page } from 'playwright';

type Player = HTMLElement & {
  getVideoData?: () => { video_id?: string; isLive?: boolean };
  getPlayerState?: () => number;
};

export function playerState() {
  const player = document.querySelector<Player>('#movie_player');
  const video = player?.querySelector('video');
  const data = player?.getVideoData?.();
  return {
    route: location.pathname,
    id: data?.video_id,
    live: data?.isLive,
    playerState: player?.getPlayerState?.(),
    ad: player?.classList.contains('ad-showing'),
    pod: player?.querySelector('.ytp-ad-pod-index')?.textContent,
    currentTime: video?.currentTime,
    paused: video?.paused,
    readyState: video?.readyState,
    networkState: video?.networkState,
    mediaError: video?.error?.code,
    bufferedEnd: video?.buffered.length ? video.buffered.end(video.buffered.length - 1) : undefined,
  };
}

// Listen on the media itself. YouTube can replace a pre-roll video, and its timeupdate need not reach the player.
export function waitForLiveContent(
  watch: Element,
  { id, timeoutMs }: { id: string; timeoutMs: number },
) {
  return new Promise<{ video: HTMLVideoElement; sawAd: boolean; elapsedMs: number }>(
    (resolve, reject) => {
      const started = performance.now();
      let video: HTMLVideoElement | null = null;
      let player: Player | null = null;
      let sawAd = false;
      let previous: { source: string; time: number; end: number } | undefined;
      const events = ['timeupdate', 'emptied', 'seeking', 'error'];
      const finish = () => {
        clearTimeout(timer);
        observer.disconnect();
        for (const event of events) video?.removeEventListener(event, inspect);
      };
      function inspect(event?: Event) {
        const data = player?.getVideoData?.();
        const ad = Boolean(player?.classList.contains('ad-showing'));
        sawAd ||= ad;
        if (!ad && data?.video_id === id && video?.error) {
          finish();
          reject(new Error(`Live target ${id} has media error ${video.error.code}`));
          return;
        }
        if (
          !video ||
          !watch.contains(video) ||
          ad ||
          data?.video_id !== id ||
          data.isLive !== true ||
          video.paused ||
          video.ended ||
          video.seeking ||
          !video.videoWidth ||
          video.readyState < 2 ||
          event?.type === 'emptied' ||
          event?.type === 'seeking'
        ) {
          previous = undefined;
          return;
        }
        const time = video.currentTime;
        const ranges = video.buffered;
        let end: number | undefined;
        for (let i = 0; i < ranges.length; i++)
          if (ranges.start(i) <= time && time <= ranges.end(i)) end = ranges.end(i);
        if (end === undefined) {
          previous = undefined;
          return;
        }
        if (!previous || video.currentSrc !== previous.source || time < previous.time) {
          previous = { source: video.currentSrc, time, end };
        } else if (
          event?.type === 'timeupdate' &&
          time > previous.time + 0.2 &&
          (end > previous.end + 0.2 || end - time >= 12)
        ) {
          // A lone bootstrap segment can advance for seconds before stalling on an ordinary watch page.
          finish();
          resolve({ video, sawAd, elapsedMs: Math.round(performance.now() - started) });
        }
      }
      function bind(records: MutationRecord[] = []) {
        const next = watch.querySelector<HTMLVideoElement>(
          '[ytenrich-slot=player] #movie_player video',
        );
        if (next !== video) {
          for (const event of events) video?.removeEventListener(event, inspect);
          video = next;
          player = video?.closest<Player>('#movie_player') ?? null;
          previous = undefined;
          for (const event of events) video?.addEventListener(event, inspect);
        }
        if (
          records.some(
            (r) => r.target === player && r.oldValue?.split(/\s+/).includes('ad-showing'),
          )
        ) {
          previous = undefined;
          sawAd = true;
        }
        inspect();
      }
      const observer = new MutationObserver(bind);
      const timer = setTimeout(() => {
        finish();
        const phase = player?.classList.contains('ad-showing')
          ? 'native pre-roll'
          : 'waiting for sustained live media';
        reject(
          new Error(
            `Live target ${id} did not deliver advancing, buffered content within ${timeoutMs / 1000}s (${phase}, sawAd=${sawAd})`,
          ),
        );
      }, timeoutMs);
      observer.observe(watch, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'ytenrich-slot'],
        attributeOldValue: true,
      });
      bind();
    },
  );
}
