# Changelog

Rekta Design follows [semantic versioning](https://semver.org/). Classes,
tokens, public hooks, `data-rk-*` attributes, events and the `rekta.js`
API are the public surface. Before 1.0, a minor version may still break
it; each entry says how.

## Unreleased

Rekta's values are its own now: status colours, accents, curves and the
veil of hover each follow a rule you can read in the docs. A few names
changed with them. Nothing moves differently in order, distance or time.

Coming from 0.8: update, and look at your app once. Look closer if you

- read one of the renamed tokens (the table under "Deprecated"): both
  names work for this release, the old ones go with the next;
- set a renamed token yourself, such as `--rk-shading` or
  `--rk-duration-short`: set the new name, for Rekta no longer reads the
  old one;
- set `--rk-hover`: set `--rk-hover-fill` too;
- let people pick an accent: `mauve`, `pink` and `magenta` are gone from
  the list, `plum` and `rose` are new;
- draw your own hover on a status tile, a content fill or a filled button;
- have an accent of your own whose words are the ground (white words on a
  dark accent in light, dark words on a light one in dark): set
  `--rk-accent-veil: var(--rk-hover)` beside `--rk-accent`, in each theme
  and contrast set you give it, or its words read worse under the pointer
  (`--check-product` warns);
- have an accent of your own called `plum` or `rose`: Rekta has one of that
  name now, so give yours another.

### Added

- **A veil for filled parts** (colour.md): `color.*.hover-fill`
  (`--rk-hover-fill`, `RK_ROLE_HOVER_FILL`), 10% of the ground. Under
  the pointer, the words on a status tile now read better instead of
  worse.
- **The accents `plum` and `rose`.** `accentSuccessors` in
  `rekta.tokens.json` says which accent takes the place of a name that
  left.
- **`--check` works out Rekta's own rules** (curves, veils, disabled, what
  lies behind a sheet, status hues, durations, spacing) and names file and
  line when a value once taken from another system comes back.
- **Column names that stay in sight on an installed tablet**
  (collections.md): `data-rk-rolls="page"` on a `.rk-table` says that the
  page itself scrolls it. Its head then sticks below the opaque top edge,
  the banner and a section strip. Without the attribute nothing changes.
- **The system's bar around an installed app follows the ground** (shell.md):
  `start()` keeps your `theme-color` metas on the `--rk-bg` that shows,
  whatever theme, ground or contrast the person chose. Remove a script of
  yours that did it. The values in your metas and your manifest are only for
  the first picture: check that they are today's `color.*.bg`.
- **A control in the app bar that opens a popover of yours shows it**
  (navigation.md): `appbar()` writes `aria-expanded` on a `.rk-ab` with
  `popovertarget`, so it keeps its tint while the popover is open.
- **A question of the system grows out of the app bar** (shell.md,
  motion.md): who asks, the matter, the field and the answers, as wide as
  the question, out of the middle of the bar, whose other words turn pale.
  It replaces the sheet over every screen. On the web: `question()`, with
  the words `questionAllow`, `questionDeny`, `questionSecret`,
  `questionSecretOf`, `questionPeople`, `questionOf` and `questionFailed`.
  A press or a key answers only if it began once the question was wholly
  here, and a key held down answers once.
- **Where the focus goes after a deletion you asked about** (forms.md):
  `focusAfterRemoval(list, item, remove)` takes the entry out and leads the
  focus on, as `removable()` does.

### Changed

- **Status colours** (colour.md): one hue per status in every theme and in
  both forms. Info, warning and error change a little; success stays. In
  light, info and success are easier to tell apart, also for someone who
  confuses blue and yellow; info stands a little paler on the ground
  (3.7:1 on a surface).
- **Accents:** ink and the five hues of the content fills (`teal`,
  `steel`, `violet`, `plum`, `rose`), each with new values. A stored or
  written `mauve` shows `violet`, `pink` and `magenta` show `rose`.
- **Curves** (motion.md): `motion.easing.landing`, `base` and `out` have
  new values. What arrives looks almost as before; what leaves starts
  slower and ends faster. A line or bar that draws itself, a tile's new
  content and the live pulse run on `base`. Durations, distances, the
  beat of what comes one after another, scrolling and `pivot-glide` stay.
- **Hover** is 10% of the text colour instead of a fixed grey.
- **Disabled** text is easier to read: 3:1 on the ground and on a surface
  (2.5:1 in light before). Dusk has greys and veils of its own.
- **Behind a sheet** the page is a little fainter (70% instead of 67%).
- **rekta-core:** what arrives there (a place, a sheet, a menu, a tip) runs
  on `ease-landing`, as on the web.
