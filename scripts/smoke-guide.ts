// The guide's open sections (You, Subscriptions; signed in only) stay out of sight unless the guide is a tile in front:
// YouTube sets `visibility: visible` on their entries. Signed out there are none, so one is folded into YouTube's own
// guide answer, from its own entries, and YouTube draws it.
import { guideButton, launch, tabs } from './smoke-lib.ts';

type Entry = { guideEntryRenderer?: object };
type Section = { guideSectionRenderer?: { items: object[] } };

const { ctx, page, errors } = await launch(
  { introDone: true },
  { desktopUa: true, width: 1740, height: 1020, dark: true },
);
await page.route('**/youtubei/v1/guide*', async (route) => {
  const response = await route.fetch();
  const json = (await response.json()) as { items?: Section[] };
  const first = json.items?.find((s) => s.guideSectionRenderer)?.guideSectionRenderer;
  const own = (json.items ?? [])
    .flatMap((s) => (s.guideSectionRenderer?.items ?? []) as Entry[])
    .filter((e) => e.guideEntryRenderer);
  first?.items.push({
    guideCollapsibleSectionEntryRenderer: {
      headerEntry: own[0],
      expanderIcon: { iconType: 'EXPAND' },
      collapserIcon: { iconType: 'COLLAPSE' },
      sectionItems: own.slice(0, 4),
    },
  });
  await route.fulfill({ response, json });
});
const SECTION = 'ytd-guide-collapsible-section-entry-renderer';
/** The section's entries a person sees now. */
const seen = () =>
  page.evaluate(
    (s) =>
      [...document.querySelectorAll(`${s} #section-items ytd-guide-entry-renderer`)].filter((e) =>
        e.checkVisibility({ visibilityProperty: true }),
      ).length,
    SECTION,
  );
await page.goto('https://www.youtube.com/', { waitUntil: 'domcontentloaded', timeout: 30_000 });
await page.waitForSelector(`${SECTION}[is-expanded]`, { state: 'attached', timeout: 20_000 });
await page.waitForTimeout(1500);
const has = async (): Promise<boolean> => (await tabs(page)).split('|').includes('guide');
const behind = { tab: await has(), seen: await seen() };
await guideButton(page).click(); // the guide's tab comes forward
await page.waitForTimeout(600);
const front = { tab: await has(), seen: await seen() };
/** Drawn, not only laid out: YouTube's clip on the drawer once left the tile empty (a hit test respects clips). */
const drawn = await page.evaluate((s) => {
  const entry = document.querySelector(`${s}[is-expanded] #section-items ytd-guide-entry-renderer`);
  const b = entry?.getBoundingClientRect();
  if (!entry || !b) return false;
  return entry.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
}, SECTION);
await page.screenshot({ path: 'tmp/smoke-guide-front.png' });
await guideButton(page).click(); // and closes
await page.waitForTimeout(600);
const closed = { tab: await has(), seen: await seen() };
await page.screenshot({ path: 'tmp/smoke-guide-closed.png' });
await ctx.close();
const ok =
  behind.seen === 0 &&
  front.tab &&
  front.seen > 0 &&
  drawn &&
  !closed.tab &&
  closed.seen === 0 &&
  !errors.length;
console.log(JSON.stringify({ suite: 'guide', ok, behind, front, drawn, closed, errors }));
if (!ok) process.exitCode = 1;
