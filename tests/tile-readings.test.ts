import { afterEach, expect, it, vi } from 'vitest';
import { stats } from '../src/content/features/stats.ts';
import { createRuntime } from '../src/content/runtime.ts';
import type { Impression } from '../src/shared/types.ts';
import { viewsOf } from '../src/youtube/extract.ts';

const text = 'ytContentMetadataViewModelMetadataText';
const row = (...texts: string[]): string =>
  `<div class="ytContentMetadataViewModelMetadataRow">${texts.map((t) => `<span class="${text}">${t}</span>`).join('')}</div>`;
const tile = (id: string, channel: string, views: string): string =>
  `<a href="/watch?v=${id}"></a><h3 title="Video ${id}"></h3>${row(channel)}${row(views, '2 days ago')}`;

/** As browsers do: one entry when a target is first observed, none while it stays in view. */
class InView {
  private readonly targets = new Set<Element>();
  constructor(private readonly cb: (entries: unknown[]) => void) {}
  observe(target: Element): void {
    if (this.targets.has(target)) return;
    this.targets.add(target);
    queueMicrotask(() => this.targets.has(target) && this.cb([{ target, isIntersecting: true }]));
  }
  unobserve(target: Element): void {
    this.targets.delete(target);
  }
  disconnect(): void {
    this.targets.clear();
  }
}
afterEach(() => vi.unstubAllGlobals());

it('records the video a reused tile shows while the tile stays in view', async () => {
  history.replaceState(null, '', '/watch?v=watchedvid1');
  const seen: Impression[] = [];
  vi.stubGlobal('IntersectionObserver', InView);
  vi.stubGlobal('chrome', {
    runtime: {
      sendMessage: async (m: { type: string; req: { items: Impression[] } }) => {
        if (m.type === 'record') seen.push(...m.req.items);
        return { ok: { suppressed: [] } };
      },
    },
    storage: {
      local: { get: async () => ({}) },
      onChanged: { addListener: () => {}, removeListener: () => {} },
    },
  });
  const el = document.createElement('yt-lockup-view-model');
  el.checkVisibility = () => true;
  const rt = createRuntime();
  const dispose = stats.start(rt);
  el.innerHTML = tile('firstvideo1', 'Alpha', '12K');
  document.body.append(el);
  await vi.waitFor(() => expect(rt.scanner.pageItems().has('firstvideo1')).toBe(true));
  await new Promise((r) => setTimeout(r));
  el.innerHTML = tile('othervideo2', 'Beta', '900');
  await vi.waitFor(() => expect(rt.scanner.pageItems().has('othervideo2')).toBe(true));
  await new Promise((r) => setTimeout(r));
  window.dispatchEvent(new Event('pagehide'));
  dispose();
  rt.dispose();
  el.remove();
  expect(seen.map((i) => i.id)).toEqual(['firstvideo1', 'othervideo2']);
});

it('reads the view count, never a channel name that looks like one', () => {
  const el = document.createElement('yt-lockup-view-model');
  for (const name of ['Game Reviews 101', '1234', '視聴覚室2']) {
    el.innerHTML = tile('firstvideo1', name, '135K');
    expect(viewsOf(el), name).toBe('135K views');
  }
  // A channel's own tab: the counter row is the only one.
  el.innerHTML = row('121K', '4mo ago');
  expect(viewsOf(el)).toBe('121K views');
});
