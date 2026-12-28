# Layout

## Window-size classes

Rekta has two layouts, and the **place** decides which one it uses: a
place is a size container, so a pane in a split decides by its own
width, not the window's.

- **Sideways**: the place is at least `breakpoint.sideways-scroll-min`
  (760px) wide **and** the viewport is taller than
  `breakpoint.short-height` (480px).
- **Compact**: everything else. That covers a phone, a landscape phone,
  a short or narrow window, a pane, and 400% zoom.

When the class changes (a window is resized, a phone turns, a pane
opens), the current section stays current: the panorama re-aligns to
it rather than keeping a pixel offset that now points somewhere else.
Whoever stood at the very top stands there afterwards too, with what is
above the panorama in sight.

## Panorama

A panorama is a single place rendered as a canvas wider than the
viewport, divided into named sections placed side by side. The user
scrolls through it horizontally; a section strip (a pivot of section
links) hints at what's further along and jumps to a section. It shows
only while a section reaches out of the window
([navigation.md](navigation.md)).

- **Sideways:** the panorama fills the height between the app's fixed
  chrome. Sideways motion comes from a horizontal drag, a scrollbar, the
  keyboard (see [navigation.md](navigation.md)), or the vertical mouse
  wheel (below). Sections scroll *vertically within themselves* if their
  own content overflows; the panorama never grows taller than its box.
  Sections are sized in tile units (`--rk-sec-w`), so a wider window
  shows more sections, never wider ones.
- **Compact: vertical only.** Sections stack top to bottom and the page
  scrolls, like any normal mobile page. Sideways motion on a phone fights
  the system's back gesture and reads as unnatural, so it is never used
  for page content there. The section strip stays a horizontal strip and
  sticks under the banner as long as the page scrolls, so the user
  always sees where they are.
- **Fit first.** When every section fits, nothing scrolls: no trailing
  spacer, no scrollbar and no section strip; the arrow keys still go from
  section to section. A jump
  aligns a section flush left, or as far as the panorama can scroll.
- **The thin scrollbar.** A scroller whose content overflows shows a thin
  scrollbar that is only its grip: no track, no arrows, square corners,
  `size.scrollbar-thickness` (6px) across and at least
  `size.scrollbar-grip-min` (11px) along, whatever the content's length.
  At rest the grip is `line`; under the pointer and while
  dragged it is `text-faint`. It stands as long as the content
  overflows and never fades in or out: motion does not hide information.
  It has a gutter of its own, as wide as the platforms' classic thin bar
  reserves (10px), with the grip inset 2px in it: the content is narrower
  by the gutter while it overflows, nothing lies under the bar, and
  without overflow there is no gutter. Where `panorama()` or `pivot()`
  runs, a section (a facet shown side by side is one), which is sized
  in tile units, instead grows by the gutter while it overflows: its
  content keeps the width it has without the bar, so its tile columns
  stay and nothing in it rearranges when the bar comes or goes; only
  the sections after it move on, by the gutter (to within a pixel under
  page zoom). A platform whose bar takes no
  room (an overlay bar) has no gutter and nothing grows. The sizes are
  what Chromium paints for its native `thin` scrollbar, so web and native
  are equally thick.
  A platform with a native thin scrollbar uses it and gives it only
  Rekta's colour. On the web every scroller asks for it:
  `scrollbar-width: thin` and `scrollbar-color: var(--rk-line) transparent`
  (the colour is set on the root and inherited; sheets, the side panel,
  the session bar, `.rk-float`, the palette's list, the table wrap, the
  split panes, the panorama and its sections and the page itself). The
  native bar is the browser's: Chromium's `thin` also paints arrows and
  rounds the grip's ends, and darkens the grip under the pointer. The
  section strip and the recent stack are the exceptions: they scroll
  sideways without a bar (`scrollbar-width: none`), by drag, keys or the
  wheel, and say where they go by what they show. rekta-core draws the
  grip itself for `rk_scroll`.
- **Never flush at the edge.** When the sections reach past the window,
  the window's edge never falls on a section's edge or in the gap: it
  falls inside a section, at least `space-xl` from either of its ends,
  so a piece of the next section always says there is more. The sections
  keep their size; the gap between them (`space-xl`) changes by as little
  as that takes, either way, never below `space-m`; the gaps of one
  panorama stay even. A last section cut by less than `space-xl` fits
  whole instead, when a smaller gap lets it. The rule holds with the first section at the
  start, and with any section a jump aligns there when the sections are
  all as wide. No motion; when everything fits, it does not apply.

## A section's space

