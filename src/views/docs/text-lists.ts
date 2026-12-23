// The guide: the lists, search, Continue and History, Notifications, hiding, Stats. The format is parse.ts's; keep it in step with what the product does.
export default `
=== lists | Your lists

ytenrich builds its own recommendation lists from the videos YouTube offers you as you browse, ordered by what you actually open.

## List tabs

Six list tabs are available from “New tab”, and several open in workspace 1 by default:

- “Videos”: recommended videos you have not opened, ordered for you.
- “Live”: recommended live streams on air now that you have not opened. A stream appears here while a YouTube tile showed YouTube’s “LIVE” badge within the last 6 hours. It plays in the “Player” tile like any other video and returns to “Videos” once a tile shows the stream has ended.
- “Shorts”: recommended Shorts you have not opened.
- “Mix lists”: recommended Mix lists (YouTube’s endless radio lists) you have not opened.
- “Channels”: recommendations grouped under the channels you like most.
- “This channel”: unopened videos YouTube showed you from the channel of the current page, either the channel behind the playing video or the channel page you are visiting. It ranks those videos for you and updates automatically as you switch videos or channels.

Each card shows the channel name, view count, and upload age. Clicking a card plays the video in “Player”.

## What goes into your lists

ytenrich collects recommendations from the YouTube pages you visit, including lists that your current layout hides. You control how much it collects with “Recommended: Collect” in “Settings”:

- “more” (the default): collects every recommendation on the page and lets hidden YouTube lists load further until enough videos are gathered.
- “page”: collects every recommendation YouTube puts on the page, whether you scrolled to it or not, without loading extra pages from hidden lists.
- “shown”: collects only recommendations that actually appeared on screen.

## How lists are ordered

Your lists are ranked from your local record of what you open: the channels you return to, the words in titles of videos you open compared with those you pass over or dismiss, how fresh a video is, and how persistently YouTube offers it.

The ranking diversifies the feed so no single channel, topic, or source page fills the screen. Every fifth slot is chosen by YouTube’s own signals alone, so the list keeps exploring instead of narrowing only to what you opened first.

As you scroll down, a list loads its next page well before you reach the bottom and continues the same order. On a watch page, the list reloads from the top whenever you move to a different video, then holds its order steady while you look through it.

## Filtering and per-tab options

Every list tab has a search box at the top that filters the list by video title and channel name.

Next to the search box sits a sliders button with options saved individually for that tab:

- “Show”: choose “Videos”, “Live”, “Shorts”, or “Mix lists”.
- “From”: show recommendations from all channels or only from the current page’s channel.
- “Order”: sort ranked for you or newest first.
- “Group by channel”: group cards by channel.
- “Include opened”: include or exclude videos you have already opened.

## Exposure line and YouTube’s default lists

Turn on “Recommended: Exposure line” in “Settings” (off by default) to print a line on each card showing how many times and on which pages YouTube has shown that video.

If you want YouTube’s own unranked recommendation lists instead of ytenrich’s lists, open “Default · Videos” or “Default · Shorts” from “New tab”. While YouTube’s home page is open, they show YouTube’s home feed; on a watch page, they show YouTube’s related videos and Shorts shelf.

=== search | Search

ytenrich replaces YouTube’s search box with a search panel and keeps every search in a tab of its own.

## The search panel

Click “Search” in the top bar or press [/] to open the search panel directly below the button with its text field ready. Press [Alt+Shift+O], or choose “Search tabs” in a tile’s “…” menu, to open the same panel over the current tile.

When the field is empty, the panel lists:

- Your recent searches, newest first (up to the last 30 queries on YouTube results pages, kept on your device while stats are on).
- Your currently open tabs.
- The views a new tab can open.

As you type, the panel updates in this order:

- A YouTube search for the exact words you typed.
- Matching recent searches.
- Channels you open whose names match.
- YouTube’s own search suggestions (in Chrome and other Chromium browsers only; the Firefox version stays strictly on your device and does not fetch suggestions from YouTube).
- Matching open tabs and new-tab views.

Use the arrow keys to highlight an item, then press [Enter] or click it. Choosing a search opens its results in a search tab; choosing an open tab brings that tab forward; choosing a view opens it in a tab.

## Search tabs and the top field

Each search gets a tab named after its query and stays open until you close it. Searching the exact same words again reuses that existing tab instead of creating a duplicate.

When you switch to another tab or reload the browser page, a search tab keeps the last results it held (ytenrich stores up to 24 open search tabs with up to 100 results each). You can drag a search tab next to “Player” and keep working through its list while videos play. Closing a search tab deletes its saved query, and its stored results are cleared on the next page load.

At the top of every search tab sits its own search field holding the current query. Edit the words and press [Enter]: the new results replace the old ones in the same tab, and Back returns to the earlier search there. To keep the current results, press [Ctrl+Enter] (or hold Ctrl while clicking a suggestion), and the new search opens in a tab of its own, as every search from the top bar does. Your other search tabs stay as they are. If a tab for the same words is already open, that tab comes forward. While you type in this field, it offers the same list of recent searches, matching channels, suggestions, tabs, and views as the search panel.

## For you, YouTube order, and Filters

By default, “Search: For you” is on. Search tabs draw YouTube’s results as cards like your recommended lists and reorder them within YouTube’s results using your local record:

- Channels you open move up, limited to results that match what you typed.
- Results YouTube showed you again and again without an open move down.
- Videos you marked “Not interested” are removed.

Shorts appear in one row of their own after two full rows of videos. The next page of results loads as you scroll to the end.

Click “YouTube order” at the top of the search tab to switch back to YouTube’s own search page in one click. That choice stays active until you switch back, and mirrors “Search: For you” in “Settings”. Whenever you apply YouTube’s search filters or sorting, the tab keeps YouTube’s order.

YouTube’s search chips and filter controls stay hidden behind the “Filters” button at the top of the search tab until you click it.

## Recent searches and Go to channel

To remove a single recent search, click × next to it in the search panel or search tab. To remove all recent searches at once, click “Clear” in the list under a search tab’s own field, or use “Clear statistics” in “Settings”.

Once a YouTube search result has linked a channel you watch, that channel appears in search results and suggestions with “Go to channel”. Choosing “Go to channel” opens the channel’s page beside a playing video.

=== history | Continue and History

ytenrich tracks where you left off in unfinished videos and keeps a local log of the videos you opened, provided “Stats: Enable stats” is on in “Settings”.

## Continue

“Continue” is a tab you can open from “New tab”. It holds videos you started watching and did not finish: specifically, videos you played for at least 15 seconds and left with more than 30 seconds remaining before the end. Up to 24 unfinished videos wait there.

Click any card in “Continue” to open that video in “Player” and resume from the exact moment you left off. Finishing a video removes it from “Continue” automatically. Click × on a card to forget that video, or use “Clear statistics” in “Settings” to clear the entire list.

## History

The “History” tab (in the default right column and in “New tab”) lists the videos you have opened, grouped by day. Use the search box at the top of “History” to filter the list, and click any video to open it again.

On YouTube Music, “History” is stored separately from YouTube; see {music}.

=== notifications | Notifications

The “Notifications” tab shows YouTube’s notifications list (the same list as the bell icon) inside a tile. It sits in the default right column and is also available from “New tab”.

When you have unread notifications, the unread count appears directly on the “Notifications” tab. Clicking any row opens the video, comment, or page it points to.

You must be signed in to a YouTube account for “Notifications” to work. You can also open YouTube’s own notifications dropdown from the bell button at the right end of the top bar; see {topbar}.

=== hiding | Not interested and hiding

ytenrich adds a one-click “Not interested” button to recommendations and an optional filter for videos YouTube pushes repeatedly without you ever opening them.

## The Not interested button

With “Not interested: One-click button” on in “Settings” (the default), an always-visible ⊘ button appears right next to the ⋮ menu on every recommendation card.

You must be signed in to a YouTube account for ⊘ to work. When you click ⊘, ytenrich chooses YouTube’s “Not interested” menu action for you. On success, the card collapses immediately and the dismissal is recorded in your local stats.

If ytenrich cannot find a matching entry in YouTube’s menu, ⊘ turns red. Hover over the red ⊘ to read its tooltip, or open the “Log” tab; both list the exact menu entries YouTube offered. If you use YouTube in a language ytenrich does not recognize, copy the exact menu text for “Not interested” from that list into “Not interested: Extra menu label” in “Settings”.

## Over-exposed videos

An impression is one time YouTube shows a recommendation on screen with at least half of the card visible, counted at most once per page view. If YouTube keeps recommending the same video over more than a day and you never open it, ytenrich can dim or hide it.

This filter is off by default. Change “Over-exposed videos: Mode” in “Settings” to dim or hide those cards, and use “Over-exposed videos: Impressions” to set how many impressions it takes (default 5). Channels you open get three times as much patience (three times that impression count). A video YouTube has not shown you for 30 days is no longer hidden or dimmed.

=== stats | Stats

The “Stats” tab shows what YouTube recommends to you and what you actually open, updating live as you browse.

## What counts as an impression

An impression is counted when a recommended video, Short, or Mix list is at least half visible on your screen. Each recommendation counts at most once per page view. Off-screen recommendations collected for your lists are stored with a shown count of zero until you scroll them into view.

## What the Stats tab shows

Open “Stats” from the default bottom-left tile or from “New tab” to see:

- Totals for recommendations shown, videos opened, pick rate, and repeats (along with new recommendations, Shorts, dismissals, and hidden items).
- Breakdowns by day and by hour of day.
- Where recommendations appeared: home, watch, search, channel, subscriptions, Shorts, or other pages.
- Per-channel totals showing how often each channel was recommended, how many distinct videos appeared, how many you opened, and how many you dismissed.
- A searchable table of recorded videos with filters such as “Never opened” and “Over-exposed”.

Click any video in “Stats” to open it. For details on what is stored, how long it is kept, and how to turn recording off or clear it, see {data}. YouTube Music keeps its own separate “Stats” tab; see {music}.
`;
