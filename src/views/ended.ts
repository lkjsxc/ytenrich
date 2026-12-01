import { h, replaceChildren } from '../shared/h.ts';
import type { VideoStat } from '../shared/types.ts';
import { openVideo, thumbUrl, videoUrl } from './open.ts';

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds / 60) % 60;
  const s = Math.floor(seconds) % 60;
  const pad = (n: number): string => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function createEndedView(replay: () => void, close: () => void) {
  const heading = h('h2', { tabindex: -1 }, 'Watch next');
  const list = h('div', { 'data-ended-list': '' });
  const status = h('p', { role: 'status', 'data-ended-status': '' }, 'Finding videos…');
  const el = h(
    'section',
    {
      'aria-label': 'Watch next',
      'ytenrich-ended': '',
      onclick: (e) => e.stopPropagation(),
    },
    h(
      'header',
      {},
      heading,
      h('button', { type: 'button', onclick: replay }, 'Replay'),
      h('button', { type: 'button', onclick: close, 'aria-label': 'Close recommendations' }, '×'),
    ),
    status,
    list,
  );
  return {
    el,
    focus: () => heading.focus({ preventScroll: true }),
    show(rows: readonly VideoStat[], images: boolean) {
      status.hidden = true;
      el.toggleAttribute('data-ended-images', images);
      replaceChildren(
        list,
        rows.map((v) =>
          h(
            'a',
            {
              href: videoUrl(v),
              title: v.title,
              'data-ended-card': '',
              onclick: (e) => openVideo(e as MouseEvent, v, {}),
            },
            !__FIREFOX__ &&
              images &&
              h('img', {
                src: thumbUrl(v, 'mqdefault'),
                alt: '',
                loading: 'lazy',
                decoding: 'async',
                referrerpolicy: 'no-referrer',
                crossorigin: 'anonymous',
              }),
            h('strong', {}, v.title),
            h(
              'span',
              {},
              v.channel && h('span', {}, v.channel),
              v.duration && h('time', {}, formatDuration(v.duration)),
            ),
          ),
        ),
      );
    },
  };
}
