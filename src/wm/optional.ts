// Optional native views: their tab shows only while YouTube has the element (playlist, chapters, YouTube Music's
// player and Up next), and a view
// that is new to the defaults is added once to layouts saved before it existed.
import type { ViewDef } from '../views/registry.ts';
import { onSlotToggle, resolveSlot } from '../youtube/slots.ts';
import * as L from './layout.ts';

const INTRODUCED_KEY = 'introduced';
/** Views added to the presets after layouts could already be saved: [view, the view whose pane it joins, behind
 * it (instead of just in front of it)]. In front, it takes the front tab's place only from that view. */
const LATE: readonly (readonly [string, string, boolean?])[] = [
  ['recommended', 'videos'],
  ['playlist', 'recommended'],
  ['chapters', 'details', true],
  ['lyrics', 'queue', true], // YouTube Music: until 0.2.12 Up next held the app's own Lyrics and Related tabs
  ['related', 'lyrics', true],
  ['recommended-channels', 'recommended'], // 0.2.27: Home lists the Videos, so Channels opens beside it
  ['notifications', 'history', true], // 0.2.32: the bell's list in a tile (owner, Post 288283)
];

/** The child whose room child `i` is drawn in: itself, or the sibling a child that is not `kept` hands its room to. */
const taker = (kept: readonly boolean[], i: number): number =>
  Math.max(kept.lastIndexOf(true, i), kept.indexOf(true, i));

/** `node` with the room of every pane that holds only `gone` views handed to the sibling before it (after it, for
 * a first child): the others keep their sizes when it is dropped (the guide stays as wide when the player's column
 * goes, instead of every pane growing in proportion). */
function yieldRoom(node: L.LayoutNode, gone: readonly string[]): L.LayoutNode {
  if (node.type === 'pane') return node;
  const empty = (n: L.LayoutNode): boolean =>
    n.type === 'pane' ? n.tabs.every((t) => gone.includes(t)) : n.children.every(empty);
  const kept = node.children.map((c) => !empty(c));
  const sizes = [...node.sizes];
  kept.forEach((keep, i) => {
    const to = keep ? -1 : taker(kept, i);
    if (to < 0) return;
    sizes[to] = (sizes[to] ?? 0) + (sizes[i] ?? 0);
    sizes[i] = 0;
  });
  return { ...node, children: node.children.map((c) => yieldRoom(c, gone)), sizes };
}

/** `root` after the line at `index` of its drawn split `s` was dragged, leaving `a` and `b` beside it. `s` may lack
 * children of the stored split, or hold those of a split inside it: a stored child gets the room now drawn for it,
 * shared in proportion with those that handed it theirs, so they come back beside it at the same part. */
export function resizeDrawn(
  root: L.LayoutNode,
  s: L.SplitNode,
  index: number,
  a: number,
  b: number,
): L.LayoutNode {
  const now = s.sizes.map((z, i) => (i === index ? a : i === index + 1 ? b : z));
  const ids = s.children.map((c) => L.panes(c).map((p) => p.id));
  const room = (n: L.LayoutNode): number => {
    const has = new Set(L.panes(n).map((p) => p.id));
    return ids.reduce((sum, of, i) => sum + (of.every((id) => has.has(id)) ? now[i]! : 0), 0);
  };
  const visit = (n: L.LayoutNode): L.LayoutNode => {
    if (n.type === 'pane') return n;
    const rooms = n.children.map(room);
    const kept = rooms.map((r) => r > 0);
    let sizes = n.sizes;
    if (kept.filter(Boolean).length > 1) {
      const total = rooms.reduce((x, y) => x + y, 0);
      const lent = rooms.map((_, to) =>
        n.sizes.reduce((sum, z, i) => sum + (taker(kept, i) === to ? z : 0), 0),
      );
      sizes = n.sizes.map((z, i) => {
        const to = taker(kept, i);
        return ((rooms[to]! / total) * z) / lent[to]!;
      });
    }
    return { ...n, children: n.children.map(visit), sizes };
  };
  return visit(root);
}

/** `L.moveView` for a drop, whose `index` counts the tabs drawn (`shown`): the tab lands before the one drawn there,
 * or right after the last one drawn. */
export function moveDrawn(
  root: L.LayoutNode,
  shown: L.LayoutNode,
  view: L.ViewId,
  paneId: string,
  zone: L.Zone,
  index?: number,
): L.LayoutNode {
  const of = (n: L.LayoutNode) => L.panes(n).find((p) => p.id === paneId)?.tabs ?? [];
  const [stored, drawn] = [of(root), of(shown)];
  const next = drawn[index ?? 0];
  const at = next ? stored.indexOf(next) : stored.indexOf(drawn.at(-1) ?? '') + 1;
  return L.moveView(root, view, paneId, zone, index === undefined ? undefined : at);
}

export type Optional = {
  /** The layout as it should be drawn now: without the optional tabs that have nothing to show. */
  visible(root: L.LayoutNode): L.LayoutNode;
  /** A saved layout plus the late views it has never been offered. */
  introduce(root: L.LayoutNode, introduced: unknown): L.LayoutNode;
  dispose(): void;
};

/** `ticks`: the scanner's DOM ticks, which see a chapter panel come and go (the playlist only flips `hidden`). */
export function createOptional(
  views: readonly ViewDef[],
  onChange: () => void,
  ticks: (fn: () => void) => () => void,
): Optional {
  const optional = views.filter((v) => v.optional && v.slot);
  let absent = '';
  const missing = (): string[] =>
    optional.filter((v) => v.slot && !resolveSlot(v.slot)).map((v) => v.id);
  const check = (): void => {
    if (missing().join() !== absent) onChange();
  };
  const offs = optional.length ? [onSlotToggle(check), ticks(check)] : [];
  return {
    visible(root) {
      const gone = missing();
      absent = gone.join();
      return L.retainViews(yieldRoom(root, gone), { has: (v) => !gone.includes(v) }) ?? root;
    },
    introduce(root, introduced) {
      const had = Array.isArray(introduced) ? (introduced as string[]) : [];
      const late = LATE.filter(([v]) => views.some((d) => d.id === v) && !had.includes(v));
      if (!late.length) return root;
      void chrome.storage.local.set({ [INTRODUCED_KEY]: [...had, ...late.map(([v]) => v)] });
      let next = root;
      for (const [view, beside, behind] of late) {
        const pane = L.paneOfView(next, beside);
        if (!pane || L.paneOfView(next, view)) continue;
        const at = pane.tabs.indexOf(beside) + (behind ? 1 : 0);
        next = L.moveView(next, view, pane.id, 'center', at);
        if (behind || pane.active !== beside) next = L.activate(next, pane.active);
      }
      return next;
    },
    dispose: () => offs.forEach((off) => off()),
  };
}
export { INTRODUCED_KEY };
