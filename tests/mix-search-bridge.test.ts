import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '../src/youtube/bridge-selection.ts';

const expanded = vi.fn();
let video: HTMLVideoElement;
let mixManager: HTMLElement;
let contentId: string;

function moveTo(id: string, list: string): void {
  mixManager.dispatchEvent(
    new CustomEvent('yt-navigate', {
      bubbles: true,
      detail: { endpoint: { watchEndpoint: { videoId: id, playlistId: list } } },
    }),
  );
  contentId = id;
  video.dispatchEvent(new Event('loadedmetadata'));
  vi.runAllTimers();
}

beforeEach(() => {
  vi.useFakeTimers();
  expanded.mockClear();
  document.documentElement.setAttribute('ytenrich-wm', '');
  document.documentElement.setAttribute('ytenrich-session', '');
  history.replaceState(null, '', '/results?search_query=music');
  contentId = 'original123';

  const watch = document.createElement('ytd-watch-flexy');
  watch.setAttribute('video-id', contentId);
  const panel = Object.assign(document.createElement('ytd-playlist-panel-renderer'), {
    id: 'playlist',
    data: { playlistId: 'RDoriginal123' },
  });
  mixManager = document.createElement('yt-playlist-manager');
  watch.append(panel, mixManager);

  const mini = document.createElement('ytd-miniplayer');
  const player = Object.assign(document.createElement('div'), {
    id: 'movie_player',
    getVideoData: () => ({ video_id: contentId }),
  });
  video = document.createElement('video');
  const expand = document.createElement('button');
  expand.className = 'ytp-miniplayer-expand-watch-page-button';
  expand.addEventListener('click', expanded);
  player.append(video, expand);
  mini.append(player);
  document.body.replaceChildren(watch, mini);
});

afterEach(() => {
  history.replaceState(null, '', '/');
  document.dispatchEvent(new Event('yt-navigate-finish'));
  document.documentElement.removeAttribute('ytenrich-wm');
  document.documentElement.removeAttribute('ytenrich-session');
  document.body.replaceChildren();
  vi.useRealTimers();
});

it('keeps search results and the native miniplayer while the same Mix advances', () => {
  moveTo('selected123', 'RDoriginal123');
  moveTo('another123', 'RDoriginal123');
  expect(expanded).not.toHaveBeenCalled();
  expect(video.closest('ytd-miniplayer')).not.toBeNull();
  expect(location.pathname).toBe('/results');

  contentId = 'picked123';
  video.dispatchEvent(new Event('loadedmetadata'));
  vi.runAllTimers();
  expect(expanded).toHaveBeenCalledOnce();
});

it.each([
  ['/results?search_query=music', 'RDdifferent123'],
  ['/', 'RDoriginal123'],
])('keeps the normal handoff on %s with list %s', (path, list) => {
  history.replaceState(null, '', path);
  moveTo('selected123', list);
  expect(expanded).toHaveBeenCalledOnce();
});
