import { describe, expect, it, vi } from 'vitest';
import { fixture } from './session-fixture.ts';

// Home over the video pauses it and its Player plays it on (owner, Posts 292855 and 354486).
const playing = (video: HTMLVideoElement) => {
  let paused = false;
  Object.defineProperty(video, 'paused', { configurable: true, get: () => paused });
  const pause = vi.spyOn(video, 'pause').mockImplementation(() => {
    paused = true;
  });
  const play = vi.spyOn(video, 'play').mockImplementation(() => {
    paused = false;
    video.dispatchEvent(new Event('play'));
    return Promise.resolve();
  });
  return { pause, play };
};
/** Home in front of the Player, as the controller tells after a render (`route-nav.ts` tell). */
const home = (f: ReturnType<typeof fixture>) => {
  f.playback.front('home');
  vi.runOnlyPendingTimers();
};

describe('Home over the video', () => {
  it('pauses it on its own page, with no navigation, and the Player plays it on', () => {
    const f = fixture();
    const media = playing(f.video);
    f.playback.front('player');
    home(f);
    expect(media.pause).toHaveBeenCalledOnce();
    expect(f.playback.held.get()).toBe(true);
    expect(f.playback.kept.get()).toBeUndefined(); // the watch page never left
    f.playback.front('home'); // another render changes nothing
    f.playback.front('player');
    expect(media.play).toHaveBeenCalledOnce();
    expect(f.playback.held.get()).toBe(false);
  });

  it('a search from Home leaves it paused; its Player or its watch page plays it on', () => {
    const f = fixture();
    const media = playing(f.video);
    home(f);
    f.start('browse');
    f.navigate('search');
    f.settle();
    f.playback.front(undefined); // the search tab, in the Player's tile
    expect(f.playback.kept.get()).toBe('first');
    expect(f.playback.held.get()).toBe(true);
    f.start('watch');
    f.navigate('watch', 'first');
    f.playback.front('player');
    expect(media.play).toHaveBeenCalledOnce();
    expect(f.playback.held.get()).toBe(false);
  });

  it('waits a frame after YouTube’s own Home navigation (Back, the guide)', () => {
    const f = fixture();
    const media = playing(f.video);
    f.start('home');
    f.navigate('home');
    f.playback.front('home');
    expect(f.playback.held.get()).toBe(true);
    expect(media.pause).not.toHaveBeenCalled(); // YouTube still moves it to its miniplayer
    f.settle();
    expect(media.pause).toHaveBeenCalledOnce();
    expect(f.playback.kept.get()).toBe('first');
  });

  it('leaves a video the user paused paused, and lets go of one the user plays', () => {
    const f = fixture();
    const media = playing(f.video);
    f.video.pause();
    media.pause.mockClear();
    home(f);
    expect(f.playback.held.get()).toBe(false);
    f.playback.front('player');
    expect(media.pause).not.toHaveBeenCalled();
    expect(media.play).not.toHaveBeenCalled();

    const g = fixture();
    const again = playing(g.video);
    home(g);
    void g.video.play(); // a media key
    expect(g.playback.held.get()).toBe(false);
    again.play.mockClear();
    g.playback.front('player');
    expect(again.play).not.toHaveBeenCalled();
  });

  it('holds what YouTube starts by itself: the next piece after an advertisement that ran out as Home opened', () => {
    const f = fixture();
    const media = playing(f.video);
    f.video.closest('#movie_player')?.classList.add('playing-mode');
    f.video.pause(); // the element of an advertisement that ended
    media.pause.mockClear();
    home(f);
    expect(f.playback.held.get()).toBe(true);
    for (const piece of ['the next advertisement', 'the video']) {
      media.pause.mockClear();
      f.video.dispatchEvent(new Event('emptied'));
      void f.video.play();
      f.video.dispatchEvent(new Event('playing'));
      expect(media.pause, piece).toHaveBeenCalledOnce();
      expect(f.playback.held.get(), piece).toBe(true);
    }
    media.play.mockClear();
    f.playback.front('player');
    expect(media.play).toHaveBeenCalledOnce();
    expect(f.playback.held.get()).toBe(false);
  });

  it('a different video that started before its page arrived plays', () => {
    const f = fixture();
    const media = playing(f.video);
    home(f);
    f.video.dispatchEvent(new Event('emptied'));
    void f.video.play();
    f.video.dispatchEvent(new Event('playing'));
    media.play.mockClear();
    f.navigate('watch', 'second');
    expect(media.play).toHaveBeenCalledOnce();
    expect(f.playback.held.get()).toBe(false);
  });

  it('a different video from Home lets the held one go; Settings can keep it playing', () => {
    const f = fixture();
    const media = playing(f.video);
    home(f);
    f.navigate('watch', 'second');
    f.playback.front('player');
    expect(media.play).not.toHaveBeenCalled();
    expect(f.playback.held.get()).toBe(false);

    const g = fixture();
    g.settings.set({ ...g.settings.get(), pauseOnHome: false });
    const on = playing(g.video);
    home(g);
    expect(on.pause).not.toHaveBeenCalled();
  });
});
