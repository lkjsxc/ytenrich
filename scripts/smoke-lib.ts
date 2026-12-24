// Shared launcher for live smokes: Chromium (Playwright's, else newest cached, or YTE_CHROME) + unpacked dist/.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, type Page } from 'playwright';

const cached = (): string | undefined => {
  const root = join(homedir(), '.cache/ms-playwright');
  const dirs = existsSync(root)
    ? readdirSync(root)
        .filter((d) => /^chromium-\d+$/.test(d))
        .sort()
        .reverse()
    : [];
  return dirs.map((d) => join(root, d, 'chrome-linux64/chrome')).find(existsSync);
};

/** `desktopUa`: drop "Headless" from the user agent (YouTube Music turns headless Chromium away). */
export type LaunchOpts = {
  width?: number;
  height?: number;
  dark?: boolean;
  args?: string[];
  desktopUa?: boolean;
  /** A profile directory to reuse (kept), else a fresh one under tmp/, removed when the run ends. */
  profile?: string;
};

const desktopUa = (exe: string): string => {
  const major = /(\d+)\./.exec(execFileSync(exe, ['--version'], { encoding: 'utf8' }))?.[1];
  return `--user-agent=Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
};

/** The full Chromium the smokes run (headless shell cannot load extensions): Playwright's, the newest cached, or
 * YTE_CHROME. */
export const chromiumExe = (): string | undefined => {
  const bundled = chromium.executablePath();
  return process.env.YTE_CHROME ?? (existsSync(bundled) ? bundled : cached());
};

export async function launch(settings: Record<string, unknown> = {}, opts: LaunchOpts = {}) {
  const ext = resolve(process.env.YTE_DIST ?? 'dist'); // YTE_DIST: another build (a release's, for before/after)
  // Use full Chromium so Playwright loads the unpacked extension in headless mode.
  const bundled = chromium.executablePath();
  const exe = process.env.YTE_CHROME ?? (existsSync(bundled) ? bundled : cached());
  mkdirSync('tmp', { recursive: true });
  const dir = opts.profile ?? mkdtempSync(resolve('tmp/yte-'));
  const ctx = await chromium.launchPersistentContext(dir, {
    headless: true,
    ...(exe ? { executablePath: exe } : {}),
    viewport: { width: opts.width ?? 1600, height: opts.height ?? 1000 },
    colorScheme: opts.dark ? 'dark' : 'light',
    locale: 'en-US',
    args: [
      `--disable-extensions-except=${ext}`,
      `--load-extension=${ext}`,
      ...(opts.desktopUa ? [desktopUa(exe ?? bundled)] : []),
      ...(opts.args ?? []),
    ],
  });
  if (!opts.profile) {
    const drop = (): void => rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    ctx.on('close', drop);
    process.once('exit', drop); // what the browser still wrote while it closed, or a run that failed
  }
  const errors: string[] = [];
  const page = ctx.pages().find((p) => p.url() === 'about:blank') ?? (await ctx.newPage());
  page.on(
    'console',
    (m) => m.text().includes('ytenrich') && errors.push(`${m.type()}: ${m.text()}`),
  );
  page.on(
    'pageerror',
    (e) => String(e.stack).includes('chrome-extension') && errors.push(String(e)),
  );
  const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  await sw.evaluate((s) => chrome.storage.local.set({ settings: s }), settings);
  // First install opens YouTube in its own tab (the welcome card lives there); the smokes drive `page` instead.
  const isInstall = (p: Page): boolean =>
    p !== page && p.url().startsWith('https://www.youtube.com');
  const installTab =
    ctx.pages().find(isInstall) ??
    (await ctx
      .waitForEvent('page', { predicate: isInstall, timeout: 4000 })
      .catch(() => undefined));
  await installTab?.close();
  await page.bringToFront(); // background tabs pause rAF, and the projector schedules with it
  const extId = new URL(sw.url()).host;
  /** The welcome page, which install no longer opens (store screenshots, consent smoke). */
  const welcome = async (): Promise<Page> => {
    const p = await ctx.newPage();
    await p.goto(`chrome-extension://${extId}/options.html#welcome`);
    return p;
  };
  return { ctx, page, sw, errors, welcome, installed: Boolean(installTab) };
}