- **What arrives sideways** (a facet, the next item, a split's detail) runs
  on the curve of arriving, `motion.easing.landing`, and what comes to rest
  without arriving (the windows behind a full-screen place, the rows below
  a closing branch) on `motion.easing.base`: `motion.easing.out` ends at
  full speed.
- **On an accent fill the veil** is 10% of the neutral the words are not, so
  words on a coloured accent never read worse than at rest. A product with
  an accent of its own whose words are the ground sets
  `--rk-accent-veil: var(--rk-hover)`.

### Deprecated

| Old name | New name |
|---|---|
| `color.*.text.contrast-high` · `--rk-text-contrast-high` · `RK_ROLE_TEXT_HIGH` | `color.*.text.quiet` · `--rk-text-quiet` · `RK_ROLE_TEXT_QUIET` |
| `color.*.text.contrast-medium` · `--rk-text-contrast-medium` · `RK_ROLE_TEXT_MEDIUM` | `color.*.text.faint` · `--rk-text-faint` · `RK_ROLE_TEXT_FAINT` |
| `color.*.text.contrast-low` · `--rk-text-contrast-low` · `RK_ROLE_TEXT_LOW` | `color.*.line` · `--rk-line` · `RK_ROLE_LINE` |
| `color.*.shading` · `--rk-shading` · `RK_ROLE_SHADING` | `color.*.behind` · `--rk-behind` · `RK_ROLE_BEHIND` |
| `motion.duration.short` · `--rk-duration-short` · `RK_DURATION_SHORT` | `motion.duration.small` · `--rk-duration-small` · `RK_DURATION_SMALL` |
| `motion.duration.moderate` · `--rk-duration-moderate` · `RK_DURATION_MODERATE` | `motion.duration.part` · `--rk-duration-part` · `RK_DURATION_PART` |
| `motion.duration.long` · `--rk-duration-long` · `RK_DURATION_LONG` | `motion.duration.whole` · `--rk-duration-whole` · `RK_DURATION_WHOLE` |
| `motion.easing.in`, `motion.easing.in-out` · `--rk-ease-in`, `--rk-ease-in-out` | `motion.easing.base` · `--rk-ease-base` |

The old names stand for the new ones until the next release;
`deprecated` in `rekta.tokens.json` lists them.

### Fixed

- **Installed on a phone or tablet, nothing shows blurred behind the status
  bar.** `.rk-topedge`, first in `.rk`, keeps the upper safe area (at least
  12px) opaque; banner, section strip, toasts, sheets and scroll-padding begin
  below it. A table head sticks where it did: scrolling with the page, it
  goes behind the edge. A desktop window and an embedded page are
  unchanged. To do in your app:
  - Remove a strip and a top padding of your own for the safe area: `.rk`
    has the padding now. A padding on a child of yours adds to it; a
    `padding-top` on `.rk` itself is replaced.
  - `start()` adds the element where it is missing: look at a rule of yours
    that counts `.rk`'s children.
  - A sticky header of your own takes `top: var(--rk-topedge-h, 0px)`, and
    `--rk-stage-top` counts that height too.
  - A sheet's room behind the status bar is its border: a `border` of
    your own takes it away, and a gradient as its ground repeats there.

  New hooks: `--rk-topedge-h`, `--rk-topedge-fill`.
- **A part you destroy early stays quiet.** An app bar destroyed before
  the web fonts were in measured itself once more and hid the places' top
  strip for good. The same holds for `panorama()`, `pivot()` and `strip()`.
- **A pivot's titles grow and shrink on every change** (GitHub issue 227).
  Where the next facet was taller or shorter than the one before, they
  jumped to their size. They are measured anew only when their words, their
  face or their size change.
- **A place with a split comes in waves like any other.** A wide list with
  its detail beside it ended the place change it stood in, and the place
  was simply there. `split()` now ends only a change of its own.
- **The same arrow from the same tile leads to the same tile.** Where two
  tiles below share as much of it, `grid()` takes the first in reading
  order; a fraction of a pixel no longer decides.
- **You stay where you read when the window changes its class.** A
  panorama that turns from stacked to side by side lost the section and
  began at the first; turned the other way at the very top, it scrolled
  away what stands above it. A short first section is now the current one
  at the very top, as at the start side by side.
- **A panorama that goes gives its section strip's room back.**
  `panorama().destroy()` takes `--rk-pivot-h` away, or leaves it to another
  panorama whose strip still sticks. Before, it stayed, and what sticks or
  is jumped to below the strip stood that much too low.
- **What leaves is decided** (states.md, "Layers"). While a sheet, a side
  panel or a question left, its keys and buttons still worked, and a press
  on the page behind was lost. Now it takes no input from the first moment
  and the page behind takes presses again; a press where the sheet stood
  does nothing until it is gone, however far it has moved, so a double
  click on its button presses nothing beneath. Nothing changes in how it
  leaves, nor in where it is scrolled to; `close` and the focus still come
  once it has gone. Meanwhile the dialog is an open popover, no longer
  modal. Look at code of yours that
  - asks for `:modal` while a sheet leaves;
  - listens to `beforetoggle` or `toggle` on a sheet's dialog, or on the
    document in the capture phase: a sheet that leaves, or is called back,
    fires more of them than before. `close` still fires once.

  rekta-core does the same: a press beside a leaving sheet reaches what is
  there, one where it stood does nothing, nor does it answer a sheet that
  came over it.
- **"Keep editing" leads back into the field**, also after a press on the
  shading, and the question about unsaved input has a sheet's spacing: its
  title and its buttons no longer touch.

## 0.8.0 — 2026-12-24

Nothing turns over any more: you go to a place sideways, and it comes in
waves. On a phone, sheets come up from the bottom edge. There are new
parts for a conversation, for people, for facts, for rows that open in
place, for the steps of a flow and for code.

Coming from 0.7: update, and look at your app once. Look closer if you

- call `turn.leave()` or `turn.enter()` yourself: the option `rise` is
  gone, and `called` means something else;
- read `data-rk-turn` or the keyframes `rk-turn-*` in your own styles or
  tests ("Changed", below);
- place a compact `.rk-sheet` with rules of your own: take them out;
- have a catalogue of words of your own: it needs twelve new ones ("Added");
- use rekta-core: link it again, the soname is `librekta.so.0.8`.

### Added

- **Look up what Rekta leaves out** (own-elements.md): five elements that
  contradict its rules (split button, floating button, star rating,
  navigation drawer, carousel) and twelve it does not need, each with
  what stands in its place. There is no tour at the first start: empty
  places and the list of keys are enough.
- **Show several things on one tile** (tiles.md, motion.md): a live tile
  may show a few things one after another, each for `timing.toast`, for one
  round. It holds still under the pointer and with focus, never changes
  by itself under reduced motion, and opens the place that shows them
  all. Until now a tile peeked only for news. `rekta.js` has
  `tileUpdate()` for the peek and no timer of its own for the turns.
- **Talk with someone, or with an assistant** (live.md): posts as rows at
  one edge, no bubbles; an answer grows word by word and holds still for whoever reads
  further up; "send" becomes "stop" in the same place. New in
  `rekta.js`: `chat()`, with the strings `you`, `send`, `stop`,
  `writing`, `isWriting`, `stopped` and `newBelow` (a catalogue of your
  own needs them too); new classes `.rk-chat`, `.rk-chat-log`,
  `.rk-chat-line`; new token `timing.second-press`: for that long after
  the word has turned, a press on the button does nothing.
- **Show a person** (collections.md): a square picture beside the name, or
  the quiet `user` icon in the same box where there is none; no
  initials, no colour per person. `.rk-row-pic` in a row, `.rk-person` in a
  line of text, `.rk-post` for a comment.
- **Show the facts of one thing** (data.md): a word and its value per row
  in two columns. Where three tile units don't fit, the value stands under
  its word. On the web, use `dl.rk-pairs`.
- **Open something in place** (collections.md): press a row or a section
  and what it holds opens right below. The whole row is the button, its
  chevron stands in front, and several may stand open. Until now only
  trees and a program's steps had this rule. On the web, use
  `button.rk-fold`, `.rk-fold-body` and `.rk-folds`; `start()` attaches
  `folds()`.
- **See where you are in a flow** (navigation.md): the words of its steps
  stand in one row, with a check at those behind, the one at hand in
  semibold ink and those to come in grey. Where they don't fit on one
  line, it says "step 2 of 4" and names the next one. On the web, use
  `.rk-steps` and `steps()`.
- **Read and copy a block of code** (typography.md): lines as they were
  written, in `font-mono`, scrolling sideways in their own box. A quiet
  button "copy" answers in its own word. On the web, use `.rk-code` with
  `copyable()`.
- **Read the reference page by page**, in English or in German: every topic
  has a page of its own, with its examples there to try. Old addresses lead
  to the new pages.
- **Five more words** for a catalogue of your own: `stepOf`, `stepNext`,
  `stepLast`, `stepDone` and `copy`. Until it has them, the English ones
  show.

### Changed

- **Nothing flips over any more: you go to a place sideways** (motion.md,
  "Go"). The place you leave slides away towards the leading edge, all of
  it at once; the next one comes in waves from the other side. Going back
  runs the other way round. The panes of a split in a narrow window and a
  pivot that picks the place do the same. **Your app looks different
  without any change in it:** you update, and every place change, every
  new status on a tile and every indicator in the app bar moves the new
  way.
  - A change takes about as long as before, whatever the size of its
    parts: 150ms out, then up to 825ms in, most of it settling. The
    title that travels along, the pressed part that goes last and
    reduced motion stay as you know them.
  - Go back while a place still comes, and it turns round from where it
    is seen, the travelling title too. Until now it first jumped to its
    end.
  - **A tile's new status** no longer turns the tile over: everything the
    tile says peeks, as a new number does, while its colour changes
    (`tileUpdate` with `kind: 'flip'`, in rekta-core
    `RK_TRANSITION_FLIP`). A short indicator in the app bar comes the
    same way. A tile whose words stand in it without an element of their
    own changes at once.
  - On the web, `tileUpdate` with `kind: 'flip'` now calls your `change()`
    at once, no longer after half the time. While the old words leave, the
    tile holds a copy of itself, hidden from readers and without ids or
    names: look at code that counts a tile's children or finds them by
    class. `.rk-ab` is now `position: relative`.
  - All names and options stay: `places()`, `turn.leave()`,
    `turn.enter()`, `indicate()`, `tileUpdate()`.
  - Look at your own styles and tests if they read `data-rk-turn`: it now
    has two values, `leave` and `rise`. `out`, `in`, `back-out`,
    `back-in` and `pressed` are gone, and so are the keyframes
    `rk-turn-*`. While parts are on their way, the place has
    `overflow-x: clip`, and a box around them that scrolls only downwards
    has `overflow-x: hidden`.
  - A desktop that moves whole workspaces lets their windows come in
    reading order now, no longer the lightest first.
  - rekta-core does the same. Called back while it leaves, a place there
    first goes all the way, then comes again.
- **A place called up is there at once** (motion.md, "A place called
  up"). Nothing waits any more: the title comes with the first section in
  the first frame, then section by section, 75ms apart, while the windows
  behind step back. Each part comes 32px up over the whole
  `duration-long`. A search field and a strip of the sections
  come with the third wave; in a stacked place, a search field above the
  content comes with the title.
  - It leaves all at once over `duration-quick`, 16px down with a fade, a
    pressed part last, while the windows come forward. Between two of its
    pages the same motion goes sideways.
  - Sent away while it comes, or called back while it leaves, it goes on
    from what shows.
  - The place it is called from in an app fades where it stands, there and
    back, and no title is carried between them.
  - You mark nothing new. Look once at each place with `data-rk-called`:
    its parts now come in the order of its sections (`<section>`,
    `.rk-group`, `h2`).
  - If you call `turn.leave()` or `turn.enter()` yourself: pass `page` for
    a change between two such places. The option `rise` is gone, and
    `called` no longer means half the pace.
  - rekta-core does the same (`rk_controller_set_called`), with one
    exception: called back while it leaves, the place first goes all the
    way, then comes again.
- **Sheets: in a compact window they come from the bottom edge**
  (states.md, motion.md, forms.md), near the thumb, square, above the
  on-screen keyboard, and a finger can draw them away; with unsaved
  input they ask first. In every other window they come from the top as
  before; the side panel and the session's actions keep their edges.
  `rekta.css` and `rekta.js` do it for every `.rk-sheet` with no change
  to a page. A page that placed a compact `.rk-sheet` itself takes its
  rules out.
- **Scroll fast, and what you push stays together** (motion.md,
  `elastic()`). The item under your finger or the pointer stays there,
  what lies ahead of it keeps its gaps, and only the gaps behind it open,
  by up to 10px as before. Until now they opened both ways from the middle
  of the view and moved items away from the finger. A list scrolled fast
  to its end no longer runs past it while its gaps are open.
- **A block of code has a copy button** (typography.md). The rule "there
  is no copy button" now holds for a block of values only. Code and output
  in a program's steps stand in a block of code (live.md), so long lines
  are no longer cut.

### Deprecated since 0.8.0, removed with 0.9.0

These still work in 0.8 but nothing in Rekta reads them any more.
`rekta.tokens.json` lists them under `deprecated` with what to read
instead. What 0.7.0 announced to go with 0.8.0 still works too: it goes
with 0.9.0, so you have one more version to change over.

- **The turn of a place:** `motion.transform.turnstile-out-angle`,
  `turnstile-in-angle`, `turnstile-reach`, `turnstile-row` and
  `turnstile-flush`, `motion.proportion.turn-out-whole` and
  `turn-in-whole`, `motion.easing.turn-out` and `turn-in`, all of
  `motion.heft.*` → `arrive-distance`, `duration-quick` with `ease-out`,
  `duration-long` with `ease-landing`, `duration-greet`.
- **The tile that turned over:** `motion.transform.flip-angle` →
  `peek-travel`.

`turnstile-perspective` stays (a pressed tile tilts in it), and so does
`turn-overlap` (the lock screen).

### Fixed

- **Change a list again while its items still glide, and none jumps**, for
  example when you clear a filter while the rows are closing up. Each item
  goes on from where it is seen, in the share of the time that is left of
  its way (`reflow()`, `presence()`; motion.md, "Turning round").
  - An item whose place the second change leaves alone keeps its glide,
    and the returned promise waits for it. So a tag that comes meanwhile
    no longer fades in over its neighbour.
  - Reduced motion turned on amid a glide puts everything at its place
    with the next change.

## 0.7.1 — 2026-12-24

Three corrections, and five rules that 0.7.0 left open. No token, class,
attribute or call changes: an app on 0.7.0 updates without work.

### Changed

- **Sound: work with progress begins silent** (sound.md). The
  notification of a copy, a transfer or an export plays nothing as it
  starts and nothing as it ends well; if it fails, it sounds as a
  refusal. Until now every notification with a toast sounded, this one
  included. An app or a desktop that plays the family leaves the sound
  out there; the recipe and its tables are unchanged.
- **Sound: a figure never starts over itself** (sound.md). When its event
  comes again while it still sounds, it sounds to its end and does not
  start again; the figure of another event sounds meanwhile. If the
  volume has changed by the time its figure ends, the last value sounds
  once.
- **Motion: a finger that draws a surface in leads its parts too**
  (motion.md, "A finger on a surface"). The waves of a side panel or a
  start screen follow the surface's way instead of the time and run back
  with the finger; let go, the rest runs on from what shows. Until now
  nothing was said about them. `rekta.js` has no such gesture, so nothing
  changes there.
- **Notifications: the toast of an entry with progress carries no
  action** (live.md, states.md). Pause, resume and cancel stay in its row
  in the notification centre.
- **Scrolling: a row a key led to stays whole in view** while the gaps
  stretch (motion.md, collections.md): the whole content gives way, the
  gaps stay as wide as they are. On the web a key scrolls without the
  gaps, so nothing changes there; behaviour.md names the one case left.

### Fixed

- A level that grows out of its tile and is turned round several times
  (`inPlace()`) keeps its pace: each run takes the time of what is left
  of the whole way. Until now every turn was measured by the shortened
  run before it, so each was more hurried than the last. Opened again
  while it shrinks, it also lands on its own box without a jump, and
  another tile's level opened meanwhile takes its whole time. motion.md
  says the rule for every surface ("Turning round").
- After a click, leaving the window by a shortcut (Alt+Tab) and coming
  back no longer shows a focus ring on what was clicked, a select for
  example: the shortcut's own key was taken for one that moves the focus
  (`ringTravels()`, `data-rk-pointer`). The first Tab or arrow afterwards
  shows it as before.
- A wide pivot (`pivot()`) no longer chooses the facet it passes when the
  page stands still in the middle of the strip's glide: it took the late
  picture for a scroll by hand and called `onSelect`, even after
  `select(…, { silent: true })`.

## 0.7.0 — 2026-12-22

Rekta is first the design of a desktop shell and its apps; the web is a
profile of it, for installable apps. 0.7 settles what every surface of
it shares. In short:

- **Principles.** Seven principles, six promises that never give way,
  and defaults a component may leave with a reason. Every rule says its
  own reason, and "Own elements" says how a product builds what Rekta
  does not have.
- **What stands still.** Lines only between a table's rows and a menu's
  groups, square corners but for tiles, three heights, a focus ring for
  the keyboard, buttons that are their words. The typeface is Figtree,
  in nine sizes and four weights; the neutrals are warm, 26 colour
  roles in each theme.
- **Motion.** Twelve verbs, each with one meaning and one curve, and
  five times by the size of what moves. What arrives comes in waves,
  what turns round goes back from where it stands.
- **Sound.** When a surface sounds and when it is silent, as a recipe.
- **More to choose.** Dusk as a third theme, a black ground, any
  picture behind a workspace, see-through windows.
- **New parts.** The large busy line, opener tiles, a program at work, a
  block to copy, a picture in a row, a lasting state the person may
  hide.

rekta-core has the new type, colours, buttons and the rise of a place
called up; it keeps its motions, the lines of its lists and some gaps
for now (platforms.md lists them).

### Coming from 0.6.0: what an app must change

No class but `.rk-tag--soft` lost its effect, and no token is gone. An
app that uses the classes and the tokens' names follows by itself, but it
looks different and its sizes move: look at every screen once. Beyond
that:

- **Typeface:** load `figtree-*-wght.woff2` instead of the `barlow-*`
  files. Set metrics by hand to ascent 0.95 and descent 0.25. Name
  `"ss02"` in any `font-feature-settings` of your own. Check texts in
  tight boxes.
- **Type sizes:** read the new names (list below). Four old names draw
  another size now: `xl`, `group`, `xxl` and `pivot-active`; inactive
  titles changed too. `--rk-pivot-scale` is a token, no longer a hook the
  script writes.
- **Colours:** replace copied values of the neutrals. Measure your own
  accent again with `--check-product`: the focus ring takes it now.
  Checked controls no longer take the accent, they stand in ink. Drop
  `.rk-tag--soft`, and `--_rk-soft` if you read it.
- **Corners:** `radius.s`, `m` and `l` are 0; only a tile is eased.
- **Lines:** remove lines of your own between the rows of a list and
  between sections. Use a table where columns are compared.
- **Heights and space:** measure again what depends on a row's or a
  section's height. A row of a list is 1px lower, a row to choose from is
  at least `control-height`, a section keeps `space-xl` above and below
  and `space-l` under its title.
- **Buttons:** do not count on a frame. A destructive button is wider by
  its square, and under a finger every button is at least 44px high. A
  key's name has no frame either.
- **Focus ring:** hide a ring you draw yourself under
  `:root[data-rk-pointer]`.
- **Radios:** replace the radio drawn by `.rk-switch` by segments or a
  select. **Beads:** replace `rk-dots--beads` by `.rk-busy-large`.
- **A single toggle button above a panel's tiles** becomes a row with a
  switch, `.rk-toggle--row`.
- **Motion:** replace copied durations, curves and the factors 0.6, 0.7
  and 0.8 by the table in motion.md. A place marked `data-rk-called`
  rises instead of turning in. `start()` now also turns on the ring's
  travel, hides the ring after a press, and stretches gaps while someone
  scrolls fast (`elastic()`).
- **Panorama and pivot:** give every facet a heading of its own, as the
  strip shows only while a section reaches out of the window. A section
  that overflows grows by its scrollbar's gutter.
- **Side panel:** its sliders, toggle buttons and tiles stand as one block
  at its foot.
- **App bar with a clock in the middle:** the clock is centred together
  with the running things, not alone. A page that measured the clock's
  place reads the unit's.
- **Reading `rekta.tokens.json` yourself:** expect the new groups
  `window`, `sound` and `fixed`, `units.frequency`, the dusk and black
  themes, and `deprecated` with colours and densities in it.
- **A native implementation of your own:** multiply an active title by
  `typography.scale.pivot` for an inactive one; fade the dots in on
  `dots-ease-arrive`.
- **rekta-core:** relink, the soname is `librekta.so.0.7`. Content in an
  `rk_scroll` is narrower by 10px while it overflows.

### Deprecated since 0.7.0, removed with 0.9.0 (first announced for 0.8.0)

These still work in 0.7. `rekta.tokens.json` lists the tokens under
`deprecated` with what to read instead.

- **Type sizes:** `xxs` → `meta`, `xs` → `small`, `s` → `body`, `m` →
  `sub`, `l`, `xl` and `group` → `lead`, `xxl` and `pivot-active` →
  `title`, `nav-active` → `nav`; `pivot-inactive` and `nav-inactive` →
  `title` and `nav` times `typography.scale.pivot`.
- **Weight:** `bold` → `semibold`.
- **Colours:** `surface-2` → `surface`; `status.<name>.soft` → no fill, a
  status is its square and word. In rekta-core `RK_ROLE_SURFACE_2` and
  `RK_ROLE_*_SOFT`.
- **Radii:** `radius.s`, `m` and `l` → 0, or `radius.tile` for a tile.
- **Height:** `density.*.row-height` → `control-height`.
- **Durations:** `motion.duration.float` → `short`, `pivot-glide` →
  `moderate`, `pivot-size` → `short`.
- **The beads:** `rk-dots--beads`, `motion.duration.beads` and
  `motion.beads.*` → `.rk-busy-large`.
- **The radio drawn by `.rk-switch`** → `.rk-segments` or a select.
- **The measures of both** in `fixed`: `bead`, `beads-rest-step`,
  `beads-rest-start`, `radio-dot` and `radio-dot-edge`.

`motion.transform.turnstile-angle` is deprecated since 0.6.0 and still
there: read `turnstile-out-angle` and `turnstile-in-angle`.

### Changed (may need a change in an app)

- **What stands still: lines only where they structure data, the ring for
  the keyboard, three heights, one state as a row** (layout.md,
  accessibility.md, forms.md, states.md, collections.md, live.md,
  rekta.css, rekta.js).
  - **Lines** stand only where they structure data: between a table's rows
    and under its head, and between a menu's groups (`.rk-menu-sep`), five
    declarations instead of 23. The rows of a list (`.rk-rows`,
    `.rk-virtual`) have none, whatever they hold; they keep their space
    above and below, so each is 1px lower than before. Space and type part
    the rest: stacked sections stand `space-xl` apart (`.rk-sec + .rk-sec`
    loses its top padding instead), and the error summary, a statement, an
    empty region, a menu level's and a panel level's back row, the title
    bar, the app bar, a sheet's bottom edge, a side panel's leading edge,
    the palette's field, the compact sticky strip under a place and the
    neutral banner lose theirs. A split's divider draws nothing at rest,
    like a table column's: it shows while hovered, focused or dragged.
    Where glass is the ground (more contrast, less transparency, the black
    ground) the app bar keeps a hairline on its edge toward the page.
  - **The focus ring** goes with the next press of a pointer or a finger,
    also on the control that wears it, and comes with the next key that
    moves the focus. Browsers did most of this, not all: a control pressed
    again, a clicked select and, in WebKit, the first control of a sheet a
    click had opened kept a ring. `ringTravels()` (on with `start()`)
    writes `data-rk-pointer` on the root after a press, and the stylesheet
    hides every ring under it but a text field's. In a combobox and the
    palette the active entry is tinted; there and in a long list it wears
    the ring only once a key led there; under more contrast and forced
    colours always. The palette's field shows it inside its edge while no
    option is active. An app that draws a ring of its own elsewhere than
    on the focused element hides it under `:root[data-rk-pointer]`.
  - **Three heights** (forms.md "Three heights"): what is pressed is a row
    (`control-height`), 48px in the app bar, or a tile. An entry of a
    selectable `.rk-rows` is now at least `control-height` high; a
    one-line entry was 38px under the comfortable density.
    `density.*.row-height`, always the same value, is a deprecated alias
    of `control-height`.
  - **One state above a panel's tiles** is a row with a switch, new as
    `.rk-toggle--row`: the name leads, the switch ends the row, a press
    anywhere on it switches. Toggle buttons stay for two to four states
    side by side; a panel with a single one changes it to the row.
  rekta-core still draws the lines and has no such row (platforms.md).
- **One curve per verb, five times by size, and a side panel's and a
  strip's layout** (motion.md, accessibility.md, forms.md, states.md,
  navigation.md, layout.md, shell.md, behaviour.md, tokens, rekta.css,
  rekta.js). An app that only uses the tokens' names and the classes
  follows by itself; one that copied a duration, a factor or a curve reads
  the table in motion.md. Every motion is a case of one of twelve verbs,
  each with one meaning (press, arrive and leave, step sideways, turn,
  step back, glide, from the edge, float, news, draw, wait, state); a new
  motion finds its verb first, and layers that scroll at different speeds
  (a parallax) are no case of any. Each verb has an anchor in motion.md
  (`#press`, `#turn` …).
  - **Times.** `motion.duration.quick` (150ms) is new: leaving in place.
    The factors 0.6, 0.7 and 0.8 of arriving and leaving are gone.
    `motion.duration.float`, `pivot-glide` and `pivot-size` left the
    scale; they are deprecated and keep the values they had: read `short`,
    `moderate` and `short` instead.
  - **Arriving** is on `ease-landing`: small 250ms, a part 400ms,
    something whole (a tile, a window, a side panel) 600ms. **Leaving** is
    on `ease-out`: 150ms in place, a side panel 250ms. A toast and a
    banner leave instead of running their arrival backwards.
  - **Press:** buttons, words in the app bar, menu items and entries of a
    floating list sink to 99% in 100ms and come back in 250ms; toggle
    buttons no longer sink. Every tint fades, a tile's and a menu item's
    too.
  - **Floating surfaces** open from the edge at their control
    (`motion.transform.float-reveal`) instead of shifting by 4px; tooltips
    and refusals still shift.
  - **Turning round:** a surface closed on its way in goes back from where
    it stands in the share of the time left, 100ms at least; `showModal()`
    calls a leaving sheet back. **A finger** that throws a surface
    (`motion.transform.flick-speed`, 0.5px/ms) decides by its direction
    before half the way too; under reduced motion the surface still
    follows the finger.
  - **Waves:** the parts of a surface come in at most four waves, 75ms
    apart, everywhere; a place called up no longer halves the beat, and a
    side panel's parts rise like its own.
  - **Refusal:** the refused field waves once, 16px aside and back, and
    its sentence arrives from above; `form()` does both.
  - **Scrolling** (`motion.scroll.*`): gaps stretch by up to 10px while
    someone scrolls fast, the end gives by up to 16px; the end of a scroll
    no longer belongs to the platform. `start()` turns it on
    (`elastic()`).
  - **Focus:** the ring travels to the next control of a group in 100ms
    and jumps between groups (`ringTravels()`, turned on by `start()`). A
    control that Tab brings in from outside the view glides in.
  - **Digits** of a clock or a countdown roll, only those that changed
    (`roll()`). **The busy line** fades in and out, and a question that
    takes a form's place steps in sideways, as a menu's second level does,
    which until now changed without motion.
  - **The section strip** shows only while a section reaches out of the
    window (`data-rk-whole` on it otherwise); give every facet a heading
    of its own. **A side panel's** sliders, toggle buttons and tiles are
    one block at its foot, under the free room.
  rekta-core keeps its motions for now (platforms.md).
- **On or off, one of many and waiting name one form per need** (forms.md
  "On or off: three controls" and "One of many: three controls", data.md
  "Progress", rekta.css, tokens): on or off is a toggle switch (acts at
  once), a checkbox (waits for "save") or a toggle button (a frequent
  state in a compact row); the checkmark of a chosen row is the state of
  that row, no fourth control. One of many is segments (two to five short
  options), a select (a list you know, more than five options or long
  labels) or a combobox (a long list or one to search). Waiting is the
  busy line (in place, or along a region's edge), the dots (a short wait
  that blocks the screen) and the large busy line (a long wait that holds
  the whole screen). The pulse is no wait: it says "live". What fell is
  deprecated:
  - **The beads** (`rk-dots--beads`, `motion.duration.beads`,
    `motion.beads.*`): use the large busy line (below). The tokens carry
    `$deprecated` and are listed under `deprecated` in
    `rekta.tokens.json`; the stylesheet's rules for them sit in one block,
    the only place `--check` lets a rule read them.
  - **The radio drawn by `.rk-switch`** (`<label class="rk-switch"><input
    type="radio">`, the ring with its dot): use segments, `<div
    class="rk-segments" role="radiogroup" aria-label="…"><label><input
    type="radio" name="…" value="…">word</label>…</div>`, or a select for
    more than five options. `.rk-switch` stays the checkbox's label.
    `.rk-choices` stays the group of checkboxes.
  `node scripts/build.mjs --check` reports Rekta's own script and showcase
  when they use either (`deprecatedUses`), the way it reports a deprecated
  token that Rekta reads; a product may keep both until
  0.9.0 (first announced for 0.8.0). rekta-core
  has no beads and no radios and changes nothing.
- **Buttons are their words** (forms.md, navigation.md, accessibility.md,
  rekta.css, rekta-core): a control is known by its word, the hand
  pointer, the hover tint over its whole target and a sink to
  `row-press-scale` when pressed, no longer by a frame. `.rk-btn` and
  `.rk-btn--quiet` draw no frame (it stays, transparent, so nothing moves
  when it comes back). The primary button is the one filled block. A
  destructive button (`data-status="error"`) is its word in `text-primary`
  behind the error square, a tag's 8px square, instead of frame and words
  in `status-error-full`; disabled, the square turns grey with the word.
  Under more contrast every button without a fill gets its 2px frame back
  in its word's colour; under forced colours every button is framed in the
  system's colours (`GrayText` when disabled) and the square takes
  `CanvasText`. Under a coarse pointer every button is at least
  `touch-target` (44px) high, whatever the density, as the icon button
  already was. A key's name (`.rk-key`) is written in `meta` semibold
  `text-contrast-high`, with no frame and no padding. Fields, switches and
  segments keep their frames for now. rekta-core's buttons do the same:
  `RK_BUTTON_DEFAULT` and `RK_BUTTON_QUIET` draw no frame,
  `RK_BUTTON_DESTRUCTIVE` is its word in `RK_ROLE_TEXT` behind the error
  square, `RK_BUTTON_PRIMARY` stays its fill, and
  `rk_app_set_contrast(true)` brings the 2px frame back. A pressed button
  sinks to `row-press-scale` without a tilt; bar buttons and a toast's
  action do not. A menu item's key is semibold.
- **Figtree is the typeface** (typography.md, platforms.md,
  rekta.fonts.css, NOTICE, rekta-core): Rekta is drawn in Figtree (SIL OFL
  1.1; was Barlow), a friendlier face. `font-family.sans` is "Figtree",
  Arial, sans-serif (no Arial Narrow); `typography.metrics` follow the
  face's hhea values, ascent 0.95 em (was 1) and descent 0.25 em (was
  0.2). The site ships Figtree as two variable files (latin, latin-ext;
  weights 300 to 700) with `unicode-range`, so `rekta.fonts.css` has two
  rules instead of five, and `dist/fonts/` holds `figtree-*-wght.woff2`
  instead of the `barlow-*` files; rekta-core embeds static instances of
  the four weights. A product that loads the old file names or sets the
  metrics by hand must follow; the text budgets are measured again. The
  font's `ss02` set is on everywhere (typography.md): the I has serifs,
  the l a tail and the zero a slash, for readability; `rekta.css` sets it
  on `.rk` and rekta-core's instances carry it. A stylesheet that writes
  its own `font-feature-settings` must name `"ss02"` again.
