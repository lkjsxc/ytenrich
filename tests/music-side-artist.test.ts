import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { createMusicLive } from '../src/youtube/music-live.ts';
import { musicTrack } from '../src/youtube/music-record.ts';

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

it('an artist without a page is recorded, not the album linked after it', () => {
  document.body.innerHTML = readFileSync('tests/fixtures/music-player.html', 'utf8');
  const byline = document.querySelector('.byline')!;
  byline.innerHTML =
    '<span>架空の歌手</span><span> • </span><a href="browse/MPREb_x">夜の海</a><span> • </span><span>2024</span>';
  expect(musicTrack()?.channel).toBe('架空の歌手');
  byline.innerHTML =
    '<a href="channel/UCa">歌手A</a><span> & </span><a href="channel/UCb">歌手B</a><span> • </span><a href="browse/MPREb_x">夜の海</a>';
  expect(musicTrack()?.channel).toBe('歌手A');
});

it('Related, or Up next, opened soon after Lyrics selects its own tab in the app', async () => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  document.body.innerHTML = `<ytmusic-player-page><div id="side-panel">
    <tp-yt-paper-tabs>${'<tp-yt-paper-tab></tp-yt-paper-tab>'.repeat(4)}</tp-yt-paper-tabs>
    <ytmusic-tab-renderer ytenrich-slot="side" ytenrich-slot-inactive></ytmusic-tab-renderer>
  </div></ytmusic-player-page>`;
  const side = document.querySelector('ytmusic-tab-renderer')!;
  const tabs = [...document.querySelectorAll('tp-yt-paper-tab')];
  const select = (tab: Element): void => {
    for (const t of tabs) {
      t.classList.toggle('iron-selected', t === tab);
      t.setAttribute('aria-selected', String(t === tab));
    }
  };
  for (const t of tabs) t.addEventListener('click', () => select(t));
  select(tabs[0]!);
  const selected = (): number => tabs.findIndex((t) => t.classList.contains('iron-selected'));
  /** A tab of the tile comes to the front (`wm/projector.ts`); then `ms` pass. */
  const show = async (part: string, ms: number): Promise<void> => {
    if (part) side.setAttribute('ytenrich-part', part);
    side.toggleAttribute('ytenrich-slot-inactive', !part);
    await vi.advanceTimersByTimeAsync(ms);
  };
  const stop = createMusicLive(() => () => {});
  await vi.advanceTimersByTimeAsync(5000);
  await show('lyrics', 500);
  expect(selected()).toBe(1);
  await show('related', 5000);
  expect(selected()).toBe(3);
  await show('lyrics', 500);
  await show('', 5000);
  expect(selected()).toBe(0);
  stop();
});
