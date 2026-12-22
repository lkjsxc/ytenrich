// The guide: YouTube Music, keys, settings, data, trouble. The format is parse.ts's; keep it in step with what the product does.
export default `
=== music | YouTube Music

ytenrich brings the same single-layout tiling to music.youtube.com, with nine workspaces of its own.

## Layout and workspaces

The browsing page (“Page”), the player, and the queue sit side by side next to the guide so you can browse without interrupting playback. On YouTube Music, playback always continues while you browse. The player shows either the video or the track’s cover art over a blurred backdrop of itself, and its panes appear once something is loaded.

“Up next”, “Lyrics”, and “Related” are separate tabs. The queue stays visible beside the lyrics and follows the track currently playing, and “Lyrics” displays text larger to make reading along easier.

The workspace chips sit to the right of the search bar:

- Workspace 1 is arranged for browsing and listening.
- Workspace 2 puts “Lyrics” at full height between the player and “Page”.
- Workspace 3 gives the player a large pane.
- Workspaces 4 through 9 start as a “New tab” page.

Running a search or clicking a link in the guide brings the “Page” tab forward in any workspace. To adjust volume (0 to 1200%) or “Even out loudness” on YouTube Music, open “Playback: Volume” in “Settings”; see {volume}.

## Separate History and Stats

YouTube Music keeps its “History” and “Stats” separate from YouTube. A track start, or a replay after a track finishes, is recorded once it plays for at least 10 seconds, with artists counted as channels. Tracks skipped before 10 seconds leave no record. Music plays never influence your YouTube recommendations or channel rankings.

=== keys | Keys

They act on the current tile: the one you last clicked or went to, whose front tab has the blue underline. On a Mac, Alt is Option.

@keys

=== settings | Settings

“Settings” is a single searchable list. Type in the search box at the top to filter settings by name or description.

Any setting you change from its default gets a bar beside it and a “Reset” link that restores just that entry. Type @modified in the search box to show only the settings you have changed.

@settings

=== data | Your data

ytenrich runs entirely in your browser. It has no developer server, no account, no telemetry, and no advertising, and it never sends your data to the developer.

## What is kept and where

While “Stats: Enable stats” is on (the default), ytenrich stores a local record in your browser profile using the extension’s local storage and database. Browser sync is not used, and ytenrich does not run in private windows, so nothing is recorded there.

The local record holds:

- Recommendations shown on screen (at least half visible): video ID, type (video, Short, or Mix list), title, channel name, page kind, shown count, first and last shown times, and view count text.
- Off-screen recommendations placed on a page (unless “Recommended: Collect” is set to “shown”): the same details with a shown count of zero, offer count, last page kind, and rough upload date from the age text.
- Video opens and timestamps for “History”, plus playback positions for up to 24 unfinished videos for “Continue”.
- Timestamps when you use ytenrich’s “Not interested” button, daily totals, and per-channel totals (including channel avatar addresses and public channel IDs seen in search results so “Go to channel” can open them).
- On YouTube Music: track plays lasting at least 10 seconds, with day, hour, and artist totals, kept separate from YouTube.
- Your last 30 recent searches from YouTube results pages.

ytenrich never records comments or your YouTube account details. It also stores your settings, workspace layouts, per-tab display options, and up to 24 open search tabs along with their queries and up to 100 last results each.

## How long data is kept

- Recorded videos you never opened or dismissed are deleted 90 days after they were last shown.
- Open events are capped at 200,000 per origin (YouTube and YouTube Music separately), removing the oldest first. Deleting a video also deletes its open events.
- At most 100,000 videos are stored per origin, removing the least recently shown first.
- Daily totals and other entries stay until you delete them.
- Uninstalling ytenrich deletes all stored data.

## Requests to YouTube’s servers

ytenrich makes no network requests of its own except two, both present only in Chrome and other Chromium browsers (neither is included in the Firefox version):

- Search suggestions: while you type in the search panel or a search tab’s field, ytenrich requests suggestions from YouTube with your typed text, page language, region, and YouTube cookies, just as YouTube’s search box does. Nothing is sent before you type.
- Images: while “Stats: Images” is on (the default), “Stats”, “History”, “Recommended”, and “For you” search results load video thumbnails from YouTube’s image server, Music covers from Google’s image server, and channel avatars from YouTube’s avatar server over HTTPS without cookies or referrer. Turn off “Stats: Images” in “Settings” to stop these requests.

## Export, import, clear, and turning stats off

These are in “Settings”:

- “Export data” saves your settings, layouts, and full record as one JSON file on your device. Because the file contains your viewing record, keep it private.
- “Import data” replaces all ytenrich data in this browser with an exported file.
- “Clear statistics” deletes the entire viewing, recommendation, “Continue”, recent search, and stored search-result record.
- Turning off “Stats: Enable stats” (or clicking “Turn stats off” on the welcome card) stops new recording without deleting what is already stored.

=== trouble | When something looks wrong

If a tile, tab, or video behaves unexpectedly, work through these steps in order:

- Reload the browser tab first.
- Open any tile’s “…” menu and choose “Reset layout” to restore the current workspace, or use “Layout: Reset tiling layout” in “Settings” to reset every workspace on every open YouTube tab.
- Turn off “Layout: Tiling” in “Settings” temporarily to check whether the problem happens on plain YouTube itself or only with ytenrich enabled.
- Open the “Log” tab (in the default right column or from “New tab”) to check diagnostic messages, including the menu labels YouTube offered if a ⊘ button turned red.

## Reporting a problem

Open “Settings” (or click the extension’s toolbar button) to find the exact build line with a “Copy” button; hovering over the toolbar button also shows the build name. Report bugs at github.com/lkjsxc/ytenrich/issues and include the copied build line along with any relevant lines from “Log”.

## What does not work

- When you are signed out of YouTube, the “Notifications” tab and bell list are unavailable, and the ⊘ “Not interested” button does not work.
- In private windows, ytenrich does not run at all, so YouTube opens without tiling and nothing is recorded.
`;
