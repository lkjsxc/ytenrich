<!-- Newest version first. The top section must match package.json (pnpm check): it becomes the GitHub release text
and the Firefox version notes. Write it for users, in a few lines. -->

## 0.2.43

- With the Guide tab closed, YouTube's sidebar no longer lies over the Home cards. Its open sections (History, Playlists, your subscribed channels) used to stay on screen.
- The Guide tab shows YouTube's sidebar in whichever tile you put it. Away from the left edge it used to be empty.
- With "Shorts in the watch player" turned off, opening or reloading a Short's page stays in YouTube's Shorts player.
- Videos hidden or dimmed for being shown too often follow your setting, and what you have opened, also on a page you go back to. They used to stay hidden or dimmed until a reload.
- YouTube Music: a song whose artist has no page is recorded under the artist, not the album. Plays already recorded stay as they are.
- YouTube Music: Related, or Up next, opened right after Lyrics shows its own content instead of staying on Lyrics.

## 0.2.42

- The buttons at the top right are redrawn as one set, with the same size, line and spacing. ytenrich's own (volume, New tab, Search) stand apart from YouTube's (notifications and account, or settings and Sign in). The speaker shows whether the sound is muted, low or up, and every button looks pressed while its panel or menu is open.
- Signed out, YouTube's settings menu is a gear instead of three dots, which looked like the menu of a tile.
- Pressing Search again closes its panel. It used to open again.
- A channel page in a narrow tile, such as beside a playing video, fits the tile: the picture is smaller, the name stays whole, and Subscribe is no longer cut off at the edge.
- In a narrow window, a channel, search or playlist opened beside a playing video gets a wider tile. The video has its width back when you return to it.
- In playlists and other lists of videos, the "Not interested" button stands under the three dots instead of on top of the title.
- Dropping a tab, and moving between tabs with the keyboard, follow the tabs you see and not hidden ones.
- Search keeps YouTube's list when the results cannot be ranked, and a result you marked Not interested leaves the results a search tab keeps.

## 0.2.41

- Even out loudness is now off by default, so videos sound as they do on plain YouTube. If you liked it, turn it on again in the top bar's speaker menu or in Settings → Playback; that choice is kept.
- Choosing another video from search results while one plays opens its page directly. After a second search, the new video could stay stopped, the address could go back to the old video, or the player could sit outside its tile for a few seconds.
- Going back to a search shows its results at once, as you left them. YouTube's own list used to show first, and could stay until you scrolled or clicked.
- A Short opened from a list no longer reloads the whole page.
- A new search typed in a search tab stays in that tab, and Back returns to the earlier results. Ctrl+Enter opens it in a new tab, as Search in the top bar does. Your other search tabs stay as they are.
- Channels, playlists, hashtags, History and feeds in the Page tab now keep the same margin at both sides. A channel's picture and name, tabs, banner, posts and videos all start on one line, and rows of videos reach the same margin on the right.
- The colored glow behind a channel's header fills the tile instead of leaving a dark strip at each side.
- YouTube's History page shows its search and controls inside the tile: at the right when there is room, otherwise above the list. They used to be cut off.
- Dragging the line between two tiles no longer enlarges a collapsed tile in the same row, and the new width stays when a tile is hidden for now, such as YouTube Music's player while nothing plays.
- A video keeps playing while you browse also after you closed its Player tab and opened it again.
- Recommended no longer shows another video's date, views or channel picture on a card when YouTube reuses a tile on its page.
- With statistics turned off, opening or reloading a video page is no longer recorded in History. One entry used to slip in before your setting had loaded.
- Importing a backup keeps each channel's YouTube address, so its name opens the channel right away instead of running a search.

## 0.2.40

- Sign in now appears together with the top bar instead of seconds later, and works at the first click. The account button and the ⋮ menu are there early too, and nothing in the bar moves while YouTube loads.
- The buttons at the top right are now one set: the same size, line weight and spacing, signed in and signed out.
- Menus opened from the top bar stay inside the window, and so does the volume panel on a narrow one. Channel pages have side margins again, and their sort buttons no longer touch the videos passing under them. YouTube's Music offer no longer covers the tabs at the lower left.
- Watch pages respond faster while signed out: with YouTube's Music offer open, every small change on the page used to restyle all of it.
- A search tab behind another tab no longer keeps loading results in the background.

## 0.2.39

- Hiding or dimming over-exposed videos now waits until a video has been on your screen over more than a day. Recommendations further down a page that you never scrolled to no longer count toward that day. (This filter is off by default.)
- Search's For you order now recognizes a Japanese word ending in ー right before a number or a Latin letter, such as カレー in "カレー10選", so those results can move up like other matches.

