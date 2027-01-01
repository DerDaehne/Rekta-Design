# Navigation

## Pivot

A pivot is a strip of titles in a **fixed order**. Exactly one is
active; it renders large (`typography.size.title` or `nav`, depending
on level — see [typography.md](typography.md#scale)). The others render
at that size times `typography.scale.pivot` and dimmer, in their fixed positions before
and after the active one.

Changing the active title does **not** reorder the strip and does
**not** slide the new active title to the front. Instead, a strip that
does not fit glides by the active title's **place in the order**: the
first title shows the start of the strip, the last its end, and the
titles between move it in proportion. So the strip moves less than the
content below it, and the titles just before the active one stay
visible and in reach: one click goes back a step. The active title is
always whole on screen; titles further away run off either edge,
clipped where the edge cuts them. A strip that fits holds still.
Selecting a title (including a nested pivot's) moves the content it
names flush left, never centred or right-aligned.

Two motions play at once, not one after the other: the strip's glide
uses a pronounced ease-in-out with clear acceleration and deceleration
(`ease-pivot-glide`, over `duration-part`); the active title's size
change is a glide inside a control, lighter and quicker (`ease-base`,
over `duration-small`).
Only the previously active and newly active titles ever change size —
every other title stays exactly as it was. The strip's height never
depends on which title is active: a title is sized from a fixed line
box, scaled about its baseline, never by changing its `font-size`, so
every title stands on one baseline, the active one's. (The baseline lies
the face's descent and half the leading above the line box's foot:
`rekta.js` measures it in the page; without the script the
`typography.metrics` tokens give it.)

This is deliberately *not* a tab bar with an underline, and deliberately
*not* "MRU" reordering (most-recently-used first) — a fixed order means
the user always knows where a given facet is relative to the others,
even though which one is currently in view changes.

Reduced motion: the scroll becomes an instant jump (no smooth scroll)
and the active title does not animate its size change — it is simply
large from the first paint of the new state.

### Nesting

The same component works at every level: a top-level pivot picks the
place the user is in; inside a place, a second pivot can pick a facet of
that place (e.g. a record's different tabs).

A place's top-level strip (`rk-pivot--nav`) **is** its title, so the
place's own name is all that stands above it: no brand line or header.
Where the place itself is a section (the home's overview), its entry carries the
product's name, so the strip opens on it. Sideways it takes the nav
level (`nav`); compact, where it sticks to the top, it takes the facet
level (`title`), so it
holds less of a small screen. The sections below it start with their
own heading; a kicker repeating the strip's title would say it twice. Above a width threshold
(`size.pivot-wide`, 1300px — a product picks its own, it is not one of
the four structural breakpoints), a pivot renders all its facets side by
side as panorama sections instead of one at a time. Its strip shows as
long as a section reaches out of the window: then it is the jump list
and the marker of where you are, and it follows the scroll. When every
section shows whole it has nothing to jump to and steps aside, here as
in a panorama; so a section always carries its title as a heading of its
own. The keys go from section to section either way, from the row itself
while there is no strip. A strip that is the place's title never steps
aside. Keys: on the strip, ← → Home End pick
a title and glide its facet to the leading edge, focus staying on the
title; Tab goes into the facet chosen (not the first one in the page),
and Tab on from there moves through that facet and then the next. A
facet scrolled into view by wheel or touch becomes the chosen title.
`pivot()` does this on the web (see [behaviour.md](behaviour.md)); a
pivot that picks the place never does.

### Along the top or down the side

A pivot that picks the place can lay its titles along the top (the strip)
or down the leading side (`rk-pivot--side` in an `rk-side`;
`rk_pivot_set_layout(pivot, RK_PIVOT_SIDE)` in the core), as a browser's
tabs can be horizontal or vertical. They are equal alternatives: same
fixed order, same facets, same way between places. Down the side the
titles are one size (`title`), the inactive ones at
`text-faint`; the title in sight steps in by `space-m` and takes
`text-primary`. Up and Down pick a title, Home and End the first and last.
Compact, the list is the strip along the top again.

## Places, history and back

A **place** is one screen of the app: one `<main>`, named by its title.
Places form a tree: the top place (a board, a home), and below it the
places its tiles and links open, each with one parent.

- **Every place has an address.** A place can be bookmarked, shared,
  reloaded and opened in a new tab or window. On the web that is a path
  or a hash; in a native app, a route the app can restore.
- **Only a place change makes a history entry.** Choosing a facet,
  jumping to a section or scrolling replaces nothing and adds nothing:
  one back always means one place back.
- **One back for everything.** The app bar's back, the crumb, Escape, the
  platform's back (Android's gesture, the mouse back button, Alt+Left, the
  browser's back) all do the same thing: go back one place, the other way
  round, to the scroll position, facet and focus the user left. Focus
  returns to the link or tile that opened the place.
- **Back stays in the app.** A cold entry (a deep link, a reload, a
  shared address) below the top puts the parent place underneath, so the
  first back goes to the parent, never out of the app.
- **Navigation is never refused.** A navigation that comes while a
  place change still runs finishes that change and goes; nothing
  waits for an animation.
- **Modifier clicks are the platform's.** Ctrl/Cmd/Shift and middle
  clicks on a link to a place open it where the platform opens links (a
  new tab, a new window); only a plain click goes there.
- **The title names the place**: the window or tab title is
  "Place · App" ("Item · Place · App" when an item shows).
- **An item can be part of the address.** A place that shows one item at
  a time (a split view's current run) adds it: `#runs/4182`. Choosing an
  item replaces the address while the list stays in view, and is a step
  of its own where the item replaces the list (compact); see
  [collections.md](collections.md#split-view).
- **A facet is part of the address, as a parameter**, like filters (on
  the web a query: `#runs?facet=history`, `/runs?facet=history` in path
  mode). Choosing a facet replaces the address and never adds a history
  entry; a reload or a shared link opens that facet. The first facet is
  the default and leaves the parameter out. A pivot that is the place's
  whole content uses `facet`; a place with two pivots names each
  (`?view=…`). On the web a path segment would make each facet a place
  of its own (and back would step through them); a hash is the place's
  already.

  ```js
  const tabs = Rekta.pivot(strip, {
    onSelect(i, tab) {
      const p = router.params;                                 // a copy
      if (i) p.set('facet', tab.dataset.facet); else p.delete('facet');
      router.setParams(p);
    },
  });
  router.onItem('runs', (item, { params }) => {             // arrival and back
    const at = [...strip.children].findIndex((t) => t.dataset.facet === params.get('facet'));
    tabs.select(Math.max(0, at), { silent: true });
  });
  ```

  **The first paint** shows the addressed facet already chosen, in the
  layout it keeps: its panel alone or, where the facets may show side
  by side, all of them laid out wide from the same width the pivot
  measures; nothing jumps once behaviour attaches. An unknown facet
  falls back to the first, without an error. On the web:
  the server (or the framework's render) marks its tab
  `aria-selected="true"` and leaves the other panels `hidden`; `pivot()`
  starts on the tab marked selected and keeps it. Where the facets may
  show side by side, `.rk-facets` around the panels' parent and
  `data-rk-reveal` on the hidden panels let the first paint lay them out
  wide from the same width `pivot()` measures
  ([behaviour.md](behaviour.md), `pivot()`).

### Back with a router of your own

Whatever keeps the history, back restores the place as the user left
it: every scroll offset (a panorama's sections, a wide facet row), kept
with the history entry it belongs to. Content that arrives after the
place is shown (data loaded on arrival, a list that loads more) gets its
offset as it appears and grows, for up to `timing.restore`; if the user
scrolls first, their position stays. On the web `places()` does it; a
framework router (SvelteKit, Next) does it with `scrollState(root)`,
kept with its history entry:

```js
// SvelteKit: +layout.svelte, the one that holds main.rk-place
import { scrollState } from 'rekta-design';
let place;                                    // bind:this on the place's <main>
export const snapshot = {
  capture: () => scrollState(place).capture(),
  restore: (s) => requestAnimationFrame(() => scrollState(place).restore(s)),
};
```

Whoever owns the place's box (`.rk-place`) keeps and restores the
scroll state: the layout when it holds `.rk-place`, as it does with a
framework router ([below](#places-in-the-bar-compact)), so one
snapshot covers every place below it and no page has to do anything;
the page when it renders the `main` itself, with the same `snapshot` in
`+page.svelte`.

With `history.state` (Next, or no framework), store `capture()` in the
entry before leaving (`history.replaceState({ ...history.state, rk: s }, '')`)
and call `restore(history.state.rk)` after the place has rendered on
`popstate`. Give the boxes ids (or `data-rk-scroll`) when their number
can change between visits.

**Data that comes after mount.** A place that loads its data once it is
mounted (a `fetch` on mount, `{#await}`, streamed data, a list that
loads more) has no sections yet, or short ones, when the router
restores. Call `restore()` as early as above anyway: it sets what it
can and waits for the rest, setting each box as it appears and grows,
for up to `timing.restore` (5s). If the user scrolls first, their
position stays. Keep the handle: a `restore()` still waiting ends with
the next change of place, never only with the destruction of a
component, because a layout stays when the place changes and the wait
would run into the next place:

```js
// SvelteKit: +layout.svelte
import { onNavigate } from '$app/navigation';
let restoring;                                // restoring.pending: still waiting
onNavigate(() => restoring?.cancel());        // Next: router.events 'routeChangeStart'
export const snapshot = {
  capture: () => scrollState(place).capture(),
  restore: (s) => requestAnimationFrame(() => { restoring = scrollState(place).restore(s); }),
};
```

A page that renders the `main` itself puts the same `snapshot` and
`onNavigate` line in `+page.svelte`: SvelteKit reuses a page component
between places of one route, so `onDestroy` would not run there.

### Crumb

Every place below the top starts with a crumb: a small link up to its
parent (`rk-crumb`, an arrow and the parent's name). It is a real link
to the parent's address. When the parent is the place below in history,
the crumb goes back (the way sideways, too); otherwise it goes
forward to the parent. Sideways, the app bar has no back button, so the
crumb is the visible way up.

## The steps of a flow

A flow that leads through a few steps (a setup, an import, an order)
shows all of them as words in one row above the step at hand, so the
person knows where they are and what is still to come.

- **Each step is its name,** `space-l` from the next, in the flow's
  order, in body size:
  - behind: a check before the word, in `text-quiet`;
  - at hand: in `text-primary`, semibold, no mark;
  - to come: in `text-quiet`, no mark.

  The check and the weight say it, never the grey alone. No circles, no
  numbers, no line between them.
- **Where the words do not fit on one line,** in a narrow box or with
  many steps, two lines take the row's place: "step 2 of 4" as a kicker
  and the next one's name under it ("next: Release", on the last one
  "the last step"). The row never wraps and never scrolls.
- **It shows, it is not pressed.** The flow's own buttons go on and
  back. A check may go again when the person goes back.
- **A step follows the last** as the next item in the same place
  ([motion.md](motion.md#step-sideways)). In the row every word makes
  room for the new check, the finished step's own too, and then it fades
  in; going back, it fades first and the words close the gap
  ([motion.md](motion.md#arrive-and-leave)). Focus goes to the new step's title,
  as after a jump to a section
  ([accessibility.md](accessibility.md#keyboard-first)).
- **Assistive technology** hears a list with the step at hand marked and
  "done" at each one behind; narrow, it hears the two lines.

This is the person's way through a flow. What a program has done so far
is its log ([live.md](live.md#a-programs-steps)).

On the web: an `ol`, named, in a `.rk-steps`, one `li` per step, the one
at hand `aria-current="step"`; `steps(el, { at })` draws it and
`go(to)` moves it on ([behaviour.md](behaviour.md#stepsel--at-)).

```html
<div class="rk-steps"><ol aria-label="steps of the import"><li>choose the source</li><li aria-current="step">check</li><li>release</li><li>finish</li></ol></div>
```

## App bar

A fixed bar anchored to the **bottom** of the viewport, at every width
including desktop — not just on mobile, and not docked to the top. It
carries the small set of commands that must be reachable from
*anywhere*: the system's live/running status, and a handful of global
actions (in the source product: pause, emergency stop, a command
palette, a keyboard-shortcut reference). Each is a labelled control (an
icon plus a word, never an icon alone), because the app bar is reachable
without having read a manual. Its controls are 48px in every density.

The live status is a square and a word, and the word is always visible
(`live`, or the banner state's word such as `halted`): the square's
colour is never the only signal. It is there for a product with a live
state (a server connection, a running system); a product without one
leaves `.rk-ab-status` out, and the bar's other parts keep their places.

In the compact window-size class, a "back" control is the leading item
in the same bar, within the thumb's reach, hidden at the top place.
Otherwise navigation lives in the pivot and the crumb, not the app bar,
with one opt-in exception below.

### Places in the bar (compact)

On a phone the top-level places of an app with few of them (up to five,
with short words; four read best on a 360px phone) may sit in the app
bar instead of the strip at the top, in the thumb's reach:
`<nav class="rk-ab-places">` in the `.rk-appbar`, one `a.rk-ab` per place
with an icon over a lowercase word.

- **Only compact.** The bar decides by its own width, below 760px; wider,
  `.rk-ab-places` is not shown and the pivot holds the places as always.
  A landscape phone (wide but short) keeps the pivot.
- **Where you are:** the place you are in is in `text-primary`, the
  others in `text-quiet` (on glass nothing lower, [colour.md](colour.md#text-on-glass));
  it is the current place to assistive technology (on the web
  `aria-current="page"`, which `places()` keeps on the bar's links). On a place below it (a
  detail), the place you came from stays marked, and choosing it goes
  back to its top.
- **Back** stays the leading item, before the places.
- **Commands** all move into "more" (`appbar()` does it while the places
  show); the live state stays, its square over its word.
- **A selection** takes the bar over as always: the places step aside
  while the selection's commands show.
- **The strip at the top steps aside** (it would say the same twice).
  `appbar()` writes `data-rk-places` on the bar and on the root while
  the places show, and `rekta.css` hides `.rk-place > .rk-pivot--nav`
  under it. The signal comes from the bar's own width, so it holds in a
  narrow pane too, where a media query would disagree. Without the
  script the strip stays, which is safe. Sideways the strip is the
  navigation.
- **What names the place then.** The marked place in the bar is its
  visible name: the icon and word in `text-primary`, marked current (on
  the web `aria-current="page"`). The page still starts with a heading: a place
  whose first section opens with its own visible title needs nothing
  more; one whose title was only the strip gives it
  `<h1 class="rk-place-name">`, which `rekta.css` keeps for screen
  readers only while the strip shows and shows, at the strip's active
  size, while the places are in the bar. Never a kicker repeating the
  bar's word. It is a direct child of `.rk-place`, right after the
  strip, so it takes the strip's side padding and stands where the
  strip stood:

  ```html
  <main class="rk-place" data-rk-place="history">
    <nav class="rk-pivot rk-pivot--nav" aria-label="places">…</nav>
    <h1 class="rk-place-name">history</h1>
    <div class="rk-panorama">…</div>
  </main>
  ```

  With a framework router the `h1` goes where the strip goes (in the
  layout that holds the place and its strip), not into the page
  component inside the content area: there its own padding would add
  to the place name's. When the place changes, it goes with the place
  ([motion.md](motion.md)).

### Running things in the bar

A product may show the things it has running in the bar: windows in a
desktop shell, open documents or tabs, sessions in a terminal app. Each
is a labelled control (`.rk-ab.rk-ab-run`: its icon, or the sender's
picture icon, and its name, cut with an ellipsis), after the live state
and before the product's commands.

- **Order of start,** never re-sorted, never most-recently-used: like a
  pivot, a fixed order says where each one is. A bar with little room
  may show [a few, by last use](#a-few-running-things-by-last-use)
  instead.
- **The one in front** is marked as a place in the bar is: `text-primary`,
  and current to assistive technology (on the web `aria-current="true"`);
  the others in `text-quiet` (on glass
  nothing lower). Choosing one brings it to the front; choosing the one
  in front may minimise it. Pointing at one changes that control's state
  alone: no window is raised, lit or faded while the pointer rests on it.
- **A program's task** (an agent or an automation working for the
  person) is a running thing too: the program's picture icon and name
  ([states.md](states.md#a-program-at-work)). Choosing it opens the
  task's steps ([live.md](live.md#a-programs-steps)); it leaves the bar
  when the task ends, and its steps stay where the product keeps them.
- **No groups per app** in the bar: two windows of one program are two
  controls, each with its own name. A product with many may group them in
  a place of its own (an overview), not in the bar. A few by last use
  may name the program instead (below).
- **They give way first:** when the bar is full, running things move into
  "more" before any command, the latest started first and the one in
  front last (`appbar()` does it); "more" lists them by name.
- **Without a live state** the bar still holds: the last running thing
  pushes the commands to the trailing end.
- **The leading side has one order** (in a bar with a control in the
  middle, the clock): the live state, the
  [middle line](#the-middle-of-the-bar), the running things, then the
  centred clock. The bar applies it itself (`appbar()` sorts what the
  markup wrote, also what a framework renders later), so a product
  cannot set it wrong and nothing lies over the clock. The order is
  logical, so it follows the writing direction: the first part stands
  at the leading edge, and Tab and assistive technology read it in
  that order. Parts already in order are not touched.
- **With the clock, they are one unit** (a bar with a control in the
  middle, the clock): the running things stand against the clock's
  leading edge, `space-xs` apart, and the group and the clock are read
  as one unit, which stands in the middle of the bar, not the clock
  alone. With no running thing the clock stands alone in the middle. The
  first running thing moves the clock half the group's width (with its
  gap to the clock) towards the trailing side, so the unit's centre
  stays the bar's centre; the last one leaving moves it back. Every
  change of the group's width, an arrival, a departure or one going
  into "more", moves the unit as the boxes around a resized box move
  ("Resize and re-flow", [motion.md](motion.md#glide)):
  `motion.duration.part` · `motion.easing.base`, never a jump, and
  at once under reduced motion. The running things and the clock move
  alike, so the gap between them stays. The state words keep the bar's
  leading edge and the middle line stands between them and the unit;
  both stand before the unit, and neither goes into "more" (the state
  words are never cut, the middle line is cut before the unit's leading
  edge and goes once something has given way). When the bar is narrow
  the running things give way first ("more"); the unit stays in the
  middle for as long as it and both sides fit. In a language that reads
  towards the leading edge the unit mirrors: the clock moves towards the
  left.
- **Waiting for the person.** When its window asks for attention, a
  running thing carries a tag after its name, the `warning` square and
  "waiting"; when its program does not answer, "not answering". The tag
  comes as a state change and goes the same way once the window has
  been in front, or once the program answers again. Nothing blinks or
  pulses, and the window stays as it is. A bar that holds no running
  things says it among its state words instead ("‹app› waiting", with
  the same square), and the place that shows the window (its tile on a
  start screen) carries the tag.

The words, in the languages Rekta ships its own words in
([behaviour.md](behaviour.md#words-and-numbers)):

| Part | English | German |
|---|---|---|
| Asks for attention | waiting | wartet |
| Does not answer | not answering | antwortet nicht |

### A few running things, by last use

A bar with little room for running things (a desktop shell's bar that
also holds a clock, the state words and the system's controls) may show
only a few of them: the ones used last. The bar says so with
`data-rk-runs="recent"`. This is a form of its own with its own reason,
not a lapse of the order of start; the rest of "Running things in the
bar" holds.

- **At most three,** the one used last first (most often the one in
  front); the next is the one a switch back would bring. With three, the bar is
  the [recent stack](#the-recent-stack) left standing, and the hand
  finds the one it just left in the same place every time; a fixed
  order only pays when every running thing stands in the bar, which
  here it cannot. The others are reached where all of them are (the
  overview, the recent stack), never lost.
- **On a switch the order changes,** and it is seen changing: the chosen
  one glides to the front and the others make room ("Reordering",
  [motion.md](motion.md)). Focus stays on the control that was chosen.
  A running thing that drops out of the three leaves as a bar control
  leaves; one that comes in arrives as one arrives.
- **At the control in the middle.** Where the bar has a control in the
  middle (a clock), the few stand as one group against its leading
  edge, `space-xs` apart, and the state words keep the bar's leading
  edge: what is running and what time it is are read in one glance, and
  the group and the clock are one unit in the middle of the bar
  ([above](#running-things-in-the-bar)). The [middle line](#the-middle-of-the-bar),
  if any, stands between the state words and the group, so the order
  on the leading side is state words, middle line, group, clock.
  Without a control in the middle they stand after the live state, as
  above.
- **The program may name it.** Each may show its program's icon and
  name instead of its window's: three short names that do not change
  under the person read at a glance, where a window's title changes as
  they work. Two windows of one program then look alike in the bar, so
  each still has its own name where it is read: the window's name is
  its tooltip, and its accessible name is "‹program›, ‹window›", which
  "more" lists too. While the running things name programs, the middle
  line may name the window in front: the control says "Notes", the
  middle line "week plan", so the bar says what runs and what it shows
  without saying anything twice.
- **They give way first,** as all running things do: the one used
  longest ago first, the one in front last. The product keeps them in
  their order of use, and `appbar()` gives way from the end.

### Go to

"go to" in the app bar (and Ctrl/Cmd+K anywhere) opens the **palette**:
one list to go to a place, a section, an item (a run) or to run a
command. It rises from the app bar at every width, centred, up to 40rem
wide, never as an overlay in the middle of the screen: it belongs to the
bar that opened it. Typing filters (each word must start a word of an
entry or its keywords); ↑ ↓ move, Enter goes or runs, Escape clears the
text and then closes. Entries are grouped (places, sections, items,
commands) and a command shows its key. Commands say what they will do
now ("resume intake" while paused).

### The middle of the bar

Between the live state and the controls, `.rk-ab-mid` holds a product's
own short line: a mode ("Alt only"), a count, a key waiting for its
second key ("g, then a place"). One line, `small`, secondary colour, no
controls.

- **It gives way first.** It takes the room the controls leave, cuts its
  text with an ellipsis before any control moves into "more", and is
  gone while "more" shows. What it says there must be said elsewhere too
  (a key hint is also in the command's tooltip and the palette).
- **Unless it is pinned.** Feedback that is said nowhere else and lasts
  a moment, such as a key sequence waiting for its second key, gets
  `data-rk-priority="pinned"` while it runs: the middle keeps its words
  (up to half the bar) and the controls move into "more" to make room;
  `appbar()` notices the change on its own. Take the attribute off when
  the sequence ends, and the controls come back.
- **A question of the system takes its place.** While one stands, the
  middle of the bar is gone, this line, the running things and the clock,
  and the words beside it are pale
  ([shell.md](shell.md#a-question-of-the-system)).
- **Its place** is after the live state and before the running things.
  Next to a control in the middle the bar puts them there itself,
  whatever order the markup writes them ([running
  things](#running-things-in-the-bar)); without a control in the middle
  there is no leading side to order. With running things the middle line
  stands before their unit with the clock, not before the clock alone:
  it cuts its text before the unit's leading edge, so it has the less
  room the more things run, and it gives way first when that is too
  little.
- **Several parts** (a state and its key hint, a count and a word) are
  elements side by side: the middle lays them out in a row, `space-s`
  apart on one baseline, and cuts the last one.

```html
<span class="rk-ab-mid" data-rk-priority="pinned"><span>go to</span><kbd class="rk-key">g</kbd><span>then a place</span></span>
```

### A control that cannot act now

A command that cannot run now ("print" with no printer) stays in the
bar, in place: glyph and word in `disabled`, no hover or press tint,
still focusable, so its reason can be heard. The reason is its tooltip,
not a hint beside it, which the bar has no room for: after
`timing.tip-delay` under a resting pointer, at once on keyboard focus,
on touch when it is tapped. `disable(control, reason)` does it on a
`.rk-ab`. When the control moves into "more", the reason moves with it:
its item is disabled and says it in the label, "print (needs a
printer)".

### A control whose surface is open

A control that opens a surface (its menu, a clock's month, the programs
in the background, "more", a side panel) holds the press tint (`hover`)
for as long as that surface is open, as a button whose menu is open
does: the eye finds which control the surface belongs to. The tint
comes and goes as every press tint does (`duration-small` ·
`ease-base`), so under reduced motion it stands and goes at once. The
control also tells assistive technology that it is expanded while the
surface is open, and collapsed once it has closed. On the web:
`aria-expanded="true"` on the `.rk-ab`; `menu()`, `palette()` and
`appbar()`'s "more" write it on their control, `appbar()` also on a
control with `popovertarget`, and a page that opens a surface in another
way (a side panel) writes it.

### A control in the middle

A control may stand in the middle of the bar (a clock: the time over
the date, two lines in the 48px control), marked `data-rk-align="center"`.
Its floating surface is centred on it ([states.md](states.md#floating-surfaces)).

- **Two sides.** The bar then has a leading side (back, the live state,
  the middle line and the controls before the centred one) and a
  trailing side (the controls after it, "more" last). Each side has half
  the bar less half the centred control, and less half the running
  things' group when there is one ([running
  things](#running-things-in-the-bar)); the centred control, with that
  group, stands in the middle of the bar and never moves into "more".
- **It may step aside for running things.** A bar whose running things
  need more than the leading side's half may let the centred control
  give way, marked `data-rk-give="aside"`: before a running thing moves
  into "more", the centred control leaves the centre towards the
  trailing side, by as much room as that side leaves free. A clock is
  glanced at, not aimed at: it is found by its shape a little off the
  centre, while a running thing in "more" is a press further away. It
  stays in the bar and never moves into "more", and it is back in the
  centre as soon as there is room. It moves as the boxes around a
  re-flow do ("Resize and re-flow", [motion.md](motion.md)).
- **Each side gives its own way.** A side that does not fit gives its
  own controls away, the least important first: moving a control of the
  other side would not help. "more" ends the trailing side whichever
  side gave the controls. The running things are the exception: when the
  unit leaves the trailing side less room than "more" needs, they give
  way for it.
- **The middle line** cuts before the centred control, pinned or not (a
  pinned one keeps up to half the bar, but always ends before it; a
  centred control that may step aside steps aside for it too, so a
  pinned line keeps its words), and is gone only while the leading side has given controls away; a full
  trailing side leaves it alone.

### A short indicator in place of a control

A system indicator (the volume, the brightness, while it is being set)
does not open anything: it stands for a moment in place of a control,
usually the centred one. It comes as a live tile's new status does: what
the control says peeks out upwards while the indicator comes up from
below ([motion.md](motion.md#news)); `timing.level` (1.5s) after the
last change they change back. Changes while it stands go in
place: a reading that keeps changing is no news. It means "this holds
only now"; what lasts is a control or a toast. The value is also said
in a live region. `indicate(control, content)` does it on the web.

### A count in a control

A control that counts (notifications 3) shows its figure in a part of
its own, `data-rk-peek`; when the count changes, the new figure peeks
in as a live tile's number does (`tileUpdate()`), and the control's
edge glides if its width changes ([motion.md](motion.md), resize).

### Giving way to full screen

The bar stays at every width, with one exception: while a window or a
place takes the whole screen (a video, a presentation), the bar gives
way. It glides out over its own edge, `duration-small` · `ease-out`,
and back in the same way, `duration-part` · `ease-landing`, when the
full screen ends; while
out it takes no focus. The page writes `data-rk-away` on the bar. It
has stepped aside, not gone: a key or a gesture at that edge may bring
it back for a moment, and a question of the system brings it along for as
long as it stands ([shell.md](shell.md#a-question-of-the-system)).

### Programs in the background

Other programs' status icons do not each get a control: the bar keeps
"never an icon alone". They gather in one control, "in the background"
with their number, whose menu lists each program: its icon, its name,
its state at the item's end where a key hint would stand, in the key
hint's style. A program's own menu is the item's second level
([states.md](states.md#floating-surfaces)), its words as the program
writes them. The count peeks as above.

### When the bar is full

Controls that do not fit move into "more", the least important first
(`data-rk-priority`), and its menu repeats their words. Back, the live
state and a selection's controls never move. Nothing is hidden for good:
every control is reachable at every width. The menu rises from the bar
at its trailing edge, anchored to the "more" control (on the web
`.rk-ab-menu`, which `rekta.css` places, anchored to `.rk-ab-more` where
the browser has anchor positioning); its keys are those of every
floating surface ([states.md](states.md#floating-surfaces)).

## The recent stack

A product with running items (windows, open documents, sessions) has
one way to switch between them: the **recent stack**. A key (Alt+Tab,
or the product's own) calls it up, and it shows the most recently used
items, the last first, as preview tiles side by side
([tiles.md](tiles.md#tile-content-patterns)), two units high, over the
sheet's shading: a modal surface, like every sheet (on the web
`dialog.rk-recent` holding a `.rk-tiles` row, with `grid()`).

- **Moving:** ← → (and the key that called it up, again), a swipe or the
  wheel move the focus from tile to tile; the row scrolls to keep it in
  view, as a panorama does for its keys. The item before the current
  one has focus when it opens, so one key press and release switches
  back.
- **Choosing:** Enter, a press or letting go of the key that called it
  brings the item to the front; the tile presses as every tile does,
  and the stack goes at once. Escape closes it and nothing changes.
- **Motion:** it and its shading fade in over `duration-part` ·
  `ease-landing`, the
  sheet's shading; it is called up many times an hour, so nothing in it
  builds in or moves. Where the items are windows, those behind it stay
  under its shading as they are: moving the focus raises, lights or
  fades none of them, and the one chosen is in front as the stack goes,
  with no motion of its own.

An app decides how many items it shows and whether it groups them by
program.

## Tooltips

A tooltip is a small ink strip, like a toast, centred above its control
(below when there is no room), `size.tip-gap` (6px) from it and at least
`space-m` from the window's edges. It shows after the pointer has rested for
`timing.tip-delay`, at once when focus arrives by keyboard, and at once
when moving on from another tip. On touch it shows only when a disabled
control is tapped (its reason, [forms.md](forms.md#disabled-controls-say-why));
otherwise never. Escape, a press, scrolling or leaving hide it. It names an icon-only control, completes a
label with its shortcut, or shows the whole of a text its box cuts off
(`data-rk-tip="overflow"`). It never holds the only way to learn what a
control does: an icon-only control still has its accessible name.

## Keyboard

Every pointer action has a keyboard path.

| Where | Keys | Does |
|---|---|---|
| A focused panorama (sideways) | ← → PageUp PageDown | The previous or next section, aligned flush left |
| | Home End | The first or last section |
| A section strip | Enter on a title | Aligns the section and moves focus to its heading |
| A facet pivot (tabs) | ← → Home End | The previous, next, first or last facet; focus follows |
| A tile | Enter (Space on a button tile) | Presses it; release activates |
| A grid of tiles that open | ← → ↑ ↓ | The nearest tile that way: one in the same row (column) first, on a tie the better-aligned one; on into the grids of the panorama's other sections; at the edge focus stays |
| | Home End | The grid's first or last tile |
| | Tab | Leaves the grid: it is one tab stop, the tile last focused |
| A list, a table, a long list, a tile grid, a tree, a menu | a letter or digit | The next entry that starts with it; letters typed within `timing.type-ahead` form a prefix (below) |
| Anywhere | Escape | Closes the innermost thing that is open (see below) |
| Anywhere but a text field | Ctrl/Cmd+Z | Undoes the last action (the open toast's first) |
| Anywhere but a text field | Ctrl/Cmd+Shift+Z, Ctrl+Y | Does the undone action again |
| A row, a file, a focused item | Shift+F10, the context-menu key | Its context menu |
| A table row | F2 | Edits its first editable cell |
| A tree | ← → ↑ ↓ Home End, * | Close or go up, open or go in, move, open the siblings |
| A row or a heading that opens in place | Enter, Space; → ← | Opens and closes it; opens, closes ([collections.md](collections.md#opening-in-place)) |
| A block to copy, a block of code | Ctrl/Cmd+C | Copies it whole, unless text in it is selected ([typography.md](typography.md#a-block-to-copy)) |
| A grip | Space, ↑ ↓, Escape; Alt+↑ ↓ | Pick up, move, put back; move at once |
| Anywhere | Ctrl/Cmd+K | Go to: the palette |
| Anywhere but a text field | ? | The keyboard shortcuts |
| A table | Ctrl/Cmd+A, Shift+click | Select all, select a range |
| An entry of a list whose entries can be removed | Delete (⌫ without a Delete key) | Removes it, with undo; focus moves to the next ([collections.md](collections.md#removing-entries)) |
| A conversation's posts | ↑ ↓ Home End | The previous, next, first or last post |
| A conversation's field | Enter; Shift+Enter | Sends; starts a new line |
| A conversation whose answer grows | Escape | Stops the answer ([live.md](live.md#a-conversation)) |
| A side panel's list chosen in place | Escape, ← | Back up to its group ([states.md](states.md#choosing-in-place)) |

The keyboard shortcuts are listed in the app itself (a sheet behind `?`
and an entry in the palette), never only in a manual.

### Writing a key

A key hint (a tooltip's, a menu item's, the shortcut sheet's) writes a
combination one way on every platform: the modifiers in the order Ctrl,
Alt, Shift, Meta, then the key, with "+" between them and no spaces:
"Ctrl+K", "Ctrl+Shift+Z", "Shift+F10". A letter is a capital. On Apple
the modifiers are their symbols, in the same order and with no
separator: ⌘K, ⇧⌘Z. The Meta key outside Apple is "Win" on Windows and
"Super" elsewhere (Linux, ChromeOS, a platform not known); rekta.js takes
the word from its catalogue (`keyMeta`). Keys that are alternatives or a
sequence stand apart, with a space ("← →", "Space ↑ ↓"). These pages
write "Ctrl/Cmd+K" for a key that is Ctrl on one platform and ⌘ on the
other; an app shows the one for where it runs, from the keys it tells
assistive technology (on the web `tips()` and the app bar's menu read
`aria-keyshortcuts`, "Control+K Meta+K").

A key's name is written, not drawn as a keycap: `meta` size, semibold,
in `text-quiet`, with no frame and no fill (on the web
`<kbd class="rk-key">`). In a tooltip it takes the tooltip's word
colour; on a selected row, the row's. More contrast raises only its
colour; it never gains a frame.

### Typing: filter or jump

Where there is a field, typing filters; where there is none, typing
jumps.

- **Filter:** the palette, a combobox and a search field narrow their
  list as you type. Focus stays in the field.
- **Jump:** in a collection whose entries take focus (a list or table
  with `select()`, a long list, a grid of tiles that open, a tree, a
  menu), a letter or digit moves focus to the next entry whose text
  starts with it, and the view scrolls along. Letters typed less than
  `timing.type-ahead` (1s) apart form one prefix ("ma" finds "march"
  after "may"); the same letter again moves on to the next entry with
  it, round to the first. Nothing that matches: focus stays. A jump
  never selects or acts: it only moves focus.
- A place offers one or the other for one collection, never both: a
  long alphabetical list ("all apps") jumps; the start surface, with
  its search field, filters.

### A grid of tiles

A grid of tiles that open (a start screen, a dashboard) is one tab stop,
like a list: Tab reaches the tile last focused (the first, to begin
with) and the next Tab leaves the grid. The arrows move the way the eye
does, by position, not by order in the page: the nearest tile that way,
one that shares the row (or column) before one that does not, and of
two as near the one better aligned; a tile in no shared row counts
only while it lies more that way than across. In a panorama they go on
into the next section's grid (sideways → reaches the section beside,
compact ↓ the one below); at the edge focus stays where it is (no
wrap). Home and End go to the grid's first and last tile, letters
jump. A grid of tiles that only inform takes no focus at all
([tiles.md](tiles.md#what-a-tile-does)).

### Who gets a key

Keys are layered: the innermost thing that is open gets the key first,
and once it uses it nothing else does.

1. A tooltip: Escape hides it. Then a floating surface (menu, context
   menu, palette, a combobox's list), a modal sheet or a popover:
   Escape closes it; a field being edited in a table puts its old value
   back.
2. A conversation that has focus while an answer grows: Escape stops the
   answer, before the sheet or panel it stands in; only the next Escape
   closes that.
3. A toast that has focus: Escape dismisses it.
4. The open toast's undo window: Ctrl/Cmd+Z undoes, except in a text
   field, where it is the field's own undo. With no toast open, the
   undo history takes Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z.
5. A selection: Escape clears it.
6. The place: Escape goes back.

Escape never goes back while focus is in a text field or a list that
uses it, and no shortcut fires while an input method is composing.
An app's own shortcuts skip a key Rekta has used (`defaultPrevented`);
the full table, per layer and component, is in
[behaviour.md](behaviour.md#keysonpriority-handler).
