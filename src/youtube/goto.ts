// In-app navigations a route tab asks for when clicked (`wm/controller.ts`): YouTube's own links and controls, so
// the router, the kept video and Back keep working. Each answers whether YouTube took it.

import { searchYouTube } from './masthead.ts';
import { navigateChannel, navigateWatch } from './open.ts';
import { HOME_LINK } from './selectors.ts';

const click = (selector: string): boolean => {
  const el = document.querySelector<HTMLElement>(selector);
  el?.click();
  return Boolean(el);
};

/** Home: the masthead's logo link. */
export const goHome = (): boolean => click(HOME_LINK);

/** A search's results, typed into YouTube's own box (hidden or not); without the box (not rendered yet), a page load
 * of the results. */
export const goSearch = (query: string): boolean => {
  if (searchYouTube(query)) return true;
  location.assign(`/results?search_query=${encodeURIComponent(query)}`);
  return true;
};

/** The kept video back on its watch page (the miniplayer's own expand), else `href` through the router. */
export const goWatch = (href: string | undefined): boolean =>
  click('ytd-miniplayer .ytp-miniplayer-expand-watch-page-button') ||
  Boolean(href && navigateWatch(href));

/** A channel's page by its id: a link to it on the page if there is one, else through the router, else a page load. */
export const goChannel = (id: string): boolean => {
  const path = `/channel/${id}`;
  if (click(`a[href="${CSS.escape(path)}"]`) || navigateChannel(`https://www.youtube.com${path}`))
    return true;
  location.assign(path);
  return true;
};