## 0.2.38

- The Watch next list shown in the player when a video ends now keeps loading as you scroll instead of stopping at 24. It shows videos ranked for you, then more of YouTube's related videos, then ones you opened before, without repeating any.
- Settings replaces the 100 to 1200% "Volume boost" with a single 0 to 1200% volume control, the same one as the speaker in the top bar. Up to 100% it is YouTube's own volume, and it also works on YouTube Music.
- Tabs now close with one click on × instead of three. Alt+Shift+T brings back the last closed tab.
- The Home tab and logo now show your Home list instead of going to YouTube's home page, leaving the page, address and Back button unchanged. If Home covers a playing video, playback pauses and resumes from the same moment in the Player tab; in another tile, Home leaves the video playing.
- Picking a video from Home now always shows and plays it, instead of sometimes leaving Home in front with the video paused.
- The default layout now includes a Videos tab right beside the Details tab. Layouts you changed keep their tabs, and "Reset layout" in a tile's … menu applies the new default.
- A new Docs tab holds a searchable guide to everything ytenrich does, covering every key and setting. Open it from a tile's … menu or New tab.

## 0.2.37

- The notifications bell in the top bar is now drawn at the same size as the icons beside it.
- When the Notifications tab updates its list, a maximized tile stays maximized.
- If YouTube's notifications menu doesn't open, the Notifications tab keeps the list it had and says so, instead of asking you to sign in. "No notifications" now appears only when YouTube says there are none.

## 0.2.36

- Search results for videos with chapters show the video's own title again, instead of the name of its first chapter (such as "Intro").

## 0.2.35

- A new Live list shows recommended live streams that are on air, beside Videos, Shorts and Mix lists. Open it from New tab, or pick Live in any recommended list's settings (the sliders). A live stream opens and plays in the Player tile like any video; ended streams leave the list.

## 0.2.34

- The speaker in the top bar is now one volume from 0 to 1200%, and it opens at YouTube's own volume instead of starting at 100%. Up to 100% it sets YouTube's volume (kept for the next video and page); past it the sound is boosted. The arrow keys step 5% up to 100%, then 25%.
- Search's list draws every row at full width again: open tabs no longer squeeze into a narrow column with cut-off names, and descriptions stay inside the panel.
- The notifications bell in the top bar is the same size as the other icons.
- Tabs always show their titles: narrow tiles no longer turn them into single letters.
- Home always comes forward in the Player's tile, even if an earlier version had moved it beside the player.

## 0.2.33

- Going Home now pauses the video and shows Home in its place, from the YouTube logo, Home in the guide or the Home tab. The Player tab beside Home is marked ❚❚; it, or Back, plays the video on from exactly where it paused, without loading it again. Settings → Layout: Pause on Home turns this off.
- Even out loudness, on by default: quiet videos are raised toward the loudness of the rest, at most 4×, and never turned down; the volume boost still works on top. The speaker in the top bar has the switch and shows how much it raises the current video (also Settings → Playback).
- A new look from lava89: narrow tiles show tab marks instead of cut-off titles, tabs are a little wider, the … menu is grouped and stays inside the window, New tab opens on its filter with the best matches first, and keyboard focus and drop targets show in the accent color.
- Scrolling search results takes less of ytenrich's own work: it reads YouTube's results when the page is idle instead of on every change.

## 0.2.32

- Search is now one button: the magnifier at the top right (or the / key) opens a search panel under it, as in lava89, with your recent searches, open tabs and views, and while you type a search for the text, your channels and YouTube's suggestions. The bar-like search box and the Search tab are gone. The + beside it opens a New tab.
- A new Notifications tab shows the bell's list in a tile, with the unread count on its tab (signed in to YouTube). A row opens what it points to.
- The default layout now has the player large at the top left over Videos, Shorts, Mix lists and Stats, with Details, Comments, History, Notifications and Settings in one column on the right. Saved layouts keep their arrangement and get Notifications beside History.
- Tile bars keep "…" in place while their tabs scroll, so no button scrolls out of sight; New tab, Maximize and Collapse are in the … menu. Dragging a tab to reorder now works anywhere on the bar, not only on its upper part.
- Home starts with your Videos (Continue is a New tab choice), and the top bar leaves out Create.

## 0.2.31

