// The volume boost and Even out loudness, handed to the MAIN-world audio stage (`youtube/gain.ts`) on <html
// ytenrich-gain> and <html ytenrich-gain-auto>.
import { GAIN_ATTR, GAIN_AUTO_ATTR } from '../../shared/volume.ts';
import type { Feature } from '../features.ts';

/** Also called by the top bar's slider while it is dragged, before the setting is saved. */
export const writeGain = (percent: number): void =>
  document.documentElement.setAttribute(GAIN_ATTR, String(percent / 100));
/** Also called by the top bar's switch, at once. */
export const writeAuto = (on: boolean): void => {
  document.documentElement.toggleAttribute(GAIN_AUTO_ATTR, on);
};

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
