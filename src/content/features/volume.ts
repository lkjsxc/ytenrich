// The volume boost and Even out loudness, handed to the MAIN-world audio stage (`youtube/gain.ts`) on <html
// ytenrich-gain> and <html ytenrich-gain-auto>; YouTube's own volume to `youtube/player-volume.ts`.
import { GAIN_ATTR, GAIN_AUTO_ATTR, writeAuto, writeGain } from '../../shared/volume.ts';
import type { Feature } from '../features.ts';

export const volume: Feature = {
  id: 'volume',
  start(rt) {
    const write = (): void => {
      writeGain(rt.settings.get().volumeBoost);
      writeAuto(rt.settings.get().volumeAuto);
    };
    write();
    const off = rt.settings.subscribe(write);
    return () => {
      off();
      document.documentElement.removeAttribute(GAIN_ATTR);
      document.documentElement.removeAttribute(GAIN_AUTO_ATTR);
    };
  },
};
