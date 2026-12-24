// The top bar's icons, one set, lava89's (its shared/icons.ts: search, bell, user, plus): a 24-unit grid filled from about 3
// to 21, outline, round ends, drawn at 18px (topbar.css) with the 1.5px line of the tiles' own icons (`shared/icons.ts`).
// YouTube's drawings differ in weight and in how much of their box they fill, so its controls are drawn here too.
import { svg } from '../shared/h.ts';

const icon = (...paths: string[]): SVGElement =>
  svg(
    'svg',
    {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    ...paths.map((d) => svg('path', { d })),
  );
/** A circle as a path, so that every icon is the same kind of drawing. */
const ring = (x: number, y: number, r: number): string =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

export const guideIcon = (): SVGElement => icon('M3.5 6h17M3.5 12h17M3.5 18h17');
/** A quarter unit off the middle: at 18px its two lines then fill whole pixels instead of smearing over two. */
export const plusIcon = (): SVGElement => icon('M11.67 4.33V19M4.33 11.67H19');
export const searchIcon = (): SVGElement => icon(ring(10.5, 10.5, 7), 'M15.8 15.8 20.5 20.5');

/** What the speaker says: silent (muted, or 0%), quiet (under half) or loud. */
export type Loudness = 'off' | 'low' | 'high';
export const loudnessOf = (percent: number, muted: boolean): Loudness =>
  muted || percent <= 0 ? 'off' : percent < 50 ? 'low' : 'high';
const WAVES: Readonly<Record<Loudness, string>> = {
  off: 'M14.5 8.4l7.2 7.2M21.7 8.4l-7.2 7.2',
  low: 'M15 8.8a4.6 4.6 0 0 1 0 6.4',
  high: 'M15 8.8a4.6 4.6 0 0 1 0 6.4M17.9 5.6a9 9 0 0 1 0 12.8',
};
export const speakerIcon = (level: Loudness): SVGElement =>
  icon('M11 4.5 6.5 8.8H2.5v6.4h4l4.5 4.3z', WAVES[level]);

export const bellIcon = (): SVGElement =>
  icon('M6 15v-5a6 6 0 0 1 12 0v5l2 2H4z', 'M9.8 20.2a2.3 2.3 0 0 0 4.4 0');
/** A toothed wheel's outline: `n` teeth between two radii. */
const teeth = (n: number, outer: number, inner: number): string => {
  const half = Math.PI / n;
  const at = (r: number, a: number): string =>
    `${(12 + r * Math.cos(a)).toFixed(2)} ${(12 + r * Math.sin(a)).toFixed(2)}`;
  const tooth = (_: unknown, k: number): string => {
    const mid = 2 * half * k - Math.PI / 2;
    return `${at(inner, mid - half * 0.5)}L${at(outer, mid - half * 0.3)}L${at(outer, mid + half * 0.3)}L${at(inner, mid + half * 0.5)}`;
  };
  return `M${Array.from({ length: n }, tooth).join('L')}Z`;
};
/** Signed out, YouTube's settings (theme, language, help). A gear: its ⋮ beside every tile's … said nothing. */
export const gearIcon = (): SVGElement => icon(teeth(8, 9.4, 7), ring(12, 12, 2.8));
/** The account while it has no picture. */
export const faceIcon = (): SVGElement => icon(ring(12, 8, 4), 'M4.5 20.5a7.5 7.5 0 0 1 15 0');

/** The logo's red mark, where YouTube's drawing has it, until YouTube's own (with the wordmark) is there to copy. */
export const logoMark = (): SVGElement =>
  svg(
    'svg',
    { viewBox: '0 0 93 20' },
    svg('rect', { width: 29, height: 20, rx: 5, fill: '#FF0033' }),
    svg('path', { d: 'M19 10 11.5 5.75v8.5z', fill: '#fff' }),
  );
