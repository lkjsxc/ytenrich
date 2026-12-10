// What the Search tab lists under its field (`search-start.ts`). Empty: the recent searches. Typed: the recent
// searches that match, the channels you open whose names match, then YouTube's suggestions, each text once.
// Pure, tested.

export type SuggestionFrom = 'recent' | 'channel' | 'youtube';
export type Suggestion = { readonly text: string; readonly from: SuggestionFrom };

const RECENT_TYPED = 4; // recent searches among the suggestions
const CHANNELS_TYPED = 3;

const fold = (s: string): string => s.normalize('NFKC').toLowerCase().trim();
/** 0: starts with the typed text, 1: has every typed word, -1: neither. */
function match(text: string, typed: string): number {
  const t = fold(text);
  if (t.startsWith(typed)) return 0;
  return typed.split(/\s+/).every((w) => t.includes(w)) ? 1 : -1;
}
const matching = (list: readonly string[], typed: string, max: number): string[] =>
  list
    .map((text, i) => ({ text, m: match(text, typed), i }))
    .filter((x) => x.m >= 0)
    .sort((a, b) => a.m - b.m || a.i - b.i)
    .slice(0, max)
    .map((x) => x.text);

export function suggestions(
  typed: string,
  recent: readonly string[],
  /** Channel names, the most opened first. */
  channels: readonly string[],
  youtube: readonly string[],
): Suggestion[] {
  const q = fold(typed);
  if (!q) return recent.map((text) => ({ text, from: 'recent' }));
  const seen = new Set<string>(); // bound: the rows returned
  const out: Suggestion[] = [];
  const add = (text: string, from: SuggestionFrom): void => {
    const key = fold(text);
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ text, from });
  };
  for (const t of matching(recent, q, RECENT_TYPED)) add(t, 'recent');
  for (const t of matching(channels, q, CHANNELS_TYPED)) add(t, 'channel');
  for (const t of youtube) add(t, 'youtube');
  return out;
}
