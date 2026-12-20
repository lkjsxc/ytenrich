import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readNotifications } from '../src/youtube/notifications.ts';

// The bell as a signed-in youtube.com drew it (2026-12-20). Its menu as measured then: a spinner while the list loads,
// then an empty account's background promo. Rows are YouTube's shape as the reader expects it (that account had none).
const BELL = readFileSync('tests/fixtures/masthead-bell.html', 'utf8');
const ROW = (n: number, unread: boolean) =>
  `<ytd-notification-renderer${unread ? ' class="unread"' : ''}><a href="https://www.youtube.com/watch?v=abcdefghij${n}"><img src="https://yt3.ggpht.com/a${n}.jpg"><yt-formatted-string>Channel ${n} uploaded: A video ${n}</yt-formatted-string><div class="metadata">${n} hours ago</div><img src="https://i.ytimg.com/vi/abcdefghij${n}/hq.jpg"></a></ytd-notification-renderer>`;

const mount = (onOpen?: (menu: HTMLElement, spinner: HTMLElement) => void): void => {
  const doc = new DOMParser().parseFromString(
    `<ytd-masthead><div id="end"><div id="buttons">${BELL}</div></div></ytd-masthead><ytd-popup-container></ytd-popup-container>`,
    'text/html',
  );
  document.body.replaceChildren(
    ...[...doc.body.childNodes].map((n) => document.importNode(n, true)),
  );
  document
    .querySelector('ytd-notification-topbar-button-renderer button')
    ?.addEventListener('click', () => {
      if (!onOpen) return;
      const drop = document.createElement('tp-yt-iron-dropdown');
      const menu = document.createElement('ytd-multi-page-menu-renderer');
      const spinner = document.createElement('div');
      spinner.id = 'spinner';
      menu.append(spinner);
      drop.append(menu);
      document.querySelector('ytd-popup-container')?.append(drop);
      onOpen(menu, spinner);
    });
};
const fill = (menu: HTMLElement, html: string): void => {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  menu.append(...[...doc.body.childNodes].map((n) => document.importNode(n, true)));
};

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
  document.documentElement.removeAttribute('ytenrich-pop');
});

describe('reading the bell’s menu', () => {
  it('signed out (no bell): null', async () => {
    document.body.replaceChildren();
    expect(await readNotifications()).toBeNull();
  });
  it('an account with none: [] once YouTube shows its promo, not while the list loads', async () => {
    let menu: HTMLElement | undefined;
    let spinner: HTMLElement | undefined;
    mount((m, s) => ((menu = m), (spinner = s)));
    let settled = false;
    const read = readNotifications().finally(() => (settled = true));
    await new Promise((r) => setTimeout(r, 50));
    if (!menu || !spinner) throw new Error('menu did not open');
    fill(
      menu,
      '<ytd-background-promo-renderer>Your notifications live here</ytd-background-promo-renderer>',
    );
    await new Promise((r) => setTimeout(r, 50));
    expect(settled).toBe(false); // still loading: the promo does not count yet
    spinner.hidden = true;
    expect(await read).toEqual([]);
  });
  it('rows: text, time, link, pictures and unread', async () => {
    mount((m, s) => {
      s.hidden = true;
      fill(m, ROW(1, true) + ROW(2, false));
    });
    const rows = (await readNotifications()) ?? [];
    expect(rows.map((n) => [n.text, n.time, n.unread])).toEqual([
      ['Channel 1 uploaded: A video 1', '1 hours ago', true],
      ['Channel 2 uploaded: A video 2', '2 hours ago', false],
    ]);
    expect(rows[0]?.href).toBe('https://www.youtube.com/watch?v=abcdefghij1');
    expect(rows[0]?.avatar).toBe('https://yt3.ggpht.com/a1.jpg');
    expect(rows[0]?.thumb).toBe('https://i.ytimg.com/vi/abcdefghij1/hq.jpg');
  });
  it('a menu that never opens or loads: undefined (not read), not [] (none)', async () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'performance', 'setTimeout'] });
    mount((_, s) => void s); // opens, spinner stays: the list never comes
    const read = readNotifications();
    await vi.advanceTimersByTimeAsync(7000);
    expect(await read).toBeUndefined();
  });
  it('one of the bar’s menus open: undefined, and the bell is not pressed', async () => {
    const opened = vi.fn();
    mount(opened);
    document.documentElement.setAttribute('ytenrich-pop', '');
    expect(await readNotifications()).toBeUndefined();
    expect(opened).not.toHaveBeenCalled();
  });
});
