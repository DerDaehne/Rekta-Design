# Collections: tables, selection, split views, trees, long lists

## Table

A table is rows with columns that line up, parted by hairlines, which
no other list has: they lead the eye across the columns
([layout.md](layout.md#lines-only-where-they-structure-data)).

- **Head:** in the kicker's voice (`rk-font-size-small`, semibold,
  `rk-text-quiet`) with a hairline below. It sticks to the top of
  whatever scrolls the table (a section, a split's pane). Where the page
  itself scrolls it, the head sticks below what holds the window's top
  (an installed phone's or tablet's opaque edge, the banner, a section
  strip), so the columns keep their names; the app says which table
  that is. On the web: `data-rk-rolls="page"` on the `.rk-table`.
  Without it the head sticks to the very top of what scrolls.
- **Sort:** a head cell that sorts holds a button (`rk-sort`) and
  `aria-sort`. The sorted column turns `rk-text-primary` with a small
  triangle pointing the way it sorts. A click sorts ascending, the next
  one descending; the other columns let go. The rows move to their new
  places (FLIP), so the user sees what moved.
- **Cells:** the row's main cell is a `<th scope="row">` (semibold, a
  link when the row opens something); numbers align right in tabular
  figures (`rk-num`); a status is a tag. Rows take the density's row
  height.
- **Narrow:** in a place narrower than `bp-sideways-scroll-min`, rows
  stack instead of scrolling sideways: the main cell and the status on
  the first line, the other cells as "label value" below, labelled from
  their column. The head becomes a row of sort buttons. Compact means
  vertical only.

## Search and filters

A row above the list or table: the search field first, then one button
per filter, then "clear filters" (a quiet button) while anything is
filtered.

- **A filter button says what it keeps:** "status: failed, done", or
  "status: any". It opens a menu of checkbox items that stays open, so
  several can be ticked in a row.
- **Search** narrows as you type (a short pause, no button); Escape in
  the field clears it.
- **Facts follow:** the facts line says how many show ("12 runs ·
  showing 3"); no match says so in the region, with "clear filters".
- **The address keeps them** (`#runs?q=web&status=failed`): reload,
  share and back restore them. They replace the address and never add
  a history step: filters are a view of the place, not a place.
- Rows a filter hides drop out of the selection.

## Selection

Rows and list items are chosen by a press on the item itself: no
checkboxes, the item answers, because the row is already the control
([principles.md](principles.md#content-over-chrome)). It works the same
on a table, a list of rows or a grid of items (`Rekta.select()`, or
`table()` for a table).

- **A click selects and shows.** A plain click (or tap) selects that one
  item and shows it: its detail beside the list, or in its place on a
  phone. Clicking its title link does the same.
- **Ctrl/Cmd+click starts the selection mode.** It adds the item to the
  selection. From then on every plain click adds or removes an item,
  until the selection is empty again or Escape ends the mode. Shift+click
  takes the range from the last item; Ctrl/Cmd+A selects every visible
  item.
- **Look:** a pressed item nudges where it is pressed, like a tile but
  smaller (`motion.transform.row-tilt`, `row-press-scale`). A selected
  item takes the **accent** fill with `on-accent` text, and a checkmark
  without a box at its leading edge (the `rk-check` cell of a table, or
  the item's own padding in `rk-rows`). Tags inside keep their word and
  mark. Never a status colour.
- **Keys:** the list is one tab stop; ↑ ↓ (and ← → in a grid) move,
  Home End jump, Space or Enter act like a click (with Ctrl/Cmd or
  Shift as above), Escape ends the selection mode before it would go
  back.
- **The app bar carries it.** In the selection mode the app bar shows
  the count ("3 selected"), the actions that apply to the selection and
  "clear", in place of its own controls. The count is a live region. One
  selected item is not the mode: it is the item being shown.
- An action on a selection that changes data offers undo in a toast and
  puts the rows back where they were.
- Inside an item, a real control (a button, a switch) acts on its own and
  does not select.

## Shown item

In a split view, the item whose detail shows is the selected one: a
plain click selects and shows in one step. In the selection mode the
detail keeps the item it showed.

## Split view

A list and the detail of its current item.

- **Sideways:** side by side. The list takes `--rk-split-w` (four tile
  units by default), the detail the rest; neither pane gets narrower than
  `size.pane-min`. Each pane scrolls itself. Between them, no line at
  rest: an invisible 9px handle that shows 2px of
  `rk-text-faint` while hovered, focused or dragged.
  The handle is a focusable separator: ← → move it by `space-m` (Shift:
  four times), Home End to the limits, a double click resets it, and the
  width is remembered.
- **Compact:** one pane at a time. Choosing an item goes from the list
  to the detail; the detail starts with a crumb back to the list.
- **Address:** the current item is part of the address (`#runs/4182`),
  so it can be shared and reloaded. Sideways, choosing an item replaces
  the address (the list stays in view, so there is nothing to go back
  to); compact, it is a step of its own, and back returns to the list
  with the item's row focused. A deep link to an item puts the list
  underneath.
- **Motion:** sideways, the new item slides in from its side like a
  facet; compact, the panes go as places do.

## Columns and editing

- **Column widths:** an invisible 9px handle on each head cell's
  trailing edge, a hairline while hovered, focused or dragged (like a
  split's divider). ← → size it by `space-m` (Shift: four times), Home to
  the narrowest, a double click resets it. Widths are remembered.
- **Showing columns:** a "columns" menu button with a checkbox item per
  column; a hidden column is gone from the head and every row, and
  stays gone on the next visit.
- **Editing in place:** a cell that can change (`data-rk-edit`) edits on a
  double click, or F2 on its row. The cell holds a field; Enter or Tab
  keeps the value (Tab goes on to the next editable cell), Escape puts
  the old one back. While the server decides, the field waits; a refusal
  says why below the cell, in ink like a tooltip, and the field stays
  open. A kept change lands in the undo history.

## Context menus

A right click, a long press on touch (`timing.long-press`) or Shift+F10
and the context-menu key open a menu where the pointer is, or below the
focused item. It holds the actions for that item, the same ones its
other controls offer: a context menu is a shortcut, never the only way.
On a selectable row it first selects the row, unless the row is already
part of the selection, so its actions apply to what is selected. Keys as
in any menu; Escape or a choice returns focus to the row.

## Tree

A hierarchy, one tab stop (`role=tree`). Rows at the density's height,
indented `space-m` per level, a chevron that turns as an item opens.

- A click selects an item and shows it; the chevron or a double click
  opens and closes it. The selected item takes the accent, like any
  selection ([Selection](#selection)).
- Keys: ↑ ↓ move, → opens a closed item or goes into an open one, ←
  closes an open item or goes up to its parent, Home End, Enter or Space
  shows, `*` opens all siblings, letters jump to the next item that
  starts with them ([navigation.md](navigation.md#typing-filter-or-jump)).
- Opening and closing are [opening in place](#opening-in-place): the
  same chevron, the same motion.

## Opening in place

A row or a section that has more to show may open it right below
itself: a program's step its output ([live.md](live.md#a-programs-steps)),
a settings page its advanced part. What is opened belongs to its row and
takes a few lines; what needs a page of its own is a place, and what
fills a panel's level is one ([states.md](states.md#choosing-in-place)).

- **The chevron stands in front,** in the icon's 20px box, `space-s`
  before the words, as in a tree. It points on while closed and down
  while open, and turns with it (a state change). It is what says that
  there is more; without it nothing opens.
- **The whole row is the control,** at the density's height, with the
  hover tint and the hand of every control. It answers a press by
  opening, so it does not sink as well.
- **What it opens starts under the words,** `space-xs` below the row and
  `space-m` before the next one, without a line, a fill or a frame.
- **Several may stand open.** Opening one closes no other: nothing the
  person opened goes away by itself.
- **A section** does the same with its heading: the words are the
  heading (`lead`), the control is inside it.
- **Keys:** each is a stop of Tab. Enter or Space opens and closes, →
  opens, ← closes. Focus stays on the row; the next Tab goes into what
  it opened. Escape does not close it: it is part of the page, not a
  layer over it.
- **Assistive technology** hears a button that says whether it is open;
  what is closed is not read and takes no focus.
- **Motion:** [opening in place](motion.md#arrive-and-leave).

On the web: a `button.rk-fold` with `aria-expanded` and `aria-controls`
around a `.rk-tree-row`, and right after it the part it opens
(`.rk-fold-body`, `hidden` while closed). `start()` does the rest
([behaviour.md](behaviour.md#foldsscope)).

```html
<ol class="rk-folds">
  <li>
    <button class="rk-fold" type="button" aria-expanded="false" aria-controls="s1"><span class="rk-tree-row"><span class="rk-tree-twisty"></span><span class="rk-meta">14:02</span><span>read three files</span></span></button>
    <div class="rk-fold-body" id="s1" hidden>…</div>
  </li>
</ol>
<h3 class="rk-group"><button class="rk-fold" type="button" aria-expanded="false" aria-controls="adv"><span class="rk-tree-row"><span class="rk-tree-twisty"></span><span>advanced</span></span></button></h3>
<div class="rk-fold-body" id="adv" hidden>…</div>
```

## Long lists

A list of any length in a bounded scroller (`rk-virtual`): only the rows
in view and a few around them exist, at the density's control height, so ten
thousand lines scroll like ten. It is one tab stop (a listbox; the active
row by `aria-activedescendant`, each row its position and the list's
size) and chosen like any list ([Selection](#selection)). ↑ ↓ PageUp
PageDown Home End move; Shift extends the selection; letters jump to the next line that
starts with them, as in every list whose entries take focus
([navigation.md](navigation.md#typing-filter-or-jump)).

A row that a key leads to is brought into view just far enough to stand
there whole, and it stays whole while the gaps stretch
([motion.md](motion.md#scrolling)).

## A picture in a row

A list whose items may be pictures (a history of what was copied,
recent captures, received files) shows a small picture of such an item
in its row, so the eye knows it at once. It is the item itself, not an
icon: a picture icon says who or what the item comes from, at 20px
([shell.md](shell.md#picture-icons)); this picture shows what the item
is.

- **Where:** at the row's leading edge, where an icon would stand,
  centred on the row's words; the words follow it after `space-m`, the
  row's own gap. A row whose item is not a picture keeps its own start
  (its icon, or its words): the picture marks the rows that are
  pictures.
- **Size:** a square at the density's control height (`control-height`:
  44px comfortable, 32px compact), as the quiet icon button at a row's end
  ([forms.md](forms.md#one-size-of-control)); the row keeps its
  `space-s` above and below it. The compact density makes it smaller
  with every control.
- **Ratio:** whatever the picture's shape, it fills the square, cropped
  about its centre and never stretched, as a toast's picture is cropped
  square ([states.md](states.md#a-notification-from-another-program)).
  Every such row has the same box, so their words start at one edge.
- **Edges:** square corners, as everything in Rekta but a tile
  (`radius.tile`). A
  hairline (1px `line`) lies inside its
  edge, so a picture as light or as dark as the ground keeps its box in
  both themes.
- **While it loads,** its square stands in `surface`, still: the row
  has its height from the start, and nothing moves when the picture
  arrives. No busy line and no shimmer
  ([states.md](states.md#data-states)).
- **When it cannot be shown** (it is gone, or in a form the platform
  cannot read), the square stays as it stood while loading. No
  broken-picture sign and no error colour: the item is there and its
  words say what it is; only its picture is missing, and that is not a
  failure of the item. A platform that draws a sign of its own in a
  picture it cannot read (a browser does) is given no picture to draw
  instead.
- **Words:** two lines. The first says what the item is, one line cut
  with an ellipsis; for a picture without words of its own, its kind and
  size ("image 640 × 480"). The meta line under it (`rk-meta`) says
  where it came from and when ("Screenshot · 14 min ago").
- **Its name** is the row's words: the first line, then the meta line
  ("image 640 × 480, Screenshot, 14 min ago"). The picture adds nothing
  a screen reader could say, so it is hidden from assistive technology.
  A file name never stands in for the words, shown or read: a program
  made it, and it rarely says what the picture shows.
- **Selected,** a row keeps its picture as it is, beside the checkmark.

On the web: `img.rk-row-pic` with `alt=""` as the row's first child
(another element that draws a picture, such as a `canvas`, works the
same), its words in the next one; `rekta.css` sizes, crops and frames
the picture and gives the words the rest of the row. The two lines are
the product's to lay out, as any row's words (the showcase stacks two
spans, each cut with an ellipsis). A picture that cannot be shown:
`start()` gives it a transparent pixel for its source, so no browser
draws its broken-picture sign there. Without `rekta.js`, `rekta.css`
covers the sign where the browser draws an image's `::after`
(Chromium, Firefox); WebKit does not, so a page without the script
gives the picture a transparent 1 × 1 GIF with a colour table itself on
its `error`, as `start()` does (under a GIF without one, WebKit shows
the page's ground instead of `surface`).

```html
<ul class="rk-rows">
  <li><img class="rk-row-pic" src="capture.png" alt=""><span><span>image 640 × 480</span><span class="rk-meta">Screenshot · 14 min ago</span></span></li>
</ul>
```

## A person

A person is a name with a square picture beside it, or a quiet sign
where the product has none.

- **The picture is a row's picture** (above): square, cropped about its
  centre, square corners, a hairline inside its edge, and its square
  stays still while it loads. In a list and beside a comment it has the
  control height, in a line of text the icon's 20px.
- **Without a picture a quiet sign stands in its place:** the `user`
  icon at its 20px in `text-quiet`, centred in the same box,
  with no fill and no frame. So all names start at one edge. It is the
  same for everyone: no initials, no pattern made from the name.
- **No colour per person,** not for the picture's edge, the name, or
  what they wrote ([colour.md](colour.md#status-vocabulary)).
- **Always with the name.** A picture never stands alone, so it is
  hidden from assistive technology, which reads the name.
- **What a person is doing is a word** in the row's meta line ("away
  since 14:00"), never a dot on the picture.
- **A comment** has the picture at its top, the name in semibold and the
  time in the meta tone on one line, the text under them at the same
  edge.
- **Several people in one line:** two of them by name, each with their
  picture, then the number of the others ("Mara Lind, Jonas Weber, +3"),
  which opens the list of all. Pictures never overlap in a stack.

On the web: `img.rk-row-pic` with `alt=""` in a row, or the icon as
`svg.rk-icon.rk-row-pic` with `aria-hidden="true"`; in a line
`.rk-person` around either and the name; for a comment `.rk-post`,
whose first child is either.

```html
<ul class="rk-rows">
  <li><img class="rk-row-pic" src="mara.jpg" alt=""><span><b>Mara Lind</b> <span class="rk-meta">writes the travel plan</span></span></li>
  <li><svg class="rk-icon rk-row-pic" aria-hidden="true"><use href="#rk-i-user"/></svg><span><b>Tomas Ek</b> <span class="rk-meta">away since 14:00</span></span></li>
</ul>
<p><span class="rk-person"><img class="rk-row-pic" src="mara.jpg" alt="">Mara Lind</span>, …</p>
<div class="rk-post"><img class="rk-row-pic" src="mara.jpg" alt=""><p><b>Mara Lind</b> <span class="rk-meta">14:05</span></p><div class="rk-post-text"><p>The ferry does not run on Sundays.</p></div></div>
```

## Removing entries

A list whose entries a person may remove (notifications, recent files,
a queue) offers three ways, and every one is followed by the undo toast
([live.md](live.md#undo)):

- **A button** in the row: a quiet icon button (`close` or `trash`) with
  its name ("dismiss", "remove"). It is the way that is always there;
  the other two are shortcuts, as a context menu is.
- **Delete** (⌫ on a keyboard without Delete) removes the focused entry,
  outside text fields; focus moves to the next entry, or to the one
  before at the end. When no entry is left, focus moves to the control
  before the list in the focus order (where Shift+Tab from the list
  goes), else to the place's focus fallback
  ([behaviour.md](behaviour.md), "Where focus goes back"); in a sheet,
  which holds focus ([states.md](states.md)), it never leaves the sheet:
  it ends at the sheet's title. The same when
  the button or a drag removes the entry that has focus, and when a
  control that empties the list (live.md's "dismiss all") hides itself
  with it.
- **Dragging it away:** the entry follows the pointer sideways towards
  its trailing edge only; let go past half its width, or thrown that
  way, it leaves and the rest close the gap, let go before it glides
  back. The drag
  starts only when the movement is sideways (a vertical one stays a
  scroll) and never within `space-l` of the window's edges, where a
  phone's back gesture begins ([layout.md](layout.md)). It never starts
  on a control in the row, and a click that ends it is cancelled:
  dragging never activates.

`removable(list, { onRemove })` does all three on the web;
rekta-core's lists and tables take Delete with `rk_list_on_remove()`
(the drag is the web's for now).

## Ordering by hand

Items that can be reordered carry a grip (`rk-grip`: six squares) at
their leading edge; dragging anywhere else never moves them, so a click
still selects. Dragged, the item lifts as a floating surface (bg and a
1px edge, no shadow), the others make room in `duration-small` while
the drag runs, and on release everything settles in `duration-part`.
From the keyboard: Space or Enter on the grip picks the item up, ↑ ↓ move it, Space or Enter puts it down, Escape
puts it back; Alt+↑ ↓ moves it at once. Each step is said in a live
region. A move lands in the undo history.