- **Type scale** (typography.md, tokens, rekta.css, rekta.js): nine sizes
  instead of fourteen, each far enough from the next to read as a level:
  `meta` 12, `small` 13, `body` 15, `sub` 18, `lead` 22–28, `title` 30–48,
  `nav` 40–72, `hero` 60–96 and `display` 80–144. The sizes that left are
  deprecated aliases: `xxs` → `meta`, `xs` → `small`, `s` → `body`, `m` →
  `sub`, `l`, `xl` and `group` → `lead`, `xxl` and `pivot-active` →
  `title`, `nav-active` → `nav`. Behind four of the aliases the value
  changes:
  - `xl`: 26–34 → 22–28 (it is `lead` now).
  - `group` (`.rk-group`): 22–30 → 22–28.
  - `xxl` (a stat number, `.rk-stat`): 30–44 → 30–48.
  - `pivot-active` (a pivot's active facet title): 28–42 → 30–48.
  - Inactive titles are no sizes of their own: an inactive title of a
    pivot or a place strip is its active size times the new token
    `typography.scale.pivot` (0.6, `--rk-pivot-scale`). So they change
    too: an inactive facet title 20–26 → 18–28.8, an inactive place title
    22–32 → 24–43.2. `pivot-inactive` and `nav-inactive` are deprecated
    tokens with those values. `--rk-pivot-scale` was a hook that `pivot()`
    wrote from the measured ratio of two sizes; it is a token now,
    `rekta.js` no longer writes it, and it has left `rekta.hooks.json`. A
    native implementation multiplies instead of reading a second size.
  - There are four weights instead of five: light 300, regular 400, medium
    500, semibold 600. `typography.weight.bold` (700), which no rule of
    Rekta's asked for, is a deprecated alias of `semibold`: text that read
    it is drawn at 600. `<b>` and `<strong>` inside `.rk`, which kept the
    browser's 700, are semibold too.
- **Warm neutrals and 26 colour roles** (colour.md): each theme has 26
  roles instead of 31. `surface-2`, which nothing drew, and the four
  `status.<name>.soft` tints leave; they are deprecated aliases,
  `surface-2` of `surface` and each soft tint of `bg`. A status in running
  text is its square and word like every tag: `.rk-tag--soft` no longer
  draws a tint or a padding (the class does nothing now; drop it), and
  `[data-status]` no longer sets `--_rk-soft`. rekta-core keeps its
  `RK_ROLE_SURFACE_2` and `RK_ROLE_*_SOFT` with the aliases' values. The
  neutrals of each theme carry one warm cast, a yellow-red hue at a chroma
  of at most 0.021, below the 0.05 under which Rekta counts a colour as
  grey. Light: `bg` `#faf8f4`, `surface` `#efeae1`, `text-primary`
  `#1f1a14`, `text-contrast-high` `#554e45`, `-medium` `#6a6258`, `-low`
  `#d8d0c3`. Dark: `#1b1916`, `#2a2723`, `#f5f1ea`, `#b8b0a4`, `#9a9285`,
  `#4b463e`. `glass` is the new ground at 82%, `shading` the warm ink
  (light) and a warm step above the ground (dark) at 67%. The contrast
  sets raise `text-contrast-medium` and `-high` in the same cast, at 7:1
  or more on `bg` and `surface`. Status colours, content fills, `hover`
  and `disabled` keep their values, except where `--check` asked: the
  light error tile `#cb6267` (ink at 4.5:1), the dark `status-error-full`
  `#ff4d49`, and under more contrast the light info `#83a7fa`, success
  `#7ce0b8` and error `#ed8a89` tiles and the dark success `#1e5a56` and
  warning `#664d06` tiles (ink at 7:1, 0.09 apart under red-green colour
  blindness, error still the darkest). Four named accents move just enough
  to keep 3:1 on the new surfaces: teal light `#009694`, pink light
  `#d556b4`, mauve dark `#7e6892`, magenta dark `#d90a74`. The neutral
  square of a tag in the ink toast takes the toast's words' colour in
  every contrast setting (the warm placeholder grey sinks into the ink).
  rekta-core's reference images are drawn again in the new colours; the
  showcase's icons and manifest take the warm ink and ground.
- **A sparser accent** (colour.md, forms.md): the accent fills only the
  primary button, a selected item, selected text and the accent surface,
  and it is the focus ring. `focus` now takes the accent's value (ink by
  default, so the blue ring is gone); every accent holds 3:1 on `bg` and
  `surface` in each theme, contrast set and on the black ground, so the
  ring does too (lowest: 3.01:1, pink in light and magenta in dark). On
  a selected row or tree row the ring inside takes `on-accent`. Checked
  controls are states, not actions, and stand in ink: a checked
  checkbox or radio, a toggle switch's fill, the slider's fill, a chosen
  segment and a pressed toggle button take `text-primary` with `bg` on
  it (`accent-color` too). With the default accent (ink) they look as
  before; with a product's or a named accent they no longer take it.
  rekta-core draws the same; its chosen day keeps the accent and, with
  focus, an inset ring in `on-accent`. Nine reference images show the
  ink ring.
- **One radius:** `radius.tile` (2px) for tiles; every control, floating
  surface, toast, tip and sheet is square. `radius.s`, `m` and `l` (4, 8
  and 12px) are deprecated tokens of 0, so anything that reads one,
  rekta-core included, draws square corners now.
- **More space around sections and their titles** (layout.md, "A
  section's space", now a rule of its own): a section's content stands
  `space-xl` from its top and bottom (was `space-l`), and its title
  `space-l` from what follows (was `space-m`). Other blocks of a
  section keep `space-m`, rows and tiles `space-s`; no token changes.
  On the web `.rk-sec` and `.rk-sec > .rk-group + *`, and a table head
  sticking in a section moves with the padding. rekta-core: a panorama's
  section sets its content `space-xl` in, and a group title that is a
  direct child of the section stands `space-l` from what follows; three
  reference images show it (`motion-turn-out`, `sheet`, `toast`).
- **Running things and the centred control are one unit in the middle of
  the bar** (navigation.md "Running things in the bar" and "The middle of
  the bar", behaviour.md `appbar()`, `rekta.css`, `rekta.js`): in a bar
  with a control in the middle (a clock), the running things stand against
  its leading edge and the group and the clock together are centred, not
  the clock alone. The first running thing moves the clock half the
  group's width (and its gap) towards the trailing side, the last one
  leaving moves it back, mirrored in a right-to-left bar. Every change of
  the group's width glides with the motion of a re-flow
  (`motion.duration.moderate` · `motion.easing.base`, a Web Animation on
  `translate` with the id `rk-unit`), at once under reduced motion, and
  never from where the clock was going: a change while a glide runs starts
  where the clock is seen. The glide is the bar's own when it notices a
  change; inside `reflow()` `layout()` adds none, as before. A change the
  bar sees only through its observers glides from the frame that shows it;
  new running things are inserted inside `reflow()` with a `layout()` call
  and shown once it has ended, as the showcase does. The state words keep
  the bar's leading edge and the middle line stands between them and the
  unit; neither goes into "more" (the middle line is cut before the unit
  and goes once something has given way). The running things give way
  before the leading side's commands, and when the unit leaves the
  trailing side less room than "more"; each side has half the bar less
  half the unit. A clock marked `data-rk-give="aside"` ("The control in
  the middle may step aside", below) moves the unit. Before, the clock
  alone stood in the middle. Tab and reading order are the markup's, as
  before. A page that measured the clock's place against the bar's centre
  reads the unit's now. rekta-core has no app bar yet, so it has no such
  unit.
- **A place called up rises instead of turning in, its title first**
  (motion.md "Place called up", behaviour.md, rekta.css, rekta.js, tokens,
  rekta-core): a place that is called up and left many times an hour (a
  start surface, `data-rk-called`) was turned in like any place. It was
  called, not travelled to, so its parts now rise as tiles build in:
  `arrive-distance` on `ease-landing` over half of `duration-long`, in
  reading order in at most four waves, `duration-greet` apart. The place's
  title (its `.rk-title`, or the strip that is its title) goes ahead
  alone; the other parts begin when it is `turn-overlap` (75%) through. A
  carried title still flies, and the rest rises from the middle of its
  travel. Leaving is unchanged, the turn out of a place change at half the
  pace, and so is the way back (a back turn) and a change between two
  places called up (a turn). `turn.enter()` takes `rise` (default: forward
  into a place called up); `places()` and a pivot that picks the place
  pass it. A place that rose is `data-rk-arriving="turned"`: its tiles do
  not build in again. Reduced motion: at once. rekta-core does the same
  for `rk_controller_set_called`, with the beat of the waves halved too
  (platforms.md).
- **A section that overflows grows by its scrollbar's gutter** (layout.md,
  behaviour.md, rekta.css, rekta.js): a section of `panorama()`, and a
  facet that `pivot()` shows side by side, used to get narrower by the
  scrollbar's gutter, so an `auto-fill` tile grid could lose a column and
  every tile move. It now grows by the gutter while it overflows, so its
  content keeps its width and its columns; only the sections after it move
  on, by the gutter, and the panorama's end spacer allows for it. With an
  overlay scrollbar there is no gutter and nothing grows.
- **The checkmark** (collections.md, motion.md, rekta.css): a selection's
  checkmark (check column, selectable list, virtual list) is 10px long
  like a combobox option's, was 11px. It fades in with its fill over
  `duration-short` on `ease-base`, as a state change, instead of drawing
  in from its short stroke after the press: that said nothing the fill did
  not.
- **rekta-core's `rk_scroll` draws the thin scrollbar** ("The thin
  scrollbar", below) from its two tokens. It was 4px, a grip of at least
  24px, `text-contrast-medium` and `text-primary` while dragged, hidden
  900ms after the last scroll, and its rail took presses over the
  content's trailing edge. Now the content is narrower by the gutter while
  it overflows. `rekta.3` and `rekta.h` say so. Lists, tables, menus and
  the panorama draw no bar yet (platforms.md).

### Changed

- **Principles** (principles.md, README, platforms.md): seven principles,
  each with its reason and the page that applies it: one language for
  every surface; decide what matters; content over chrome; type creates
  the structure; words, shapes and motion are the controls; every motion
  means one thing; and places, panorama, pivot and tiles, the core. Six
  promises no component leaves: contrast, status means status, keyboard,
  reduced motion, the focus ring, the 44px target. Everything else is a
  default, which a component may leave with a reason. A glossary says what
  their words mean (what matters, chrome, box, hairline, shape, motion
  verb, pull-in, continuity, promise, default); platforms.md's glossary
  points to it. The README lists the principles with links.
- **Own reasons** (docs, README, showcase, rekta.css, rekta.js, tokens,
  rekta-core): every rule that was explained by another design system says
  its own reason now (an item is chosen by a press on itself, the row
  being the control; a content fill lets the eye find a program before it
  reads the name; …). Where Rekta's ideas and some token values come from
  is credited once, in the README ("Origin") and in NOTICE. The showcase's
  "roots" section is headed "Type is the structure." and links there, and
  its principles section lists the seven and the promises.
- **Other programs' windows, from start to front** (motion.md): a window
  opened from a tile no longer arrives as a place: it arrives as any
  window does, a tile arriving, without a turn; where the tile's start
  screen leaves with the press, it turns out as before and the window
  starts arriving when the screen's last part is 75% out, with the windows
  coming forward, or later, when the window comes. A new window beside one
  already there arrives as a tile too, once the others have re-flowed.
  Between the press and the first window, the program's running thing
  arrives in the app bar at once and the loading line runs under it after
  the busy delay; when the platform counts the start as over without a
  window (the program ended, or the platform's own wait ran out; Rekta
  names no time), the line ends and the running thing leaves, and a
  program that runs on is then among the programs in the background. A
  minimised window leaves as a tile leaves (`duration-quick` · `ease-out`,
  90%, a fade), 24px (`slide-distance`) towards its running thing, or
  towards the edge of the place that holds it; restored, the mirror over
  `duration-long` · `ease-landing`. A modal dialog is a sheet over its own
  window only; a dialog that leaves its window usable is a window; a
  tooltip is a floating surface; a window brought to the front has no
  motion of its own. No new token.
- **Focus when the last entry goes** (collections.md, live.md,
  behaviour.md): when no entry of a removable list is left, focus moves
  to the control before the list in the focus order, else to the
  place's focus fallback. `removable()` does it for Delete, the row's
  button and a drag, and gains `focusBefore()` for a control that
  empties the list and hides with it ("dismiss all"). rekta-core does
  not yet (platforms.md).
- **rekta-core's frames follow the display** (core.md): while something
  moves, frames come at the rate of the display that shows the window,
  60, 120, 144 or 240 a second, no longer at a guessed 60 under X11,
  the primary monitor's rate under Windows or the rate of the key
  window's screen under macOS. The
  rate is asked again as each motion starts, so a window moved to
  another display moves at that display's rate. X11 reads it from
  RandR, loaded at run time; Wayland from the outputs that show the
  window. Windows puts up only the parts of a frame that changed, as
  X11 and Wayland do. macOS reports a zoomed window as maximized.
  `rk_stats` gains `hz`, the rate the frames follow.

### Added

- **The large busy line** (data.md "Progress", motion.md "Wait",
  `.rk-busy-large` with `.rk-busy-large-word`, token
  `motion.busy.large-track` = 0.8): the busy line made large, for a long
  wait that holds the whole screen (starting up, signing in, installing).
  A line across the middle of the screen, `busy-large-track` of its width,
  `space-s` (8px) thick, with the word that says what is happening centred
  `space-l` above it, in the size of a navigation title (`nav`, light).
  The busy line's segment passes along it with the busy line's movement
  (`busy-segment`, `busy-from`, `busy-to`, `duration-busy`, linear),
  always from the left to the right, also in a language that reads from
  right to left. Under reduced motion it stands at full width in
  `text-contrast-medium`; under forced colours in `CanvasText`. `<div
  class="rk-busy-large" role="progressbar" aria-labelledby="w"><span
  class="rk-busy-large-word" id="w">starting up</span></div>`, in a host
  that puts the line in the middle. It replaces the beads. At the start of
  a device, where an earlier stage left a mark (a maker's logo, say),
  `.rk-busy-large--start` with `.rk-busy-large-mark` keeps the mark where
  it was, unchanged: the word stands centred at the bottom edge, the page
  padding above it (`space-xl` on a sideways screen, `space-m` otherwise);
  the line runs between the mark's lower edge and the word, centred in
  that space, with the same track, thickness, movement and reduced motion
  as above. Without a mark the place is the same: the mark's area stays
  empty. The host gives the line the whole screen and the area its height,
  in a length, not a percentage; the mark is the host's. A screen that
  comes later keeps the middle. `<div class="rk-busy-large
  rk-busy-large--start" role="progressbar" aria-labelledby="w"><span
  class="rk-busy-large-mark" aria-hidden="true" style="height:
  10rem"></span><span class="rk-busy-large-word" id="w">starting
  up</span></div>`.
- **Own elements** (own-elements.md, `tokens/rekta.fixed.json`): how a
  product builds an element Rekta does not have, as twelve decisions in
  order, each with its rule; how to leave a default without losing the
  whole, and when Rekta changes one instead; and one element worked
  through, a run's timeline, which the showcase draws beside the program
  at work. The fixed measures (a hairline, the focus ring, a mark's
  square, an icon's box and the rest of the lengths that are the same in
  every theme and density) are listed with their rules and ship as
  `fixed` in `rekta.tokens.json` and as `RK_FIX_*` in rekta-core's
  header, the chart's drawing lengths in `rekta.js` with them. `--check`
  fails on a length in `rekta.css` that no entry names at the selector
  and property it is written in.
- **What matters** (typography.md, `.rk-hero`): the one thing a screen
  is there for (a number, a state word, a short sentence) takes the new
  `hero` size, twice the title: light, tabular figures, primary text,
  at most one per screen and never beside a `display`. The showcase's
  typography section shows one and lists the scale.
- **A program at work** (states.md, live.md, navigation.md, colour.md,
  behaviour.md, platforms.md): a program that acts for the person (an
  agent, an automation) is shown by its picture icon and its name,
  never by a colour of its own or a sign for "AI"; what it is doing is
  one word per state (reading, using, changing, suggesting, waiting for
  you; active, failed, done), each on a colour of the status
  vocabulary, in English and German. What it changed says so in a quiet
  line, "changed 14:02 · Writing aid". Its steps are a log: a head with
  icon, name, task, status and age, rows "time · what it did · on
  what", detail in place as a tree item opens, phases and interventions
  as step rows; a task it runs is a running thing in the app bar that
  opens its log. Its steps join the one history: Ctrl/Cmd+Z takes back
  the newest step whoever took it, and the toast names the program.
  `undoStack().do()` takes `by`, the program's name; `entries()` gives
  it back, and an undo's toast keeps such a label's first letter.
  rekta-core keeps no author yet (platforms.md). The showcase's "live
  & undo" lets a writing aid tidy a note.
- **See-through windows** (shell.md, colour.md, motion.md,
  accessibility.md, principles.md): a surface that shows other programs'
  windows draws them opaque, and may let the person see through them: none
  (the default), the inactive ones, or all but full screen, at one of two
  steps named in words, slight or strong. A window and its own dialogs and
  popups count as one; a window in full screen, one kept above all others
  and the active window's dialogs and popups stay opaque. What lies behind
  blurs, as behind glass; every window is opaque wherever glass is (more
  contrast, less transparency, forced colours, the black ground). Turning
  them on brings a hint once: other apps' text can be harder to read,
  since its contrast is no longer measured. Becoming active or inactive is
  a state change. A new token group, `window`: `window-translucent-slight`
  (0.9), at which `text-primary` and `text-contrast-high` keep 4.5:1 on
  `bg` and `surface` over any colour behind, blended as stored sRGB
  values, and `window-translucent-strong` (0.82), as much as glass lets
  through. The words come in English and German. Neither rekta.css nor
  rekta-core draws other programs' windows (platforms.md). While a surface
  of the shell itself (a menu, a panel, a sheet, a start screen) holds the
  keyboard, the window that had it stays the active one, so it does not
  turn see-through and opaque again at every menu. Slight is the default
  step once the person turns see-through windows on.
- **Any ground for a workspace** (shell.md, colour.md, platforms.md):
  the ground behind a desktop's windows may be a picture, a pattern (an
  imprint of tiles, say) or a gradient, the product's choice or the
  person's; plain `bg` stays the default. No words stand on it bare.
  Text on glass keeps its measure over white and black, the limits of
  every ground, so no token and no number changes. Rekta advises on a
  ground and never refuses one, measured as seen (laid over `bg`):
  calm (no more than a quarter of 16 × 9 cells holds more than 3:1
  inside) and grey under glass (the glass over each cell's average
  stays below chroma 0.05); a ground the advice speaks against gets a
  hint once, also said in a polite live region, and the choice stands. A picture
  covers the surface, cropped about its centre or a point it names; an
  accent may come with it, in the product's slot. `rekta.color.js`
  gains `GROUND`, `groundSamples({ data, width, height })` and
  `groundCheck(bands, cells, theme)`; `--check` measures the showcase's
  picture with them in every theme and holds them to a striped and a
  saturated ground, to the edge of a quarter, and to pictures smaller
  than the grid. The showcase's desktop offers a plain ground, the
  picture "sky" (CC0, see NOTICE) and a picture of your own. rekta-core
  has no workspace ground yet (platforms.md).
- **A picture's accents** (colour.md, shell.md): the accents that come
  with the picture sky, `rose` (muted, the default) and `himmel`, are
  the showcase's own, not named accents: the named set stays closed. A
  product may set several accents under names of its own
  (`[data-accent="NAME"]` on the element showing the picture), and
  `build.mjs --check-product` now measures each name as a set of its
  own in every theme its pairs show in (a set on an element carries its
  own pair into a theme it leaves alone), dusk and black included, and
  says a fault with the name; a set's name says nothing of the theme. A
  named accent the person picked wins over the picture's. The showcase's desktop gives sky its
  accent, with the other one as a choice beside it.
- **Dusk, a third theme** (colour.md, platforms.md, behaviour.md,
  shell.md): made from the picture sky and picked by the person beside
  light and dark, never from a system setting; the system's light or dark
  setting picks its variant. Token sets `color.dusk-light` and
  `color.dusk-dark` hold only what changes from light and dark: the
  neutrals (light: `bg` `#f5f9fc`, `surface` `#e4ecf2`, `text-primary`
  `#10181c`, `text-contrast-high` `#475157`, `-medium` `#5a666c`, `-low`
  `#c7d3dc`; dark: `#0e1a21`, `#1d292f`, `#faefef`, `#bdadac`, `#a08e8e`,
  `#3f484e`), glass (the ground at 82%) and shading; status, content fills
  and the accent stay the theme's below. `color.dusk-light-contrast` and
  `color.dusk-dark-contrast` raise `text-contrast-high` and `-medium` to
  7:1 over the contrast sets. The black ground lies over the dark variant.
  "Neutral surfaces" lets a theme made from a picture carry its casts, at
  the same chroma. `rekta.tokens.json` gains the themes `dusk-light`,
  `dusk-dark`, their `-contrast` forms, `dusk-black` and
  `dusk-black-contrast`, and each named accent's pair for them (the pair
  of the theme below); `--check` measures every pair in them, holds every
  theme's neutrals to a chroma of 0.022 (measured to three decimal places,
  as colour.md now says) and dusk's sets to the neutrals, glass and
  shading, and `--check-product` measures a product's accent and codes in
  every theme they show in, saying each fault once with the themes it
  holds in. On the web: `prefs` `theme` `dusk`,
  `:root[data-theme="dusk"]`; the showcase offers it. rekta-core does not
  have it yet.
