import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTopBar } from '../src/wm/topbar.ts';
import { mastheadActions } from '../src/youtube/masthead-actions.ts';
import { isOpen, popRight, press } from '../src/youtube/masthead-press.ts';

// Signed out as measured live (2026-12-10): ⋮ (a hrefless link wrapping the button) and the Sign in link. Signed in
// as YouTube draws it: Create with its text (left out), the bell with an unread count, the avatar.
const SIGNED_OUT = `<ytd-masthead><div id="end"><div id="buttons">
<ytd-topbar-menu-button-renderer><div id="button"><a class="yt-simple-endpoint"><yt-icon-button><button id="button" aria-label="Settings"><svg><path d="M12 4a2"></path></svg></button></yt-icon-button></a></div><tp-yt-paper-tooltip>Settings</tp-yt-paper-tooltip></ytd-topbar-menu-button-renderer>
<ytd-button-renderer><yt-button-shape><a href="https://accounts.google.com/ServiceLogin?service=youtube" aria-label="Sign in"><div class="ytSpecButtonShapeNextIcon"><svg><path d="M1"></path></svg></div><div class="ytSpecButtonShapeNextButtonTextContent">Sign in</div></a></yt-button-shape></ytd-button-renderer>
</div></div></ytd-masthead>`;
const SIGNED_IN = `<ytd-masthead><div id="end"><div id="buttons">
<ytd-button-renderer><yt-button-shape><button aria-label="Create"><div class="ytSpecButtonShapeNextIcon"><svg><path d="M14 13"></path></svg></div><div class="ytSpecButtonShapeNextButtonTextContent">Create</div></button></yt-button-shape></ytd-button-renderer>
<ytd-notification-topbar-button-renderer><yt-icon-button><button aria-label="Notifications"><svg><path d="M10 20"></path></svg></button></yt-icon-button><div class="yt-spec-icon-badge-shape__badge">3</div></ytd-notification-topbar-button-renderer>
<ytd-topbar-menu-button-renderer><button id="avatar-btn" aria-label="Account menu"><img src="https://yt3.ggpht.com/me.jpg"></button></ytd-topbar-menu-button-renderer>
</div></div></ytd-masthead>`;

const mount = (html: string): void => {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(
    ...[...doc.body.childNodes].map((n) => document.importNode(n, true)),
  );
};

afterEach(() => {
  document.body.replaceChildren();
  for (const a of ['ytenrich-pop', 'ytenrich-account', 'lang'])
    document.documentElement.removeAttribute(a);
  window.dispatchEvent(new Event('iron-overlay-closed'));
});
const showBar = () => {
  const bar = createTopBar(() => true);
  bar.show(true, document.createElement('i'), document.createElement('b'));
  return bar;
};
const account = (signedIn: boolean, controls: unknown[] | null): void =>
  document.documentElement.setAttribute('ytenrich-account', JSON.stringify({ signedIn, controls }));

