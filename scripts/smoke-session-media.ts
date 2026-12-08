// Real media progress and native advertisement phase observation shared by the live session smokes.
import type { ElementHandle } from 'playwright';

/** Wait for observed media progress, including after an ad changes the media source. No timed seek or play call.
 * Content gets 12 s. YouTube's own ad phases (an ad showing, or a source change between pod items) and buffering
 * of a playing video may be slow (measured 2026-12-08: a 12 s stall with the spinner and no pause call), so each
 * restarts the 12 s window, up to 90 s in all; a paused content video still fails at 12 s. */
export async function advance(media: ElementHandle<HTMLVideoElement>): Promise<void> {
  await media.evaluate(
    (video) =>
      new Promise<void>((resolve, reject) => {
        const began = Date.now();
        let start = video.currentTime;
        let source = video.currentSrc;
        let quiet = Date.now();
        const ad = (): boolean =>
          Boolean(video.closest('#movie_player')?.classList.contains('ad-showing'));
        // Buffering facts separate a stalled network from a stopped player in the failure message.
        const state = (): string => {
          const ahead = [...Array(video.buffered.length).keys()]
            .map((i) => video.buffered.end(i) - video.currentTime)
            .find((end) => end >= 0);
          const error = video.closest('#movie_player')?.querySelector('.ytp-error')?.textContent;
          return `ready=${video.readyState} network=${video.networkState} ahead=${ahead?.toFixed(1) ?? 'none'} t=${video.currentTime.toFixed(1)}${error ? ` error=${error.trim().slice(0, 80)}` : ''}`;
        };
        const finish = (error?: Error): void => {
          clearInterval(timer);
          video.removeEventListener('timeupdate', tick);
          error ? reject(error) : resolve();
        };
        const tick = (): void => {
          if (source !== video.currentSrc) {
            source = video.currentSrc;
            start = video.currentTime;
            quiet = Date.now();
          }
          if (!video.paused && !video.seeking && video.currentTime > start + 0.2) finish();
        };
        const timer = setInterval(() => {
          tick();
          // An ad phase, or YouTube buffering a playing video (no data at the playhead), restarts the window.
          if (ad() || (!video.paused && video.readyState < video.HAVE_FUTURE_DATA))
            quiet = Date.now();
          if (Date.now() - began > 90_000)
            finish(
              new Error(
                `Video made no playback progress in 90 seconds of ad phases or buffering (${state()})`,
              ),
            );
          else if (Date.now() - quiet > 12_000)
            finish(
              new Error(
                `Video made no playback progress in 12 seconds (paused=${video.paused}, ad=${ad()}, ${state()})`,
              ),
            );
        }, 1000);
        video.addEventListener('timeupdate', tick);
      }),
  );
}

/** Observe the one real player and replay old class values, preserving ad phases that begin and end
 * between snapshots. One observer, four media counters and one phase counter; no polling or source inference. */
export function observeMedia(video: HTMLVideoElement) {
  const player = video.closest('#movie_player');
  const counts = { pause: 0, emptied: 0, seeking: 0, ended: 0 };
  const events = ['pause', 'emptied', 'seeking', 'ended'] as const;
  let ad = Boolean(player?.classList.contains('ad-showing'));
  let adPhases = 0;
  let adChanges = 0;
  let title = ''; // bound: one ad-owned title, at most 300 characters; never emitted in smoke logs
  let pod: { index: number; total: number } | undefined;
  let disposed = false;
  const phase = (next: boolean): void => {
    if (next !== ad) {
      adPhases++;
      title = '';
      pod = undefined;
    }
    ad = next;
  };
  const flush = (records: readonly MutationRecord[]): void => {
    for (const record of records)
      phase((record.oldValue ?? '').split(/\s+/).includes('ad-showing'));
    phase(Boolean(player?.classList.contains('ad-showing')));
  };
  const creative = (): string | undefined => {
    if (!ad) return;
    const text = player?.querySelector('.ytp-ad-pod-index')?.textContent ?? '';
    const ordinal = /^\s*(\d{1,2})\s+of\s+(\d{1,2})\s*$/i.exec(text);
    const next = ordinal ? { index: Number(ordinal[1]), total: Number(ordinal[2]) } : undefined;
    const valid = next && next.index > 0 && next.index <= next.total ? next : undefined;
    const link = player?.querySelector<HTMLAnchorElement>('.ytp-title-link');
    const nextTitle =
      link && !link.getAttribute('href') ? (link.textContent ?? '').trim().slice(0, 300) : '';
    // An existing pod's ordinal is authoritative: delayed title rendering must not count its ad twice.
    const advanced = pod && valid && pod.total === valid.total && valid.index > pod.index;
    const changedTitle = !(pod && valid) && title && nextTitle && title !== nextTitle;
    if (advanced || changedTitle) adChanges++;
    if (nextTitle) title = nextTitle;
    pod = valid;
    return valid ? `${valid.index} of ${valid.total}` : undefined;
  };
  const observer = new MutationObserver(flush);
  if (player)
    observer.observe(player, {
      attributes: true,
      attributeFilter: ['class'],
      attributeOldValue: true,
    });
  const count = (event: Event): void => {
    counts[event.type as keyof typeof counts]++;
  };
  for (const event of events) video.addEventListener(event, count);
  return {
    video,
    snapshot() {
      if (!disposed) flush(observer.takeRecords());
      const adPod = disposed ? undefined : creative();
      return { counts: { ...counts }, ad, adPhases, adChanges, adPod };
    },
    dispose() {
      disposed = true;
      observer.disconnect();
      for (const event of events) video.removeEventListener(event, count);
    },
  };
}