- **The black ground** (colour.md, platforms.md, behaviour.md): a
  person with an OLED screen may put the dark theme on `#000000`. A
  choice, never the default and never from a system setting; the light
  theme keeps its own. Token set `color.black` holds only what changes
  from `color.dark`: `bg` and `glass` (the ground, as under less
  transparency); surfaces, text, hairlines, shading, status and the
  accent stay the dark theme's, and measure more on black (surface
  1.41:1 against 1.18:1, hairline 2.24:1 against 1.87:1). It lies over
  the dark contrast set alike. `rekta.tokens.json` gains the resolved
  themes `black` and `black-contrast` and each named accent's pair
  for them; `--check` measures both like the themes and holds surface
  and hairline on black at least to the dark ground's. On the web:
  `prefs` `ground` (`normal`, `black`), `:root[data-ground="black"]`,
  and the app bar does not blur there. rekta-core:
  `rk_app_set_black(bool)`; the demo and the showcase offer it.
- **Opener tiles in a side panel** (states.md, tiles.md, motion.md): a
  panel whose areas no longer fit its height may put each area behind a
  tile at its foot, with the area's icon, name and state word. A press
  opens the area's level and never switches; the area is switched in the
  level. The tiles of a grid share one height, one unit or lower, down to
  what they show (107px at the default sizes; the public hook
  `--rk-opener-h`: unset one tile unit, `0` what the tiles show). All
  levels of a panel share one height, the tallest level's content, at most
  the room that shows; a level's top edge starts at its tile's and moves
  up only as far as it needs to end at the panel's foot, and a longer one
  scrolls inside itself. What it does not cover stays visible and out of
  reach, and a press there shrinks it back; the second press of a double
  click on the tile acts on nothing in the level. The level grows out of
  the tile and shrinks back into it ("Growing into a level": resize and
  re-flow, `duration-moderate` on `ease-base`, no new token); focus goes
  into the level and back to the tile at once; under reduced motion the
  level stands at once. Toggle buttons stay for the two to four most
  frequent states, with one action (forms.md). states.md no longer says
  "never tiles" for a side panel; a tile still never toggles. On the web:
  `.rk-opener` with `.rk-opener-name` and `.rk-opener-state`, and
  `.rk-levels` around the panel's content and its levels; `inPlace()`
  grows a level out of a tile that opens it and keeps the content `inert`
  under it instead of `hidden`. The showcase's quick settings have two.
  rekta-core has no opener tiles or levels.
- **A picture in a row** (collections.md): a list whose items may be
  pictures shows a small picture of such an item at its row's leading
  edge, where an icon would stand: a square at `control-height`, cropped
  about its centre, square-cornered, with a hairline inside its edge.
  While it loads and when it cannot be shown, the square stands in
  `surface`, still. The words are two lines, what the item is over where
  it came from and when, and they are the row's name; the picture is
  hidden from assistive technology. On the web: `img.rk-row-pic`;
  `start()` gives one that cannot be shown a transparent pixel for its
  source, as WebKit draws its broken-picture sign over any cover.
  rekta-core has no picture in a row yet (platforms.md). The showcase has
  a list of what was copied.
- **The thin scrollbar** (layout.md): only the grip, no track, square,
  `text-contrast-low` at rest and `text-contrast-medium` under the pointer
  and while dragged, always visible while the content overflows, in a
  gutter of its own of 10px (the grip 2px inside it). Tokens
  `size.scrollbar-thickness` (6px) and `size.scrollbar-grip-min` (11px),
  measured from Chromium's native `thin`. On the web it stays the native
  bar in Rekta's colour, now on every scroller (sheets, side panel,
  session bar, `.rk-float`, palette list, table wrap, split panes and the
  page itself; the section strip and the recent stack keep `none`).
  `--rk-scrollbar` stays the sheet's hook, so no size is named `scrollbar`.
- **An app-bar control whose surface is open** (navigation.md) holds the
  press tint (`hover`) until the surface closes, as a button whose menu
  is open does, and says it is expanded; the tint comes and goes over
  `duration-short` · `ease-base` like every press tint. On the web:
  `.rk-ab[aria-expanded="true"]`, which `menu()`, `palette()` and
  `appbar()`'s "more" already write. The showcase's clock and quick
  settings write it for their month and side panel.
- **A few running things, by last use** (navigation.md, behaviour.md,
  rekta.css, rekta.js): a bar with little room may show at most three
  running things, the one used last first, instead of all of them in the
  order of start: with three, the bar is the recent stack left standing,
  and the rest are reached in the overview and the recent stack. On a
  switch they reorder with the reorder motion. Each may name its program
  instead of its window, with the window's name as its tooltip and in its
  accessible name. On the web: `data-rk-runs="recent"` on `.rk-appbar`;
  the page keeps the controls in their order of use, and `appbar()` gives
  way from the end. The showcase's desktop bar shows it.
- **The control in the middle may step aside** (navigation.md,
  behaviour.md, rekta.js): marked `data-rk-give="aside"`, a clock leaves
  the centre towards the trailing side, by as much room as that side
  leaves free, before a running thing moves into "more". It stays in
  the bar and never moves into "more", and is back in the centre once
  there is room. Without the attribute nothing changes.
- **Hiding a lasting state the person knows** (states.md, behaviour.md,
  shell.md, motion.md, platforms.md): a product may mark, per state,
  that the person may hide it. A quiet × ("hide") after the banner's
  action folds the banner into the app bar's word until the state ends;
  the banner leaves as when its state ends, its room freed, and a polite
  announcement says where the state stays. A new start of the state
  shows the banner again, and so does any state not hidden that starts
  (the banner shows the most severe state that is on and not hidden).
  A state can be hidden only while the app bar says its word (with one
  word, only the most severe state that is on), and hidden it still
  does what it did (a hidden offline state still stops live drawing).
  A halt is never hidden, nor any state the product does not mark, and
  no state where there is no app-bar word to keep it. On the web:
  `banner()` states take `hideable: true`; the handle gains
  `hidden(name)`; the × is `.rk-banner-hide`, made in `.rk-actions`;
  strings `hide` and `bannerHidden` (en, de). Nothing changes for a
  state without `hideable`. The showcase's offline state can be hidden.
  rekta-core has no banner yet.
- **A block to copy** (typography.md): values a person copies somewhere
  else (a version for a bug report, an id) stand in a statement block
  that takes focus as one stop and ends in a quiet hint, "Ctrl+C copies"
  (⌘C on Apple). Ctrl/Cmd+C copies it whole as plain lines; a selection
  in it is copied as anywhere. A toast says "copied". A refusal is said
  at the block: the hint turns into "not copied" in a field error's tone
  for `timing.toast`, said once in a live region, then comes back. Each
  line stays one line, cut with an ellipsis, whole in the overflow tip;
  assistive technology reads the values as they stand.
  On the web: `copyable(el, { toaster, text })`, which writes
  `data-rk-copyable`; `.rk-hint[data-status="error"]` takes the field
  error's tone anywhere; and the strings `copied`, `notCopied` and
  `copyHint` (German "kopiert", "nicht kopiert", "… kopiert").
  rekta-core has no block to copy yet (platforms.md). The showcase's
  "get started" has one with its version and the browser.
- **Sound** (sound.md, tokens): Rekta says when a surface sounds and when
  it is silent, and gives the family as a recipe, not as files. A sound
  is an arrival, an answer or a refusal, never the only sign; one level
  and one switch, on by default; a program's own sound wins. The values
  (base tone, partials, envelope, figures, the factors of silence) are in
  `tokens/rekta.sound.json` and ship as the new group `sound` in
  `rekta.tokens.json`, with `units.frequency`: a generator that stops on a
  group it does not know needs a mapping. `--check` holds sound.md to them
  and every figure to its length and level. The showcase plays the
  figures on a press; rekta.js and rekta-core play none.

### Fixed

- **Under forced colours the lines that stand full without motion are in the
  system's text colour** (rekta.css): with reduced motion or
  `data-motion="off"` the region's loading line, a pending button's line and
  the large busy line were painted in `text-contrast-medium` (the reduced-motion
  colour came later and won); a forced-colours rule after it now makes them
  `CanvasText`, as they are with motion on.
- **A part that leaves while it still arrives** (motion.md "Arriving,
  leaving", `leave()` in `rekta.js`): it leaves from where it stands,
  its opacity and path as at that instant, with the duration and curve
  of leaving. It used to jump to full opacity first and then fade out.
  Under reduced motion it is gone at once, as before.
- **The bar orders the leading side itself** (navigation.md, `rekta.js`):
  next to a centred control the parts of the leading side stand as
  state words, middle line, running things, whatever order the markup
  writes them in. Before, only that order held; with the running things
  before the middle line, the line lay over the clock (about 68 px), also
  in a bar without `data-rk-runs`. `appbar()` sorts them before it
  measures, again when parts are added, in both writing directions; parts
  already in order are not touched. Where the browser has
  `Element.moveBefore()` a focused part moves in place and keeps its
  focus without events; otherwise it is inserted again (blur, focusout,
  focus and focusin fire) and focused again. rekta-core
  has no app bar yet, so it has no such gap.
- **The focus ring of a primary button on a fill** (`rekta.css`): on an
  accent surface it took the turned-over button's words, the accent, and
  sank into the surface (1:1); on a status banner it took on-accent, at
  1.3:1 to 1.9:1. It takes the fill's text colour on both now.
- **A pinned middle line measured while the bar is full** (`rekta.js`):
  next to a control in the middle, `appbar()` read how much room a
  pinned `.rk-ab-mid` needs from its width while the full bar shrank
  it, so it gave too few controls away and cut the line's last words,
  though the line was far below half the bar. It is measured unshrunk
  now.
- **A strip measured while its place turns in** (`rekta.js`): whether a
  pivot or place strip fits was read from its titles' boxes on screen,
  which are narrower while the place is rotated. A strip too long for
  its window then counted as fitting and stopped gliding to the active
  title after a way to another place and back. It is measured in layout
  now. A strip whose last title ends inside its end space no longer
  counts as fitting either: it glides by up to that space, so the last
  title stands clear of it.
- A sideways section's clip cut the focus ring of a control flush with
  its leading edge (a tile, a row, a field, a button, a block). `.rk-sec`
  now leaves the ring's reach (6px, the ring's width plus the largest offset)
  free at that edge, scrolls a focus into view with that reach free above and
  below too, and the section's place in the panorama stays where it was;
  accessibility.md says that a container that clips keeps its children's
  ring whole, platforms.md lists rekta-core's section as still clipping it.
- The dots fade in on `dots-ease-arrive`, with their flight, as
  rekta.css does; data.md and the description of
  `motion.dots.whole-at` named `ease-base`. An implementation that
  followed the docs now fades a dot in on `dots-ease-arrive`; the fade
  out stays on `ease-base`.