- Volume boost up to 1200%: the speaker in the top bar (or Settings → Playback: Volume boost, also on YouTube Music) makes a video louder than YouTube's own 100%, on top of the player's volume. Loud parts are limited instead of distorting. After a page loads, the boost starts at your first click or key press, as browsers hold page audio until then.
- Channels you watch now show up among the search suggestions as "Go to channel" once a search has shown them, and open the channel's page right away, beside a playing video, instead of searching its name. Channel headings in the recommendation lists open the channel the same way.
- In YouTube's order, a search tab's own search field now sits above YouTube's filter chips, and its row wraps instead of running off a narrow tile.
- Tiles can now be maximized and collapsed, as in lava89: the corner button on a tile's bar (or Alt+Shift+F) gives it the whole workspace while the others wait behind it, and a video keeps playing; the same button, Alt+Shift+F or Escape brings the others back. The chevron folds a tile to its bar, and its siblings take the room until you press the bar again. A search you start while a tile is maximized shows maximized in its own tile.

## 0.2.30

- A slim top bar of ytenrich's replaces YouTube's: ☰ opens the guide as a tile, the logo goes Home, then the nine workspaces and Search, and at the right YouTube's own Create, notifications (with the unread count) and account menu, or Sign in. Each opens YouTube's real menu right under its button. The tiles get the room YouTube's taller bar took.
- A search tab's own search field now suggests as you type, with the same list as Search: your matching recent searches, your channels and YouTube's suggestions. ↓ and Enter or a click opens the chosen search. In YouTube's order the field now stays too, now that YouTube's own search box is gone.
- Settings → Top bar and Search brings YouTube's own top bar and search box back.
- Going Home while a video plays no longer stops it: Home opens beside the player and the video plays on, as with a search. Closing the Player tab stops it, and an unfinished video still waits under Continue on Home.

## 0.2.29

- Search is now ytenrich's own Search tab, in place of YouTube's search box: the Search button at the top (where the box was) or the / key opens it with the field ready. It lists your recent searches, and as you type the matching recent ones, the channels you watch and YouTube's suggestions (Chrome and Edge). Enter opens the results in their own tab as before. While a video plays, Search opens beside it instead of covering it.
- Settings → Search: Search tab brings YouTube's own search box back.

## 0.2.28

- Home's Videos are larger, YouTube-sized cards when Home has the room, and an empty Continue takes one line, so the list starts higher.

## 0.2.27

- Beside Home, the side pane now opens on Channels (your recommendations grouped by the channels you like) instead of repeating Home's Videos. Videos is still one tab away there.
- A new profile's Home says how to start, with a search field: search for something you like or open any video, and recommendations collect from there.

## 0.2.26

- Home now shows your recommended Videos under Continue, instead of a fixed Shorts list. Its sliders switch it to Shorts or Mix lists, and its heading follows what it lists.

## 0.2.25

- Playlist pages fit their tile. The playlist's title, owner and Play all now sit at the top of the page tile instead of floating over the video and comments, and in a wide tile they sit in a column beside the list, as on YouTube.
- A search made in a workspace without the Player now shows its results instead of a blank tile.

## 0.2.24

- Back and Forward per tab, as in lava89: Alt+Left/Right or the mouse's side buttons take the tab you last clicked back through its own pages (the Player to the video before, a page tab to the page before), skipping what other tabs showed in between. Where a tab has nothing to go back to, they work as the browser's Back and Forward.
- Search tabs keep their last results after a reload, until you close the tab.
- The tab you are on no longer hides past the end of a crowded tab bar after a reload.

## 0.2.23

- One layout for all of YouTube: Home, the video, your searches and other pages are tabs of the same layout, so moving between them only changes what a tile shows. Home and the Player share the main tile by default; the tab for where you are comes forward wherever you put it, and clicking one of these tabs takes you back there.
- Search tabs stay until you close them. Each search keeps its own tab with its results, even after you open a video from it; searching the same words again reuses that tab.
- While a video plays, a new search or page opens beside it so you keep watching. Going Home still stops the video; it waits at the top of Home under Continue.

## 0.2.22

- Opening a channel with a featured video no longer stops the video you are watching. The featured video stays listed with its title; open it when you want it.

## 0.2.21

- Home is ytenrich's own: Continue keeps the videos you left unfinished and resumes them where you stopped, beside History, your recommended Videos and Shorts. Going Home now stops the video instead of playing on unseen.
- A search now opens as its own tab named after what you typed. The query sits in a field at the top of the results (Enter searches again), YouTube's chips and filters stay out of the way behind Filters, and "YouTube order" still brings back YouTube's own page in one click.
- Search results fill whole rows before the Shorts row, with even margins on both sides.
- New keyboard shortcuts: Alt+Shift+arrows move between tabs and tiles, and Alt+Shift+O opens tab search to jump to an open tab, open a view, or search YouTube. Closed tabs can be reopened.