Sections, and the titles in them, are set apart by space, not by
frames. A space says how near two things are: the wider the step, the
less they belong together. The large steps go between the large things;
rows and tiles
stay close, so a list and a tile grid keep what they hold:

| Between | Token |
|---|---|
| A section's content and its top and bottom edge | `space-xl` |
| A section's title and what follows it | `space-l` |
| Any other two blocks of a section | `space-m` |
| A kicker and what follows it | `space-xs` |
| Rows (above and below each) | `space-s` |
| Tiles in a grid | `space-s` |

Stacked (compact), one section stands `space-xl` below the one before
it, with no line between: its title starts the next group. Sideways,
the sections stand `space-xl` apart, as above.

The steps double from 4px while they part things (4, 8, 16, 32);
`space-xl` is `space-l` and `space-m` together (48px) and parts whole
sections.

## Lines only where they structure data

A line parts groups, never the rows of a list. A hairline (1px
`line`) stands in two places and nowhere else:

- between a table's rows and under its head (`rk-table`): the eye
  follows a row across its columns, and where a narrow table stacks,
  each row is a group of its cells,
- between a menu's groups (`rk-menu-sep`).

**The rows of a list have no line** (`rk-rows`, a long list
`rk-virtual`), whatever stands in them and however many there are:
`space-s` above and below each parts them, its first words, semibold
where a row has more than one line, say where it begins, and the row
under the pointer or the keyboard shows itself whole, tinted. A line
between narrow entries is one more thing to read for each of them.

An edge or a mark is no line between things and stays: a floating
surface's edge, a picture's, the frame around today in a month, and the
divider before a toast's action, which parts two groups.

One more line stands only where glass is the ground, under more
contrast, less transparency and on the black ground: the app bar's edge
toward the page, so the page does not pass under it unseen. On glass
the bar has none; its blur parts it from the page.

Everywhere else space and type part things: sections, statements, a
form's error summary, an empty region, a back row, a title bar, the app
bar on glass, a sheet's edge, a side panel's edge, a palette's field, a sticky
strip, the neutral banner. The line is quiet on purpose (1.44:1 on the
light ground, 1.87:1 on the dark), so it is never the only edge of a
control. A resizable divider draws nothing at rest; it shows while it is
hovered, focused or dragged. `node scripts/build.mjs --check` holds the
stylesheet to this list: every read of `line`, in a
border, an outline, a shadow, a fill or any other property, is one of
these lines, the app bar's edge in those three states only, or draws no edge at all (a track, a meter, a scrollbar, a
chart's grid, a row picture's frame). A table's head that
sticks in a section sticks to the section's top edge, above the
`space-xl`. The title is the section's own, one of its direct children.
On the web: `.rk-sec`, its title a `.rk-group`. rekta-core: a
panorama's section, its title a label in `RK_TEXT_GROUP`.

## Sideways scrolling by mouse wheel

Sideways, a plain vertical wheel gesture over a panorama moves it
*sideways*, so the wheel is free to mean "move along this place." The
unit is the **gesture**, not the single wheel event: wheel events less
than `timing.wheel-latch` (200ms) apart are one gesture, and one gesture
belongs to one scroller. Rules, decided when a gesture starts:

1. **Inner scroll first.** If the pointer is over a part of the page
   that still has room to scroll vertically in the wheel's direction
   (a long section, a list), the gesture belongs to it. When that part
   reaches its end mid-gesture, the rest of the gesture stays there: it
   never turns into a sideways move and never passes on to the page,
   and the platform's own answer at that end is left as it is
   ([motion.md](motion.md)). On the web: the part holds its scroll
   chain (`overscroll-behavior-y: contain`) while the gesture lasts;
   nothing cancels the wheel.
2. **Otherwise the panorama.** The gesture moves the panorama sideways,
   and keeps doing so as sections pass under the pointer, even when one
   of them could scroll vertically. Inner scroll gets the *next*
   gesture.
3. **Horizontal input is native.** A trackpad swipe, a tilt wheel or
   Shift+wheel is left alone and scrolls natively. Only a "pure
   vertical" wheel signal is redirected, so nothing scrolls twice.
4. **The ends fall through.** At either end of the panorama, the wheel
   goes to the page, so a user who keeps scrolling past the end gets
   normal page behaviour, not a dead stop.
5. **Ctrl+wheel zooms**, as everywhere.
6. **Compact never redirects.** The wheel always scrolls vertically.

The same applies to a pivot's title strip, inside the strip's own box.
This is a deliberate, named exception to "the wheel scrolls the page":
it only applies to panoramas and title strips, never to ordinary
vertical content.

## A wide facet row below a title block

