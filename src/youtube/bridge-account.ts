// MAIN world: whether someone is signed in, and YouTube's top-right controls, from the page's inline data as soon as the
// parser has run it (measured 2026-12-24: 0.3 s and 0.65 s into Home, where YouTube draws its Sign in at 1.2-2.8 s).
// Handed to the content script as JSON on `<html>` (`account-data.ts`): labels and the avatar's address, which
// the page shows anyway. Watches the parser only until the document is parsed.
import { ACCOUNT_ATTR, controlsIn, type EarlyAccount } from './account-data.ts';

type Page = {
  ytcfg?: { get?: (key: string) => unknown };
  ytInitialData?: unknown;
};

const page = window as unknown as Page;
let told = '';
/** Whether everything there is to know has been told. */
const tell = (): boolean => {
  try {
    const signedIn = page.ytcfg?.get?.('LOGGED_IN');
    if (typeof signedIn !== 'boolean') return false;
    const controls = controlsIn(page.ytInitialData);
    const json = JSON.stringify({ signedIn, controls } satisfies EarlyAccount);
    if (json !== told) document.documentElement.setAttribute(ACCOUNT_ATTR, (told = json));
    return controls !== null;
  } catch {
    return true; // not the page data known here: YouTube's own controls, once drawn, still serve
  }
};

const parsing = new MutationObserver(() => tell() && parsing.disconnect());
parsing.observe(document, { childList: true, subtree: true });
document.addEventListener('DOMContentLoaded', () => (tell(), parsing.disconnect()), { once: true });
