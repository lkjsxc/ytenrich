// What a search field lists under it (`search-list.ts`). Empty: the recent searches. Typed: the recent searches that
// match, the channels you open whose names match (with their id, a row that opens the channel's page, kept even
// beside a search of the same words), then YouTube's suggestions, each text once. Pure, tested.

export type SuggestionFrom = 'recent' | 'channel' | 'youtube';
/** `channel`: the id of a channel row's channel, when the record has it. */
export type Suggestion = {
  readonly text: string;
  readonly from: SuggestionFrom;
  readonly channel?: string;
};
export type ChannelName = { readonly name: string; readonly id?: string };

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
  /** Channels you open, the most opened first. */
  channels: readonly ChannelName[],
  youtube: readonly string[],
): Suggestion[] {
  const q = fold(typed);
  if (!q) return recent.map((text) => ({ text, from: 'recent' }));
  const seen = new Set<string>(); // bound: the rows returned
  const out: Suggestion[] = [];
  // A channel row that opens the channel is not the search of its name, so it keeps its row beside that search.
  const add = (text: string, from: SuggestionFrom, channel?: string): void => {
    const key = channel ? `channel:${channel}` : fold(text);
    if (seen.has(key)) return;
    seen.add(key);
    out.push(channel ? { text, from, channel } : { text, from });
  };
  for (const t of matching(recent, q, RECENT_TYPED)) add(t, 'recent');
  const ids = new Map(channels.map((c) => [c.name, c.id])); // bound: `channels`
  const names = channels.map((c) => c.name);
  for (const t of matching(names, q, CHANNELS_TYPED)) add(t, 'channel', ids.get(t));
  for (const t of youtube) add(t, 'youtube');
  return out;
}
