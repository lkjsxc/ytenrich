# ytenrich

A browser extension that makes YouTube more personal and more comfortable to use: recommendation statistics, hiding of recommendations that keep reappearing without being opened, one-click "Not interested", and a tiling window manager layout on every YouTube page. The video keeps its tile while you browse: it plays on beside a search or a channel, Home pauses it while it covers it, and coming back plays it on from the same frame, without loading it again.

**Install:** [Chrome Web Store](https://chromewebstore.google.com/detail/ytenrich/ikcbajmfmiobffnnimnhojlbpieegijc) · [Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/ytenrich/hnlgfllmbcccenikhnmbfakopidlmkfc) · [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/ytenrich/)

![A watch page tiled into panes: player, details, comments, History, Recommended and Stats](docs/images/watch-views-dark.webp)

## Features
- **Tiling everywhere**: every page is a tiling layout, and each pane scrolls on its own. Shorts open in the regular watch player, tiled like any video (Settings → Layout can switch this off).
  - **One layout for all of YouTube**: Home, the video, every search and the other pages are tabs of one layout, so moving between them only changes what a tile shows. By default the main tile holds **Home** and the **Player** (each search, and the page for channels, feeds and playlists, joins them as tabs), over your lists, with Details, Videos, Comments and the rest in a column on the right, all in resizable panes. The tab for where you are comes forward wherever you put it, and clicking one of these tabs (or bringing it forward by key) goes back there; Home alone goes nowhere, it only shows its list.
  - **Top bar**: a slim bar of ytenrich's in place of YouTube's, like lava89's: ☰ (the guide as a tile), the logo (Home), the nine workspaces, and at the right the volume (one slider from 0 to 1200%: up to 100% it is YouTube's own volume, where it opens, and past it the sound is boosted; **Even out loudness**, off by default, raises quiet videos toward the loudness of the rest, slowly and at most 4×, so you need not reach for the volume between videos), **+** (a New tab in the current tile), **Search**, then YouTube's own notifications (with the unread count) and account menu, or a gear (YouTube's settings: theme, language) and Sign in when signed out. Each of YouTube's opens its real menu, right under its button.
  - **Search** is ytenrich's own, in place of YouTube's search box, and works like lava89's tab search: the search button in the top bar or `/` opens a small panel under it with its field ready. Empty, it lists your recent searches (× forgets one; kept on this device while stats are on), then your open tabs and the views a new tab could be; as you type, a search for your words comes first, then the recent searches that match, the channels you open whose names match, YouTube's own suggestions (Chromium; the Firefox version keeps to what is on your device), and the tabs and views that match. The arrows choose, Enter or a click takes it: a search opens its results as a search tab, a tab comes forward, a view opens. `Alt+Shift+O` opens the same panel over the current tile. A search tab's own field at the top of its results offers the same list as you type there. A channel you watch appears with **Go to channel** once a search result has shown it, and opens its page beside a playing video. Settings → Top bar and Search brings YouTube's top bar and box back.
  - **Search tabs stay**: each search gets a tab named after it and keeps it until you close it; searching the same words again reuses it. A search typed in a search tab's own field replaces that tab's results (Back returns to them); `Ctrl+Enter` there, and the top bar's Search, open a new one. Away from its results it still shows the last results it held, even after a reload, so a search tab moved beside the player keeps its list while you watch.
  - The description opens expanded on every video (Settings → Layout: Expand details), and a video with chapters gets a **Chapters** tab beside Details; clicking the chapter name in the player brings it to the front.
  - The **This channel** tab (watch pages, or a New tab anywhere) lists the channel's videos YouTube showed you that you have not opened, ranked for you, following the video's channel.
  - **Home** is ytenrich's own: your recommended **Videos** as YouTube-sized cards, starting right at the top (its sliders switch it to Live, Shorts or Mix lists); on a new profile it says how to start, with a search field. **Continue** (the videos you left unfinished; a click resumes where you left off, × forgets one) is a tab of its own from New tab. Beside it, **Channels** groups the recommendations by the channels you like, so the same list is not on screen twice. At phone width the main tile sits above one pane with everything else. YouTube's own feed is the "Default · …" tabs (New tab).
  - **Home is a tab like any other**: the Home tab (by click or key) and the logo show your Home list and leave YouTube where it is, so the address, Back and the other tiles stay as they were. In the Player's tile Home covers the video, so a playing one pauses where it is and the Player tab is marked ❚❚; bring the Player tab forward and it plays on from there. A video you paused yourself stays paused. Move Home to another tile and the video plays on beside it. Settings → Layout: Pause on Home off keeps it playing behind Home too. YouTube's own home page is Home in the guide (☰).
  - Keep playing while browsing: a video keeps playing while you search or visit channels and playlists; a new search or page opens beside the player, and if a tab of the player's own tile comes forward the Player tab shows ▶. Closing the Player tab stops the video, and an unfinished one waits in Continue.
  - **Workspaces**: there are nine layouts (YouTube Music and the native Shorts player have nine of their own) and shows one, like virtual desktops. The numbered chips after the YouTube logo switch between them, as does `Alt+Shift+1`…`9`; the chips keep one width, and on a narrow window the chips give up room first (they scroll sideways and fade toward the side that hides more, and hide when only a couple would fit), so the Search button (or YouTube's search box) keeps its size. On YouTube, 1 has the player large at the top left over your Videos, Shorts, Mix lists and Stats, with Details, **Videos** right beside it, Comments, History, Notifications and Settings in one column on the right (a layout you already changed keeps its tabs; Settings → Reset layout takes the new one); 2 to 4 put Details, Comments or History at full height beside the player, and 5 gives the player the whole width with Details and Recommended below. Every other workspace starts as a New tab page to fill as you like.
  - **Keys**: the same as lava89's. `Alt+Shift+←`/`→` the tab beside, `Alt+Shift+↑`/`↓` the next tile, `Alt+Shift+Enter` sends the tab in front to the next tile, `Alt+Shift+N` a New tab (as does a double-click on a tab bar's empty space), `Alt+Shift+W` closes the tab in front and `Alt+Shift+T` reopens it where it was. `Alt+Shift+F` maximizes the current tile or restores it. `Alt+Shift+O` (or Search tabs in a tile's … menu) opens the search panel over the current tile. By direction, as in i3: `Alt+Shift+H`/`J`/`K`/`L` go to the tile to the left, below, above or to the right, and with `Ctrl` added the tab in front moves there (with no tile on that side, it splits off there). `Alt+Shift+-`/`=` make the current tile narrower or wider and `Alt+Shift+[`/`]` shorter or taller, a step at a time (held, they repeat). `Ctrl+Alt+Shift+1`…`8` bring the current tile's first to eighth tab forward and `Ctrl+Alt+Shift+9` its last; a tab's tooltip shows its chord. The current tile is the one you last clicked or went to; its tab in front keeps the blue underline, the other tiles' turn grey. A tile's … menu shows each item's key, and its last item, **Keys**, opens a tab listing every key (also on the New tab page and in tab search). `Alt+←`/`→` and the mouse's side buttons are Back and Forward of the current tile's tab, as in lava89: Page goes back to the page it showed before, Player to the video before, a search tab to its earlier filters, skipping what other tabs showed in between (where a tab has no step of its own, they are the browser's Back and Forward; the toolbar's buttons always are).
  - Tabs have one width, as in lava89 (Settings → Layout: Tab width; 0 fits each tab to its title), and always show their titles; more tabs than fit scroll sideways.
  - A tile's bar starts with **…**, its menu (New tab, Search tabs, Maximize and Collapse, Vertical tabs, Split, Reopen closed tab, Close, Reset layout, Keys), as lava89's; the tabs after it scroll while it stays in place. While a tile is maximized or collapsed, one blue icon after … undoes it.
  - Drag a tab to a pane edge to split that pane, onto a pane to join its tabs, or anywhere along a tab bar to reorder.
  - **Vertical tabs**, as in lava89: a tile's … menu → Vertical tabs stands its tabs in a column at its left, one a line with its whole title (so the searches you keep open read at a glance); in a narrow tile the column narrows, titles kept. Each tile keeps its own choice with the layout.
  - The ☰ button toggles YouTube's guide (sidebar) as a tile on the left instead of an overlay drawer.
  - On watch pages, Chat sits next to Comments, and the Shorts shelf of the recommendations can become its own tile (New tab → Shorts).
  - **Notifications**: the bell's list in a tile, with the unread count on its tab (signed in to YouTube); a row opens what it points to.
  - Stats, History, Notifications, Settings, Docs, Log, Keys and the recommended Videos, Live, Shorts, Mix lists, Channels and This channel lists open as tabs inside the panes (YouTube's own lists are the "Default · …" tabs). One click on × closes a tab, and `Alt+Shift+T` (or Reopen closed tab in a tile's … menu) brings it back where it was. Settings can reset the layout.
  - **Docs** is the whole guide inside YouTube: every part of ytenrich, every key and every setting, with contents and a search (a tile's … menu → Docs, or New tab).
  - Settings is one searchable list: type to filter, changed entries carry a bar and a Reset link, and `@modified` shows only those.
- **YouTube Music** (music.youtube.com): the same tiling, as one layout for the whole app. The page you browse, the player (a video, or the cover over a blurred backdrop of itself) and the queue sit side by side next to the guide, so you can keep browsing while something plays; the player's panes appear when something is loaded. Up next, Lyrics and Related are tabs of their own: the queue stays in view beside the lyrics, follows the track that plays, and Lyrics are set larger to read along. Workspace 1 is for browsing and listening, 2 puts Lyrics at full height between the player and the page, 3 has the player large; a search or a guide link brings the Page tab forward in any of them. The chips sit at the right of the search bar. History and Stats keep Music plays separately from YouTube: a track start or replay counts after 10 seconds, with artists as channels.
- **Recommendation stats**: each recommendation counts as seen once it is at least half visible, at most once per page view. The Stats view updates live; clicking a video opens it in the same tab.
- **Recommended**: ytenrich's own list of what YouTube recommended and you have not opened, ranked by what you actually open: the channels you return to, the title words of videos you open against those you pass over or dismiss, freshness, and how persistently YouTube offers it. It collects every recommendation YouTube puts on a page, including lists your layout hides, and lets those hidden lists load more until it holds enough (Settings → Recommended: Collect). The order is diversified: no channel, topic or single page fills a screen, and every fifth slot goes by YouTube's own signals alone, so the list keeps exploring instead of narrowing on what you opened first. Each tab has a search box over titles and channel names, and its own settings behind the sliders button beside it: Videos, Live (streams on air: a tile with YouTube's LIVE badge, listed while one showed it in the last 6 hours; it plays in the Player tile like any video and returns to Videos once a tile shows it ended), Shorts or Mix lists, all channels or the page's channel, ranked for you or newest first, grouped by channel, opened videos included or not. Cards show the channel, view count and upload age. The list loads its next page well before you reach the end, and that page continues the order on screen. On a watch page the list reloads from the top with every video you move to, then holds its order while you look at it.
- **Search, For you**: in each search tab, YouTube's search results drawn as the Recommended list's cards and ordered by your record within YouTube's results: channels you open move up (only results matching what you typed), results shown to you again and again without an open move down, Not interested ones leave. Shorts sit in one row of their own, after two full rows; the next page loads as you reach the end. As in lava89's search tabs, the tab is called what you searched for, the query sits in its own field at the top (Enter searches again) and YouTube's chips and filters stay behind **Filters** until you want them. The **YouTube order** switch at the top brings back YouTube's own page in one click (and stays until you switch back); filtered or sorted searches keep YouTube's order. Settings → Search → For you holds the same switch.
- **Version**: Settings (and the toolbar button's page) shows the exact build, "Version 0.2.20 · build abcdef0 · date · Chromium", with a Copy button; the toolbar button's tooltip names it too.
- **Watch next** fills the player with recommendations when a video ends, and goes on for as long as you scroll: the best for you first, ranked by what you just watched and your recommendation history, then more of YouTube's own related videos as it hands them over, then ones you have opened before. No video comes twice. Pick any video to play it in the same player, choose **Replay**, or press **Esc** to see YouTube’s end screen. Playlists keep their normal playback. Settings → Recommended → At the end of a video turns Watch next off.
- **Hide over-exposed videos** (off by default): a video YouTube keeps showing over more than a day that you never open can be hidden or dimmed. You choose how many impressions it takes; channels you open get three times the patience, and a video YouTube stops pushing is forgiven.
- **One-click "Not interested"**: an always-visible ⊘ button right next to every recommendation's ⋮ menu. On success the item collapses at once; on failure ⊘ turns red and its tooltip (and the Log) lists the menu entries YouTube offered.

Stats are on from the start. Installing opens YouTube, where a welcome card above the recommended lists says what is recorded and can turn them off, as can Settings. The record stays on this device, never reaches the developer, and builds your stats and the repeated-recommendation filter. Thumbnail images in the Stats, History and Recommended views are on by default and can be turned off in Settings (Chromium only; the Firefox build has none). See the [privacy policy](PRIVACY.md).

## Performance

Measured in Chromium on fresh signed-out profiles, alternating plain youtube.com and youtube.com with ytenrich at defaults on the same machine and network (medians of 3-7 runs). Because the player stays in its tile behind Home, it is never torn down: the Player tab plays the video on from the frame it paused on.

| measurement | youtube.com | with ytenrich |
| --- | --- | --- |
| Picture still after coming back to the video from Home (3 s there; Back on youtube.com, the Player tab with ytenrich), next 6 s, sampled every 100 ms | 400 ms (400-500, 7 runs) | 0 ms (all 6 runs) |
| Navigation start to first playing frame (watch page) | 2088 ms | 1992 ms (within noise) |
| Search results in 40 × 300 px scroll steps | 51 | 179 (about 3.5x) |
| JS heap size | ~56 MB | ~159 MB |
| Frames over 50 ms while scrolling results | 2 | 20 (YouTube loading extra result pages) |

Reproduce with `node scripts/bench.ts` after `pnpm build`; headless Chromium numbers are for comparing the two columns, not for comparing with a desktop.

## Screenshots
| | |
| --- | --- |
| YouTube Music: the home page, the playing song's cover and the queue in panes, with Lyrics and Related as tabs behind Up next | ![YouTube Music tiled into guide, page, player and Up next panes](docs/images/music-tiling.webp) |

## Install
The stores are the easy way, because they update on their own:
- [Chrome Web Store](https://chromewebstore.google.com/detail/ytenrich/ikcbajmfmiobffnnimnhojlbpieegijc): Chrome, Brave, Vivaldi and other Chromium browsers.
- [Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/ytenrich/hnlgfllmbcccenikhnmbfakopidlmkfc): Microsoft Edge.
- [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/ytenrich/): Firefox desktop 140 or newer.

### From GitHub (no store)
The newest release is always at these links:
- Chromium browsers: [ytenrich-chromium.zip](https://github.com/lkjsxc/ytenrich/releases/latest/download/ytenrich-chromium.zip)
- Firefox: [ytenrich-firefox.zip](https://github.com/lkjsxc/ytenrich/releases/latest/download/ytenrich-firefox.zip)

To try the very newest code instead (built on every change, ahead of the releases and less tested), open the newest run of the [Build workflow](https://github.com/lkjsxc/ytenrich/actions/workflows/build.yml?query=branch%3Amain+is%3Asuccess) and download `ytenrich-chromium` or `ytenrich-firefox` under **Artifacts** (GitHub asks you to sign in for this). Each download is the extension itself as a zip.

Chrome, Edge, Brave, Vivaldi:
1. Download the Chromium zip and unzip it into a folder you will keep (for example `Documents/ytenrich`).
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick that folder.

To update, download the zip again, replace the folder's contents, and click the reload arrow on the ytenrich card in `chrome://extensions`. Settings, layouts and stats are kept as long as the folder stays in the same place. An install from GitHub does not update by itself; [watch releases](https://github.com/lkjsxc/ytenrich/releases) to hear about new ones. Settings → Export data moves your data between a GitHub install and a store install.

Firefox only installs unsigned add-ons temporarily: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and pick the downloaded zip. It is removed when Firefox closes, so use the [Firefox Add-ons listing](https://addons.mozilla.org/firefox/addon/ytenrich/) for everyday use.

All versions are on the [releases page](https://github.com/lkjsxc/ytenrich/releases).

### From source
```sh
pnpm install && pnpm build
```
- Chromium: open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and select `dist/`.
- Firefox (desktop 140+): run `pnpm build --firefox`, open `about:debugging`, choose "Load Temporary Add-on" and select `dist-firefox/manifest.json`. Grant access to youtube.com if prompted.

## Release
- Bump `version` in `package.json`, commit, then run `pnpm package`. It writes `release/ytenrich-<version>-{chromium,firefox,source}.zip`.
- `pnpm store-assets` writes the listing images to `release/store/`.
- The listing text is in [store/](store/) (Firefox gets it on every release; Chrome and Edge take it by hand); dashboard answers and per-store steps are in [docs/store.md](docs/store.md).

## Development
AI-first repository: start at [AGENTS.md](AGENTS.md).

### Firefox reviewer build

Use Node.js 24.15.0 and pnpm 11.1.2. From the root of the source archive:

```sh
npx --yes pnpm@11.1.2 install --frozen-lockfile
npx --yes pnpm@11.1.2 build --firefox
```

The extension files are in `dist-firefox/`, with `manifest.json` at the package root.

## License
[Apache-2.0](LICENSE)

ytenrich is not affiliated with, endorsed by or sponsored by YouTube or Google.
