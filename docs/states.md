# States, floating surfaces and layers

## Data states

Every region that shows data (a list, a table, a tile grid) is in one
of four states, and says which.

| State | Looks | Words |
|---|---|---|
| **Loading** | After `timing.busy-delay` (300ms), a 2px line runs along the region's top edge. What was there stays; on a first load, still placeholders (`rk-ghost`) hold the layout. Once shown, the line stays at least `timing.busy-min` (500ms), so it never flashes. | The kicker may say "loading". |
| **Ready** | The data. | — |
| **Empty** | A sentence in `rk-text-quiet` where the content would start (`rk-empty`), and the way on if there is one. | Say what is empty and why, without blame: "Nothing open. Well done." "No jobs match 'deploy'." |
| **Failed** | The same, in `rk-text-primary` with the error square (`rk-empty` with `data-status="error"`), and a retry. Data that was there stays, marked as from before. | Cause and remedy: "Could not load the jobs: the job server is offline. What you see is from before." |

- **Nothing shimmers.** Movement in Rekta means live data or a
  transition; a placeholder that pulses or shimmers claims a meaning it
  does not have. Placeholders stand still.
- **The region starts where its content does.** Put the kicker above
  the region, so the line runs where the content will be.
- Tell assistive technology the region is busy, so it waits for it. On
  the web: `aria-busy="true"`, which `Rekta.busy()` sets.
- Under reduced motion the line stands still at full width, in
  `rk-text-faint`.

## Pending actions

A button whose action is still running says what it is doing, in the
verb's -ing form, at the same width: "save schedule" becomes "saving
schedule…". It refuses more clicks and is disabled to assistive
technology (on the web `aria-disabled`), and after `timing.busy-delay`
the 2px line runs under it. No spinner: words carry it. When the action
ends, the label comes back and a toast reports the result; a failure is
said at the control that caused it.

The line goes with the label: once shown, it stays until the label comes
back and starts to go in the same moment, never before, fading out as a
state change (`duration-small`). No `timing.busy-min`
holds it, as one holds a region's line: the label coming back says the
action has ended, so the line ending with it is that answer, not a flash.

