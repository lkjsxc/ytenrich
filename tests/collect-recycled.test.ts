import { expect, it, vi } from 'vitest';
import { collect } from '../src/content/features/collect.ts';
import { createRuntime } from '../src/content/runtime.ts';
import type { Impression } from '../src/shared/types.ts';

// YouTube reuses a tile's element for another video: what the tile shows then belongs to that one alone.
const channelId = (c: string): string => `UC${c.repeat(22)}`;
const text = 'ytContentMetadataViewModelMetadataText';
const row = (...texts: string[]): string =>
  `<div class="ytContentMetadataViewModelMetadataRow">${texts.map((t) => `<span class="${text}">${t}</span>`).join('')}</div>`;
function show(el: Element, id: string, name: string, age: string, views: string, c: string): void {
  el.innerHTML = `<a href="/watch?v=${id}"></a><h3 title="Video ${id}"></h3>
    <a href="/channel/${channelId(c)}"></a>${row(name)}${row(views, age)}`;
  const avatar = document.createElement('img');
  avatar.src = `https://yt3.ggpht.com/${c}`;
  el.append(avatar);
}

it('offers a video without the details of the one that took over its tile', async () => {
  history.replaceState(null, '', '/watch?v=watchedvid1');
  const offers: Impression[] = [];
  vi.stubGlobal('chrome', {
    runtime: {
      sendMessage: async (m: { type: string; req: { items: Impression[] } }) => {
        if (m.type === 'offer') offers.push(...m.req.items);
        return { ok: { want: false } };
      },
    },
    storage: {
      local: { get: async () => ({}) },
      onChanged: { addListener: () => {}, removeListener: () => {} },
    },
  });
  const el = document.createElement('yt-lockup-view-model');
  const rt = createRuntime();
  const dispose = collect.start(rt);
  show(el, 'firstvideo1', 'Alpha', '3 years ago', '12K views', 'a');
  document.body.append(el);
  await vi.waitFor(() => expect(rt.scanner.pageItems().has('firstvideo1')).toBe(true));
  show(el, 'othervideo2', 'Beta', '2 days ago', '900 views', 'b');
  await vi.waitFor(() => expect(rt.scanner.pageItems().has('othervideo2')).toBe(true));
  window.dispatchEvent(new Event('pagehide'));

  const [first, other] = offers;
  expect(first).toMatchObject({ id: 'firstvideo1', channel: 'Alpha' });
  for (const late of ['age', 'views', 'icon', 'channelId']) expect(first).not.toHaveProperty(late);
  expect(other).toMatchObject({
    id: 'othervideo2',
    channel: 'Beta',
    age: '2 days ago',
    views: '900 views',
    channelId: channelId('b'),
  });
  dispose();
  rt.dispose();
  el.remove();
  vi.unstubAllGlobals();
});