- `panorama()` no longer cancels the rest of a wheel gesture at a
  section's end, which took the platform's own answer there away (a
  touchpad's bounce). The section holds its scroll chain while the gesture
  lasts instead (`overscroll-behavior-y: contain`, inline, its own value
  back after), so the gesture still never turns sideways or reaches the
  page, and at the panorama's ends the wheel still falls through.
  layout.md and behaviour.md say the rest of the gesture "stays there"
  instead of "is swallowed" (#150). Only while the section's
  `overscroll-behavior-y` is `auto`: a product's own value (`none`) stays.
- Less transparency also takes the blur from the shading behind the
  recent stack (`.rk-recent::backdrop`), as for a sheet and the scrim;
  platforms.md and colour.md already said nothing blurs there.
- A menu with icons: a picture icon (`.rk-picture`) counts for the shared
  edge like Rekta's icon, and the square of a choice stands in the
  icons' field (or, when an item has square and icon together, every row
  keeps the square's room), so all rows start their words at one edge.

### Documented

- Attention and feedback (motion.md, navigation.md): a window asking for
  attention, or a program not answering, gives its running thing a tag,
  the `warning` square and "waiting" or "not answering", as a state
  change, once; nothing blinks or pulses, and a bar without running
  things says "‹app› waiting" among its state words. An edge or corner
  shows nothing as the pointer nears it. A picture of the screen shows
  no flash. A drop between programs that is refused or cancelled glides
  back. The pointer, the screen magnifier and a visible bell belong to
  the platform.
- The session and the screen (shell.md, motion.md, platforms.md): after
  unlocking, the lock screen leaves as a sheet on every screen at once,
  and the windows come forward from stepping back when it is 75% out,
  about 0.55s in all. Windows that close while the session is left, and
  windows that come back with it at sign-in, have no motion of their
  own. A question of the system itself is a sheet over every screen. A
  screen turning off or on, or changing its resolution, scale or
  rotation, is a whole-look change: a cross-fade, to and from black when
  it turns off and on; nothing turns.
- Workspaces, the overview and the recent stack (motion.md,
  navigation.md, shell.md): a window taken along to another workspace
  stays where it stood while the place turns. An overview of the windows
  is a full-screen place: the windows step back and its preview tiles
  arrive as a place called up; they never travel into their tiles, and
  a start screen that shows the running windows is such an overview.
  Any other full-screen place over the windows (an editor of tiling
  areas, a picker) steps them back too. A shell offers no "show the
  desktop": no words stand on the ground bare, so it holds nothing to
  reach; the start screen does. Moving the focus in the recent stack,
  or pointing at a running thing in the app bar, raises, lights or fades
  no window.
- motion.md, other programs' windows and their geometry: full screen
  entered or left is a resize and re-flow of the window's box, with the
  app bar gliding out or in at the same time; a window that opens in
  full screen opens as any window. A window the person moves or resizes
  follows the hand with no motion of its own; the preview of where a
  dragged window will dock fades in at its target, glides to a new one
  and goes at once on let-go. A window sent elsewhere by a key re-flows
  there, and windows tiled beside a closing one close the gap. While a
  window's picture is hidden in a re-flow, its box takes the average
  colour along the edge of its last picture, never the picture scaled.
- collections.md: a reordered item settles in `duration-moderate`
  after release, as motion.md and `sortable()` have it; `duration-short`
  is only for the others making room while the drag runs.
- navigation.md, "Back with a router of your own": the scroll snapshot
  goes in the layout that holds `.rk-place` (the page only when it
  renders the `main` itself), and a `restore()` still waiting ends with
  the next navigation (`onNavigate`, `routeChangeStart`), in the layout
  and in the page alike, never only with the destruction of a component.
- README: what Rekta is for, in the first lines; "What's in the box" by
  layer: the specification, tokens and icons, the web profile,
  rekta-core, each one implementation among several.
- principles.md: the surfaces in the order shell, app, phone, web, and
  the one sentence on what comes first.
- platforms.md: Rekta as a specification; a glossary of the words the
  docs use (window, screen, pane, place, and the web words: viewport,
  page scroll, hover, back and Escape, `prefers-*`, tab, `<dialog>` and
  the top layer, popover, URL and route, the root, first paint, `.rk-*`
  and `data-rk-*`, `role` and `aria-*`) and what each means on every
  platform; the CSS examples of the product overrides say they are the
  web's; `fluidDimension` is named as Rekta's own token type.
- Tokens: `typography.font-family.sans` and `.mono` and `layer.float`
  describe their rule without CSS words; the CSS output is unchanged.
  states.md's layer table says the same of `layer.float`.
- The six places where a rule existed only as its web mechanism now say
  the rule first, for every platform, and the mechanism after it as "On
  the web: …": the modal surfaces (a sheet, the side panel, the session
  bar, the recent stack: what they hold, shade and close on), the
  stage's height and its jumps (layout.md), the names of classes and
  attributes (data.md, live.md, typography.md, shell.md), role, name and
  focus path (forms.md, states.md, navigation.md), back and the history
  (navigation.md, forms.md), and the browser capabilities named in
  passing (anchor positioning, the top layer, view transitions, hover).
  No rule changes; behaviour.md stays the web contract.

### Contributing

- CONTRIBUTING.md: the noreply identity in a fresh clone, the checks
  before every push, findings as review comments that the author fixes,
  merge commits on GitHub and the branch deleted after.
- `scripts/scan-secrets.sh`: gitleaks, local home paths (in binary files
  too), mail addresses, a private tracker's ticket ids and non-noreply
  identities, in the working tree and in what each commit not yet on
  `main` adds, and the patterns of a local, gitignored
  `.privacy-patterns`, reported by their number only.
  `scripts/scan-secrets.test.sh` plants each case in a throwaway
  repository. CI runs both, without private patterns.
- **`build.mjs --check` holds more:** the 26 colour roles in every colour
  set, each role that left an alias; neutrals at a chroma of at most
  0.022; one live radius; one height per density; the nine sizes and four
  weights, `hero` twice `title`, `display` twice `nav`, nothing under
  12px, and every `font-size`, `font-weight` and `border-radius` in
  `rekta.css` a token; every line in `rekta.css` one of the five that
  structure data, or a read of the hairline colour that draws no edge; the
  see-through windows' contrast over every colour behind; the sound's
  figures. Nothing of Rekta's own reads a deprecated token. It fails when
  a token group of `rekta.tokens.json` reaches neither the stylesheet nor
  the resolved JSON, when a link to a heading in README.md or docs/ does
  not resolve, and when a file other than README.md, NOTICE, the changelog
  and the build script names another design system. For that it reads the
  files git tracks or would add, so `--check` needs git and a git checkout
  now; the plain build still runs from a source archive.
  `status-error-full` is held to 3:1 like every status mark, no longer to
  4.5:1 as a button's words.

## 0.6.0 — 2026-11-02

The reports #87–#157 on 0.5.0: motion, controls, layout and parity,
accessibility, colour and the patterns of a whole system's surfaces (a
launcher, a lock screen, notifications, windows). Rekta is one language
for every surface; a pattern describes its main case, and a product may
deviate where it keeps Rekta's rules (principles.md). Declined: #146,
#150, #153; deferred: #155. Open points: #159; rekta-core's parity with
the web: #160. And rekta-core: what was left after #35 (#84).
rekta-core's soname follows the minor version (`librekta.so.0.6`), so
apps linked against 0.5 relink.

### Changed (may need a change in an app)

- **A split's detail slides only after a real advance.**
  `rk_split_set_detail_shown(true)` slides sideways only when no item
  showed before; the first display and the same item shown again stay
  still. A next item slides with `rk_split_reveal(split, dir)` (or a new
  `.pulse` on a declared `RK_SPLIT`), from the side of travel.
