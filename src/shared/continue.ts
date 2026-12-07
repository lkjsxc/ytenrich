// Continue: videos left unfinished on youtube.com, newest first, so Home can offer them again (one storage key).
// Written by `content/features/resume.ts`, shown by `views/continue.ts`. This device only, like History.

export type Unfinished = {
  readonly id: string;
  readonly title: string;
  readonly channel: string;
  /** Seconds watched when it was left. */
  readonly t: number;
  /** Length in seconds. */
  readonly duration: number;
  /** When it was left (ms since epoch). */
  readonly at: number;
};

export const CONTINUE_KEY = 'continue';
/** Bound of the stored list: the oldest yield first. */
export const MAX_UNFINISHED = 24;
/** Under this a video was only tried; within this of the end it counts as finished (credits, end screens). */
export const STARTED_S = 15;
export const FINISHED_LEFT_S = 30;

/** Worth offering again: begun, not near the end, of a known finite length (live streams have none). */
export const unfinished = (t: number, duration: number): boolean =>
  Number.isFinite(duration) && duration > 0 && t >= STARTED_S && duration - t > FINISHED_LEFT_S;

/** Puts `item` first, replacing any older entry of the same video; a finished one is removed instead. */
export function remember(list: readonly Unfinished[], item: Unfinished): Unfinished[] {
  const rest = list.filter((u) => u.id !== item.id);
  return unfinished(item.t, item.duration) ? [item, ...rest].slice(0, MAX_UNFINISHED) : rest;
}

export const forget = (list: readonly Unfinished[], id: string): Unfinished[] =>
  list.filter((u) => u.id !== id);

/** Stored values are checked: anything that is not a well-formed entry is dropped. */
export function parseUnfinished(value: unknown): Unfinished[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (u): u is Unfinished =>
        typeof u === 'object' &&
        u !== null &&
        typeof u.id === 'string' &&
        /^[\w-]{6,}$/.test(u.id) &&
        typeof u.title === 'string' &&
        typeof u.channel === 'string' &&
        typeof u.t === 'number' &&
        typeof u.duration === 'number' &&
        typeof u.at === 'number',
    )
    .slice(0, MAX_UNFINISHED);
}

export async function loadUnfinished(): Promise<Unfinished[]> {
  return parseUnfinished((await chrome.storage.local.get(CONTINUE_KEY))[CONTINUE_KEY]);
}

export const saveUnfinished = (list: readonly Unfinished[]): Promise<void> =>
  chrome.storage.local.set({ [CONTINUE_KEY]: list });

export function onUnfinishedChanged(fn: (list: Unfinished[]) => void): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
    if (area === 'local' && CONTINUE_KEY in changes)
      fn(parseUnfinished(changes[CONTINUE_KEY]?.newValue));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

/** `m:ss` or `h:mm:ss`. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const pad = (n: number): string => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** The watch address that starts where it was left (a few seconds back, to pick up the thread). */
export const resumeUrl = (u: Pick<Unfinished, 'id' | 't'>): string =>
  `https://www.youtube.com/watch?v=${u.id}&t=${Math.max(0, Math.floor(u.t) - 3)}s`;
