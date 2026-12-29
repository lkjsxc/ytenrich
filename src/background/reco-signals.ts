// Shared recommendation evidence readers. The caller chooses its scan extent and optional search cutoff.
import { learn, type Taste } from '../shared/taste.ts';
import type { ChannelStat, VideoStat } from '../shared/types.ts';
import { CHANNELS, done, walk } from './db.ts';

const TASTE_TITLES = 400; // per class
export function createTasteSample() {
  const dismissed: string[] = []; // bound: TASTE_TITLES
  const ignored: string[] = []; // bound: TASTE_TITLES
  return {
    get full(): boolean {
      return dismissed.length === TASTE_TITLES && ignored.length === TASTE_TITLES;
    },
    observe(s: VideoStat): void {
      if (s.dismissedAt && dismissed.length < TASTE_TITLES) dismissed.push(s.title);
      if (!s.opened && s.seen > 1 && ignored.length < TASTE_TITLES) ignored.push(s.title);
    },
    async finish(videos: IDBObjectStore, before?: number): Promise<Taste> {
      const opened: string[] = []; // bound: TASTE_TITLES
      const range =
        before === undefined
          ? IDBKeyRange.lowerBound(1)
          : IDBKeyRange.bound(1, before, false, true);
      let scanned = 0;
      await walk(videos.index('openedAt'), range, 'prev', (c) => {
        const row = c.value as VideoStat;
        if (
          before === undefined ||
          (row.origin !== 'music' &&
            row.lastSeen < before &&
            (!row.dismissedAt || row.dismissedAt < before))
        )
          opened.push(row.title);
        return ++scanned < TASTE_TITLES;
      });
      return learn(opened, ignored, dismissed);
    },
  };
}

export async function readRecoChannels(
  tx: IDBTransaction,
  names: Iterable<string>,
  before?: number,
): Promise<Map<string, ChannelStat>> {
  const store = tx.objectStore(CHANNELS);
  const stats = await Promise.all(
    [...new Set(names)].filter(Boolean).map((n) => done<ChannelStat | undefined>(store.get(n))),
  );
  return new Map(
    stats.flatMap((c) => (c && (before === undefined || c.lastSeen < before) ? [[c.name, c]] : [])),
  ); // bound: distinct supplied names
}
