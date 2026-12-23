// What the page knows about its account before YouTube has drawn its masthead, as plain data. `bridge-account.ts` (MAIN
// world) reads it from the page's inline data and hands it over as JSON on `<html>`; `masthead-actions.ts` draws the
// bar's controls from it until YouTube's own exist. Pure, tested.

/** YouTube's top-right controls by what they are for; `other` is one ytenrich has no icon of its own for. */
export type ControlKind = 'signin' | 'menu' | 'bell' | 'account' | 'other';
export type EarlyControl = {
  readonly kind: ControlKind;
  readonly label: string;
  readonly avatar: string;
  readonly href: string;
};
/** `controls` null: only whether someone is signed in is known yet. */
export type EarlyAccount = {
  readonly signedIn: boolean;
  readonly controls: readonly EarlyControl[] | null;
};

export const ACCOUNT_ATTR = 'ytenrich-account';
const SIGN_IN_HOST = 'https://accounts.google.com/';
const MAX_CONTROLS = 6;

// biome-ignore lint/suspicious/noExplicitAny: YouTube's untyped page data, every field checked before use
type Data = any;
const text = (v: unknown): string => (typeof v === 'string' ? v.slice(0, 200) : '');
const spoken = (r: Data): string =>
  text(r?.accessibility?.accessibilityData?.label) || text(r?.tooltip);
export const signInHref = (v: unknown): string =>
  typeof v === 'string' && v.startsWith(SIGN_IN_HOST) ? v.slice(0, 2000) : '';
const picture = (v: unknown): string =>
  typeof v === 'string' && v.startsWith('https://') ? v.slice(0, 2000) : '';

const control = (b: Data): EarlyControl | null => {
  const none = { avatar: '', href: '' };
  const button = b?.buttonRenderer;
  if (button) {
    // The one text button that is a link. Create, a button, is left out of the bar (owner Post 288283).
    const href = signInHref(button.navigationEndpoint?.commandMetadata?.webCommandMetadata?.url);
    const label = text(button.text?.runs?.[0]?.text) || text(button.text?.simpleText);
    return href && label ? { ...none, kind: 'signin', label, href } : null;
  }
  const bell = b?.notificationTopbarButtonRenderer;
  // Its count is YouTube's to say: it comes later, from the network, not from `notificationCount` (2026-12-24).
  if (bell) return { ...none, kind: 'bell', label: spoken(bell) };
  const menu = b?.topbarMenuButtonRenderer;
  if (!menu) return null;
  if (!menu.avatar) return { ...none, kind: 'menu', label: spoken(menu) };
  return {
    ...none,
    kind: 'account',
    label: spoken(menu) || spoken(menu.avatar),
    avatar: picture(menu.avatar.thumbnails?.at?.(-1)?.url),
  };
};

/** YouTube's first page data (`ytInitialData`), as controls left to right; null while it names none. */
export function controlsIn(data: Data): EarlyControl[] | null {
  const list = data?.topbar?.desktopTopbarRenderer?.topbarButtons;
  if (!Array.isArray(list)) return null;
  return list
    .slice(0, MAX_CONTROLS)
    .map(control)
    .filter((c): c is EarlyControl => c !== null);
}

/** The attribute as written; the page could write anything there, so every field is checked again. */
export function parseAccount(json: string | null): EarlyAccount | null {
  if (!json) return null;
  try {
    const { signedIn, controls } = JSON.parse(json) as Data;
    if (typeof signedIn !== 'boolean') return null;
    if (!Array.isArray(controls)) return { signedIn, controls: null };
    const known = controls.slice(0, MAX_CONTROLS).flatMap((c: Data): EarlyControl[] => {
      if (!['signin', 'menu', 'bell', 'account'].includes(c?.kind)) return [];
      const href = signInHref(c.href);
      if (c.kind === 'signin' && !href) return [];
      return [{ kind: c.kind, label: text(c.label), avatar: picture(c.avatar), href }];
    });
    return { signedIn, controls: known };
  } catch {
    return null;
  }
}

/** YouTube's own word on its Sign in button by page language, measured 2026-12-24. A language not here waits for the
 * page's data (a few hundred ms later) rather than show the wrong one. */
const SIGN_IN: Readonly<Record<string, string>> = {
  ar: 'تسجيل الدخول',
  cs: 'Přihlásit se',
  de: 'Anmelden',
  en: 'Sign in',
  'es-419': 'Acceder',
  'es-ES': 'Iniciar sesión',
  fr: 'Se connecter',
  hi: 'साइन इन करें',
  id: 'Login',
  it: 'Accedi',
  ja: 'ログイン',
  ko: '로그인',
  nl: 'Inloggen',
  pl: 'Zaloguj się',
  'pt-BR': 'Fazer login',
  'pt-PT': 'Iniciar sessão',
  ru: 'Войти',
  sv: 'Logga in',
  th: 'ลงชื่อเข้าใช้',
  tr: 'Oturum aç',
  uk: 'Увійти',
  vi: 'Đăng nhập',
  'zh-Hans-CN': '登录',
  'zh-Hant-TW': '登入',
};
/** YouTube's `hl` where it differs from the page's `lang`. */
const HL: Readonly<Record<string, string>> = {
  'es-ES': 'es',
  'pt-BR': 'pt',
  'zh-Hans-CN': 'zh-CN',
  'zh-Hant-TW': 'zh-TW',
};

/** The Sign in link before the page's data, in the form YouTube itself writes; null for a language not known here. */
export function guessSignIn(lang: string, page: URL): EarlyControl | null {
  const key = lang in SIGN_IN ? lang : (lang.split('-')[0] ?? '');
  const label = SIGN_IN[key];
  if (!label) return null;
  const hl = HL[key] ?? key;
  const next = new URL('https://www.youtube.com/signin');
  next.search = String(
    new URLSearchParams({
      action_handle_signin: 'true',
      app: 'desktop',
      hl,
      next: page.origin + page.pathname + page.search,
    }),
  );
  const href = new URL('ServiceLogin', SIGN_IN_HOST);
  href.search = String(
    new URLSearchParams({
      service: 'youtube',
      uilel: '3',
      passive: 'true',
      continue: next.href,
      hl,
    }),
  );
  return { kind: 'signin', label, avatar: '', href: href.href };
}
