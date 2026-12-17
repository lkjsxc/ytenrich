// Tiling WM on every page: a layout family per page kind, nine workspaces per family (the chips in the masthead,
// or Alt+Shift+1…9). Unmounts during fullscreen.
import { spacesKey } from '../../shared/layout-store.ts';
import { patchSettings } from '../../shared/settings.ts';
import { createDisposables } from '../../shared/signal.ts';
import type { WmFamily } from '../../shared/types.ts';
import { createWmController, type Wm } from '../../wm/controller.ts';
import { createFindButton } from '../../wm/find-button.ts';
import { familyOf } from '../../wm/presets.ts';
import { createProjector } from '../../wm/projector.ts';
import { parseActive } from '../../wm/spaces.ts';
import { createSpacesBar } from '../../wm/spaces-bar.ts';
import { createWmStore } from '../../wm/store.ts';
import { createTopBar } from '../../wm/topbar.ts';
import { createVolumeButton } from '../../wm/volume-button.ts';
import { goHome } from '../../youtube/goto.ts';
import { placeInMasthead } from '../../youtube/masthead.ts';
import { SITE } from '../../youtube/site.ts';
import { isFullscreen, liveSlots } from '../../youtube/slots.ts';
import type { Feature } from '../features.ts';
import { writeAuto, writeGain, writePlayerVolume } from './volume.ts';

export const wm: Feature = {
  id: 'wm',
  start(rt) {
    const d = createDisposables();
    const store = createWmStore();
    const projector = createProjector(rt.log); // shared by every controller of this tab
    let ready = false; // nothing is drawn before the stored layouts are known, so no default flashes first
    let ctl: Wm | undefined;
    let shown = 0; // the workspace `ctl` shows
    const picked = new Map<WmFamily, number>(); // this tab's workspace per family, once it chose one
    const active = (family: WmFamily): number =>
      picked.get(family) ?? parseActive(store.get(spacesKey(family)));
    const pick = (n: number): void => {
      const family = ctl?.family;
      if (!family || n === active(family)) return;
      picked.set(family, n);
      store.save(spacesKey(family), { active: n });
      update();
    };
    const bar = createSpacesBar(pick);
    // youtube.com only: YouTube Music keeps its own bar and box.
    const find =
      SITE === 'youtube'
        ? createFindButton(
            (from) => ctl?.find(from),
            () => ctl?.newTab(),
          )
        : undefined;
    const loud =
      SITE === 'youtube'
        ? createVolumeButton(
            writePlayerVolume,
            writeGain,
            (p) => void patchSettings({ volumeBoost: p }),
            writeAuto,
            (on) => void patchSettings({ volumeAuto: on }),
          )
        : undefined;
    const top = SITE === 'youtube' ? createTopBar(goHome, loud?.el) : undefined;
    let own = false; // ytenrich's top bar in place of YouTube's masthead
    /** The chips sit in ytenrich's bar, else in YouTube's masthead (`placeInMasthead` acts while they are out). */
    let placed = 0; // when a tick last placed the chips and read YouTube's controls
    let later = 0;
    /** From ticks (every frame while a long page scrolls): at most five times a second, the last one never lost. */
    const placeSoon = (): void => {
      const left = placed + 200 - performance.now();
      if (left <= 0) (placed = performance.now()), place();
      else later ||= window.setTimeout(() => ((later = 0), placeSoon()), left);
    };
    const place = (): void => {
      if (own) top?.sync();
      else placeInMasthead(bar.el);
    };

    function update(): void {
      if (!ready) return;
      const on = rt.settings.get().wmEnabled && !isFullscreen();
      const family = on ? (rt.playback.kept.get() ? 'watch' : familyOf(rt.page.get().kind)) : null;
      const n = family ? active(family) : 0;
      document.documentElement.toggleAttribute('ytenrich-wm', family !== null);
      own = Boolean(family && find && top && rt.settings.get().ownSearch);
      if (find && top) top.show(own, bar.el, find.el); // before the controller measures the room above it
      if (ctl && (ctl.family !== family || shown !== n)) ctl.dispose(), (ctl = undefined);
      // The next controller takes the projected elements over in the same task, before a frame is drawn.
      if (family && !ctl)
        ctl = createWmController(rt, family, store.space(family, (shown = n)), projector);
      else ctl?.refresh();
      if (!family) projector.release();
      place();
      bar.show(n);
      find?.show(own);
      loud?.set(rt.settings.get().volumeBoost, rt.settings.get().volumeAuto);
    }
    const onKey = (e: KeyboardEvent): void => {
      if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
      const digit = /^Digit([1-9])$/.exec(e.code)?.[1];
      if (!digit) return;
      e.preventDefault();
      pick(Number(digit));
    };
    void store.ready.then(() => {
      ready = true;
      update();
    });
    d.add(rt.settings.subscribe(update));
    d.add(rt.page.subscribe(update));
    d.add(rt.playback.kept.subscribe(update));
    d.add(rt.playback.held.subscribe(update)); // the Player tab's mark
    d.add(
      rt.scanner.onTick(() => {
        placeSoon(); // the masthead and player container can render after navigation completion
        projector.reconcile();
      }),
    );
    d.add(liveSlots(rt.scanner.onTick));
    document.addEventListener('fullscreenchange', update);
    window.addEventListener('keydown', onKey, true);
    d.add(() => {
      clearTimeout(later);
      document.removeEventListener('fullscreenchange', update);
      window.removeEventListener('keydown', onKey, true);
      ctl?.dispose();
      projector.dispose();
      store.dispose();
      bar.dispose();
      find?.dispose();
      top?.dispose();
      loud?.dispose();
    });
    return d.dispose;
  },
};
