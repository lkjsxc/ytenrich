// Claude's search strip presentation: native links, no image requests or reordering.
import { h } from '../shared/h.ts';
import { extractItem } from '../youtube/extract.ts';
import type { SearchPicksFrame } from './search-results.ts';

const STRIP = 'ytenrich-search-picks';
const OUTLINE = 'ytenrich-search-jump';
const WHY = 'Ranked from your viewing on this device. Nothing leaves your browser.';
const OUTLINE_MS = 1200;
const ROW_LIMIT = 4;
type PickRow = {
  readonly index: number;
  readonly native: SearchPicksFrame['native'][number];
};

export function searchPickRows(frame: SearchPicksFrame): PickRow[] {
  const rows: PickRow[] = []; // bound: ranking.picks (5)
  const ids = new Set<string>(); // bound: ranking.picks
  for (const p of frame.ranking.picks) {
    const i = p.nativeIndex;
    const n = i === null ? undefined : frame.native[i];
    if (
      i === null ||
      i < 3 ||
      !n ||
      !p.eligible ||
      n.dismissed ||
      n.el.hasAttribute('ytenrich-dismissed') ||
      !n.href ||
      n.hit.id !== p.hit.id ||
      ids.has(n.hit.id)
    )
      continue;
    ids.add(n.hit.id);
    rows.push({ index: i, native: n });
  }
  return rows.length >= 2 ? rows.slice(0, ROW_LIMIT) : [];
}

/** Hide only a trailing whitespace-delimited hashtag run; retain the full native title for the tooltip. */
export function searchPickTitle(title: string): string {
  return title.replace(/(?:^|\s)#[^\s#]+(?:\s+#[^\s#]+)*\s*$/u, '').trimEnd() || title;
}

export function createSearchPicksRenderer(): (frame: SearchPicksFrame | null) => void {
  let strip: HTMLElement | null = null;
  let nav: number | undefined;
  let revision = -1;
  let hiddenNav: number | undefined;
  let root: Element | null = null;
  let marked: Element | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clearMark = (): void => {
    clearTimeout(timer);
    marked?.removeAttribute(OUTLINE);
    marked = null;
  };
  const remove = (): void => {
    strip?.remove();
    strip = null;
    root = null;
    clearMark();
  };

  function jump(row: PickRow): void {
    const { el, hit, href } = row.native;
    const live = extractItem(el);
    if (
      !root?.contains(el) ||
      el.hasAttribute('ytenrich-dismissed') ||
      live?.id !== hit.id ||
      live.anchor.getAttribute('href') !== href
    )
      return;
    clearMark();
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    el.setAttribute(OUTLINE, '');
    marked = el;
    timer = setTimeout(clearMark, OUTLINE_MS);
  }

  // The existing section and keyed rows stay mounted across continuation revisions.
  // No native result is moved, and focus is retained on an unchanged row/control.
  function renderSearchPicks(frame: SearchPicksFrame | null): void {
    if (!frame) {
      remove();
      return;
    }
    if (nav !== frame.nav) {
      remove();
      nav = frame.nav;
      hiddenNav = undefined;
      revision = -1;
    }
    if (frame.revision < revision) return;
    revision = frame.revision;
    const rows = searchPickRows(frame);
    if (hiddenNav === nav || !rows.length) {
      remove();
      return;
    }
    if (root !== frame.root || !strip?.isConnected) {
      remove();
      root = frame.root;
      const hide = (): void => {
        hiddenNav = nav;
        remove();
      };
      strip = h(
        'section',
        { [STRIP]: true, role: 'region', 'aria-label': 'For you' },
        h(
          'div',
          { class: 'yte-search-head' },
          h('span', { title: WHY }, 'For you'),
          h('button', { type: 'button', onclick: hide }, 'Hide'),
        ),
        h('ul', { class: 'yte-search-list' }),
      );
      root.prepend(strip);
    }
    const list = strip.querySelector('ul')!;
    // Reuse an unchanged row by its full native occurrence identity and displayed data.
    const existing = new Map([...list.children].map((el) => [el.getAttribute('data-key'), el]));
    const next: Element[] = [];
    for (const row of rows) {
      const { index, native } = row;
      const { hit, href } = native;
      const kind = hit.kind === 'short' ? 'Short' : hit.kind === 'mix' ? 'Mix' : '';
      const key = JSON.stringify([index, hit.id, href, hit.title, hit.channel, hit.kind]);
      const prior = existing.get(key);
      if (prior) {
        // Refresh the jump closure even if YouTube recycled the native node with the same id.
        const button = prior.querySelector('button')!;
        button.onclick = () => jump(row);
        next.push(prior);
        continue;
      }
      const pos = index + 1;
      const button = h('button', { type: 'button', title: `Jump to result ${pos}` }, `↓ ${pos}`);
      button.onclick = () => jump(row);
      next.push(
        h(
          'li',
          { 'data-key': key },
          h('a', { class: 'yte-search-title', href, title: hit.title }, searchPickTitle(hit.title)),
          h(
            'span',
            { class: 'yte-search-meta' },
            hit.channel ? h('span', { class: 'yte-search-channel' }, hit.channel) : null,
            kind
              ? h('span', { class: 'yte-search-kind' }, hit.channel ? ` · ${kind}` : kind)
              : null,
          ),
          button,
        ),
      );
    }
    for (const el of [...list.children]) if (!next.includes(el)) el.remove();
    for (const [i, el] of next.entries()) {
      if (list.children[i] !== el) list.insertBefore(el, list.children[i] ?? null);
    }
  }
  return renderSearchPicks;
}
