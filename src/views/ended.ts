import { h, replaceChildren } from '../shared/h.ts';
import type { VideoStat } from '../shared/types.ts';
import { videoUrl } from './open.ts';

type Actions = {
  onPick(event: MouseEvent, item: VideoStat): void;
  onReplay(): void;
  onClose(): void;
};

export function createEndedView({ onPick, onReplay, onClose }: Actions) {
  const heading = h('h2', { tabindex: -1 }, 'Watch next');
  const list = h('ul', { 'data-ended-list': '' });
  const status = h('p', { role: 'status' }, 'Finding videos…');
  const el = h(
    'section',
    { 'aria-label': 'Watch next', 'ytenrich-ended': '', onclick: (e) => e.stopPropagation() },
    heading,
    h('button', { type: 'button', onclick: onReplay }, 'Replay'),
    h('button', { type: 'button', onclick: onClose }, 'Close'),
    status,
    list,
  );
  return {
    el,
    focus: () => heading.focus({ preventScroll: true }),
    show(rows: readonly VideoStat[]) {
      status.hidden = true;
      replaceChildren(
        list,
        rows.map((item) =>
          h(
            'li',
            {},
            h(
              'a',
              {
                href: videoUrl(item),
                'data-ended-card': '',
                'data-duration': item.duration,
                onclick: (e) => onPick(e as MouseEvent, item),
              },
              item.title,
            ),
          ),
        ),
      );
    },
  };
}
