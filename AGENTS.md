# ytenrich — agent entrypoint

MV3 browser extension (Chromium + Firefox ≥140) that enriches youtube.com:
- recommendation impression stats
- hiding over-exposed unopened videos
- a one-click "Not interested" button
- a tiling window manager (WM) on every page: youtube.com is one workspace (layout family `watch`, nine workspaces switched from the top bar) whose route tabs follow the address: Player (watch pages), Home (ytenrich's own: recommended Videos), one search tab per query (kept until closed) and Page (every other page) come forward where they live, and nothing else moves (`wm/routes.ts`); the native Shorts player has the `shorts` family. ytenrich's own 38px top bar (`wm/topbar.ts`, like lava89's) stands in for YouTube's masthead (hidden, not removed, while Settings → Top bar and Search is on): ☰ (the guide tile), the logo (Home), the workspace chips, then at the right the volume, New tab (+) and Search (`wm/find-button.ts`), then YouTube's own controls mirrored (the bell with its count, the account; signed out ⋮ and Sign in; Create is left out), each pressing YouTube's control so its real menu opens, pinned under the bar's button (`youtube/masthead-actions.ts`). Search is lava89's tab search (`wm/tab-search.ts`, ranked by `wm/tab-hits.ts`), in place of YouTube's search box: the bar's search button or `/` opens it under the button (Alt+Shift+O over the current tile); it lists recent searches, open tabs and views, and while typing a search for the text first, your channels and YouTube's suggestions (`views/search-source.ts`, `youtube/suggest.ts`), then matching tabs and views; Enter on a search opens the results as their search tab. ytenrich's own views (recommended Videos/Shorts/Mix lists/Channels/This channel, each with search and its own filter settings (the sliders button), Stats/History/Notifications/Settings/Keys/Log) are WM tabs; Notifications reads the bell's menu unseen when its tab comes into view (`views/notifications.ts`, `youtube/notifications.ts`), its unread count in the tab's title. Workspace 1 follows the owner's own: the main tile over the lists, one column on the right (`wm/presets.ts`). A search tab shows YouTube's results as the same cards in a For you order, with a one-click switch to YouTube's order (`content/search-render.ts`); like lava89's search tabs it takes the query as its title and opens with a query field and Filters (sliders) for YouTube's filters (`views/search-bar.ts`); typing in that field drops down Search's own list under it (`views/search-list.ts`, shared with Search); a channel you open whose id a search result showed (`shared/channel-sighting.ts`) is a row that opens its page in place (`youtube/goto.ts` `goChannel`, the bridge's channel route), and in YouTube's order the field stays while ytenrich's bar hides YouTube's box; away from its results page it keeps the last results as cards, across reloads while the tab is open (`views/search-tab.ts`, `views/search-store.ts`). The speaker in the top bar holds Even out loudness (on by default: quiet videos raised toward a common level, at most 4×, metered at the user's volume) and one volume from 0 to 1200% (`wm/volume-button.ts`): up to 100% YouTube's own (set and read in the MAIN world, `youtube/player-volume.ts`), past it a boost (Settings → Playback: Volume boost, also on YouTube Music) through the MAIN-world audio stage `youtube/gain.ts`. Settings shows the running build (`views/version.ts`, `__BUILD__` from `scripts/build.ts`). YouTube's own lists are the views titled "Default · …"
- on youtube.com, a video keeps playing across Home, search, channel and playlist pages in its Player tile (behind a route tab of its own pane, it plays on with a ▶ mark; new search and Page tabs open beside it; Home comes forward in the Player's own pane, over the video it pauses (`wm/routes.ts`)). Closing the Player tab stops it; an unfinished video waits in Continue (a New tab choice). Settings → Keep playing while browsing turns it off
- on YouTube Music (music.youtube.com), the tiling WM only: one layout family `music` for every page, with the app's page, player, Up next, Lyrics and Related as tiles (the player's tiles exist while something is loaded; `docs/music-ux.md` is its friction list)

AI-first repo: no human ergonomics, no backward compatibility, no migrations. Move fast.

## Commands
- `pnpm build`: writes Chromium to `dist/`. `pnpm build --firefox`: writes Firefox to `dist-firefox/`. `pnpm dev`: watch build.
- `pnpm package`: store zips (chromium, firefox, source) from a clean commit → `release/`. `pnpm store-assets`: listing images → `release/store/`.
- [Store releases](docs/store.md#automated-updates): use **Run workflow** in GitHub Actions to preview packages. Pushing a matching `vX.Y.Z` tag on `main` submits that version to the three stores, so push a release tag only when the user asks to submit that version.
- `pnpm bump`: next version; then write the new top section of `store/release-notes.md` (check fails until it matches). Versions are one counter written with dots (`0.2.1`, `0.2.2`, … `0.2.99`, `0.3.0`), up by one per release whatever the size of the change (`scripts/version.ts`).
- `pnpm check`: the canonical gate (repo rules + tsc + biome + vitest). Prints `ok check`. `pnpm fix` auto-formats.
- `pnpm smoke`: Chromium + extension (`scripts/smoke-recommended.ts` seeded Recommended scroll, `scripts/smoke.ts` live watch page, `scripts/smoke-browse.ts` search/channel and opt-out family switches, `scripts/smoke-back.ts` Back/Forward per tab, `scripts/smoke-music.ts` YouTube Music, `scripts/smoke-history.ts` History, `scripts/smoke-session.ts` continuous playback/history/replacement and capture matrix, `scripts/smoke-session-modes.ts` playlist/live/native modes and fallback; launcher in `smoke-lib.ts`). Prints JSON facts and writes `tmp/smoke-*.png`. Read the PNGs to judge layout. It is not canonical (the live cases depend on the network and on YouTube). It auto-falls back to the newest cached Chromium; `YTE_CHROME=<path>` overrides.

- `pnpm smoke modes` builds and runs only the native modes suite. It clicks the first LIVE-badged result for "lofi hip hop radio" (24/7 streams restart under new IDs, so none is pinned). Set `YTE_LIVE_ID` to an exact 11-character ID to pin one stream. For release comparisons, use the same ID and fresh signed-out profiles in alternating order. A native pre-roll can consume up to three minutes of startup time. The subsequent checks require actual playback on the verified media element.

## Rules (enforced by scripts/check.ts)
- **YouTube DOM names only in `src/youtube/`** (selectors.ts, youtube.css, slots, menu, extract, guide, wait; YouTube Music's in music.ts, music-live.ts and music.css). When YouTube changes, fix only there, and refresh `tests/fixtures/` from live DOM.
- No HTML string sinks (`innerHTML` etc.), because YouTube enforces Trusted Types. Build DOM with `src/shared/h.ts`.
- No `class`. Use `create*` factories that return handles with idempotent `dispose`. Prefer pure functions and reducers.
- Every file ≤200 lines. Every long-lived collection documents its bound in a comment.
- No polling. Observe instead (the shared scanner MO/IO, ResizeObserver, YouTube `yt-navigate-finish`).

## Map
- `src/manifest.ts`: manifest (generated into dist).
- `src/background/`: IndexedDB stats owner (`db.ts` schema, `stats-repo.ts` writes, `stats-read.ts` queries) behind the typed protocol in `src/shared/protocol.ts`.
- `src/content/`:
  - `runtime.ts`: shared context, including the one retained playback session.
  - `scanner.ts`: one MO + IO, giving `RecoItem` and `seen` events.
  - `features.ts`: registry.
  - `features/*.ts`: one feature each (`stats` counts what was on screen; `collect` gathers every recommendation on the page for Recommended and lets hidden lists load more).
- `src/wm/`:
  - `layout.ts`: the pure tree. `layout-parse.ts`: validation of stored JSON. `layout-tile.ts`: maximize and collapse a tile, and its vertical tabs (lava89).
  - `controller.ts`: state, render, persistence.
  - `projector.ts`: native slot positioning. `routes.ts`: the route tabs (pure); `route-nav.ts`: which tab holds YouTube's page and where a route tab's click goes.
  - `own-views.ts`: own-view tabs (any number per view). `launcher.ts`: the New tab page (a tile's … menu, Alt+Shift+N, a double-click after the tabs).
  - `spaces.ts`: workspaces (nine layouts per family). `topbar.ts`: ytenrich's top bar. `spaces-bar.ts`: the workspace chips (in the top bar, else the masthead). `find-button.ts`: New tab and Search at the bar's right end, and `/`. `tab-search.ts` + `tab-hits.ts`: the search panel (lava89's tab search, which also starts a YouTube search). `store.ts`: in-memory mirror of the stored layouts.
  - `wm-keys.ts`: lava89's Alt+Shift keys, i3's direction keys (Alt+Shift+H/J/K/L, with Ctrl to move the tab; `layout-dir.ts` finds the tile on a side), resize keys (Alt+Shift+-/= width, [/] height; `layout-grow.ts` along the nearest split that way) and the closed-tab stack; `tab-history.ts`: Back/Forward per route tab (Alt+←/→, side buttons) over the browser's own history; `tab-number.ts`: numbered tabs (Ctrl+Alt+Shift+1…9, the chord in a tab's tooltip); `tab-search.ts`: its tab search popover; `key-list.ts`: every key, for the Keys tab (`views/keys.ts`); `controller-keys.ts` wires them and the tile menu.
  - `render`, `resize`, `tab-drag`, `menus`, `host`, `presets`, `layout-edge`.
- `src/youtube/`: every DOM name. `session.ts` / `session-dom.ts` retain the native youtube.com player through navigation; `open.ts` / `bridge.ts` / `bridge-selection.ts` / `bridge-size.ts` provide the narrow MAIN-world router handoff and native miniplayer sizing. `site.ts` says which app the content script is in (`youtube` or `music`), and the helpers here (`slots`, `guide`, `masthead`, `masthead-actions`) answer for that app, so the WM itself has no site branches. `wm.css` is the tiling CSS both apps get; `youtube.css` (then `topbar.css`) or `music.css` follows it.
- `src/views/`: `registry.ts` lists every tab view. Recommended is one mount (`recommended.ts`) with a per-tab spec (`reco-spec.ts`, filter panel `reco-panel.ts`). Native views set `slot`; own views set `mount(el, env)`. Own views run in both the WM and the options page. `views/stats/` is the Stats view (pure period math in `period.ts`; charts are plain flex DOM in `parts.ts`).
- `src/shared/`: h, signal, settings (schema-driven UI), stats-rules, types, log; the ranking in `recommend.ts` + `diversify.ts` + `taste.ts`.
- `docs/architecture.md`: data flow and invariants. `docs/youtube-dom.md`: DOM knowledge and quirks. `docs/features.md`: recipes. `docs/roadmap.md`: next work. `docs/store.md`: store dashboard answers (keep in sync with `PRIVACY.md`). `store/`: the listing text (description, release notes, reviewer notes), sent to AMO on release by `scripts/store-listing.ts`.

## Images
- Users drop raw screenshots in `tmp/` (gitignored). Run `pnpm image tmp/<file> <kebab-name>` to write `docs/images/<name>.webp` (≤1920px wide, WebP). Then delete the raw file.
- Name images `<page>-<feature>[-<variant>]`, e.g. `watch-tiling-dark`. Look at an image before naming it.
- Reference each image from `README.md` exactly once: the hero image at the top, any others in a § Screenshots table. Check enforces .webp only and ≤600KB.

## Work loop
1. Read only the doc/files the task touches. The map above is enough to route.
2. Change code, keeping docs in sync in the same commit.
3. Run `pnpm check`. If the change touches the DOM/WM, also run `pnpm build && pnpm smoke` and inspect the screenshots. Judge anything drawn inside YouTube's own page from a live youtube.com capture (e.g. `node scripts/capture-search.ts`): saved fixtures lack YouTube's stylesheet, and 0.2.19's search strip passed on one while it sat beside the results live.
4. Commit with a concise message.
