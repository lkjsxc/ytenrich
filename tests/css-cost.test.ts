import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// `A:has(…) *` (or `:not(…)` alone after it) makes the browser restyle everything under A for each element inserted
// anywhere A could be: two such rules cost a watch page 118 ms per insertion at 23k elements (measured 2026-12-24). An
// attribute set by our code says the same at no cost.
const selectors = (css: string): string[] =>
  css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(/[{}]/)
    .flatMap((part) => part.split(/,(?![^()]*\))/))
    .map((s) => s.trim())
    .filter((s) => s.includes(':has('));
/** The compounds of a selector, split at the combinators outside its parentheses. */
const compounds = (selector: string): string[] => {
  const out = [''];
  let depth = 0;
  for (const c of selector) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (!depth && /[\s>+~]/.test(c)) out.push('');
    else out[out.length - 1] += c;
  }
  return out.filter(Boolean);
};
const dear = (selector: string): boolean => {
  const parts = compounds(selector);
  return (
    /^(\*|:not\()/.test(parts.at(-1) ?? '') && parts.slice(0, -1).some((p) => p.includes(':has('))
  );
};

describe('style cost', () => {
  it('knows the two rules that were dear', () => {
    expect(dear('html[a] tp-yt-app-drawer#guide:not(:has([ytenrich-slot])) *')).toBe(true);
    expect(dear('#movie_player:has(> [ytenrich-ended]) > :not([ytenrich-ended])')).toBe(true);
    expect(dear('#contents > :not(:has(a), b)')).toBe(false);
  });
  it.each(['wm.css', 'youtube.css', 'page.css', 'topbar.css', 'music.css'])(
    '%s has none',
    (file) => {
      expect(selectors(readFileSync(`src/youtube/${file}`, 'utf8')).filter(dear)).toEqual([]);
    },
  );
});
