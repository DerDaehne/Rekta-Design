# Forms and decisions

## How a control is known

A control is known by four things, never by a box drawn around it:

- **its word:** a UI word, lowercase and semibold
  ([typography.md](typography.md#weight-and-case)), or, for an icon
  alone, its glyph with a name for assistive technology;
- **the hand pointer** over its whole target (on the web
  `cursor: pointer`); "not allowed" while it is disabled, "progress"
  while it runs;
- **the hover tint** (`hover`) over its whole target, where a pointer
  can rest;
- **the sink** when it is pressed: it scales to `row-press-scale` over
  `duration-press`, and back over `duration-small` when let go
  ([motion.md](motion.md#press)); a word in the app bar and a menu's
  item do the same. A control that answers the press by changing (a
  toggle button, segments, a toggle, a slider) does not sink as well,
  nor does a disabled one.

Its target is `control-height` high, and a button's never under
`size.touch-target` (44px) under a coarse pointer, whatever the density and
however small its visible shape (the other controls follow in later parts).
The focus ring goes around that whole target ([accessibility.md](accessibility.md#focus-on-fills)). A
shape that carries a state (the primary button's block, a pressed
toggle button's ink, a tile's fill) is the control's own; a frame that
only encloses is not. Under more contrast and forced colours the frames
come back ([below](#buttons)).

## Buttons

A button is its word. Size never ranks buttons; the kind does
([one size of control](#one-size-of-control)).

| Kind | How it looks | For |
|---|---|---|
| button (`.rk-btn`) | its word in `text-primary`, no frame | an action |
| quiet (`.rk-btn--quiet`) | its word in `text-quiet`, no frame | a secondary action beside others, a row's action, a sheet's close |
| primary (`.rk-btn--primary`) | the one filled block: `accent` with its word in `on-accent`, square corners | the action a group leads with; at most one in a group |
| destructive (`.rk-btn[data-status="error"]`) | the error square (`status-error-full`, a tag's 8px square) before its word in `text-primary`; never filled, never primary | an action that cannot be undone ([dialog levels](#dialog-levels)) |
| toggle button (`.rk-btn[aria-pressed]`) | pressed, an ink block with its word in `bg`; not pressed, a quiet button | a frequent state in a compact row ([inputs](#inputs)) |
| icon button (`.rk-btn--icon`) | its glyph, square at the control's height | an action a glyph says ([below](#one-size-of-control)) |

Every kind takes the hover tint and the sink of every control, and the
focus ring around its target. Two states change it:

- **Waiting:** a button whose action runs keeps its kind's look and its
  width, says what it is doing ("saving…"), and after
  `timing.busy-delay` the work line runs under it; the pointer says
  progress. It refuses presses but is not disabled
  ([states.md](states.md#pending-actions)).
- **Disabled, with its reason:** its word, and a destructive one's
  square, turn `disabled`; a fill goes; no tint, no sink. The reason
  stands beside it ([disabled controls say why](#disabled-controls-say-why)).

**More contrast and forced colours** bring the frame back. Under more
contrast every button without a fill gets a 2px frame in its word's
colour: ink on a button and a destructive one, `text-quiet` on a
quiet one, `disabled` on a disabled one. The primary block and a
pressed toggle button are filled already and keep their fill. Under
forced colours every button gets the 2px frame in the system's colours
(the frame is there, transparent, and the platform colours it; a
disabled one's in `GrayText`), and the destructive square takes the
text colour, since the fills are gone.

```html
<p class="rk-actions"><button class="rk-btn rk-btn--primary" type="button">save</button><button class="rk-btn" type="button">preview</button><button class="rk-btn rk-btn--quiet" type="button">reset</button></p>
```

## Fields

A label above, the control, a hint below that turns into the error when
there is one (see the Field component). Required fields carry no mark;
an optional one says "(optional)" in its label (`rk-optional`).

The caret is the text colour, one pixel wide. Selected text takes the
accent with on-accent text, as any selection does (on an accent fill,
such as a selected row, it turns over: on-accent with accent text). The
caret's height and its blinking are the platform's; rekta-core draws
its own, as a platform does: as high as the text plus 4px, blinking for
ten seconds after the last edit, then standing still.
Typed text that stands as a title (a search that names the place it
shows) follows the same rules at the title's size.

## Inputs

Native where it can be: a select, a number, a date and a time are the
platform's own controls in Rekta's frame (`rk-input`), so their pickers,
keyboard handling and screen-reader support come for free. The rest are
Rekta's own.

| Need | Control | Notes |
|---|---|---|
| one of many, a list you know, more than five options or long labels | `select.rk-input` | a chevron, the platform's own list (see below) |
| one of many, a long list or one to search | combobox (`rk-combo`, `Rekta.combobox()`) | filters as you type; floats below like a menu; without `free`, keeps only a choice from its list |
| one of many, two to five short options seen at a glance | segments (`rk-segments`) | joined buttons, the chosen one in ink; radios underneath |
| on or off, acting at once (a setting, a row's done or enabled state, a filter) | toggle switch (`rk-toggle`) | a switch to assistive technology (on the web `role="switch"`); never a checkbox |
| on or off, sent with a form | checkbox (`rk-switch`) | waits for "save" |
| on or off, acting at once, two to four frequent states side by side (quick settings) | toggle button: a button with a pressed state (on the web `.rk-btn[aria-pressed]`) | pressed in ink; icon, word and state word |
| a whole number | stepper (`rk-stepper`) | − field +, repeats while held, says when its limit is reached |
| a rating | segments with words, or a whole number | "good", "4 of 5"; never stars ([own-elements.md](own-elements.md#what-rekta-leaves-out)) |
| a value on a scale | slider (`rk-range`) | ink fills up to the value; an `<output>` shows it |
| a date or a time | `input[type=date | time].rk-input` | the browser's own pickers |
| files | drop zone (`rk-drop`, `Rekta.drop()`) | dashed until files are dragged over it; dropping files elsewhere never opens them |

**On or off: three controls, and the behaviour picks one.** A toggle
switch, a checkbox and a toggle button are the whole of it; the
look wanted never decides. The chosen row of a selection, with its
checkmark (`rk-check`), is the state of a row, not a fourth control
([collections.md](collections.md#selection)).

**Acts at once, or waits for "save".** This is the one rule for on/off
controls, wherever they stand. A state that takes effect the moment it
changes (a row's done or enabled state, a setting, a filter that applies
as it is ticked) is a **toggle switch** (`rk-toggle`, `role="switch"`),
or, in a compact row of frequent states, a **toggle button**. A choice
that is only collected, and takes effect when the form is sent, is a
**checkbox** (`rk-switch`). The names are close; the behaviour decides,
not the look wanted. A checkmark in a selection (`.rk-check`) is neither:
it marks a chosen row, it sets nothing.

**One of many: three controls.** Segments for two to five short options
seen at a glance, a select for a list you know (and for more than five
options or long labels), a combobox for a long list or one to search.
A radio is no control of its own: a group of radios is segments, and
on the web the segments are radios underneath (`role="radiogroup"`, so
the arrow keys and the screen reader are the platform's). The ring and
dot that `.rk-switch` drew around `input[type=radio]` are deprecated for one
release; the CHANGELOG says what to change. A menu's chosen option keeps
the mark of a menu ([states.md](states.md#floating-surfaces)).

- **Toggle switch:** a square-cornered frame (2px `text-primary`), an
  ink fill (`text-primary`) growing from the leading edge when on, a
  solid ink bar as the thumb, and the state word ("on", "off") beside it. It acts at once, so it never sits in a form that waits for
  "save": use a checkbox there.
- **A row with a switch** (`.rk-toggle.rk-toggle--row`): one state among
  rows, such as "dark" under a panel's sliders, takes a row of its own:
  its name at the leading edge, the switch and its word at the trailing
  one. A press anywhere on the row switches; the whole row takes the
  tint and the focus ring, as it is one control.

  ```html
  <label class="rk-toggle rk-toggle--row"><span class="rk-toggle-label">dark</span><input type="checkbox"><span class="rk-toggle-track" aria-hidden="true"></span><span class="rk-toggle-word" data-on="on" data-off="off" aria-hidden="true"></span></label>
  ```

- **Toggle button:** where two to four frequent on/off states stand side
  by side, with no room for a row each (wireless, do not disturb, dark
  appearance), each is a
  button with `aria-pressed` (the platform's pressed state elsewhere):
  its icon beside its word, a state word below in `font-size-small`
  (`.rk-btn-state`: "on", "off", or a short value such as the network's
  name). Pressed, it takes an ink fill with words in `bg`, as a
  chosen segment does; not pressed, it is a quiet button. A press
  switches it at once and, like the toggle switch, needs no undo. It
  has one action: the details of what it switches (the networks behind
  wireless) are never a second part of the button; in a side panel they
  are the level of the area's opener tile
  ([states.md](states.md#opener-tiles)). Focus,
  and disabled with a reason, are every button's; disabled, it keeps
  its state (pressed, a `disabled` fill). A state word that only says
  on or off is `aria-hidden`, since `aria-pressed` says it; with
  `data-on` and `data-off` it writes the one that holds.

  ```html
  <button class="rk-btn" type="button" aria-pressed="true"><svg class="rk-icon" aria-hidden="true"><use href="#rk-i-bell"/></svg><span>alerts<span class="rk-btn-state" data-on="on" data-off="off" aria-hidden="true"></span></span></button>
  ```

- **Combobox:** ↓ or Alt+↓ opens, ↑ ↓ move, Enter chooses, Escape
  closes, then clears (it never goes back while it has something to
  close or clear). The current choice carries a tick without a box. A
  remote list shows the loading line while it waits, and says so when it
  fails.
- **Select:** the field's frame with the chosen option and, at its end,
  the combobox's chevron: 8 × 4px, a 1.6px stroke in the text colour,
  pointing down. Where the platform has a list of its own (a browser, a
  phone), the select opens that, and the chevron stays as it is. Where
  Rekta is the platform and draws the list (rekta-core, a desktop shell),
  the chevron turns up while the list is open, and the list is the
  combobox's: it floats under the field, at least as wide as it, with
  the chosen option marked by a tick without a box (a value, not a
  setting, so not a menu's square). Enter, Space or Alt+↓ open it; in it
  the keys of every floating surface ([states.md](states.md#floating-surfaces)):
  ↑ ↓ wrapping, Home End, a letter, Enter or Space chooses, Escape
  closes and focus stays on the field. Closed, ↑ ↓ Home End and a letter
  change the choice without opening it, as a platform's select does. A
  list too long to fit under the field is a combobox's, not a select's.
  Expanding in place (the options as rows in the field's box, pushing
  what is below down) is declined: it moves the content below, which
  none of Rekta's floating surfaces do; a list that floats leaves the
  page where it was.
- **Date:** where the platform has a picker of its own (a browser, a
  phone), the date field opens that. Where Rekta draws it (rekta-core, a
  desktop shell), the field opens **the month** below it, as a floating
  surface: the month's name and year over the weekdays, arrows to the
  month before and after; the weekdays in the label's voice, Monday
  first (ISO 8601, in every locale: a week has one shape everywhere);
  only the month's own days, in `size.day-cell` (36px) squares, body
  size in tabular figures; no week numbers. Today is framed by a 1px
  line in the text colour, 2px inside its cell; the chosen day takes the
  accent with on-accent figures; the keys' day carries the focus ring.
  Keys: ← → a day, ↑ ↓ a week, Page Up and Page Down a month (with
  Shift a year), Home and End the month's first and last day, Enter or
  Space takes the day, Escape closes and focus goes back to the field.
  Month and weekday names are a date, so content: they are written as
  the language writes them ("October 2026", "Mo"), not lowercased like
  UI words; `Intl` gives them on the web, `rk_strings` in rekta-core.
- **Segments** are for options that fit on one line; more than five, or
  long labels, go in a select.
- **Files:** each file becomes a row with its size, a progress bar while
  it uploads and its status; a file that is too large says why in its
  row, never in a dialog.

## A month to look at

A month shown only to be read (a calendar at a clock, a schedule's
overview) is the picker's month on the ground, without its edge and its
arrows: name and year, the weekdays, the days, today framed. It
**chooses nothing**: no day takes focus, a press, a hover tint or the
accent, and it has no keys of its own; it is read as a table. It shows
the month it is given, this one by default. An app that pages through
months puts its own buttons beside it (and back to today); one that
marks days with events adds a mark under the figure, never a fill.

```html
<table class="rk-month">
  <caption>October 2026</caption>
  <thead><tr><th scope="col" abbr="Monday">Mo</th><th scope="col" abbr="Tuesday">Tu</th>…<th scope="col" abbr="Sunday">Su</th></tr></thead>
  <tbody><tr><td></td><td></td><td></td><td>1</td>…</tr>…<tr>…<td aria-current="date">29</td>…</tr></tbody>
</table>
```

rekta-core: `rk_month(year, month)`, `rk_month_set()`.

## Check late, correct early

- A field is checked when it is left after an edit, never while it is
  first being typed in, and never before the user has touched it.
- Once a field shows an error, it is checked again on every keystroke,
  so the error goes away the moment it is fixed.
- On sending, every field is checked. With errors, a **summary** comes
  first in the form (`rk-errors`): a sentence with the error square ("2
  fields need attention") and a link to each field ("start time: 25:00 is
  not a time of day"), `space-m` below, no fill and no line. It takes focus, so it is
  read at once; its links move focus to their field. Each field keeps
  showing its own error.
- Every error is cause and remedy in one sentence, at the field.

The summary's markup, as `form()` writes it and as a server renders it
for a form sent without the script:

```html
<form novalidate>
  <div class="rk-errors" role="group" tabindex="-1" aria-labelledby="f-errors">
    <p id="f-errors">2 fields need attention</p>
    <ul>
      <li><a href="#start">start time: 25:00 is not a time of day. Use hh:mm, up to 23:59.</a></li>
      <li><a href="#name">name: A project called “Release notes” already exists. Choose another name.</a></li>
    </ul>
  </div>
  <div class="rk-field" data-status="error">
    <label class="rk-label" for="start">start time</label>
    <input class="rk-input" id="start" aria-invalid="true" aria-describedby="h-start" value="25:00">
    <span class="rk-hint" id="h-start">25:00 is not a time of day. Use hh:mm, up to 23:59.</span>
  </div>
  …
</form>
```

- It is the form's **first child**, a group named by its sentence to
  assistive technology, focusable but not a tab stop. On the web:
  `role="group"`, `tabindex="-1"`.
- **Focus:** it takes focus as the place arrives with a refusal (the
  first paint already carries it) and each time the form is sent with
  errors. On the web: a server-rendered refusal puts `autofocus` on it,
  or calls `focus()` on load.
- Each link names the field's label, a colon, then the field's own
  sentence, and leads to the field; following it moves focus to the
  field. On the web: a fragment link to the field's `id`, which works
  without the script.
- A refusal for the whole form is the sentence alone, without a list.
- The fields keep their own errors (the status, the hint, and the field
  is invalid to assistive technology), so the summary is never the only
  place. On the web: `data-status="error"` and `aria-invalid`.

The showcase's accent form shows it: send it with an empty name.

## When the server says no

The send runs as a pending action (the button says "saving…"). A refusal
shows the same way as a check, and the refused field waves once
([motion.md](motion.md#refusal)): at the field when it names one ("A
project called 'Release notes' already exists. Choose another name."),
or in the summary for the whole form ("Could not save: the database is
read-only until 15:00. Your changes are still here."). Input is never
thrown away by a refusal. A field that stands on the bottom edge itself,
in [a question of the system](shell.md#a-question-of-the-system), has its
sentence above it, under its label.

## Leaving with unsaved input

While a form differs from how it was loaded or last saved, leaving its
place (a link, back, Escape, the platform's back or forward) asks first,
in a sheet: "Leave without saving?", with "keep editing" as the safe,
primary answer and "discard changes" beside it, as the destructive
button. Escape and a tap on the shading keep editing. Discarding puts
the form back as it was. Closing the window asks as well; on the web
that is the browser's own question. An unchanged form never asks.

## Dialog levels

How much an action asks depends on what it costs to take back:

| The action | Asks | Example |
|---|---|---|
| Can be undone | Nothing: it happens, and a toast offers undo | archive, mark done, approve |
| Cannot be undone, small | A sheet whose button repeats the verb; the safe answer is primary | delete one draft |
| Cannot be undone, wide | The same sheet, naming what will go ("12 runs and their logs") | delete a project |

After a confirmed deletion the focus goes where it goes after any removal
([collections.md](collections.md#removing-entries)), not to the button
that went with its entry (on the web: `focusAfterRemoval()`).

Prefer making an action undoable over asking about it. A sheet never
asks "Are you sure?": it names the action and its consequence.

**The destructive button.** The button that takes an action that cannot
be undone (in that sheet, and the one that opens it) is
`.rk-btn[data-status="error"]`: the error square before its word, as
a tag carries it, the word in `text-primary`; never filled and never
primary, since the safe answer is primary. `confirm({ safe: 'cancel' })` and `rk_confirm()` with
`cancel_is_safe` make their `ok` this button, and the questions about
unsaved input make "discard changes" one. `--check` holds the square to 3:1 on the
ground and the surface in every theme, as every status mark. It marks
what cannot be taken back, not a warning: an undoable action (archive)
never wears it.

```html
<p class="rk-actions"><button class="rk-btn rk-btn--primary" value="cancel">keep the project</button><button class="rk-btn" data-status="error" value="ok">delete the project</button></p>
```

## A form in a sheet

A sheet is a modal surface ([platforms.md](platforms.md#glossary)): it
holds focus, shades what lies under it, is closed by Escape, by its
visible way out and, where the sheet allows it, by a press on the
shading, and gives focus back where it was; assistive technology hears
it as a dialog named by its title. On the web: `<dialog class="rk-sheet">`,
opened with `showModal()` and run by `sheet()`; a `<form method="dialog">`
inside it makes each button's `value` the sheet's answer, and
`aria-labelledby` names it by its title.

- **Compact, it stands at the bottom edge** and can be drawn away
  ([states.md](states.md#layers)). With the on-screen keyboard up it
  stands above the keyboard, its field and its actions in view.
- **A visible way out.** Every sheet has one a finger can reach: its
  safe answer ("cancel", "keep it"), or, where the sheet has no such
  answer, a close button at its top corner. A sheet the shading does not
  close cannot be closed by Escape or the shading on a touch screen,
  which has no Escape key. On the web: `closedby="closerequest"` is
  that sheet; with `closedby="any"` the shading closes it too.

  ```html
  <dialog class="rk-sheet" closedby="closerequest" aria-labelledby="t">
    <form method="dialog">
      <p class="rk-kicker">group</p>
      <h2 class="rk-group" id="t">Rename the group</h2>
      …
      <p class="rk-actions"><button class="rk-btn" value="cancel">cancel</button><button class="rk-btn rk-btn--primary" value="save">rename</button></p>
      <button class="rk-btn rk-btn--icon rk-btn--quiet rk-sheet-close" value="cancel" aria-label="close"><svg class="rk-icon" aria-hidden="true"><use href="#rk-i-close"/></svg></button>
    </form>
  </dialog>
  ```

- **Unsaved input asks before it goes.** One modal at a time, so the
  question is not a second sheet: it takes the sheet's place, inside it.
  While the form differs from how it was loaded, every close request
  (Escape, the shading, the cancel button, the platform's back) asks:
  "unsaved · Discard what you entered?", with "keep editing" as the
  primary, focused answer and "discard changes" beside it. Escape or the
  shading while it asks keep editing; focus goes back where it was. A
  save closes without asking; so does the app's own decision to close.
  An unchanged form never asks. Escape, Escape, Escape keeps asking and
  keeping. On the web: `sheet(dialog, { dirty: () => … })` asks while
  `dirty()` is true, on every close request (Escape, the shading, a
  `value="cancel"` button); `dialog.close()` is the app's own decision;
  `sheet()` takes Escape on its `keydown`, where a page can always stop
  it, while a system back gesture reaches the page only as the dialog's
  `cancel` event, which a browser lets a page stop once per click or
  key, so a second gesture in a row closes the sheet.

## One size of control

Rekta has one control height per density, `control-height`: 44px where
a touch screen is present, 32px with a fine pointer only. There is no
small button and no small field, on purpose:

- **Touch.** A smaller control on a touch screen would fall below
  `size.touch-target` (44px); one that only looks smaller, with an
  invisible larger hit area, overlaps its neighbours in a row of them.
- **Calm.** Size does not rank controls; the kind does. A secondary
  action is a quiet button (`.rk-btn--quiet`), not a smaller one.
- **Density is the lever.** A user or a product that wants more on the
  screen picks the compact density, and every control shrinks together.

### Three heights

Whatever someone presses has one of three heights:

| Height | How high | What has it |
|---|---|---|
| **row** | `control-height`, 44 or 32px by density | a button, a field, a select, a segment, a slider, a switch and its row, a menu's item, a table's row, an entry to choose from a list |
| **bar** | 48px in every density, in a bar of `size.appbar-height` | a control in the app bar; a place in the compact bar fills its height (56px) |
| **tile** | `size.tile-unit`; an opener tile down to what it shows | a tile |

A row's height is its least: an entry with two lines of words, or a
toggle button with its state word, grows by its second line and is still
a row. Smaller measures are parts of a control: a switch's track, a
slider's thumb, a check's box, a day in a month. Two things are no
controls in this sense: a title that leads somewhere and a link in
running text are type, as high as their words, and the buttons in
a title bar belong to the window's frame and follow its height
([shell.md](shell.md#title-bar)).

### Actions on a row

For actions on each row of a list, use a quiet icon button at the row's
height, the row's context menu (right click, long press, the menu key),
or the selection mode's app bar for several rows at once.

**The icon button** is `.rk-btn--icon` (with `.rk-btn--quiet` for row
actions and a sheet's close): square at `control-height`, inside
`.rk-rows` and `.rk-table` too, never smaller than
`size.touch-target` under a coarse pointer, whatever the density. The
glyph is 20px. It has no words, so it **needs an `aria-label`** (a
tooltip, `data-rk-tip`, may repeat it for the mouse); the focus ring is
the button's own.

```html
<button class="rk-btn rk-btn--icon rk-btn--quiet" type="button" aria-label="more for build 4182" data-rk-tip="more"><svg class="rk-icon" aria-hidden="true"><use href="#rk-i-more"/></svg></button>
```

## Disabled controls say why

A control that cannot act now stays visible and says why in a hint next
to it ("Archive needs at least one done job."), linked to it, so the
reason is read with it. It stays focusable and is disabled to assistive
technology, unlike a control the platform disables outright, which a
keyboard user could not reach to hear the reason (on the web
`aria-disabled`, never `disabled`). No tooltips: a pointer rests, a
finger does not, so on touch a tooltip never shows.

One exception: **the app bar.** There is no room beside a control in
it, and a reason there would push the middle out and the controls into
"more". A disabled app-bar control shows its glyph and word in
`disabled`, takes no hover or press tint and stays focusable; its
reason is its tooltip, read with it as its description (on the web
`aria-describedby`), shown after
`timing.tip-delay` under a resting pointer, at once on keyboard focus,
and on touch when the control is tapped: it cannot act anyway, so the
tap takes nothing away. Moved into "more", the reason goes with it: the
menu names it in the label, "print (needs a printer)", like every
disabled item ([states.md](states.md#floating-surfaces)).

On the web, `disable(control, reason)` does this: it writes the reason into a
`.rk-hint.rk-why` placed right after the control and linked by
`aria-describedby` (the control's `data-rk-why` names it, so a page can
place the hint itself), and `disable(control, false)` takes it away. On
an app-bar control (`.rk-ab`) the reason goes into its tooltip
(`data-rk-tip`) and a hidden element the control is described by,
instead of a hint beside it. In
a `.rk-actions` row the hint takes the rest of the row beside the
buttons (`.rk-actions > .rk-why`).

**The disabled look** is the same whether a control is disabled by the
platform or with a reason (on the web `disabled` or
`aria-disabled="true"`): the parts below turn
`disabled`, nothing else changes, and hover and press tints stop.

| Control | What turns grey |
|---|---|
| button (`.rk-btn`) | its word, a destructive one's square, and its frame where more contrast draws one; a fill goes |
| checkbox (`.rk-switch`) | the frame, the mark and the label |
| toggle switch (`.rk-toggle`) | the frame, the fill, the thumb, the label and the state word |
| field, select, date, time (`.rk-input`) | the frame and the text, a select's chevron with it |
| combobox (`.rk-combo`) | the field as above, and its chevron |
| stepper (`.rk-stepper`) | the field as above, both buttons' frames and signs |
| slider (`.rk-range`) | the thumb, the fill up to the value and the `<output>` beside it; the empty track stays a hairline |
| segments (`.rk-segments`) | every frame and word; the chosen one keeps a `disabled` fill, its word in the ground colour. One option, or the whole group (on the web `aria-disabled` on the fieldset) |
| drop zone (`.rk-drop`) | the frame and every word; it takes no files |

On the web, `aria-disabled` alone changes the look and what assistive
technology hears, not what the control does: `disable()` also refuses its clicks
(the stepper's buttons and the drop zone refuse by themselves); a
product that sets the attribute itself keeps the control from acting.
