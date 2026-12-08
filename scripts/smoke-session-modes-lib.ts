// Additional live-mode assertions, independent of Page's route-specific smoke selectors.
import assert from 'node:assert/strict';
import type { ElementHandle, Page } from 'playwright';
import { rect } from './smoke-lib.ts';
import { assertFullscreenAllocation } from './smoke-session-fullscreen.ts';
import { readyVideo } from './smoke-session-lib.ts';
import { playerState } from './smoke-session-live.ts';
import { observeMedia } from './smoke-session-media.ts';

export async function progress(video: ElementHandle<HTMLVideoElement>): Promise<void> {
  await video.evaluate(
    (v) =>
      new Promise<void>((resolve, reject) => {
        let source = v.currentSrc;
        let from = v.currentTime;
        const finish = (error?: Error): void => {
          clearTimeout(timer);
          v.removeEventListener('timeupdate', tick);
          error ? reject(error) : resolve();
        };
        const tick = (): void => {
          if (source !== v.currentSrc) {
            source = v.currentSrc;
            from = v.currentTime;
          }
          if (!v.paused && !v.seeking && v.currentTime > from + 0.2) finish();
        };
        const timer = setTimeout(
          () => finish(new Error('No media progress in 12 seconds')),
          12_000,
        );
        v.addEventListener('timeupdate', tick);
      }),
  );
}

export async function createModeProof(
  page: Page,
  live?: { id: string; video: ElementHandle<HTMLVideoElement> },
) {
  const video = live?.video ?? (await readyVideo(page));
  const origin = await page.evaluate(() => performance.timeOrigin);
  const rectangle = await rect(page, '[ytenrich-slot=player]');
  assert(rectangle);
  const observed = await video.evaluateHandle(observeMedia);
  const sample = () =>
    observed.evaluate(({ video: v, snapshot }) => {
      const r = v.getBoundingClientRect();
      const allocation = v.closest('#movie_player')?.getBoundingClientRect();
      return {
        time: v.currentTime,
        source: v.currentSrc,
        ...snapshot(),
        visible:
          v.isConnected && v.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
        decoded: v.videoWidth > 0 && v.videoHeight > 0,
        same: v === document.querySelector('#movie_player video'),
        playing: [...document.querySelectorAll('video')].filter((v) => !v.paused && !v.ended)
          .length,
        inViewport:
          r.width > 0 &&
          r.height > 0 &&
          r.bottom > 0 &&
          r.right > 0 &&
          r.left < innerWidth &&
          r.top < innerHeight,
        fullscreenContains: Boolean(document.fullscreenElement?.contains(v)),
        allocation: allocation
          ? [allocation.x, allocation.y, allocation.width, allocation.height]
          : [],
        viewport: [innerWidth, innerHeight],
        geometry: [r.x, r.y, r.width, r.height],
      };
    });
  let previous = await sample();
  if (live) {
    assert(previous.same && !previous.ad, 'The verified live video starts the fullscreen proof');
    const state = await page.evaluate(playerState);
    assert(
      state.live && state.id === live.id && !state.ad,
      'The pinned live content is still loaded',
    );
  }
  return {
    video,
    async check(label: string, fullscreen = false) {
      await page.mouse.move(0, 0);
      await progress(video);
      const now = await sample();
      assert.equal(await page.evaluate(() => performance.timeOrigin), origin, label);
      assert(
        now.same && now.visible && now.decoded && now.inViewport,
        'The original media is connected, visible, decoded and inside the viewport',
      );
      assert.equal(now.playing, 1, 'Exactly one video plays');
      const adTransition = now.adPhases > previous.adPhases || now.adChanges > previous.adChanges;
      const transition = now.source !== previous.source || now.ad !== previous.ad || adTransition;
      if (transition)
        assert(
          adTransition || ((previous.ad || now.ad) && now.counts.ended > previous.counts.ended),
          'Only an observed ad phase change or ended ad permits a source reset',
        );
      else {
        // The position claim is about the content. YouTube may restart one ad in place (same source, no event)
        // after its ad media fails (measured 2026-12-08: pod 1 of 2 went 3.8 s -> 0.6 s after 403s).
        if (!(previous.ad && now.ad))
          assert(now.time > previous.time, 'The retained position advances');
        for (const event of ['pause', 'emptied', 'seeking'] as const)
          assert.equal(now.counts[event], previous.counts[event], `No ${event} across ${label}`);
      }
      if (fullscreen) {
        assert(now.fullscreenContains, 'The fullscreen element contains the video');
        assertFullscreenAllocation(now.geometry, now.allocation, now.viewport);
        assert.equal(
          await page.locator('[ytenrich-slot]').count(),
          0,
          'Fullscreen releases projection',
        );
        assert.equal(await page.locator('ytenrich-root').count(), 0, 'Fullscreen releases the WM');
      } else {
        assert.equal(await rect(page, '[ytenrich-slot=player]'), rectangle, label);
        assert.equal(await rect(page, 'shadow:.body[data-view=player]'), rectangle, label);
      }
      previous = now;
      return {
        label,
        url: page.url(),
        time: now.time,
        ad: now.ad,
        transition,
        rectangle,
        fullscreen,
        geometry: now.geometry,
        nativeAllocation: now.allocation,
        events: now.counts,
        adPhases: now.adPhases,
        adChanges: now.adChanges,
        adPod: now.adPod,
      };
    },
    async dispose() {
      await observed.evaluate((state) => state.dispose());
      await observed.dispose();
      await video.dispose();
    },
  };
}
