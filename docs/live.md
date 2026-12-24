# Live data and undo

## The live contract

Live data is Rekta's reason for motion, so it has to keep a promise:
what looks current is current, and what is not says so.

- **Freshness is said.** A live region carries an age line: "updated
  just now", "updated 12 s ago", "updated at 14:05". It counts in
  wall-clock time, so reduced motion never stops it.
- **Stale says so.** With no update and no heartbeat for
  `timing.stale` (30 s, a product may choose its own), the region is
  stale: the age line takes the waiting square and says "stale · no
  update for 2 min", values turn `text-contrast-high`, sparklines fade.
  Nothing pretends to be live.
- **Offline says so.** When the connection drops, the region says
  "offline · last update 5 min ago" and keeps its last values; the
  banner carries the state for the whole app.
- **Holding still.** While the pointer rests on a region or focus is in
  it, it holds still: updates wait, a quiet button says how many ("3
  updates waiting · show"), and they apply when the region is let go or
  the button is pressed. Nothing moves under the pointer, nothing jumps
  while someone reads. The same key replaces a waiting update, so a held
  value catches up in one step.
- **Heartbeats.** A source with nothing new to say still beats, so
  silence never looks like staleness.
- **Pausing is the user's.** A paused, halted or offline banner state
  stops live drawing everywhere; the regions turn stale on their own.
- **On the web:** `live()` runs a region. Its state is `data-rk-live`
  (`fresh`, `stale` or `offline`), `data-rk-held` says it holds still,
  the age line is `.rk-age` and "updates waiting" a quiet `.rk-live-more`
  button.

## A growing list: a trace, a log

A list that grows by appending (a build's log, a request's trace, a
chat-like timeline) reads in time order and keeps the live contract.

- **New rows at the end**, oldest first: it reads down like a transcript.
  (A list of current things with the newest on top, such as
  notifications, is not a log: there new items enter at the top and
  push nothing the user is reading, because they come above it only
  while the list is scrolled to its top.)
- **Following the newest.** While the list is scrolled to its end (within
  one row), it follows: new rows come in and the list keeps its end in
  view. Scrolling away (up), the pointer resting on it or focus in it
  stops following; the list then holds still, rows append below out of
  sight, and a quiet button at its end says how many ("12 new · show",
  the same look as "updates waiting"). The button, or
  scrolling back to the end, shows them and follows again. Nothing ever
  scrolls the list while the user reads it.
- **Arrival.** A row that comes in view while following enters like any
  new row in a list (`enter(el)`: it slides in over `duration-moderate`).
  More than a few rows a second arrive at once, without motion; under
  reduced motion they simply appear. A row that arrives out of sight has
  no motion.
- **Step rows.** A row that marks something other than an entry (a
  manual intervention, a phase starting, a resume after a pause) is a
  full-width row whose words are in the kicker style (lowercase,
  `text-contrast-high`, the time and who: "paused by ana · 14:02"), and
  no line; a status square (on the web `.rk-tag[data-status]`)
  only where it is a status. It never takes a fill and never moves the
  rows around it.
- **Assistive technology:** the list is a log (polite, additions only;
  on the web `role="log"`), so new rows are read as they come; with many
  per second, say the count instead ("12 new lines") through the
  region's status.
- **Age and staleness** as for every live region: the age line counts
  from the last row or heartbeat; a stopped trace says it has stopped
  ("finished at 14:20") rather than turning stale.

## A conversation

People writing to each other, or a person and a program that answers, is
a growing list (above) of posts. They stand one under another at one
edge, across the whole width: no bubbles, no sides, no colour per person
or for the program ([collections.md](collections.md#a-person)).

- **A post** says who in semibold and when in the meta tone on one line,
  its text under it, `space-m` from the next post. The person's own
  posts say "you", or their name where several people write.
- **An answer that grows** says "writing …" where its time will stand,
  under the busy line ([states.md](states.md#data-states)). New words
  fade in where they stand (`duration-short` · `ease-base`,
  [state](motion.md#state)): no typing cursor, no word that slides.
  Under reduced motion they are simply there and the line stands still.
- **It holds still for whoever reads further up.** The end is followed
  only while it is in view (within one row). Any scroll up, however
  short or slow, stops it at once, and so does focus on an earlier post;
  the answer then grows below, out of sight, and nothing on screen moves.
  Once something stands out of sight, a quiet "new · show" at the end of
  the list leads back, as scrolling back does. Unlike in other growing lists the pointer resting on it
  holds nothing: it rests there all the time, and an answer someone
  waits for should not stop for it. Sending always leads to the end.
- **The line to write in** stands under the posts: a field of one row
  that grows with its text to four times the control height and then
  scrolls, and its button "send", the primary one. Enter sends,
  Shift+Enter starts a new line. What is sent is a post at once.
- **"Send" becomes "stop"** while an answer grows: the same button, the
  same place and width, and it can be pressed the whole time. Escape
  stops too. A press on the button means the word it began on: when the
  word turns under it, and when it begins within `timing.second-press`
  after the word turned or after a press that did nothing (the second half
  of a double click, a double tap or a key struck again and again), it does
  nothing, by pointer, finger or key.
  A press let go beside the button is none, and a key held down presses
  once, in the field too.
  The field takes text meanwhile; Enter there always means "send" and
  waits for the answer.
- **Stopped, the words stay,** and a last line in the meta tone says so:
  "stopped · the rest is missing". An answer that breaks off for another
  reason says that one there, with what to do.
- **Assistive technology** hears who is writing, and the post once it is
  complete or stopped, never word by word; posts that come together are
  said together, none in another's place. The list is one tab stop; ↑ ↓
  go from post to post, Home and End to the first and the last.
- **No sound of its own:** whoever is looking at it sees it
  ([sound.md](sound.md#three-reasons)). A post that arrives while the
  conversation is not open is a notification.

On the web: `chat()` ([behaviour.md](behaviour.md#chatel--onsend-onstop-me-)).

## A program's steps

A program that works for the person (an agent, an automation, a long
job) keeps a log of what it does: a growing list (above), oldest first,
following the newest and holding still while the person reads.

- **The head** says who and what: the program's picture icon and name
  ([states.md](states.md#a-program-at-work)), its task in one line
  ("tidy the meeting note"), its state as a tag in the program's words
  ("active" while it works, "waiting for you", "failed", "done") and
  the age line, which says "finished at 14:20" once it stops.
- **A row is a step:** the time in tabular figures, a sentence with its
  verb in the past ("changed the title", "read 3 files"), and what it
  acted on, cut with an ellipsis: "14:02 · changed the title · Meeting
  with the team". The head names the program once; a row names who
  only where someone else stepped in.
- **Detail in place.** A step with more to show (a tool's input and
  output, a command and what it printed) opens its detail under its row
  as a tree item opens its children ([collections.md](collections.md#tree)):
  the chevron turns, the detail opens and closes as a tree branch does
  ([motion.md](motion.md#arrive-and-leave)). The row is a button that says whether it is open
  (on the web `aria-expanded`); Enter or Space opens and closes it. Code
  and output stand in a block to copy
  ([typography.md](typography.md#a-block-to-copy)).
- **Phases and interventions are step rows** (above): a phase starting
  ("planning · 14:02"), waiting for the person ("waiting for you ·
  14:05", with the waiting square), the person stepping in ("paused by
  you · 14:06", "undone by you · 14:07").
- **A failure** is said in the row of the step that failed, cause and
  remedy, as a failed region says it
  ([states.md](states.md#data-states)); the head's tag turns `failed`,
  and the steps before it stay.
- **One record for every reader.** A row's words are the ones the
  person sees, in a fixed order (time, sentence, object), so a screen
  reader (the list is a log) and a program reading the log back get the
  same record.
- **Its task in the app bar:** while it runs, the task is a running
  thing in the bar, and choosing it opens this log
  ([navigation.md](navigation.md#running-things-in-the-bar)).

## A notification centre

A product that shows notifications from many senders (a desktop shell, a
messaging hub, an admin console) keeps them in a centre: a list of
current things, newest on top (above), not a log. Where it lives is the
product's choice; a side panel is one place for it
([states.md](states.md#side-panel)). Nothing here is tied to a
notification protocol.

- **Order:** by time alone, newest on top; no groups by sender, so the
  order never jumps.
- **A row:** the sender's picture or icon ([shell.md](shell.md#picture-icons)),
  its title, the time in tabular figures at the end, one line of text cut
  with an ellipsis; its actions as buttons with verbs. An entry with
  progress (a file transfer, a job) carries its progress bar and its
  status word, and updates in place.
- **Arriving:** a new notification enters the centre at the top and shows
  once as a toast; the toast region still holds one at a time, so the
  others wait in the centre, not in a queue of toasts. With the toast
  comes its sound, but work with progress starts and ends silent and
  sounds only if it fails ([sound.md](sound.md#three-reasons)). The toast
  of an entry with progress says the work in words ("Copying 3 photos.")
  and never carries an action, not while the work runs, not when it
  ends and not when it fails: its verbs (pause, resume, cancel) stay in
  its row in the centre. A cancel throws away half-done work and cannot be
  undone, so it does not stand where a toast comes in under someone's
  hand.
- **Urgency:** low goes to the centre only, without a toast; normal shows
  its toast for `timing.toast`; critical keeps its toast until it is
  pressed or dismissed, and the next ones wait in the centre meanwhile.
  None of them takes a status fill: urgency is not a status. A failure
  the product itself reports keeps its status word and square, as
  anywhere.
- **Do not disturb** is a state of the whole app: a banner state
  ("quiet", neutral: a choice, not a problem, so no status fill), with
  "end" as its remedy. Toasts stop, the centre keeps collecting, and
  critical ones still show.
- **Removing:** each row has a quiet icon button (`close`, named
  "dismiss"); Delete removes the focused row and focus moves to the next;
  a row may also be dragged away towards its trailing edge
  ([collections.md](collections.md#removing-entries)). Every removal is
  followed by the undo toast. "dismiss all" is a quiet button at the end
  of the list, and its toast undoes it too. When the list is empty and
  the button hides with it, focus moves to the control before the list
  (where Shift+Tab from the list goes), else to the place's focus fallback
  ([behaviour.md](behaviour.md), "Where focus goes back"),
  as after the last entry's removal ([collections.md](collections.md#removing-entries)).
- **Empty:** the empty state, said plainly ("No notifications.").

How a product merges bursts, which screen shows the toast, and what it
keeps for how long are its own decisions.

## Undo

Anything a person does to data can be taken back: archive, edit, move,
remove. A confirm sheet is for what cannot be undone; everything else
asks for nothing and offers undo instead.

- Each action's toast offers undo for `timing.toast`; the window holds
  while the toast is hovered or focused.
- After the toast has gone, Ctrl/Cmd+Z still takes the last step back
  and Ctrl/Cmd+Shift+Z (Ctrl+Y) does it again, outside text fields (a
  field's own undo wins there). An undo's toast offers redo.
- The history is a list a product can show ("what you did"), newest
  first, undone steps struck through until something new is done.
- Undo restores the thing where it was: a row reappears in its place,
  a moved item goes back to its position.

### Steps a program took

- **One history, whoever acted.** What a program does for the person
  (an agent's edit, an automation's move) goes into the same history
  as the person's own steps, as it happens. Ctrl/Cmd+Z takes back the
  newest step, whoever took it; no program keeps a history of its own.
- **The toast names who.** A program's step is a sentence with the
  program as its subject: "Writing aid changed the title", and after
  an undo "Undone: Writing aid changed the title". The person's own
  steps need no name.
- **The history names who** for every step: its meta line says when
  and who ("14:05 · Writing aid"), the person's own steps "you" (or
  their name where several people share one history).
- **What cannot be taken back is no step of this history.** It asks
  first, as anything irreversible does
  ([forms.md](forms.md#dialog-levels)), whoever asks.
- **On the web:** `undoStack().do({ label, by })`. `by` names the
  program, `entries()` gives it back for the history, and the undo
  toast keeps such a label as written, since it starts with a name.
