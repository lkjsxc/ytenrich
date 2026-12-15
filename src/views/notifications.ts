// Notifications: the bell's list in a tile, its unread count on the tab. YouTube's menu is read when the tab comes
// into view (opening it is what marks them seen, as YouTube's own bell does) and again from Refresh.
import { h } from '../shared/h.ts';
import {
  type Notice,
  openNotice,
  readNotifications,
  watchUnread,
} from '../youtube/notifications.ts';
import { images } from './reco-card.ts';
import type { ViewEnv } from './registry.ts';

const IMG = { crossorigin: 'anonymous', referrerpolicy: 'no-referrer', loading: 'lazy', alt: '' };
const STALE_MS = 120_000;

/** One list for every Notifications tab of the page, read at `at` ('null' list: no bell, signed out). */
let shared: { list: Notice[] | null; at: number; count: string } | undefined;
let reading: Promise<void> | undefined;

/** The video's picture: YouTube's own if loaded, else the one its link's id names. */
export function noticeThumb(n: Pick<Notice, 'thumb' | 'href'>): string {
  if (n.thumb) return n.thumb;
  const id = /[?&]v=([\w-]{11})/.exec(n.href)?.[1];
  return id ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : '';
}

function row(n: Notice, env: ViewEnv): HTMLElement {
  const thumb = images(env) ? noticeThumb(n) : '';
  return h(
    'a',
    {
      class: n.unread ? 'ccard ncard unread' : 'ccard ncard',
      href: n.href || undefined,
      title: n.text,
      onclick: (e) => {
        const m = e as MouseEvent;
        if (m.button !== 0 || m.ctrlKey || m.metaKey || m.shiftKey || m.altKey) return;
        e.preventDefault();
        openNotice(n);
      },
    },
    thumb ? h('div', { class: 'cthumb' }, h('img', { ...IMG, src: thumb })) : null,
    h('div', { class: 'ctext' }, h('b', null, n.text), h('span', { class: 'muted' }, n.time)),
  );
}

export function mountNotifications(el: HTMLElement, env: ViewEnv): () => void {
  const list = h('div', { class: 'cont' });
  const note = h('p', { class: 'muted' });
  const refresh = h(
    'button',
    { type: 'button', class: 'chip', onclick: () => void load() },
    'Refresh',
  );
  let count = '';
  let disposed = false;
  let visible = false;
  const paint = (): void => {
    const s = shared;
    refresh.hidden = s?.list === null; // signed out: nothing to read
    list.replaceChildren(...(s?.list ?? []).map((n) => row(n, env)));
    note.textContent = reading
      ? 'Reading YouTube’s notifications…'
      : !s
        ? ''
        : s.list === null
          ? 'Sign in to YouTube (top right) to see your notifications here.'
          : s.list.length
            ? ''
            : 'No notifications.';
  };
  const load = async (): Promise<void> => {
    if (!reading)
      reading = readNotifications().then((found) => {
        shared = { list: found, at: Date.now(), count };
        reading = undefined;
      });
    paint();
    await reading;
    if (!disposed) paint();
  };
  const stale = (): boolean =>
    !shared || Date.now() - shared.at > STALE_MS || (count !== '' && count !== shared.count);
  const maybeLoad = (): void => {
    if (visible && !disposed && document.visibilityState === 'visible' && stale()) void load();
  };
  const seen = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    maybeLoad();
  });
  seen.observe(el);
  const offUnread = watchUnread((c) => {
    count = c;
    env.setTitle?.(c ? `Notifications ${c}` : 'Notifications');
    maybeLoad();
  });
  const offSettings = env.settings.subscribe(paint);
  document.addEventListener('visibilitychange', maybeLoad);
  el.replaceChildren(h('div', { class: 'nhead' }, refresh), note, list);
  paint();
  return () => {
    disposed = true;
    seen.disconnect();
    offUnread();
    offSettings();
    document.removeEventListener('visibilitychange', maybeLoad);
  };
}