- **Contrast is the user's preference.** `data-contrast` on the root is
  now the more-contrast switch (`more`, `normal`; unset follows
  `prefers-contrast`), with the colour sets `color.light-contrast` and
  `color.dark-contrast` (every text pair at 7:1, opaque glass, a 2px
  frame on status tiles, a destructive button's words in ink). A page
  that used `data-contrast` for its own purpose renames it (#156).
- **A grid of tiles that open is one tab stop** with `Rekta.grid(el)`
  (`start()` calls it): the arrows move by position (#129).
- **Letters jump** in a select, a long list, a tile grid, a tree and a
  menu; letters typed within `timing.type-ahead` form one prefix (#134).
- **`disable()` on an app-bar control** keeps it focusable, greys glyph
  and word, puts the reason in its tooltip and a hidden description; in
  "more" it is a disabled item naming the reason (`cannotAct`) (#126).
- **`confirm({ safe: 'cancel' })`** marks its `ok` button destructive
  (`data-status="error"`); `sheet()` and `guard()` mark their discard
  button the same; core has `RK_BUTTON_DESTRUCTIVE` (#101).
- **Key hints** are written one way: Ctrl, Alt, Shift, Meta, then the
  key, joined by "+"; Apple's symbols ⌃⌥⇧⌘ without a separator; Meta
  outside Apple is "Win" or "Super" (`keyMeta`) (#141).
- **Inputs with `aria-disabled="true"`** look disabled; a stepper and a
  drop zone refuse (#108). Selected text takes the accent and the caret
  the text colour (#136).
- **Floating surfaces follow one rule:** `size.tip-gap` from their
  control, `space-m` from the window edge, the side with room, clamped,
  and they scroll when longer than the window; `data-rk-align`, a
  place's `align` and `rk_menu_set_align` centre them (#115 #131).
- **`scrollState().restore()`** returns `{ pending, cancel }` and waits
  up to `timing.restore` (5s) for the content (#102).
- **A sheet answers when it starts to leave**; a close request while it
  leaves only finishes it; focus returns after it has gone (#124).
- **Sparklines** draw a fixed 2px line, inset 1px; a single value lies
  flat at the bottom (#116).
- **Motion:** `motion.transform.turnstile-angle` is a deprecated alias of
  `turnstile-out-angle`; app-bar controls only fade; reflow moves
  without scaling; a live tile's news is staggered by `duration-greet`
  (#88 #111 #113 #117 #118 #107 #122 #148 #143).
- **The accent has a rule with numbers** (#97): 3:1 on bg and surface,
  on-accent 4.5:1 (7:1 under more contrast), and apart from status: 0.09
  OKLab from every status colour, 0.05 under protanopia and deuteranopia,
  its hue 20° from each status hue unless its chroma is below 0.05.
  `--check-product` checks a product's accent and fails one that breaks
  it. rekta-core's text on a custom accent is the ground or the ink,
  whichever holds more contrast.
- **`data-accent` on the root is Rekta's** (prefs `accent`, the named
  accents). A page that used it for its own purpose renames it.
- **Tiles arrive** (#144): a tile building in rises `arrive-distance`
  (32px) over `duration-long` on `ease-landing` and is whole after
  `duration-short`; tiles follow one another `duration-greet` apart, four
  steps at most (`--rk-i` 0–3). The arrival window is 3 × greet + 2 ×
  long + 50ms.
- **A panorama never ends flush on a section's edge** (#147): the gap
  between sections changes a little, never below `space-m`, so at least
  `space-xl` of the next section shows.
- **An app bar with a centred control** (`data-rk-align="center"`) has
  two sides, each giving away only its own controls (#120); running
  things (`.rk-ab-run`) go into "more" before any command (#98).
- **rekta-core's title bar** (#95): window buttons `touch-target` wide (44,
  was 46), maximize and restore glyphs, the name in `text-contrast-high`
  while another window is active; `rk_strings.restore` is a new word
  after `plural`.
- Tiles three and four units wide (`.rk-w3`, `.rk-w4`) take a compact
  grid's whole row (#94). `tileUpdate()` also peeks a part marked
  `data-rk-peek` (#120). rekta-core's date cell is `size.day-cell`
  (36px, unchanged) (#127).

### Added

- `rk_split_reveal(split, dir)`: 1 from the trailing side, -1 from the
  leading side, 0 a replace; declared `.reveal` with `.pulse`.
- More of core's words in `rk_strings` (at its end): month and weekday
  names, the status words, a list's count, the window buttons, a drop's
  default name. Counts have plural forms (`rk_plural`, a `plural`
  callback, English by default; a word given in any form is the app's in
  all of them).
- `rk_format_number(out, size, v, compact)`, the web's `number()` in C:
  decimal sign, digit groups (with CLDR's minimum grouping digits) and
  compact forms from `rk_strings`; sliders, steppers and counts use it.
- `test/words.sh` also catches counts and figures written with printf;
  46 words come from the table.
- Motion tokens: easings `turn-out`, `turn-in`, `in-out`; turnstile out
  and in angles, reach, row and flush; peek travel, flip angle;
  `motion.proportion.*`, `motion.heft.*`; durations `greet` and
  `beads`; `busy.*`, `dots.*`, `beads.*`. `.rk-dots--beads`,
  `data-rk-motion="inline"`. `--check` holds every keyframe stop and
  curve to its token (#88 #107 #117 #118 #122 #143 #148).
- `.rk-btn[aria-pressed]`, a toggle button, with `.rk-btn-state` (#140).
- `.rk-facets`, a filter bar the build gives a container query
  (`data-rk-narrow`); `pivot()` measures it (#99).
- `.rk-status-region`, a polite live region for status lines (#114).
- Tokens `size.tip-gap`, `timing.restore`, `timing.type-ahead`,
  `typography.metrics.ascent` and `descent` (#112 #115 #102 #134).
- Preferences `contrast` and `transparency` (`data-transparency="reduce"`
  or `prefers-reduced-transparency`: glass becomes the ground) (#156).
- `rk_app_set_contrast`, `rk_menu_set_align`, `RK_TIMING_TYPE_AHEAD`;
  core lists and tables jump by letter, trees by prefix (#156 #131 #134).
- `virtual({ text })` names a row's text for letter jumps (#134).
- Strings `keyMeta` and `cannotAct` (#141 #126).
- `--check` measures text on glass against all white and all black, a
  tag in an ink toast, and rejects `any` in the declarations (#130 #139
  #104).
- **Colour:** named accents (`tokens/rekta.accents.json`: ink, teal,
  steel, violet, mauve, pink, magenta; `data-accent`, prefs `accent`,
  `rk_app_set_accent_named()`) (#151); an accent derived from one colour,
  `build.mjs --accent COLOUR` (#152); `dist/rekta.color.js` with the
  colour rules (#97); `.rk-accent-surface` (#154); content fills for a set
  of tiles without a status (`data-rk-fills="content"`, `data-rk-fill`,
  tokens `content-*`, off under more contrast, never beside a status;
  `rk_tile_grid_set_content`, `rk_tile_set_content`) (#157).
- **Shell patterns:** the side panel (`.rk-sheet--side`) and choosing in
  place (`inPlace()`) (#90); a notification centre and `removable()`,
  `rk_list_on_remove` (#91); the level indicator, `toaster().level()`,
  `rk_window_level`, `indicate()` in the app bar's middle, both on
  `timing.level` (1.5s) (#92, #120); picture icons, `.rk-picture` (#93);
  the launch tile (`.rk-launch`), `size.tile-icon`, `size.tile-icon-large`
  (#94); notifications from other programs in toasts (`edge`, `title`,
  `icon`, `picture`, `open`) (#121); the preview tile and the recent stack
  (`.rk-tile--preview`, `dialog.rk-recent`) (#123); a month to look at
  (`.rk-month`, `rk_month()`) (#127); a menu's second level in place and
  an icon per item (`.rk-menu-level`, `rk_menu_set_icon()`) (#128); the
  session's actions (`.rk-sheet.rk-session`) (#132); the display type
  step (`typography.size.display`, `.rk-display`, `RK_TEXT_DISPLAY`) and
  the lock screen (#142).
- **Icons:** maximize, restore, speaker, speaker-muted, microphone,
  microphone-muted, wireless, bluetooth, battery, music, previous, next:
  63 in all (#95, #138).
- **Motion:** places called up turn at half the pace (`data-rk-called`,
  `rk_controller_set_called()`) (#133); the carried title
  (`data-rk-carry`, `rk_view_set_carry()`, `turn` `carry`) (#145); the
  gesture hint, `nudge()` and `rk_view_nudge()` (#149); tokens
  `easing.landing`, `arrive-distance`, `nudge-distance`,
  `step-back-scale`, `step-back-brightness` (#89, #144, #149).
- `--check-product` fails a font loaded from another server: the family
  is a product slot (#96).
- **The showcase shows everything** (the GitHub Page): a new "system"
  section, a small desktop (window buttons, an app bar with running
  things, a centred clock and its month, volume keys, a notification
  centre, toasts from other programs, quick settings in a side panel, the
  session, a lock screen, the recent stack), a place "all apps" called up
  at half the pace (launch tiles, content fills, the accent surface), and
  the wave-1 parts it lacked (facets, a status region, beads, inline
  motion, letter jumps, a disabled app-bar control).

### Fixed

- Pivot tabs inherit the font (#100); `Word` is `never[]` where it must
  be (#104); segment joints (#109); the select's chevron is stroked like
  the combobox's (#135); a tag in an ink toast shows its square (#139).
- Pivot titles sit on the baseline (#112); floating surfaces never leave
  the window (#115); a sheet's shading fades in and out with its curve;
  `confirm`'s ok is no longer turned into cancel (#124); the mark is
  ink (#106).
- Inactive places in the phone app bar reach the contrast of text on
  glass (#130); a tooltip shown by a tap hides on lift (#126).
- The arriving item of a turnstile is whole at 35% as documented; core's
  busy line follows the web's path and stays still under reduced motion
  (#88 #113).
- The showcase's sample accent read as "done" (0.038 from success); it
  is now `#1a6680`, and the accent form says why it refuses a colour.
- rekta-core: a tap that ends a leaving sheet no longer reads a freed
  view (found by ASan).
- A disabled place in a compact app bar keeps the disabled colour,
  current or not (#137 by jay23606, in #162).
- The panorama's mark: at its start it is the first section, however
  narrow the sections (#164); a jump by key keeps its target marked for
  the whole glide instead of falling back to the old section (#165).
  behaviour.md states the rule.

### Documented

- motion.md: a place change in detail, a live tile's news, the app-bar
  controls; data.md: busy, dots and beads.
- The minimum pending time at a button (#110); a select's list (#135);
  caret and selection (#136); disabled per control (#108); writing a key
  (#141); tags in toasts (#139).
- "until" and "since" (#125); share bars in rows (#105); a place name's
  markup and that it turns with its place (#103); toasts with the same
  key (#87).
- Text on glass and more contrast (colour.md, accessibility.md,
  platforms.md); a grid of tiles and typing to filter or jump
  (navigation.md); the tooltip exception for disabled controls
  (forms.md).
- principles.md: one language for every surface, and what a product may
  deviate from.
- colour.md: the accent (apart from status, named, derived, chosen by
  users, the accent surface) and content fills; tiles.md: content fills,
  the launch tile, the preview tile, sizes up to 4 × 2.
- motion.md: other programs' windows, the windows stepping back, the
  side panel, choosing in place, the level indicator, a place called up,
  the carried title, the gesture hint; layout.md: never flush at the
  edge.
- shell.md: window buttons, picture icons, the ground of a workspace,
  the session, the lock screen; live.md: a notification centre;
  states.md, navigation.md, forms.md and typography.md for the patterns
  above; platforms.md: what rekta-core does not draw yet.

Still English in core: the date box's empty "yyyy-mm-dd" and its field
order.

## 0.5.0 — 2026-10-19

Reports #67–#83 on 0.4.0, and rekta-core caught up with the web (#35).
rekta-core's soname follows the minor version (`librekta.so.0.5`), so
apps linked against 0.4 relink.

### Changed (may need a change in an app)

- **A toast's window is wall-clock time** (#67): it runs against a
  deadline, so a busy page or a background tab no longer stretches it.
- **A same-key toast tells the previous `onEnd` `'merged'`** when it
  brings its own (#68); add `merged` next to `undone` where an app
  completes the action in `onEnd`.
- **A pending button keeps every variant's look** (#73): one exception in
  the disabled rule instead of repainting primary and error; `--quiet`
  no longer grows a frame.
- **An open sheet keeps the scrollbar's room as padding** (#75):
  `:root` gets `padding-right: var(--rk-scrollbar)`, which `sheet()`
  measures, instead of `scrollbar-gutter: stable`.
- **A wide facet row is at most as tall as the window** under
  `--rk-stage-top` and its facets scroll within themselves (#80).
- **`places()` keeps scroll offsets by box** (id, `data-rk-scroll`,
  else order) and includes a wide facet row and its facets (#82).

### Added

- Toasts: `release()`, `setText(text, { announce })`, `remaining` and
  `held` that follow the clock (#69, #70). Banner: `set(name, true,
  { text })` and `update(name, text)` for a state that is on (#71).
- `sheet()` takes Escape on its `keydown` while there is something to
  lose: Escape, Escape, Escape never closes it without asking (#72).
- `appbar()` lays out again when a child grows (the live word), on a
  pinned `.rk-ab-mid`, and once fonts load (#74); `.rk-ab-mid` lays out
  several parts and can be pinned (#78, #79).
- `pivot()`: `select('name')`, `sync()`, `chosen`, `gone`; facets that
  come and go keep one tab stop (#81). The wheel over a wide row below a
  title block scrolls the window first (#80).
- `scrollState(root)` for routers of their own (#82).
- `tokens/rekta.hooks.json`, shipped as `hooks` in `rekta.tokens.json`;
  `--check` holds the docs' table to it (#77).

### rekta-core (#35: one design with the web)

- **Its words are the app's** (web #16): `rk_strings` and
  `rk_app_set_strings()`, English by default with the web catalogue's
  keys (undo, redo, undone, ok, cancel, choose, back, move, on, off);
  `make test` fails when such a word is written anywhere else.
- **Domain colour codes** (web #33): `rk_app_set_series()`, held to the
  web's product rules (3:1, 0.09 apart under protan and deutan, ported
  to C); `rk_tile_set_code()`, `rk_row_set_code()`; declared `.code`.
- **Product overrides** (web #11): `rk_app_set_metric()` for
  `RK_TILE_UNIT` and the new `RK_PIVOT_WIDE`, `rk_app_set_timing()` for
  `RK_TIMING_TOAST` and the new `RK_TIMING_STALE`; `size.pivot-wide` and
  `timing.stale` are in `rk_tokens.h`.
- **Facets side by side** (web #12, #24): `rk_pivot_set_wide()`,
  `rk_pivot_is_wide()`; declared `.wide`.
- 285 exported functions (9 new); `rk_ui` and the enums grew at their
  end only. Still English: the date picker's month and day names, the
  status words, item counts, a drop's default words; locale-aware
  numbers are not there yet.

### Documented

The five recipe and comment fixes of #76; one rule for on/off controls,
acts at once or waits for "save" (#83).

## 0.4.0 — 2026-10-19

Reports #36–#65, from products built on 0.3.0: Rekta Design in apps with a
framework router and a server. rekta-core is unchanged apart from its
version: its soname follows the minor version (`librekta.so.0.4`), so apps
linked against 0.3 relink.

### Changed (may need a change in an app)

- **A nav pivot turns only with `places()` or `pivot(el, { turn })`** (#40).
  A facet pivot no longer refers to the turn, so a bundle that only uses
  `pivot` drops it (6.0 → 4.0 KB gzip). A nav pivot without either now
  slides like a facet pivot.
- **`pivot()` owns `hidden` on its panels one facet at a time, from the
  start**; wide, it shows every panel with `data-rk-reveal` and leaves
  `hidden` alone (#36).
- **Counting strings are plural forms** (#54): `undoWindow`, `selected`,
  `guardText`, `updatesWaiting` and `needAttention` are
  `{ one, other, … }`, picked with `Intl.PluralRules`. A function given to
  `setStrings()` still works.
- **The banner's time line is the state's real start** (#47): kept per
  state from `set(name, true)`, or the `since` given; `since: false` shows
  none.
- **Places in the app bar hide the places' top strip** (#50) through
  `:root[data-rk-places]`, which `appbar()` writes; pinned controls move
  into "more" while the places show.
- **A sheet is sized against the viewport** (#61), so it spans a phone
  whatever the scrollbar gutter.
- **`.rk-title` breaks long words** (`overflow-wrap: anywhere`, #58): its
  narrowest width is now one character, so a title in a flex row breaks
  inside a word where it used to widen the row. Give such a row's title
  `min-width: max-content` (or `flex: none`) to keep the old behaviour.
  (Listed here after the release; #76.)
- **The showcase's light zones 1 and 3** moved to `#5489b6` and `#7d8d5e`
  (#52), 0.09 apart under tritanopia too.

### Added

- `strip(el)` for a router's strip of links, `arrive(el)` exported,
  `pivot()`'s `select(i, { silent })`, `layout()` and `turn` option; lengths
  in any form (`calc()`) (#37–#42).
- Toasts: `windowMs`, `onEnd(reason)`, `status`, and the toast's
  `setRemaining(ms)`, `remaining`, `held`, with `rk:toasthold` (#45, #46).
- Focus fallback: `start({ focusFallback })`, `[data-rk-focus-fallback]`,
  then `h1`, `main` (#43).
- Banner remedy as a link: `action: { label, href }` (#47).
- App bar: `data-rk-priority="pinned"`, key hints apart in "more",
  `data-rk-places`, `.rk-place-name` (#48–#50).
- `sheet(dialog, { dirty })`: unsaved input asks in the sheet before it
  goes; `.rk-sheet-close` (#59, #60).
- Buttons: `.rk-btn[data-status="error"]` for destructive actions,
  `.rk-btn--icon`, and a pending button keeps its colours (#63–#65).
- Data: `.rk-meter[data-rk-code]`, the share bar `.rk-shares` (#51);
  `.rk-figures` for a status region (#57); `.rk-clamp` for a long title
  (#58).
- TypeScript declarations: `dist/rekta.d.ts`, `dist/rekta.strings.de.d.ts`,
  `types` in `exports`, and `./strings.de.js` exported (#53).
- `--check`: declarations match the exports, counting strings have `one`
  and `other`, a destructive button's words hold 4.5:1.

### Documented

The keys Rekta takes, per layer and component, and that app handlers skip
`defaultPrevented` (#44); a facet in the address (#55); a growing live list
(#56); the status region (#57); a long main title (#58); a form in a sheet
and a visible way out (#59, #60); the error summary's markup (#62).

### Fixed

- The showcase's reminder said "in 2 days" for a date three days ahead
  after 21:00: it counts calendar days now.

## 0.3.0 — 2026-10-18

### Breaking (rekta-core: declared first)

The declared UI is now the way to write a rekta-core app, and the view tree
the public foundation under it. The experiment's separate `rekta_ui.h` is gone:
everything is in `rekta.h`.

| Was | Now |
| --- | --- |
| `rk_align` began with `RK_ALIGN_START` | it begins with `RK_ALIGN_AUTO` (a column stretches, a row keeps to the start): every value moved by one, so rebuild |
| `rk_confirm` returned nothing | it returns the sheet, so the app can dismiss it before the answer |
| `#include "rekta_ui.h"` | `#include "rekta.h"` |

### Breaking (rekta-core: the API review)

An independent review held rekta-core to modern library practice and to how
it feels to use. Its API is now smaller in concepts and says what it means;
apps change as follows (`man rekta` has the whole API):

| Was | Now |
| --- | --- |
| `rk_button_set_disabled(b, reason)`, `rk_control_set_disabled` | `rk_view_set_enabled` on any view, with `rk_view_set_tooltip` for the reason |
| `rk_menu_set_disabled` | `rk_menu_set_enabled` |
| `rk_menu_set_check(menu, i, -1/0/1)` | an `rk_checkmark`: `RK_CHECKMARK_NONE`, `_OFF`, `_ON` |
| `rk_app_after(ms, repeat, fn, user)` | `rk_app_after(ms, fn, user)` once, `rk_app_every` again and again |
| `rk_app_on_change` returned nothing | returns an id for `rk_app_cancel` |
| `rk_window_do(w, label, run, undo, user, free)` | `rk_window_do(w, &(rk_action){ .size = sizeof(rk_action), ... })`; each window has its own history |
| `rk_window_choose_files(w, accept, bool, ...)` | `RK_CHOOSE_ONE` or `RK_CHOOSE_MANY` |
| `rk_field_set_hint(f, text, error)` | `rk_field_set_hint` and `rk_field_set_error` |
| `rk_view_set_rule(v, top, bottom)` | `rk_view_set_rules(v, RK_RULE_TOP \| RK_RULE_BOTTOM)` |
| `rk_list_selected` | `rk_list_is_selected`; `rk_list_item` starts with `size` |
| `rk_tree_open(t, item)`, item -1 for all | `rk_tree_set_open(t, item, open)`, `rk_tree_set_all_open` |
| `rk_split_show(s, detail)`, `rk_split_sideways`, `rk_split_detail_shown` | `rk_split_set_detail_shown`, `rk_split_is_sideways`, `rk_split_is_detail_shown` |
| a table's sort as a direction 1 or -1 | `rk_sort` (`RK_SORT_NONE`, `_ASCENDING`, `_DESCENDING`); column flags `uint32_t` |
| `rk_column`, `rk_row` (stacks) | `rk_vstack`, `rk_hstack`; "row" is a hairline row, "column" a table's |
| `rk_pivot_add(pivot, controller)` | `rk_pivot_add(pivot, title, view)` as the panorama's; `rk_pivot_add_controller` |
| `rk_progress_set` | `rk_progress_set_value` |
| `rk_view_hidden`, `rk_app_reduced_motion` | `rk_view_is_hidden`, `rk_app_is_reduced_motion` |
| `rk_app_stats(s, reset)` | `rk_app_stats(s)`, `rk_app_stats_reset()` |
| `rk_control_value` of a date as yyyymmdd only | also `rk_date_value(d, &y, &m, &d)`, `rk_date_set_value` |
| `*_COUNT` members of public enums | gone; the library keeps its own counts |
| testing calls in `rekta.h` | in `rekta_test.h` (still exported) |
| `rk_view_find` by name or a button's label | by name; a button's name is its label, or its icon alone |
| a view already in a tree needed `rk_retain` to move | `rk_add` and `rk_insert` move it |
| `rk_window_create` returned a reference | the window belongs to the app until it closes; the pointer is borrowed |
| constructors could return `NULL` | never: out of memory the library aborts |
| apps padded a place's page by hand | places set a page in, as a pivot sets its facets in |

### Added

- **Facets side by side.** From `size.pivot-wide` (a new token, 1300px,
  a product decision) a pivot's facets show side by side as panorama
  sections; the strip is a jump list that glides to a facet and follows the
  scroll (`pivot()`, `data-rk-wide`). Narrower, one facet at a time again.
- **Product overrides** are documented as the way to make Rekta Design a
  product's own (`docs/platforms.md`): the accent per theme, the toast and
  stale timings, the tile unit, `size.pivot-wide`, density as a user
  setting, and what must not be overridden.
- **rekta.js speaks the product's language.** Every word it shows or says
  comes from `Rekta.strings` (English by default; `start({ locale,
  strings })`, `setStrings()`, `setLocale()`), chart figures and live
  times follow the locale (`number()`, `locale()`), and a German catalogue
  ships as `rekta.strings.de.js` (`?lang=de` in the showcase). `--check`
  fails on a phrase written outside the catalogue.
- **A domain's colour code.** A product may set `--rk-series-1` to `-8`
  per theme for colours its users already read as information (heart-rate
  zones, say): small marks only, never text or a tile; `chart()` series
  take `code: N`, `.rk-tag[data-rk-code]` a coded square;
  `build.mjs --check-product` holds the values to 3:1 and to colour-blind
  separation. The showcase shows five heart-rate zones.
- **Places in the app bar on a phone** (`.rk-ab-places`, opt-in, up to
  five): the top-level places in the thumb's reach, commands in "more",
  back first, the router marking the place you are in.
- **Facets side by side** keep the chosen one while it is whole in sight,
  and Tab from the strip goes into it.
- **Smaller additions:** `.rk-ab-mid` (the app bar's middle), `.rk-statement`
  (a statement block on the ground), the message tile's length limit,
  `--rk-toast-left` (the countdown line, public), `data-rk-reveal` (the way
  out of `hidden`), `data-rk-measured`, a row sparkline's colour and size.
- `rekta.js` imports without a DOM, so pages that render on the server can
  import it; `--check` imports it in plain Node.
- `build.mjs --check` reports the statuses' separation under tritanopia
  (not a failure; `docs/accessibility.md` says why), and fails when the
  version in `package.json`, `rekta.js`, rekta-core, the flake and the
  newest changelog heading disagree.
- **rekta-core: declared UI.** A window given `rk_window_desc.build` (with
  `.user`, and `.on_key` for keys nothing focused takes) calls it to know what
  to show: macros for every view, collection, menu and controller (`RK_TILE`,
  `RK_VSTACK`, `RK_TABLE` with `RK_COLUMN`, `RK_TREE` with `RK_ITEM`,
  `RK_PLACES`, `RK_PIVOT`, `RK_PANORAMA`, `RK_SHEET`, `RK_CONFIRM`, `RK_HOST` for
  a view made by hand) fill `rk_ui` descriptors. Every declared window builds
  again after each event, timer, post and close the library hands the app, and
  only what differs reaches the views, with the motion each change means: what
  goes leaves first, what comes enters, the rest reflow, a place turns, a tile's
  new value peeks in. Nodes are matched by `.key` or `.id` (`RK_ID(n)`), else by
  place. Bound values (`.on`, `.chosen`, `.number`, `.day`, `.buffer`, `.open`)
  show what the app holds after every build; given ones (`.value`, `.input`)
  are set again only when the declaration moves them. `.version` skips
  unchanged scopes, `.change` picks a transition (`RK_UI_IN_PLACE` for none),
  `rk_ui_fmt` formats text for a build, `RK_OPTIONS` passes a static array,
  `rk_ui_view` and `rk_ui_update` join declared views and trees made by hand.
  Fields a kind does not read, duplicate keys, scopes left by a `return` and
  sheets the user closed but the build opens again are said through the log.
  The demo, `hello.c` and `navigation.c` are declared; the demo is about a
  fifth shorter and draws its storm phase as fast as before.
- **rekta-core: every property changes in place.** Setters for what could only
  be set when made: `rk_label_set_style`, `rk_button_set_label`,
  `rk_control_set_label`, `rk_control_set_options`, `rk_control_set_range`,
  `rk_field_set_label`, `rk_field_set_placeholder`, `rk_icon_set`. Parts change
  where they stand: `rk_panorama_insert`, `_remove`, `_set_title`,
  `_set_width`; `rk_pivot_insert_controller`, `rk_pivot_remove`;
  `rk_table_insert_column`, `_remove_column`, `_set_column`; `rk_tree_move`;
  `rk_view_reorder` puts children in order without taking them out, so focus
  stays. Hooks for what the user did: `rk_places_on_back`,
  `rk_pivot_on_change`, `rk_controller_on_dismiss`, `rk_split_on_back`.
- **rekta-core: from the API review.** Disabled views with a reason: any view
  can be disabled (`rk_view_set_enabled`), greying it and everything in it,
  and a tooltip (`rk_view_set_tooltip`) floats after `tip-delay` or on keyboard
  focus. Misuse is said instead of passing silently or corrupting memory
  (`rk_app_set_log`): a setter on the wrong kind of view, a descriptor without
  its size, a call from another thread, an unknown icon, a pointer that is no
  object or already freed. Lists keep their selection by item
  (`rk_list_set_key`) and say it (`rk_list_selection`, `rk_list_active`,
  `rk_list_select`, `rk_list_clear_selection`); rows change in place
  (`rk_row_set`), menus are built again (`rk_menu_clear`), tree items are
  removed, renamed and carry the app's data. `rk_controller_embed` puts a
  controller inside another's views; `rk_confirm` asks a question in a sheet;
  `rk_field_set_secret` makes a password field; custom views move with the
  design's motion (`rk_view_animate_value`, `rk_view_value`) and set the
  pointer (`rk_view_set_cursor`). No fixed limits remain (10,000 tiles, 600
  children, nesting animation blocks); a relayout draws only what changed and
  measures each view once per pass; each source compiles on its own
  (`make modules`, in CI). The keys F1 to F24 and Insert arrive on every
  platform.

- **The reference gallery**: `core/test/gallery.c` and `test/gallery.mjs`
  draw the same thirteen specimens (button, checkboxes, toggles, segments,
  fields, slider, progress, rows, a tile, a drop place) with rekta-core and with
  rekta.css, light and dark, and CI holds them to each other: the frame's
  size, where the ink lies, the solid colours, and the shape at a quarter of
  the size. A report shows each pair side by side. The first run found four
  places where core had drifted from the specification, fixed below; the web's
  checkbox, the browser's own at first, is now drawn as core draws it.
- **rekta-core: packaging**: `make shared` builds `librekta.so.0.3`
  (`librekta.0.3.dylib`, `rekta.dll`; `build.bat shared` with MSVC), built with
  hidden visibility so it exports only the header's `RK_API` functions;
  `make abi` holds it to that and runs a program against it. `make install`
  adds the shared library and `rekta.pc`; `core/test/install.sh` installs into
  a fresh prefix and builds an app through pkg-config, shared and static. The
  Nix package installs the same.
- **rekta-core: notifications** (`rk_app_notify`): a title and a body from the
  system. On Linux they go to `org.freedesktop.Notifications` over D-Bus from a
  thread of their own, with the body escaped for servers that read markup and
  the app's id as the desktop entry; on Windows a balloon (a toast on 10 and
  later) from an icon in the notification area; on macOS through
  `UNUserNotificationCenter`, loaded at run time, for apps in a bundle. Tested
  end to end on Linux by `core/test/platform/desktop.sh`.
- **rekta-core: X11 follows the scale while the app runs**: when the desktop
  changes `Xft.dpi`, each window keeps its logical size in the new number of
  pixels (`core/test/platform/scale.sh`). X11 has one scale for the screen; no
  desktop publishes one per monitor, so there is none to follow.
- **rekta-core: files dragged in, and a place to drop them** (`rk_drop`), as
  the web's `.rk-drop`: a 2 px dashed text-medium edge that turns solid, in the
  text colour over the hover fill, while files are over it; a filter by
  extension or family (`image/*`); the app hears the files taken and those
  refused. New events `RK_EVENT_DRAG_ENTER`, `_DRAG_MOVE`, `_DRAG_LEAVE` and
  `_DROP` (with `files`, `nfiles` appended to `rk_event`): the view under the
  pointer that takes `DRAG_MOVE` gets the drop, and files dropped where none
  does are refused. `rk_window_choose_files` asks the system's file chooser,
  filtered as the drop place is, and answers later; a click on the drop place
  opens it. On Linux it asks the desktop portal over D-Bus (libdbus looked up
  at run time), else zenity or kdialog (tested end to end by
  `core/test/platform/chooser.sh` against a stand-in portal); on Windows the open
  dialog (comdlg32 looked up at run time); on macOS an `NSOpenPanel` as a sheet. Files come in on every platform: XDND 5 on
  X11 (tested end to end under Xvfb by `core/test/platform/x11.sh`), the data
  device on Wayland, an OLE `IDropTarget` on Windows (ole32 and shell32 looked
  up at run time) and `NSDraggingDestination` on macOS.
- **rekta-core: rows the user puts in order** (`rk_rows_set_sortable`), as
  the web's `sortable()`: a grip on each row; dragged 4 px a row lifts (bg and a
  1 px text-medium edge, no shadow) and follows, the others step aside over
  `duration-short`; let go, every moved row glides to its place over
  `duration-moderate`. Space picks a row up, Up/Down move it, Space puts it
  down, Escape puts it back, Alt+Up/Down moves it at once; `rk_rows_move`.
- **rekta-core: a split** (`rk_split`), as the web's `.rk-split`: sideways
  (760 px wide in a window 481 px tall or more) a list beside its detail with a
  hairline and a 9 px handle that drags the list's width (pane-min each at
  least, four tiles at first, Left/Right by `space-m`, Home/End, a double click
  resets; the app remembers the width through `rk_split_on_resize`); a new
  item's detail slides in. Compact one pane at a time, turning as a place does,
  the detail with a crumb back; Escape goes back too.
- **rekta-core: a tree** (`rk_tree`), as the web's `.rk-tree`: rows at the
  density's height, a level indented by `space-m`, a chevron that turns as a
  branch opens over its height (`duration-short`, closing in 0.7 of it), the
  selection as the accent fill. The web's keys and pointer: Right and Left open
  and close or go in and up, `*` opens the siblings, a letter jumps; a click on
  the chevron or a double click opens or closes. A key that moves the active row
  of a tree or a list now shows the focus ring, as after Tab.

- **rekta-core** (`core/`): Rekta Design as native views in C for
  Windows (Win32), macOS (Cocoa) and Linux (Wayland first, Xlib as the
  fallback), with no dependency
  beyond the system and a vendored `stb_truetype.h`. One header
  (`core/include/rekta.h`) with a clean ABI: opaque reference-counted
  objects, size-prefixed descriptors, 32-bit enums, callbacks with a user
  pointer. Windows, controllers and views composed as in UIKit; column,
  row, tile-grid and overlay layouts; implicit animations named by their
  meaning (`RK_MOTION_STATE`, `REFLOW`, `ENTER`, `LEAVE`, `MORPH`) and
  transitions (`PEEK`, `FLIP`, `CROSSFADE`); the press, the turnstile,
  panoramas with a gliding strip and scrolling sections, pivots, sheets,
  toasts, the title bar, keyboard focus. A software renderer with exact
  anti-aliasing draws the same pixels on every platform; a headless
  platform with a virtual clock runs the tests (73 checks, 14 reference
  images) and the demo's tour. Stage 1 of docs/core.md: text fields,
  menus and tables come next, screen-reader bridges after them.
- rekta-core on Linux speaks Wayland natively: shared-memory buffers with
  damage and frame callbacks, resizes acknowledged and drawn in the same
  commit (the content keeps up with the edge, clicks land where they
  should), its own title bar and resize edges, fractional scales,
  cursor shapes, xkbcommon keys with the seat's repeat. X11 stays as the
  fallback (`RK_PLATFORM=x11`); its resize draws once per burst and keeps
  its shared memory while the window changes size.
- rekta-core shows pictures: `rk_image(path)` and
  `rk_image_from_memory` read PNG and JPEG through a vendored
  `stb_image.h` (v2.30; GIF, HDR and files bigger than 16384 px left
  out). The size comes from the header at once; a background worker
  decodes - and, for a picture over a million pixels, scales - away from
  the UI thread, so a frame never waits for it (a 2400 x 1600 JPEG: the
  slowest frame 3.7 ms). Scaled with a tent filter that averages every
  pixel it shrinks, kept per size; contain or cover; it fades in where a
  placeholder stood. A headless run does the worker's jobs at once, so
  tests draw the same every time.
- rekta-core has a scroll view: `rk_scroll(content)` clips its content
  and scrolls it on the panorama's spring - the wheel until an end, then
  what holds it; the keys a focused view leaves; focus landing inside
  brings it in sight (`rk_view_reveal` does so on request). A 4px bar
  shows while it moves and drags.
- rekta-core has a date field: `rk_date(year, month, day)` shows
  2026-10-13 and holds 20261013. Year, month and day from the keys (Up
  and Down keep the day in its month, digits type it), or a day from
  the month that opens below it, Monday first, today ringed and the
  chosen day in the accent, with the keys of the web's date pickers.
- rekta-core has a select and a combobox: `rk_select(options, count,
  chosen)` opens a menu of its options below it, the chosen one marked
  (Up and Down change it in place, a letter jumps); `rk_field_set_options`
  makes any field a combobox, whose list of matching options floats
  below the input without taking focus - typing, input methods and undo
  stay the field's own.
- rekta-core has sliders and steppers: `rk_slider(min, max, step,
  value)` (a 6px track the accent fills, an ink bar as the thumb, the
  value beside it in tabular figures; a press moves it, a drag follows)
  and `rk_stepper` (minus, the number, plus; a held press repeats, a
  typed number and Enter take it, Escape puts it back). Both snap to
  their step, and the app's values snap too.
- rekta-core has controls that hold a value, as the web's: `rk_check`,
  `rk_choices` (one stop for Tab, the arrows choose), `rk_toggle` (the
  Metro frame, accent fill and ink thumb, the state word beside it) and
  `rk_segments` (the accent block slides to a new choice). One model for
  all: `rk_control_value` / `set_value` / `on_change` / `set_disabled`.
  The demo's settings are segments, with a checkbox, options and a toggle
  for notifications.
- rekta-core sets every script Barlow lacks a glyph for, from another
  face: one the app brings (`rk_app_add_font`) or one the system offers -
  fontconfig on Linux and CoreText on macOS, both opened at run time so
  nothing more is linked (Linux adds `-ldl` for older glibc), and the
  system's fonts on Windows in an order that suits the user's language.
  Faces are mapped, not read, and which face draws a character is
  remembered. Lines break between CJK characters, never before closing
  punctuation or after opening, in labels and fields alike. Arabic,
  Hebrew and the Indic scripts still wait for shaping.
- rekta-core: table cells edit in place. `RK_COLUMN_EDITABLE` and
  `rk_table_on_edit(table, commit, user)`: a double click or F2 opens a
  field as tall as the row over the cell, its old value selected; Enter
  or Tab keeps the value (Tab goes on to the next editable cell, Shift+Tab
  back), Escape puts the old one back, a click elsewhere keeps it.
  commit() returns NULL or why not; the reason shows below the cell,
  which stays open. A view in the focus chain may now take Tab before
  focus moves. The demo's builds table has a note column whose edits go
  through the undo history.
- rekta-core: table columns change width. A column's edge in the head
  drags it (48px at least), a double click gives it its own width back,
  `rk_table_set_column_width` / `rk_table_column_width` let the app set
  and remember it. The head works from the keyboard: Up from the first
  row goes in, Left and Right move, Enter sorts, Ctrl+Left/Right resize,
  Down returns. The pointer takes the shape of what is under it - an
  I-beam over text, the column edge's - on every platform (cursor-shape
  or the theme on Wayland, font cursors on X11, WM_SETCURSOR, NSCursor).
  A list now shows focus on its active row only, not around itself too.
- rekta-core: input methods on every platform. X11 takes the best style
  the input method offers - on the spot (the field shows what is being
  composed), over the spot (the input method draws it at the caret), or
  none - and places its window at the caret between compositions (uim
  drops a composition whose attributes change inside it); LC_CTYPE comes
  from the environment when the app left it at C, as GLFW does, or XIM
  finds no input method. Windows: IMM32, loaded at run time, so the link
  line stays as it was: the composition and candidate windows at the
  caret, the composition shown by the field, the result typed. macOS:
  the view is an NSTextInputClient while a field has focus. Checked on
  X11 against uim-xim with Byeoru (한글, both styles).
- rekta-core: focus everywhere. A toast holds while focus or the
  pointer is on it, Escape dismisses it and focus goes back where it
  came from (over a sheet too, its action is last in the Tab order); with
  nothing focused taking them, Up and Down scroll the section in sight;
  Home and End in a strip of titles. A test walks a window of every
  control and fails on anything that takes input but not focus.
  rekta(3) has a Keys section.
- rekta-core has text areas: `rk_field_set_lines(field, lines)` makes a
  field show several lines, as the web's textarea rows. The text wraps
  at the input's width (at spaces; inside a word only when it is wider
  than the line), Enter breaks a line, Ctrl+Enter submits, Up and Down
  keep their column, Home and End their line, the wheel and the caret
  scroll it. A one-line field is the same code with one line.
- rekta-core has undo, as the web's `undoStack()`: `rk_window_do(window,
  label, run, undo, user, free_user)` runs an action and keeps it (the
  last 50); its toast offers undo, an undo's toast offers redo; Ctrl
  (Cmd) and Z undoes, with Shift or Ctrl+Y redoes; a new action drops
  what was undone. Text fields keep a history of their own, a word at a
  time. The demo's archive button goes through it.
- rekta-core has tables, as the web's `.rk-table`: `rk_table(count, cell,
  user)` is a long list with columns (every `rk_list_` call works on it),
  drawing only the rows in sight; `rk_table_add_column` with a width and
  `RK_COLUMN_NUMERIC` / `RK_COLUMN_SORTABLE`; a head that stays put, a
  click on it sorts ascending then descending through `rk_table_on_sort`
  (the app sorts its rows). The demo has a sortable table of builds.
- rekta-core has menus, as states.md's floating surfaces: `rk_menu`,
  `rk_menu_add` (a verb, a key hint, a handler), separators, group labels,
  items with a square that toggles and keeps the menu open, disabled
  items that say why. `rk_view_set_menu` attaches one: a button opens it,
  any other view on a right click or Shift+F10. Below the opener, above
  where there is no room, never outside the window; a fade and a 4px
  shift over duration-float; the keys and the press outside as on the
  web.
- rekta-core has text fields: `rk_field(label, placeholder)` as the web's
  `.rk-field` (label above, 1px border, a hint or a marked error below),
  one line, edited with the desktop's keys and the pointer, Enter
  submits. The caret blinks for ten seconds after an edit and then stays
  lit, so a field left alone wakes nothing. Copy and paste use the
  system clipboard: CF_UNICODETEXT on Windows, NSPasteboard on macOS, the
  CLIPBOARD selection on X11, wl_data_device on Wayland. On Wayland, dead
  keys and the Compose key compose (xkbcommon), and input methods work
  through text-input-v3: what they compose shows underlined at the caret
  (`RK_EVENT_COMPOSE`), their window follows the caret.
- rekta-core has long lists: `rk_list(count, item, user)` draws only the
  rows in sight and keeps nothing for each item (the callback fills a row
  while it is drawn), scrolls on the glide, and selects the Metro way
  (click shows, Ctrl+click and Shift+click select several, Escape ends it,
  keys as the web's `virtual()`). The demo lists a million builds.
- rekta-core draws a frame's changes as up to eight separate parts and
  presents them together (several damage rectangles in one Wayland
  commit); an app with nothing moving uses no CPU and never wakes. On
  Wayland a frame is drawn straight into the buffer the compositor shows
  (no copy of the frame, no framebuffer of its own): the demo needs 13 MB
  instead of 18.
- rekta-core's API is narrower and says who owns what in one rule:
  constructors are named after what they make (`rk_label`, `rk_button`,
  `rk_tile`, `rk_column`, `rk_row`, `rk_tile_grid`, `rk_rows`, `rk_icon`,
  `rk_progress`, `rk_panorama`, `rk_pivot`, `rk_places`) and return a
  reference; adding, showing and presenting take it over (`rk_add` and
  `rk_insert` return the child). `rk_button(label, on_press, user)` takes
  its handler, `rk_button_set_kind` and `rk_button_set_icon` the rest; a
  button keeps its own width in a column. `rk_window_show(window, root)`
  replaces `rk_window_set_root`; `rk_view_find` finds a button by its label;
  `rk_view_tap` and `rk_window_key` join the testing calls. A man page,
  `core/man/rekta.3`, explains the API by task, with
  `core/examples/hello.c` as its example (built and run by `make test`,
  checked against the copies in the man page and the README). Breaking:
  `rk_view_add`, `rk_view_insert`, `rk_window_set_root` and the
  `rk_*_create` constructors of built-in views are gone.
- rekta-core scrolls and glides smoothly: a wheel step, a section from
  the nav strip or the keyboard travels on a quintic that sets off and
  comes to rest without a jolt, and a new step picks it up mid-way with
  its speed (quick wheel steps go further). The strip's titles slide and
  change size the same way. Frames follow the display: on Wayland the
  compositor's frame callbacks pace them (any refresh rate), elsewhere
  the display's rate (`RK_FPS` overrides).
- `core/demo/demo.c` shows every feature of the core in six sections;
  `flake.nix` builds it on Linux and macOS (`nix run`, `nix develop`,
  `nix flake check` with the tests).
- The token build also writes the C sources of rekta-core
  (`core/src/rk_tokens.h`, `rk_icons.h`, `rk_fonts.h`); `--check` fails
  when they are out of date.

- Inputs, native where they can be: `select.rk-input` with a chevron;
  number, date and time fields in Rekta's frame (the date and time
  pickers' icons from Rekta's set); a combobox that filters as you type
  (`rk-combo`, `Rekta.combobox()`); the Metro toggle switch
  (`rk-toggle`: a square frame, the accent fill, an ink bar as the
  thumb, the state word beside it); a stepper (`rk-stepper`,
  `Rekta.stepper()`); a slider (`rk-range`, with an `<output>`);
  segments (`rk-segments`); a drop zone for files (`rk-drop`,
  `Rekta.drop()`).
- Toasts take a plain action without a countdown (`act`).
- Desktop: tooltips in ink (`data-rk-tip`, after `timing.tip-delay`, at
  once on keyboard focus, never on touch); context menus at the pointer,
  on a long press or Shift+F10 (`Rekta.contextMenu()`); a tree
  (`rk-tree`, `Rekta.tree()`); ordering by a grip, with the pointer or the
  keyboard (`rk-grip`, `Rekta.sortable()`); long lists where only the rows
  in view exist (`rk-virtual`, `Rekta.virtual()`); table columns that size
  and hide (`columns`), and cells that edit in place, with refusals below
  the cell (`edit`).
- Undo history: `Rekta.undoStack()`, Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z
  after the toast has gone, redo in the undo's toast.
- The live contract: `Rekta.live()` says how fresh a region is, goes
  stale (`timing.stale`) or offline and says so, and holds still while
  you look, with waiting updates behind a button. [docs/live.md](docs/live.md).
- Tokens `timing.tip-delay`, `timing.long-press`, `timing.stale`.
- Data: line and bar charts in ink and grey with one axis, a tooltip
  and crosshair at every point, keys, a live region and a table of the
  numbers (`Rekta.chart()`); meters that take a status colour only when
  their value means one (`rk-meter`, `--rk-v`); an indeterminate
  `rk-progress`; Metro's progress dots for a wait that blocks
  (`rk-dots`, `motion.duration.dots`). [docs/data.md](docs/data.md).
- The app shell: fifty-one icons on a 20px grid (`src/icons/`,
  `dist/rekta.icons.svg` as a sprite, `dist/rekta.icons.json` for other
  platforms, `rk-icon`, `Rekta.icon()`); the title bar of an installed
  app or a native shell (`rk-titlebar`, `Rekta.titlebar()`,
  `data-rk-titlebar`); installing and offline (`Rekta.pwa()`: the service
  worker, a "reload" toast for a waiting version, `install()`).
  `rk:placechange`. [docs/shell.md](docs/shell.md).
- The showcase is an installable app that works offline, with its own
  title bar in a window-controls overlay.
- Data states: `rk-region` with `aria-busy` (a 2px line after
  `busy-delay`, at least `busy-min`), still placeholders `rk-ghost`, and
  `rk-empty` for empty and failed regions. `Rekta.busy()`.
- Pending actions: `Rekta.pending()` keeps the button's width, says what
  it does ("saving…") and runs the line under it.
- Floating surfaces (`rk-float`: bg, 1px edge, no shadow) and menus
  (`rk-menu-item`, `-sep`, `-label`, `-key`), `Rekta.menu()` and
  `Rekta.place()`.
- Tokens `timing.busy-delay`, `timing.busy-min`, `motion.duration.busy`,
  `motion.duration.float`, `layer.float`.
- [docs/states.md](docs/states.md): data states, pending, floating
  surfaces, layers.
- Tables (`rk-table`): kicker head that sticks, sorting with FLIP
  (`rk-sort`, `aria-sort`), numbers in `rk-num`, rows that stack as
  "label value" in a narrow place. `Rekta.table()`.
- Selection, the Metro way: `Rekta.select()` on any list or table body.
  A click selects one item and shows it; Ctrl/Cmd+click adds and starts
  the selection mode, in which every click adds or removes; Shift takes
  a range, Ctrl/Cmd+A all, Escape ends it. A pressed item nudges where
  it is pressed (`motion.transform.row-tilt`, `row-press-scale`); a
  selected one takes the accent fill and a checkmark without a box
  (`rk-check` cell, `rk-mark`). In the mode the app bar carries the
  count and actions (`rk-ab-selection`, `rk-ab-count`, `data-rk-clear`,
  `data-rk-selecting`). `rk:selectionchange`.
- `data-rk-press`: anything can nudge like a tile.
- Split views (`rk-split`): a hairline with an invisible, focusable
  handle sideways (`--rk-split-w`, `size.pane-min`), one pane at a time
  compact. `Rekta.split()`. The shown item is the selected one.
- Items in addresses: `#place/item`, `places().onItem()`, `open()`;
  replaced sideways, a history step compact; deep links put the list
  underneath.
- `tokens.px()` reads a length token in px.
- Go to: `rk-palette` rises from the app bar at every width (Ctrl/Cmd+K,
  "go to"), lists places, sections, items and commands, filters as you
  type. `Rekta.palette()`. Keyboard shortcuts behind `?`; `rk-key`.
- App-bar overflow: controls that do not fit move into "more"
  (`rk-ab-more`, `data-rk-priority`). `Rekta.appbar()`. App-bar controls
  no longer shrink.
- Search and filters: `rk-filters`, `rk-search`, filter buttons that say
  what they keep (`menu(…, { summary })`), `rk-btn--quiet`; parameters
  in the address (`setParams`, `params`). Checkbox items leave a menu
  open.
- Forms: `Rekta.form()` checks late and corrects early, sums up errors in
  `rk-errors` (focused, with links to the fields) and shows server
  refusals at the field or for the form; `rk-optional`.
- Leaving unsaved input asks first: `Rekta.guard()` and `router.guard()`
  (links, back, Escape and the browser's own steps), plus the browser's
  question on closing.
- `Rekta.confirm()`: a sheet with the safe answer first.
  `Rekta.disable()`: a disabled control says why, beside it.
- [docs/forms.md](docs/forms.md): checks, refusals, leaving, dialog
  levels, disabled reasons.
- [docs/collections.md](docs/collections.md).
- The showcase site (`site/`) replaces the Rekta Board demo: every
  section a live example, generated from the tokens at build time
  (`{{token}}`, `<!--@block-->`), with the tokens as a place of their
  own and the components as a table.

- Motion that follows a change of content, each with one meaning
  ([motion.md](docs/motion.md)): `Rekta.reflow()` (a tile resized, the
  grid re-flowing around it), `Rekta.enter()`, `Rekta.leave()` and
  `Rekta.presence()` (rows and tiles that come and go: filters, archive
  and undo, live events, files), `Rekta.tileUpdate()` (a live tile's new
  number peeks in, a new status flips it), `Rekta.sparkTo()` and
  `chart.update()` morphing to new figures, `Rekta.crossfade()` for the
  theme and accent. Sheets leave the way they came; the app bar's
  commands slide when the selection mode starts and ends; checkmarks draw
  in after the nudge; the segments' accent block slides; tree branches
  open to their height; a column put back to its width glides; error
  summaries, a cell's refusal and waiting live updates arrive; progress
  values glide.

### Changed

- **Rekta's view-transition timing applies to its own cross-fades only.**
  `crossfade()` and a theme change through `prefs` mark the root
  `data-rk-crossfade` while they run; an app's own root view transitions
  keep their timing whatever the stylesheet order. The rules that reach
  beyond `.rk-*` are listed in `docs/behaviour.md`.
- `panorama()` gives the panorama `role="region"` when it has no role, and
  warns in the console when it has no accessible name.
- **Checkboxes and radios on the web are Rekta's own** (`.rk-switch`), no
  longer the browser's with `accent-color`: a 20 px square with a 2 px frame,
  checked the accent with an on-accent mark; a radio a ring, checked an accent
  ring around a dot; pressed, the hover fill around it. The same in every
  browser and as rekta-core draws them; the gallery holds them to it with no
  exception left. Forced colours get the system's controls back.
- **rekta-core, as the web**: buttons and segments are 4 px wider each (the
  2 px frame is outside the padding) and their outer corners take `radius-s`, the chosen
  one's frame in the accent; a row's rule is outside its padding, the last row
  has one below as well, and the meta stands on the title's baseline; in a
  compact window (under 760 × 481) tiles stretch to fill the row, at least two
  columns, as they do in a compact place on the web.

- **Reordering takes `duration-moderate`** everywhere, as motion.md
  says (a sortable list used `duration-short`).
- **The accent marks the selection.** Selected rows take the accent fill
  with on-accent text (was the surface fill and a checkbox).
- **The pivot glides by place, not to the edge.** A strip that does not
  fit moves by the active title's place in the order, so the titles
  before it stay in reach; the active title is always whole on screen.
  `rk-pivot-end` is gone: remove it from your markup.
- **A top-level strip is the place's title.** `rk-pivot--nav` takes the
  nav level sideways and the facet level compact, where it sticks. The
  showcase drops its brand line; the strip opens on "rekta". Its
  sections drop the kickers that repeated the strip's titles.
- **rekta-core: a pivot at the top is the place's title.** A pivot with no
  pivot or panorama above it takes the nav level, as `rk-pivot--nav` does on
  the web, and its pages start at the strip's indent. `examples/navigation.c`
  draws one app with its places either way, and `--film` writes its motion
  frame by frame.
- **Heft sets the order, and nothing settles after the turn.** A part's heft
  (0.8 × (area / tile)^0.35, 0.5 to 1.4) sets when it starts as well as how long
  it takes: light parts first, heavy ones later; parts that weigh the same
  follow one another in reading order, half a `duration-stagger` apart (six
  steps at most). Arriving parts land with a
  trace of speed left and are let go in the frame they land. A turning part's
  layer starts on a whole pixel, so it rasterises exactly as the part will rest:
  rekta.js moves a part with a fill or line onto its resting pixels and grows a
  text-only part's box to the pixel without moving its text; the core draws a
  layer's content at its sub-pixel offset and lands the layer on whole pixels
  (fades too), and draws a view directly once its turn moves no corner by a
  quarter pixel. Before, parts shifted by a pixel and sharpened a moment after
  they stopped.
- **The turn swings more and takes half the time.** Leaving parts swing 60°,
  gathering speed, and stay whole for 40% of their time before they fade;
  arriving parts swing in from 70°, quick and without a long creep. Heft runs
  from 0.6 to 1.1 (a tile about 0.85), at most six rows are staggered, and the
  next place starts when the last part is 75% through: a change takes about
  0.8s instead of 1.4s. Tiles that turned in no longer rise a second time
  after the turn (they seemed to settle). Web and core alike.
- **Web: the turn has heft, and a list down the side.** rekta.js turns every
  part of a place by itself, leaving and arriving, in a time that follows its
  size (`--_rk-turn-duration`); a scroller lets its parts turn from its edge.
  `rk-pivot--side` in an `rk-side` lays a pivot's titles down the side, the
  title in sight stepped in by `space-m`; compact, it is the strip again. A
  pivot with `rk-pivot--nav` turns its panels as a place change does.
- **rekta-core: a pivot down the side.** `rk_pivot_set_layout(pivot,
  RK_PIVOT_SIDE)` lays the titles out as a list down the leading side, an equal
  alternative to the strip along the top, as tabs are in a browser. The title
  in sight steps in by `space-m` and darkens over `duration-pivot-size`; Up and
  Down pick a title. A window narrower than 760 px or lower than 481 px keeps
  the titles along the top, as the web's compact class does.
- **rekta-core: a pivot that picks the place turns it.** Its facet turns away
  and the next turns in, as a place change does; a pivot inside a place still
  slides.
- **rekta-core: the turn has heft.** Each part of a place turns by itself (a
  plain layout box no longer turns as one block), in a time that follows its
  size: a line of text in 0.6 of the token's duration, a tile in about the
  token's, a table in up to 1.4. Arriving, the parts turn in one by one, a row
  at a time, instead of the place swinging in whole.

### Fixed

- A pivot without `rekta.js` keeps even gaps between its titles (they were
  32, 155, 56px), and measuring no longer animates the margins.
- The app bar's "more" menu is placed by the stylesheet too, and opens from
  its control's trailing edge with the script; on a phone the status
  banner takes 105px instead of 182px.
- The docs now agree with the code on building in after a turn, the
  arrival window, new data in charts, the next item in the same place, and
  the wide pivot's keys; toasts stay below sheets and there is one control
  size per density, both documented.
- Secondary text inside a status tile or banner (a meta, a facts line, an
  age, a stale value) fell below AA, to 1.9:1 on the light error tile; it
  now takes the primary text colour there.
- The docs agree with the tokens and the code again: the app bar's height,
  the tightest AA pairs, the navigation title levels, the pivot's motion
  tokens, `layer.float`.
- rekta-core, found while building the declared UI: a menu open when its
  window closed kept the window alive (they now close with it); a sheet
  destroyed while it had focus kept the view focused before it; a controller
  destroyed before the controllers it held left them pointing at it; a place
  turning with nothing in it passed `NULL` to `qsort`; a sheet presented again while
  it was leaving lost its new place; a place's turn treated a page and the
  pivot inside it as one block.
- rekta-core: the rasterizer gave the first pixel of a slanted edge crossing
  the clip's left border the wrong coverage, so a rounded corner drawn in part
  did not match the whole; edges are now split at the clip border. Found by
  the new test that holds every partial redraw to a full one.

- rekta-core: a timer overdue when the loop went to sleep (a frame that took
  longer than the timer's gap) put the loop to sleep until the next event;
  it now runs at once.

- rekta-core: a field given its text before it was laid out showed only the
  end of it; it now starts at the start once it has a width.

- A context menu closed on any scroll in the page, so a strip gliding to its
  active title closed one just opened; it now closes when a scroll moves
  what it was opened on.

- rekta-core: removing a view that is already leaving (two toasts in one
  frame) freed it under its own animation; it now keeps leaving.

- The classic script carries `async` functions; `--check` now fails
  when `rekta.global.js` does not parse.
- The sticky section strip no longer shrinks in a place and clips the
  descenders of its titles.

## 0.2.0 — 2026-10-11

The foundation for desktop apps and responsive web apps (including PWAs
on phones), from the UX review of 0.1.

### Breaking

- **One token source, one prefix.** `tokens/rekta.tokens.json` is the
  only source; every web custom property is `--rk-<name>` (was
  `--rekta-color-…` and unprefixed names). `scripts/build-css.mjs` is
  replaced by `scripts/build.mjs`. See the naming table in
  [docs/platforms.md](docs/platforms.md).
- **Sizes in rem.** Type, control, tile and app-bar sizes follow the
  user's text size.
- **State in attributes.** Script state moved from `is-*` classes to
  `data-rk-*` attributes (`data-rk-pressed`, `-turn`, `-phase`,
  `-arriving`, `-fit`, `-state`).
- **Tiles never change data.** A tile opens a place or a sheet, or only
  informs (W17).
- **Build-in only on arrival.** Tiles build in and sparklines draw only
  under `data-rk-arriving`, never on a re-render.

### Added

- `dist/rekta.tokens.json`: resolved, platform-neutral values (logical
  px, ms, hex, Bézier arrays) grouped by theme and density, for other
  desktop frameworks.
- `dist/rekta.js` and `dist/rekta.global.js`: framework-free behaviour
  (press, turnstile primitives, places router, panorama, pivot, toaster,
  banner, sheet, prefs, layered keys). See
  [docs/behaviour.md](docs/behaviour.md).
- Routes and back (D1): an address per place, one history entry per
  place change, one back for the app bar, crumb, Escape and the system;
  cold entries put the parent underneath; focus and scroll restored.
- `rk-crumb` and parent places (K6).
- Window-size classes (D8): sideways vs compact by the place's width
  (container queries) and the viewport height; re-align on change.
- Wheel latch (D7): one wheel gesture, one scroller.
- Keyboard model (D2) and key layering (W14): section jumps, focus on
  headings, Escape innermost first, Ctrl/Cmd+Z only outside text fields.
- Density (W15): 32px controls for a fine pointer, 44px with touch,
  user-selectable; `density.*` tokens.
- Panorama fit (W7), sticky section strip on phones (W8), compact tile
  grid without stretching past two columns (W6).
- Toasts rise from the app bar in the compact class (K7).
- Status vocabulary (W31), selection and floating-surface rules in
  [docs/colour.md](docs/colour.md).
- `--check` also verifies colour-blind separation of statuses and that
  every `--rk-` read in the CSS and JS is defined.
- Rekta Board, the demo site, built on `dist/`, with a Playwright smoke
  test.

### Fixed

- `[hidden]` always hides (W5); reduced motion wins over component
  rules, and status colours no longer leak into neutral children (K2).
- Dragging or selecting text never activates a tile or row (W18);
  touch presses wait for the tap delay (K1); hover tints only where
  hover exists.
- Pivot titles keep a 44px hit area at any scale (K8) and their gaps no
  longer grow with the length of a scaled-down title.
- Fields are 16px on touch (W33); sheets lock the page and close on a
  tap on the shading (K10).
- The app bar's status word is always visible (K16).
- Dark error tile darkened to stay apart from warning under
  deuteranopia.

## 0.1.0

Documentation, tokens and the showcase site.