An action that can be stopped keeps its button in use: it says "stop"
instead, in the same place and at the same width
([live.md](live.md#a-conversation), "Send becomes stop").

A failure whose control has gone (a background save, an action from a
sheet that has closed, a place the user has left) has nowhere else to
be said: it goes in a toast with `status: 'error'` (`toaster.show(text,
{ status })`). The toast takes the error fill and is announced at once
(`role="alert"`); it names what failed and, where there is one, the way
to try again (`act`). A failure that lasts, such as the server being
unreachable, is a banner state, not a toast. Toasts that report a
success carry no status: the plain toast is the success.

A tag (`.rk-tag`) in a toast says a status in its words, as anywhere.
In the plain, ink toast its word takes the toast's text colour and its
square an edge in that colour, so a status colour that would sink into
the ink still shows; the neutral square takes the toast's words' colour
(`--check` holds it to the text's contrast on the ink). In a toast with
a status, the tag reads on the fill as on a tile.

### A level indicator

A value the user changes with a key (volume, brightness, a keyboard
layout, zoom in an app) shows its new level briefly: a toast without an
action, its icon, the word, a meter and the value in tabular figures
("volume ▬▬▬── 60%"). `toaster.level(word, value, { icon, text })` on
the web, `rk_window_level()` in rekta-core.

- **Once.** It arrives like a toast; pressed again while it shows, it
  stays where it is and only its value glides, as progress does. Its own
  time, `timing.level` (1.5s), starts again with each change: it confirms
  what the key did, so it goes sooner than a toast.
- **One at a time,** like any toast: it takes the open toast's place,
  and a toast takes its. An undo that goes with a replaced toast stays in
  the history (Ctrl/Cmd+Z).
- **No status, no action.** The meter is in the toast's own colour, never
  a status fill: a loud volume is not a warning.
- **Where:** in the toast region, also over full-screen content. A
  product whose app bar is always in view (a desktop shell) may show it
  in the bar's middle instead, pinned while it shows (`indicate()`,
  [behaviour.md](behaviour.md)): the same parts in one line. One form
  per product, never both.

## A lasting state

A state of the whole app or system that lasts (offline, halted,
paused, read-only, a disk nearly full) is the banner's: one at a time
across the top, the most severe first, its word also in the app bar
([navigation.md](navigation.md#app-bar)), its end reported as a toast.

**A state the person knows may be hidden.** Someone offline on purpose
should not give up the room for as long as that lasts. A product marks,
per state, which ones the person may hide:

- **A quiet × after the action,** named "hide" (an icon button,
  [forms.md](forms.md)). Pressed, the banner leaves as it does when its
  state ends ([motion.md](motion.md)) and gives its room back. The state
  stays said: its word stays in the app bar, and assistive technology
  hears politely that it was hidden and where it stays ("offline hidden.
  The app bar keeps showing it until it ends."). Focus goes back as when
  any banner goes, also when another state takes the banner. Hiding
  changes where the state is said, not what it does: a hidden offline or
  paused state still stops live drawing ([live.md](live.md)).
- **Until it ends.** A hidden state that ends is reported as a toast, as
  any state that ends; a new start of it shows the banner again.
- **What has not been hidden still shows.** The banner shows the most
  severe state that is on and not hidden, so a more severe state that
  starts takes it, and so does any other state that starts; the app
  bar's word stays the most severe state that is on.
- **Never an urgent state.** A halt (the banner's alert) and every state
  the product does not mark keep the banner until they end: what needs
  the person now stays in view. In a desktop shell, say, a battery about
  to run out is urgent; offline and a disk filling up are not.
- **Only while the app bar says its word.** A state can be hidden only
  while the app bar says its word; a product whose bar says several
  states may let each of them be hidden. With one word, the most severe
  state that is on, only that state offers its ×; a lesser state that
  takes the banner under a hidden one offers it once its word is the
  bar's. A product without the app bar's live word has nowhere to keep
  a hidden state, so it offers no ×.

## A notification from another program

A product that shows what other programs report (a desktop shell, a
hub, a messenger's web client) shows each notification as a toast, with
the same layer, place and window, and these differences:

- **It enters from the edge.** It came from outside, so it glides in
  whole from the window's edge, without a fade, to where toasts stand,
  and leaves back out the way it came (sideways the top edge; compact,
  where toasts rise from the app bar, the bottom edge). The motion is
  the toast's ([motion.md](motion.md)).
- **Title and text.** The sender's title in semibold, the text under it
  in at most two lines, then an ellipsis. All of it is read out; the cut
  is only visual. Without a title it is one sentence, as any toast.
- **The sender's icon, or a picture.** At the start, in the icon's 20px
  field: the sender's icon in the toast's text colour (a single-colour,
  symbolic one: in an ink strip a brand's colours mean nothing, and
  colour in Rekta carries meaning), or, when the notification brings a
  picture of its own (an avatar, an album cover), that picture, cropped
  square. A picture is content and keeps its colours. Neither stands
  without the sender's name in the title or the text.
- **The text is pressable.** Pressing it runs the notification's default
  action ("open what this is about"); without one, it closes the toast.
  It tints on press and carries the focus ring, as the action does. The
  rule of one action stays: a further action of the notification is the
  toast's `act`, and the rest wait in the place the notification opens.
  Work with progress never has an `act`: its verbs stay in its row in
  the centre ([live.md](live.md#a-notification-centre)).

```js
toasts.show('Are we still on for 3?', { edge: true, title: 'Ana Ruiz', picture: '/avatars/ana.png', open: () => openChat('ana') });
```

## A program at work

A program may act in a product for the person: an agent that edits, an
automation that tidies, an assistant that suggests. The person sees who
did what and can take it back ([live.md](live.md#steps-a-program-took)).

- **Who is an icon and a name.** A program is shown by its picture icon
  and its name, always both ([shell.md](shell.md#picture-icons)), the
  same wherever it appears. It has no colour of its own, neither per
  program nor for programs as a whole, and no sign for "AI" or
  "agent": a status colour says what it is doing, its name says who
  ([colour.md](colour.md#status-vocabulary)).
- **What it is doing is a word**, one per state, each on a colour of the
  status vocabulary. With the name it is a tag: "changing · Writing aid".
- **Who changed something** is a quiet line with the time and who:
  "changed 14:02 · Writing aid", in a row's meta line (`rk-meta`), under
  a text or a document in its facts line (`rk-facts`). It names the last
  change; the history names every step
  ([live.md](live.md#steps-a-program-took)). Once the person changes it
  again, the line names them ("changed 14:06 · you", or their name where
  several people work on it). The line is part of what is read out with
  the element ("Meeting with the team, changed 14:02, Writing aid").
- **A toast for a program's step** says it with the program as the
  subject, "Writing aid changed the title", and nothing else marks it.
- **Its steps** are a log ([live.md](live.md#a-programs-steps)), and a
  task it runs is a running thing in the app bar
  ([navigation.md](navigation.md#running-things-in-the-bar)).

The words, in the languages Rekta ships its own words in
([behaviour.md](behaviour.md#words-and-numbers)):

| State | English | German | Status |
|---|---|---|---|
| Reading an element | reading | liest | none |
| Using an element (pressing, running) | using | benutzt | `info` |
| Changing an element | changing | ändert | `info` |
| Offering a change | suggesting | schlägt vor | `warning` |
| Waiting for the person | waiting for you | wartet auf dich | `warning` |
| Acting, as a whole | active | aktiv | `info` |
| Stopped by a fault | failed | fehlgeschlagen | `error` |
| Finished | done | fertig | `success` |
| Who changed it | changed 14:02 · Writing aid | geändert 14:02 · Schreibhilfe | none |
| The person | you | du | none |

## Floating surfaces

Menus, the command palette, the places list and a combobox's list float
next to the control that opened them.

- **Look:** `rk-bg`, a 1px `rk-text-faint` edge, square
  corners, no shadow. The edge parts them from what is below in both themes and in
  forced colours; a shadow would be the only one in the system.
- **Place:** `space-xs` from the control, at least `space-m` from the
  window's edges (the same margin limits its width). Below the control
  when it fits there; else above it when it fits there; else on the side
  with more room, moved back inside the window: it may then cover the
  control, and its content scrolls. Never outside the window.
- **Alignment:** to the control's leading edge (to its trailing edge
  when the window's edge is too near for that). A control that stands
  in the middle of its container (a clock in the middle of an app bar)
  says so with `data-rk-align="center"` (in rekta-core
  `rk_menu_set_align(menu, RK_ALIGN_CENTER)`): its surface is centred on
  it instead, still inside the window. `place()` and `menu()` on the web
  and rekta-core's menus follow this one rule.
- **Motion:** it opens from its control: the edge at the control stands
  still, and it gives free its last eighth
  (`motion.transform.float-reveal`), the side away from the control,
  with a fade, over `motion.duration.small` (250ms) ·
  `motion.easing.landing`; it leaves at once.
- **Rows:** one item per row at the density's control height, a lowercase
  verb or option. In a menu, a chosen option (a checkbox or radio item,
  a setting the menu toggles) shows a filled square. In a list that
  picks a field's value (a select's, a combobox's), the chosen option
  carries a tick without a box instead: it is the field's value, not a
  setting. A key hint sits at the end in `rk-meta`. A hairline
  separates groups.
- **An icon per item** stands at the start, 20px like `.rk-icon`,
  `space-s` before the words (after a chosen option's square, which is
  the menu's own state). A picture icon (`img.rk-picture`) counts like
  Rekta's icon. Once one item of a list has an icon, every row starts
  its words at the same edge. If an item has a square and an icon, every
  row keeps the square's room and the icon stands `space-s` before the
  words; if none has both, the square of an item without an icon stands
  in the icons' field. An icon stands beside its word, never instead of
  it.
- **Words another program supplies** (a status area's menu, a plug-in's
  context menu) are content: they stand as the supplier writes them, in
  its case. The menu's own words (the back row's "back", its labels) stay lowercase.
- **A second level** stands in place of the list, in the same surface,
  never as a second surface beside it: one form for every width and for
  touch, where a cascade has no room. The item that has one ends in a
  chevron pointing on, in place of a key hint; it opens with →, Enter,
  Space or a press. The level's rows replace the list under a back row
  (a chevron pointing back and the level's name);
  the surface keeps its width and its place (moved back inside the
  window only when the level does not fit there). ← and Escape go back
  one level, to the item that opened it; Tab or a click outside close
  every level. Levels may nest, each the same way. The rows step
  in sideways like the next item of a place, and back from the other
  side ([motion.md](motion.md#step-sideways)); the surface stays put.
  This replaces the earlier rule that a level changes without motion:
  [nothing comes out of nothing](motion.md#nothing-out-of-nothing).
  A side panel that chooses in place (a setting's choices replacing its
  list) follows the same rule.
- **Keys:** ↑ ↓ (wrapping), Home End, letters jump to the next item
  starting with it, Enter or Space chooses, Escape closes and returns
  focus to the control (in a second level, goes back one level), Tab
  closes and moves on. A click outside closes.
- A disabled item stays in the list, greyed, and says why in its label
  when it is not obvious ("print (needs a printer)"). The app bar's
  "more" does this for a disabled control it holds.

## Side panel

A surface that slides in from the trailing edge, full height, for
switches, sliders and lists that belong to the whole app or system: quick
settings, notifications ([live.md](live.md#a-notification-centre)).
It is a sheet from the side: a modal surface, like every sheet
([platforms.md](platforms.md#glossary)). On the web:
`<dialog class="rk-sheet rk-sheet--side">`, opened with `showModal()`
and run by `sheet()` like any sheet.

- **Look:** `bg`, like a sheet, with no line on its leading edge (the
  shading parts it from the page); no status fill. Two tile units wide plus its padding
  (`2 × tile-unit + space-s + 2 × space-m`), never under `pane-min` and
  never wider than the window (a phone: the whole width). The width is
  the same on every facet, so the panel never jumps; a longer text is cut
  with an ellipsis (`data-rk-tip="overflow"` shows it whole).
- **Motion:** whole from the trailing edge over `duration-whole`, its
  parts rising in it in waves, the title first, and back the same way
  over `duration-small` ([motion.md](motion.md#from-the-edge)).
- **Behaves as a sheet:** it shades the rest (`behind` and the blur), a
  tap on the shading closes it, it holds focus, Escape closes it, it sits
  in the platform's modal layer and has a visible way out (its close
  button).
- **Content:** groups, each a heading over rows with a switch
  (`rk-toggle rk-toggle--row`: the name leads, the switch ends the row)
  or a slider (`rk-range`). A panel whose areas no longer
  fit its height puts them behind opener tiles at its foot
  ([below](#opener-tiles)): a tile there opens, it never switches.
  It may carry a pivot for its facets (settings and notifications), in
  the facet level.
- **Input it cannot hold** (a password for a new network) is asked in a
  sheet over it.

### Choosing in place

Picking one of several values in a group (a network, a device, an
output) does not open anything over the panel: the group gives its place
to the list of values, under a row "back · name" (`.rk-in-back`), and the
list slides in like the next item of a place. The back row, Escape and
← go back up to the group, with focus on the control that opened the
list; levels may nest. It is the tree's ← (up to the parent) and the
compact split's crumb, in one surface. `inPlace(scope)` does it on the
web: a control with `data-rk-in="ID"` opens the list with that id in the
place of its group (`[data-rk-group]`). The second level of a menu can
work the same way.

```html
<section class="rk-region" data-rk-group aria-labelledby="g-net">
  <h2 class="rk-kicker" id="g-net">network</h2>
  <ul class="rk-rows"><li><button class="rk-btn rk-btn--quiet" data-rk-in="nets" data-rk-in-name="wi-fi">wi-fi · home</button></li></ul>
</section>
<section class="rk-region" id="nets" aria-label="wi-fi" hidden>…the networks…</section>
```

### Opener tiles

A panel whose areas no longer fit its height (sound, network, display,
the session) does not make its user scroll through all of their groups:
each area gets a tile that says how it stands and opens the area's level
in the panel.

- **The tile opens; it never switches.** A press opens the area's level
  and does nothing else. What the area holds is switched in the level:
  its toggle switch first, then its rows. The tile has no pressed state
  and no accent fill: its state is a word, so a tile that says "off"
  looks like one that says "on". It takes a status fill and word only
  for a real status (the network failed), as any tile.
- **On it:** the area's icon at the top leading corner
  (`size.tile-icon`), its name at the foot and its state word under the
  name ("bluetooth" over "off", "wi-fi" over "Home"), each one line, cut
  with an ellipsis. No chevron: its press and its growing say that it
  opens, as a tile's press and its place do. Its name is read first, then
  its state: a button named "bluetooth, off".
- **Sizes:** one tile unit (half the panel's width) or two units wide
  (its whole width), the wider for an area that says more. A tile is
  one unit high or lower, down to what it shows: its padding, icon,
  name and state word (107px at the default sizes: 12 + 48 + two lines
  + 12). A product that is short of room lowers it, so the panel keeps
  its room above the grid. There is one height for all the tiles of a
  grid; only the width is one unit or two.
- **At the foot.** The tiles are one grid at the panel's bottom edge,
  inside its padding, in a fixed order. What is not in a tile stands
  directly above it, so all of it is one block at the foot, near the
  hand and near the control that opened the panel; the panel's title
  stays at the top, the free space lies between the title and the block,
  and the block grows upward. Tab goes as the eye does, from the top
  down. A panel taller than the window scrolls as one, the grid last. The grid
  is one tab stop, as every grid of tiles
  ([navigation.md](navigation.md#a-grid-of-tiles)).
- **Directly above the grid** stands what is used most and acts at once: the most
  frequent sliders (volume, brightness) and the most frequent on/off
  states, besides any group with rows that has no tile. A single state
  is a row with a switch, like the sliders' rows above it, and a press
  anywhere on the row switches it; two to four side by side are toggle
  buttons ([forms.md](forms.md#inputs)). So above the grid a row sets
  something, and in the grid a tile opens something. Either switches
  and does nothing else; its area's details are in that area's level. A
  state that is only on or off, with nothing more to it, has no tile of
  its own: it is one of these, or a toggle switch in a level that holds
  it.
- **The level grows out of the tile.** A press makes the tile grow in
  place into its level, on the panel's ground. It starts with the back
  row "back · name", then the area's groups with rows; choosing in
  place works inside it. The back row, Escape and ← shrink it back
  into the tile; Escape on the tile closes the panel. The motion is
  "Growing into a level" ([motion.md](motion.md)).
- **One height for all levels.** The levels of a panel are all as tall
  as the tallest level's content of the tiles that show, at most the
  room below the panel's head that shows (the title or the facet pivot,
  and the close button, stay; a panel that scrolls shows less than it
  holds), so
  every tile leads to a box of the same size. A shorter level fills
  that height on the panel's ground; a longer one scrolls inside itself, not with the
  panel, and keeps its controls' focus ring whole at its edges.
- **Where the level stands.** Its top edge starts at its tile's top
  edge and moves up only as far as it needs to end at the panel's foot,
  so the way from the tile to the level's first control stays short.
  Its controls stand one focus ring's reach (6px) inside its edges,
  because the level clips and leaves its controls' rings that room
  (accessibility.md).
- **What the level does not cover** stays where it was, visible and out
  of reach: no focus, hover or press gets to it. A press there shrinks
  the level back into its tile and does nothing else, as a press
  outside closes a floating surface.
- **A double click** on the tile opens the level, and its second press
  acts on nothing in it: the level stands under the tile's place, where
  the first control may be.
- **Focus** goes into the level as it opens (its chosen entry, else its
  first control) and back to the tile as it closes, at once: no key
  waits for the motion.
- **Reduced motion:** the level stands at once, and on the way back the
  tile does.
- **The state word follows the level:** what is switched there, the
  tile says once the level has shrunk back.

On the web: `button.rk-tile.rk-opener` with the icon, `.rk-opener-name`
and `.rk-opener-state`, an `aria-label` ("bluetooth, off") and
`data-rk-in` naming its level; its grid is a `.rk-tiles`, the last child
of the panel's content. The content (`[data-rk-group]`) and the levels
share one place, `.rk-levels`, in the panel's form after its head.
`inPlace(scope)` grows the level out of the tile, measures the panel's
tile levels when one opens and places it with its shared height and top
edge; the product lowers the tiles with `--rk-opener-h` (a length, or 0
for as low as the tiles' content).

```html
<div class="rk-levels">
  <div data-rk-group>
    …sliders, a row with a switch, groups…
    <div class="rk-tiles">
      <button class="rk-tile rk-opener" type="button" data-rk-in="bt" aria-label="bluetooth, off"><svg class="rk-icon" aria-hidden="true"><use href="#rk-i-bluetooth"/></svg><span class="rk-opener-name">bluetooth</span><span class="rk-opener-state">off</span></button>
    </div>
  </div>
  <section class="rk-region" id="bt" aria-label="bluetooth" hidden>…its toggle switch, its devices…</section>
</div>
```

rekta-core has no side panel yet: its sheets come from the top
([platforms.md](platforms.md#what-rekta-core-does-not-draw-yet)).

## Layers

From bottom to top:

| Layer | What |
|---|---|
| Content | Places, panoramas, tiles, rows |
| `layer.sticky` | The section strip sticking on a phone |
| `layer.appbar` | The app bar |
| `layer.banner` | The status banner |
| `layer.toast` | The toast region |
| `layer.float` | Floating surfaces (menus, lists) in an implementation that stacks them by order; not needed where the platform has a layer of its own for them (the web's popover top layer) |
| Modal layer | Sheets (modal dialogs) and side panels, in the order they opened, with the floating surfaces the platform puts there (on the web the top layer, with popovers where the browser has them) |

- One modal at a time. A floating surface may open from inside a sheet;
  it sits above it. Only [a question of the
  system](shell.md#a-question-of-the-system) comes over a sheet that is
  open: the sheet waits under the shading and has the focus again
  afterwards.
- Escape closes the topmost thing first (see the key layers in
  [navigation.md](navigation.md#who-gets-a-key)).
- **Where a sheet stands.** At the top edge. In a compact window
  ([layout.md](layout.md)) at the bottom edge, near the thumb: as wide
  as the window up to the sheet's own width, square like everything
  else, `space-xl` of the page left above it, and its last row clear of
  the system's own bar and of the on-screen keyboard. A window that
  turns compact while a sheet is open moves it there without a motion.
  The side panel and the session's actions
  ([shell.md](shell.md#the-session)) keep their edges, and a question of
  the system stands at the bottom edge at every width, out of the app bar.
- **A finger draws a compact sheet away**, down over the edge it came
  from ([motion.md](motion.md#a-finger-on-a-surface)). It starts on
  words or free ground, never on a control (a button, a field or text
  that can be edited, a slider, an entry that can be chosen, a line that
  unfolds), and only where nothing is left to scroll upwards: until then
  the finger scrolls. Drawing it away is a close request like Escape:
  with unsaved input the sheet comes back and asks, and a sheet that no
  request closes does not follow.
  Nothing marks the gesture, no handle and no hint, since it is only a
  second way: the visible way out always stands.
- A sheet holds focus. Focus goes back to what had it once the sheet
  has gone, not as it starts to leave. Report the result of an action
  taken in a sheet after the sheet has closed, not as a toast beneath
  its shading.
- **What leaves is decided.** A sheet's answer is given as it starts to
  leave. From then on it takes no press, no key and no text, and the
  page behind it takes presses again: a press beside the sheet does what
  it says, and the sheet is gone at once. What counts is the box where the
  sheet stood as it began to leave, however far it has moved since: until
  it is gone, a press in that box does nothing at all, nor does the click
  that ends this press, so a double click on its button never presses what
  lies behind it. A key does nothing until the focus is back, so an answer
  pressed too late never counts; Escape only ends the leaving at once.
  Nothing changes the answer or asks again. This holds on every platform
  and for every surface that stands over another (a sheet, a side panel, a
  question, a menu, the palette); one that goes without a motion has it
  for nothing.
- **"Keep editing" leads back into the field.** When a sheet has asked
  about unsaved input and stays, the focus returns to the field that had
  it, also when a press on the shading took it from there.
- **Every sheet has a visible way out**: its safe answer, or a close
  button named "close" at its top corner. Escape and the shading are not
  enough: a touch screen may have neither key nor gesture, and a sheet
  may refuse the shading. On the web: the button is
  `.rk-btn--icon.rk-btn--quiet.rk-sheet-close` with `value="cancel"` and
  `aria-label="close"`, and `closedby="closerequest"` is the sheet the
  shading does not close; the markup is in
  [forms.md](forms.md#a-form-in-a-sheet).
- **Toasts stay below sheets**, always: the toast region is never lifted
  into the modal layer (on the web, never made a popover to reach the
  top layer). A sheet, or the palette, that has to
  say something while it is open says it inside itself, where the user
  is looking: a message in place under the field or list it is about
  (`.rk-hint`, or `.rk-empty` for a list with nothing to show; motion.md,
  "A message in place"). A toast is for what happened, once nothing
  covers the page; a hint inside the sheet is for what is happening in
  it.
