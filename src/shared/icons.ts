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
