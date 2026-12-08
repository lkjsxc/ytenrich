import type { Window as TestWindow } from 'happy-dom';
import { describe, expect, it, vi } from 'vitest';
import { dom, fixture } from './session-fixture.ts';

// session-fixture mocks session-dom for the lifecycle; the DOM behavior itself is tested on the real module.
const { holdFeaturedPlayers } = await vi.importActual<
  typeof import('../src/youtube/session-dom.ts')
>('../src/youtube/session-dom.ts');

const featured = (): HTMLElement => {
  const renderer = document.createElement('ytd-channel-video-player-renderer');
  const container = document.createElement('div');
  container.id = 'player-container';
  container.append(document.createElement('ytd-player'));
  renderer.append(container, document.createElement('h3'));
  document.body.append(renderer);
  return renderer;
};
// The fixture fakes timers; observer records are delivered on a later task.
const settle = (): Promise<void> => vi.runAllTimersAsync().then(() => undefined);

describe("a channel's featured player while a video is kept", () => {
  it('removes featured players already present and arriving later on a channel, until released', async () => {
    (window as unknown as TestWindow).happyDOM.setURL('https://www.youtube.com/@channel');
    const before = featured();
    const release = holdFeaturedPlayers();
    expect(before.querySelector('ytd-player')).toBeNull();
    expect(before.querySelector('h3')).not.toBeNull(); // the section's text stays
    const later = featured();
    await settle();
    expect(later.querySelector('ytd-player')).toBeNull();
    release();
    const after = featured();
    await settle();
    expect(after.querySelector('ytd-player')).not.toBeNull();
    document.body.replaceChildren();
  });

  it('holds only while a session keeps a video', () => {
    const release = () => undefined;
    dom.holdFeaturedPlayers.mockReturnValue(release);
    const f = fixture();
    expect(dom.holdFeaturedPlayers).not.toHaveBeenCalled();
    f.browse();
    expect(dom.holdFeaturedPlayers).toHaveBeenCalledTimes(1);
    f.navigate('watch', 'first');
    expect(f.playback.kept.get()).toBeUndefined();
    f.browse();
    expect(dom.holdFeaturedPlayers).toHaveBeenCalledTimes(2);
  });
});
