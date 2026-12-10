// Continue: the videos you left unfinished, the latest first and largest, each opening where you left it.
// A video closed before its end (the Player tab's ×, or leaving it with Keep playing off) waits in this tile. Text first, like every list.
import {
  clock,
  forget,
  loadUnfinished,
  onUnfinishedChanged,
  resumeUrl,
  saveUnfinished,
  type Unfinished,
} from '../shared/continue.ts';
import { h } from '../shared/h.ts';
import { closeIcon } from '../shared/icons.ts';
import { navigateWatch } from '../youtube/open.ts';
import { keyed } from './more.ts';
import { images } from './reco-card.ts';
import type { ViewEnv } from './registry.ts';

const IMG = { crossorigin: 'anonymous', referrerpolicy: 'no-referrer', loading: 'lazy', alt: '' };

/** "just now", "12 min ago", "3 h ago", "yesterday", "5 days ago", then the date. */
export function leftAgo(at: number, now = Date.now()): string {
  const m = Math.max(0, Math.round((now - at) / 60_000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 24 * 60) return `${Math.round(m / 60)} h ago`;
  const days = Math.round(m / 1440);
  if (days < 2) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  return new Date(at).toLocaleDateString('en-CA').replaceAll('-', '/');
}

const share = (u: Unfinished): number => Math.min(1, Math.max(0, u.t / u.duration));

/** The bar under a thumbnail (or under the text without one): how far it was watched. */
const progress = (u: Unfinished): HTMLElement =>
  h(
    'div',
    { class: 'cbar', role: 'progressbar', 'aria-valuenow': String(Math.round(share(u) * 100)) },
    h('i', { style: `width:${(share(u) * 100).toFixed(1)}%` }),
  );

function open(e: MouseEvent, u: Unfinished): void {
  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  if (!navigateWatch(resumeUrl(u))) location.assign(resumeUrl(u));
}

function card(u: Unfinished, env: ViewEnv, lead: boolean, drop: (id: string) => void): HTMLElement {
  const left = `${clock(u.duration - u.t)} left`;
  const remove = (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    drop(u.id);
  };
  return h(
    'a',
    {
      class: lead ? 'ccard lead' : 'ccard',
      href: resumeUrl(u),
      title: `${u.title}\nResume at ${clock(u.t)}`,
      onclick: (e) => open(e as MouseEvent, u),
    },
    images(env)
      ? h(
          'div',
          { class: 'cthumb' },
          h('img', {
            ...IMG,
            src: `https://i.ytimg.com/vi/${u.id}/${lead ? 'hq' : 'mq'}default.jpg`,
          }),
          h('span', { class: 'cat' }, `▶ ${clock(u.t)}`),
          progress(u),
        )
      : null,
    h(
      'div',
      { class: 'ctext' },
      h('b', null, u.title || u.id),
      h('span', { class: 'muted' }, [u.channel, leftAgo(u.at)].filter(Boolean).join(' · ')),
      h(
        'span',
        { class: 'muted ctime' },
        lead ? `${clock(u.t)} of ${clock(u.duration)} · ${left}` : left,
      ),
      images(env) ? null : progress(u),
      h('button', { class: 'cx', title: 'Remove from Continue', onclick: remove }, closeIcon()),
    ),
  );
}

export function mountContinue(el: HTMLElement, env: ViewEnv): () => void {
  const list = h('div', { class: 'cont' });
  const foot = h('div', { class: 'cfoot' });
  let items: Unfinished[] = [];
  let disposed = false;
  const drop = (id: string): void => {
    items = forget(items, id);
    paint();
    void saveUnfinished(items);
  };
  const paint = (): void => {
    const img = images(env);
    keyed(
      list,
      items.map((u, i) => [
        `${img}${i === 0}${JSON.stringify(u)}`,
        () => card(u, env, i === 0, drop),
      ]),
    );
    foot.replaceChildren(
      items.length
        ? ''
        : h(
            'p',
            { class: 'muted' },
            env.settings.get().statsEnabled
              ? 'Videos you leave unfinished wait here.'
              : 'Turn stats on in Settings to keep your place in unfinished videos.',
          ),
    );
  };
  void loadUnfinished().then((loaded) => {
    if (disposed) return;
    items = loaded;
    paint();
  });
  const offList = onUnfinishedChanged((next) => {
    items = next;
    paint();
  });
  const offSettings = env.settings.subscribe(paint);
  el.replaceChildren(list, foot);
  return () => {
    disposed = true;
    offList();
    offSettings();
  };
}
