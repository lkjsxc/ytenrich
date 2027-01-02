// One cursor per legacy store. Apply every change to a video before writing or moving it:
// concurrent cursor updates would each overwrite the others with the original row.
import { addChannel, isCountName } from '../shared/stats-rules.ts';
import type { ChannelStat, Origin, VideoStat } from '../shared/types.ts';
import { BASES, storeOf } from './origin.ts';

export function upgradeOrigins(tx: IDBTransaction, version: number): void {
  // Bound by distinct channels in the old video store, only needed before v2.
  const channels = {
    youtube: new Map<string, ChannelStat>(),
    music: new Map<string, ChannelStat>(),
  };
  function upgradeVideo(v: VideoStat, origin: Origin): void {
    if (version < 3 && isCountName(v.channel)) v.channel = '';
    if (version < 2) {
      v.openedAt ??= v.opened ? v.lastSeen : 0;
      if (v.channel) {
        const map = channels[origin];
        const prev = map.get(v.channel);
        const delta = {
          seen: v.seen,
          videos: 1,
          opened: v.opened,
          dismissed: v.dismissedAt ? 1 : 0,
        };
        const next = addChannel(prev, v.channel, v.lastSeen, delta);
        next.lastSeen = Math.max(prev?.lastSeen ?? 0, v.lastSeen);
        map.set(v.channel, { ...next, origin });
      }
    }
    // Before v4 only the latest open was retained.
    if (version < 4 && v.opened > 0)
      tx.objectStore(storeOf('opens', origin)).put({
        id: `legacy:${v.id}`,
        video: v.id,
        origin,
        time: v.openedAt ?? v.lastSeen,
      });
  }
  for (const name of BASES) {
    if ((name === 'opens' && version < 4) || (name === 'channels' && version < 2)) continue;
    const req = tx.objectStore(name).openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (!c) {
        if (name === 'videos' && version < 2)
          for (const origin of ['youtube', 'music'] as const) {
            const store = tx.objectStore(storeOf('channels', origin));
            for (const row of channels[origin].values()) store.put(row);
          }
        return;
      }
      const raw = c.value;
      if (name === 'channels' && version < 3 && isCountName(raw.name)) {
        c.delete();
        c.continue();
        return;
      }
      const save = (music: boolean): void => {
        const origin = music ? 'music' : 'youtube';
        if (name === 'videos') upgradeVideo(raw, origin);
        const row = { ...raw, origin };
        if (music) {
          tx.objectStore(storeOf(name, origin)).put(row);
          c.delete();
        } else c.update(row);
        c.continue();
      };
      if (name === 'opens' && raw.origin === undefined) {
        const get = tx.objectStore('videos').get(raw.video);
        get.onsuccess = () => {
          if (get.result) save(get.result.origin === 'music');
          else {
            const music = tx.objectStore('music-videos').get(raw.video);
            music.onsuccess = () => save(Boolean(music.result));
          }
        };
      } else save(raw.origin === 'music');
    };
  }
}
