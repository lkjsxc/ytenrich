// Watch next: the grid a finished video leaves in its player. `content/features/ended.ts` owns its lifetime.
import { h } from '../shared/h.ts';
import { closeIcon, replayIcon } from '../shared/icons.ts';
import type { VideoStat } from '../shared/types.ts';
import { type Fit, fitGrid } from './ended-fit.ts';
import { thumbUrl, videoUrl } from './open.ts';

type Options = {
  /** Thumbnails, by the user's setting and the build (`views/reco-card.ts` `images`). */
  images: boolean;
  onPick(event: MouseEvent, item: VideoStat): void;
  /** The end of the grid is near: the next page (`add`). */
  onMore(): void;
  onReplay(): void;
  onClose(): void;
};

const IMG = {
  crossorigin: 'anonymous',
  referrerpolicy: 'no-referrer',
  alt: '',
  draggable: 'false',
};

/** 3:07, 1:02:45. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const pad = (n: number): string => String(n).padStart(2, '0');
  const m = Math.floor(s / 60) % 60;
  return s >= 3600 ? `${Math.floor(s / 3600)}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** Arrow keys walk the grid; the list ends stop them. Undefined: not a grid key, or nowhere to go. */
export function gridStep(key: string, at: number, count: number, cols: number): number | undefined {
  const to =
    key === 'ArrowRight'
      ? at + 1
      : key === 'ArrowLeft'
        ? at - 1
        : key === 'ArrowDown'
          ? at < 0
            ? 0
            : Math.min(at + cols, count - 1)
          : key === 'ArrowUp'
            ? at - cols
            : key === 'Home'
              ? 0
              : key === 'End'
                ? count - 1
                : undefined;
  return to === undefined || to < 0 || to >= count || to === at ? undefined : to;
}

export function createEndedView({ images, onPick, onMore, onReplay, onClose }: Options) {
  let fit: Fit | undefined;
  let count = 0;
  let more = true; // the list goes on past the cards it has
  const heading = h('h2', { tabindex: -1 }, 'Watch next');
  const list = h('ul', { 'data-ended-list': '' });
  const status = h('p', { role: 'status' }, 'Finding videos…');
  const cards = (): HTMLElement[] => [...list.querySelectorAll<HTMLElement>('[data-ended-card]')];

  const card = (item: VideoStat): HTMLElement => {
    const time = item.duration ? clock(item.duration) : '';
    return h(
      'li',
      null,
      h(
        'a',
        {
          href: videoUrl(item),
          title: item.title,
          'data-ended-card': '',
          'data-duration': item.duration,
          onclick: (e) => onPick(e as MouseEvent, item),
        },
        images
          ? h(
              'span',
              { 'data-ended-thumb': '' },
              h('img', {
                ...IMG,
                loading: count ? 'lazy' : 'eager',
                src: thumbUrl(item, 'mqdefault'),
              }),
              time ? h('time', null, time) : null,
            )
          : null,
        h('b', null, item.title || item.id),
        h(
          'span',
          null,
          [item.channel, images ? '' : time, item.opened ? 'opened' : '']
            .filter(Boolean)
            .join(' · '),
        ),
      ),
    );
  };

  const layout = (): void => {
    if (!count || !list.clientWidth) return;
    // While it goes on, the grid is that of a long list: the columns stay as pages arrive.
    fit = fitGrid(list.clientWidth, list.clientHeight, more ? Infinity : count, images);
    list.style.setProperty('--cols', String(fit.cols));
    list.style.setProperty('--row', `${fit.row}px`);
    list.style.setProperty('--gap', `${fit.gap}px`);
  };
  // The end of the grid: asks for the next page while it is still two screens away, once per page.
  const tail = h('li', { 'data-ended-tail': '' }, 'Loading more…');
  const near = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      near.disconnect();
      onMore();
    },
    { root: list, rootMargin: '0px 0px 200% 0px' },
  );
  const resize = new ResizeObserver(layout);
  resize.observe(list);

  const onKey = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const all = cards();
    const to = gridStep(e.key, all.indexOf(e.target as HTMLElement), all.length, fit?.cols ?? 1);
    if (to === undefined) return;
    // The player's own arrow keys would seek the finished video and close this.
    e.preventDefault();
    e.stopPropagation();
    all[to]?.focus();
  };

  const el = h(
    'section',
    {
      'aria-label': 'Watch next',
      'ytenrich-ended': '',
      'data-ended-text': !images,
      onclick: (e) => e.stopPropagation(),
      ondblclick: (e) => e.stopPropagation(),
      onkeydown: (e) => onKey(e as KeyboardEvent),
    },
    h(
      'header',
      null,
      heading,
      h('button', { type: 'button', onclick: onReplay }, replayIcon(), h('span', null, 'Replay')),
      h(
        'button',
        {
          type: 'button',
          'aria-label': 'Close',
          title: 'Close: YouTube’s own end screen (Esc)',
          onclick: onClose,
        },
        closeIcon(),
      ),
    ),
    status,
    list,
  );
  return {
    el,
    focus: () => heading.focus({ preventScroll: true }),
    /** The next page of videos, after those on screen; `goesOn` false: there is nothing after them. */
    add(rows: readonly VideoStat[], goesOn: boolean) {
      const first = !count;
      // Focus waiting on the heading moves to the first video, so Enter plays the top pick.
      const lead = first && el.contains(document.activeElement);
      status.remove();
      const next = rows.map(card);
      count += rows.length;
      more = goesOn;
      if (!goesOn) tail.textContent = 'That is every video on record for now.';
      list.append(...next, tail);
      if (first || !goesOn) layout();
      if (goesOn) near.observe(tail);
      if (lead) cards()[0]?.focus({ preventScroll: true });
    },
    dispose() {
      near.disconnect();
      resize.disconnect();
    },
  };
}
