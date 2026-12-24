# Data: charts, meters, progress

Data is quiet until it matters. Rekta draws it in **ink and grey**: no
series palette, no rainbow, no status colour for a line that is not a
status. The one exception is a domain's own colour code (below).

## A domain's colour code

Some domains have colours their users already read as information:
heart-rate zones from cool to warm, the fixed colours the common
training platforms give power and heart rate, a transit network's line
colours. Recolouring them in ink and grey would hide what they say. For
these, and only these, a product sets a code of up to eight colours,
numbered 1 to 8, per theme, as a product override
([platforms.md](platforms.md#product-overrides)). On the web:
`--rk-series-1` to `--rk-series-8`, with the selectors of the accent.

- **Small marks only:** a line, a bar, a zone, a legend key, a tag's
  square, a meter's fill (a status on it still wins), a share of a share
  bar (below). Never a tile fill, never a large area, and **text is
  never drawn in a code colour**: the label beside the mark says what it
  is. On the web: `data-rk-code="N"` on the `.rk-tag`, the `.rk-meter`
  or a share of `.rk-shares`.
- **3:1 against the ground and the surface**, in each theme.
- **Apart under colour blindness:** every pair at least 0.09 (OKLab)
  under protanopia and deuteranopia, as the status tiles are; tritanopia
  is reported. Aim for 0.07 there too, as the status colours have
  (0.067–0.069): blue and green codes are the pair tritanopia merges. The
  showcase's light zones were 0.038 apart (zone 1 blue, zone 3 green);
  zone 3 now leans yellow (`#7d8d5e`) and zone 1 a touch greener
  (`#5489b6`), which keeps every pair at 0.09 under all three.
- **Both themes**, the same codes.
- `chart()` draws a series in its code with `{ label, values, code: N }`;
  without a value set, a code falls back to ink.
- `node scripts/build.mjs --check-product product.css` checks the values
  a product sets against these rules; `--check` holds the showcase's own
  example (five heart-rate zones) to them.

A code is not a way round "three series become small multiples": it is
for colours with a meaning the users bring with them, not for telling
arbitrary series apart.

### Shares of a whole

Time per zone, a budget by category: one bar split into its shares,
each with its share in any unit (minutes, a count) and its code as its
colour (ink without one). The shares stand 2px apart like a category's
bars, at least 2px wide so a small one still shows, `space-s` high, at
most three tile units wide. On the web: `.rk-shares`, each child's
`--rk-v` its share and its `data-rk-code` its colour.

```html
<div class="rk-shares" role="img" aria-label="Time in zones: zone 1 12 min, zone 2 31 min, zone 3 18 min">
  <span data-rk-code="1" style="--rk-v:12"></span><span data-rk-code="2" style="--rk-v:31"></span><span data-rk-code="3" style="--rk-v:18"></span>
</div>
<p class="rk-actions" aria-hidden="true"><span class="rk-tag" data-rk-code="1">z1 · 12 min</span> …</p>
```

- **Words:** the bar is an image whose name says every share; the words
  go beside or under it as tags (the square in the code, the words in
  ink; on the web `.rk-tag[data-rk-code]`), in the bar's order, hidden
  from assistive technology (`aria-hidden`) when they repeat the name.
  Never a number inside a share.
- **In a row of a collection.** Where every row of a list or table has
  its own bar (each ride's time in zones), five tags and a full name per
  row make the list restless and a screen reader reads every figure for
  every row. There the bar may become a mark: `aria-hidden="true"`, no
  `role`, no name, no tags. Only when both hold:
  - a sentence in the same row sums the shares up in words ("mostly
    base · 41% hard") and is part of what the row says (its text or its
    accessible name), and
  - the row leads to its detail (a place, a pane, a sheet), and there
    the shares stand one by one with words: this bar with its name and
    tags, or a meter with its label per share.

  Colour is still never the only thing that says something: the sentence
  says it in the row, the detail says each share. A bar outside such a
  row (a tile, a detail, a single summary) keeps its name and its tags.
- **One bar per whole.** Two wholes to compare are two bars, one under
  the other, at the same width.

## The facts of one thing

The properties of a single thing (a backup's state, its duration, its
size, where it goes) are pairs of a word and its value. Several things
of one kind are a table ([collections.md](collections.md#table)); two or
three facts that support a title are its fact line
([typography.md](typography.md#three-level-title-hierarchy)).

- **Two columns.** The words stand in one, a tile unit wide, the values
  in the other, `space-m` beside it, so every value starts at the same
  edge and the eye runs straight down. The room right of short values
  stays free.
- **The word is quiet:** `small`, `text-contrast-high`, lowercase. **The
  value is what is read:** body size in `text-primary`, tabular figures;
  a status is a tag, and a value there is none of says so in words ("none
  yet"), it is never left empty.
- **Rows, not a table:** `space-xs` above and below each pair and no line
  between them ([layout.md](layout.md#lines-only-where-they-structure-data)).
- **Narrow,** where fewer than three tile units fit (a phone, a side
  panel), each value goes under its word. The box they stand in decides,
  not the window.
- **Long values wrap** and break anywhere, a path or an id too; nothing
  is cut.
- **Assistive technology** hears each value with its word. On the web:
  a description list, each pair in a `div`.

```html
<dl class="rk-pairs">
  <div><dt>state</dt><dd><span class="rk-tag" data-status="success">done</span></dd></div>
  <div><dt>duration</dt><dd>4 min 12 s</dd></div>
</dl>
```

## Charts

- **Colours:** the first series in `text-primary`, a second in
  `text-contrast-medium`; the accent marks only the point or bar under
  the pointer. A status colour appears only where a value means that
  status (a threshold crossed), never to tell series apart. Three or
  more series become small multiples, not a third grey. Ink and grey
  are 44.8 (light) and 36.1 (dark) apart in OKLab ×100 under every
  colour-vision deficiency, and both hold 3:1 on the ground.
- **One axis.** Never two y-scales in one chart: two measures of
  different scale are two charts.
- **Marks:** lines 2px with round joins; bars at most 24px wide with
  2px between bars of one category, square ends (Rekta's marks are
  square), growing from one baseline; markers 8px with a 2px ring in the
  ground colour.
- **Grid:** hairlines (1px `text-contrast-low`, solid) at round ticks;
  tick labels compact from 1,000 (1K, 2.5K) in `text-contrast-high`.
  Bars always start at zero; lines may start where the data does.
- **Labels:** a legend for two series and more, never for one (the
  title says what is plotted). Lines carry their name at their end
  when the ends do not collide and the chart is wide enough; bars label
  their peak. Never a number on every point. Text always wears a text
  colour, never the series colour.
- **Reading values:** under the pointer, a crosshair (lines) or the bar
  itself (the others dim) and a tooltip with every value at that point.
  Focused, ← → Home End move along the points and say each value to
  screen readers. Every chart has a table of its numbers ("show the
  numbers"), and a summary as its accessible name.
- **Motion:** lines draw in and bars grow from the baseline once, when
  first drawn (`duration-long`, `duration-moderate`). After that, as the
  data morph in [motion.md](motion.md) says: a redraw on resize is
  instant; new values on the same labels move to their place over
  `duration-long` (lines bend, bars grow or shrink, the axis travels with
  them); new labels redraw and draw in again. A sparkline moves its points
  the same way (`sparkTo()`).

## Sparklines

A sparkline is a trend at a glance: one series, no axis, no labels.

- **On a tile**, in the tile's text colour ([tiles.md](tiles.md)).
- **In a row** (one trend per item of a live list), in the row's
  secondary text colour (`text-contrast-high`), like the meta it stands
  beside; a row that carries a `data-status` draws it in the status
  mark. `rekta.css` sets both and gives it a tile unit's width; drawn in
  the tile sparkline's 200 × 28 box, that is about the row's text height.
- **The line** is 2px at any width, with round joins: it does not grow
  with the box (`vector-effect: non-scaling-stroke` on the web; rekta-core
  draws 2px).
- **Empty or all zero.** No values yet: draw nothing and keep the room,
  so the rows stay aligned and the meta says why ("no data yet"). All
  zero, one constant value, or a single value: that is a value, so draw
  it, flat along the bottom of the box, across its whole width.
- **Clear of its edges.** Points are laid out inside the box inset by
  half the stroke (1px on the screen) on every side, so a flat line is
  never cut off: the first point 1px from the leading edge, the last 1px
  from the trailing edge, the lowest value 1px above the bottom, the
  highest 1px below the top. In the 200 × 28 box that is `200 / width`
  units, the box's width in pixels. In a table, the row's padding
  keeps that line clear of the row's hairline.
- **Stale or offline**, it fades to 35% with the rest of the live region;
  a finished item's row drops it rather than show a still line.

## Meters

A quantity against its whole, a meter to assistive technology: a 6px
hairline-grey track, the fill in ink, or in a domain's code when the
quantity belongs to one (time in zone 2). When the value means a status
(a disk nearly full, storage full), the fill takes that status's
`full` colour, the label carries the status tag, and the accessible
value says it in words ("81%, nearly full"). The label and the value
sit above the meter. The app sets the value (0 to 1); the fill follows
in `duration-moderate`. On the web: `rk-meter` with `role="meter"`,
`--rk-v` as the value and `data-rk-code="N"` as the code.

## Progress

| Wait | Form |
|---|---|
| a region loading | the 2px line along its top edge (see [states.md](states.md)) |
| a button's action | the line under the button, its label saying what it does |
| a known amount | the progress bar with a value, the label and the percentage above |
| an unknown amount, in place | the progress bar without a value: a segment runs along it |
| a short wait that blocks the screen (the first load, applying a change) | the dots |
| a long wait that holds the whole screen (starting up, signing in, installing) | the large busy line |

Three forms wait, and a need picks one: the line (in place, or along a
region's edge), the dots, the large busy line. The pulse is not a fourth:
it is not a wait ([below](#the-pulse-says-live)).

**The dots:** five small squares fly in from the leading edge, bunch
up slowly through the middle and speed off to the far edge, one after
another (`motion.duration.dots` per flight). They are for a
short wait that blocks the screen; everywhere else, the calm line.

**The large busy line** is the busy line made large, for a long wait
that holds the whole screen: a line across the middle of the screen,
`busy-large-track` (0.8) of its width, `space-s` (8px) thick, the same
on every screen, with the word that says what is happening on it, centred,
`space-l` above the line, in the size and weight of a navigation title (`nav`,
light). The busy line's segment passes along it, with the busy line's
movement. It runs from the left to the right in every language,
including one that reads from right to left: a wait is no text, and
its direction does not mirror. With several screens each shows its own line
and word. Under reduced motion the line stands at full width in
`text-contrast-medium`, with its word above it.

**At the start of a device** (the first wait after switching it on, when
an earlier stage left a mark: a maker's logo, say) the large busy line
takes another place, the same in every program that draws it:

- The mark stays where the earlier stage put it, unchanged. The host
  says where; Rekta only keeps that area free and draws nothing in it.
- The word stands centred at the bottom edge of the screen, the page
  padding above it: `space-xl` on a sideways screen (from 760px wide and
  taller than 480px), `space-m` otherwise, as the page padding is
  everywhere else.
- The line runs between the mark and the word, centred in the space
  between the mark's lower edge and the word's upper edge: with the same
  `busy-large-track` (0.8), `space-s` thick, the same movement, always
  from the left to the right and, under reduced motion, standing at full
  width.
- Without a mark the place is the same: the word stays at the bottom,
  the line at the same height, the mark's area stays empty. A screen
  that comes later (signing in, installing) keeps the middle of the screen.

```html
<div class="rk-busy-large rk-busy-large--start" role="progressbar" aria-labelledby="w">
  <span class="rk-busy-large-mark" aria-hidden="true" style="height: 10rem"></span>
  <span class="rk-busy-large-word" id="w">starting up</span>
</div>
```

on a host that gives it the whole screen. `.rk-busy-large-mark` is the
reserved area, empty; the host sets its height so that it reaches the
mark's lower edge, in a length (`10rem`, `60vh`), never a percentage: the
row takes its height from this box, so a share of the line's height has nothing
to resolve against (the mark itself is the host's, drawn by it).

The dots and the large busy line are a progress indicator to assistive
technology, named by what is happening. On the web: `progress.rk-progress`, with a
`value` or without; the dots
`<div class="rk-dots" role="progressbar" aria-label="…">` with five
`<i>` inside; the large busy line

```html
<div class="rk-busy-large" role="progressbar" aria-labelledby="w"><span class="rk-busy-large-word" id="w">starting up</span></div>
```

in a host that puts the line in the middle of the screen (the word is
placed above it and takes no room). Under reduced motion the dots stand
still in the middle, with the words beside them saying what is happening.

**The beads** (`rk-dots--beads`, `motion.beads`) are deprecated: they stay for one
release, and the large busy line takes their place. The CHANGELOG
says what to change.

### The pulse says live

The square that fades to a quarter and back in the app bar (`rk-pulse`) is no
wait and no progress. It says **live**: updates are arriving now, and it
is reserved for genuinely live data ([motion.md](motion.md#draw)).
Its word is "live", never "waiting"; a thing that waits for something says what
for, in words, with the `warning` square ([navigation.md](navigation.md)).

The movements, for a native implementation (places are shares of the
track's width; a dot's or bead's place is its leading edge):

| Form | Movement |
|---|---|
| busy line | A segment `busy-segment` (0.3) of the track's width; its leading edge passes from `busy-from` (−0.35) to `busy-to` (1.05) of the width, linear, every `duration-busy`. Under reduced motion it stands at full width. |
| dots | Five 4px squares, each `dots-stagger` (0.07) × `duration-dots` after the one before. Over its flight (`duration-dots`) a dot goes from `dots-from` (−0.02) to `dots-middle-start` (0.44) by `dots-middle-start-at` (35%) of its time, on `dots-ease-arrive`; on to `dots-middle-end` (0.56) by `dots-middle-end-at` (62%), linear; and on to `dots-to` (1.02) on `dots-ease-leave`. It fades in on `dots-ease-arrive`, with its flight, until `dots-whole-at` (6%), and out from `dots-fade-at` (90%) on `ease-base`. Under reduced motion they stand in the middle, 10px apart. |
| large busy line | The busy line's movement, along a line `busy-large-track` (0.8) of the width, centred, `space-s` thick: a segment `busy-segment` (0.3) of the track's width whose leading edge passes from `busy-from` (−0.35) to `busy-to` (1.05), linear, every `duration-busy`, always from the left to the right. Under reduced motion it stands at full width in `text-contrast-medium`. At the start of a device it runs centred between the mark's lower edge and the word's upper edge. |
| beads (deprecated) | Three 6px squares on the middle `beads-track` (0.8) of the width, each `beads-spacing` (0.16) × `duration-beads` after the one before. A bead crosses the track over `duration-beads` (3s) on `ease-in-out`, fading in over the first `beads-fade` (12%) and out over the last. Under reduced motion they stand in the middle, 12px apart. |