describe('top bar', () => {
  it('reads YouTube’s controls signed out: ⋮ as a menu button, Sign in as a link', () => {
    mount(SIGNED_OUT);
    const [menu, signin] = mastheadActions();
    expect(menu).toMatchObject({
      kind: 'menu',
      label: 'Settings',
      badge: '',
      avatar: '',
      href: '',
    });
    expect(menu?.icon()?.querySelector('path')?.getAttribute('d')).toBe('M12 4a2');
    expect(signin).toMatchObject({ kind: 'signin', label: 'Sign in' });
    expect(signin?.href).toContain('accounts.google.com');
  });
  it('reads them signed in: the bell’s count and the avatar, leaving Create out', () => {
    mount(SIGNED_IN);
    expect(mastheadActions().map((a) => [a.kind, a.label, a.badge, a.avatar])).toEqual([
      ['bell', 'Notifications', '3', ''],
      ['account', 'Account menu', '', 'https://yt3.ggpht.com/me.jpg'],
    ]);
  });
  it('reads the bell as a signed-in youtube.com drew it (2026-12-20), its icon free of YouTube’s 100% size', () => {
    const bell = readFileSync('tests/fixtures/masthead-bell.html', 'utf8');
    mount(
      SIGNED_IN.replace(
        /<ytd-notification-topbar-button-renderer>.*?<\/ytd-notification-topbar-button-renderer>/s,
        bell,
      ),
    );
    const [first] = mastheadActions();
    expect(first).toMatchObject({ kind: 'bell', label: 'Notifications', badge: '', avatar: '' });
    // The bar sizes it (topbar.css); YouTube's inline width/height 100% drew it across the 32px button (Post 305760).
    expect(first?.icon()?.getAttribute('style')).toBeNull();
  });
  it('draws the account as a glyph while YouTube’s lazy avatar has no picture', () => {
    mount(SIGNED_IN.replace(' src="https://yt3.ggpht.com/me.jpg"', ' src=""'));
    expect(mastheadActions()[1]).toMatchObject({ kind: 'account', avatar: '' });
    const bar = showBar();
    const account = bar.el.querySelector('.end > :last-child');
    expect(account?.querySelectorAll('svg circle')).toHaveLength(2);
    expect(account?.querySelector('img')).toBeNull();
    bar.dispose();
  });
  it('presses YouTube’s control with its menu pinned under the bar’s button, until YouTube closes it', () => {
    mount(`${SIGNED_IN}<ytd-popup-container></ytd-popup-container>`);
    const native = document.querySelector<HTMLElement>('#avatar-btn');
    const click = vi.fn(() =>
      document
        .querySelector('ytd-popup-container')
        ?.append(document.createElement('tp-yt-iron-dropdown')),
    );
    press('account', () => new DOMRect(1300, 3, 28, 28), vi.fn());
    expect(isOpen('account')).toBe(false); // YouTube did not answer: the next press is a press, not a closing one
    native?.addEventListener('click', click);
    press('account', () => new DOMRect(1300, 3, 28, 28), vi.fn());
    expect(click).toHaveBeenCalledOnce();
    const html = document.documentElement;
    expect(html.hasAttribute('ytenrich-pop')).toBe(true);
    expect(html.style.getPropertyValue('--ytenrich-pop-top')).toBe('35px');
    expect(isOpen('account')).toBe(true);
    window.dispatchEvent(new Event('iron-overlay-closed'));
    expect(html.hasAttribute('ytenrich-pop')).toBe(false);
    expect(isOpen('account')).toBe(false);
  });
  it('keeps a menu inside the window at both sides', () => {
    expect(popRight(new DOMRect(1240, 5, 28, 28), 1280, 'account')).toBe(12);
    expect(popRight(new DOMRect(1270, 5, 28, 28), 1280, 'account')).toBe(8);
    expect(popRight(new DOMRect(10, 5, 28, 28), 1280, 'account')).toBe(972); // a right-to-left page
    expect(popRight(new DOMRect(300, 5, 28, 28), 400, 'bell')).toBe(8);
  });
  it('shows Sign in before YouTube draws it: in the page’s language, then from the page’s data, one element', () => {
    document.documentElement.lang = 'ja-JP';
    const bar = showBar();
    const signin = () => bar.el.querySelector<HTMLAnchorElement>('.signin');
    expect(signin()).toBeNull(); // whether someone is signed in is not known
    account(false, null);
    bar.show(true, document.createElement('i'), document.createElement('b'));
    const first = signin();
    expect(first?.textContent).toBe('ログイン');
    expect(first?.href).toContain('https://accounts.google.com/ServiceLogin?service=youtube');
    const href = 'https://accounts.google.com/ServiceLogin?service=youtube&ec=1';
    account(false, [
      { kind: 'menu', label: '設定' },
      { kind: 'signin', label: 'ログイン', href },
    ]);
    mount(SIGNED_OUT.replace(/<ytd-button-renderer>.*<\/ytd-button-renderer>/s, '')); // ⋮ alone so far
    bar.show(true, document.createElement('i'), document.createElement('b'));
    expect(bar.el.querySelector('.end > button')?.getAttribute('aria-label')).toBe('設定');
    expect(signin()).toBe(first);
    expect(first?.href).toBe(href);
    bar.dispose();
  });
  it('keeps a press made before YouTube’s control exists, unless something else is pressed', () => {
    account(true, [{ kind: 'account', label: 'Account', avatar: 'https://yt3.ggpht.com/a.jpg' }]);
    const bar = showBar();
    const button = bar.el.querySelector<HTMLButtonElement>('.end > button');
    expect(button?.querySelector('img')?.src).toBe('https://yt3.ggpht.com/a.jpg');
    const click = vi.fn();
    const arrive = (): void => {
      const doc = new DOMParser().parseFromString(SIGNED_IN, 'text/html');
      const head = document.importNode(doc.body.firstElementChild as Element, true);
      head.querySelector('#avatar-btn')?.addEventListener('click', click);
      document.body.append(head);
      bar.sync();
    };
    button?.click();
    expect(button?.getAttribute('aria-busy')).toBe('true');
    window.dispatchEvent(new Event('pointerdown'));
    expect(button?.hasAttribute('aria-busy')).toBe(false);
    arrive();
    expect(click).not.toHaveBeenCalled();
    document.querySelector('ytd-masthead')?.remove();
    button?.click();
    arrive();
    expect(click).toHaveBeenCalledOnce();
    expect(button?.hasAttribute('aria-busy')).toBe(false);
    expect(bar.el.querySelector('.end > :last-child')).toBe(button);
    bar.dispose();
  });
  it('draws the controls at its end, follows them in place (the bell’s count)', async () => {
    mount(SIGNED_IN);
    const bar = createTopBar(() => true);
    const chips = document.createElement('ytenrich-spaces');
    const find = document.createElement('ytenrich-find');
    bar.show(true, chips, find);
    expect(document.documentElement.hasAttribute('ytenrich-topbar')).toBe(true);
    expect([...bar.el.children].map((c) => c.localName)).toEqual([
      'button',
      'a',
      'ytenrich-spaces',
      'span',
      'ytenrich-find',
      'span',
    ]);
    const end = (): Element[] => [...bar.el.querySelectorAll('.end > *')];
    const first = end();
    expect(first.map((e) => e.getAttribute('aria-label'))).toEqual([
      'Notifications (3)',
      'Account menu',
    ]);
    bar.sync();
    expect(end()[0]).toBe(first[0]);
    document.querySelector('.yt-spec-icon-badge-shape__badge')?.replaceChildren('4');
    await vi.waitFor(() => expect(end()[0]?.getAttribute('aria-label')).toBe('Notifications (4)'));
    expect(end()[0]).toBe(first[0]); // updated in place: a press in progress is not lost
    bar.show(false, chips, find);
    expect(bar.el.isConnected).toBe(false);
    expect(chips.isConnected).toBe(false); // free for the masthead again
    expect(document.documentElement.hasAttribute('ytenrich-topbar')).toBe(false);
    bar.dispose();
  });
  it('signed out ends in one filled Sign in link', () => {
    mount(SIGNED_OUT);
    const bar = showBar();
    const last = bar.el.querySelector('.end > :last-child');
    expect([last?.localName, last?.className]).toEqual(['a', 'signin']);
    bar.dispose();
  });
});
