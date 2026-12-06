import { afterEach, expect, it, vi } from 'vitest';
import { waitForLiveContent } from '../scripts/smoke-session-live.ts';

const id = 'rFZHOHl-L8A';
function livePlayer(ad = false) {
  const data = { video_id: id, isLive: true };
  const player = Object.assign(document.createElement('div'), { getVideoData: () => data });
  const watch = document.createElement('div');
  const slot = document.createElement('div');
  slot.setAttribute('ytenrich-slot', 'player');
  player.id = 'movie_player';
  const video = document.createElement('video');
  let end = 20;
  let time = 0;
  Object.defineProperties(video, {
    currentSrc: { value: 'blob:one-source' },
    videoWidth: { value: 1280 },
    readyState: { value: 4 },
    buffered: { value: { length: 1, start: () => 0, end: () => end } },
    paused: { value: false },
    currentTime: { get: () => time },
  });
  player.classList.toggle('ad-showing', ad);
  player.append(video);
  slot.append(player);
  watch.append(slot);
  document.body.append(watch);
  return {
    watch,
    video,
    setEnd: (value: number) => {
      end = value;
    },
    data,
    player,
    tick(at: number) {
      time = at;
      video.dispatchEvent(new Event('timeupdate'));
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

it('requires new content progress after a pre-roll even when the ID, media and blob URL stay the same', async () => {
  vi.useFakeTimers();
  const { player, watch, tick } = livePlayer(true);
  let ready = false;
  const result = waitForLiveContent(watch, { id, timeoutMs: 180_000 }).then((s) => {
    ready = true;
    return s;
  });
  tick(2);
  await vi.advanceTimersByTimeAsync(95_000);
  tick(3);
  player.classList.remove('ad-showing');
  await vi.advanceTimersByTimeAsync(0);
  tick(3.1);
  await Promise.resolve();
  expect(ready).toBe(false);
  tick(3.4);
  expect(await result).toMatchObject({ sawAd: true });
});

it('accepts an advancing pinned live stream without an ad', async () => {
  const { watch, tick } = livePlayer();
  const result = waitForLiveContent(watch, { id, timeoutMs: 1000 });
  tick(0.21);
  expect(await result).toMatchObject({ sawAd: false });
});

it.each(['wrong ID', 'archived', 'stalled', 'single segment', 'ad pod'])(
  'fails within the budget for %s',
  async (condition) => {
    vi.useFakeTimers();
    const { watch, tick, data, setEnd } = livePlayer(condition === 'ad pod');
    if (condition === 'single segment') setEnd(5);
    if (condition === 'wrong ID') data.video_id = 'other';
    if (condition === 'archived') data.isLive = false;
    const result = waitForLiveContent(watch, { id, timeoutMs: 1200 });
    const rejection = expect(result).rejects.toThrow(
      condition === 'ad pod' ? 'native pre-roll' : 'waiting for sustained live media',
    );
    tick(condition === 'stalled' ? 0 : 4.9);
    await vi.advanceTimersByTimeAsync(1200);
    await rejection;
  },
);

it('accepts a low-latency stream after the contiguous buffered range grows', async () => {
  const { watch, tick, setEnd } = livePlayer();
  setEnd(5);
  const result = waitForLiveContent(watch, { id, timeoutMs: 1000 });
  tick(0.4);
  setEnd(6);
  tick(0.8);
  expect(await result).toMatchObject({ sawAd: false });
});

it('binds progress to the replacement video after a native ad player is removed', async () => {
  const ad = livePlayer(true);
  const content = livePlayer();
  const result = waitForLiveContent(ad.watch, { id, timeoutMs: 1000 });
  ad.player.replaceWith(content.player);
  await new Promise<void>((r) => setTimeout(r, 0));
  ad.tick(5);
  content.tick(0.35);
  const verified = await result;
  expect(verified.video).toBe(content.video);
  expect(verified.sawAd).toBe(true);
});
