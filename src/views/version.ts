// The running build, wherever ytenrich's Settings are open (the WM tab and the toolbar button's page): the
// extension version, the commit it was built from and the browser build, with a button that copies all of it.
import { h } from '../shared/h.ts';

const BROWSER = __FIREFOX__ ? 'Firefox' : 'Chromium';
const COPIED_MS = 1500;

/** "ytenrich 0.2.20 · 9c80379f2a1b… · 2026-12-08 · Chromium": the full commit, for bug reports. */
export function versionText(version = chrome.runtime.getManifest().version): string {
  return [`ytenrich ${version}`, __BUILD__.commit, __BUILD__.date, BROWSER]
    .filter(Boolean)
    .join(' · ');
}

/** `compact`: version and short commit only (a tab bar); the tooltip and Copy still carry everything. */
export function versionLine(
  compact = false,
  version = chrome.runtime.getManifest().version,
): HTMLElement {
  const full = versionText(version);
  const commit = __BUILD__.commit.replace(/^([0-9a-f]{7})[0-9a-f]*/, '$1');
  const shown = compact
    ? [`v${version}`, commit]
    : [`Version ${version}`, `build ${commit}`, __BUILD__.date, BROWSER].filter(Boolean);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const copy = h('button', { type: 'button', class: 'vcopy', title: `Copy “${full}”` }, 'Copy');
  copy.onclick = () => {
    void navigator.clipboard.writeText(full).then(
      () => {
        copy.textContent = 'Copied';
        clearTimeout(timer);
        timer = setTimeout(() => void (copy.textContent = 'Copy'), COPIED_MS);
      },
      () => void (copy.textContent = 'Select the text to copy'),
    );
  };
  return h(
    'div',
    { class: 'version' },
    h('span', { class: 'muted', title: full }, shown.join(' · ')),
    copy,
  );
}