A place with a title block and controls above its facets (a record, a
detail page, a profile) shows its wide facets (`pivot()`, from
`size.pivot-wide`) as a **stage** under that block:

- **Height.** The row is at most as tall as the window under the sticky
  chrome and above the app bar: the window's visible height, less what
  sticks at the top while the row is in view (a banner, a sticky header,
  the facet strip if it sticks), less the app bar. Shorter content keeps
  the row short. On the web: `100dvh − --rk-stage-top − the app bar`,
  where `--rk-stage-top` is the page's to set; without it, the height of
  an installed phone's top edge ([shell.md](shell.md#installing-and-offline))
  and the banner.
- **The page scrolls first.** The title block scrolls away with the
  page. While the row is not yet whole in view, a vertical wheel over it
  scrolls the window, and stops exactly where the row meets the sticky
  chrome (on the web `pivot()` does it). From there each facet scrolls within
  itself. The row moves sideways by the strip (a title glides its facet
  in), the keys, a scrollbar or horizontal input (a trackpad swipe,
  Shift+wheel); a vertical wheel over the facets never moves it sideways.
- **Jumps land clear of the chrome.** A jump to the row or to a facet,
  or a focus in it, lands its target just below the sticky chrome, so a
  facet's title is never hidden under the sticky header. On the web: the
  row and its facets carry `scroll-margin-top: var(--rk-stage-top)`.

```css
.record { --rk-stage-top: calc(var(--rk-topedge-h, 0px) + var(--rk-banner-h, 0px) + 56px); }   /* the record's sticky header */
```

## Tile grids

- **Compact:** at least two columns, as many `tile-unit` columns as fit,
  each stretched to fill the row: `repeat(auto-fill, minmax(min(tile-unit,
  (100% - gap) / 2), 1fr))`.
- **Sideways:** fixed `tile-unit` cells; a wider section shows more
  columns, never wider tiles.

## Density

Controls and interactive rows (menus, tables, selectable lists) share
one height, `control-height`, and it has two values, picked by the
pointer:

| Density | When | Controls and rows |
|---|---|---|
| Comfortable | Any touch screen is present | 44px (`density.comfortable.control-height`) |
| Compact | A fine pointer (mouse, trackpad) and no touch screen | 32px (`density.compact.control-height`) |

`row-height` was the same value under its own name; it stays for one
release as a deprecated alias of `control-height`. Reading rows keep
their natural height.

The user can choose either (a setting with "by pointer", "comfortable"
and "compact"). The app bar stays 56px high (`size.appbar-height`) with
48px controls in both ([three heights](forms.md#three-heights); on a
phone it may also hold an app's top-level
places: [navigation.md](navigation.md#places-in-the-bar-compact)); touch
targets on a touch screen never drop below 44px.

## Breakpoints

Four widths are explicit design targets, not just "it doesn't break":
at each, the layout is reconsidered for how much more a bigger screen
can usefully show, not just stretched.

| Breakpoint | Token | What changes |
|---|---|---|
| 375px | `breakpoint.mobile` | Panoramas and multi-column grids stack into a single column (two for tile grids); the pivot header is the only thing that still scrolls sideways, as a strip. |
| 1440px | `breakpoint.desktop` | A panorama shows several sections side by side, and at least `space-xl` of the next one at the edge (never flush, above). |
| 1920px | `breakpoint.wide` | All of a panorama's sections fit side by side without scrolling. |
| 2560px | `breakpoint.ultrawide` | Tile grids gain more columns (the tile unit grows slightly, from `--unit` 150 to 170 in the source prototype) and individual tiles can show a second level of detail (e.g. a second chart) instead of sitting in empty space. |

The general rule: a bigger screen shows **more concurrent information**,
never just **bigger whitespace**. Going from 1440 to 2560 should add
columns and detail, not margin.

`breakpoint.sideways-scroll-min` (760px), with `breakpoint.short-height`
(480px), is the one structural breakpoint: it divides the two
window-size classes above. 760px is what a section needs before going
sideways makes sense: four tiles with their gaps (624px), a margin on both
sides (96px) and 40px of the next section, so one sees that it goes on.

## How large screens show more

- A panorama reveals additional sections rather than growing the ones
  already visible.
- A tile grid gains columns and, at the largest step, richer per-tile
  content (e.g. a tile that shows one stat at 1440px can show a stat
  plus a trend line at 2560px).
- A detail view (one record, with secondary panels) can place those
  panels beside the primary content once there's room, instead of
  pushing them below it.
- Multi-column forms and grids (e.g. a list with its own detail form)
  go side by side once there's room for both without cramping either.