/** "left,top,width,height" of an element (light DOM selector, or `shadow:` prefix for the WM shadow root). */
export const rect = (page: Page, sel: string): Promise<string | null> =>
  page.evaluate((s) => {
    const sh = document.querySelector('ytenrich-root')?.shadowRoot;
    const el = s.startsWith('shadow:') ? sh?.querySelector(s.slice(7)) : document.querySelector(s);
    const b = el?.getBoundingClientRect();
    return b ? [b.left, b.top, b.width, b.height].map(Math.round).join(',') : null;
  }, sel);

export const tabs = (page: Page): Promise<string> =>
  page.evaluate(() =>
    [...(document.querySelector('ytenrich-root')?.shadowRoot?.querySelectorAll('.tab') ?? [])]
      .map((t) => (t as HTMLElement).dataset.view)
      .join('|'),
  );

/** YouTube Music, signed out: after an advertisement the app may open its Premium promotion ("Want music without
 * the ads?") and hold its whole layout `inert` until it is answered. Answers it when it is there. */
export const dismissPromo = (page: Page): Promise<void> =>
  page
    .locator('ytmusic-mealbar-promo-renderer :text("No thanks")')
    .first()
    .click({ timeout: 700 })
    .catch(() => undefined);

/** Pane id, rect and front tab of every tile. */
export const tiles = (p: Page) =>
  p.evaluate(() =>
    [...(document.querySelector('ytenrich-root')?.shadowRoot?.querySelectorAll('.pane') ?? [])].map(
      (el) => {
        const b = el.getBoundingClientRect();
        const pane = el as HTMLElement;
        return {
          id: pane.dataset.pane,
          rect: [b.left, b.top, b.width, b.height].map(Math.round).join(','),
          active: (pane.querySelector('.tab.active') as HTMLElement | null)?.dataset.view,
        };
      },
    ),
  );

/** The middle of a tab in the strip, to click it like a person. */
export const tabCenter = (page: Page, view: string) =>
  page.evaluate((v) => {
    const tab = document
      .querySelector('ytenrich-root')
      ?.shadowRoot?.querySelector<HTMLElement>(`.tab[data-view="${v}"]`);
    const b = tab?.getBoundingClientRect();
    return b ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null;
  }, view);

/** Resolves with the cards an own tab's body shows once it shows any (its first frame counts), else 0. */
export const cardsShown = (page: Page, tab: string): Promise<number> =>
  page
    .waitForFunction(
      (t) =>
        document
          .querySelector('ytenrich-root')
          ?.shadowRoot?.querySelectorAll(`.body[data-view="${t}"] .rcard`).length ?? 0,
      tab,
      { polling: 'raf', timeout: 4000 },
    )
    .then((h) => h.jsonValue() as Promise<number>)
    .catch(() => 0);

/** Searches as a person does: the top bar's search button (YouTube's masthead hides behind the bar), then the search
 * panel's field and Enter (its first row searches the text); YouTube's own box where the bar is off (tiling or Settings
 * → Top bar and Search). */
export async function searchFor(page: Page, text: string): Promise<void> {
  const own = page.locator('ytenrich-find:not([hidden]) button[aria-label=Search]');
  if (await own.count()) await own.click();
  const field = (await own.count())
    ? page.locator('ytenrich-root .tsearch input')
    : page.locator('ytd-masthead input[name=search_query]');
  await field.fill(text);
  await field.press('Enter');
}

/** The logo a person sees: ytenrich's top bar's, else YouTube's own (the bar is off). */
export const homeLogo = (page: Page) =>
  page
    .locator('ytenrich-topbar .logo, ytd-masthead:visible ytd-topbar-logo-renderer a#logo')
    .first();

/** The ☰ a person sees: ytenrich's top bar's, else YouTube's own. */
export const guideButton = (page: Page) =>
  page.locator('ytenrich-topbar .guide, ytd-masthead:visible #guide-button').first();
