# Typography

## Three-level title hierarchy

Any single screen uses **up to three** title levels, never more, each
with a distinct job:

1. **Small, secondary info** — a kicker line above everything else
   (a breadcrumb, a status summary, a timestamp). Quiet: small size,
   muted colour (`color.*.text.contrast-high`), lowercase for UI words.
   A kicker says something the screen does not already say: a panorama
   section that the strip above already names starts with its heading,
   not with its own name again.
2. **The one bold main title** — what this screen *is* (a record's own
   title, or a place's name). This is the only place weight
   `typography.weight.semibold` (600) appears at a large size — it is
   reserved for exactly one title per screen, so it keeps its meaning as
   "the main thing."
3. **A smaller fact line below the title** — supporting detail (key
   metrics, a short status line), small and in secondary colour, not
   competing with the main title.

A navigation title (the pivot's active entry, see
[navigation.md](navigation.md)) is a different thing from a screen's own
main title: navigation titles are large and **light**
(`typography.weight.light`, 300) — they name a *place*, read calmly,
almost like a section header you scroll past. A screen's own main title
(level 2 above) is large and **bold** — it names *this specific thing*,
and should feel more assertive than the navigation chrome around it.
Where a brand or product name is the active navigation title, that one
word may be semibold while the rest of the title stays light (e.g. one
bold word, one light word) — the one deliberate exception to "navigation
titles are light."

### A long main title

The main title often comes from user data (a record's name, a ticket's
title) and can be long. It keeps its size: a title never shrinks to fit.

- It **wraps**, up to **three lines**; long words break anywhere, so a
  URL or an id never pushes the page sideways.
- Past three lines it ends in an ellipsis.
- **The whole title stays reachable.** The clamp is visual only: a
  screen reader reads all of it; the overflow tip shows it to the mouse
  while it is cut (a heading takes no keyboard focus, and is not made
  to); the window title ("Title · Place · App") carries it whole. Where
  the full text matters to the task (a ticket being edited), show it
  whole in the body below as well, so it is in reach of the keyboard
  too.
- On the web: `.rk-title` breaks long words (`overflow-wrap: anywhere`),
  `rk-clamp` ends it after three lines (`line-clamp: 3`) and
  `data-rk-tip="overflow"` gives the overflow tip:

```html
<h1 class="rk-title rk-clamp" data-rk-tip="overflow">Nightly build of release-2026-10 failed on runner 3 because …</h1>
```

## Statement block

Explanatory text in a section, without a tile, is a statement block on
the ground (`.rk-statement`): a kicker naming it, one or two plain
sentences in body size, and a fact line with the small technical value,
with `space-m` above and below and no line. Several statements stack,
parted by that space. It is the same three levels as a screen's title, one size
down: the sentence takes the title's place and is never bold.

```html
<div class="rk-statement">
  <p class="rk-kicker">nightly import</p>
  <p>It has run every night this month without a retry.</p>
  <p class="rk-facts">30 of 30 runs · median 4 min 12 s</p>
</div>
```

Choose a tile when the statement is one of several things side by side
on a grid, or when it opens something; choose a statement block when it
is read in sequence, or runs longer than a tile holds.

### A block to copy

Values a person copies somewhere else, such as an app's version for a
bug report, an id or a diagnostic, stand in a statement block: the main
value in the sentence's place, the rest as its facts.

- **It takes focus** as one stop, by Tab or a press, and its text can
  be selected like any text.
- **A hint ends it,** under the facts, in the
  hint's quiet style: "Ctrl+C copies", the key written as
  [navigation.md](navigation.md#writing-a-key) says (⌘C on Apple).
  Nothing else on screen tells the key.
- **Ctrl/Cmd+C copies it whole,** as plain lines: one per line it shows,
  the hint left out, or lines the product gives in the form a reader
  pastes ("app 2.3.0", "engine 4.1"). A selection made in the block is
  the platform's to copy, as anywhere: then only what is selected goes.
- **A copy is answered by a toast,** "copied": it changes nothing on
  screen, so the toast is its answer.
- **A refusal is said at the block,** which is still on screen
  ([states.md](states.md#pending-actions)): when the system refuses, the
  hint turns into "not copied" in a field error's tone, primary text
  after the error square, at once, as a field's hint turns into its
  error ([forms.md](forms.md#fields)). It stands for `timing.toast`
  (5s), as long as a toast would have stood, then the hint comes back
  at once; another refusal starts it again, a copy ends it. Assistive
  technology hears "not copied" once, politely.
- **Pointer and touch** copy through the text selection; a block of
  values has no copy button: its few short lines are quick to select. A
  [block of code](#a-block-of-code) has one.
- **Each line stays one line.** A value too long for its column ends in
  an ellipsis; the whole of it is in the overflow tip, in what is copied
  and in what is read.
- **Assistive technology reads the values as they stand,** in the order
  shown, with the hint: the block is named by its own text, never by a
  spoken rewording of it.

```html
<div class="rk-statement" id="about">
  <p class="rk-kicker">version</p>
  <p>2.3.0+20261124.1830.4f2a9c1</p>
  <p class="rk-facts">engine 4.1 · toolkit 6.10</p>
</div>
```

On the web, `copyable(el, { toaster, text })` on the block does the rest
([behaviour.md](behaviour.md#copyableel--toaster-text-)): it adds the
hint, the focus stop and the name, and `data-rk-copyable`, under which
each line keeps to one line. A refusal puts `data-status="error"` on the
hint; any `.rk-hint` with it takes the field error's tone.

### A block of code

Code, a command or a program's output, of one line or many, is a block
to copy whose lines stand as they were written. Four things differ:

- **Set in `font-mono`,** `small`, on the ground: no fill, no frame, and
  no colours for its syntax (a status colour would claim a status). Its
  name is a kicker above it.
- **It scrolls sideways in its own box.** A line keeps its length and is
  neither wrapped nor cut; the block shows the
  [thin scrollbar](layout.md#sideways-scrolling-by-mouse-wheel) where a
  line is longer than it, and the page around it stays put. Focused, ←
  and → scroll it. It is as high as its lines.
- **A quiet button "copy"** stands at the end of the kicker's line, at
  every width and for every hand: a long line cannot be selected by a
  finger without scrolling, and what is copied is always the whole
  block. Pressed, the button's word is the answer: it says "copied" for
  `timing.level` (1.5s) at the same width, and assistive technology
  hears it once, politely. No toast comes as well.
- **Ctrl/Cmd+C copies it whole** while focus is in it, answered by the
  toast, as in every block to copy. No hint tells the key: the button
  already says how. The line end after the last line is left out, or a
  command would run as it is pasted.

A refusal is said under the block ("not copied"), as above; its line is
kept free, so nothing moves.

```html
<div class="rk-code">
  <p class="rk-kicker">set up</p>
  <pre><code>git clone https://example.org/app.git
cd app
make</code></pre>
</div>
```

On the web the same `copyable(el, { toaster, text })` runs it: it adds
the button and makes the `pre` the focus stop, named by the kicker.

## Scale

All sizes are tokens (`typography.size.*`); do not hand-roll pixel
values. A text names its job, not its size: the job brings size, weight
and colour with it. There are nine, each with one job:

| Size | px | Job |
|---|---|---|
| `meta` | 12 | Captions, metadata, key names, hex values (`.rk-meta`). The smallest: nothing is set under 12px. |
| `small` | 13 | UI words and the quiet lines around content: kickers, facts, labels, hints, tags, tile words. |
| `body` | 15 | Text to read: body copy, rows, controls. |
| `sub` | 18 | A value or a word that stands out of body text without being a heading: a count on a tile. |
| `lead` | 22–28 | Section and group headings (`.rk-group`), a status banner's state word. |
| `title` | 30–48 | The one bold main title (`.rk-title`); light, a pivot's active facet; medium, a stat number. |
| `nav` | 40–72 | The top-level navigation title: the place you are at; light, the word of the large busy line ([data.md](data.md#progress)). |
| `hero` | 60–96 | The one thing that matters most on a screen ([What matters](#what-matters)). |
| `display` | 80–144 | A time or a number read from across a room. |

Why so few: type creates the structure
([principles.md](principles.md#type-creates-the-structure)), and a size
only a little larger than its neighbour is not read as a level. Each
step is far enough from the next that two sizes side by side are two
levels. A screen that seems to need a size between two of these needs
one level fewer.

Two kinds of size token exist:

- **Fixed** sizes (`meta`, `small`, `body`, `sub`) for body copy, labels
  and small UI text that should not grow with the viewport.
- **Fluid** sizes (`lead`, `title`, `nav`, `hero`, `display`), expressed
  as CSS `clamp()` in the web build, for anything that should scale
  gently with the width of the box that hosts the view.

Three things are derived, not chosen, and `--check` holds each:

- **An inactive title** of a pivot or a place strip is its active size
  times `typography.scale.pivot` (0.6), scaled about the shared baseline
  ([navigation.md](navigation.md#pivot)). The inactive sizes are no
  tokens of their own: `title` and `nav` are the two navigation levels.
- **`hero`** is twice `title` at every width.
- **`display`** is twice `nav` at every width.

**`display`** is for a time or a number read from across a room: the
clock of a lock screen, a wall display, a kiosk, an always-on clock.
Light, in tabular figures (`.rk-display`; `RK_TEXT_DISPLAY` in
rekta-core), so a clock's digits do not shift as they change. It takes
the place of the screen's navigation title, not a fourth level; nothing
read up close takes it, and a screen has one at most.

A platform without CSS `clamp()` (see [platforms.md](platforms.md))
should interpolate the same min/preferred/max triple against its own
window-width signal — the fluid token's three numbers are the contract,
`clamp()` is just the web's way of expressing it.

### Sizes that left the scale

The scale had fourteen sizes; nine remain. A size that left stays for
one release as a deprecated alias of the size that took its job, so
nothing that reads it breaks at once: the token carries `$deprecated`,
`rekta.tokens.json` lists it under `deprecated` with what to read
instead, and `build.mjs --check` fails when Rekta's own stylesheet,
script or showcase reads one.

| Left | Read instead | Its value changes |
|---|---|---|
| `xxs` | `meta` | no |
| `xs` | `small` | no |
| `s` | `body` | no |
| `m` | `sub` | no |
| `l` | `lead` | no |
| `xl` | `lead` | 26–34 → 22–28 |
| `group` | `lead` | 22–30 → 22–28 |
| `xxl` | `title` | 30–44 → 30–48 |
| `pivot-active` | `title` | 28–42 → 30–48 |
| `nav-active` | `nav` | no |
| `pivot-inactive` | `title` × `scale.pivot` | 20–26 → 18–28.8 |
| `nav-inactive` | `nav` × `scale.pivot` | 22–32 → 24–43.2 |

## What matters

Each screen is there for one thing above all
([principles.md](principles.md#decide-what-matters)). That one thing
takes the `hero` size (`.rk-hero`):

- **What it is:** a number, a state word or a short sentence: the
  reading a person came for ("4 min 12 s", "all sent", "3 wait for
  you"). A sentence of more than a few words is body text, not a hero.
- **How it is set:** light (300), in tabular figures, in primary text,
  on the ground. It wraps and never shrinks to fit; a long word breaks.
- **At most one per screen** (a place, a level of a panel, a sheet). A
  second one takes the meaning from the first; a screen where nothing
  stands above the rest has none, and no size is given out only because
  there is room for it.
- **What stands beside it is quiet:** a kicker above it that names it,
  a fact line below it at most, as with a title
  ([Three-level title hierarchy](#three-level-title-hierarchy)). It is
  the largest thing on its screen: the navigation title and the main
  title stay as they are and are smaller.
- **Never beside a `display`:** a screen read from across a room has
  its display, a screen read up close its hero.
- **What does not take it:** a heading, a label, a navigation title, a
  number that is one of several (those are stat numbers on tiles), or
  anything set large for decoration.
- **Status is not said by its colour.** A hero that reports a state
  keeps primary text; the status stands beside it as a tag or on the
  tile or banner that carries it ([colour.md](colour.md)).
- **Assistive technology reads it as text, in order.** It is a heading
  only where it also names the screen.

```html
<p class="rk-kicker">nightly import · this month</p>
<p class="rk-hero">4 min 12 s</p>
<p class="rk-facts">median of 30 runs · none failed</p>
```

## The family

Rekta is drawn in Figtree (`font-sans`), a friendly, clear and free sans
face (SIL OFL 1.1), which the build ships with `rekta.fonts.css`. A
product may set a family of its own: it is a product slot
([platforms.md](platforms.md#product-overrides)), like the accent,
with four conditions:

- **The four weights of the roles:** light (300), regular (400), medium
  (500) and semibold (600). A family without one does not take the slot.
- **Tabular figures,** so numbers line up in a column.
- **A licence that allows shipping it** with the app (the OFL does).
- **Shipped with the app,** never loaded from a font CDN: the app works
  offline and shows its text at once. `build.mjs --check-product` fails a
  font loaded from another server.

The type scale stays the design's: the sizes, line heights and weights
are the same in any family. What depends on the family's width is
measured again: the text budgets (a message tile's about 60 and 140
characters, a pivot strip that fits, a label that must not wrap). The
baseline of a pivot's titles is measured in the page by `rekta.js`; the
`typography.metrics` tokens are Figtree's, so a page without the script,
and a native implementation, read the family's own metrics instead.

Figtree's plain I and l are the same stroke, and its zero is only
narrower than the O. Rekta sets the font's `ss02` ("Disambiguation")
everywhere, for readability: the I has serifs, the l a tail and the
zero a slash, so I, l and 1, and 0 and O, stay apart in a code, an
identifier or a file name. `rekta.css` sets `font-feature-settings:
"ss02"` on `.rk`; rekta-core's Figtree files carry the set in their
cmap, because the core has no shaper. Tabular figures come from
`font-variant-numeric: tabular-nums`, which adds to the set; a
stylesheet that writes its own `font-feature-settings` replaces the
whole list and must name `"ss02"` again. A product with a family of
its own sets `font-feature-settings: normal` unless that family has
the set, since a set's meaning differs per face. The font's other set,
`ss01`, draws a single-storey a and stays off.

rekta-core draws Figtree ([platforms.md](platforms.md#what-rekta-core-does-not-draw-yet)).

## Weight and case

Four weights (`typography.weight.*`), each with one job:

- **light (300)** for large type that names or shows: navigation
  titles, the hero, the display, a status banner's state word;
- **regular (400)** for text to read;
- **medium (500)** for numbers that read as data, in tabular figures: a
  stat number, a count, a value beside its meter;
- **semibold (600)** for the one bold title per screen and for small UI
  words and labels.

Bold (700) left the scale: no rule of Rekta's asked for it, and a fifth
weight between "the one bold title" and everything else would blur
what semibold means. Text a platform makes bold by default (on the web
`<b>` and `<strong>`) is semibold too. `typography.weight.bold`
stays for one release as a deprecated alias of `semibold`.

UI words (labels, nav entries, buttons) are set in lowercase as a
visual signature distinguishing *interface* text from *content* text,
which always keeps its own natural case.
