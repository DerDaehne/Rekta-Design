# Behaviour: rekta.js

`dist/rekta.js` is Rekta's behaviour for the web: press, the place
change, routes and back, the panorama, pivots, toasts, the banner and
sheets. It is a plain ES module with no dependencies and no framework.
`dist/rekta.global.js` is the same code as a classic script that sets
`window.Rekta`.

It works with any framework, or none: every part takes an element,
reads its timings from the `--rk-` tokens, and returns a controller
with `destroy()`. A component framework mounts it in its "after mount"
hook and calls `destroy()` in its "before unmount" hook.

## Load order

```html
<link rel="stylesheet" href="rekta.tokens.css">
<link rel="stylesheet" href="rekta.fonts.css">
<link rel="stylesheet" href="rekta.css">
<script type="module">
  import * as Rekta from './rekta.js';
  Rekta.start();
</script>
```

For a remembered theme with no flash, restore the prefs before first
paint: load `rekta.global.js` in `<head>` and call
`Rekta.prefs.restore()` there.

**Server rendering.** Importing `rekta.js` touches no DOM, so a page
that renders on the server (SvelteKit, Next.js, Astro, Nuxt) can import
it at the top of a module. Call its functions only in the browser, in a
mount hook or an effect. `node scripts/build.mjs --check` imports it in
plain Node, so this cannot break unnoticed.

**TypeScript.** `dist/rekta.d.ts` declares the whole API (and
`dist/rekta.strings.de.d.ts` the German catalogue); the package's
`exports` point `types` at them, so `import * as Rekta from
'rekta-design'` and `import { de } from 'rekta-design/strings.de.js'`
are typed with no declarations of your own. The declarations live next
to the script (`src/js/rekta.d.ts`), and `--check` fails when an export
has none or a declaration names something the script does not export.

## Words and numbers

Every word `rekta.js` shows or says (a toast's undo, a chart's name, a
live region's age, a sortable item's announcements) comes from one
catalogue, `Rekta.strings`, English by default. Numbers in charts and
times in live regions follow a locale.

```js
import * as Rekta from './rekta.js';
import { de } from './rekta.strings.de.js';      // or rekta.strings.de.global.js: window.RektaStrings.de
Rekta.start({ locale: 'de', strings: de });
Rekta.setStrings({ guardWhat: 'Dieser Entwurf' });        // any word on its own, later too
```

- `start({ locale, strings })`, `setLocale(tag)`, `setStrings(partial)`
  (`setStrings(null)` gives back the English words). A value is a string
  or a function of the arguments below; a word changed later is used the
  next time it is shown.
- **Counts.** An entry that says a count (`undoWindow`, `selected`,
  `guardText`, `updatesWaiting`, `needAttention`) is a set of plural
  forms, one per category of `Intl.PluralRules` for the locale (`zero`,
  `one`, `two`, `few`, `many`, `other`), each a string or a function of
  the entry's arguments. A missing category falls back to `other`.

  ```js
  Rekta.setLocale('pl');
  Rekta.setStrings({ selected: { one: '1 zaznaczony', few: (n) => `${n} zaznaczone`,
    many: (n) => `${n} zaznaczonych`, other: (n) => `${n} zaznaczonego` } });
  ```

  A plain function still works for a product's own replacement; the
  catalogues that ship use forms.
- `locale()` is the locale in use: the one set, else the document's
  `lang`, else the browser's. `number(v)` formats a figure the way charts
  do: compact from a thousand up (1.2K in English, 1234,5 and 2,5 Mio. in
  German), the locale's separators below.
- A German catalogue ships as `dist/rekta.strings.de.js` (and the classic
  `rekta.strings.de.global.js`); the site's German pages use it.
- `--check` fails when a phrase in `rekta.js` is written outside the
  catalogue, when a shipped catalogue lacks a word or has one the script
  does not use, and when a counting entry lacks its `one` or `other`
  form (or names something that is not a plural category).

