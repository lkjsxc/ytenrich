// New tab page: `+` opens it as a tab, and picking a card turns that tab into the chosen view. As lava89's: it starts
// with its filter (no heading); empty, ytenrich's views then YouTube's parts of the page under one quiet label; typed,
// one ranked list (a title that starts with the text, then one that holds it, then a hint).
import { h, replaceChildren } from '../shared/h.ts';

export const NEW_TAB = 'new';
export type Choice = {
  readonly kind: string;
  readonly title: string;
  readonly hint: string;
  /** Native YouTube part: exists once, so picking it while open elsewhere moves it here. */
  readonly native: boolean;
  readonly open: boolean;
};
export type LauncherApi = {
  choices(): readonly Choice[];
  pick(kind: string): void;
  close(): void;
};
export type Launcher = { update(): void; focus(): void; dispose(): void };

export function mountLauncher(el: HTMLElement, api: LauncherApi): Launcher {
  const list = h('div');
  const shown = (): Choice[] => {
    const words = filter.value.toLowerCase().split(/\s+/).filter(Boolean);
    const text = words.join(' ');
    const rank = (c: Choice): number => {
      const t = c.title.toLowerCase();
      return t.startsWith(text) ? 0 : t.includes(text) ? 1 : 2;
    };
    const hits = api
      .choices()
      .filter((c) => words.every((w) => `${c.title} ${c.hint}`.toLowerCase().includes(w)));
    return text
      ? hits
          .map((c, i) => ({ c, i }))
          .sort((x, y) => rank(x.c) - rank(y.c) || x.i - y.i)
          .map((x) => x.c)
      : hits;
  };
  const card = (c: Choice, first: boolean): HTMLElement =>
    h(
      'button',
      { class: first ? 'ncard first' : 'ncard', onclick: () => api.pick(c.kind) },
      h('b', null, c.title),
      h('span', { class: 'muted' }, c.hint),
      c.native && c.open ? h('span', { class: 'badge' }, 'open elsewhere · moves here') : null,
      !c.native && c.open ? h('span', { class: 'badge' }, 'opens another') : null,
    );
  const update = (): void => {
    const all = shown();
    const grid = (items: Choice[]): HTMLElement =>
      h(
        'div',
        { class: 'ngrid' },
        items.map((c) => card(c, c === all[0] && filter.value !== '')),
      );
    const own = all.filter((c) => !c.native);
    const page = all.filter((c) => c.native);
    replaceChildren(
      list,
      filter.value
        ? grid(all)
        : [
            own.length ? grid(own) : null,
            page.length ? [h('p', { class: 'ngroup' }, 'This YouTube page'), grid(page)] : null,
          ],
      all.length ? null : h('p', { class: 'muted' }, 'No view matches.'),
    );
  };
  const filter = h('input', {
    type: 'search',
    class: 'wide',
    placeholder: 'What should this tab show?',
    oninput: update,
    onkeydown: (e) => {
      const key = (e as KeyboardEvent).key;
      const first = shown()[0];
      if (key === 'Enter' && first) api.pick(first.kind);
      if (key === 'Escape') api.close();
    },
  });
  el.classList.add('launcher');
  el.replaceChildren(filter, list);
  update();
  return { update, focus: () => filter.focus(), dispose: () => undefined };
}
