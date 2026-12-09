// Recommended: what YouTube showed you and you have not opened, ordered by your own record (`shared/recommend.ts`).
// Every tab has its own settings (the filter button, `reco-spec.ts`): kind, channel (all, or this page's), order, grouping; and a
// search box over titles and channel names.

import { h, replaceChildren } from '../shared/h.ts';
import { filterIcon } from '../shared/icons.ts';
import { onStatsChanged } from '../shared/protocol.ts';
import type { RecoPage, RecoQuery } from '../shared/types.ts';
import { loadViewState, saveViewState } from '../shared/view-state.ts';
import { autoMore, grow, type Keyed, keyed } from './more.ts';
import { channelHead, images, videoCard } from './reco-card.ts';
import { emptyNote } from './reco-empty.ts';
import { recoNotes } from './reco-notes.ts';
import { recoPanel } from './reco-panel.ts';
import { parseSpec, type RecoSpec, specTitle, toQuery } from './reco-spec.ts';
import type { ViewEnv } from './registry.ts';

const STEP = 40;
const SETTLE_MS = 3000; // after a navigation the list still takes in what arrives (the opened video, new offers)
const SEARCH_MS = 250; // typing settles before the list is asked again

/** As a part of Home: no welcome card (`notes: false`), and `start` when empty with no search typed. */
export type RecoParts = { readonly notes?: boolean; readonly start?: () => HTMLElement };

export function mountRecommended(
  el: HTMLElement,
  env: ViewEnv,
  initial: RecoSpec,
  parts: RecoParts = {},
) {
  const { notes = true, start } = parts;
  let spec = initial;
  let open = false; // the filter panel
  let text = ''; // the search box, for this tab while it is open
  let typing: ReturnType<typeof setTimeout> | undefined;
  let more = false; // the next request is the list's next page: the ranking on screen goes on
  let limit = STEP;
  let token = 0;
  let sig = '';
  let visible = false;
  let dirty = false;
  let settleUntil = 0;
  const toggle = h('button', {
    class: 'rtoggle',
    title: 'What this tab shows',
    onclick: () => ((open = !open), paintHead()),
  });
  const search = h('input', {
    type: 'search',
    placeholder: 'Search titles and channels',
    'aria-label': 'Search this list',
    oninput: () => {
      clearTimeout(typing);
      typing = setTimeout(() => {
        text = search.value;
        limit = STEP;
        refresh();
      }, SEARCH_MS);
    },
  });
  const extra = h('div');
  const cards = h('div');
  const foot = h('div');
  const query = (): RecoQuery | null => toQuery(spec, env.channel?.get() ?? '', text);

  const paintHead = (): void => {
    toggle.className = open ? 'rtoggle on' : 'rtoggle';
    toggle.replaceChildren(filterIcon());
    toggle.setAttribute('aria-expanded', String(open));
    replaceChildren(
      extra,
      open ? recoPanel(spec, initial, setSpec) : null,
      notes ? recoNotes(env.settings.get()) : null,
    );
  };
  function setSpec(next: RecoSpec, save = true): void {
    spec = next;
    limit = STEP;
    if (save) saveViewState(env.instance, { spec, title: specTitle(spec) });
    env.setTitle?.(specTitle(spec));
    paintHead();
    refresh();
  }

  const paint = (page: RecoPage, q: RecoQuery): void => {
    const meta = env.settings.get().recoMeta;
    const img = images(env);
    const stats = new Map(page.channels.map((c) => [c.name, c])); // bound: the channels of one page
    cards.className = img ? 'rgrid' : 'rgrid text';
    cards.hidden = !page.rows.length;
    const bare = q.group || Boolean(q.channel);
    const items: Keyed[] = [];
    let channel = '';
    for (const v of page.rows) {
      if (q.group && v.channel !== channel) {
        const c = stats.get(v.channel);
        items.push([
          `ch${meta}${img}${v.channel}${c?.icon}${c?.opened}${c?.seen}`,
          () => channelHead(v.channel, c, env),
        ]);
      }
      channel = v.channel;
      const key = `${bare}${meta}${img}${v.id}${v.seen}${v.opened}${v.title}${v.published}`;
      items.push([key, () => videoCard(v, env, bare)]);
    }
    keyed(cards, items);
    replaceChildren(
      foot,
      page.rows.length ? null : emptyNote(env, q, start),
      autoMore(page.more, limit, () => {
        limit = grow(limit, STEP);
        more = true;
        refresh();
      }),
    );
  };

  function refresh(): void {
    dirty = false;
    const my = ++token;
    const q = query();
    const next = more;
    more = false;
    if (!q) {
      sig = '';
      keyed(cards, []);
      cards.hidden = true;
      replaceChildren(foot, emptyNote(env, q, start));
      return;
    }
    env.call('recommend', { query: q, limit, more: next }).then(
      (page) => {
        const shown = JSON.stringify([q, page, images(env), env.settings.get().recoMeta]);
        if (my !== token || shown === sig) return;
        sig = shown;
        paint(page, q);
      },
      (e: unknown) => foot.replaceChildren(h('p', { class: 'error' }, String(e))),
    );
  }

  // One list per page view: every navigation reloads it from the top. After it settles the order holds while it
  // is on screen (it shifts as recommendations arrive) and catches up when it is shown again.
  const io = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    if (visible && dirty) refresh();
  });
  io.observe(el);
  const offPage = env.page?.subscribe(() => {
    settleUntil = Date.now() + SETTLE_MS;
    limit = STEP;
    el.closest('.body')?.scrollTo({ top: 0 });
    refresh();
  });
  const offChannel = env.channel?.subscribe(() => {
    if (spec.scope === 'page') refresh();
  });
  const offStats = onStatsChanged(() => {
    if (visible && cards.childElementCount && Date.now() > settleUntil) dirty = true;
    else refresh();
  });
  const offSettings = env.settings.subscribe(() => {
    paintHead();
    refresh();
  });
  el.replaceChildren(h('div', { class: 'rbar' }, toggle, search), extra, cards, foot);
  paintHead();
  refresh();
  void loadViewState<{ spec: unknown; title: string }>(env.instance).then((state) => {
    if (token < 0) return;
    const stored = parseSpec(state.spec, initial);
    if (state.title !== specTitle(stored))
      saveViewState(env.instance, { spec: stored, title: specTitle(stored) });
    if (JSON.stringify(stored) !== JSON.stringify(spec)) setSpec(stored, false);
    else env.setTitle?.(specTitle(stored));
  });
  return () => {
    io.disconnect();
    offStats();
    offPage?.();
    offChannel?.();
    offSettings();
    clearTimeout(typing);
    token = -1;
  };
}
