// One retained YouTube playback session per document. Native YouTube owns the media, ads and navigation.
import type { Page } from '../content/route-signal.ts';
import type { Settings } from '../shared/settings.ts';
import { createSignal, type Signal } from '../shared/signal.ts';
import { NAV_EVENT } from './route.ts';
import {
  holdFeaturedPlayers,
  miniMedia,
  minimizeForNavigation,
  onSessionNavigation,
  sessionMedia,
  stopSessionPlayer,
  watchIdentity,
} from './session-dom.ts';
import { SITE } from './site.ts';

export type Playback = {
  readonly kept: Signal<string | undefined>;
  /** The kept video was paused by going Home (owner, Post 292855); its watch page plays it on from there. */
  readonly held: Signal<boolean>;
  /** Whether the current layout has room for Page beside Player, without moving any divider. */
  allow(value: boolean, hasPlayer?: boolean): void;
  close(): void;
  continued(nav: number): boolean;
  dispose(): void;
};

export function createPlayback(
  settings: Signal<Settings>,
  page: Signal<Page>,
  ticks: (fn: () => void) => () => void,
): Playback {
  const kept = createSignal<string | undefined>(undefined);
  const held = createSignal(false);
  let room = false;
  let present = false;
  let media: HTMLVideoElement | null = null; // bound: the one retained media element
  let closed: string | undefined;
  let continuedNav = 0;
  let settled = false;
  let frame = 0;
  const enabled = (): boolean =>
    SITE === 'youtube' && settings.get().wmEnabled && settings.get().sessionPlayback;
  const ready = (): void =>
    void document.documentElement.toggleAttribute(
      'ytenrich-session-ready',
      enabled() && room && page.get().kind === 'watch' && !closed,
    );
  let pausing = false; // held, and the pause waits for the navigation to settle
  const unhold = (): void => {
    media?.removeEventListener('play', unhold);
    pausing = false;
    held.set(false);
  };
  /** Home pauses the kept video (owner, Post 292855: Home stops the player and shows Home). Only a video that was
   * playing is held, so the way back resumes only what Home paused; a play of its own (the user's) lets it go. It is
   * held at once, so Home's layout knows, and paused once the navigation settled: paused during the guide's cached
   * Home navigation, YouTube played it again and then reloaded it, losing the session (measured 2026-12-16). */
  const hold = (): void => {
    if (!media || media.paused || media.ended || !settings.get().pauseOnHome) return;
    pausing = true;
    held.set(true);
  };
  const pause = (): void => {
    if (!pausing) return;
    if (!media || !kept.get() || page.get().kind !== 'home') {
      unhold(); // Home was left before it settled: the video plays on
      return;
    }
    pausing = false;
    media.pause();
    media.addEventListener('play', unhold);
  };
  const clear = (): void => {
    unhold();
    media = null;
    settled = false;
    kept.set(undefined);
  };
  const close = (): void => {
    closed = watchIdentity();
    stopSessionPlayer();
    clear();
    ready();
  };
  const keep = (kind: string): void => {
    if (kind === 'watch' || kept.get() || !enabled() || !room || document.fullscreenElement) return;
    const id = watchIdentity();
    const current = sessionMedia();
    if (!id || id === closed || !current?.currentSrc || current.ended) return;
    media = current;
    settled = false;
    kept.set(id);
    if (miniMedia() !== current) minimizeForNavigation();
  };
  let release: (() => void) | undefined;
  const offKept = kept.subscribe((id) => {
    document.documentElement.toggleAttribute('ytenrich-session', Boolean(id));
    if (id) release ??= holdFeaturedPlayers();
    else {
      release?.();
      release = undefined;
    }
  });
  const confirm = (): void => {
    if (kept.get() && settled && page.get().kind !== 'watch' && miniMedia() !== media) close();
  };
  const finish = (): void => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = 0;
      settled = true;
      confirm();
      pause();
    });
  };
  const offNav =
    SITE === 'youtube'
      ? onSessionNavigation((kind) => {
          if (kept.get()) {
            settled = false;
            cancelAnimationFrame(frame);
            frame = 0;
          }
          // The Shorts player takes the screen: the video stops there. Home pauses it in its Player tile; other pages
          // open beside it and it plays on (owner, Post 181197).
          if (kind === 'shorts') {
            if (kept.get()) close();
            return;
          }
          keep(kind);
          if (kind === 'home') hold();
        })
      : () => {};
  const offPage = page.subscribe((next) => {
    if (next.kind === 'watch') {
      const same = kept.get() === next.videoId && media === sessionMedia() && !media?.ended;
      if (same) continuedNav = next.nav;
      const resume = same && held.get() ? media : null; // back from Home: on from where it paused
      closed = undefined;
      clear();
      void resume?.play().catch(() => undefined); // refused (no user gesture): YouTube's own play button stays
    } else if (next.kind === 'shorts' && kept.get()) close();
    ready();
  });
  const offSettings = settings.subscribe(() => {
    ready();
    if (!enabled() && kept.get()) close();
  });
  const offTicks = SITE === 'youtube' ? ticks(confirm) : () => {};
  document.addEventListener(NAV_EVENT, finish);
  return {
    kept,
    held,
    allow(value, hasPlayer = true) {
      room = value;
      present = hasPlayer;
      ready();
      if ((!room || !present) && kept.get())
        queueMicrotask(() => {
          if ((!room || !present) && kept.get()) close();
        });
    },
    close,
    continued: (nav) => continuedNav === nav,
    dispose() {
      unhold();
      offNav();
      offPage();
      offSettings();
      offTicks();
      offKept();
      release?.();
      document.removeEventListener(NAV_EVENT, finish);
      cancelAnimationFrame(frame);
      document.documentElement.removeAttribute('ytenrich-session');
      document.documentElement.removeAttribute('ytenrich-session-ready');
    },
  };
}
