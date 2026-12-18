// What an empty Recommended list says instead of cards.
import { h } from '../shared/h.ts';
import type { RecoQuery } from '../shared/types.ts';
import type { ViewEnv } from './registry.ts';

/** Why a list is empty, in words for its query; `start` when it has nothing at all. */
export function emptyNote(
  env: ViewEnv,
  q: RecoQuery | null,
  start?: () => HTMLElement,
): HTMLElement {
  const p = (text: string): HTMLElement => h('p', { class: 'muted' }, text);
  if (!env.settings.get().statsEnabled)
    return p('This list is built from stats, which are off (see the Stats tab).');
  if (!q)
    return p(
      env.channel
        ? 'This tab lists the channel of the page you are on. Open a video or a channel.'
        : 'This tab follows the channel of the YouTube page it is on.',
    );
  if (q.text) return p(`Nothing here matches “${q.text}”.`);
  if (q.channel)
    return p(`Nothing of ${q.channel} yet. Its videos collect here as YouTube shows them to you.`);
  if (q.kinds.includes('live'))
    return p(
      'Nothing on air. Live streams YouTube shows you on your pages collect here for as long as they seem live.',
    );
  // `start` is about having no record at all, which an empty Shorts or Mix list does not show.
  return (
    (q.kinds.includes('video') ? start?.() : undefined) ??
    p('Nothing yet. Recommendations YouTube puts on your pages collect here until you open them.')
  );
}
