// Which search tab a new search belongs to (owner Post 376208). Words typed in a search tab's own field replace that
// tab's search where it stands, and Back and Forward between those searches stay in it. A search started anywhere
// else (the top bar's Search, Home), or with Ctrl, Cmd or Alt held in the field, gets a tab of its own, and the other
// search tabs are never touched. Kept for this page's life: after a reload, Back opens the earlier search beside.
import { goSearch } from '../youtube/goto.ts';

const MAX = 200; // the oldest searches are forgotten first
const lines = new Map<string, number>(); // query -> the line of searches one tab went through (bound: MAX)
let next = 0;
let last: { from: string; to: string } | undefined; // the one last typed over another

const join = (query: string, line: number): void => {
  lines.delete(query);
  lines.set(query, line);
  const oldest = lines.keys().next().value;
  if (lines.size > MAX && oldest !== undefined) lines.delete(oldest);
};

/** Searches `text` in the tab that holds `from`; `fresh`: in a tab of its own. */
export function searchFrom(from: string, text: string, fresh = false): void {
  const to = text.trim();
  if (!to) return;
  if (fresh) {
    searchFresh(to);
    return;
  }
  if (from && from !== to) {
    const line = lines.get(from) ?? next++;
    join(from, line);
    join(to, line);
    last = { from, to };
  }
  goSearch(to);
}

/** Searches `text` in its own tab (the open one of the same words, else a new one). */
export function searchFresh(text: string): void {
  lines.delete(text.trim());
  goSearch(text);
}

/** Of the open searches, the one whose tab `query` takes over; undefined: it gets its own. */
export function takesOver(query: string, open: readonly string[]): string | undefined {
  const pair = last?.to === query ? last.from : last?.from === query ? last.to : undefined;
  const line = lines.get(query);
  if (line === undefined) return undefined;
  if (pair !== undefined && open.includes(pair)) return pair;
  return open.find((q) => lines.get(q) === line);
}
