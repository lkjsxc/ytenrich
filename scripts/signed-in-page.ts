// A signed-in top right without an account: YouTube's documents are served with `LOGGED_IN` true and the controls a
// signed-in page names (field names measured 2026-12-24), so YouTube itself draws Create, the bell and an avatar. Their
// menus open and stay on the spinner: nobody is signed in, and nothing is sent that a signed-out page would not send.
import type { Page } from 'playwright';

const named = (label: string) => ({
  accessibility: { accessibilityData: { label } },
  tooltip: label,
});
const opens = (kind: string) => ({
  commandMetadata: {
    webCommandMetadata: { sendPost: true, apiUrl: '/youtubei/v1/account/account_menu' },
  },
  signalServiceEndpoint: {
    signal: 'GET_ACCOUNT_MENU',
    actions: [
      {
        openPopupAction: {
          popup: {
            multiPageMenuRenderer: {
              style: `MULTI_PAGE_MENU_STYLE_TYPE_${kind}`,
              showLoadingSpinner: true,
            },
          },
          popupType: 'DROPDOWN',
          beReused: true,
        },
      },
    ],
  },
});
/** YouTube's own channel picture. */
const FACE =
  'https://yt3.ggpht.com/ytc/AIdro_mKzklyPPhghBJQH5H3HpZ108YcE618DBRLAvRUD1AjKNw=s88-c-k-c0x00ffffff-no-rj';
const CONTROLS = [
  {
    buttonRenderer: {
      style: 'STYLE_DEFAULT',
      text: { runs: [{ text: 'Create' }] },
      icon: { iconType: 'ADD' },
    },
  },
  {
    notificationTopbarButtonRenderer: {
      icon: { iconType: 'NOTIFICATIONS_CAIRO' },
      style: 'NOTIFICATION_BUTTON_STYLE_TYPE_DEFAULT',
      ...named('Notifications'),
      menuRequest: opens('NOTIFICATIONS'),
    },
  },
  {
    topbarMenuButtonRenderer: {
      avatar: { thumbnails: [{ url: FACE, width: 88, height: 88 }], ...named('Avatar image') },
      ...named('Account menu'),
      menuRequest: opens('ACCOUNT'),
    },
  },
];

/** Where the JSON array that starts at `from` ends. */
function arrayEnd(s: string, from: number): number {
  let depth = 0;
  let quoted = false;
  for (let i = from; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '\\') i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) return i + 1;
  }
  return from;
}

export const asSignedIn = (page: Page): Promise<unknown> =>
  page.route('https://www.youtube.com/**', async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const response = await route.fetch();
    let body = await response.text();
    const at = body.indexOf('"topbarButtons":[');
    if (at > 0) {
      const from = body.indexOf('[', at);
      body = body.slice(0, from) + JSON.stringify(CONTROLS) + body.slice(arrayEnd(body, from));
    }
    await route.fulfill({
      response,
      body: body.replaceAll('"LOGGED_IN":false', '"LOGGED_IN":true'),
    });
  });
