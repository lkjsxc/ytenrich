// The guide: the top bar, Home, watching, Watch next, volume. The format is parse.ts's; keep it in step with what the product does.
export default `
=== topbar | The top bar

ytenrich replaces YouTube’s top bar with a slim bar of its own. From left to right, it holds:

- ☰: toggles YouTube’s navigation guide (the sidebar) as a tile on the left side of the layout instead of an overlay drawer.
- The logo: brings up your “Home” tab without leaving the page you are on; see {home}.
- Workspace chips 1 to 9: switch between your nine workspaces; see {workspaces}.
- Speaker icon: opens the volume slider (0 to 1200%) and “Even out loudness”; see {volume}.
- “+”: opens a “New tab” in the current tile; see {tiles}.
- “Search”: opens ytenrich’s search panel directly below the button, the same as pressing [/]; see {search}.

## YouTube’s controls and turning the bar off

At the right end sit YouTube’s own buttons. When you are signed in, you see YouTube’s notifications bell with its unread count and your account menu. When you are signed out, you see YouTube’s ⋮ menu and “Sign in”. They are there as soon as the bar is, before YouTube has finished loading; a menu you open that early appears once YouTube is ready. Clicking any of these opens YouTube’s real menu directly under the button.

If you prefer YouTube’s original top bar and search box, turn off “Top bar and Search” in “Settings”.

=== home | Home

“Home” is ytenrich’s starting view, and it behaves differently from YouTube’s own home page. Clicking the “Home” tab, switching to it by key, or clicking the logo in the top bar only brings the “Home” tab to the front. It does not load YouTube’s home page. The web address in your browser bar, your browser’s Back history, and every other tile on the screen stay exactly as they were.

## How Home interacts with the video player

In the default layout, “Home” and “Player” sit in the same tile at the top left. When a video is playing and you switch to “Home” in that tile, “Home” covers the video and pauses it at its current timestamp. The “Player” tab displays ❚❚ so you can tell a paused video is waiting there. When you click the “Player” tab again, the video resumes from that same moment.

If you had already paused the video yourself before opening “Home”, returning to the “Player” tab leaves it paused.

If you want to look through “Home” while a video keeps playing beside it, drag the “Home” tab into another tile. Once “Home” and “Player” are in different tiles, switching to “Home” does not cover or pause the video.

You can also change what happens when “Home” and “Player” share a tile. Turn off “Layout: Pause on Home” in “Settings” to let a playing video continue behind “Home”. When it plays behind “Home”, the “Player” tab shows ▶.

Clicking any video card in “Home” opens and plays that video in the “Player” tab.

## YouTube’s own home page

Because “Home” is a ytenrich tab rather than YouTube’s home page, opening YouTube’s own home page is a separate action. Click ☰ in the top bar to open YouTube’s guide, then click “Home” inside the guide.

While YouTube’s home page is open, its feed is available in two tabs from “New tab”:

- “Default · Videos” shows YouTube’s home feed without Shorts.
- “Default · Shorts” shows only the Shorts from YouTube’s home feed.

## What Home lists

“Home” displays your recommended “Videos” as YouTube-sized cards starting right at the top of the tile. Cards show the channel name, view count, and upload age. Clicking the sliders button in “Home” lets you switch the list to “Live”, “Shorts”, or “Mix lists”, or change how the cards are filtered and ordered; see {lists}.

On a fresh profile where YouTube has not shown you any videos yet, “Home” displays instructions on how to begin along with a search field.

Unfinished videos are not mixed into “Home”; they live in the “Continue” tab, which you can open from “New tab” (see {history}). In the default layout, the “Channels” tab sits below “Home” and groups recommendations by the channels you like, so the same ungrouped list is not repeated twice on screen.

=== watching | Watching and browsing

Because YouTube shares one tiling layout across every page, opening a video, searching, or visiting a channel does not disrupt the rest of the screen.

## Keeping playback running while you browse

By default, “Layout: Keep playing while browsing” is on. While a video plays in the “Player” tile, you can open a search, visit a channel, or open a feed or playlist without stopping playback. The new page or search opens in its tile beside the player, and the tab for the page you moved to comes forward wherever you placed it. In a narrow window, the tile showing that page or search is widened so it stays readable, and the player gets its width back when you return to the video. Clicking that tab later, or switching to it by key, returns to that page.

If you open another tab inside the player’s own tile while a video is playing, playback continues in the background and the “Player” tab shows ▶.

Closing the “Player” tab stops the video. If you had watched at least 15 seconds and left more than 30 seconds before the end, the video waits in “Continue” at the spot where you stopped; see {history}. If you turn off “Layout: Keep playing while browsing” in “Settings”, leaving a video’s page stops playback as well and saves an unfinished video in “Continue”.

## Video tabs on watch pages

Several tabs update to follow the video currently in “Player”:

- “Details” shows the video’s title, channel, and description. Descriptions open expanded on every video by default; turn off “Layout: Expand details” in “Settings” if you want them collapsed.
- “Chapters” appears beside “Details” when the current video defines chapters. Click a chapter to jump straight to that moment. Clicking the chapter title inside the YouTube player brings the “Chapters” tab to the front.
- “Comments” shows the video’s comments in its own scrolling pane.
- “Chat” sits next to “Comments” on watch pages and shows live chat or chat replay.
- “Playlist” appears only while a playlist, mix, or queue is active, and comes to the front while it plays.
- “This channel” lists unopened videos that YouTube showed you from the channel behind the current video (or from a channel page you are viewing), ranked for you; see {lists}.
- “Default · Videos” and “Default · Shorts” from “New tab” show YouTube’s own related videos and Shorts shelf for the current video.

## Shorts in the watch player

By default, “Layout: Shorts in the watch player” is on. Opening a Short loads it in the regular YouTube watch player, tiled alongside “Details”, “Comments”, and your other tabs like any ordinary video.

Turn off “Layout: Shorts in the watch player” in “Settings” to open Shorts in YouTube’s native Shorts player instead. The native Shorts player keeps its own set of nine workspaces; see {workspaces}.

## Back and Forward per tab

Press [Alt+←] or [Alt+→], or click the side buttons on your mouse, to move Back and Forward inside the current tile’s active tab:

- In “Page”, Back returns to the channel, feed, or playlist that tab showed before.
- In “Player”, Back returns to the previous video.
- In a search tab, Back returns to that tab’s earlier filters.

Each tab skips over whatever other tabs showed in between. When the current tab has no history step of its own, [Alt+←] and [Alt+→] fall back to the browser’s Back and Forward. The Back and Forward buttons on your browser’s own toolbar always act on the full browser history.

## Theatre mode and fullscreen

Theatre mode and fullscreen remain YouTube’s own player controls. Use the buttons inside the YouTube video player to enter or leave them. To make any tile fill the browser window inside ytenrich’s layout instead, maximize the tile with [Alt+Shift+F] or “Maximize tile” in its “…” menu; see {tiles}.

=== next | Watch next

When a video finishes, Watch next fills the “Player” tile with recommended videos so you can pick what to watch next without leaving the player.

## Controls and scrolling

Click any video card in Watch next to start playing it in the same player. Click “Replay” to play the finished video again from the start. Press [Esc] or click “Close” to dismiss Watch next and view YouTube’s own end screen.

Watch next continues loading cards for as long as you scroll, and never repeats a video in the list. Videos appear in three stages:

- First, unopened videos ranked for you based on the video you just watched and your local recommendation history.
- Next, more of YouTube’s own related videos as YouTube supplies them.
- Last, videos you have opened before, each marked “opened”.

When no more videos remain, the list ends with “That is every video on record for now.”

## Playlists, Autoplay, and turning it off

While a playlist is playing, YouTube advances to the next video in the playlist as usual instead of stopping on Watch next.

Watch next keeps YouTube’s Autoplay switch visible in the player, while stopping its automatic countdown so another video does not start before you choose one.

To disable Watch next and go straight to YouTube’s end screen when a video finishes, turn off “Recommended: At the end of a video” in “Settings”.

=== volume | Volume

ytenrich gives you one volume control running from 0% to 1200%.

## Where to adjust it and how the range works

On YouTube, click the speaker icon in the top bar or open “Playback: Volume” in “Settings”. On YouTube Music, the control is only in “Settings” under “Playback: Volume”.

From 0% up to 100%, the control adjusts YouTube’s own volume slider and opens at whatever level YouTube is currently set to. Halfway along the slider is 100%. Moving past 100% boosts the audio louder while limiting loud peaks so the sound stays controlled.

Preset buttons let you jump straight to 0%, 50%, 100%, 400%, or 1200%.

## Even out loudness

“Playback: Even out loudness” is off by default, so videos sound as YouTube sends them. You can also turn it on in the top bar’s speaker popup. It raises quiet videos slowly toward the loudness of the rest of your videos, by at most 4×, so you do not have to adjust the volume between videos. Loud videos are left as YouTube sends them. Any volume boost you set above 100% adds on top of “Even out loudness”.

## Why audio processing waits for input

Browsers block audio processing on a page until you interact with it. Because of that, volume boost past 100% and “Even out loudness” start working on your first click or key press on a page.
`;
