// The volume boost's setting, handed to the MAIN-world audio stage (`youtube/gain.ts`) on <html ytenrich-gain>.
import { GAIN_ATTR } from '../../shared/volume.ts';
import type { Feature } from '../features.ts';

/** Also called by the top bar's slider while it is dragged, before the setting is saved. */
export const writeGain = (percent: number): void =>
  document.documentElement.setAttribute(GAIN_ATTR, String(percent / 100));

export const volume: Feature = {
  id: 'volume',
  start(rt) {
    const write = (): void => writeGain(rt.settings.get().volumeBoost);
    write();
    const off = rt.settings.subscribe(write);
    return () => {
      off();
      document.documentElement.removeAttribute(GAIN_ATTR);
    };
  },
};