## 0.2.20

- Search results now look and behave like your Recommended list: the same cards, ordered for you within what YouTube found. Channels you open move up, videos shown to you again and again without an open move down, and Shorts get a row of their own. One click on "YouTube order" above the results brings back YouTube's own page (Settings → Search → For you). This replaces the For you strip from 0.2.19, which did not display correctly on YouTube.
- Settings now shows the exact version and build (with Copy), and so does the toolbar button's page and tooltip.

## 0.2.19

- Search picks adds a short For you list above YouTube search results when your local viewing history identifies useful results beyond the first three. Native results stay in their original order. Jump to a picked result, hide the list for the current search, or turn it off in Settings → Recommended → Search picks.

## 0.2.18

- Search results stay open when the next video in a YouTube Mix starts in the retained player. Choosing a result still opens its watch page.

## 0.2.17

- The Recommended tab's search and filter bar now scrolls away with the list. Same as 0.2.16, which could not reach Firefox.

## 0.2.16

- The Recommended tab's search and filter bar now scrolls away with the list.

## 0.2.15

- When a video ends, the player fills with Watch next: up to 24 videos chosen and ordered by ytenrich from your own record, leaning toward the channel and topic of the video that just ended. Click one to play it in the same Player, or use Replay. Arrow keys move through the grid; Esc returns to YouTube's end screen. Playlists continue as usual; turn it off in Settings → Recommended: At the end of a video.
- History no longer shows ×N. For a video opened more than once, click its time to see every recorded open.
- Keep watching while you browse Home, search, channels or playlists in a neighbouring tile. The Player stays where you put it, and Back and Forward move the page without restarting the video.
- The browsed Page uses an existing neighbouring pane. Your watch tabs stay available and return when you go back to the watch page. Choosing another video plays it in the same Player and brings its watch page back.
- Browsing while a video plays uses its watch workspace; your other layouts return when the Player closes. All saved layouts and all nine workspaces per page type are kept. Layouts without a neighbouring pane use ordinary navigation.
- Returning to the same playing video does not add another History or Stats open.
- Close the Player to stop playback, or turn off Settings → Layout: Keep playing while browsing. Shorts keep their existing behaviour; fullscreen stays with YouTube.

## 0.2.14

- YouTube Music has its own History and Stats: track starts and replays count after 10 seconds of playback, with title, artist, thumbnail and duration from the player. Short skips leave no record. Music Stats uses Plays, Tracks and Artists.
- Music plays stay separate from YouTube history, statistics and recommendations. Existing records keep their times and counts; unmarked older rows belong to YouTube.
- History shows every recorded open, including return visits to the same video.
- History thumbnails and titles align with or without ×N. Click ×N beside a time to see that video's recorded opens; click a time to jump to its loaded row.
- Existing history keeps each video's latest recorded time. Earlier visits whose times were never stored are counted separately.

## 0.2.13
- YouTube Music: Up next, Lyrics and Related are tiles of their own, so the queue stays in view while you read the lyrics.
- The queue follows the playing track. Lyrics are larger, start from the top on each track, and say so when a track has none.
- The cover is shown whole over a soft backdrop of itself, at any tile size.
- Workspace 1 is for browsing while listening, 2 has the lyrics at full height, 3 has the player large. Your own layouts are kept.
- Opening a search result or a guide link brings the page tile forward, and narrow windows drop the guide by default.

## 0.2.12
- YouTube Music (music.youtube.com) is tiled too: the page you browse, the player and Up next (with Lyrics and Related) sit side by side next to the guide, so you can keep browsing while a video plays. The player's panes appear when something is loaded.
- Workspace numbers on YouTube Music are at the right of its search bar; workspace 2 has the player large.
- Nothing is recorded on YouTube Music. The extension now also asks for access to music.youtube.com.

## 0.2.11
- Recommended lists have a search box over titles and channel names, and their settings sit behind a larger ▶ button on the left: one kind per list (Videos, Shorts or Mix lists), all channels or only this channel.
- Cards show the view count next to the upload age.
- Lists load their next page well before you reach the end, and the order on screen stays put.
- Channel pages show the guide and the page at full width, and the channel's tab bar (Home, Videos, …) is no longer cut off in a narrow pane.
- On narrow windows, the workspace numbers give way to YouTube's search box instead of overlapping it.
