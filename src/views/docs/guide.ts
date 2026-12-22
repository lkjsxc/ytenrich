// The guide's parts in reading order (Gemini drafted the text from README.md, PRIVACY.md, the settings and the keys;
// checked against the code on 2026-12-22).
import { type Part, parseGuide } from './parse.ts';
import lists from './text-lists.ts';
import more from './text-more.ts';
import start from './text-start.ts';
import watch from './text-watch.ts';

export const GUIDE: readonly Part[] = parseGuide([start, watch, lists, more].join('\n'));
