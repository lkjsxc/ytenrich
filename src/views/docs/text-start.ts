// The guide: the start, tiles and tabs, workspaces. The format is parse.ts's; keep it in step with what the product does.
export default `
=== start | Start here

ytenrich divides YouTube into tiles, which are resizable panes that each scroll on their own. Every tile holds a row of tabs, and each tab shows one view: the video player, a list of videos, a search, comments, or settings. All of YouTube shares this single layout, so opening a video, searching, or visiting a channel changes what a tile shows instead of replacing the whole screen.

You can save up to nine arrangements of tiles and tabs, called workspaces, and switch between them at any time. ytenrich also keeps a local record on your device of the recommendations YouTube shows you and the videos you open, and uses that record to build your own recommended lists and statistics.

## The default screen

On a desktop screen, workspace 1 opens with three tiles:

- At the top left sits the main tile with “Home” and “Player”. Searches and other YouTube pages also join as tabs as you open them.
- Below the main tile sits a tile with your lists: “Videos”, “Shorts”, “Mix lists”, “Stats”, “Channels”, and “This channel”.
- Along the right side sits a full-height column with “Details”, a second “Videos” tab right beside it, “Comments”, “Chat”, “History”, “Notifications”, “Settings”, “Docs”, “Guide”, and “Log”.

When a playlist, mix, or queue plays, a “Playlist” tab comes to the front so you can see and pick tracks in it. When the browser window is under 760 pixels wide, ytenrich stacks the screen into two tiles: the main tile on top and a single tile below holding all the other tabs.

## First things to try

- Open a video, then press [/] or click “Search” in the top bar to search while the video keeps playing beside the results.
- Drag any tab to the edge of a tile to split that tile in two, or drag the border between two tiles to resize them.
- Click the numbered buttons after the logo in the top bar, or press [Alt+Shift+1…9], to switch between the nine workspaces.
- Click “+” in the top bar or double-click the empty space on a tab bar to open “New tab” and add another view to a tile.
- Open “Settings” to turn features on or off, or see {keys} for every shortcut.

## The welcome card and a fresh profile

When you first install ytenrich, it opens YouTube and shows a welcome card above the recommended lists. The card states what ytenrich records on your device and includes a “Turn stats off” button. It stays visible until you dismiss it. You can turn recording off or back on later in “Settings”; see {data}.

On a fresh profile, ytenrich has nothing to recommend yet because it has not seen YouTube show you any videos. Until YouTube has shown you some recommendations while you browse, “Home” tells you how to begin and shows a search field so you can start watching. As you browse YouTube, ytenrich collects what YouTube offers and fills your lists; see {lists} and {home}.

=== tiles | Tiles and tabs

Every view inside ytenrich lives in a tab, and every tab sits inside a tile. You can arrange tabs across tiles in any way you want, and ytenrich saves your layout in your browser profile as you change it.

## Opening tabs

There are four ways to open a “New tab” page:

- Click “+” in the top bar to add a “New tab” to the current tile.
- Double-click the empty area of any tile’s tab bar to add a “New tab” to that tile.
- Open a tile’s “…” menu and choose “New tab”.
- Press [Alt+Shift+N] to open a “New tab” in the current tile.

The “New tab” page lists every view a tab can show. YouTube’s own views are “Guide” (YouTube’s navigation menu), “Page” (channels, feeds, and playlists), “Default · Videos” and “Default · Shorts” (YouTube’s home feed while YouTube’s home page is open, or YouTube’s related videos and Shorts shelf on a watch page), “Player”, “Details”, “Chapters” (when the video has chapters), “Comments”, “Chat”, and “Playlist” (while a playlist, mix, or queue plays).

ytenrich’s own views are “Home”, “Videos”, “Continue”, “Live”, “Shorts”, “Mix lists”, “Channels”, “This channel”, “Stats”, “History”, “Notifications”, “Settings”, “Docs”, “Keys”, and “Log”. You can open any of ytenrich’s own tabs more than once. For example, you can keep two “Videos” tabs open at the same time with different filters, or keep several search tabs open side by side. A search tab comes from a search, not from “New tab”; see {search}.

## Closing and reopening

One click on × closes a tab. You can also press [Alt+Shift+W] to close the tab in front of the current tile. “Close pane” in a tile’s “…” menu closes the tile with every tab in it.

Press [Alt+Shift+T], or open a tile’s “…” menu and choose “Reopen closed tab”, to bring back the last tab you closed in the place it came from. Press it again for the one closed before that.

## Moving, splitting, and resizing

Drag a tab along a tab bar to change its order. Drag a tab onto the body of another tile to move it into that tile’s tab bar.

To split a tile by dragging:

- Drag a tab from any tab bar.
- Move the pointer to an edge of the tile you want to split.
- Release the tab to split that tile in two, placing the tab in the new half.

You can also split from a tile’s “…” menu with “Split right” or “Split down”. With the keyboard, press [Alt+Shift+Enter] to send the tab in front to the next tile. Press [Ctrl+Alt+Shift+H], [Ctrl+Alt+Shift+J], [Ctrl+Alt+Shift+K], or [Ctrl+Alt+Shift+L] to move the tab in front to the tile to the left, below, above, or to the right. If there is no tile on that side, the tab splits off into a new tile there.

Drag the divider between two tiles to resize them. With the keyboard, press [Alt+Shift+-] to make the current tile narrower or [Alt+Shift+=] to make it wider, one step per press, or hold the keys to repeat. See {keys} for the keys that make a tile shorter or taller.

## Maximize, collapse, and vertical tabs

Choose “Maximize tile” in a tile’s “…” menu, or press [Alt+Shift+F], to expand the current tile so it fills the whole window. Choose “Collapse tile” in the “…” menu to shrink a tile to its tab bar; a click on that bar opens it again.

While a tile is maximized or collapsed, a single blue icon appears right after “…” on its tab bar. Click that blue icon to restore the tile to its normal size. You can also restore a maximized tile by pressing [Alt+Shift+F] again, or by pressing [Esc] when focus is outside the video player and text fields.

Choose “Vertical tabs” in a tile’s “…” menu to place that tile’s tabs in a vertical column along its left side, one tab per line with its full title. This makes it easier to read long titles when you keep several search tabs open in one tile. In a narrow tile, the column narrows while still keeping the titles visible. Each tile remembers its own “Vertical tabs” setting as part of the workspace layout.

## Tab width and scrolling

Tabs always show their titles. When a tile holds more tabs than fit across its bar, the tabs scroll sideways while the “…” button stays fixed at the left end.

By default, tabs share one uniform width set by “Layout: Tab width” in “Settings” (default 95 px before tab bar scaling). A title longer than the tab width ends in “…” and shows the full title in its tooltip when you hover over it. Setting “Layout: Tab width” to 0 sizes each tab to fit its own title. You can also scale the tab bars with “Layout: Tab bar scale” and the rest of ytenrich’s interface with “Layout: UI scale”.

## The tile menu and the current tile

Every tile’s tab bar starts with “…” on the left. Clicking “…” opens that tile’s menu, with each action’s keyboard shortcut printed beside it:

- “New tab” opens the “New tab” page in that tile.
- “Search tabs” opens the search panel over that tile, the same as [Alt+Shift+O].
- “Maximize tile” and “Collapse tile” expand or shrink the tile.
- “Vertical tabs” switches that tile between a horizontal tab bar and a left-side tab column.
- “Split right” and “Split down” split the tile.
- “Reopen closed tab” brings back the last closed tab where it was.
- “Close pane” closes the tile and its tabs.
- “Reset layout” restores the current workspace to ytenrich’s default layout; see {workspaces}.
- “Docs” opens this guide, and “Keys” the list of keys alone.

The current tile is the tile you last clicked or moved to with the keyboard. Its front tab keeps a blue underline, while the front tabs of all other tiles turn grey. Keyboard shortcuts and the “+” button in the top bar act on the current tile. Hover over any tab to see its shortcut chord ([Ctrl+Alt+Shift+1…8], or [Ctrl+Alt+Shift+9] for the last tab) in its tooltip.

=== workspaces | Workspaces

A workspace is a complete layout of tiles and tabs, similar to a virtual desktop. ytenrich gives you nine workspaces and shows one at a time.

## Switching workspaces

Click any of the numbered chips 1 to 9 after the logo in the top bar, or press [Alt+Shift+1…9], to switch workspaces.

The workspace chips keep a single uniform width. When the browser window narrows, the chips give up space first so that the “Search” button, or YouTube’s own search box, keeps its size. On a narrow window, the chip strip scrolls sideways and fades toward the side that holds hidden chips. When there is only room for a couple of chips, the strip hides altogether, and you can still switch workspaces with [Alt+Shift+1…9].

## Default layouts

On YouTube, the first five workspaces come with preset layouts:

- Workspace 1 places the main tile large at the top left above “Videos”, “Shorts”, “Mix lists”, “Stats”, “Channels”, and “This channel”, with “Details”, “Videos”, “Comments”, “Chat”, “History”, “Notifications”, “Settings”, “Docs”, “Guide”, and “Log” in one column on the right.
- Workspace 2 places “Details” at full height beside the player.
- Workspace 3 places “Comments” at full height beside the player.
- Workspace 4 places “History” at full height beside the player.
- Workspace 5 gives the player the full width of the window, with “Details” and recommended lists below it.

Workspaces 6 through 9 start as a single “New tab” page for you to build as you like. YouTube Music and YouTube’s native Shorts player each keep nine separate workspaces of their own; see {music} and {watching}.

## Saving and resetting layouts

Every change you make to tiles, splits, tab order, or “Vertical tabs” is saved automatically in your browser profile. If you have already modified a workspace, it keeps your tabs even when ytenrich’s default layout changes.

To switch a workspace back to ytenrich’s default layout, choose “Reset layout” from any tile’s “…” menu. To reset every workspace at once, use “Layout: Reset tiling layout” in “Settings”.
`;
