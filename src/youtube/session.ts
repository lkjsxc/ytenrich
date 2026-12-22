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
  /** The video was paused because Home covers it (owner, Post 292855); its Player tab in front plays it on. */
  readonly held: Signal<boolean>;
  /** Which tab of the Player's tile is in front, after every render: Home over the video pauses it, the Player plays
   * on what Home paused, anything else changes nothing. The address plays no part (owner, Post 354486). */
  front(tab: 'home' | 'player' | undefined): void;
  /** Whether the layout has a Player tab: only then is a video kept while pages change. */
  allow(value: boolean): void;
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
  let inFront: 'home' | 'player' | undefined;
  let paused: { media: HTMLVideoElement; id: string | undefined } | undefined; // what Home holds
  let pausing = 0; // the frame that pauses it
  const unhold = (): void => {
    cancelAnimationFrame(pausing);
    paused?.media.removeEventListener('play', unhold);
    paused = undefined;
    held.set(false);
  };
  /** Only a video that was playing is held, so the Player plays on only what Home paused; a play of the user's own
   * lets it go. The pause waits a frame: after YouTube's own Home navigation (Back, the guide) the player is still
   * moving to the miniplayer, and paused during that, YouTube played it again and reloaded it (measured 2026-12-16). */
  const hold = (): void => {
    const video = media ?? sessionMedia();
    if (!video || video.paused || video.ended || !settings.get().pauseOnHome) return;
    paused = { media: video, id: watchIdentity() };
    held.set(true);
    pausing = requestAnimationFrame(() => {
      video.pause();
      video.addEventListener('play', unhold);
    });
  };
  const playOn = (): void => {
    const video = paused?.media;
    unhold();
    // Refused (no user gesture): YouTube's own play button stays.
    if (video && video === sessionMedia()) void video.play().catch(() => undefined);
  };
  const clear = (): void => {
    media = null;
    settled = false;
    kept.set(undefined);
  };
  const close = (): void => {
    closed = watchIdentity();
    unhold();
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
          // The Shorts player takes the screen: the video stops there. Other pages open beside it and it plays on
          // (owner, Post 181197); Home, in front of it, pauses it (`front`).
          if (kind === 'shorts') {
            if (kept.get()) close();
            return;
          }
          keep(kind);
        })
      : () => {};
  const offPage = page.subscribe((next) => {
    if (next.kind === 'watch') {
      const same = kept.get() === next.videoId && media === sessionMedia() && !media?.ended;
      if (same) continuedNav = next.nav;
      if (paused && paused.id !== next.videoId) unhold(); // another video: YouTube starts it itself
      closed = undefined;
      clear();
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
    front(tab) {
      if (tab === inFront) return;
      inFront = tab;
      if (tab === 'home') hold();
      else if (tab === 'player') playOn();
    },
    allow(value) {
      room = value;
      ready();
      if (!room && kept.get()) queueMicrotask(() => !room && kept.get() && close());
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
