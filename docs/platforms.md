# Platforms

Rekta Design is a specification, defined once for every platform: the
tokens in `tokens/rekta.tokens.json`, the rules in this folder and the
behaviour contract in [behaviour.md](behaviour.md). It is written for a
desktop shell and its apps first; the web is a profile of it, for
installable apps (PWAs). The web build (`rekta.css`, `rekta.js`) and
rekta-core implement it, and any other party can, for any toolkit, from
the same sources without reading a line of CSS. This page is the guide.

## What to read

| File | What it is | Who reads it |
|---|---|---|
| `tokens/rekta.tokens.json` | The source, in [DTCG](https://tr.designtokens.org/format/) format, with aliases and a `$description` on every token. One type is Rekta's own, not DTCG's: `fluidDimension`, a length between `min` and `max` that follows the width of its box ([Values and units](#values-and-units)). | Token tools (Style Dictionary, Tokens Studio, Figma plugins), and anyone generating code. |
| `dist/rekta.tokens.json` | The same values **resolved** for a platform: no aliases, plain numbers in logical px and ms, colours as `#rrggbb` or `#rrggbbaa`, easings as four numbers, grouped by theme (`light`, `dark`, and `light-contrast`, `dark-contrast` for more contrast, `black`, `black-contrast` for the black ground, `dusk-light`, `dusk-dark`, `dusk-light-contrast`, `dusk-dark-contrast`, `dusk-black`, `dusk-black-contrast` for dusk, each complete) and density. | Native implementations. Start here. |
| `dist/rekta.tokens.css` | The resolved values as `--rk-` custom properties, with theme, density and reduced-motion switching. | Web projects. |
| `tokens/rekta.accents.json` | The named accents: an accent and the text on it per theme and contrast set, checked ([colour.md](colour.md#named-accents)). Resolved as `accents` in `dist/rekta.tokens.json`. | Anyone offering an accent by name. |
| `tokens/rekta.fixed.json` | The fixed measures: the lengths that are the same in every theme and density (a hairline, the focus ring, a mark's square, an icon's box), each with its rule ([own-elements.md](own-elements.md#fixed-measures)). Resolved as `fixed` in `dist/rekta.tokens.json`, and as `RK_FIX_*` in rekta-core. | Native implementations, and anyone drawing an element of their own. |
| `tokens/rekta.sound.json` | The sound family as a recipe: base tone, partials, envelope, figures and the factors of silence ([sound.md](sound.md)). Resolved as `sound` in `dist/rekta.tokens.json`. | Anyone building the sounds; there is no audio file. |
| `dist/rekta.color.js` | The colour rules as a module without dependencies: contrast, OKLab distance and colour blindness, apart from status, an accent's check and derivation, the advice on a workspace's ground. | A product that checks or derives colours at run time; the reference for porting them. |
| `docs/*.md` | Rules: what each part means, how it behaves, what it must never do. The [glossary](#glossary) at the end of this page says what their words mean on each platform. | Everyone. |

`npm run build` (or `node scripts/build.mjs`) writes `dist/`. The build
has no dependencies.

## Token names

One name per token, the same on every platform. The web prefixes it with
`--rk-`; a native implementation uses it as a key, an enum case or a
resource name in its own casing (`space-m` → `SpaceM`, `space_m`,
`spaceM`).

| Source path | Name | Example |
|---|---|---|
| `color.<theme>.<a>.<b>` | `a-b` | `color.light.status.error.tile` → `status-error-tile`; `color.light-contrast.*` holds the same names, for more contrast, `color.black.*` for the black ground, and `color.dusk-light.*`, `color.dusk-dark.*` (with their `-contrast` sets) for dusk |
| `typography.font-family.<x>` | `font-<x>` | `font-sans` |
| `typography.weight.<x>` | `font-weight-<x>` | `font-weight-semibold` |
| `typography.size.<x>` | `font-size-<x>` | `font-size-title` |
| `typography.line-height.<x>` | `line-height-<x>` | `line-height-compact` |
| `typography.metrics.<x>` | `font-<x>` | `font-descent` |
| `spacing.<x>` | `space-<x>` | `space-m` |
| `radius.<x>` | `radius-<x>` | `radius-tile` |
| `size.<x>` | `<x>` | `tile-unit`, `appbar-height`, `touch-target` |
| `density.<mode>.<x>` | `<x>` | `control-height` |
| `motion.duration.<x>` | `duration-<x>` | `duration-part` |
| `motion.easing.<x>` | `ease-<x>` | `ease-pivot-glide` |
| `motion.transform.<x>` | `<x>` | `arrive-distance`, `tile-tilt` |
| `motion.proportion.<x>` | `<x>` | `turn-overlap` |
| `motion.<group>.<x>` (any other group) | `<group>-<x>` | `scroll-gap` |
| `timing.<x>` | `duration-<x>` | `duration-toast` |
| `layer.<x>` | `layer-<x>` | `layer-toast` |
| `window.<x>` | `window-<x>` | `window-translucent-slight` |
| `breakpoint.<x>` | `bp-<x>` | `bp-sideways-scroll-min` |

## Values and units

| Kind | In `dist/rekta.tokens.json` | On a native platform |
|---|---|---|
| Length | A number of logical px. | DIPs, dp, pt: the platform's density-independent unit, scaled by the OS display scale. The web build turns type, control and tile sizes into `rem` so they follow the user's text size; a native build should scale the same tokens with the OS text-size setting (Dynamic Type, Android font scale, Windows text scaling). |
| Fluid length | `{ min, max, viewport }` | `clamp(min, viewport × width, max)`, where `width` is the width of the box that hosts the text: the place (pane), not the screen. Recompute when that box resizes. |
| Colour | `#rrggbb`, or `#rrggbbaa` for the translucent ones (`hover`, `hover-fill`, `glass`, `behind`). | A colour in the platform's sRGB type. |
| Duration | Milliseconds. | The platform's duration type. |
| Easing | `[x1, y1, x2, y2]`, a CSS cubic-bezier. | Every animation system takes a cubic Bézier: `KeySpline` (XAML), `QEasingCurve::BezierSpline` (Qt), `Animation.timingCurve` (SwiftUI), `CubicBezierEasing` (Compose), `Cubic` (Flutter). |
| Angle | Degrees. | Degrees or radians as the platform wants. |
| Share | A plain number, mostly 0 to 1: of the movement's own time (`turn-overlap`), of the length its description names (`peek-travel`, of the content's height), or an opacity (`window-translucent-slight`). | The same number. |
| Layer | An integer order. | Only the order matters: sticky strip < app bar < banner < toast; sheets and modals sit above all of them in the platform's own modal layer. |

## Switching

Six inputs pick values. Each has a system source and an in-app
override; the override wins. Two more, the ground and the accent, have
no system source (below).

| Input | System source | Override | Effect |
|---|---|---|---|
| Theme | The OS light/dark appearance. | `system`, `light`, `dark`, `dusk` | Picks `themes.light` or `themes.dark`. Dark is designed separately, never derived. Dusk, a theme the person picks, takes `themes.dusk-light` or `themes.dusk-dark` as the OS appearance says ([colour.md](colour.md#dusk)). |
| Ground | None: a choice of the person's, for an OLED screen. | `normal`, `black` | Black, while the theme is dark: picks `themes.black` (or `themes.black-contrast` under more contrast), the dark theme on a black ground with opaque glass; in dusk's dark variant `themes.dusk-black` (`dusk-black-contrast`). A light theme keeps its own. |
| Density | The pointer: a fine pointer with no touch screen is compact; anything with touch is comfortable. | `auto`, `comfortable`, `compact` | Picks `densities.*`: 32 or 44 px controls and rows. The app bar stays 56 px high with 48 px controls in both. |
| Motion | The OS reduced-motion setting. | `system`, `on`, `off` | Reduced: every `motion.duration.*` becomes 0. `timing.*` stays: the undo window is wall time, not motion. |
| Contrast | The OS "increase contrast" setting (`NSWorkspace.accessibilityDisplayShouldIncreaseContrast` on macOS, `UIAccessibility.isDarkerSystemColorsEnabled` on iOS, GNOME's `high-contrast`). Not Windows' contrast themes: those are forced colours, the system's own. | `system`, `more`, `normal` | More: picks `themes.light-contrast` or `themes.dark-contrast` (the theme with its contrast set over it), in dusk `themes.dusk-light-contrast` or `themes.dusk-dark-contrast`: every text pair at 7:1, opaque glass. Each status tile gets a 2px frame in its `status-*-full` colour. |
| Transparency | The OS "reduce transparency" setting (`accessibilityDisplayShouldReduceTransparency` on macOS, `isReduceTransparencyEnabled` on iOS). | `system`, `reduce`, `normal` | Reduce: `glass` takes the value of `bg`, and nothing blurs behind it or behind a sheet's `behind`. |
| Window-size class | The size of the place (pane) and of the window. | none | See below. |
| Accent | None: the product's own accent, ink when it sets none. | `product`, or a named accent | Picks `accents.<name>` for the theme and contrast set in use. On the black ground and in dusk it is the pair of the theme below, resolved there. |

Every transition must still reach its end state with zero duration:
instant, never skipped.

A native implementation honours the system's contrast and transparency
settings where the platform has them, and follows a change while it
runs. rekta-core takes the contrast setting from the app,
`rk_app_set_contrast(bool)`: no platform layer of it reads the system's
yet, and it draws no glass. The black ground is the app's to pass on as
well, `rk_app_set_black(bool)`. rekta-core does not have dusk yet: its
themes are light and dark; a native app reads `themes.dusk-*` from
`rekta.tokens.json`.

## Product overrides

Some values are a product's decision, not the design's. They are the
official way to make Rekta Design a product's own without forking it: on
the web, override the `--rk-*` property after the Rekta stylesheets; in
rekta-core, call the setter. A value rekta-core keeps the design's
(motion, colours, the type scale) is refused there with a log line,
not set.

| Token | Property | What a product decides | rekta-core |
|---|---|---|---|
| `color.*.accent`, `on-accent` | `--rk-accent`, `--rk-on-accent` | Its one hue: primary button, focus ring, a selected item, one accent surface per place; checked controls stay ink. Per theme and contrast set; or a named accent (`data-accent`, `prefs` `accent`). Checked with `build.mjs --check-product`; `build.mjs --accent COLOUR` derives the pairs from one colour. | `rk_app_set_accent(light, dark)`, held to the same rules (said through the log); `rk_app_set_accent_named(name)` |
| `timing.toast` | `--rk-duration-toast` | How long a toast stays, and so the undo window (say 10s instead of 5s). Read when a toast opens. | `rk_app_set_timing(RK_TIMING_TOAST, ms)` |
| `timing.stale` | `--rk-duration-stale` | When live data without an update counts as stale. A live region's own `stale` option wins. | `rk_app_set_timing(RK_TIMING_STALE, ms)`; `rk_duration_of` reads it |
| `size.tile-unit`, `size.tile-unit-ultrawide` | `--rk-tile-unit`, `--rk-tile-unit-ultrawide` | The tile grid's cell, below and from 2560px. Set both: from 2560px the stylesheet sets the first from the second. | `rk_app_set_metric(RK_TILE_UNIT, px)` (the ultrawide cell stays the token's) |
| `size.pivot-wide` | `--rk-pivot-wide` | From what width a pivot shows its facets side by side; 0 never. May differ per pivot. | `rk_app_set_metric(RK_PIVOT_WIDE, px)`; per pivot `rk_pivot_set_wide` |
| a domain colour code (no token: a product slot) | `--rk-series-1` to `-8` | Colours its users already read, such as heart-rate zones, for small data marks; per theme, as the accent. Checked with `build.mjs --check-product`. | `rk_app_set_series(code, light, dark)`, held to the same rules (said through the log); `rk_tile_set_code`, `rk_row_set_code` |
| the row height of opener tiles (no token: a product slot) | `--rk-opener-h` | How low the opener tiles of a side panel are, from one tile unit (unset) down to what a tile shows; `0` is the lowest. One height for the grid ([states.md](states.md#opener-tiles)). | not applicable: rekta-core has no opener tiles |
| density | `data-density` on the root | Not a token to override but a setting for the user: `Rekta.prefs` writes it (`auto`, `comfortable`, `compact`). | `rk_app_set_density` |
| `typography.font-family.sans` | `--rk-font-sans` | Its typeface, under the conditions below ([typography.md](typography.md#the-family)). | not yet: rekta-core draws Figtree, built in; `rk_app_add_font` adds a face only for the characters Figtree lacks |

On the web, a length may be written in any form, `px`, `rem` or a
`calc()` of other tokens: `rekta.js` resolves it as the browser lays it out.

The accent is set per theme and contrast set, on every platform, so the
dark value holds under the system's dark mode and the in-app theme alike,
and in dusk's variant of each theme (`--check-product` measures it there too).
On the web, with the selectors `rekta.tokens.css` uses:

```css
/* after rekta.tokens.css and rekta.css */
:root { --rk-accent: #7a2a8c; --rk-on-accent: #ffffff; --rk-accent-veil: var(--rk-hover); --rk-duration-toast: 10000ms; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { --rk-accent: #d39be0; --rk-on-accent: #2a0f31; --rk-accent-veil: var(--rk-hover); }
}
:root[data-theme="dark"] { --rk-accent: #d39be0; --rk-on-accent: #2a0f31; --rk-accent-veil: var(--rk-hover); }
```

An accent must hold 3:1 against `bg` and `surface` in its theme,
`on-accent` 4.5:1 on it (7:1 under more contrast, in the contrast
selectors), and stay apart from status: 0.09 (OKLab) from every status
colour, 0.05 under protanopia and deuteranopia, its hue 20° from each
status hue unless it is nearly grey ([colour.md](colour.md#apart-from-status)).
The showcase measures a candidate live and says why it refuses one.

rekta-core has the named accents and checks a product's accent, but it
does not derive one from a colour yet (derive it with `build.mjs
--accent` and pass the pairs), and it has no accent surface: a view
filled with `RK_ROLE_ACCENT` keeps its text in ink, so draw `on-accent`
text on it yourself.

A family of its own is a product's too, under four conditions: it has
the four weights the roles use (300, 400, 500, 600), tabular figures,
a licence that allows shipping it with the app, and it ships with the
app (on the web its files beside `rekta.fonts.css`, never from a font CDN).
The type scale stays the design's; the text budgets that depend on the
family's width are measured again ([typography.md](typography.md#the-family)).

```css
/* on the web, after rekta.tokens.css and rekta.css; the @font-face rules for its four weights in the product's own CSS */
:root { --rk-font-sans: 'Atkinson Hyperlegible Next', 'Arial', sans-serif; }
```

Everything else is the design, not a setting. In particular, do not
override:

- **The status colours, text, `bg`, `surface` and `focus`** (the
  accent's: set the accent instead). Their AA
  contrast and their separation under colour blindness are measured
  together by `--check`; one changed value can break a pair it cannot see.
- **`motion.duration.*` and the easings.** Each motion has one meaning
  ([motion.md](motion.md)), and under reduced motion `rekta.tokens.css`
  sets every duration to 0 on `:root`: an override on `:root` after it
  wins over that too and brings motion back to people who asked for none.
  (The `timing.*` values above are wall time and stay under reduced
  motion; that is why they may change.)
- **Spacing, radius and the type scale.** The tile grid, the hairlines and
  the title hierarchy are built from them. (The family is a product's;
  its sizes are not.)

## Window-size classes

Two classes, decided by the **place** (the pane that hosts the content),
not the screen or the device:

- **Sideways**: the place is at least `bp-sideways-scroll-min` (760)
  wide **and** the window is taller than `bp-short-height` (480).
  Panoramas move sideways, each section scrolls inside itself, tiles sit
  in fixed `tile-unit` cells, toasts hang from the top centre, and the
  app bar has no back button (every place below the top has a crumb).
- **Compact**: everything else, including a phone, a landscape phone, a
  short or narrow window, a pane in a split, and 400% zoom. Everything
  stacks and the window scrolls; tiles take at least two columns; the
  section strip sticks under the banner; toasts rise from the app bar;
  back is the leading app-bar item.

When the class changes, the current section stays current: re-align to
it, never to a pixel offset. A native window can be resized to any size;
there is no minimum window size.

## Behaviours to rebuild

The web's `rekta.js` is the reference implementation of each behaviour;
[behaviour.md](behaviour.md) states the contract. A native
implementation needs the same:

- **Press**: a tile tilts back towards the point pressed, by up to
  `tile-tilt`, and scales to `tile-press-scale` over `duration-press`; it
  comes back over `duration-small`. A tap shows the whole press. On
  touch, the press waits `duration-tap-delay` and cancels on 8 px of
  movement. A drag or a text selection never activates.
- **Place change**: the parts of the leaving place slide `arrive-distance`
  towards the leading edge and fade, all at once, over `duration-quick`
  (`ease-out`), the pressed part last, once its press has sunk in. Then
  the new place's parts come from the trailing side over `duration-whole`
  (`ease-landing`), in waves `duration-greet` apart.
  [motion.md](motion.md#place-change-in-detail) gives the waves, the
  pressed part and the carried title. Back runs it the other way. A
  navigation while a change runs finishes that change first; it is never
  refused.
- **History**: one entry per place; facets and section jumps add none.
  Back, Escape, the crumb and the OS back command (Android back, the
  mouse back button, Alt+Left, a window-title back button) all go back
  one place. Map the shell's back command to the implementation's back.
- **Panorama wheel**: one wheel gesture (events less than
  `duration-wheel-latch` apart) belongs to one scroller. Most toolkits
  tell a wheel from a trackpad pan; leave the pan alone.
- **The focus ring's hand**: the ring comes with the first key that moves
  the focus and goes with the next press of a pointer or a finger; a
  field with a caret always shows it
  ([accessibility.md](accessibility.md#focus-on-fills)). Most toolkits
  tell only that a control has focus: keep one answer to "did a key lead
  here" per window and let every ring ask it. rekta-core does (its
  window's `focus_visible`).
- **Keys**: Escape closes the innermost thing first (a menu, a toast
  with focus, a selection, then the place); Ctrl/Cmd+Z undoes the open
  toast's action except in a text field. A grid of tiles that open is
  one tab stop with arrows by position, and in every collection whose
  entries take focus letters jump, one prefix while typed within
  `timing.type-ahead` ([navigation.md](navigation.md#keyboard)).
  rekta-core has the letters in its list, table and tree; its tiles are
  still one Tab stop each.
- **Toast and banner**: one toast at a time, the undo window held while
  hovered or focused; one banner at a time, the most severe state first,
  its end reported as a toast; a state the product marks hideable folds
  into the app bar's word on a quiet × until it ends, only while the bar
  says its word and never a halt ([states.md](states.md#a-lasting-state)).
- **A place called up** (a launcher): its sections rise
  in waves `duration-greet` apart, the title with the first, and nothing
  waits for the windows behind it; it leaves all at once, downwards, over
  `duration-quick`, the pressed part last; its pages change sideways, the
  same way ([motion.md](motion.md#a-place-called-up)).
- **Desktop patterns**: a place called up; a month to look at; the display step; an icon per menu item.
  rekta-core has these (`rk_controller_set_called`, `rk_month`,
  `RK_TEXT_DISPLAY`, `rk_menu_set_icon`). It does not have yet: an app
  bar (so no centred control, indicator or giving way to full screen),
  a notification's title, picture and pressable text in its toast
  (`rk_window_toast` is a message and one action), a menu's second
  level, the preview tile and the recent stack, and the session bar. An
  app on rekta-core builds those from its views by these pages
  ([navigation.md](navigation.md), [states.md](states.md),
  [tiles.md](tiles.md), [shell.md](shell.md)).

## What stays identical

Colour values, the type scale, spacing, radius, durations, easing
curves, angles, the fixed measures, the status vocabulary and the
behaviours. A native
implementation never invents a colour or a curve; it only feeds the same
numbers into its own rendering and event system. If something is
missing for a platform, add a token to the source, not a constant to the
implementation.

## Icons and the window

- **Icons:** `dist/rekta.icons.json` holds each icon's shapes (`path`
  data and `circle`s on a 20 × 20 grid) with the stroke width (1.6),
  caps (`butt`) and joins (`miter`). Draw them with the toolkit's vector
  API in the text colour; a shape with `fill` is solid. Scale them with
  the text size like any other logical-pixel size.
- **The title bar:** a desktop app that draws its own title bar (no
  system frame) follows `rk-titlebar`: the window's drag area on the
  ground with no line below, back when the current place has a
  parent, the app's name, the place's name in light weight, and room at
  the end for the system's window buttons. A web view inside a native
  shell gets the same by setting `data-rk-titlebar` on the root.
- **Installed web apps:** see [shell.md](shell.md): the window-controls
  overlay, offline, and updates that wait to be asked.
- **Window buttons:** minimise, maximise (restore while maximised) and
  close, quiet, close never red, the name stepping back while the window
  is not the active one ([shell.md](shell.md#window-buttons)). rekta-core
  draws them so on Windows, X11 and Wayland; macOS keeps its own.
- **Picture icons** (an app's icon, a favicon, a logo): a single-colour
  variant in the text colour where the source has one, else the picture
  at the fixed sizes, only on a neutral ground
  ([shell.md](shell.md#picture-icons)).

## What rekta-core does not draw yet

Some patterns are the web's alone for now. Each is in the docs as the
design; rekta-core follows when an app needs it, and until then an app
builds it from views or does without:

- **The app bar** (with the live state, the places and running things):
  rekta-core has none; a native app uses its window's own chrome.
- **The thin scrollbar outside `rk_scroll`:** rekta-core's lists and
  tables (`rk_list`), menus, the panorama and its sections scroll
  without a bar; only `rk_scroll` draws the grip.
- **Rows without lines** ([layout.md](layout.md#lines-only-where-they-structure-data)):
  rekta-core still draws the old hairline above every row of a list and
  below the last. To follow, `rk_rows` and an `rk_list` without columns
  drop it and keep the rows' space, and their reference images are drawn
  again; a list with columns (a table) keeps its lines. The gallery's
  web specimen then gives back the line it borrows (`test/gallery.mjs`).
- **A row with a switch:** `rk_toggle` puts its name beside the switch and
  has no form that fills a row.
- **A section's clip and the focus ring:** a container that clips its
  content keeps its children's focus ring whole ([accessibility.md](accessibility.md#focus-on-fills)).
  rekta-core's panorama sections clip to their box, so the ring of a
  control flush with a section's edge is cut there until the section
  leaves the ring's reach free; the web's `.rk-sec` does.
- **The pointer leaving the window:** no platform layer sends
  `RK_EVENT_POINTER_LEAVE` yet, so a view that draws itself lit under the
  pointer (the scrollbar's grip) stays lit when the pointer leaves the
  window over it, until the pointer comes back.
- **A conversation:** rekta-core has none yet ([live.md](live.md#a-conversation)).
- **A sheet in a compact window:** rekta-core's sheets come from the top
  in every window and no finger draws them away; Rekta's stand at the
  bottom edge there ([states.md](states.md#layers)).
- **A question of the system:** rekta-core has none, as it has no app bar
  ([shell.md](shell.md#a-question-of-the-system)).
- **A side panel and choosing in place:** rekta-core's sheets come from
  the top.
- **A launch tile:** rekta-core's tiles carry a stat, a message, a
  sparkline and progress, not an icon and a count; a tile spans any
  number of units (`rk_view_set_span`).
- **The newer motion rules** ([motion.md](motion.md#one-curve-per-verb-the-time-by-size)):
  rekta-core still builds views in over `duration-small`
  and `duration-part` and takes them out over 0.6 × `duration-small`;
  it has no reversal in the share of the time but for a place that is
  sent away while it comes (called back while it leaves, it finishes
  leaving first), no waving field, no stretch while scrolling, no
  travelling ring and no rolling digit yet. Its menus, tips and calendar
  fade in over 150ms, its pivot glides in 500ms and sizes its titles in
  220ms, and a tree branch closes in 0.7 of its opening. [core.md](core.md)
  says what it does today.
- **Advice on a ground** ([shell.md](shell.md#advice-on-a-ground)):
  rekta-core draws no workspace's ground and has no `groundCheck`; a
  native shell measures a candidate as shell.md describes.
- **A picture in a row** ([collections.md](collections.md#a-picture-in-a-row)):
  rekta-core's rows and lists (`rk_rows`, `rk_list`) carry a title
  with its meta or status at the row's end, no picture yet.
- **Dragging a row away:** rekta-core's lists take Delete
  (`rk_list_on_remove`), not the drag; its declared lists (`RK_LIST`)
  do not offer the removal yet.
- **Focus after the last entry goes** ([collections.md](collections.md#removing-entries)):
  `rk_list_on_remove` hands the removal to the app and moves no focus;
  rekta-core does not yet send focus to the control before the list, or
  to the place's fallback, when no entry is left.
- **A block to copy** ([typography.md](typography.md#a-block-to-copy)):
  rekta-core's labels take no focus and no selection, so a statement
  block cannot be copied yet; its text fields copy what is selected in
  them.
- **The facts of one thing** ([data.md](data.md#the-facts-of-one-thing)),
  **the steps of a flow** ([navigation.md](navigation.md#the-steps-of-a-flow)),
  **a block of code** ([typography.md](typography.md#a-block-of-code)) and,
  outside its tree, **opening in place**
  ([collections.md](collections.md#opening-in-place)).
- **A program's steps and who took a step** ([live.md](live.md#a-programs-steps),
  [live.md](live.md#steps-a-program-took)): rekta-core has no growing
  list, and `rk_action` keeps no author; a program's step names the
  program in its label, which its toasts say.
- **A family of the product's:** rekta-core draws Figtree, built in.
- **Sound** ([sound.md](sound.md)): neither the web build nor rekta-core
  plays the family; the recipe ships with the tokens for a platform that
  does.
- **The inactive title on macOS:** the system draws that title bar's
  buttons; the name does not step back there yet.
- **Other programs' windows** ([motion.md](motion.md#other-programs-windows)):
  neither the web build nor rekta-core shows them; the tokens are there
  for a surface that does.

## Glossary

The docs name things by what they are to the user: a place, a pane, a
window, a screen. A few web words remain where a rule was first written
for the web profile; where a rule says "the browser", read "the
platform". This is what each word means on every platform, and what it
is in the web profile. The words of Rekta's principles (what matters,
chrome, a box, a hairline, a shape, a motion verb, a promise, a default,
the pull-in, continuity) are in their own
[glossary](principles.md#glossary).

| In the docs | On every platform | In the web profile |
|---|---|---|
| **Window** | The area an app has to draw in, framed by the platform; a shell's window is the screen. Its size, with the pane's, decides the [window-size class](#window-size-classes), not the device. | The browser window, or the installed app's. |
| **Viewport** | The window's visible area. | `innerWidth`, `innerHeight`, `dvh`. |
| **Screen** | One display. Which screen shows what is said per pattern; so far for the lock and sign-in screen ([shell.md](shell.md#the-lock-and-sign-in-screen)) and a question of the system, which stands on the one with the keyboard and shades the others ([shell.md](shell.md#a-question-of-the-system)). | `screen`; a page knows only its window. |
| **Pane** | One box that hosts a place; a window shows one, or several in a split. | The element that hosts the place (`.rk-place`, a `main`). |
| **Place** | Where the user is: one entry in the history, with a name, reached by a press and left by back ([navigation.md](navigation.md#places-history-and-back)). | A route. |
| **URL, address, route, hash, path** | A place's address: what the app, or the platform, restores the place from, and shares where it can. | The URL, in hash (`#runs`) or path (`/runs`) mode; `history` holds one entry per place; `?facet=` names a facet without an entry. |
| **The page, page scroll, "the page scrolls"** | The place's own scroller. In a compact window the whole place scrolls as one; sideways, each section scrolls inside itself and nothing outside the pane moves. | The document's scroll (`scrollY`), `100dvh`, `scroll-margin-top`. |
| **Back, Escape** | The platform's back command, in whatever form it has (a key, a gesture from an edge, a window-title button, Alt+Left, a mouse button), and Escape, which closes the innermost thing first ([Behaviours to rebuild](#behaviours-to-rebuild)). | `history.back()` and `popstate`; Escape on `keydown`, `closedby="closerequest"` on a dialog. |
| **Hover** | Pointer rest: a pointer resting over a control without a press. It exists only where a pointer can rest (a mouse, a pen, a trackpad), never on touch, and is never the only way to anything ([accessibility.md](accessibility.md#pointer-and-touch)). | `:hover`, under `(hover: hover)`. |
| **Tab, tab stop** | The Tab key, and one stop in the keyboard's walk through the window's controls; a collection is one stop with the arrows inside. A browser tab is one of several windows in one frame: "open in a new tab" is "open in a new window" where the platform has no tabs of its own. | `tabindex`, a roving `tabindex`; a modified click, left to the browser. |
| **`prefers-*`** | A system setting the user made once for everything (appearance, reduced motion, more contrast, less transparency), read from the platform and followed while it changes ([Switching](#switching)). | The media queries `prefers-color-scheme`, `prefers-reduced-motion`, `prefers-contrast`, `prefers-reduced-transparency`. |
| **The root, `data-*` on the root** | The app as a whole: where the settings and a product's overrides are held. | The `html` element (`data-theme`, `data-density`, …) and `--rk-*` on `:root`. |
| **`<dialog>`, `showModal()`, top layer** | A modal surface: the one surface above everything else in the window that holds focus, shades what lies under it and has to be closed (answered or left) before anything else in the window can be done (a sheet, a side panel, the session bar). The platform's modal layer draws it; `layer.*` orders only what lies below ([Values and units](#values-and-units)). | `<dialog>` opened with `showModal()`, in the browser's top layer. |
| **Popover** | A floating surface (a menu, a select's list, a tip) above its control, without shading, closed by a press outside or Escape. | `popover`; `layer.float` where the browser has none. |
| **First paint** | The first frame a place shows: already in its final layout, the addressed facet chosen, nothing jumping once behaviour attaches. | The markup the server, or the framework, renders before `rekta.js` runs. |
| **`.rk-*`, `data-rk-*`** | The web profile's names for a pattern and for its state. Another implementation gives them its own names (a type, a role, a property); the pattern and the state are the rule, the names are not. | The classes and attributes of `rekta.css` and `rekta.js` ([behaviour.md](behaviour.md)). |
| **`role`, `aria-*`** | What assistive technology is told about a control: its role, name, value and state, through the platform's accessibility API. | ARIA attributes in the markup. |
