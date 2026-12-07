import { svg } from './h.ts';

// "Not interested" mark, shared by the button on YouTube's tiles and the one in Recommended.
export const dismissIcon = (): SVGElement =>
  svg(
    'svg',
    { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2 },
    svg('circle', { cx: 12, cy: 12, r: 8.5 }),
    svg('path', { d: 'M6 6l12 12' }),
  );

const stroke = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2 };
const round = { 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };

export const replayIcon = (): SVGElement =>
  svg(
    'svg',
    { ...stroke, ...round },
    svg('path', { d: 'M4.5 12a7.5 7.5 0 1 0 2.3-5.4' }),
    svg('path', { d: 'M4.5 4.5v4.6h4.6' }),
  );

export const closeIcon = (): SVGElement =>
  svg('svg', { ...stroke, ...round }, svg('path', { d: 'M6.5 6.5l11 11M17.5 6.5l-11 11' }));

/** What a list shows (its filters): three sliders. Not ▶, which reads as play next to videos (LOOK, 2026-12-08). */
export const filterIcon = (): SVGElement =>
  svg(
    'svg',
    { ...stroke, ...round },
    svg('path', { d: 'M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1' }),
    svg('circle', { cx: 15, cy: 7, r: 2 }),
    svg('circle', { cx: 9, cy: 12, r: 2 }),
    svg('circle', { cx: 17, cy: 17, r: 2 }),
  );
