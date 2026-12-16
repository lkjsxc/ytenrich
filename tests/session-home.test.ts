import { describe, expect, it, vi } from 'vitest';
import { fixture } from './session-fixture.ts';

// Home pauses the kept video and its watch page plays it on (owner, Post 292855).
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
const home = (f: ReturnType<typeof fixture>) => {
  f.start('home');
  f.navigate('home');
  f.settle();
};

describe('Home and the kept video', () => {
  it('pauses it in its tile and plays it on when its Player comes back', () => {
    const f = fixture();
    const media = playing(f.video);
    home(f);
    expect(f.playback.kept.get()).toBe('first');
    expect(media.pause).toHaveBeenCalledOnce();
    expect(f.playback.held.get()).toBe(true);
    f.start('browse'); // a search from Home leaves it paused
    f.navigate('search');
    expect(f.playback.held.get()).toBe(true);
    f.start('watch');
    f.navigate('watch', 'first');
    expect(media.play).toHaveBeenCalledOnce();
    expect(f.playback.held.get()).toBe(false);
  });

  it('pauses a video kept through another page once it reaches Home', () => {
    const f = fixture();
    const media = playing(f.video);
    f.start('browse');
    f.navigate('search');
    f.settle();
    expect(media.pause).not.toHaveBeenCalled();
    f.start('home');
    f.navigate('home');
    expect(f.playback.held.get()).toBe(true); // at once, for Home's layout
    expect(media.pause).not.toHaveBeenCalled(); // not while YouTube moves it to its miniplayer
    f.settle();
    expect(media.pause).toHaveBeenCalledOnce();
  });

  it('resumes only what Home paused: not a video paused before, nor one the user played again', () => {
    const f = fixture();
    const media = playing(f.video);
    f.video.pause();
    media.pause.mockClear();
    home(f);
    expect(media.pause).not.toHaveBeenCalled();
    expect(f.playback.held.get()).toBe(false);
    f.navigate('watch', 'first');
    expect(media.play).not.toHaveBeenCalled();

    const g = fixture();
    const again = playing(g.video);
    home(g);
    void g.video.play(); // YouTube's own play button, on a Player visible beside Home
    expect(g.playback.held.get()).toBe(false);
    again.play.mockClear();
    g.navigate('watch', 'first');
    expect(again.play).not.toHaveBeenCalled();
  });

  it('lets the hold go when Home is left before it settles', () => {
    const f = fixture();
    const media = playing(f.video);
    f.start('home');
    f.start('browse');
    f.navigate('search');
    f.settle();
    expect(media.pause).not.toHaveBeenCalled();
    expect(f.playback.held.get()).toBe(false);
  });

  it('a different video from Home lets the held one go; Settings can keep it playing', () => {
    const f = fixture();
    const media = playing(f.video);
    home(f);
    f.navigate('watch', 'second');
    expect(media.play).not.toHaveBeenCalled();
    expect(f.playback.held.get()).toBe(false);

    const g = fixture();
    g.settings.set({ ...g.settings.get(), pauseOnHome: false });
    const on = playing(g.video);
    home(g);
    expect(g.playback.kept.get()).toBe('first');
    expect(on.pause).not.toHaveBeenCalled();
  });
});
