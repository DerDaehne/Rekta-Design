# Colour

## Neutral surfaces

The ground (`color.*.bg`) and the surface (`color.*.surface`) are
neutral, and so are the text steps on them (`text-primary`,
`text-quiet`, `text-faint`) and the `line`: paper and a close warm grey
in light, a warm near-black and a close step above it in dark. Hover is
a veil over whatever lies under the pointer ([below](#focus-hover-disabled)), never a second
surface step. The neutrals carry a **warm cast**, one
yellow-red hue (OKLCH about 72° to 85°) at a chroma of at most 0.022
(OKLCH, measured to three decimal places), so the frame stays quiet and
the content is what stands out. A theme made from a picture
([dusk](#dusk)) carries the casts of its picture instead,
at the same chroma. The cast is not a hue: it stays below 0.05, the
chroma under which Rekta counts a colour as grey ([Apart from status](#apart-from-status)), it never
stands for the product, a status or a selection, and nothing is told
apart by it. Rekta Design does not pick a hue to represent "the
product": its one product slot, the **accent** (`color.*.accent` with
`on-accent`), is ink until a product sets it per theme or picks a named
one. It fills the primary button, a selected item and at most one
accent surface per place, and it is the focus ring; checked controls
stand in ink. It is never a tile or a status, and
must hold 3:1 on the ground and stay apart from status
([The accent](#the-accent)). Hierarchy between
content comes from typography and spacing, not from a tint; a hairline
(`color.*.line`) parts only the rows of data: a table's, a
list's, a menu's groups ([layout.md](layout.md#lines-only-where-they-structure-data)).

## Status fills, not an accent

Four status hues carry meaning, and only meaning — never branding:

| Status | Means |
|---|---|
| `info` | active / in progress |
| `warning` | waiting / paused |
| `error` | failed |
| `success` | done |

Each status has two forms in the tokens:

- **`status.<name>.full`** — fully saturated. Used only for *small*
  marks: a tag's coloured dot, a ticker square, a sparkline, a progress
  bar. Small shapes can carry a loud colour without overwhelming the
  page.
- **`status.<name>.tile`** — the same hue, dampened toward the ground.
  This is the only form ever used as a **large fill** (a
  tile's whole background) — see [tiles.md](tiles.md). Muted large
  areas, vivid small accents.

Each status has **one hue** (OKLCH), the same in both forms and in every
theme, within 3°:

| Status | Hue | Why this one | `full`, light and dark | `tile`, light and dark |
|---|---|---|---|---|
| `error` | 29° | a screen's own red | `#ad0002`, `#ff5545` | `#cb6457`, `#761912` |
| `success` | 168° | jade: green moved towards blue, so red-green colour blindness does not take it for red | `#007b5d`, `#00ce9d` | `#61caa6`, `#337a62` |
| `warning` | 98° | halfway between the two | `#9b8600`, `#fcda00` | `#f2db67`, `#6a5b02` |
| `info` | 260° | in light the hue that stays furthest from the other three under every kind of colour vision; dark has room to spare | `#0a6eff`, `#3e87ff` | `#73a4f3`, `#1a4792` |

One value leaves its hue on purpose: under more contrast the dark theme's
success tile leans to blue, because at 7:1 only that keeps it apart from
warning and error. `--check` measures the hues, and the distances
between the statuses under every kind of colour vision.

In running text a status is the same tag as anywhere else: its square in
the `full` form and its word, on the ground, with no tint behind it.
That makes 27 colour roles in each theme: `bg`, `surface`, the three
text steps, `line`, `accent` and `on-accent`, `full` and `tile` of each of the
four statuses, the five content fills, `focus`, `hover`, `hover-fill`, `disabled`,
`behind` and `glass`. `surface-2` and the four `status.<name>.soft`
left them; they stay for one release as deprecated aliases (of `surface`
and of `bg`). `text.contrast-high`, `text.contrast-medium`,
`text.contrast-low` and `shading` are the old names of `text.quiet`,
`text.faint`, `line` and `behind` and stay for one release as well.
`node scripts/build.mjs --check` holds the 27 in all nine sets.

## Contrast rule: AA on every fill

The primary text colour (`color.*.text.primary`) is used as the text
colour on top of **every** tile fill, in every theme — never a
status-specific text colour. This is a hard constraint, not a
convenience: every tile fill was chosen so that primary-on-tile clears
WCAG AA (≥ 4.5:1) for normal text, in both the light and dark token
sets, and under dusk's ink on the same fills.
`node scripts/build.mjs --check` verifies these pairs (four statuses in
every theme), together with every other text, mark and focus
pair, and fails the build if a future token edit breaks one.

Secondary text (`color.*.text.quiet`) is used on neutral
surfaces, never on a status tile — its contrast was only checked against
`bg`/`surface`, not against the dampened status hues (on the light error
tile it falls to 2.1:1). `rekta.css` enforces this: inside a status tile
or banner, `--rk-text-quiet` takes the primary text colour, so a
meta, a facts line, an age or a stale value placed there the documented
way stays at AA. A product that draws its own secondary text on a fill
has to do the same: `--check` measures token pairs, not the selectors
that combine them.

## Text on glass

`glass` is the app bar's frosted ground: the ground colour at 82%, with
a blur of what scrolls under it. The blur averages that content, so the
limits are all white and all black behind it (a light document under
dark glass). They are the limits over the ground of a workspace too,
a picture, a pattern or a gradient
([shell.md](shell.md#the-ground-of-a-workspace)): its colours lie
between them. Only `text-primary` and `text-quiet` stand on
glass; `text-faint` there falls to about 3.3:1. `--check`
measures both over white and over black (4.5:1, 7:1 under more
contrast) and fails when `rekta.css` colours a part of the app bar in
anything lower. Disabled controls stay in `disabled`: they are not text
to read.

## Text in see-through windows

Other programs' windows may show what lies behind them, as the person's
choice ([shell.md](shell.md#see-through-windows)). Unlike glass, the
whole window shows through, its text too, so the text and its ground
both take some of the colour behind; the blur averages it, and it may
be any colour. Rekta's own text pairs, blended as stored sRGB values
(as a browser blends) over any colour behind:

- At the slight step (`window-translucent-slight`, 90%) `text-primary`
  and `text-quiet` keep 4.5:1 on `bg` and `surface`;
  `text-faint` falls to about 4.0:1.
- At the strong step (`window-translucent-strong`, 82%, glass's) only
  `text-primary` keeps it; `text-quiet` falls to about 4.3:1.
- A platform that blends in linear light loses more: at the slight step
  `text-quiet` falls to about 3.2:1, at the strong one
  `text-primary` to about 3.8:1.

A program's own colours are not measured at all: its text at exactly
4.5:1 falls to about 3.7:1 at the slight step. So see-through windows
are the person's choice, with a hint, and opaque wherever glass is:
under more contrast, under less transparency, under forced colours and on
the black ground.
`--check` fails when the slight step no longer keeps `text-primary` and
`text-quiet` at 4.5:1 on `bg` and `surface` in a theme where
windows may show through, or when the strong step no longer lets
through as much as glass.

## Dark theme is not an inverted light theme

`color.dark.*` is an independently chosen token set, not a formula
applied to `color.light.*`, and the margins are not symmetric. Primary
text on the tile fills measures, at the time of writing: light error
4.52:1, the tightest pair; dark success 4.55:1, the next; dark warning
6.00:1 against light warning 12.42:1. That is why the self-check measures
every pair rather than assuming symmetry, and why the numbers here are an
illustration: `node scripts/build.mjs --check` is the authority.
Under more contrast every one of them holds 7:1 (below).

## More contrast, less transparency

Two settings people choose for themselves, and Rekta answers both. In
the normal case no value changes.

- **More contrast** (`prefers-contrast: more`, or `contrast: more` in
  the prefs): each theme takes its contrast set, `color.light-contrast`
  or `color.dark-contrast`, which holds only the values that change.
  Every text pair holds **7:1** (WCAG AAA): `text-quiet` and
  `text-faint` are raised (in the same warm cast), ink on
  every tile holds 7:1, and the tiles where it did not
  (light info and error, dark success and warning) are shifted until it
  does, with their neighbours moved just enough to stay 0.09 apart under
  red-green colour blindness and the error tile still the darkest. Each
  status tile gains a **2px frame in its full colour**, and its word
  stays: the frame and the word now carry the status, not the calm fill
  alone. A button without a fill gets its 2px frame back, in its word's
  colour ([forms.md](forms.md#buttons)).
  Glass is opaque (the ground), and so are other programs' windows
  ([see-through windows](#text-in-see-through-windows)). The accent is
  the product's: the default (ink with `bg` on it) and every named
  accent hold 7:1 with their own contrast pair; a product's own accent
  should too, set in the same contrast selectors where it does not
  (`--check-product` warns, `--accent` derives one). Content fills go
  back to the surface: a set of tiles is plain, and only a status keeps
  a colour.
- **Less transparency** (`prefers-reduced-transparency: reduce`, or
  `transparency: reduce` in the prefs): glass becomes the ground colour,
  other programs' windows are opaque, and nothing blurs, neither the app
  bar nor the shading behind a sheet.

`node scripts/build.mjs --check` measures both contrast sets like the
themes, at 7:1 for text and 3:1 for marks, with the same colour-blind
distances. Forced colours (Windows contrast themes) stay as they are:
the system's colours replace Rekta's there, and the frame goes with
every other shadow.

## The black ground

A person with an OLED screen may pick the **black ground** (`ground:
black` in the prefs; rekta-core `rk_app_set_black`): the dark theme on
`#000000`, whose pixels stay off, and [dusk](#dusk)'s dark variant
alike. It is a choice, never the default,
and no system setting asks for it; a light theme (light, or dusk's light
variant) keeps its own ground.
`color.black` holds only what changes from `color.dark`: the ground,
and glass, which is the ground. Everything else stays the dark theme's,
so on black each part stands off the ground by more than in dark:

- **Surfaces** keep their step: `surface` is the dark one, 1.41:1 on
  black against 1.18:1 on the dark ground, and the hairline
  (`line`, 1px) measures 2.24:1 against 1.87:1. `--check` holds both at least to the dark
  ground's.
- **Text, status and the accent** are the dark theme's and gain on
  black: `text-faint` 6.82:1, every status mark above 6:1,
  ink (the default accent and focus ring) 18.65:1. Status tiles are mixed toward the
  surface and keep their ink at the dark theme's ratios. Named accents
  take their dark pair; ink takes black words.
- **Glass is the ground**, as under less transparency: a blur over black
  shows nothing, so the app bar does not blur. Other programs' windows
  are opaque, as wherever glass is.
- **The shading** stays the dark theme's warm grey: over black it veils
  the page, and a sheet (black) stands off the veil
  at 1.20:1, against 1.10:1 in dark.

Under more contrast the black ground lies over the dark contrast set
(`themes.black-contrast`): its values with black under them. Less
transparency changes nothing that shows. Forced colours replace it as
every other colour. `node scripts/build.mjs --check` measures both
black sets like the themes.

## Dusk

**Dusk** is a theme of its own, made from the picture sky (the
showcase's ground, [shell.md](shell.md#the-ground-of-a-workspace)): cool
blue-grey above, rose in the middle, petrol at the foot. A person picks
it beside light and dark (`theme: dusk` in the prefs); no system setting
asks for it. It has a light and a dark variant, and the system's light
or dark setting picks the one that shows. Each variant is a set laid
over the theme below it, light or dark, and changes only the neutrals
and what is mixed from them (the veils, `disabled`, `behind`, `glass`):

| | Light variant (`color.dusk-light`) | Dark variant (`color.dusk-dark`) |
|---|---|---|
| Cast | the sky's cool blue-grey, OKLCH hue about 240° | a petrol ground from the picture's foot (about 232°), text with the warmth of its rose (17° to 22°), a cool hairline |
| `bg`, `surface` | `#f5f9fc`, `#e4ecf2` | `#0e1a21`, `#1d292f` |
| `text-primary` | `#10181c` | `#faefef` |
| `text-quiet`, `text-faint`, `line` | `#475157`, `#5a666c`, `#c7d3dc` | `#bdadac`, `#a08e8e`, `#3f484e` |
| `glass` | the ground at 82% | the ground at 82% |
| `hover`, `hover-fill` | 10% of its ink, 10% of its ground | 10% of its ink, 10% of its ground |
| `disabled` | `#82888c` | `#6e7074` |
| `behind` | the ink at 70% | the surface at 70% |
| More contrast (`-contrast`) | `text-quiet` `#3a444a`, `text-faint` `#444f56` | `text-quiet` `#d2c1c1`, `text-faint` `#c0aead` |

- **The rest is the theme below.** Status colours, tiles and content
  fills are light's in the
  light variant and dark's in the dark one, so a status reads the same
  in every theme. The steps stay close to the theme's: a surface stands
  off the ground by 1.13:1 in the light variant and 1.19:1 in the dark
  (1.13:1 and 1.18:1 in light and dark), the hairline by 1.44:1 and
  1.89:1 (1.44:1 and 1.87:1).
- **Every pair holds as in its theme.** Ink on the ground measures
  16.96:1 in the light variant and 15.70:1 in the dark,
  `text-quiet` 7.68:1 and 8.19:1, ink on every tile 4.5:1 or
  more, text on glass over white and over black 5.04:1
  and 4.70:1.
- **More contrast** lays the theme's contrast set over the variant and
  dusk's own over that (`color.dusk-light-contrast`,
  `color.dusk-dark-contrast`): the tiles, frames, plain content fills
  and opaque glass of more contrast, and the two text steps raised in
  dusk's casts, every text pair at 7:1.
- **The black ground** lies over the dark variant as over dark
  (`themes.dusk-black`, `dusk-black-contrast`): the ground and glass
  black, everything else dusk's; a surface stands off black by 1.41:1,
  the hairline by 2.25:1. Under the light variant dusk keeps its ground.
- **The accent takes the pair of the theme below.** A named accent, or a
  product's own, shows its light pair in the light variant and its dark
  pair in the dark one; ink is dusk's ink. Each holds the accent's
  rules there: `--check` measures the named ones in every dusk theme,
  and `--check-product` measures a product's in each theme its pair
  shows in.
- **Less transparency and forced colours** do what they do in every
  theme.

`node scripts/build.mjs --check` measures the four dusk themes and both
on black like light and dark, holds the neutrals of every theme to a
chroma of at most 0.022 (measured to three decimal places, as in
[Neutral surfaces](#neutral-surfaces)), and fails when a dusk set changes anything but
the neutrals and what is mixed from them.

## The accent

One hue is the product's: the accent and the text on it, per theme. It
fills the primary button, a selected item, selected text and at most
one accent surface per place, and it is the focus ring. It is never a
tile fill and never a status. Ink is the default.

The accent is the one loud place: the action and where focus is.
Checked controls are states, not actions, so they stand in ink: a
checked checkbox, a toggle switch that is on, a slider's fill,
a chosen segment and a pressed toggle button take `text-primary` with
`bg` on it (the mark, the words), in every theme and contrast set; a
pressed, hovered, focused or disabled one keeps its rules. Ink on the
ground holds 15:1 and more in every theme, above the 7:1 of more
contrast.

### Apart from status

An accent must never read as a status. Measured per theme against every
`status-*-full` and `status-*-tile` of that theme, it holds:

| Rule | Number |
|---|---|
| Contrast on `bg` and on `surface` | 3:1 |
| `on-accent` on the accent | 4.5:1, 7:1 under more contrast |
| OKLab distance, seen | 0.09 |
| OKLab distance under protanopia and under deuteranopia | 0.05 |
| Hue (OKLCH) from each `status-*-full` | 20°, unless the accent's chroma is below 0.05 (a grey has no hue to mistake) |

Tritanopia is measured and reported, not required, as for the statuses
among themselves. 0.09 is the distance the statuses keep from each
other. Under red-green colour blindness the accent asks less (0.05)
because it is never the only signal: a selection has its checkmark, a
button its words, a focus ring its shape around the control. At 0.09 there, almost only
violets would be left.

Each number can be recomputed without JavaScript: OKLab and OKLCH from
sRGB (Björn Ottosson's matrices), the simulation of protanopia,
deuteranopia and tritanopia after Machado, Oliveira and Fernandes 2009
at severity 1, and the WCAG 2 contrast ratio. `scripts/lib/color.mjs`
has them, with the matrices; it ships as `rekta.color.js`
(and `rekta.color.global.js`, `window.RektaColor`), and rekta-core has
the same in C. `apartFromStatus(colour, theme)` gives, per kind of
vision, the nearest status colour and the distance to it, the nearest
status hue and what breaks the rule in words.

The four statuses take red, yellow, green and blue. What is left is the
arc between green and blue (teal, petrol) and the one from blue through
violet to rose, and the greys.

### Named accents

Rekta ships checked accents, each a pair per theme and per contrast set
(`tokens/rekta.accents.json`, `accents` in `rekta.tokens.json`; the
black ground and [dusk](#dusk) take the pair of the theme below them). A
product or its user picks a name instead of four pairs:

| Name | Light | Dark | Text on it |
|---|---|---|---|
| `ink` | `text-primary` | `text-primary` | `bg`: the default |
| `teal` | `#009392` | `#0b9695` | `text-primary` in light, `bg` in dark |
| `steel` | `#5d7587` | `#6d8598` | `bg` |
| `violet` | `#8455be` | `#9a6cd7` | `bg` |
| `plum` | `#a84eaf` | `#b95ebf` | `bg` |
| `rose` | `#d6539a` | `#d55198` | `text-primary` in light, `bg` in dark |

Beside ink they are the five hues of the [content fills](#content-fills)
under the same names, only stronger: each pair is
[derived](#deriving-an-accent) from one colour of that hue, and the text
on it is the theme's own ink or ground. For one release the names that
left lead on: `mauve` to `violet`, `pink` and `magenta` to `rose`
(`accentSuccessors` in `rekta.tokens.json`), whether stored, written in
the page or asked for.

Under more contrast each has its own darker or lighter pair at 7:1 (in
the file). On the web, `data-accent="teal"` on the root picks one, or
`Rekta.prefs.set('accent', 'teal')`, which remembers it; a named accent
wins over a product's own `--rk-accent`, and `product` (the default)
goes back to it. rekta-core: `rk_app_set_accent_named("teal")`.
`--check` holds every pair to the rules above. The set grows only if the
status colours change or the rules soften: each new hue would have to
stand apart from the four statuses and from the others, and a loud
colour carries meaning only where it is rare.

### A picture's accents

The named set is closed, and a picture does not open it. An accent that
comes with a picture is the product's own, set in its slot with the
picture ([shell.md](shell.md#the-ground-of-a-workspace)): the product
names it, applies its pair for each theme and contrast set when the
picture is chosen, and it is held to every rule above. On the web it is
a set of `--rk-accent` and `--rk-on-accent` under a selector of the
product's own naming, `[data-accent="NAME"]` on the element that shows
the picture; `build.mjs --check-product` takes each name as a set of its
own and measures it in every theme its pairs show in, dusk and the black
ground included. A picture may bring more than one, with one as the
default; the person can still pick another. Dusk and the black ground take
the pair of the theme below, as the named accents do. A named accent the
person picked wins over the picture's, as over any product's own
`--rk-accent`: the product writes its sets so that they give way (on the
web, `:root:not([data-accent]) …`).

The showcase's picture, sky, brings two:

| Accent | Light | Dark | Light, more contrast | Dark, more contrast | Text on it |
|---|---|---|---|---|---|
| `rose`, the default | `#714d4b` | `#bb9390` | `#6f4c4a` | `#efc5c2` | `#faf8f4` in both light sets, `#1b1916` in both dark ones |
| `himmel` | `#7b8892` | `#97a5af` | `#49565f` | `#99a7b1` | `#1f1a14` in light, `#faf8f4` in light with more contrast, `#1b1916` in both dark sets |

Rose is muted: its chroma is at most 0.049, so it holds only by the grey clause
of [Apart from status](#apart-from-status), though its hue lies 3° from
error's: a grey has no hue to mistake. Himmel is the sky's own cool
blue-grey.

### Deriving an accent

A product that has one colour (its brand, or a colour a user typed) can
let Rekta find the pairs. The method, the same on every platform:

1. Take the colour's OKLCH lightness `L`, chroma `C` and hue `h`.
2. If `C` is 0.05 or more and `h` lies within 20° of a status hue of a
   theme, refuse it in that theme: no lightness changes a hue.
3. Otherwise try lightnesses from 0 to 1 in steps of 0.005, nearest to
   `L` first (of two as near, the darker). At each, the colour is
   `(L', C, h)`; outside sRGB its chroma comes down until it fits.
   `on-accent` is the theme's `bg` or `text-primary`, whichever has more
   contrast on it.
4. The first lightness where every rule of the table holds, at the
   theme's text contrast (4.5:1, 7:1 under more contrast), is the
   accent for that theme.
5. A theme where none holds refuses the colour, and says what breaks at
   its own lightness.

`node scripts/build.mjs --accent '#049896'` prints the CSS for every
theme and contrast set, with the selectors of
[platforms.md](platforms.md#product-overrides) and the measured numbers;
`deriveAccent(colour, themes)` in `rekta.color.js` does it in a page.
Computed colours are not designed ones: dark is not an inversion of
light, and a derived pair is a substitute for a chosen one, not the
main path.

### Letting users choose

A product may pass the choice of accent to its users. Then:

- **Offer only pairs that pass.** The named accents do; a product's own
  list is checked with `--check-product`.
- **A colour a user types is checked or derived, never taken as it is.**
  Refused, it stays unchosen, and the reason says why in the user's
  terms: too faint on the ground (and which way to go), or too close to
  a status (which one, and that it would read as it), from what
  `accentCheck` and `apartFromStatus` return.
- **Per theme.** A user picks one accent; the product applies its pair
  for each theme and contrast set.
- **Off under forced colours.** The system's colours replace it, as
  every other colour.

### Accent surface

One place-sized area per place may show the accent: a header, a welcome
or a lock screen, with large, light type in `on-accent` on it
(`.rk-accent-surface`). It carries the product's identity, not
information, so it stays rare:

- **At most one per place**, never a second beside it, and never inside
  a tile, a row or a sheet.
- **No status inside it.** A status tile, a banner or a status tag does
  not stand on it; a status the place has goes on the ground below.
- **Words in `on-accent`**: every text colour on it takes `on-accent`
  (4.5:1 by the accent's rule, 7:1 under more contrast; Rekta asks
  4.5:1 even for large type). A primary button on it turns over:
  `on-accent` with the accent's words. Focus rings take the words'
  colour.
- **With ink as the accent the surface is ink.**
- **Forced colours:** the fill goes; the ground with a 1px frame stays.
  Reduced transparency changes nothing: the surface is opaque.

### Content fills

A set of tiles without a status (programs, documents, bookmarks) may
take the main colour of what each tile opens, so the eye finds a program
by its colour before it reads the name. The fills are the five content
tokens (`content-teal`, `-steel`, `-violet`, `-plum`, `-rose`): muted so
ink holds AA on each, and apart from status by the same rule as the accent.
Their limits:

- **Opt-in, per set**, and one switch turns the whole set plain again.
- **Never beside a status.** A set with a status tile in it is plain;
  rekta.css and rekta-core ignore the fills there.
- **Off under more contrast** (the contrast sets make them the surface)
  and under forced colours.
- **Never text, never a mark, never a status.**

[tiles.md](tiles.md#content-fills) has the markup and how a product
picks a tile's fill.

## Focus, hover, disabled

The focus ring is the accent: `focus` takes the accent's value, ink until
a product sets one or a named accent is picked. The accent holds 3:1 on
`bg` and `surface` in every theme, contrast set and on the black ground
(its own rule), so the ring does too, for the default and for every
named accent; `--check` measures them. Where the ring stands on a fill
of the accent itself (a selected row, the accent surface) it takes the
fill's text colour, `on-accent`, as on a status tile it takes the
tile's ink ([accessibility.md](accessibility.md#focus-on-fills)). 

Hover and press lay a **veil**, and it follows what it lies on:

- **On the ground and on a surface, `hover`:** 10% of `text-primary`, so
  the part gets a little darker in light and a little lighter in dark.
- **On a filled part, `hover-fill`:** 10% of `bg`. A filled part is a
  status tile, a banner or toast with a status, a content fill, the plain
  toast or a pressed button; what stands in one without a ground of its
  own takes this veil too. The words on a status or content fill are ink,
  so under it they never read worse than at rest.
- **On an accent fill** (a primary button, a selected row, the accent
  surface): 10% of the neutral the words on it are not. Words that are the
  ground take `hover` (10% of `text-primary`), words that are ink take
  `hover-fill`. So words on a coloured accent never read worse than at
  rest; `--check` holds that for every named accent. With ink as the
  accent the fill is ink and takes `hover-fill` like any other, or the veil
  could not be seen. A product with an accent of its own follows the same
  rule: where its words are the ground, it sets
  `--rk-accent-veil: var(--rk-hover)` beside its accent. The stylesheet
  cannot tell this from the colours, so it has to be said;
  `build.mjs --accent` writes it, and `--check-product` warns where it is
  missing.
- A primary button on the accent surface turns over: its ground is the
  colour of the surface's words, its words the accent. Under the pointer
  and pressed the ground takes 10% of the accent, and the words take the
  surface's veil, as the fill they repeat does; they keep 4.5:1.

`disabled` is ink mixed into the ground until 3:1 is left on `bg` and on
`surface`: one flat grey per theme (`#898681` in light, `#73706c` in
dark), for text and borders. On the black ground it stays the dark
theme's. As a fill it only stands for a chosen state that is disabled.

`behind` is what lies between a sheet and the page: 70% of the ink in
light, of the surface in dark. Words behind it fall under 3:1 on every
ground, so one sees that something is there and does not read it.

## Status vocabulary

Four statuses and their absence, each with one fixed word. The word is
always shown with the colour (a tile's status word, a tag's word, the
banner's word), and the same state uses the same word everywhere in a
product.

| `data-status` | Word | Means |
|---|---|---|
| `info` | active | Running, in progress, live |
| `warning` | waiting | Paused, queued, waiting for someone |
| `error` | failed | Stopped by a fault; needs action |
| `success` | done | Finished as intended |
| none | idle | Nothing is happening; no status |

A product may add words for its own states (offline, halted, read-only
in a banner) but maps each onto one of these colours and never reuses a
word for two states. A status is never decoration: no status colour for
emphasis, selection, branding or a chart series, nor for who did
something: a program or a person is named, not coloured
([states.md](states.md#a-program-at-work)).

Colours Rekta did not choose follow the same rule: an app's icon, a
favicon or a logo keeps its own colours, stands only on a neutral ground,
and never says a status ([shell.md](shell.md#picture-icons)).

That holds for Rekta's own mark too: a line with a square, both in ink
(`text-primary` of the theme the mark stands in; the showcase's icon
draws its own ink ground and the mark in the ground's colour, one colour
for line and square). The square turns `success` only where it reports
"done", such as a splash that shows it once the app is ready.

## Product slots

A product has two colour slots of its own, both set per theme:

- **The accent** (`--rk-accent`, `--rk-on-accent`): its one hue, for the
  primary button, the focus ring, a selected item and one accent
  surface per place; its own pairs or a named one
  ([The accent](#the-accent)). `build.mjs --check-product` checks a
  product's values.
- **A domain colour code** (`--rk-series-1` to `-8`): colours its users
  already read as information, such as heart-rate zones, for small data
  marks only ([data.md](data.md#a-domains-colour-code)). Never text,
  never a tile; 3:1 on the ground; apart under colour blindness.
  `build.mjs --check-product` checks a product's values.

Everything else is the design's ([platforms.md](platforms.md#product-overrides)).

## Selection and floating surfaces

- **Selected items** take the `accent` fill with `on-accent` text and a
  checkmark without a box at the leading edge: the row is the control,
  so its mark needs no box of its own. A status inside a selected item
  keeps its word and its mark (edged in `on-accent`), so a selected
  failed job still reads as failed.
  Selection is never a status colour.
- **Floating surfaces** (menus, the command palette, the places list, a
  combobox's list) are `bg` with a 1px `text-faint` edge and
  square corners. No shadow: the edge parts them from what is below in both
  themes, and in forced colours.
