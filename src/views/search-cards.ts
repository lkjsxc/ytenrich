// The search page's For you list: the switch back to YouTube's order, channel results, then the results as the
// Recommended list's cards, with Shorts in one row of their own after the first two full rows of videos.
import { parseAge } from '../shared/age.ts';
import { h, replaceChildren } from '../shared/h.ts';
import type { SearchRank } from '../shared/search-rank.ts';
import { emptyStat } from '../shared/stats-rules.ts';
import type { VideoStat } from '../shared/types.ts';
import { type Keyed, keyed } from './more.ts';
import { images, videoCard } from './reco-card.ts';
import type { ViewEnv } from './registry.ts';
import { createSearchBar, type SearchBarActions } from './search-bar.ts';

export type SearchCard = {
  readonly key: string;
  readonly href: string;
  readonly rank: SearchRank;
  readonly line: { readonly age: string; readonly views: string };
  readonly now: number;
};
/** `anchor`: YouTube's own link while its results page is there (an in-app navigation). */
export type SearchChannelLink = {
  readonly name: string;
  readonly href: string;
  readonly anchor?: HTMLAnchorElement;
};
type Env = Pick<ViewEnv, 'call' | 'log' | 'settings' | 'scanner' | 'page' | 'instance'>;

const SHORTS_ROWS = 2; // Shorts sit where YouTube puts its first shelf, after whole rows so no gap opens before them
/** Mix ids are list ids; the card plays the video the native result links to. */
const videoOf = (href: string): string =>
  new URL(href, location.origin).searchParams.get('v') ?? '';

/** The record row the card draws: what the tile says now, over what the record knew before this search. */
export function cardStat(c: SearchCard): VideoStat {
  const { hit, row } = c.rank;
  const base = row ?? emptyStat(hit.id, c.now);
  const age = parseAge(c.line.age);
  return {
    ...base,
    ...hit,
    views: c.line.views || base.views,
    published: age ? c.now - age : base.published,
    video: hit.kind === 'mix' ? videoOf(c.href) : base.video,
  };
}

const card = (c: SearchCard, env: Env): HTMLElement => {
  const node = videoCard(cardStat(c), env as ViewEnv, false);
  if (c.rank.lowered)
    node
      .querySelector('.rtext > .muted')
      ?.append(
        h('span', { class: 'badge', title: 'Shown to you often, never opened' }, 'shown often'),
      );
  return node;
};

export type SearchView = {
  readonly el: HTMLElement;
  update(
    on: boolean,
    cards: readonly SearchCard[],
    channels: readonly SearchChannelLink[],
    query: string,
    filters: boolean,
  ): void;
  dispose(): void;
};

/** Columns the grid lays out now (auto-fill), so a split falls on a row's end. */
const columns = (grid: HTMLElement): number =>
  Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length);

/** `kept`: a search tab's last results, away from YouTube's page: both orders are cards, and no Filters. */
export function createSearchView(env: Env, act: SearchBarActions, kept = false): SearchView {
  const bar = createSearchBar(act, env, kept);
  const chans = h('div', { class: 'schans' });
  const grid = h('div', { class: 'rgrid' });
  const shortsHead = h('h3', { class: 'rchan' }, 'Shorts');
  const shorts = h('div', { class: 'rgrid sshorts' });
  // The Shorts row fades at its right edge while more of it lies past the edge.
  const edge = (): void => {
    shorts.classList.toggle(
      'more',
      shorts.classList.contains('sshorts') &&
        shorts.scrollLeft + shorts.clientWidth < shorts.scrollWidth - 2,
    );
  };
  shorts.addEventListener('scroll', edge, { passive: true });
  const rest = h('div', { class: 'rgrid' });
  const el = h(
    'div',
    { class: 'search' },
    bar.el,
    bar.state,
    chans,
    grid,
    shortsHead,
    shorts,
    rest,
  );
  let cols = 0;
  let last: Parameters<SearchView['update']> | null = null;
  // A wider or narrower tile changes the column count, so the split before Shorts moves with it.
  const sizes = new ResizeObserver(() => {
    edge();
    const n = columns(grid);
    if (n === cols || !last) return;
    cols = n;
    view.update(...last);
  });
  sizes.observe(grid);
  sizes.observe(shorts);

  const view: SearchView = {
    el,
    dispose: () => (sizes.disconnect(), bar.dispose()),
    update(on, cards, channels, query, filters) {
      last = [on, cards, channels, query, filters];
      bar.update(on, query, filters, !cards.length && !channels.length);
      for (const part of [chans, grid, shortsHead, shorts, rest]) part.hidden = !on && !kept;
      if (!on && !kept) return;
      const img = images(env as ViewEnv);
      const meta = env.settings.get().recoMeta;
      const keyOf = (c: SearchCard): string =>
        `${c.key}${img}${meta}${c.rank.lowered}${c.rank.opened}${c.line.age}${c.line.views}`;
      const item = (c: SearchCard): Keyed => [keyOf(c), () => card(c, env)];
      const videos = cards.filter((c) => c.rank.hit.kind !== 'short');
      const short = cards.filter((c) => c.rank.hit.kind === 'short');
      for (const g of [grid, rest]) g.className = img ? 'rgrid' : 'rgrid text';
      shorts.className = img ? 'rgrid sshorts' : 'rgrid text';
      cols = columns(grid);
      const split = short.length ? SHORTS_ROWS * cols : videos.length;
      keyed(grid, videos.slice(0, split).map(item));
      keyed(shorts, short.map(item));
      keyed(rest, videos.slice(split).map(item));
      shortsHead.hidden = shorts.hidden = !short.length;
      edge();
      replaceChildren(
        chans,
        ...channels.map((c) =>
          h(
            'a',
            {
              class: 'schan',
              href: c.href,
              title: `Open ${c.name}`,
              onclick: (e: Event) => {
                const m = e as MouseEvent;
                if (m.button || m.ctrlKey || m.metaKey || m.shiftKey || m.altKey) return;
                if (!c.anchor?.isConnected) return; // a kept result: the browser follows the link
                e.preventDefault();
                c.anchor.click(); // YouTube's own link: an in-app navigation
              },
            },
            h('span', { class: 'muted' }, 'Channel'),
            c.name,
          ),
        ),
      );
      chans.hidden = !channels.length;
    },
  };
  return view;
}
