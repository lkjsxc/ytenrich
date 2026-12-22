// Home over the video holds it paused, and the Player in front plays it on (owner, Posts 292855 and 354486).
import type { Settings } from '../shared/settings.ts';
import { createSignal, type Signal } from '../shared/signal.ts';
import { goesOn, sessionMedia, watchIdentity } from './session-dom.ts';

export type Hold = {
  /** The video waits paused because Home covers it. */
  readonly held: Signal<boolean>;
  front(tab: 'home' | 'player' | undefined): void;
  /** A watch page of `id` arrived. */
  arrived(id: string | undefined): void;
  /** Lets go without playing. */
  drop(): void;
};

type Held = {
  readonly media: HTMLVideoElement;
  readonly id: string | undefined;
  /** What plays next is YouTube's own start of another piece (the next advertisement, the video after one). */
  next: boolean;
  /** Such a piece was paused as it started. */
  again: boolean;
};

export function createHold(settings: Signal<Settings>, kept: () => HTMLVideoElement | null): Hold {
  const held = createSignal(false);
  let inFront: 'home' | 'player' | undefined;
  let now: Held | undefined;
  let frame = 0; // the frame that pauses it

  // A play of the user's own (a media key) lets it go. A piece YouTube starts by itself is paused once it runs: an
  // advertisement that ended as Home opened played the next one behind Home (measured 2026-12-22).
  const onEmptied = (): void => void (now && (now.next = true));
  const onPlay = (): void => void (now && !now.next && drop());
  const onPlaying = (): void => {
    if (!now?.next) return;
    now.next = false;
    now.again = true;
    now.media.pause();
  };
  const EVENTS = { emptied: onEmptied, play: onPlay, playing: onPlaying };
  function drop(): void {
    cancelAnimationFrame(frame);
    for (const [name, fn] of Object.entries(EVENTS)) now?.media.removeEventListener(name, fn);
    now = undefined;
    held.set(false);
  }
  /** Only a video that would go on is held, so the Player plays on only what Home paused. The pause waits a frame:
   * after YouTube's own Home navigation (Back, the guide) the player is still moving to the miniplayer, and paused
   * during that, YouTube played it again and reloaded it (measured 2026-12-16). */
  const hold = (): void => {
    const media = kept() ?? sessionMedia();
    if (!media || !settings.get().pauseOnHome || !goesOn(media)) return;
    const it: Held = { media, id: watchIdentity(), next: false, again: false };
    now = it;
    held.set(true);
    frame = requestAnimationFrame(() => {
      it.next = media.paused || media.ended; // between two pieces: nothing to pause yet
      media.pause();
      for (const [name, fn] of Object.entries(EVENTS)) media.addEventListener(name, fn);
    });
  };
  const playOn = (): void => {
    const media = now?.media;
    drop();
    // Refused (no user gesture): YouTube's own play button stays.
    if (media && media === sessionMedia()) void media.play().catch(() => undefined);
  };
  return {
    held,
    front(tab) {
      if (tab === inFront) return;
      inFront = tab;
      if (tab === 'home') hold();
      else if (tab === 'player') playOn();
    },
    arrived(id) {
      if (!now || now.id === id) return;
      if (now.again)
        playOn(); // the new video had started already
      else drop(); // YouTube starts it itself
    },
    drop,
  };
}
