// YouTube's search suggestions, as its own search box gets them: one same-origin request per typed text to
// www.youtube.com (`/complete/search`, measured live 2026-12-10). No new permission: the content script already runs
// there. The answer is a script call around JSON: `window.google.ac.h(["text", [["suggestion", 0, [...]], ...], {...}])`.

const URL_BASE = 'https://www.youtube.com/complete/search';
const MAX = 10; // YouTube's box shows up to 14; the search panel lists its own record first

/** The suggestions in a `/complete/search` answer (none when it is not one). Pure, tested. */
export function parseSuggestions(body: string): string[] {
  const m = /^[^(]*\(([\s\S]*)\)\s*;?\s*$/.exec(body.trim());
  if (!m) return [];
  try {
    const v: unknown = JSON.parse(m[1] ?? '');
    const list = Array.isArray(v) ? v[1] : undefined;
    if (!Array.isArray(list)) return [];
    return list
      .map((s: unknown) => (Array.isArray(s) && typeof s[0] === 'string' ? s[0].trim() : ''))
      .filter(Boolean)
      .slice(0, MAX);
  } catch {
    return [];
  }
}

/** YouTube's suggestions for `text` in the page's language; [] when the request fails or is aborted. */
export async function youtubeSuggestions(text: string, signal: AbortSignal): Promise<string[]> {
  const u = new URL(URL_BASE);
  const params = new URLSearchParams({
    client: 'youtube',
    ds: 'yt',
    hl: document.documentElement.lang || 'en',
    q: text,
  });
  // The region YouTube's own box asks for, when the page set one (its PREF cookie); else YouTube picks.
  const gl = /(?:^|;\s*)PREF=[^;]*?\bgl=([A-Za-z]{2})\b/.exec(document.cookie)?.[1];
  if (gl) params.set('gl', gl.toLowerCase());
  u.search = params.toString();
  try {
    const res = await fetch(u, { signal, credentials: 'include' });
    return res.ok ? parseSuggestions(await res.text()) : [];
  } catch {
    return [];
  }
}
