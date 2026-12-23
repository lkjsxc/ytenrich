// The top bar's icons, one set: 24-unit grid, outline, one stroke, round ends, drawn at 20px (topbar.css). YouTube's own
// drawings differ in weight and in how much of their box they fill, so its bell and ⋮ are drawn here too.
import { svg } from '../shared/h.ts';

const icon = (...parts: SVGElement[]): SVGElement =>
  svg(
    'svg',
    {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    ...parts,
  );
const path = (d: string): SVGElement => svg('path', { d });
const dot = (cy: number): SVGElement =>
  svg('circle', { cx: 12, cy, r: 1.1, fill: 'currentColor', 'stroke-width': 1.2 });

export const guideIcon = (): SVGElement => icon(path('M4 6.5h16M4 12h16M4 17.5h16'));
export const plusIcon = (): SVGElement => icon(path('M12 5v14M5 12h14'));
export const searchIcon = (): SVGElement =>
  icon(svg('circle', { cx: 10.5, cy: 10.5, r: 6.5 }), path('M15.3 15.3 20 20'));
export const speakerIcon = (): SVGElement =>
  icon(
    path('M3.5 9.2h3.4l4.8-4.2v14l-4.8-4.2H3.5z'),
    path('M15.2 9a4.2 4.2 0 0 1 0 6M18 6a8.5 8.5 0 0 1 0 12'),
  );
export const bellIcon = (): SVGElement =>
  icon(
    path('M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z'),
    path('M12 5.5V3.8M10.2 20.6a2.2 2.2 0 0 0 3.6 0'),
  );
export const dotsIcon = (): SVGElement => icon(dot(5.5), dot(12), dot(18.5));
/** The account while it has no picture. */
export const faceIcon = (): SVGElement =>
  icon(
    svg('circle', { cx: 12, cy: 12, r: 8.6 }),
    svg('circle', { cx: 12, cy: 10, r: 2.9 }),
    path('M6.6 18.4c1.2-2.1 3.1-3.2 5.4-3.2s4.2 1.1 5.4 3.2'),
  );

/** The logo's red mark, where YouTube's drawing has it, until YouTube's own (with the wordmark) is there to copy. */
export const logoMark = (): SVGElement =>
  svg(
    'svg',
    { viewBox: '0 0 93 20' },
    svg('rect', { width: 29, height: 20, rx: 5, fill: '#FF0033' }),
    svg('path', { d: 'M19 10 11.5 5.75v8.5z', fill: '#fff' }),
  );
