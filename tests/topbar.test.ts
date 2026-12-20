import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTopBar } from '../src/wm/topbar.ts';
import { isOpen, mastheadActions } from '../src/youtube/masthead-actions.ts';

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
  document.documentElement.removeAttribute('ytenrich-pop');
});

describe('top bar', () => {
  it('reads YouTube’s controls signed out: ⋮ as a menu button, Sign in as a link', () => {
    mount(SIGNED_OUT);
    const [menu, signin] = mastheadActions();
    expect(menu).toMatchObject({ label: 'Settings', text: '', badge: '', avatar: '', href: '' });
    expect(menu?.icon()?.querySelector('path')?.getAttribute('d')).toBe('M12 4a2');
    expect(signin).toMatchObject({ label: 'Sign in', text: 'Sign in' });
    expect(signin?.href).toContain('accounts.google.com');
  });
  it('reads them signed in: the bell’s count and the avatar, leaving Create out', () => {
    mount(SIGNED_IN);
    expect(mastheadActions().map((a) => [a.label, a.text, a.badge, a.avatar, a.account])).toEqual([
      ['Notifications', '', '3', '', false],
      ['Account menu', '', '', 'https://yt3.ggpht.com/me.jpg', true],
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
    expect(first).toMatchObject({ label: 'Notifications', badge: '', avatar: '', account: false });
    // The bar sizes it (topbar.css); YouTube's inline width/height 100% drew it across the 32px button (Post 305760).
    expect(first?.icon()?.getAttribute('style')).toBeNull();
  });
  it('draws the account as a glyph while YouTube’s lazy avatar has no picture', () => {
    mount(SIGNED_IN.replace(' src="https://yt3.ggpht.com/me.jpg"', ' src=""'));
    expect(mastheadActions()[1]).toMatchObject({ account: true, avatar: '' });
    const bar = createTopBar(() => true);
    bar.show(true, document.createElement('i'), document.createElement('b'));
    const account = bar.el.querySelector('.end > :last-child');
    expect(account?.querySelector('svg.face')).not.toBeNull();
    expect(account?.querySelector('img')).toBeNull();
    bar.dispose();
  });
  it('presses YouTube’s control with its menu pinned under the bar’s button, until YouTube closes it', () => {
    mount(SIGNED_IN);
    const native = document.querySelector<HTMLElement>('#avatar-btn');
    const click = vi.fn();
    native?.addEventListener('click', click);
    const account = mastheadActions()[1];
    account?.press(new DOMRect(1300, 3, 32, 32));
    expect(click).toHaveBeenCalledOnce();
    const html = document.documentElement;
    expect(html.hasAttribute('ytenrich-pop')).toBe(true);
    expect(html.style.getPropertyValue('--ytenrich-pop-top')).toBe('39px');
    expect(isOpen(account?.key ?? '')).toBe(true);
    window.dispatchEvent(new Event('iron-overlay-closed'));
    expect(html.hasAttribute('ytenrich-pop')).toBe(false);
    expect(isOpen(account?.key ?? '')).toBe(false);
  });
  it('draws the controls at its end, again only when they change (the bell’s count)', () => {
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
    const badge = document.querySelector('.yt-spec-icon-badge-shape__badge');
    if (badge) badge.textContent = '4';
    bar.sync();
    expect(end()[0]?.getAttribute('aria-label')).toBe('Notifications (4)');
    bar.show(false, chips, find);
    expect(bar.el.isConnected).toBe(false);
    expect(chips.isConnected).toBe(false); // free for the masthead again
    expect(document.documentElement.hasAttribute('ytenrich-topbar')).toBe(false);
    bar.dispose();
  });
  it('signed out ends in one filled Sign in link', () => {
    mount(SIGNED_OUT);
    const bar = createTopBar(() => true);
    bar.show(true, document.createElement('i'), document.createElement('b'));
    const last = bar.el.querySelector('.end > :last-child');
    expect(last?.localName).toBe('a');
    expect(last?.className).toBe('signin');
    bar.dispose();
  });
});
