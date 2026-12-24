# Own elements: building what Rekta does not have

Rekta does not hold every element a product will need, and it should
not: a product that only assembles Rekta's parts is a product nobody
had to design. When a product needs an element of its own (a timeline,
a canvas, a control for its own domain), it builds it from Rekta's
principles, its tokens and its fixed measures. It keeps every
[promise](principles.md#promises) and may leave a
[default](principles.md#defaults) where its case is not the main one.
This page gives the order of the decisions, the measures that are the
same everywhere, how to leave a default without losing the whole, and
one element worked through.

## Twelve decisions, in order

Take them in this order: each one narrows the next. Every decision
names the rule it answers to; where the rule leaves the case open, the
element decides and says why.

1. **Does Rekta have it already?** Map it onto a pattern first: a tile
   whose fill is a status ([tiles.md](tiles.md#what-a-tile-does)), a
   row, a control, a floating surface, a sheet, a banner, a toast, a
   live region, a growing list, a chart. A near fit used as it is beats
   a new element; a near fit that needs one default left is still a near
   fit ([below](#leaving-a-default)). Only when nothing fits does a new
   element begin, and what Rekta leaves out on purpose has its
   substitute [below](#what-rekta-leaves-out).
2. **What it means, and what kind of thing it is.** Information, a
   control or a surface. A control has one meaning
   ([tiles.md](tiles.md#status-region-figures-with-their-own-controls));
   a tile never changes data, it opens or it informs
   ([tiles.md](tiles.md#what-a-tile-does)); the element's one thing
   comes first ([principles.md](principles.md#decide-what-matters)).
3. **Its layer.** Content, app bar, banner, toast, a floating surface or
   the modal layer, in that order from the bottom
   ([states.md](states.md#layers)); a new element takes a layer that
   exists.
4. **Colour, from the roles only.** The ground and the text levels for
   everything that is not a state. A status colour only for that
   status, with its word ([colour.md](colour.md#status-vocabulary)); the
   accent only for an action, a selection or focus
   ([colour.md](colour.md#the-accent)); content fills only as the whole
   set, never one picked for its hue
   ([colour.md](colour.md#content-fills)); a program or a person
   ([collections.md](collections.md#a-person)) is named, never coloured. A role that is missing is reported to Rekta,
   not invented.
5. **Type.** One size of the scale and one weight for each part
   ([typography.md](typography.md#scale),
   [typography.md](typography.md#weight-and-case)); the three levels of
   title, heading and kicker give its order
   ([typography.md](typography.md#three-level-title-hierarchy)); figures
   that change stand in tabular figures.
6. **Space and size.** The spacing tokens between parts
   ([layout.md](layout.md#a-sections-space)); one control height per
   density ([forms.md](forms.md#one-size-of-control)); a target of at
   least 44px on a side under touch, whatever its visible shape
   ([accessibility.md](accessibility.md#touch-targets)); tiles on the
   tile unit; square corners, a tile's eased by `radius.tile`
   ([tiles.md](tiles.md#radius-02)).
7. **The fixed measures.** A hairline, a stroke, the focus ring, a
   mark's square, an icon's box: the lengths that are the same in every
   theme and density are not tokens but [this list](#fixed-measures).
   An element reads them by name, and draws a line, a ring or a mark
   with the one the list gives for it.
8. **Its states.** At rest; hovered, only where a pointer rests; pressed
   ([tiles.md](tiles.md#press)); focused, with the ring visible on every
   fill ([accessibility.md](accessibility.md#focus-on-fills)); selected
   ([collections.md](collections.md#selection)); disabled with its
   reason ([forms.md](forms.md#disabled-controls-say-why)); pending
   ([states.md](states.md#pending-actions)); loading, empty and failed
   ([states.md](states.md#data-states)); live, stale and offline
   ([live.md](live.md#the-live-contract)). Each one it can be in is
   drawn; none is left to chance.
9. **Motion, as a meaning.** Pick the meaning from the table in
   [motion.md](motion.md) and take its durations and curves as tokens.
   A motion no meaning fits is left out, or the table grows by one
   meaning as specific as the rest: that is a change to Rekta, not to
   the element ([below](#leaving-a-default)). A loop only for something
   really live.
10. **Keyboard and focus.** Everything a pointer does, a key does
    ([accessibility.md](accessibility.md#keyboard-first)). A group of
    like parts is one Tab stop with the arrows, Home and End inside it
    ([navigation.md](navigation.md#a-grid-of-tiles)); Escape closes by
    layers ([navigation.md](navigation.md#who-gets-a-key)); and the
    element says where focus goes when the part that held it leaves.
11. **What a screen reader hears.** A role, a name and a value for
    every part; colour never the only signal
    ([accessibility.md](accessibility.md#also-non-negotiable-carried-from-the-source-product-kept-general));
    changes said politely, a count where many come at once
    ([live.md](live.md#a-growing-list-a-trace-a-log)).
12. **The person's settings.** Under reduced motion every motion is
    instant and its end state still comes
    ([motion.md](motion.md#reduced-motion)); more contrast and less
    transparency ([accessibility.md](accessibility.md#more-contrast-less-transparency));
    forced colours, where an edge and a word must carry what fills
    carried; every theme and both densities ([layout.md](layout.md#density)).

## What Rekta leaves out

Some common elements are missing on purpose. Before one of them is built
as an element of its own, this is what stands in its place.

**Against the rules.** These five contradict what the other pages say:

- **Split button.** A button does one thing; what goes with it stands in
  a menu with a button of its own
  ([navigation.md](navigation.md#app-bar)).
- **Floating button.** No button floats over the content; what is needed
  everywhere is a command in the app bar
  ([navigation.md](navigation.md#app-bar)).
- **Star rating.** A rating is given and shown in words or as a number,
  not in stars ([forms.md](forms.md#inputs)).
- **Navigation drawer.** Places do not hide behind a menu sign; they
  stand in the pivot or in the app bar
  ([navigation.md](navigation.md#pivot)).
- **Carousel.** Content does not lie behind dots: a panorama or a grid of
  tiles shows more of it, and a live tile may show a few items one after
  another ([tiles.md](tiles.md#a-tile-with-several-items)).

**Not needed.** What Rekta has covers these twelve:

| Left out | Instead |
|---|---|
| Boxes for the digits of a one-time code | One field ([forms.md](forms.md#fields)) |
| A free colour picker | A choice of named, checked accents ([colour.md](colour.md#the-accent)) |
| A transfer list (two lists to move between) | Selection in one list ([collections.md](collections.md#selection)) |
| A select that opens a tree | A tree in a sheet ([collections.md](collections.md#tree)) |
| A navigation rail of icons | A pivot down the side, in words ([navigation.md](navigation.md#along-the-top-or-down-the-side)) |
| Page numbers | A long list that loads as it scrolls ([collections.md](collections.md#long-lists)) |
| A preview card on hover | A tooltip for a few words, a split view for the detail ([collections.md](collections.md#split-view)) |
| A pricing table | A table ([collections.md](collections.md#table)) |
| A testimonial | A statement block with its author's name ([typography.md](typography.md#statement-block)) |
| A call-to-action section | One sentence and a primary button ([forms.md](forms.md#buttons)) |
| A cookie notice | A banner, if one is ever needed ([states.md](states.md#a-lasting-state)) |
| A product card | A tile or a row with a picture ([tiles.md](tiles.md#no-cards)) |

**No tour at the first start.** Nothing stands in front of the content to
explain it: no spotlight, no bubble with "next", no welcome. An empty
place says what will be there and the way on
([states.md](states.md#data-states)), and the list of keys behind `?`
shows the shortcuts ([navigation.md](navigation.md#keyboard)).

## Fixed measures

Tokens hold what changes: with the theme, the density, the product, the
person's settings. What never changes, Rekta writes as a length: a
hairline is 1px in every theme, the focus ring 2px at 2px from its
control. Those lengths are listed in `tokens/rekta.fixed.json`, each
with the rule it serves and the page that says it. They ship with the
tokens: as `fixed` in `dist/rekta.tokens.json` (id, px, rule, see,
and how a derived one follows from others), and as `RK_FIX_*` in
rekta-core's generated header. A port reads them as data, never from
the stylesheet.

- **An element of a product's own** draws its lines, rings, marks and
  icon boxes with these, and everything else with tokens. A shape that
  only it has (the length of its own mark, the height of its own bar)
  is the element's, like its content: the element says it once, in its
  own code, with its reason. When a second element needs the same
  length, it belongs in this list: report it.
- **The check.** `node scripts/build.mjs --check` holds `rekta.css` to
  the list: every length it writes in px or rem is claimed by an entry
  of the same value at a place the entry names, or it is a token written
  out where a query cannot read a property (`writtenOut`, the
  breakpoints). A place is a selector the entry is written in today and
  a property or one of its longhands. The selector's subject, what it
  ends in, is the place: `.rk-tile .rk-newthing` is `.rk-newthing`, not
  `.rk-tile`, and each selector of a list needs its own place. Only three rules
  hold on every element and name no selector: a border is a hairline or
  a stroke, an outline a hairline or the focus ring, and an outline
  offset of 2px the ring's distance. A new length fails until it has
  its entry and its rule, also when its value is a common one; an entry
  written nowhere it says fails too. An entry that comes from `rekta.js`
  names the text the script writes for it, and the check fails when
  that text is gone; a new number in the script is not found by the
  check, so a change there adds its entry by hand.

### The list

Lengths in logical px. A derived measure follows from the others as its
entry says; the table here and `tokens/rekta.fixed.json` name the same
measures, and `--check` holds them to each other.

| Measure | px | Rule |
|---|---|---|
| `hairline` | 1 | Parts a table's rows and a menu's groups, never the rows of a list, and, where glass is the ground, the app bar from the page, in text-contrast-low; a field's frame, a lifted item's edge and every edge forced colours keep are hairlines too. ([principles](principles.md#glossary)) |
| `stroke` | 2 | The heavier line that is a control's own shape: a button's frame under more contrast, a check box, a toggle's track, a segment, an error's frame, a tick, a handle in use, a status tile's frame under more contrast, a legend's line. ([principles](principles.md#words-shapes-and-motion-are-the-controls)) |
| `focus-ring` | 2 | The keyboard focus ring's width, in focus (the accent, ink by default), on every control. ([accessibility](accessibility.md#focus-on-fills)) |
| `focus-ring-offset` | 2 | The ring stands this far off the control; inside a row, a list or anything clipped at its edge it stands as far inside instead. ([accessibility](accessibility.md#focus-on-fills)) |
| `focus-ring-offset-wide` | 4 | The ring's distance where the control's own edge or mark would touch it: an error summary, a chart, a selected row filled with the accent. ([accessibility](accessibility.md#focus-on-fills)) |
| `focus-ring-reach` | 6 | What a container that clips leaves free at its edge, so a child's ring is never cut. Derived: focus-ring + focus-ring-offset-wide. ([accessibility](accessibility.md#focus-on-fills)) |
| `focus-ring-inset-tile` | 5 | On a tile the ring stands inside its fill, in the tile's text colour, so it shows on every fill and the gap between tiles stays clear. ([accessibility](accessibility.md#focus-on-fills)) |
| `focus-ring-inset-toast-action` | 10 | On a toast's action the ring stands inside the action, clear of the toast's edge, which clips. ([states](states.md#pending-actions)) |
| `month-today-inset` | 3 | Today's 1px frame stands inside its day's cell, so a focus ring on the cell stays apart from it. ([forms](forms.md#a-month-to-look-at)) |
| `link-underline` | 1 | A link's underline; it doubles while hovered. ([typography](typography.md#weight-and-case)) |
| `link-underline-hover` | 2 | A hovered link's underline. ([typography](typography.md#weight-and-case)) |
| `link-underline-offset` | 3 | How far a link's underline stands below the text. ([typography](typography.md#weight-and-case)) |
| `busy-line` | 2 | The working line along a region's top or under a pending button. ([states](states.md#pending-actions)) |
| `pending-line-below` | 6 | A pending button's line runs this far below the button. ([states](states.md#pending-actions)) |
| `toast-countdown-line` | 2 | The line along an undo toast's foot that shrinks as the undo window runs out. ([states](states.md#pending-actions)) |
| `spark-wipe-overhang` | 2 | A sparkline draws in under a wipe that reaches this far past its box, so the 2px stroke is never clipped. ([data](data.md#sparklines)) |
| `tag-square` | 8 | The square before a status word: a tag, a destructive button, a field's error, an error summary, an age gone stale, a failed empty state, the live pulse, a refusal under a cell. ([colour](colour.md#status-vocabulary)) |
| `tag-square-edge` | 1 | A tag's square keeps an edge in the words' colour where its fill could sink into the ground: in an ink toast, in a selected row. ([colour](colour.md#status-vocabulary)) |
| `mark-gap` | 6 | Between a mark or an icon and its word: a tag, a legend key, a sort arrow, a control in the app bar. ([colour](colour.md#status-vocabulary)) |
| `icon` | 20 | An icon's box, on its 20 × 20 grid; a picture icon, a check box, a grip, a tree's twisty and the room an icon keeps in a menu take the same box. ([shell](shell.md#icons)) |
| `icon-small` | 16 | A smaller icon box, where an icon stands inside a field or beside small words: search, a date field's picker, a crumb, a back row. ([shell](shell.md#icons)) |
| `check-box-half` | 10 | Half the check box, to centre its tick on the label's line. Derived: icon / 2. ([forms](forms.md#inputs)) |
| `check-box-press` | 4 | A check box or radio being pressed shows the hover tint this far around it. ([forms](forms.md#inputs)) |
| `radio-dot` | 4.5 | Deprecated, for one release: a chosen radio's dot, as a radius; its edge softens over the next pixel. ([forms](forms.md#inputs)) |
| `radio-dot-edge` | 5.5 | Deprecated, for one release: where a chosen radio's dot has faded out. Derived: radio-dot + 1. ([forms](forms.md#inputs)) |
| `chevron` | 6 | A chevron drawn from two lines: a menu item with a second level, a back row, a tree's twisty; set in the twisty's box this far from its corner. ([collections](collections.md#tree)) |
| `chevron-stroke` | 1.6 | A drawn chevron's line, the icons' stroke. ([shell](shell.md#icons)) |
| `chevron-nudge` | 2 | A menu's chevron moves this far towards the side it points away from, so its point lines up with the words. ([states](states.md#floating-surfaces)) |
| `twisty-open-nudge` | 1 | An open tree branch's chevron moves this far down and along as it turns, so it stays centred. ([collections](collections.md#tree)) |
| `tick-width` | 10 | A checkmark's long side, before it is turned 45°: one size for a selection's, a combobox option's and a done step's. ([collections](collections.md#selection)) |
| `tick-height` | 6 | A checkmark's short side, before it is turned; a combobox option's tick the same. ([collections](collections.md#selection)) |
| `tick-raise` | 5 | A row's checkmark is raised this far from the middle of the row, so the turned mark sits on it. ([collections](collections.md#selection)) |
| `tick-lift` | 3 | In a check column the checkmark stands this far above the cell's foot, and before a done step as far above the middle. ([collections](collections.md#selection)) |
| `option-tick-raise` | 3 | A combobox option's tick is raised this far, so the turned mark sits on the line. ([forms](forms.md#inputs)) |
| `option-tick-gap` | 2 | Between a combobox option's tick and its words, beside the gap of the row. ([forms](forms.md#inputs)) |
| `check-lead` | 14 | The room before a selectable row's words for its checkmark, and a table's check column. ([collections](collections.md#selection)) |
| `error-list-indent` | 14 | An error summary's list stands in by a tag's square and its gap, under the words. Derived: tag-square + mark-gap. ([forms](forms.md#check-late-correct-early)) |
| `error-list-gap` | 2 | Between two errors in a summary's list. ([forms](forms.md#check-late-correct-early)) |
| `legend-line-length` | 14 | A chart legend's key for a line series. ([data](data.md#charts)) |
| `legend-box` | 10 | A chart legend's key for a bar or area series. ([data](data.md#charts)) |
| `sort-arrow` | 4 | A sorted column's triangle, drawn by borders so forced colours keep it. ([collections](collections.md#table)) |
| `field-text-floor` | 16 | A field's text is never smaller under a coarse pointer, so a phone does not zoom into it. ([forms](forms.md#fields)) |
| `field-padding` | 12 | A field's inner room at its sides. ([forms](forms.md#fields)) |
| `field-padding-error` | 11 | A field in error keeps its text in place while its frame grows from 1 to 2px. Derived: field-padding - (stroke - hairline). ([forms](forms.md#fields)) |
| `textarea-padding-block` | 10 | A text area's inner room above and below. ([forms](forms.md#fields)) |
| `textarea-min-height` | 88 | A text area is at least this tall: room for three lines. ([forms](forms.md#fields)) |
| `field-button` | 36 | The room at a select's or a combobox's end for its chevron, and the combobox's button. ([forms](forms.md#inputs)) |
| `combo-padding-end` | 40 | A combobox's text ends this far from its edge, before the button. ([forms](forms.md#inputs)) |
| `field-chevron-near` | 14 | A field's chevron: its first arm, from the edge of its room. ([forms](forms.md#inputs)) |
| `field-chevron-far` | 18 | A field's chevron: its second arm, from the edge of its room. ([forms](forms.md#inputs)) |
| `field-chevron-arm-width` | 4 | A field's chevron: each arm's width. ([forms](forms.md#inputs)) |
| `field-chevron-arm-height` | 6 | A field's chevron: each arm's height. ([forms](forms.md#inputs)) |
| `field-chevron-half-line` | 0.55 | A field's chevron is drawn as a line this far either side of its middle. ([forms](forms.md#inputs)) |
| `field-chevron-edge` | 1.05 | Where a field's chevron line has faded out, for an even edge. Derived: field-chevron-half-line + 0.5. ([forms](forms.md#inputs)) |
| `date-picker-padding` | 2 | Room around a date field's picker icon. ([forms](forms.md#inputs)) |
| `toggle-width` | 46 | A toggle's track. ([forms](forms.md#inputs)) |
| `toggle-height` | 22 | A toggle's track. ([forms](forms.md#inputs)) |
| `toggle-inset` | 2 | Between a toggle's frame and its fill; its thumb reaches over the frame by the same. ([forms](forms.md#inputs)) |
| `toggle-thumb` | 12 | A toggle's thumb, the full height of the track. ([forms](forms.md#inputs)) |
| `toggle-fill-gap` | 14 | An on toggle's fill stops short of the thumb by this much. Derived: toggle-thumb + toggle-inset. ([forms](forms.md#inputs)) |
| `toggle-travel` | 34 | How far the thumb moves when the toggle turns on. Derived: toggle-width - toggle-thumb. ([forms](forms.md#inputs)) |
| `slider-track` | 6 | A slider's track. ([forms](forms.md#inputs)) |
| `slider-thumb-width` | 10 | A slider's thumb, an ink bar. ([forms](forms.md#inputs)) |
| `slider-thumb-height` | 24 | A slider's thumb, an ink bar. ([forms](forms.md#inputs)) |
| `slider-thumb-raise` | 9 | The thumb is centred on the track. Derived: (slider-thumb-height - slider-track) / 2. ([forms](forms.md#inputs)) |
| `segment-overlap` | 2 | Neighbouring segments share one frame. Derived: stroke. ([forms](forms.md#inputs)) |
| `cell-edit-inset` | 2 | A table cell being edited keeps this much room above and below its field. ([collections](collections.md#columns-and-editing)) |
| `cell-edit-shrink` | 6 | A cell's field is this much lower than the row, so the row keeps its height. Derived: 2 × cell-edit-inset + stroke. ([collections](collections.md#columns-and-editing)) |
| `cell-error-gap` | 2 | A refusal under a cell stands this far below it. ([collections](collections.md#columns-and-editing)) |
| `handle-width` | 9 | A column's or a split's handle: the target around its 1px line. ([collections](collections.md#split-view)) |
| `handle-half` | 4 | A handle stands half over each side of its line. Derived: (handle-width - hairline) / 2. ([collections](collections.md#split-view)) |
| `progress` | 4 | A progress bar, and the meter in a level indicator. ([data](data.md#progress)) |
| `meter` | 6 | A meter. ([data](data.md#meters)) |
| `share-gap` | 2 | Between the parts of a bar of shares, and the narrowest a part gets. ([data](data.md#shares-of-a-whole)) |
| `dot` | 4 | One of the dots that run while a wait blocks the screen, and their line. ([data](data.md#progress)) |
| `dots-rest-step` | 10 | Under reduced motion the dots stand still in the middle, this far apart. ([data](data.md#progress)) |
| `dots-rest-start` | 22 | Under reduced motion the first dot stands this far before the middle. Derived: (4 × dots-rest-step + dot) / 2. ([data](data.md#progress)) |
| `bead` | 6 | Deprecated, for one release: one of the beads that cross the middle while a long wait holds the screen. ([data](data.md#progress)) |
| `beads-rest-step` | 12 | Deprecated, for one release: under reduced motion the beads stand still in the middle, this far apart. ([data](data.md#progress)) |
| `beads-rest-start` | 15 | Deprecated, for one release: under reduced motion the first bead stands this far before the middle. Derived: (2 × beads-rest-step + bead) / 2. ([data](data.md#progress)) |
| `tile-padding` | 12 | A tile's inner room, and its status word's distance from the trailing edge. ([tiles](tiles.md#tile-content-patterns)) |
| `tile-word-top` | 10 | A tile's status word stands this far from its top. ([tiles](tiles.md#full-colour-status-tiles)) |
| `appbar-control` | 48 | A control in the app bar is at least this wide and tall. ([navigation](navigation.md#app-bar)) |
| `appbar-control-padding` | 10 | A control in the app bar keeps this much room at its sides. ([navigation](navigation.md#app-bar)) |
| `appbar-place-gap` | 2 | A place in the compact bar stacks its icon and word this close, with this much room at its sides; “more” stacks the same. ([navigation](navigation.md#places-in-the-bar-compact)) |
| `appbar-status-gap` | 4 | The live state in the compact bar stacks its mark and word this far apart. ([navigation](navigation.md#places-in-the-bar-compact)) |
| `glass-blur` | 12 | How far glass blurs what lies behind it. ([colour](colour.md#text-on-glass)) |
| `shading-blur` | 4 | How far the shading behind a sheet or the recent stack blurs what lies behind it. ([states](states.md#layers)) |
| `topedge-floor` | 12 | The least height of the opaque edge behind an installed phone's status bar, for a phone that reports no safe area. ([shell](shell.md#installing-and-offline)) |
| `titlebar-height` | 36 | A title bar drawn by the app, where the system says nothing. ([shell](shell.md#title-bar)) |
| `titlebar-control-width` | 32 | A control in a title bar is at least this wide. ([shell](shell.md#title-bar)) |
| `titlebar-control-height` | 28 | A control in a title bar is at least this tall. ([shell](shell.md#title-bar)) |
| `titlebar-buttons-room` | 140 | Room at a title bar's end for the system's window buttons, until the system says how much (--rk-titlebar-controls). ([shell](shell.md#title-bar)) |
| `tip-padding-block` | 4 | A tooltip's inner room above and below; a refusal under a cell is drawn the same. ([navigation](navigation.md#tooltips)) |
| `tip-max-width` | 320 | A tooltip, or a refusal under a cell, is at most this wide. ([navigation](navigation.md#tooltips)) |
| `float-shift` | 4 | A tooltip and a refusal arrive from this far towards their control. ([motion](motion.md)) |
| `float-min-width` | 192 | A floating surface is at least this wide. ([states](states.md#floating-surfaces)) |
| `float-max` | 384 | A floating surface is at most this wide and this tall. ([states](states.md#floating-surfaces)) |
| `menu-check` | 10 | A menu's check or radio box, with a hairline; beside icons it keeps an icon's room, the box and as much again after it. ([states](states.md#floating-surfaces)) |
| `palette-width` | 640 | The palette is at most this wide. ([navigation](navigation.md#go-to)) |
| `palette-max-height` | 448 | The palette is at most this tall. ([navigation](navigation.md#go-to)) |
| `sheet-width` | 512 | A sheet is at most this wide. ([forms](forms.md#a-form-in-a-sheet)) |
| `toast-max-width` | 512 | A toast is at most this wide in a sideways window. ([states](states.md#pending-actions)) |
| `live-more-padding` | 2 | The quiet button that says how many updates wait keeps this much room above and below. ([live](live.md#the-live-contract)) |
| `stacked-cell-gap` | 2 | A table row stacked in a narrow window keeps its cells this close. ([collections](collections.md#table)) |
| `grip` | 24 | A grip to order by hand is this wide. ([collections](collections.md#ordering-by-hand)) |
| `search-icon-start` | 10 | The search field's icon stands this far from its start. ([collections](collections.md#search-and-filters)) |
| `search-text-start` | 32 | The search field's text starts after its icon. Derived: search-icon-start + icon-small + mark-gap. ([collections](collections.md#search-and-filters)) |
| `search-basis` | 224 | A search field starts from this width in a row of filters. ([collections](collections.md#search-and-filters)) |
| `search-max-width` | 384 | A search field is at most this wide. ([collections](collections.md#search-and-filters)) |
| `reason-basis` | 192 | A disabled control's reason, beside its actions, starts from this width and wraps below them when there is less. ([forms](forms.md#disabled-controls-say-why)) |
| `drop-min-height` | 120 | A drop area is at least this tall. ([forms](forms.md#inputs)) |
| `visually-hidden` | 1 | What only a screen reader reads keeps a box this small, never none. ([accessibility](accessibility.md#keyboard-first)) |
| `row-arrive` | 6 | A new row arrives from this far above; a new tile rises this far. ([motion](motion.md)) |
| `row-leave` | 12 | A leaving row drifts this far towards its trailing edge. ([motion](motion.md)) |
| `toast-travel` | 12 | A toast arrives from this far towards its edge. ([motion](motion.md)) |
| `mode-change-rise` | 12 | The app bar's commands rise this far when it acts on a selection, and back. ([motion](motion.md)) |
| `message-drop` | 8 | A message in place and a banner arrive from this far above. ([motion](motion.md)) |
| `sheet-drop` | 16 | A sheet arrives from this far above, and leaves back up the same way; in a compact window it comes whole from the bottom edge instead. ([motion](motion.md)) |
| `press-slop-mouse` | 4 | A press by mouse is given up once the pointer moves further. ([tiles](tiles.md#press)) |
| `press-slop-touch` | 8 | A press by finger is given up once it moves further; a long press and a row dragged away the same. ([tiles](tiles.md#press)) |
| `drag-start` | 4 | A grip's drag starts once the pointer has moved this far up or down. ([collections](collections.md#ordering-by-hand)) |
| `menu-follow-slop` | 2 | A context menu closes once what it belongs to moves further than this. ([collections](collections.md#context-menus)) |
| `menu-from-keys-x` | 24 | A context menu opened by the keys stands this far into its item, or at its middle if narrower. ([collections](collections.md#context-menus)) |
| `menu-from-keys-y` | 32 | A context menu opened by the keys stands this far below its item's top, or at its foot if lower. ([collections](collections.md#context-menus)) |
| `wheel-line` | 16 | A wheel that counts in lines moves this far per line. ([layout](layout.md#sideways-scrolling-by-mouse-wheel)) |
| `column-min-width` | 48 | A column dragged narrower stops here. ([collections](collections.md#columns-and-editing)) |
| `chart-height` | 220 | A chart's height unless the product gives one. ([data](data.md#charts)) |
| `chart-min-width` | 240 | A chart is never drawn narrower. ([data](data.md#charts)) |
| `chart-ends-min-width` | 480 | Two lines and more carry their names at their ends only on a chart at least this wide. ([data](data.md#charts)) |
| `chart-inset` | 8 | The room above the plot, and at its end where no line carries its name. ([data](data.md#charts)) |
| `chart-axis-gap` | 10 | The room the value axis keeps beside its longest tick label. ([data](data.md#charts)) |
| `chart-tick-label-gap` | 8 | A tick label ends this far before the plot. ([data](data.md#charts)) |
| `chart-end-label-room` | 14 | The room beyond the longest end label, at the plot's end. ([data](data.md#charts)) |
| `chart-end-label-gap` | 6 | A line's name stands this far past its end. ([data](data.md#charts)) |
| `chart-end-label-clash` | 14 | End labels nearer to each other than this would collide; then no line carries its name and the legend names them. ([data](data.md#charts)) |
| `chart-axis-room` | 24 | The room below the plot for the category labels. ([data](data.md#charts)) |
| `chart-label-baseline` | 6 | The category labels stand this far above the chart's foot. ([data](data.md#charts)) |
| `chart-label-gap` | 12 | The least room between two category labels; labels that would come nearer are thinned out. ([data](data.md#charts)) |
| `chart-bar-min` | 2 | A bar is never narrower. ([data](data.md#charts)) |
| `chart-bar-max` | 24 | A bar is never wider. ([data](data.md#charts)) |
| `chart-bar-gap` | 2 | Between bars of one category. ([data](data.md#charts)) |
| `chart-band-gap` | 4 | Between the bars of neighbouring categories, at the least. ([data](data.md#charts)) |
| `chart-bar-min-height` | 1 | A bar is never lower, so a value of nearly nothing still shows. ([data](data.md#charts)) |
| `chart-peak-label-gap` | 6 | A bar chart's peak value stands this far above its bar. ([data](data.md#charts)) |
| `chart-marker` | 4 | The marker on a line under the pointer, as a radius: 8px across. ([data](data.md#charts)) |

Tokens written out, in queries only: `sideways` (760, `breakpoint.bp-sideways-scroll-min`), `below-sideways` (759.98, `breakpoint.bp-sideways-scroll-min` − 0.02), `short` (480, `breakpoint.bp-short-height`), `above-short` (481, `breakpoint.bp-short-height` + 1), `ultrawide` (2560, `breakpoint.bp-ultrawide`).

## Leaving a default

The [promises](principles.md#promises) are the floor: contrast, status
that means status, the keyboard, reduced motion, the focus ring and the
44px target. No element leaves one, and no reason lets it. Everything
else is a default, and an element may leave one where its case is not
the main one. Leaving one well keeps the whole recognisable:

- **Each default on its own.** Name every
  [default](principles.md#defaults) the element leaves, each with its
  reason, where the element is described, in a sentence a
  reader can check against the case; leave as little as the case needs.
- **Build what it does instead from the same parts.** Its colours from
  the roles, its lengths from tokens and this list, its motion from a
  meaning of the table. An element that leaves the rule for where a
  thing stands still moves, colours and answers keys like everything
  else.
- **Keep the words.** A control is still named by its lowercase word, a
  status still says its word, a program still says its name.
- **A default that stands in the way of a good element is wrong.**
  When an element can only be good by leaving a default, or when a
  second product leaves the same one for the same reason, say so to
  Rekta: what the case is, which rule stood in the way, what the element
  did instead and what that costs. Rekta then changes the default, and
  the next element no longer has to leave it.

## Example: a run's timeline

A product whose program works through a task in steps (an agent, a
build, an import) wants to show the whole run at a glance: which steps,
how long each took, where it failed, and which one is still running.
The log of the program's steps ([live.md](live.md#a-programs-steps))
holds every step but shows only a few at a time. The product adds a
strip above it: one segment per step, as long as the step took, and a
press on a segment opens that step in the log. Rekta has no such
element. Taken through the twelve decisions:

1. **Rekta has nothing for it.** A table is too long for a glance, a
   chart has no values to plot, a meter has one value. The nearest are
   a bar of shares ([data.md](data.md#shares-of-a-whole)), which splits
   one whole into parts, and the log itself. The strip is a bar of
   shares of the run's time whose parts are pressed.
2. **A control that opens.** Each segment is a button; its one meaning
   is "show this step". It changes nothing.
3. **Content**, above the log, in the place that shows the run.
4. **Colour by status only.** A step that failed is `status-error-full`,
   the step still running `status-info-full`; every finished step is
   the neutral mark, `text-contrast-medium`, as a tag without status:
   the failure and the step at work are what matter. The step's word
   stands under the strip for the step shown ("step 4 · failed ·
   12 s"), as a tag with its square.
5. **Type:** the line under the strip is a tag (`small`, semibold);
   times stand in tabular figures.
6. **Space and size.** The segments stand as far apart as shares do and
   are as tall as a meter; each segment's target is a control's height,
   and at least `space-m` wide, `size.touch-target` under touch, so a
   step of a second can still be pressed. The strip is as wide as the
   log.
7. **Fixed measures:** `share-gap` between segments, `meter` for their
   height, `stroke` for the line that marks the segment shown, the
   focus ring around a segment as around any control.
8. **States.** Hover tints a segment's target where a pointer rests;
   the segment shown carries a `stroke` line under it, the shown item's
   mark; focus shows the ring. Live: the running segment grows with the
   run as progress does, and the strip goes stale and offline with the
   log ([live.md](live.md#the-live-contract)).
9. **Motion.** The running segment grows as progress does, over
   `duration-moderate` ([motion.md](motion.md), state changes); a new
   step arrives as a control in a one-line bar does, by the fade alone
   (arriving, leaving). Nothing else moves, and nothing loops.
10. **Keyboard.** The strip is one Tab stop; ← and → move between
    segments, Home and End go to the first and the last, Enter or Space
    shows the step. Tab leaves the strip.
11. **What a screen reader hears.** The strip is a toolbar named for the
    run ("steps of the last run"); each segment says its step, its words
    and its state: "step 4, checked the links, failed, 12 seconds". A new
    step is said by the log, not by the strip; the step a press shows
    is said politely, by the line under the strip.
12. **The person's settings.** Under reduced motion the running segment
    stands at its new length at once. Under more contrast the marks keep
    3:1 on the ground (measured by `--check` for every status). Under
    forced colours every segment is drawn in the text colour and the
    word under the strip carries the state.

The showcase draws it, under "live" beside the program at work; its
own CSS reads only tokens and names each fixed measure it writes.
