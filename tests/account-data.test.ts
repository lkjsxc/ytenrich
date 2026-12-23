import { describe, expect, it } from 'vitest';
import { controlsIn, guessSignIn, parseAccount } from '../src/youtube/account-data.ts';

const spoken = (label: string) => ({ accessibility: { accessibilityData: { label } } });
const page = (...topbarButtons: unknown[]) => ({
  topbar: { desktopTopbarRenderer: { topbarButtons } },
});
const url = 'https://accounts.google.com/ServiceLogin?service=youtube&hl=ja&ec=65620';
// The shapes measured live 2026-12-24: signed out in full, signed in by field names and types only.
const MENU = {
  topbarMenuButtonRenderer: { icon: { iconType: 'MORE_VERT' }, ...spoken('設定'), tooltip: '設定' },
};
const SIGN_IN = {
  buttonRenderer: {
    text: { runs: [{ text: 'ログイン' }] },
    navigationEndpoint: { commandMetadata: { webCommandMetadata: { url } } },
  },
};
const CREATE = {
  buttonRenderer: { text: { runs: [{ text: 'Create' }] }, icon: { iconType: 'ADD' } },
};
const BELL = {
  notificationTopbarButtonRenderer: { ...spoken('Notifications'), notificationCount: 12 },
};
const ME = {
  topbarMenuButtonRenderer: {
    avatar: { thumbnails: [{ url: 'https://yt3.ggpht.com/me.jpg', width: 88 }] },
    ...spoken('Account menu'),
  },
};

describe('account data', () => {
  it('reads the controls signed out and signed in, leaving Create out', () => {
    expect(controlsIn(page(MENU, SIGN_IN))).toEqual([
      { kind: 'menu', label: '設定', avatar: '', href: '' },
      { kind: 'signin', label: 'ログイン', avatar: '', href: url },
    ]);
    expect(controlsIn(page(CREATE, BELL, ME))).toEqual([
      { kind: 'bell', label: 'Notifications', avatar: '', href: '' },
      {
        kind: 'account',
        label: 'Account menu',

        avatar: 'https://yt3.ggpht.com/me.jpg',
        href: '',
      },
    ]);
  });
  it('says nothing of data it does not know', () => {
    for (const d of [undefined, null, {}, { topbar: {} }]) expect(controlsIn(d)).toBeNull();
    expect(controlsIn(page(null, 3, {}, { buttonRenderer: {} }))).toEqual([]);
  });
  it('checks the handed-over attribute again: only Google’s sign-in and https pictures', () => {
    const back = (c: unknown) => parseAccount(JSON.stringify({ signedIn: false, controls: [c] }));
    expect(back({ kind: 'signin', label: 'x', href: 'https://evil.example/' })?.controls).toEqual(
      [],
    );
    expect(
      back({ kind: 'signin', label: 'x', href: 'https://accounts.google.com.evil/' })?.controls,
    ).toEqual([]);
    expect(back({ kind: 'account', avatar: 'data:x' })?.controls).toEqual([
      { kind: 'account', label: '', avatar: '', href: '' },
    ]);
    for (const s of [null, '', '{', '{}', 'null']) expect(parseAccount(s)).toBeNull();
    expect(parseAccount('{"signedIn":true,"controls":null}')).toEqual({
      signedIn: true,
      controls: null,
    });
  });
  it('writes Sign in as YouTube does before its data is there, or not at all in an unknown language', () => {
    const at = new URL('https://www.youtube.com/feed/you?x=1#h');
    const ja = guessSignIn('ja-JP', at);
    expect(ja?.label).toBe('ログイン');
    const href = new URL(ja?.href ?? '');
    expect(href.origin + href.pathname).toBe('https://accounts.google.com/ServiceLogin');
    const next = new URL(href.searchParams.get('continue') ?? '');
    expect(next.origin + next.pathname).toBe('https://www.youtube.com/signin');
    expect(next.searchParams.get('next')).toBe('https://www.youtube.com/feed/you?x=1');
    expect(guessSignIn('pt-BR', at)?.label).toBe('Fazer login');
    expect(guessSignIn('es-419', at)?.label).toBe('Acceder');
    expect(guessSignIn('en', at)?.label).toBe('Sign in');
    expect(guessSignIn('zh-Hant-HK', at)).toBeNull();
    expect(guessSignIn('', at)).toBeNull();
  });
});
