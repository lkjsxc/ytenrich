// What the top bar's buttons show: open, closed, and the speaker's state.
import { afterEach, describe, expect, it } from 'vitest';
import { loudnessOf } from '../src/wm/bar-icons.ts';
import { createFindButton } from '../src/wm/find-button.ts';
import { openPopover } from '../src/wm/menus.ts';
import { createTopBar } from '../src/wm/topbar.ts';

const MENU = `<ytd-masthead><div id="end"><div id="buttons"><ytd-topbar-menu-button-renderer><button aria-label="Settings"></button></ytd-topbar-menu-button-renderer></div></div></ytd-masthead>`;
afterEach(() => document.body.replaceChildren());

describe('top bar buttons', () => {
  it('looks pressed while its menu is open, until YouTube closes it', () => {
    const doc = new DOMParser().parseFromString(MENU, 'text/html');
    document.body.append(document.importNode(doc.body.firstElementChild as Element, true));
    const bar = createTopBar(() => true);
    bar.show(true, document.createElement('i'), document.createElement('b'));
    const gear = bar.el.querySelector<HTMLButtonElement>('.end > button');
    expect(gear?.getAttribute('aria-label')).toBe('Settings');
    expect(gear?.title).toBe('YouTube: Settings'); // ytenrich has settings of its own
    expect(gear?.getAttribute('aria-expanded')).toBe('false');
    gear?.click();
    expect(gear?.getAttribute('aria-expanded')).toBe('true');
    window.dispatchEvent(new Event('iron-overlay-closed'));
    expect(gear?.getAttribute('aria-expanded')).toBe('false');
    bar.dispose();
  });
  it('closes the search panel on a second press of its button, which looks pressed meanwhile', () => {
    const layer = document.createElement('div');
    let close: (() => void) | undefined;
    const find = createFindButton(
      (from) => {
        if (close) return close();
        const panel = document.createElement('div');
        close = openPopover(layer, from, panel, () => (close = undefined), true);
      },
      () => undefined,
    );
    document.body.append(layer, find.el);
    const button = find.el.querySelector<HTMLButtonElement>('[aria-label=Search]');
    const press = (): void => {
      button?.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }));
      button?.click();
    };
    press();
    expect([layer.childElementCount, button?.getAttribute('aria-expanded')]).toEqual([1, 'true']);
    press();
    expect([layer.childElementCount, button?.getAttribute('aria-expanded')]).toEqual([0, 'false']);
    find.dispose();
  });
  it('says with the speaker whether the sound is off, low or up', () => {
    const at = (percent: number, muted = false) => loudnessOf(percent, muted);
    expect([at(100, true), at(0), at(20), at(50), at(400)]).toEqual([
      'off',
      'off',
      'low',
      'high',
      'high',
    ]);
  });
});
