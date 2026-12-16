// Settings: flat, typed, schema-described so the Settings view renders itself.
export type HideMode = 'hide' | 'dim' | 'off';
/** What feeds the Recommended list: only what was on screen, everything on the page, or more loaded for it. */
export type Collect = 'more' | 'page' | 'shown';

export const DEFAULT_SETTINGS = {
  wmEnabled: true,
  sessionPlayback: true, // youtube.com keeps the current video while its page tile changes
  pauseOnHome: true, // going Home pauses the kept video; its Player tab plays it on (owner, Post 292855)
  endedRecommendations: true,
  ownSearch: true, // youtube.com: ytenrich's top bar and search panel instead of YouTube's masthead and search box
  searchForYou: true, // search results in your order and Recommended's cards; off = YouTube's page as is
  hideMode: 'off' as HideMode,
  hideThreshold: 5,
  dismissEnabled: true,
  dismissLabel: '',
  statsEnabled: true, // explained on the welcome page, which also turns it off (views/consent.ts)
  thumbnailsEnabled: true, // Chromium only; the Firefox build has no image code
  collect: 'more' as Collect,
  tabWidth: 95, // px before the tab scale, as lava89's; 0 fits each tab to its title
  uiScale: 1, // 1.00 = normal size; ytenrich's own UI only
  tabScale: 1.2, // tab bars, on top of uiScale
  closeClicks: 3, // clicks on × that close a tab (1 = at once)
  recoMeta: false, // Recommended: how often and where each video appeared
  expandDetails: true, // watch pages open with the description expanded
  shortsAsVideos: true, // Shorts play in the watch player, tiled like any video
  volumeBoost: 100, // %, 100–1200: the player's sound past its own 100% (shared/volume.ts)
  volumeAuto: true, // Even out loudness: quiet videos raised toward a common level, at most 4× (youtube/gain.ts)
  introDone: false, // the welcome card above the Recommended lists was acknowledged (not in the schema)
};
export type Settings = typeof DEFAULT_SETTINGS;
export type SettingKey = keyof Settings;

export { SETTINGS_SCHEMA, type SettingField } from './settings-schema.ts';

export const SETTINGS_KEY = 'settings';

export function parseSettings(value: unknown): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS };
  if (typeof value !== 'object' || value === null) return out;
  const raw = value as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_SETTINGS) as SettingKey[]) {
    if (typeof raw[key] === typeof DEFAULT_SETTINGS[key])
      (out as Record<string, unknown>)[key] = raw[key];
  }
  return out;
}

export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  return parseSettings(stored[SETTINGS_KEY]);
}

/** Stores only values that differ from the defaults, so changed defaults reach untouched settings. */
export async function patchSettings(patch: Partial<Settings>): Promise<void> {
  const next = { ...(await loadSettings()), ...patch };
  const diff = Object.entries(next).filter(([k, v]) => v !== DEFAULT_SETTINGS[k as SettingKey]);
  await chrome.storage.local.set({ [SETTINGS_KEY]: Object.fromEntries(diff) });
}

export function onSettings(fn: (s: Settings) => void): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
    if (area === 'local' && changes[SETTINGS_KEY])
      fn(parseSettings(changes[SETTINGS_KEY].newValue));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