Words a caller passes in (a confirm's `ok`, a guard's `what`, a banner
state's `word`) are the caller's, in its own language.

| Key | Used by | English |
|---|---|---|
| `undo` | `toaster()` | “undo” |
| `redo` | `undoStack()` | “redo” |
| `ok` | `confirm()` | “ok” |
| `cancel` | `confirm()` | “cancel” |
| `live` | `banner()` | “live” |
| `since` | `banner()` | “since” |
| `any` | `menu() summary` | “any” |
| `field` | `form()` | “field” |
| `noValue` | `chart()` | “no value” |
| `reload` | `pwa()` | “reload” |
| `undoWindow` | `toaster()` | forms of (5, true) → “, 5 seconds to undo” |
| `bannerStill` | `banner()` | ("Paused", "halted") → “Paused. The banner keeps showing “halted” until that ends.” |
| `hide` | `banner()` | “hide” |
| `bannerHidden` | `banner()` | ("offline") → “offline hidden. The app bar keeps showing it until it ends.” |
| `chosen` | `menu() summary` | ("status", "failed") → “status: failed” |
| `selected` | `select()` | forms of (3) → “3 selected” |
| `columnWidth` | `table()` | ("status") → “width of status” |
| `cellRefused` | `table() edit` | “That value was not taken.” |
| `paletteEmpty` | `palette()` | ("xyz") → “Nothing to go to or run matches “xyz”.” |
| `saveFailed` | `form()` | “Could not save. Try again.” |
| `guardWhat` | `guard()` | “This form” |
| `guardKicker` | `guard()`, `sheet()` | “unsaved” |
| `guardTitle` | `guard()` | “Leave without saving?” |
| `guardText` | `guard()` | forms of ("This form", 2), counting the second → “This form has 2 unsaved changes.” |
| `guardDiscard` | `guard()`, `sheet()` | “discard changes” |
| `guardKeep` | `guard()`, `sheet()` | “keep editing” |
| `discardTitle` | `sheet()` | “Discard what you entered?” |
| `move` | `sortable()` | ("Build") → “move Build” |
| `nothingToUndo` | `undoStack()` | “Nothing to undo.” |
| `undone` | `undoStack()` | ("archive 3 jobs") → “Undone: archive 3 jobs” |
| `justNow` | `live()` | “just now” |
| `secondsAgo` | `live()` | (12) → “12 s ago” |
| `minutesAgo` | `live()` | (4) → “4 min ago” |
| `at` | `live()` | ("14:02") → “at 14:02” |
| `updated` | `live()` | ("just now") → “updated just now” |
| `heldUpdated` | `live()` | ("just now") → “held while you look · updated just now” |
| `staleFor` | `live()` | (40, 0, "14:02") → “stale · no update for 40 s” |
| `offlineSince` | `live()` | ("4 min ago") → “offline · last update 4 min ago” |
| `updatesWaiting` | `live()` | forms of (2) → “2 updates waiting · show” |
| `chartName` | `chart()` | ("line", ["requests"], "Mon", "Sun") → “Line chart of requests, Mon to Sun. Use the arrow keys to read each value; a table follows.” |
| `chartNumbers` | `chart()` | “show the numbers” |
| `installed` | `pwa()` | “Installed. It opens in a window of its own.” |
| `newVersion` | `pwa()` | “A new version is ready.” |
| `noMatch` | `combobox()` | ("xyz") → “Nothing matches “xyz”.” |
| `nothingYet` | `combobox()` | “Nothing to choose yet.” |
| `needAttention` | `form()` | forms of (2) → “2 fields need attention” |
| `pickedUp` | `sortable()` | ("Build", 2, 4) → “Build picked up, position 2 of 4. ↑ ↓ to move, Space to put down, Escape to put back.” |
| `putDown` | `sortable()` | ("Build", 3, 4) → “Build put down at position 3 of 4.” |
| `putBack` | `sortable()` | ("Build") → “Build put back.” |
| `position` | `sortable()` | ("Build", 3, 4) → “Build: position 3 of 4.” |
| `loadFailed` | `combobox()` | “Could not load the choices. Type to try again.” |
| `keyMeta` | `tips()`, `appbar()` | ("windows") → “Win”, ("other") → “Super”: the Meta key outside Apple |
| `cannotAct` | `appbar()` | ("print", "needs a printer") → “print (needs a printer)”: a disabled control's item in "more" |
| `back` | `menu()` | “back”: the row over a menu's second level, read with the level's name |
| `copy` | `copyable()` | “copy” |
| `copied` | `copyable()` | “copied” |
| `notCopied` | `copyable()` | “not copied” |
| `copyHint` | `copyable()` | ("Ctrl+C") → “Ctrl+C copies”: the key as the platform writes it, ⌘C on Apple |
| `you` | `chat()` | “you” |
| `send` | `chat()` | “send” |
| `stop` | `chat()` | “stop” |
| `writing` | `chat()` | “writing …” |
| `isWriting` | `chat()` | ("Ana Ruiz") → “Ana Ruiz is writing” |
| `stopped` | `chat()` | “stopped · the rest is missing” |
| `newBelow` | `chat()` | “new · show” |
| `stepOf` | `steps()` | (2, 4) → “step 2 of 4” |
| `stepNext` | `steps()` | ("Release") → “next: Release” |
| `stepLast` | `steps()` | “the last step” |
| `stepDone` | `steps()` | “done” |
| `questionAllow` | `question()` | “allow” |
| `questionDeny` | `question()` | “deny” |
| `questionSecret` | `question()` | “your password” |
| `questionSecretOf` | `question()` | (“Ada”) → “Ada’s password” |
| `questionPeople` | `question()` | “answer as” |
| `questionOf` | `question()` | “1 of 2” |
| `questionFailed` | `question()` | “That could not be checked. Try again.” |

## The contract

- **Classes are yours.** Rekta defines only `.rk-*` classes and never
  adds or removes a class itself. Everything the script writes is a
  `data-rk-*` attribute, a `--_rk-*` property (internal), one of the
  public hooks below, or `hidden` (`inert` for what an opener tile's
  level covers).
- **Hide with `hidden`.** Inside an `.rk` root, `hidden` wins over every
  `display` rule, Rekta's and the page's alike: `rekta.css` sets
  `display: none !important` on it, so no layout of Rekta's can show a
  hidden element by accident. A page that has to show an element that
  carries `hidden` (server-rendered facets shown side by side until the
  script takes over, say) adds `data-rk-reveal`: `hidden` stays, for the
  script and for assistive technology reading the attribute, and the
  page's own `display` applies. `hidden="until-found"` is left alone.
- **Timings are tokens.** Every duration comes from a `--rk-duration-*`
  token as it applies at that moment, so reduced motion (each motion
  duration `0s`) makes every step instant and never skips one.
- **Status is `data-status`.** `info`, `success`, `warning`, `error`, or
  none. It sets the fill and mark colours of the element that
  carries it; a tag, tile or banner without its own `data-status` stays
  neutral inside a status row.

### Rules on the root

`rekta.css` styles `.rk-*` classes. A few rules reach further, on
purpose, and a page that composes Rekta with its own CSS should know
them:

| Rule | Why |
|---|---|
| `:root { scroll-padding-block: … }` | Anchors and focus scroll clear of the top edge, the banner and the section strip above (`--rk-topedge-h`, `--rk-banner-h`, `--rk-pivot-h`) and the app bar below. |
| `:root { scrollbar-width: thin; scrollbar-color: … }` | The page's own scrollbar is the thin one in `line`, and the colour reaches every scroller below by inheritance ([layout.md](layout.md)). |
| `:root:has(dialog.rk-sheet[open])` | The page under an open sheet stops scrolling; the root keeps its scrollbar's room as right padding (`--rk-scrollbar`, measured by `sheet()` as it opens), so nothing shifts and the sheet spans the viewport. |
| `[data-status='…']` | Sets only the internal `--_rk-fill` and `--_rk-mark`, which nothing outside Rekta's components reads. |
| `:root[data-theme]`, `[data-ground]`, `[data-density]`, `[data-motion]`, `[data-contrast]`, `[data-transparency]`, `[data-rk-titlebar]` | The switches `prefs` and the installed app's title bar write on the root. |
| `:root[data-accent='…']` (in `rekta.tokens.css`) | A named accent (`prefs` `accent`): sets `--rk-accent` and `--rk-on-accent` per theme and contrast set, over the product's own. |
| `:root[data-rk-places]` | `appbar()` writes it while the bar holds the places: the places' top strip (`.rk-place > .rk-pivot--nav`) steps aside and `.rk-place-name` shows (`docs/navigation.md`). |
| `:root[data-rk-crossfade]::view-transition-old(root)` and `-new(root)` | Rekta's cross-fade timing, only while `crossfade()` (or a theme change through `prefs`) runs its own view transition: an app's own root view transitions keep their timing. |

### State the script writes

| Attribute | On | Meaning |
|---|---|---|
| `data-rk-pressed` | a tile, a `[data-rk-press]` item | Being pressed, or held for the rest of `duration-press` after a quick tap. |
| `data-rk-turn` | parts of a place | `leave` while the place leaves, `rise` while it comes. |
| `data-rk-arriving` | the root or a place | Arrival build-in: tiles build in and sparklines draw only under it; `turned` after a place change, where only sparklines draw. Removed once the build-in is over (3 × `duration-greet` + 2 × `duration-whole` + 50ms), so a re-render never replays it. A page without the script may set and remove it itself, with the same value and window. |
| `data-rk-phase` | a toast, the banner, a busy region or button | `leaving` while it goes; `clear` on the banner when no state stands; `done` while the busy line fades out after the work (`busy()`, `pending()`). |
| `data-rk-from` | a toast | `edge`: a notification from another program; it enters whole from the window's edge and leaves back out (`toaster.show({ edge })`). |
| `data-rk-ringless` | a control, or the part of it that shows its ring | The focus ring is on its way here (`ringTravels()`): the control's own is transparent until it arrives. |
| `data-rk-pointer` | the root | The last press was a pointer's or a finger's, and no key has moved the focus since: no control but a field that takes text shows its focus ring (`ringTravels()`). |
| `data-rk-old` | the ghost of a rolling character | The character that leaves, drawn by the stylesheet so that nobody reads it twice (`roll()`). |
| `data-rk-fit` | a panorama, a pivot | Everything fits: nothing scrolls (and the panorama's trailing spacer is gone). |
| `data-rk-measured` | a pivot | `rekta.js` has measured its titles: inactive ones shrink by `typography.scale.pivot` as a scale that animates, instead of the stylesheet's measure-free font-size. |
| `data-rk-whole` | a section strip | Every section shows whole: the strip steps aside (`panorama()`, `pivot()` when wide). |
| `data-rk-wide` | a pivot and its facets' parent | The facets show side by side (`pivot()`, from `size.pivot-wide` up). |
| `data-rk-narrow` | the facets' parent | One facet at a time: `pivot()` has decided (below `size.pivot-wide`). With `data-rk-wide`, it tells the first paint's rules (`.rk-facets`) to step back. |
| `data-rk-state` | the app bar | `halted` or `paused`, following the banner. |
| `data-rk-covered` | what stands in the app bar | A question of the system covers it, in part at least: it gives way (`question()`). |
| `data-rk-pending` | a button | Its action is running (`pending()`). |
| `data-rk-side` | a floating surface | `below` or `above` its control (`place()`). |
| `data-rk-called` | a place (written by the page) | It is called up and left again many times an hour (a launcher): it rises in waves, section by section, and leaves at once, downwards; the place on the other side fades where it stands (`turn`). |
| `data-rk-carry` | an element inside a part that opens a place (written by the page) | The part's title: it travels into the new place's `.rk-title` instead of leaving with it, and back into the part, but never into a place called up or out of one ([motion.md](motion.md#place-change-in-detail)). |
| `data-rk-align` | a control that opens a floating surface (written by the page) | `center`: the control stands in the middle of its container, and `place()` (so `menu()` and `combobox()`) centres the surface on it instead of starting at its leading edge. |
| `data-rk-give` | the control in the middle of an app bar (written by the page) | `aside`: before a running thing moves into "more", it leaves the centre towards the trailing side by as much room as that side leaves free (`appbar()`, `docs/navigation.md`). |
| `data-rk-runs` | the app bar (written by the page) | `recent`: it shows a few running things by last use, the one used last first; next to a control in the middle every running thing stands as one group against its leading edge, one unit with it in the middle of the bar (`docs/navigation.md`). |
| `aria-busy` | a `.rk-region` | Loading (`busy()`). |
| `data-rk-rolls` | a `.rk-table` (written by the page) | `page`: the page itself scrolls it, so its head sticks below the top edge, the banner and the section strip. In a section, a facet or a pane that scrolls by itself, a `.rk-table-wrap` in a narrow place or a short window (where it scrolls), a sheet or a `[data-rk-scroll]` box it changes nothing. Do not set it on a table in a scrolling box of your own: its head would stand that far below the box's top, over a row. |
| `data-rk-select` | a list or table body | Its items are chosen by a press on the item itself (`select()`). |
| `aria-selected` | an item of it | `true` when selected: the accent fill and the checkmark. |
| `data-rk-press` | an item of it | It nudges when pressed (`press()`). |
| `data-rk-selecting` | the list, the app bar | In the selection mode; the bar carries the selection. |
| `data-rk-dragging` | a split handle | Being dragged. |
| `data-rk-over` | a drop zone | Files are dragged over it. |
| `data-rk-live` | a live region | `fresh`, `stale` or `offline`. |
| `data-rk-held` | a live region | Held still while the pointer rests on it or focus is in it. |
| `data-rk-phase="leaving"` | a sheet | Leaving, before it closes: it takes no input any more. |
| `data-rk-asking` | a sheet | It asks before unsaved input goes (`sheet(dialog, { dirty })`). |
| `data-rk-unselecting` | the app bar | Its own commands coming back after the selection mode. |
| `data-rk-sliding` | segments, the chosen label | The ink block is sliding to the new choice. |
| `data-rk-grow` | a chart's bars | Growing in on the first draw. |
| `data-rk-dragging`, `data-rk-grabbed` | a sortable item | Being dragged; picked up from the keyboard. |
| `data-rk-sorting` | a sortable list | An item is being dragged. |
| `data-rk-editing` | a table cell | Being edited in place. |
| `data-rk-active` | a virtual row | The active row (`aria-activedescendant`). |
| `data-rk-grid` | a `.rk-tiles` | A grid of tiles that open: one tab stop, with the arrows (`grid()`). |
| `data-rk-wco` | the root | An installed app's window-controls overlay is visible. |
| `data-rk-titlebar` | the root | Set by a native shell: show the title bar. |
| `data-value` | a combobox's input | The chosen option's value. |
| `--_rk-v` | a slider | How far its value is along the track, for the fill. |
| `overscroll-behavior-y: contain` (inline style) | the section or list a panorama's wheel gesture belongs to | Only while that gesture lasts, and only while its value is `auto` (a product's own value stays): the rest of it stays there (`panorama()`). Its own inline value comes back after. |
| `data-rk-overflow` | an app-bar control | Moved into "more" (`appbar()`). |
| `data-rk-full` | the app bar | `start`, `end` or both: around a centred control, the side that has given controls away (`appbar()`). |
| `data-rk-away` | the app bar (written by the page) | It gives way to a full-screen window: it glides out over its edge and takes no focus. |
| `data-rk-indicating` | an app-bar control | A short indicator stands in its place (`indicate()`). |
| `data-rk-peek` | a part of an element (written by the page) | What peeks when `tileUpdate()` brings it news: a count in an app-bar control. A tile's `.rk-stat` needs none. |
| `data-rk-probe` | a `span` inside a measured element (a pivot strip; any element whose length token is a `calc()`) | A measuring probe, in and out within one call: an app's own `MutationObserver` on such an element should ignore it. |
| `data-rk-places` | the app bar, the root | The bar holds the places (`appbar()`, compact). |
| `data-rk-inactive` | a title bar | Another window is the active one: the name steps back (`titlebar()`). |
| `data-rk-removable` | a list | Its entries can be dragged away (`removable()`): the browser keeps only the vertical scroll on them. |
| `data-rk-copyable` | a statement block, a block of code | It is copied whole (`copyable()`): a statement's lines each stay one line, cut with an ellipsis. |
| `data-rk-copied` | the copy button of a block of code | It has just copied: its word says "copied" for `timing.level` (`copyable()`). |
| `data-rk-short` | a `.rk-steps` | The steps' words do not fit on one line: two lines say where the flow is (`steps()`). |
| `data-status="error"` | a block to copy's hint | The clipboard refused (`copyable()`): the hint says so in a field error's tone for `timing.toast`. |
| `data-rk-held` | a toast | Its window holds: the pointer rests on it or focus is in it. |
| `data-theme`, `data-ground`, `data-density`, `data-motion`, `data-contrast`, `data-transparency`, `data-accent` | the root | Prefs overrides (see `prefs`). |

### Public hooks

| Property | Written by | Read by |
|---|---|---|
| `--rk-i` | the page | A tile's build-in order (0–3; a higher one goes with the fourth). |
| `--rk-v` | the page | A meter's value, 0 to 1; a share of a `.rk-shares` bar, in any unit. |
| `--rk-titlebar-controls` | a native shell | Room kept at the title bar's end for the window's own buttons (140px by default) when `data-rk-titlebar` shows it. |
| `--rk-sec-w` | the page | A panorama section's width when sideways. |
| `--rk-split-w` | the page, `split()` | The width of a split's list pane; the handle writes it while dragged. |
| `--rk-accent-veil` | a named accent, or the product with its own accent | The veil of hover and press on an accent fill ([colour.md](colour.md)): `var(--rk-hover-fill)` when unset, `var(--rk-hover)` where the words on the accent are the ground. |
| `--rk-banner-h` | `banner()` | `scroll-padding`, the sticky strip, toasts without anchor positioning. |
| `--rk-pivot-h` | `panorama()` | `scroll-padding` under a sticky section strip; gone with the last panorama whose strip sticks. |
| `--rk-topedge-h` | the stylesheet | The height the system reserves at the top (at least 12px in an app installed on a phone or tablet), `0px` in an embedded page; before the script and in a page without the element, what the system reports ([shell.md](shell.md#installing-and-offline)): `scroll-padding`, the banner, the section strip, toasts, sheets, a page's own sticky header (`top: var(--rk-topedge-h, 0px)`). |
| `--rk-topedge-fill` | the page | The colour behind the status bar of an installed phone, for a stage that begins right below; the ground's when unset. |
| `--rk-toast-left` | `toaster()`, or the page | What is left of a toast's undo window, 1 to 0: the countdown line along the toast's foot. A page without the script sets it with the figure. |
| `--rk-scrollbar` | `sheet()` | The root's right padding while a sheet is open: the scrollbar's room, so nothing behind shifts. |
| `--rk-stage-top` | the page | Where a wide facet row starts below the fixed chrome and the place's title block; the row fills the height under it (`docs/layout.md`). |
| `--rk-opener-h` | the product | The row height of a grid of opener tiles ([states.md](states.md#opener-tiles)): one tile unit when unset; a length below it, or `0`, lowers the rows to what the tiles show. |
| `--rk-series-1` … `--rk-series-8` | the product | A domain colour code per theme (`docs/data.md`). |

The list is machine-readable too: `tokens/rekta.hooks.json`, shipped as
`hooks` in `rekta.tokens.json` (name, who writes it, who reads it), so a
product that lints its own `--rk-` use can tell a hook from a typo.
`--check` holds this table and that list to each other.

### Events

| Event | On | Detail |
|---|---|---|
| `rk:prefs` | `document` | `{ name, value }` after `prefs.set`. |
| `rk:bannerchange` | the banner (bubbles) | `{ state }`, the state now shown or `null` (also once the person has hidden it). |
| `rk:toasthold` | a toast (bubbles) | `{ held, remaining }` when its window starts or stops holding; `remaining` in ms. |
| `rk:selectionchange` | a list, table body or virtual list (bubbles) | `{ count, mode, items }` (`indices` for a virtual list) after the selection changes. |
| `rk:edit` | a table (bubbles) | `{ row, cell, value }` after an edit is kept. |
| `rk:historychange` | `document` | `{ undo, redo }`, the labels next in line. |
| `rk:placechange` | `document` | `{ from, to, back }` after a place change has finished. |
| `rk:pwa` | `document` | The app's install and offline state (see `pwa()`). |

## API

### `start({ root, restore, locale, strings, focusFallback })`

The defaults for a page: restores prefs (unless `restore: false`, for an
embedded page whose host owns theme, density and motion), attaches
`press` and `folds` to `root`, attaches `sheet` to every `dialog.rk-sheet`,
`stepper` to every `.rk-stepper` and `grid` to every `.rk-tiles` that
holds a tile that opens (unless it is a selection), keeps every `input.rk-range` filled
to its value, gives every `.rk-toggle` checkbox `role="switch"`, turns on
tooltips (`tips()`), the travelling focus ring (`ringTravels()`) and the
answers to scrolling (`elastic()`), gives a row's picture (`img.rk-row-pic`) that
cannot be shown a transparent pixel for its source, so no browser draws
its broken-picture sign there ([collections.md](collections.md#a-picture-in-a-row)),
puts the top edge (`.rk-topedge`, [shell.md](shell.md#installing-and-offline))
first in the page's first `.rk` where the page has none of its own,
keeps every `<meta name="theme-color">` on the `--rk-bg` that shows,
and marks the first paint as an arrival. Returns `{ destroy }`.
The top edge belongs to the whole page, whatever `root` is: an added one
stays until the last `start()` is destroyed.

**Where focus goes back.** A toast or the banner that goes while it has
focus (its state ended, or the person hid it), or a control of a banner
that stays and goes from under the focus (the × once another state
takes the banner), returns focus to the control that raised the state. When that control
is gone (or hidden), focus goes to the first of these that exists and
shows:

1. `focusFallback()`, a function given to `start()` that returns an
   element (or `null` to go on down the list);
2. an element with `data-rk-focus-fallback`;
3. the shown place's `.rk-title` (`places()` apps);
4. the page's `h1` (in `main` first);
5. `main`.

The same chain serves a list whose last entry goes while it has focus,
and a control that empties the list and hides with it ("dismiss all"):
focus goes to the tab stop Shift+Tab reaches from the list, and when
there is none, to the chain above. In a sheet, which holds focus, the
search stays inside it and ends at the sheet's title. The chain ends at
the place's title, else the page's main part, on every platform.

An app with a framework router renders no `.rk-place`: it marks its
page heading with `data-rk-focus-fallback`, or relies on its `h1`. An
element that cannot take focus gets `tabindex="-1"`.

### `prefs`

`prefs.get(name)`, `prefs.set(name, value)`, `prefs.restore()`.

| Name | Values | Default |
|---|---|---|
| `theme` | `system`, `light`, `dark`, `dusk` | `system`; `dusk` shows its light or dark variant as the system says |
| `ground` | `normal`, `black` | `normal`: no system setting asks for black |
| `density` | `auto`, `comfortable`, `compact` | `auto`: compact for a fine pointer with no touch screen |
| `motion` | `system`, `on`, `off` | `system` |
| `contrast` | `system`, `more`, `normal` | `system`: more when the system asks (`prefers-contrast: more`) |
| `transparency` | `system`, `reduce`, `normal` | `system`: reduced when the system asks (`prefers-reduced-transparency: reduce`) |
| `accent` | `product`, or a named accent: `ink`, `teal`, `steel`, `violet`, `plum`, `rose` (for one release the names that left lead on: `mauve` to violet, `pink` and `magenta` to rose) | `product`: the product's own `--rk-accent`, ink when it sets none |

Dusk is a theme of its own, made from a picture; the system's light or
dark setting picks its variant ([colour.md](colour.md#dusk)). The black
ground lays black under the dark theme and dusk's dark variant (and
their contrast colours), for OLED screens; its glass is the ground, so
the app bar does not blur, and a light theme keeps its own ground
([colour.md](colour.md#the-black-ground)). More contrast takes the
contrast colours (every text pair at 7:1, opaque
glass) and frames each status tile in its full colour; reduced
transparency makes glass the ground and takes every blur away
([colour.md](colour.md#more-contrast-less-transparency)). A named
accent holds every accent rule in each theme and contrast set
([colour.md](colour.md#named-accents)); a product that offers its own
names styles `:root[data-accent="NAME"]` itself, and `prefs` writes any
name. A theme, ground, contrast or accent the user picks cross-fades. The default removes the attribute from the root. Values are remembered
in `localStorage` under `rekta-prefs`; pass `{ remember: false }` to
skip that.

### `keys.on(priority, handler)`

One keyboard dispatcher for the whole page. The handler gets the
`keydown` event and returns `true` when it used the key; the event is
then prevented and nothing below sees it. Returns a function that
removes the handler. Composition (IME) events never reach a handler.

The layers, highest first. An app's own layer picks its place among
them; a floating surface of the app's own takes 40. A key nobody wants
passes through.

| Priority | Who | Keys | When |
|---|---|---|---|
| 45 | `tips()` | Escape | A tooltip shows. |
| 40 | floating surfaces | | Rekta's menu, palette and combobox list take their keys on their own element (below), before the dispatcher. |
| 30 | `toaster()` | Escape | Focus is in the toast. |
| 25 | `toaster()` | Ctrl/Cmd+Z | An undo toast is open, focus not in a text field. |
| 20 | `select()`, `virtual()` | Escape | In the selection mode, focus in the list or the app bar. |
| 10 | `places()` | Escape | Away from home, and `escapeIsFree`. |
| 5 | `palette()` | Ctrl/Cmd+K (its `shortcut`) | Always, while it is attached. |
| 4 | `undoStack()` | Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl+Y | Something to undo or redo, focus not in a text field. |

`keys.escapeIsFree(event)` is false while focus is in a text field, a
combobox, listbox, menu or expanded control, or while a modal or popover
is open. Native `<dialog>` and popovers handle their own Escape.

**An app's own key handlers skip what Rekta used.** The dispatcher
listens on `document` and calls `preventDefault()` for every key a layer
takes; component handlers (on the pivot, a menu, a table…) run on their
element, before `document`, and prevent the keys they use too. An app
that routes keys on `document` or `window` therefore starts with
`if (e.defaultPrevented) return;`, or adds its handler as a layer with
`keys.on()`, so one key never acts twice. The reverse holds already:
Rekta ignores an event the app has prevented.

Keys components take on their own element, while focus is in it:

| Component | Keys |
|---|---|
| `menu()`, `contextMenu()` | ↑ ↓ Home End, letters, Escape, Tab (closes); ↑ ↓ on the trigger open it; Shift+F10 and ContextMenu open a context menu |
| `palette()` | ↑ ↓, Enter, Escape (clears, then closes), Tab (stays) |
| `combobox()` | ↑ ↓, Enter, Escape, Tab (closes) |
| `pivot()`, `strip()` | ← → (↑ ↓ on a side pivot), Home End; Tab into the chosen facet when wide |
| `panorama()` | ← → PageUp PageDown, Home End |
| `select()`, `table()` | ↑ ↓ (and ← → in a grid of tiles), Home End, letters, Space/Enter (with Ctrl/Cmd or Shift), Ctrl/Cmd+A; F2 on a row edits its cell; ← → Home on a column's resize handle |
| `virtual()` | ↑ ↓ PageUp PageDown, Home End, letters, Space/Enter, Ctrl/Cmd+A |
| `grid()` | ← → ↑ ↓ (the nearest tile that way), Home End, letters |
| `tree()` | ↑ ↓ ← →, Home End, Enter/Space, `*`, letters |
| `folds()` | → opens, ← closes (Enter and Space are the button's own); a key that would change nothing goes on |

Letters, in each of these: a letter or digit goes to the next entry
whose text starts with it; typed less than `timing.type-ahead` apart
they form a prefix, and the same letter again moves on
([navigation.md](navigation.md#typing-filter-or-jump)). Never in a
text field, and never with Ctrl, Cmd or Alt held. An entry's text is
its `aria-label`, else a table row's `th`, else its text; a tile's
status word is left out.
| `split()` handle | ← → (Shift: four steps), Home End |
| `sortable()` | Space/Enter picks up and puts down, ↑ ↓ move, Escape puts back; Alt+↑ ↓ moves at once |
| `removable()` | Delete or Backspace on an entry (not in a text field, no modifier) removes it; focus moves to the next, and with none left to the control before the list, else to the focus fallback |
| `chat()` | in the list ↑ ↓ Home End (from post to post); in the field Enter sends, Shift+Enter starts a new line; Escape stops an answer that grows, before a sheet around it takes the key |
| `copyable()` | Ctrl/Cmd+C copies the whole block, unless text is selected in it |
| `inPlace()` | Escape, ← (not in a text field, a slider, a tree, a tab list, on an open fold or in a block of code) go back one level; Escape here comes before the sheet's |
| `chart()` | ← → Home End |

### `press(scope)`

Tiles that are links or buttons (`a.rk-tile`, `button.rk-tile`) nudge
back where they are pressed, and so does anything with `data-rk-press`
(selectable rows, with the smaller `row-tilt` and `row-press-scale`).
A press on a control inside it is the control's own. Enter presses any
tile; Space presses button tiles and `data-rk-press` items (Space
scrolls on a link). On touch the press waits
`duration-tap-delay` and cancels on 8 px of movement, so the start of a
scroll never sinks a tile. A click after 4 px of dragging, or with text
selected inside the tile or row, is cancelled: dragging never
activates. Returns `{ destroy }`.

### `turn`

The place change as two primitives that any router can call.

| Member | Does |
|---|---|
| `turn.leave(place, { pressed, back, called, page, carry })` | Sends the parts of `place` in sight away sideways, all at once ([motion.md](motion.md#go)), `pressed` last, out of its press once that has sunk in; then hides `place`. Resolves when it is gone. `called`: a place called up is on either side, so it does not go sideways (by default, whether `place` is called up); `page`: on both sides, so it does. `carry` is a title that does not go with its part: it stands for the next `turn.enter()`. |
| `turn.enter(place, { back, focus, arriving, called, page, carry })` | Shows `place` and brings its parts in, in waves from the other side (with `called` they rise or fade in instead), then focuses `focus`. Its tiles build in unless `arriving` is false (the default for `back`). `carry` is where the title the leave kept lands (the place's `.rk-title` forward, the opening part's title back); the waves start from the middle of its travel. Without it, a kept title goes. |
| `turn.finish()` | Ends a running change in its end state. Call it before any navigation that does not wait: a navigation is never refused. |
| `turn.running` | Whether a change runs. |

With a framework router: `await turn.leave(oldEl, { pressed })`, render
the new route, then `await turn.enter(newEl, { focus: heading })`. To
carry the opened part's title, pass `carry: pressed.querySelector('[data-rk-carry]')`
to the leave and `carry: newEl.querySelector('.rk-title')` to the enter;
`places()` does it by itself, both ways.

A place that is called up and left again many times an hour (a launcher, a
start screen) carries `data-rk-called`: a change to or from it does not go
sideways ([motion.md](motion.md#a-place-called-up)). The place called up
leaves all at once, downwards, and comes in waves from below; the other
place fades where it stands. Between two places called up both go
sideways, as between any two. `places()` and a pivot that picks the place
see the attribute on either side; `called` defaults to whether `place` has
it, so a router of its own passes `called: true` to both calls when the
other side is the called place, and `page: true` as well when both are.

A wave is a section of the place: a `<section>`, or what follows a
heading (`.rk-group`, `h2`) up to the next. Content before the first
heading (tiles, rows, a table, a form, value pairs, folds, a block of
code) is a section of its own. A `.rk-search`, `role="search"` or a pivot
that is not the title, outside the sections, comes with the third wave; in
a stacked place (narrower than `breakpoint.sideways-scroll-min`, or a
viewport no taller than `breakpoint.short-height`) the search field comes
with the title.

Sent away while it comes, or called back while it leaves, a place goes on
from where its parts stand: `turn.finish()` keeps that for a `leave()` or
`enter()` of the same place that follows before the next frame.
`places()` and the pivot do it by themselves, and the place that was to
come in between never shows.

A place whose parts came in is marked `data-rk-arriving="turned"`: its
tiles do not build in again. While parts are on their way, `place` clips
sideways (`overflow-x: clip`), so they give nothing to scroll to.

### `places({ mode, base, home, title, onChange })`

A small router for places mounted in the page as
`<main class="rk-place" data-rk-place="name" data-rk-parent="parent" hidden>`.

- Every place has an address: `#name` (`mode: 'hash'`, the default) or
  `base/name` (`mode: 'path'`, which needs the server to serve the page
  for every place path).
- A plain primary click on a link to a place goes to it and pushes one
  history entry. Ctrl/Cmd/Shift/Alt and middle clicks are the
  browser's, so "open in new tab" works.
- Back is `history.back()`, goes the other way round, restores every
  scroll offset in the place and returns focus to the link that opened
  it. The browser's back and forward, the system back gesture and the
  mouse back button go through the same path.
- Elements with `data-rk-back` go back: the app bar's
  `.rk-ab-back[data-rk-back]` (hidden at the top) and each place's
  `.rk-crumb`. A crumb is a link to the parent's address: it goes back
  when the parent is the place below, otherwise forward to the parent.
- Escape goes back when nothing nearer wants it.
- A cold entry (a deep link, a reload) below the top puts the parent
  place underneath, so back stays in the app.
- `document.title` becomes `Place title · title`.

- A place can show one item at a time, addressed as `#name/item`.
  `onItem(place, fn, { push })` hears it: `fn(item | null, { back, initial })`
  runs whenever that place's item changes and may return a name for the
  window title; `push()` says whether choosing an item is a history step
  of its own (a split in the compact class). `open(item)` shows an item
  of the current place; a link to `#name/item` does the same.

- Search and filters are parameters of the address (`#name?q=web`).
  `setParams(params)` replaces them (never pushing); `params` reads
  them; the `onItem` watcher gets them as `params` on arrival and back.

- `guard(fn)`: `fn()` may hold any change of place (a link, back,
  Escape, the browser's back or forward). It returns `true` at once when
  it has nothing to ask, else `false` or a promise of the answer; on the
  browser's own step the router takes it back, asks, and replays it.

Returns `{ current, item, params, below, navigate(name, { replace, pressed }), open(item, { replace }), setParams(params), back(name?), guard(fn), onItem, urlOf(name, item, params), destroy }`.

### `panorama(el, { pivot })`

`el` is a `.rk-panorama` of `.rk-sec` sections; `pivot` is an optional
`.rk-pivot` of `#section` links. The panorama takes focus (`tabindex="0"`)
so the keys can scroll it, which makes it a landmark: `panorama()` gives
it `role="region"` when it has no role, and the page must give it a name,
`aria-label` or `aria-labelledby` (the place's title). Without one a
screen reader announces a nameless group, and `panorama()` warns in the
console.

```html
<div class="rk-panorama" aria-labelledby="home-title"> … </div>
```

Sideways:

- One wheel gesture (events less than `duration-wheel-latch` apart)
  latches to one scroller: to the section under the pointer if it can
  still scroll that way (the rest of it then stays at that section's
  end: the section holds its scroll chain while the gesture lasts, and
  nothing cancels the wheel),
  otherwise to the panorama, which then stays sideways even as the
  pointer crosses sections. Horizontal input and Shift+wheel stay
  native; at either end the wheel falls through; Ctrl+wheel zooms.
- With focus on the panorama: ← → PageUp PageDown jump a section, Home
  and End go to the ends.
- The pivot follows the scroll. The chosen section is the last one
  whose leading edge lies within a third of the width from the window's
  edge; at the start it is the first, at the end the last, however
  narrow the sections are. A pivot link aligns its section flush left
  (or as far as the panorama scrolls) and moves focus to the section's
  heading. A jump, by a pivot link or a key (← →, Page Up, Page Down,
  Home, End), marks its target at once and keeps it marked for the
  whole glide; a scroll of the user's own (a wheel, a touch, a key the
  panorama does not take) ends that.
- When everything fits, nothing scrolls (`data-rk-fit`). Otherwise the
  window never ends flush on a section edge: `panorama()` changes the
  gap between the sections a little, as it measures them, so at least
  `space-xl` of the next one shows ([layout.md](layout.md#panorama)).
- When the window-size class or that gap changes, the current section
  stays current. At the very top of the page the current section is the
  first, and the page stays at the top.
- A section of the panorama that overflows grows by its scrollbar's
  gutter, so its content keeps its width and its tile columns
  ([layout.md](layout.md#panorama)); `panorama()` measures the gutter
  and writes it as a private property. The facets that `pivot()` shows
  side by side grow the same way (below).

Compact, the sections stack; a pivot that is a direct child of the
place sticks under the banner and publishes `--rk-pivot-h`. When no
section reaches out of the window, what stands above the panorama
included, the pivot steps aside
(`data-rk-whole`), unless it is the place's title (`rk-pivot--nav`).

Returns `{ goTo(sectionOrId, { focus, instant }), current, destroy }`.

### `pivot(el, { onSelect, turn, gone })`

`el` is a `.rk-pivot[role=tablist]` of `[role=tab]` buttons with
`aria-controls`. A click or ← → Home End selects a facet; the strip
glides by the facet's place in the order (the ones before it stay in
reach) and the panel slides in from its side. Facets add nothing to
history.

- **`hidden` on the panels** is `pivot()`'s: it sets it from the start
  (every panel but the chosen one) and on every change. A framework may
  bind `hidden` to the facet it holds, as long as that follows
  `onSelect`; wide (below), `pivot()` leaves `hidden` as it is and shows
  every panel with `data-rk-reveal`, so such a binding stays right in
  both modes.
- **`onSelect(index, tab)`** is called for the user's choice (a click,
  the keys, a scroll in wide mode) and for `select(index)`;
  `select(index, { silent: true })` changes the facet without it, for an
  app that sets the facet from its own state.
- **By name.** `select()` takes an index or a name: the tab's `id`, its
  `data-facet` or its panel's `id` (`select('questions')`), so an app
  that holds its facet by name never maps it to an index that shifts.
  `chosen` reads it back (`data-facet`, else `id`, else the index).
- **Facets that come and go** (an open question, errors, a draft): add
  or remove the tab (and its panel) and `pivot()` notices on its own,
  as `sync()` does by hand. A new tab takes no tab stop of its own and
  its panel is hidden (or revealed, wide); when the chosen facet goes,
  its neighbour is chosen (the one now in its place, else the last) and
  `onSelect` hears it, unless `gone: 'silent'`. The strip always keeps
  exactly one tab stop and one chosen tab.
- **Measuring.** The titles are measured when the strip resizes, when
  fonts load and when a title's words change (a count going from 2 to
  12); `layout()` measures again by hand.
- **A pivot that picks the place** (`.rk-pivot--nav`) goes to the place
  with the motion `places()` registers, or the one passed as `turn`
  (`pivot(el, { turn: Rekta.turn })`); without either it slides like a
  facet pivot. A facet pivot never refers to it, so a bundle that
  only uses facets leaves it out (about 2 KB gzip).

Wide: when the panels share a parent at least `--rk-pivot-wide` wide
(`size.pivot-wide`, 1300px; 0 never; any length, `calc()` included),
every facet shows, side by side as panorama sections sized in tile
units, and both the pivot and that parent get `data-rk-wide`. While a
facet reaches out of the row the strip stays visible as a jump list: a title (a click, or ← → Home End with
focus staying on the strip) glides its facet to the leading edge over
`duration-part`, Tab moves focus into the facet chosen, and the
title follows the facet at the leading edge as the user scrolls. When
every facet shows whole the strip steps aside (`data-rk-whole` on it)
and the row takes focus in its place: ← → Home End there go from facet
to facet. A role, a name or a `tabindex` the page gave the row stands, and
the row gets its own tab stop back with the strip. Give every facet its
title as a heading of its own.
A facet that overflows grows by its scrollbar's gutter, as a section
of `panorama()` does, so its content and tile columns keep their
width; `pivot()` measures the gutter per facet, with the same
measurement. An overlay bar has no gutter and nothing grows.
Narrower, it is one facet at a time again, the one last chosen
(`data-rk-narrow` on the parent). A pivot that picks the place never
goes wide. The threshold is the product's to pick, per pivot if need
be: `style="--rk-pivot-wide: 1100px"`.

**The first paint** (server rendering, before the script) decides
"wide" from the same width as `pivot()`. Put `.rk-facets` around the
panels' common parent: `rekta.css` makes it a container
(`container: rk-facets / inline-size`), and `pivot()` then measures
that container's content width instead of the parent's. The server
renders the chosen panel and leaves the others `hidden` with
`data-rk-reveal`; from `size.pivot-wide` up the container query lays
the row out wide and shows them, narrower they stay hidden. Once
`pivot()` has decided (`data-rk-wide` or `data-rk-narrow` on the
parent) these rules step back. A pivot in a narrow pane is narrow from
the first paint, whatever the window's width.

```html
<div class="rk-pivot" role="tablist">…</div>
<div class="rk-facets">
  <div>
    <section role="tabpanel" id="p-all">…</section>
    <section role="tabpanel" id="p-runs" hidden data-rk-reveal>…</section>
  </div>
</div>
```

`.rk-facets` is a wrapper, not the parent itself, because a container
query styles what is inside its container, never the container: the
parent is the row it lays out. A container query cannot read
`--rk-pivot-wide` either, so `dist/rekta.css` carries the token's value
(1300px), written there by `build.mjs`. A product that changes
`--rk-pivot-wide` (or a pivot that sets its own) names its container
itself and repeats its value in one query, with the three rules of
`@container rk-facets` from `dist/rekta.css`:

```css
.rk-facets { container-name: product-facets; }   /* rekta.css's own 1300px query steps back */
@container product-facets (min-width: 1100px) {
  /* the three rules of @container rk-facets in dist/rekta.css */
}
```

`node scripts/build.mjs --check-product product.css` warns when a
product sets `--rk-pivot-wide` and no container query repeats its value.
With `0` (never wide), leave `.rk-facets` out.

Wide below a title block (a record, a profile), the row is a stage: at
most as tall as the window under the sticky chrome (`--rk-stage-top`,
the page's sticky header and strip; the top edge's and the banner's
height without it) and
above the app bar, and each facet scrolls within itself. While the row
is not yet whole in view, a vertical wheel over it scrolls the window
and stops where the row meets the sticky chrome; from there the facets
take the wheel (`docs/layout.md`).

Returns `{ select(indexOrName, { focus, silent }), sync(), chosen, wide, layout, destroy }`.

### `scrollState(root)`

Every scrolled box of a place as plain data, for a router that is not
`places()` (SvelteKit, Next): `root` itself, a panorama and its
sections, a wide facet row and its facets, a split's panes, anything
marked `data-rk-scroll`, and the window. Boxes are known by their `id`
or `data-rk-scroll` value, else by their order. Returns
`{ capture(), restore(state), destroy }`; `capture()` gives
`{ y, at: { key: [left, top] } }`, which fits in `history.state` or a
framework's snapshot. `restore(state)` sets every offset it can at
once; one it cannot set yet (its box is not there, or still too short
or narrow, because the data renders after the navigation) waits and is
set as the boxes appear and grow. It gives up as soon as the user
scrolls (the wheel, a touch, a press, a scrolling key, or a scroll it
did not cause), after `timing.restore` (5s), or on `cancel()` or
`destroy()`. It returns `{ pending, cancel() }`: `pending` is true while
it still waits. `places()` uses it for its own back. A recipe is in
[navigation.md](navigation.md#back-with-a-router-of-your-own).

### `strip(el)`

A strip of links whose current one a router marks with `aria-current`,
such as a framework router's place strip (`nav.rk-pivot.rk-pivot--nav`
of `<a>`): it measures the titles as `pivot()` does (even gaps, the
inactive titles at `typography.scale.pivot`), plays the size change when
the mark moves and glides the strip when it does not fit. It routes
nothing and switches no panels. `places()` calls it for its own place
strips of links. Use it as
a framework action: `strip(node)` on mount, `.destroy()` on unmount.
Returns `{ layout, destroy }`.

### `arrive(el)`

Builds a place in: `el` (a place, or the root) carries `data-rk-arriving`
for the arrival window, so its tiles rise and its sparklines draw
([motion.md](motion.md)). `places()` and `start()` call it; a framework
router calls it for a place it opened by client navigation, after the
place is in the page.

### `toaster(region)`

`region` is an always-mounted `.rk-toasts` with `role="status"` and
`aria-atomic="false"`, placed after the content whose actions raise
toasts.

`toaster.show(text, { key, undo, from, action, act, status, windowMs, onEnd, title, icon, picture, open, edge })`
shows one toast, replacing the one open. With `undo`, the toast has an
undo button and a window (`windowMs`, or `duration-toast`) that counts
down once a second and holds while it is hovered or has focus. The same
`key` with `undo` updates the open toast and restarts its window; its
`undo`, `onEnd` and `windowMs` are then the new ones. Ctrl/Cmd+Z undoes
while the window is open, except in a text field; Escape inside a toast
dismisses it. When the toast had focus as it goes, focus returns to
`from`, or to the fallback (see `start()`). Undo is a shortcut, never
the only way back. `act: { label, run }` adds a plain action without a
countdown ("reload").

- `status`: `info`, `success`, `warning` or `error` sets `data-status`
  and the toast takes that fill. An `error` toast is `role="alert"`,
  announced at once. Use it for a failure whose control has gone (a
  background save); a failure at a control that is still there is said
  at the control (`docs/states.md`).
- **A notification from another program** ([states.md](states.md#a-notification-from-another-program)):
  `edge: true` makes it enter whole from the window's edge
  (`data-rk-from="edge"`); `title` sets a title in semibold over the
  text, which is then cut after two lines (all of it is read); `icon` (a
  name from the icon set, or an element drawn in the text colour) or
  `picture` (a URL: an avatar, a cover) stands at its start. `open` is
  its default action: the text becomes a button that runs it, and `act`
  stays the one further action. Without `open`, pressing the text of an
  `edge` toast closes it.
- `onEnd(reason)` is called once when the toast goes: `expired` (its
  window ran out), `undone`, `replaced` (another toast took its place),
  `acted` (its `act` ran), `opened` (its text ran `open`) or `dismissed`
  (Escape, `dismiss()`, a notification's text pressed); or
  `merged`, when a `show()` with the same `key` and a new `onEnd` joined
  a second action to this toast: the first action now rides on the
  second, whose `onEnd` reports the toast's end. A same-key `show()`
  without an `onEnd` keeps the previous one, which then stands for both.
- **The window is wall-clock time.** It runs against a deadline, so a
  late timer (a busy page) or a throttled one (a tab in the background)
  never stretches it; back in view, it catches up at once and ends if
  its time has passed.

`toaster.level(word, value, { icon, text, key })` shows a level
indicator, for a value the user changed by a key (volume, brightness,
zoom): a toast without an action (`.rk-toast.rk-toast--level`), an icon
from the set, the word, a meter at `value` (0 to 1) and the figure
(`text`, else the value in per cent in the locale's way). It takes the
open toast's place like any toast. Called again with the same `key`
(the word by default) while it shows, it stays and only its value
glides (`toast.setLevel(value, text)`); it goes `timing.level` after
the last change, held while hovered or focused as any toast
([states.md](states.md#a-level-indicator)).

`show()` returns the toast: `{ key, el, undo(), leave(), setRemaining(ms),
release(), setText(text, { announce }), remaining, held, released }`.

- `remaining` is what is left of its window, in ms; `held` is true
  while hover or focus holds it. `rk:toasthold` (`{ held, remaining }`)
  bubbles from the toast each time that changes, and `data-rk-held`
  is on it meanwhile.
- `setRemaining(ms)` sets what is left from now, e.g. the time the
  server reports for its own undo window; a held toast shows it and
  counts once let go. `setRemaining(0)` ends the toast as `expired`,
  held or not.
- `release()`: holding extends nothing any more. The window runs out
  from here although the pointer or focus rests on the toast; `held`
  turns false (with `rk:toasthold`) and `data-rk-held` goes. A same-key
  update holds again.
- `setText(text)` changes the words and leaves the window alone, without
  an announcement; `{ announce: true }` says the new words once, without
  the window sentence. (`update()` through a same-key `show()` restarts
  the window and says it again.)

**An undo window that protects a server effect.** Give the toast the
server's window (`windowMs`) and complete the action in `onEnd` for
every reason but `undone` and `merged`. The toast holds while the user
rests on it, which the server may allow for a while; when the server
stops extending, call `release()`, and the toast runs out with the
server's window, not after it:

```js
const t = toasts.show('3 messages deleted', {
  undo: () => api.restore(ids), windowMs: res.undoMs,
  onEnd: (why) => { if (why !== 'undone' && why !== 'merged') api.purge(ids); },
});
api.onExtendRefused(ids, (leftMs) => { t.setRemaining(leftMs); t.release(); t.setText('3 messages deleted. Holding no longer extends.'); });
```

An app timer of its own is not needed: `windowMs` alone ends on time.

Returns `{ show, level, open, dismiss(), destroy }`.

### `banner(el, { states, order, appbar, liveWord, toaster, onAction })`

`el` is the `.rk-banner`, mounted once with two live regions
(`[role=alert]`, `[role=status]`) and an optional `.rk-actions` remedy
button. Sideways, the word, the sentence and the action stand in a row
on the tile grid's widths; compact, the word (its time under it) and the
sentence share a line and the action goes under them, about 105px on a
375px phone.

- `states`: `{ name: { word, status, alert, text, action, since, until, on, off, hideable } }`.
  `status` is the fill; `alert: true` only for a halt; `on` and `off`
  are the toast texts for a state that starts or ends while another
  holds the banner; `hideable: true` lets the person hide it (below).
- The time line says when the state started: "since 14:05" (the day
  too, when it started on another day). The start is when `set(name,
  true)` turned it on, or the one given: `set(name, true, { since })`
  with a `Date` (or anything `new Date()` reads). A state the client
  did not see start (it comes from the server after a reload) passes
  the server's time, or `since: false` when nobody knows: then there is
  no time line, rather than a wrong one. `until` (a time, "18:00")
  replaces the start for a state with a known end; `since` is the word
  before it ("until").
- `action` is the remedy's label. `action: { label, href }` makes it a
  link (`a.rk-btn`, with the same classes as the markup's button) that
  navigates (sign in → `/login`) instead of calling `onAction`.
- `order`: most severe first. One banner at a time; the most severe
  state that is on and not hidden holds it.
- `appbar` gets `data-rk-state`; `liveWord` gets the state's word.
- A state that ends is an event: `toaster` reports it once the banner
  has gone.
- The remedy button calls `onAction(name)`, or turns the state off.

- A state that is on keeps its start and is not announced again when
  its sentence changes ("2 runs halted" → "3 runs halted"):
  `set(name, true, { text })` or `update(name, text)` write it in place.
- **Hiding a state the person knows** ([states.md](states.md#a-lasting-state)):
  a state with `hideable: true` gets a quiet icon button, `close` as
  `.rk-btn.rk-btn--icon.rk-btn--quiet.rk-banner-hide`, last in the
  `.rk-actions` row (made when the markup has none), named and tipped
  with the `hide` string. Pressed, the banner leaves as when its state
  ends, `--rk-banner-h` goes to 0, the app bar keeps the state's word and
  `data-rk-state`, and the `[role=status]` region says `bannerHidden`.
  Focus goes back as below, also when another state takes the banner
  and the × goes from under the focus. The state stays on (`is(name)`,
  so it still stops live drawing) and hidden (`hidden(name)`) until it
  ends: `set(name, false)` reports its end as a toast, and the next
  `set(name, true)` shows the banner again. The banner shows the most
  severe state that is on and not hidden; the app bar's word, the most
  severe that is on. A state can be hidden only while the app bar says
  its word: `liveWord` says one, so the × shows only on the most severe
  state that is on, and a lesser state that takes the banner under a
  hidden one gets its × once its word is the app bar's. An `alert`
  state is never hidden, and without `liveWord` no state is.

Returns `{ set(name, on, { from, since, text }), update(name, text), toggle(name), is(name), hidden(name), shown, destroy }`.

### `sheet(dialog, { dirty })`

For `<dialog class="rk-sheet">` opened with `showModal()`, and for a
side panel, `<dialog class="rk-sheet rk-sheet--side">`, which leaves
whole towards its trailing edge over `duration-small` (a sheet takes
`duration-quick`). In a compact window (narrower than 760px or no higher
than 480px) the stylesheet puts a sheet at the bottom edge: it leaves
whole over it, over `duration-small`, and a finger can draw it down
([states.md](states.md#layers)), which counts as a close request with
the answer `cancel`. The script keeps it above the on-screen keyboard
where the browser says how much of the page that covers
(`visualViewport`). A tap on the
shading cancels where `closedby` is not supported. Use
`closedby="closerequest"` on a sheet with unsaved input. The sheet leaves
the way it came before it closes (`data-rk-phase="leaving"`), its
shading fading with it: `close()`, Escape and a `method=dialog` form all
wait for it, and `close` fires after. The answer (`returnValue`) is given
as it starts to leave. From then on the sheet takes no press, key or text,
and the page behind takes presses: meanwhile the dialog is no longer
modal but an open `popover="manual"`, so `:modal` does not match it (a
browser without popovers keeps it modal). So a leaving dialog also fires
`beforetoggle` and `toggle`, as a popover does: do not take them for its
opening or closing. A press in the box where it stood as it began to leave
does nothing, wherever it has moved since; the click that ends that press
does nothing either, even once the sheet has gone. A press beside that
box, Escape or `close()` changes no answer and asks nothing, it only ends
the leaving at once. Focus goes back once it has gone, unless a press has
put it elsewhere. `showModal()` while it leaves calls it back: it turns
round where it stands and stays open, no `close` fires and the answer is
taken back. Taken out of the page as it starts to leave, it has gone:
`close` fires at once.

With `dirty` (a function), a close request while it returns true
(Escape, the shading, a `method=dialog` submit with `value="cancel"`)
asks first, inside the sheet (`.rk-sheet-ask`; the sheet gets
`data-rk-asking` and shows only the question): `discardTitle` with
"keep editing" (primary, focused; focus then returns to the field that
had it) and "discard changes" (the destructive
button, `data-status="error"`). Another close
request while it asks keeps editing. `start()` attaches every sheet, so
call `sheet(dialog, { dirty })` afterwards: it updates the options of the
sheet already attached and returns the same handle. While there is
something to lose, Escape is taken on its `keydown`, so repeated presses
keep asking instead of closing on the third. `showModal()` first
measures the scrollbar into `--rk-scrollbar` on the root. Returns
`{ asking, destroy }`.

### `inPlace(scope)`

Choosing in place ([states.md](states.md#choosing-in-place)). A
control in `scope` with `data-rk-in="ID"` opens the element with that id
(hidden until then) in the place of its group: its closest
`[data-rk-group]`, else its parent. The group gets `hidden`, the list
loses it and slides in, under a back row (`.rk-in-back`: the `chevron-left`
icon and "back · name", the `inBack` string; made when the list has
none), and focus goes to the list's chosen entry or its first control.
The name is the control's `data-rk-in-name`, else the list's
`aria-label`, else the control's text. The back row, Escape and ← go
back one level, with focus on the control that opened it; levels may
nest. A control that is a tile (an opener tile,
[states.md](states.md#opener-tiles)) grows into its level instead: the
group stays where it is, `inert`, under the level (both in one
`.rk-levels`), and the level, placed at the height all the panel's tile levels share (the
tallest one's, at most the place) with its top edge at the tile's (moved up
only as far as the place's foot needs), scales from the tile's box to its own over
`duration-part` on `ease-base`, its fill from the tile's to its own,
its content fading in over the last 45%; back, the tile does the same
from the level's box. A press in the place outside the level goes back and
nothing else, and nothing in the level acts on the second press of a double
click on the tile. Returns `{ depth, back(), reset(), destroy }`.

### `busy(region, work)`

Marks a `.rk-region` `aria-busy` while `work` (a promise, or a function
returning one) runs. The line shows only after `busy-delay` (CSS) and,
once shown, stays at least `busy-min`. Resolves or rejects with the
work. See [states.md](states.md).

### `pending(button, work, { label })`

The button says what it is doing (`label`, its `data-rk-pending-label`,
or its text plus "…") at the same width, refuses more clicks and writes
`data-rk-pending` (the line under it, after `timing.busy-delay`) until
`work` settles; the label comes back and the line starts to fade out in
the same step, with no `busy-min` (states.md, "Pending actions"). Resolves or rejects with the
work.

### `menu(trigger, el, { onSelect, summary, align })`

A menu button. `el` holds `.rk-menu-item` buttons (`role` `menuitem`,
`menuitemcheckbox` or `menuitemradio`), `.rk-menu-sep` and
`.rk-menu-label`; the script makes it a `.rk-float` popover with
`role="menu"`, makes the trigger its invoker (`aria-haspopup`,
`aria-expanded`, `aria-controls`), places it, and runs its keys (see
[states.md](states.md#floating-surfaces)). A choice toggles a checkbox
item or picks a radio item, closes the menu, returns focus to the
trigger and calls `onSelect(item)`; a checkbox item toggles and leaves the
menu open. With `summary` ("status") the trigger says what is ticked
("status: failed, done", or "status: any"): a filter button. `align`
(`'start'` or `'center'`, by default the trigger's `data-rk-align`)
goes to `place()`. Returns
`{ open(index), close(), set(isChecked), destroy }` (`set` ticks
checkbox items from outside, as when a filter comes back from the
address).

A **second level** is a `.rk-menu-level` (`role="menu"`, `hidden`,
an `aria-label` with its name) inside `el`, named by an item with
`aria-haspopup="menu"` and `aria-controls`. → Enter, Space or a click
on the item shows it in place of the list, under a back row the script
adds (`.rk-menu-back`, the level's name), and focuses its first item;
the surface keeps its width and place. ← Escape or the back row go back
one level, focus to the item that opened it; Tab or a click outside
close every level. Levels may nest. An item may start with an icon
(`<svg class="rk-icon">`), after its choice's square
([states.md](states.md#floating-surfaces)).

```html
<div class="rk-float" id="tray">
  <button class="rk-menu-item" role="menuitem" aria-haspopup="menu" aria-controls="tray-net"><svg class="rk-icon" aria-hidden="true"><use href="#rk-i-wireless"/></svg>network</button>
  <div class="rk-menu-level" id="tray-net" role="menu" aria-label="network" hidden>
    <button class="rk-menu-item" role="menuitemradio" aria-checked="true">Home</button>
    <button class="rk-menu-item" role="menuitemradio" aria-checked="false">Office 5G</button>
  </div>
</div>
```

### `select(el, { items, onShow, onChange, appbar })`

Selection by a press on the item itself
([collections.md](collections.md#selection)) on `el`, a list
(`.rk-rows`, a grid of items) or a table body; `items` picks its items
(default: its `li` or `tr` children). A click selects one item and calls `onShow(item)`;
Ctrl/Cmd+click toggles and starts the selection mode, in which every
click toggles; Shift+click takes a range. Keys: ↑ ↓ (← → in a grid),
Home End, Space or Enter as a click, Ctrl/Cmd+A all, Escape (key layer
20) ends the mode. The list is one tab stop (roving `tabindex`); it gets
`role=listbox` (a table `role=grid`) and `aria-multiselectable`, each
item `aria-selected` and `data-rk-press`. Hidden items drop out of the
selection. With `appbar`, the bar gets `data-rk-selecting` in the mode,
its `.rk-ab-count` the count, and its `[data-rk-clear]` button clears.
`onChange(items, { mode })` and `rk:selectionchange` follow every
change. Returns `{ selected(), only(item, { show }), toggle(item), clear(), selectAll(), mode, refresh(), destroy }`
(`refresh` after adding, removing or hiding items).

### `table(el, { onSort, select, onShow, onSelect, appbar, columns, edit })`

`el` is a `.rk-table`. A `.rk-sort` button in a head cell sorts by its
column (ascending, then descending; `aria-sort`), moving the rows with
FLIP; with `onSort({ column, dir, th })` the app sorts instead. With
`select: true`, or when the body has an `.rk-check` cell, its rows are
chosen with `select()` (`onShow`, `onSelect` as its `onChange`,
`appbar`); the `.rk-check` cell holds the checkmark. Cells get
`data-label` from their head for the stacked layout. Returns
`{ selected(), only(row, { show }), clear(), selectAll(), mode, sort(column, dir), hide(i), show(i), hidden(), width(i, px), edit(cell), refresh(), destroy }`
(`refresh` after adding, removing or hiding rows).

With `columns` (`true` or `{ key }`), each head cell gets a `.rk-col-handle`
separator on its trailing edge: dragged or moved with ← → (Shift: four
times) and Home, it sizes its column (the table switches to a fixed
layout); a double click resets it. `hide(i)` and `show(i)` take a column
out and back. Widths and hidden columns are remembered under `key`.

With `edit: { onCommit(row, cell, value, old) }`, cells with
`data-rk-edit` edit in place on a double click or F2 on their row: Enter
or Tab keeps (Tab moves on, Shift+Tab back), Escape puts the old value
back. If `onCommit` returns a promise, the cell waits (`aria-busy`); a
rejection's `message` shows below the cell (`.rk-cell-error`) and the
field stays open. A kept edit fires `rk:edit` (`{ row, cell, value }`).

### `split(el, { key })`

`el` is a `.rk-split` of `.rk-split-list`, `.rk-split-handle` and
`.rk-split-detail`. Sideways, the handle drags `--rk-split-w` (and moves
with ← → Home End, resets on a double click, remembers the width under
`key`). Compact, `show('detail' | 'list', { focus })` goes from one pane
to the other as between places. `reveal(dir)` slides a new item into the
detail sideways. Returns `{ show, reveal, sideways, showing, destroy }`.
Pair it with `places().onItem(place, fn, { push: () => !split.sideways
})`.

### `palette(el, { items, trigger, router, shortcut })`

`el` is a `.rk-palette` holding an input and a list. `items()` returns
entries `{ label, group, keys, keywords, href | run }`; it is called each
time the palette opens, so commands can say what they will do now. The
palette rises from the app bar, filters as you type, moves with ↑ ↓,
runs with Enter (an `href` goes through `router`), and clears, then
closes, with Escape. Ctrl/Cmd+`shortcut` (default K) toggles it from
anywhere; `trigger` (the app bar's "go to") toggles it too. Returns
`{ open(), close(), isOpen, destroy }`.

### `appbar(el, { more })`

Moves the app bar's controls that do not fit into the menu of `more` (a
`.rk-ab.rk-ab-more` button, shown only while needed); writes
`data-rk-overflow` on each moved control, and `aria-expanded` on each
control whose `popovertarget` opens and closes. Returns
`{ layout(), destroy }`.

- **Order.** The lowest `data-rk-priority` moves first; a control
  without one has 0, so it goes before any with a positive number.
  Among equals, the last in the bar goes first.
- **Never moves:** back, the live state, a selection's controls, and a
  control with `data-rk-priority="pinned"` (a primary command such as
  search or "go to"). Pinned controls take the bar's room for good.
  Measured at 320px with words of about six letters: beside back, the
  live state and "more", one pinned control fits; two fit only where
  back is hidden (a top-level place). While the places hold the bar
  they come first, and pinned controls move into "more" with the rest.
- **The menu** repeats each moved control's words: its `aria-label`, or
  its text without `aria-hidden` parts and `.rk-key` hints. A key hint
  shows apart, at the item's end, as in the palette (`.rk-menu-key`,
  from the control's `aria-keyshortcuts`, written as for a tooltip, or
  its `.rk-key`), and the item
  carries the same `aria-keyshortcuts`. A control that cannot act
  (`aria-disabled`, or `disabled`) is a disabled item, its label naming
  the reason `disable()` gave: "print (needs a printer)" (the
  `cannotAct` string).
- **Places.** While `.rk-ab-places` shows (compact), every command is
  in "more", and `data-rk-places` is on the bar and the
  root (`docs/navigation.md`).
- **Two sides.** A control in the middle of the bar (a clock), marked
  `data-rk-align="center"`, stands at the bar's centre (the unit it forms
  with the running things before it does, below) and never moves into
  "more".
  The controls before it in the bar are the leading side, those after
  it the trailing side; each side has half the bar less half the unit
  (the centred control and the running things before it, with their
  gap). A side that does not fit gives its own controls
  away, by the order above; "more", last in the bar, ends the trailing
  side. `.rk-ab-mid` cuts before the centred control (pinned, up to half
  the bar) and is gone only while the leading side has given controls
  away; `data-rk-full` (`start`, `end`) names the sides that have.
- **Running things** (`.rk-ab.rk-ab-run`, `aria-current="true"` on the
  one in front) move into "more" before any command, whatever its
  priority: the latest started first, the one in front last. In a bar
  marked `data-rk-runs="recent"` the page shows at most three, in their
  order of use, so the one used longest ago goes first; a `.rk-ab-mid`
  comes before the first of them.
- **One unit.** The `.rk-ab-run` controls before a centred control and
  that control are one unit, and the unit stands at the bar's centre:
  the centred control moves by half the group's width (and its gap to
  the centred control) towards the trailing side. `--_rk-shift` carries
  it, written on the bar and read by the centred control and by each
  running thing, so they move alike; each side has half the bar less
  half the unit. The state words and the middle line stand before the
  unit; the state words never move into "more", and the middle line
  cuts before the unit and goes once something has given way. The
  running things give way before the leading side's commands, and when
  the unit leaves the trailing side less room than "more". The unit
  moves with the [glide of a re-flow](motion.md#glide) (`motion.duration.part`
  · `motion.easing.base`, a Web Animation on `translate` with the id
  `rk-unit`) when its place changes by an arrival, a departure or a move
  into "more" that `appbar()`'s own observers see; at once under reduced
  motion and when the bar's own width changed. Inside `reflow()`,
  `layout()` adds no glide of its own: `reflow()` glides the bar's
  controls. A change the bar sees only through its observers (a width
  that changes by itself) glides from the frame that shows it. Insert a
  new running thing inside `reflow()` together with a `layout()` call and
  keep it unseen until the re-flow has ended, as the showcase does: a
  button faded in at once with `enter()`, or one `presence()` shows (it
  does not wait for the unit's glide), lies over the gliding clock. `layout()` called by hand
  outside `reflow()` moves the unit at once. Mirrored in a
  right-to-left bar; DOM order, so tab and reading order, stays logical.
- **Order of the leading side.** Next to a centred control, `appbar()`
  puts the `.rk-ab-status`, `.rk-ab-mid` and `.rk-ab-run` before it in
  that order (stable), whatever order they were written in, and again
  when parts are added. It moves them in the DOM, so tab order follows;
  a framework that renders these nodes should expect them to move, and
  code listening for `focusout` sees none where the browser has
  `Element.moveBefore()` (otherwise blur, focusout, focus and focusin
  fire once, and the part is focused again). Parts already in order are
  not touched.
- **Stepping aside.** A centred control marked `data-rk-give="aside"`
  lends the leading side the room the trailing side leaves free, with
  "more" counted (a pinned `.rk-ab-mid` keeps its words with it), and leaves the centre towards the trailing side by as
  much as the leading side then needs (the unit with it, running things
  included); only what still does not fit
  moves into "more". To show it gliding, call `layout()` inside
  `reflow()` around the change that sets it off.
- **It lays itself out again** when the bar's width changes, when its
  children change (places a framework renders later), when a child
  grows or shrinks on its own (the live word a banner writes, a pinned
  `.rk-ab-mid`), and once the web fonts have arrived; sizes its own
  layout causes do not set it off again. `layout()` does it by hand.

### `indicate(control, content)`

A short indicator (a volume or a brightness being set) stands in place
of an app-bar control: as with a live tile's new status, what the
control says peeks out and `content` (an element: an icon, a word, a
meter) comes in. A call while it stands changes it in place;
`timing.level` (1.5s) after the last call the control's own words come
back. Its own children are `hidden` meanwhile and `data-rk-indicating`
is on it. The words to hear go through a live region
(`.rk-status-region`), not through the control.

```js
const level = Object.assign(document.createElement('span'), { className: 'rk-meter' });
onVolume((v) => { level.style.setProperty('--rk-v', v); Rekta.indicate(clock, level); status.textContent = `volume ${Math.round(v * 100)}%`; });
```

### `form(el, { validators, onSubmit, submit })`

Checks late and corrects early (see [forms.md](forms.md)). `validators`
maps a control's id to `fn(value, control)` returning a cause-and-remedy
sentence or nothing. Errors go to the field (`data-status="error"`,
`aria-invalid`, the hint) and, on sending, into a `.rk-errors` summary
that takes focus. Without errors, `onSubmit(values)` runs while the
submit button is pending; it may reject with `{ fields: { id: message } }`
or `{ message }`. Returns `{ check(), setErrors(map, message), clear(), errors, destroy }`.

### `guard(el, { router, what })`

While the form differs from how it was loaded (or last `clean()`ed),
leaving its place asks "Leave without saving?" through `router.guard`,
and closing the window asks the browser's question. Discarding restores
the form. Returns `{ dirty, changed(), clean(), restore(), destroy }`.

### `confirm({ title, text, kicker, ok, cancel, safe })`

A short question in a sheet; resolves `true` for `ok`. The safe answer
(`safe: 'cancel'` for an action that cannot be undone) is the primary
button and takes focus. With `safe: 'cancel'`, `ok` is the destructive
button (`data-status="error"`: the error square before its word,
[forms.md](forms.md#dialog-levels)), as the button that opened the sheet
should be. Escape and the shading answer cancel.

### `question({ who, what, text, picture, secret, people, allow, deny, check })`

A question of the system itself, grown out of the middle of the page's
app bar ([shell.md](shell.md#a-question-of-the-system)); resolves `true`
when allowed, `false` when denied. `who`, `what` and `text` are set as
plain text; `picture` is the address of the asking program's picture
icon. `secret` is the field's label (when left out "your password", or
whose it is where several may answer), `people` (`{ value, label }`) who may
answer when there are several, the first one chosen; `allow` and `deny`
are the buttons' words.

`check(secret, person)` gets what was typed and says what is wrong in a
sentence, or nothing when the answer is taken; it may be async, and the
button runs until it answers. One that throws shows `questionFailed`. An
answer that comes after the person denied counts for nothing. Without
`check` there is no field, and "deny" has the focus.

A press or a key answers only if it began once the question was wholly
here ([shell.md](shell.md#a-question-of-the-system)), and a key held down
answers once. A dialog the page takes out of the document counts as
denied.

Questions asked while one stands wait and follow it in its place. Keys,
text, clicks and the submit inside one stop at the dialog, so a listener
further up does not hear them, and the field is emptied at every end.
That keeps the page's shortcuts quiet; it is no wall: a script of the
page that listens in the capture phase or reads the field still can.

### `disable(control, reason)`

The control cannot act now and says why in a `.rk-hint` beside it
(`aria-describedby`); on an app-bar control (`.rk-ab`) the reason is its
tooltip (`data-rk-tip`, the one it had comes back when it is enabled)
and a hidden `.rk-why` describes it. It stays focusable (`aria-disabled`) and clicks do
nothing. `disable(control, null)` enables it again.

### `combobox(input, { options, source, onSelect, free })`

`input` is a `.rk-input` inside a `.rk-combo` (optionally with a
`.rk-combo-btn` chevron). `options` is a list of strings or
`{ label, value, group, hint, keywords }` (or a function returning one);
`source(q)` instead returns a promise of them, for a remote list. Typing
filters (every word must start a word of the label or its keywords);
the list floats below like a menu (`role=listbox`, `aria-activedescendant`).
↓ or Alt+↓ opens, ↑ ↓ move, Enter chooses, Escape closes, then clears.
Without `free`, leaving the field with text that is not a choice puts
the last choice back. `onSelect(option | null)` follows a choice; the
input gets `data-value`. Returns `{ open, close, value, set(value), destroy }`.

### `stepper(el)`

`el` is a `.rk-stepper`: a button with `data-rk-step="-1"`, an
`input[type=number]`, a button with `data-rk-step="1"`. A press steps
once (firing `input` and `change`); held, it repeats after 400ms every
80ms. A button at the limit gets `aria-disabled`; while the field is
disabled (or `aria-disabled`) neither steps. The buttons are out of
the tab order: ↑ ↓ in the field do the same. `start()` attaches it.

### `drop(el, { onFiles, accept })`

`el` is a `.rk-drop` label around an `input[type=file]`. Files dropped on
it or chosen with the input go to `onFiles(accepted, refused)` (`accept`
as in the input's attribute). While files are dragged over it, it gets
`data-rk-over`. While its input is disabled (or `aria-disabled`) it takes
no files. While it is mounted, files dropped elsewhere on the page are
not opened by the browser. Returns `{ destroy }`.

### `tips()`

Started by `start()`. Any element with `data-rk-tip="text"` gets an ink
tooltip (`.rk-tip`, `role=tooltip`) after a rest of `timing.tip-delay`
under a mouse or pen, at once on keyboard focus or after another tip; on
touch only a tap on a control with `aria-disabled="true"` shows its tip
(the reason it cannot act); its `aria-keyshortcuts` adds the keys, written as
[navigation.md](navigation.md#writing-a-key) says (the platform's form:
"Ctrl+Shift+Z", ⇧⌘Z on Apple; Meta outside Apple is `keyMeta`). `data-rk-tip="overflow"`
shows the element's own text, only while its box cuts it off. Escape
(key layer 45), a press, scrolling or leaving hide it. While shown, it
describes its control (`aria-describedby`) unless it repeats its name or
a description the control already has.

### `contextMenu(scope, el, { target, onOpen, onSelect })`

`el` is a `.rk-float` of `.rk-menu-item`s, as for `menu()`. A right click,
a long press on touch (`timing.long-press`), or Shift+F10 / the
context-menu key on a focused `target` (a selector, inside `scope`)
opens it at the pointer or below the target, turned to stay on screen.
`onOpen(target, event)` prepares it (return `false` to leave the
browser's menu); `onSelect(item, target)` acts. Keys as in a menu;
Escape or a choice returns focus to the target; a press outside,
scrolling or resizing closes it. Returns `{ open(target), close, target, destroy }`.

### `grid(el)`

`el` is a `.rk-tiles` holding tiles that open (`a.rk-tile`,
`button.rk-tile`). It becomes one tab stop (a roving `tabindex`: the
tile last focused, the first to begin with) and gets `data-rk-grid`.
← → ↑ ↓ move to the nearest tile that way among every grid of the
panorama it is in (or of `el` alone): a tile wholly that way that
shares the row (column) comes before one that does not (which counts
only while it lies more that way than across, within 45°), then the
nearest, then on a tie the one sharing more of it; at the edge focus
stays. Home End go to `el`'s first and last tile; letters jump (a
tile's `aria-label`, else its words without `.rk-tile-word`). It follows
tiles a framework adds or removes. `start()` attaches it to the grids
in the page; a grid rendered later calls it. Returns `{ refresh, destroy }`.

### `tree(el, { onShow, onToggle })`

`el` is a `ul.rk-tree` of `li`s, each its row first, then a `ul` of
children (`aria-expanded` on an `li` sets it open). The script adds the
roles, levels, a `.rk-tree-row` and a `.rk-tree-twisty` (the chevron), and
a roving tab stop. A click selects and calls `onShow(li)`; the chevron or
a double click opens and closes (`onToggle(li, open)`). Keys: ↑ ↓, → ←,
Home End, Enter Space, `*`, letters (a prefix within `timing.type-ahead`). Returns `{ expand(li, open), expandAll(open), select(li, show), selected(), refresh(), destroy }`.

### `folds(scope)`

Rows and headings that open what they hold right below them
([collections.md](collections.md#opening-in-place)): each a
`button.rk-fold` with `aria-expanded` and an `aria-controls` that names
the part, `hidden` while closed. The page writes both to agree, so the
first paint is right. One listener serves `scope`, so rows rendered later
need no call; `start()` attaches it to the page. Call it yourself for
`set()`, or for a scope outside `start()`'s root: a press is answered once
however many listen. A row disabled with its reason (`aria-disabled`)
answers no press and no key. A page that fills a part
when it opens listens to the button's `click`. An open fold is no open
layer: Escape on it still goes back. Returns `{ set(head, open), destroy }`;
`set()` closing a part that holds the focus gives it to the head.

### `steps(el, { at })`

`el` is a `.rk-steps` around an `ol`, one `li` per step
([navigation.md](navigation.md#the-steps-of-a-flow)). `at` is the step at
hand, from 0; the number of steps says that all are done. It puts a
`.rk-steps-tick` (an image named `stepDone`) into each step behind and
`aria-current="step"` on the one at hand, and adds a `.rk-steps-short`
with the two lines that show, under `data-rk-short`, while the words do
not fit on one line. Each step's content stands in a `.rk-steps-word`.
`go(to)` moves on or back, never past either end: the words glide, then a
new check fades in; a check that goes fades first. The step itself and
the focus are the page's. Returns `{ at, go(to), destroy }`; `destroy()`
leaves the plain list.

### `sortable(list, { items, handle, onMove })`

Items (`:scope > li` by default) move by their grip (`.rk-grip`, a button):
dragged, the item gets `data-rk-dragging` and the list
`data-rk-sorting`; the others make room and everything settles with FLIP.
Keys on the grip: Space or Enter picks up (`data-rk-grabbed`,
`aria-pressed`), ↑ ↓ move, Space or Enter puts down, Escape puts back;
Alt+↑ ↓ moves at once. A live region after the list says each move.
`onMove(from, to, item)` follows a move. Returns `{ move(item, to), refresh(), destroy }`.

### `removable(list, { items, onRemove })`

Entries (`:scope > li, :scope > tr` by default) a person may remove,
each removal reversible ([collections.md](collections.md#removing-entries)).
`onRemove(item, { left })` removes it and offers undo in a toast; three
ways call it:

- a button marked `data-rk-remove` inside the entry;
- Delete or Backspace on the entry focus is in (not in a text field),
  after which focus moves to the next entry, or the one before at the end;
  when none is left, to the tab stop Shift+Tab reaches from the list (a
  pivot's chosen tab, a radio group's checked radio, a collection at its
  one stop; a stop that cannot take focus is passed over), else to the
  focus fallback (see above); a list in a sheet looks only inside the
  sheet and falls back to its title, as a sheet holds focus;
- a drag towards the trailing edge: the entry follows the pointer, and
  let go past half its width, or thrown that way
  ([motion.md](motion.md#a-finger-on-a-surface)), it leaves, with a fade
  over `duration-quick`; `left` is then true, and the entry, already out
  of sight, is removed at once (no `leave()` of its own). Let go before,
  it glides back. The drag starts only sideways, never on a control in
  the entry, and on touch never within `space-l` of the window's edges;
  the click that ends it is cancelled.

The same holds when the button or a drag removes the entry that has
focus. `focusBefore()` does the same for a control that empties the
list and hides with it (a "dismiss all" button): call it when the
control has focus and goes.

The list gets `data-rk-removable`. Returns `{ remove(item), focusBefore(), destroy }`.

### `focusAfterRemoval(list, item, remove, { items })`

The focus step of `removable()` alone, for entries that go only after a
question. Calls `remove()`, which takes `item` out of `list` at once,
and, when the focus was in it, moves the focus as above. Call it once the
answer is there and, where a server deletes, once it has agreed:

```js
if (await Rekta.confirm({ title: 'Delete the key "laptop"?', ok: 'delete the key', cancel: 'keep it', safe: 'cancel' })) {
  Rekta.focusAfterRemoval(list, row, () => row.remove());
}
```

### `copyable(el, { toaster, text })`

`el` is a `.rk-statement` of values to copy
([typography.md](typography.md#a-block-to-copy)). It gets a
`.rk-hint` at its end with `copyHint` ("Ctrl+C copies", ⌘C on Apple),
`tabindex="0"`, `role="group"` and, unless it has a name, its own text as
its name (`aria-labelledby` on itself), so it is read as it stands. Its
lines get `data-rk-tip="overflow"`, and `data-rk-copyable` keeps each to
one line. Ctrl/Cmd+C on it, with no text selected in it, writes the
lines to the clipboard (`text`, a string or a function returning one;
else the text of each line it shows, one per line, the hint left out)
and shows `copied` in `toaster`. When the clipboard refuses (no secure
context, no permission), the hint says `notCopied` with
`data-status="error"` for `timing.toast`, and a live region after the
block (`.rk-sr`, `role="status"`) says it once; then the hint comes
back. Returns `{ destroy }`, which takes the hint, the live region, the
tips and the attribute away.

On a `.rk-code` (a block of code,
[typography.md](typography.md#a-block-of-code)) the `pre` is the focus
stop, a group named by the kicker, and a `.rk-code-copy` button before it
copies the block: the `pre`'s text (or `text`) without its last line end.
Pressed, the button says `copied` for `timing.level`
(`data-rk-copied`), and the live region says it once; Ctrl/Cmd+C shows
the toast, or, without a `toaster`, the button's word. The hint is empty
until the clipboard refuses. `destroy()` takes the button away too.

### `virtual(el, { count, render, text, onShow, onChange, appbar, label })`

`el` is a `.rk-virtual` with a bounded height. Only the rows in view and
six either side exist (`.rk-virtual-row`, placed by `top`, the density's
control height); `render(i, row)` fills one. It is a listbox with one tab
stop (`aria-activedescendant`, `aria-posinset`, `aria-setsize`) chosen
like `select()`, on indices: `onShow(i)`, `onChange(indices, { mode })`,
`rk:selectionchange` with `{ count, mode, indices }`, the app bar's mode.
Letters jump by `text(i)`, an item's words; without it, by the text
`render()` writes into a row that is not shown (once per item, until
`refresh()`). Returns `{ refresh(count), scrollTo(i), selected(), only(i), clear(), mode, count, destroy }`.

### `undoStack({ toaster, limit })`

`do({ label, run, undo, redo, by })` runs an action and remembers it (up to
`limit`, 50); with `toaster`, its toast offers undo. `by` is the name of
the program that took the step, left out for the person's own; its
`label` is a sentence with the program as the subject ("Writing aid
changed the title"), and the undo's toast keeps it as written
([live.md](live.md#steps-a-program-took)). `undo()` and `redo()`
step back and forth; an undo's toast offers redo. Ctrl/Cmd+Z and
Ctrl/Cmd+Shift+Z (Ctrl+Y off Apple) work outside text fields (key layer
4, below an open toast's own). `entries()` lists `{ label, by, at, done }`
for a history view. `rk:historychange` on `document` after each change.
Returns `{ do, undo, redo, canUndo, canRedo, entries(), clear(), destroy }`.

### `live(region, { stale, age, hold })`

The live contract for a region (see [live.md](live.md)). `update(apply, key)`
applies a change, or queues it while the region is held (the same `key`
replaces a waiting one); `beat()` is a heartbeat without a change;
`offline(true | false)`. The region gets `data-rk-live` (`fresh`, `stale`
after `stale` ms or `timing.stale`, `offline`) and `data-rk-held` while
the pointer rests on it or focus is in it; `age` (`.rk-age` inside it by
default) says how fresh it is, every second; a quiet `.rk-live-more`
button after it shows and applies waiting updates. Returns `{ update, beat, offline, flush(), state, held, waiting, destroy }`.

### `chat(el, { onSend, onStop, me })`

A conversation as rows ([live.md](live.md#a-conversation)). `el` holds
the list and the line to write in; give it a height, the list takes what
the line leaves:

```html
<div class="rk-chat">
  <div class="rk-chat-log" aria-label="conversation"></div>
  <form class="rk-chat-line"><textarea class="rk-input" rows="1" aria-label="message"></textarea><button class="rk-btn rk-btn--primary">send</button></form>
</div>
```

Posts already in the list are `.rk-post`. `add({ by, text, time })` adds
one (a line break starts a paragraph) and returns it; `begin({ by })`
starts an answer that grows and returns `{ post, write(text), end(note) }`:
`write` appends words, `end` finishes it, with a `note` as its last line
where something is missing. What the person sends is added by the script
under `me` (default the string `you`) and then given to `onSend(text)`.
"Stop" and Escape end the answer with the string `stopped` and call
`onStop()`; what is written to it afterwards is ignored, so a product
may stop its source in its own time. For `timing.second-press` after the
word on the button has turned, a press on it does nothing. The script sets `role="log"` with
`aria-live="off"` on the list and speaks through a `role="status"` of
its own, posts added together in one go. Text is set as text, never as markup. Returns
`{ add, begin, following, destroy }`.

### `chart(el, { type, labels, series, unit, min, max, height, summary, table })`

A line (`type: 'line'`) or bar (`'bars'`) chart drawn as SVG at `el`'s
width, redrawn when it changes. `series` is `[{ label, values, code }]`;
the first is ink, a second grey, and a series with `code: N` (1 to 8)
draws in the product's domain colour `--rk-series-N`, its legend key and
markers too ([data.md](data.md#a-domains-colour-code)). Ticks are round and compact (`unit` follows
each value); bars start at zero, lines at `min` or the data's lowest.
Two series get a legend (`.rk-legend`); lines get end labels when wide
enough and clear of each other; bars label their peak. Hover, or ← →
Home End on the focused chart, marks a point (`data-rk-hot`, a crosshair
and markers for lines), shows the values in a tooltip and says them in a
live region. With `table` (default), a `details.rk-chart-table` holds the
numbers. `summary` is the accessible name. See [data.md](data.md).
Returns `{ update(options), active, destroy }`: `update` with new values
on the same labels moves the line or the bars to them, and the axis with
them, over `duration-whole`; new labels redraw.

### Motion: `reflow`, `enter`, `leave`, `presence`, `tileUpdate`, `roll`, `nudge`, `sparkTo`, `crossfade`

The movements that follow a change of content ([motion.md](motion.md)).
Each takes its duration from a token, so reduced motion makes it instant;
the change itself always happens.

One limit of the web: what the stylesheet alone moves (a tint, a press, a
meter's fill, as CSS transitions) turns round by the browser's own rule,
in proportion to the way it has gone, without the least time of
`duration-press` that [turning round](motion.md#turning-round) asks for.
Surfaces and parts that come and go keep it.

- `reflow(scope, change, { items, size })`: FLIP. Runs `change()`; what it
  moved or resized among `items` (`scope`'s children by default) glides
  from where it was. A resized box scales from its old size and fades its
  content back in (`size: false` for moves only). Called again while
  items still glide, it takes them on from where they are seen, in the
  share of the time that is left of the way; one whose place stays the
  same keeps its glide. Under reduced motion what still glides stands at
  once. Resolves with `change()`'s result once settled.
- `enter(el)`: something new in a list (a row slides in) or a grid (a tile
  builds in). Call it after inserting.
- `leave(el)`: something goes; resolves with the held animation once it
  has, so hide or remove the element, then `cancel()` it.
- `presence(scope, { items, show })`: items come and go by `show(item)`
  (they are hidden or shown): those that go leave, the rest close up,
  those that come enter. A newer call finishes the running one at once.
  Resolves when done.
- A control in a one-line bar (a child of `.rk-appbar` or `.rk-actions`,
  or any element with `data-rk-motion="inline"`, such as a tag in a row of
  tags) has no path: `enter()` and `leave()` only fade it, `reflow()` only
  glides it (its content stands, unscaled), and `presence()` fades it in
  once the others have made room for it.
- `tileUpdate(tile, change, { kind })`: a live tile has news. `'peek'` (a
  new number or line, the default) brings the new `.rk-stat` up from
  below; `'flip'` (a new status) does so with everything the tile says
  (its child elements), the tile itself standing. A continuous reading
  needs neither: change it in place. Calls on several tiles within
  `duration-part` move one after another in document order,
  `duration-greet` apart, four steps at most; `change()` still runs at
  once.
- `roll(el, text)`: a clock's or a countdown's figures change: only the
  characters that changed roll over `duration-part`, compared from the
  end; the element's text is the new one at once. Give it tabular figures.
- `nudge(el, direction)`: a part that answers a gesture nobody can see (a
  swipe) hints at it when someone only taps it: it moves
  `nudge-distance` the gesture's way (`'left'`, `'right'`, `'up'`,
  `'down'`) and back, `duration-small` each way. Call it from the tap;
  the words that name the gesture stay. Under reduced motion it does
  nothing. Resolves when it rests.
- `sparkTo(polyline, points)`: a line moves its points to new ones over
  `duration-whole`; a different number of points redraws at once.
- `crossfade(change)`: a change of the whole look cross-fades, where view
  transitions exist. `prefs.set('theme', …)` uses it.

### `elastic(root)`

The two answers to [scrolling](motion.md#scrolling), for every box that
scrolls inside `root` (the document by default): the gaps behind the
finger or the pointer stretch while someone scrolls fast, and its
content gives at its end. Down a box the items are its rows, tiles and
virtual rows and what stands between them; sideways, its own children.
What sticks (`position: sticky`, a table's head) stays. It writes only
`translate`, takes it away at rest and computes nothing then. A finger
that catches a running box while its gaps are open sets the scroll
position once, by as much as the item it found was moved, so that
nothing moves on the screen. `start()` turns it on.
Returns `{ destroy }`.

Limits of the web:

- it answers the wheel and a finger; a key or the scrollbar scrolls
  without it, because the browser does not tell them from a script. A row
  a key leads to right after a fast wheel can so be moved past the edge
  by gaps that are still closing; it stands whole once they have closed;
- the page itself does not stretch, only boxes inside it;
- `translate` moves what a pointer hits with the picture, so while the
  gaps are open a press counts where the item is seen, at most a gap's
  growth from its neighbour's place, not where it rests.

### `ringTravels(root)`

The keyboard's [focus ring](accessibility.md#focus-on-fills) goes from one control of a
group (a menu, a tab list, a toolbar, a grid of tiles, rows, a row of
actions) to the next over `duration-press`, and is simply there between
groups, while a key is held and where no key led. Focus itself is there
at once: only a picture of the ring (`.rk-ring`) travels, and the
control's own is hidden until it arrives (`data-rk-ringless`). A control
that Tab brings in from outside the view glides in over
`duration-small`. `start()` turns it on. Returns `{ destroy }`.

It also tells the hands apart. A browser's `:focus-visible` shows no ring
after most clicks, but it keeps one on a control that is pressed again,
gives one to a clicked select (Chromium, WebKit), to the first control
of a dialog a click has opened (WebKit) and at a bare Shift (Chromium).
So a press writes `data-rk-pointer` on the root, under which the
stylesheet draws a ring only on a field that takes text (`:read-write`);
a key that moves the focus takes it away. The attribute is the page's, so
both are heard on the whole document, whatever part `start()` was given.
A key pressed inside a frame or in the browser's own bar is not heard:
focus that comes from there without a press counts as a key's, but not
the focus a window gives back when someone returns to it, also when a
shortcut (Alt+Tab) left it. Without the script the
browser's own answer stands. An element of your own that draws its ring
elsewhere than on itself hides it under `:root[data-rk-pointer]`.

A limit of the web: it glides only down a box; sideways the browser's
own jump stands, and so does a box with `scroll-behavior: smooth`.

### `icon(name, { label, src })`

An `<svg class="rk-icon">` using `#rk-i-NAME` from the sprite (inlined in
the page, or at `src`, e.g. `'rekta.icons.svg'`). Without `label` it is
`aria-hidden`; with one, `role=img` with that name.

### `titlebar(el, { router })`

`el` is a `.rk-titlebar` (a direct child of `.rk`): shown in an
installed PWA's window-controls overlay, or when the root has
`data-rk-titlebar`. Its `[data-rk-back]` button follows the router like
the app bar's; its `.rk-titlebar-place` names the current place (none
at home). The root gets `data-rk-wco` while the overlay is visible. The
bar gets `data-rk-inactive` while another window is the active one, and
its name steps back to `text-quiet`. Window buttons a page draws
itself go in `.rk-titlebar-win` at its end ([shell.md](shell.md#window-buttons)).
Returns `{ destroy }`.

### `pwa({ sw, toaster, onChange })`

Registers the service worker `sw` where a web app manifest is linked and
the page is in a secure context. When a new version waits, `toaster`
shows "A new version is ready" with a plain "reload" action, which asks
it to take over and reloads. Keeps the browser's install prompt for
`install()`. `onChange(state)` and `rk:pwa` on `document` follow every
change of `{ supported, installed, canInstall, offlineReady, updateReady }`.
Returns `{ state, install(), update(), check(), destroy }`.

### `place(el, anchor, { align })`

Places a fixed floating surface by the rule in
[states.md](states.md#floating-surfaces): `space-xs` from `anchor`,
`space-m` from the window's edges; below it when it fits, else above
when it fits, else on the side with more room, inside the window (it
may cover `anchor`; a surface taller than the window gets a
`max-height` and scrolls). At `anchor`'s leading edge, or centred on it
with `align: 'center'` (the default when `anchor` has
`data-rk-align="center"`). Writes `data-rk-side`. For your own floating
surfaces.

### `tokens`

`tokens.value(name)`, `tokens.ms(name)`, `tokens.number(name)`, `tokens.px(name)` (a length in px, rem resolved): a token
as it applies right now, for an app's own animations.

## Versions

`Rekta.version` is the package version. Rekta follows semantic
versioning: removing or renaming a class, token, hook, attribute, event
or API member is a major change, and adding one is a minor change.
Before 1.0, a minor version may still break things, and the changelog
says so. See [CHANGELOG.md](../CHANGELOG.md).
