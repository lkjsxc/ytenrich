# ytenrich privacy policy

Last updated: December 8, 2026

ytenrich is a browser extension for `www.youtube.com` and `music.youtube.com`. On YouTube Music it arranges the page into panes and keeps a separate local play record for History and Stats. It runs entirely in your browser. It has no developer-operated server, account, analytics, telemetry or advertising, and it never sends data to the developer.

## What ytenrich stores, and why

**Stats** are on from the start, because they are what ytenrich is for. After installation, ytenrich opens YouTube, where a welcome card above its recommended lists says what is recorded and has a **Turn stats off** button (it stays until you dismiss it). **Settings** has the same switch. While stats are on, ytenrich keeps a local record of:
- each video or Short that YouTube shows you as a recommendation and that is at least half visible: its video ID, type (video, Short or Mix list), title, channel name, the kind of page it appeared on (home, watch, search, channel, subscriptions, Shorts or other), how many times it was shown, when it was first and last shown, and its view count as the tile words it (such as "1.2M views");
- each video or Short that YouTube places on a page as a recommendation without it reaching your screen (further down a list, or in a list that your layout hides): the same details, with a shown count of zero, plus how many page views offered it and the kind of page that last did, and roughly when the video was uploaded (worked out from the age its tile shows, such as "3 months ago"). These fill the Recommended view. **Settings → Recommended: Collect** limits the record to what was on screen (`shown`);
- how many times you opened each video and the time of each recorded open, which amounts to a list of the videos you watched (shown in the History view);
- for up to 24 videos you left unfinished (begun and not near the end), where you left each: video ID, title, channel name, position, length and when you left it (shown in Home's Continue tab; a finished video, × or Clear statistics removes it);
- on YouTube Music, each track start (including a replay after ending) that plays for at least 10 seconds: video ID, start time, title, artist, thumbnail address and duration, with day, hour and artist totals. Skipped tracks under 10 seconds leave no record. Music plays stay separate from YouTube history and never influence recommendations or channel liking;
- when you used ytenrich's **Not interested** button on a video;
- daily totals: recommendations shown (also by page kind, by hour of day, and how many were new, repeats or Shorts), videos opened, videos dismissed, and recommendations hidden by ytenrich;
- per-channel totals, keyed by channel name: recommendations shown, distinct videos, opens and dismissals, the address of the channel's avatar image when a recommendation showed one, and YouTube's public id for the channel (`UC…`) when a search result linked it, so ytenrich can open the channel's page.

ytenrich uses this record only to show your statistics, to build and order the Recommended view and to order YouTube's search results for you (from the channels and title words of what you open, pass over or dismiss; a search query is read from the page address while the results are on screen), and, if you turn that on, to hide or dim recommendations that keep reappearing without being opened. It does not record comments or your YouTube account details.

While stats are on, ytenrich also keeps your **recent searches** (the last 30 queries of YouTube's results pages, newest first) so the search panel can list them and suggest them as you type. The Search tab removes one (×) or all of them (Clear); Clear statistics removes them too.

ytenrich also stores your **settings**, **pane layouts** and each tab's small display choices (for example, whether a Recommended tab lists videos or Shorts). A **search tab** you keep open is part of the layout, so its query is stored with it, together with the last results it showed (up to 24 open search tabs, at most 100 results each: the video and channel links and the same details as the record above), so the tab still shows them after a reload. Closing the tab removes its query, and its results at the next page load; Clear statistics removes the stored results.

Everything is stored in your browser profile, in the extension's local storage and database. Browser sync is not used. ytenrich does not run in private windows, so nothing is recorded there.

## Retention and deletion

- A recorded video that you never opened or dismissed is deleted 90 days after it was last shown.
- Open events are capped at 200,000 per origin (YouTube and Music), oldest first. Deleting a video also deletes its open events. Older versions retained only each video’s latest open time; earlier times cannot be recovered.
- The record holds at most 100,000 videos per origin. Beyond that, the least recently shown videos are deleted first.
- Other entries and the daily totals stay until you delete them.
- **Settings → Clear statistics** deletes the whole record.
- **Settings → Export data** saves your settings, layouts and the whole record as one JSON file on your device. ytenrich sends it nowhere; the file contains your viewing record, so keep it as private as the record itself. **Import data** replaces everything in this browser with such a file.
- Turning stats off stops new recording. It does not delete what is already stored.
- Uninstalling the extension deletes all of its stored data.

## Network requests

ytenrich makes no network requests of its own except these two:
- **Search suggestions (Chrome and other Chromium browsers only).** While you type in the search panel or in a search tab's own search field, ytenrich asks YouTube for its search suggestions for the typed text, as YouTube's own search box does: one request to `www.youtube.com/complete/search` with the text, the page's language and region, sent with your YouTube cookies like YouTube's own request. Nothing is sent before you type, and the text goes only to YouTube. The Firefox version does not include this; there the Search tab suggests only your recent searches and channels.
- **Images (Chrome and other Chromium browsers only; on by default, turned off in Settings).** While images are on, the Stats, History and Recommended views and the For you search results load thumbnails from YouTube's image server (`i.ytimg.com`) Music covers from Google's image server (`lh3.googleusercontent.com`), and channel avatars from its avatar server (`yt3.ggpht.com` or `yt3.googleusercontent.com`) over HTTPS. A thumbnail request contains a video ID; an avatar request contains the avatar's address. Requests are sent without cookies and without a referrer. The image server receives ordinary connection information, such as your IP address. The Firefox version does not include this option.

## Actions on YouTube

- **Not interested.** When you click ytenrich's **Not interested** button on a video, ytenrich selects that same option in YouTube's own menu for that video. YouTube receives this feedback as part of your YouTube session, exactly as if you had chosen it yourself. ytenrich never does this without your click.
- **Notifications.** When a Notifications tab comes into view, or you press its Refresh, ytenrich opens YouTube's own notifications menu (the bell) out of sight and shows its list in the tab. YouTube loads the list and marks it seen as when you open the bell yourself. ytenrich does not store or send the list; it is kept in the page only while it is open.
- **Loading more recommendations (on with stats; `more` in Settings → Collect for Recommended).** On a watch page, the home page or another feed page whose YouTube list your layout does not show, ytenrich lets YouTube load further pages of that list, as scrolling it would, until about 300 recommendations are on the page (about 80 once ytenrich already holds 1,500 unopened recommendations from the last three days). At the end of a video, scrolling to the end of Watch next loads further pages of that video's related list the same way. These are YouTube's own requests in your YouTube session; ytenrich sends nothing itself. Choose `page` or `shown` to turn this off.
- **Opening videos.** Opening a video from Stats, History or Recommended uses YouTube’s normal navigation. A small script in YouTube’s page context can pass the selected video, its playlist when present, and the start time when resuming from Continue, to YouTube’s router so the page need not reload. This covers an own-view card with no matching native link. The script validates the selected watch-page address; it does not read extension storage or send data to the developer. YouTube handles the resulting navigation requests.
- **Keep playing while browsing.** With a companion pane, ytenrich uses YouTube’s own miniplayer to keep the same video in its tile while you browse search, channels or playlists. Home in front of the video pauses it. This is on by default and records no additional open for returning to that same playback. When a Mix advances with search results open, the page script uses the native playlist ID and content video ID to keep search visible. It saves no additional record for this transition. For other new selections that load without a page change, it reads the content video ID and uses YouTube’s own Expand control to restore its watch page and companions. It does not start the video a second time. The existing History and Stats record the new video as an ordinary open, with no additional recorded fields. When using Back or Forward during playback, the page script can pass YouTube’s current navigation-history entry back to its router so YouTube can retain the player. ytenrich does not save that entry. The page script also reads the current tile’s dimensions and asks YouTube’s existing player to fit its video and controls to the tile. It does not clone the video, seek it or record those dimensions. Settings can turn it off. Without a companion pane, or when native playback cannot be retained, ordinary navigation is used.

Your use of YouTube is subject to [Google's privacy policy](https://policies.google.com/privacy).

## Sharing and limited use

ytenrich does not sell, transfer or share your data with anyone. It does not use your data for advertising, credit decisions or any purpose other than the features described above. No person reads your data. ytenrich's use of the information it handles adheres to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies), including the Limited Use requirements.

## Changes

Changes to this policy are published in this file, and its history is kept in the project repository.

## Contact

For questions or support, use the [ytenrich issue tracker](https://github.com/lkjsxc/ytenrich/issues).

ytenrich is not affiliated with, endorsed by or sponsored by YouTube or Google.
