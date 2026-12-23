import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { pickFromMiniplayer } from '../src/youtube/bridge-selection.ts';

const router = vi.fn();
const closed = vi.fn();
let player: HTMLElement;
let watch: HTMLElement;
const pick = (from: Element, id: string): CustomEvent => {
  const e = new CustomEvent('yt-navigate', {
    bubbles: true,
    detail: { endpoint: { watchEndpoint: { videoId: id } } },
  });
  from.dispatchEvent(e);
  return e;
};
const settle = (): Promise<void> => new Promise((r) => setTimeout(r));

beforeEach(() => {
  router.mockClear();
  closed.mockClear();
  document.documentElement.setAttribute('ytenrich-wm', '');
  document.documentElement.setAttribute('ytenrich-session', '');
  const app = Object.assign(document.createElement('ytd-app'), { onYtNavigate: router });
  watch = document.createElement('ytd-watch-flexy');
  const mini = document.createElement('ytd-miniplayer');
  player = Object.assign(document.createElement('div'), {
    id: 'movie_player',
    getVideoData: () => ({ video_id: 'playing1234' }),
  });
  const close = document.createElement('button');
  close.className = 'ytp-miniplayer-close-button';
  close.addEventListener('click', closed);
  player.append(close);
  mini.append(player);
  app.append(watch, mini, document.createElement('ytd-thumbnail'));
  document.body.replaceChildren(app);
});
afterEach(() => {
  watch.append(player);
  document.documentElement.removeAttribute('ytenrich-wm');
  document.documentElement.removeAttribute('ytenrich-session');
});

it('asks the router for a picked video only once YouTube has closed its miniplayer', async () => {
  const seen = vi.fn();
  document.addEventListener('yt-navigate', seen, { once: true });
  const e = pick(document.querySelector('ytd-thumbnail')!, 'picked12345');
  expect(closed).toHaveBeenCalledTimes(1);
  expect(seen).not.toHaveBeenCalled(); // YouTube would load it into the miniplayer
  await settle();
  expect(router).not.toHaveBeenCalled();
  watch.append(player);
  await settle();
  expect(router).toHaveBeenCalledTimes(1);
  expect(router).toHaveBeenCalledWith({ detail: e.detail });
  document.removeEventListener('yt-navigate', seen);
});

it('opens only the last of two quick picks', async () => {
  pick(document.querySelector('ytd-thumbnail')!, 'picked12345');
  expect(pickFromMiniplayer('second12345', 'second')).toBe(true);
  watch.append(player);
  await settle();
  expect(router).toHaveBeenCalledTimes(1);
  expect(router).toHaveBeenCalledWith({ detail: 'second' });
});

it('leaves the kept video itself, the playlist’s next video and an untiled page to YouTube', () => {
  expect(pickFromMiniplayer('playing1234', {})).toBe(false);
  const manager = document.createElement('yt-playlist-manager');
  document.querySelector('ytd-app')!.append(manager);
  pick(manager, 'picked12345');
  document.documentElement.removeAttribute('ytenrich-wm');
  expect(pickFromMiniplayer('picked12345', {})).toBe(false);
  expect(closed).not.toHaveBeenCalled();
});
