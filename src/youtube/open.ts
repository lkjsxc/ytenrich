// Own cards first try a matching native anchor (views/open.ts). The bridge covers videos absent from the DOM.
// A transient DOM node carries one URL and an acknowledgement; there is no retained request collection.
import { SITE } from './site.ts';

/** A video or playlist (`/watch?…`) through YouTube's router (`bridge.ts`); false when it did not take it. */
export const navigateWatch = (href: string): boolean => request(href, 'ytenrich-navigate-watch');
/** A channel's page (`/channel/UC…`) through YouTube's router; false when it did not take it. */
export const navigateChannel = (href: string): boolean =>
  request(href, 'ytenrich-navigate-channel');

function request(href: string, type: string): boolean {
  if (SITE !== 'youtube' || location.hostname !== 'www.youtube.com' || !document.body) return false;
  const link = document.createElement('a');
  link.href = href;
  link.hidden = true;
  link.setAttribute('ytenrich-navigation', 'request');
  document.body.append(link);
  try {
    link.dispatchEvent(new Event(type, { bubbles: true }));
    return link.getAttribute('ytenrich-navigation') === 'accepted';
  } finally {
    link.remove();
  }
}
