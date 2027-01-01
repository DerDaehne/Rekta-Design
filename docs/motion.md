# Motion

Every motion in Rekta Design is one of twelve verbs, and each verb means
one thing. A motion is a case of its verb: it moves the way its verb
moves, so the same meaning looks the same wherever it appears. A new
motion first finds its verb and joins it as a case; only a meaning that
no verb has yet may become a new verb, as specific as these. A motion
is never added "because it feels nice", and a motion that says nothing
the change does not already say is left out. Each case keeps the
numbers given with it. A surface that shows other programs' windows
maps their movements onto the same verbs
([below](#other-programs-windows)).

| Verb | Means | Cases |
|---|---|---|
| [Press](#press) | "This heard you." | a press, a gesture hint, a refusal |
| [Arrive and leave](#arrive-and-leave) | "This one is new; that one is gone." | tiles building in, a row or tile arriving or leaving, a row dragged away, a place called up, the app bar's mode, something opened in place (a tree branch), a toast, a level indicator, a message in place, a status banner |
| [Step sideways](#step-sideways) | "Same place, the next one beside it." | a facet change, the next item, choosing in place |
| [Go](#go) | "You are now at a different place." | a place change, the pages of a place called up |
| [Step back](#step-back) | "This takes all your attention; the rest waits behind it." | the windows behind a full-screen place |
| [Glide](#glide) | "The same thing, moved; follow it." | a title picked down the side, the pivot strip, a panorama scroll, reordering, resize and re-flow, growing into a level, segments, a data morph |
| [From the edge](#from-the-edge) | "From outside this page; everything behind it stays." | a sheet, a side panel |
| [Float](#float) | "Options for this control, right here." | a floating surface |
| [News](#news) | "Something in this tile is new." | live tile news |
| [Draw](#draw) | "This is live, right now." | live indicators |
| [Wait](#wait) | "Working on it." | loading, pending |
| [State](#state) | "The same thing, in another state." | state changes, a whole-look change |

## One curve per verb, the time by size

A verb moves on one curve. How long it takes is one of five steps,
`motion.duration.press` (100ms), `quick` (150ms), `small` (250ms),
`part` (400ms) and `whole` (600ms), chosen by the size of what
moves. No motion multiplies a step by a factor of its own to get a time
between two; a movement between two steps takes the nearer one.

| Verb | Curve (`motion.easing.*`) | Time |
|---|---|---|
| Press | `base` | `press` in, `small` back |
| Arrive | `landing` | something small (a word in a bar, a tooltip) `small`; a part of a surface (a row, a toast, a banner, a message) `part`; something whole (a tile, a window, a part of a place called up) `whole` |
| Leave | `out` | `quick` where it stood; `small` for a long way out (a side panel, a sheet over the bottom edge); a floating surface goes at once |
| From the edge | `landing`; leaving, `out` | a sheet is a part, from either edge: `part`; a side panel is whole: `whole` |
| Float | `landing` | `small`; it leaves at once |
| Glide | `base` | inside a control `small`; across a surface `part`; a whole view (a pivot strip, a panorama) `part` on `pivot-glide` |
| State | `base` | `small`, without exception |
| Draw | `base` | [Draw](#draw) |
| Go | `out` leaving, `landing` arriving | a place is whole: `quick` leaving, `whole` arriving |
| Step sideways, step back, news, wait | their own, in their sections | their own |

An arrival takes a step longer than a change in place and still is
there sooner: `landing` has 90% of the way behind it after a third of
its time (83, 133 and 199ms at the three sizes) and spends the rest
settling. A press meets what arrives where it will stand, from the
first frame on; only [a question of the
system](shell.md#a-question-of-the-system) takes no answer before it is
wholly here. Leaving is always shorter than arriving, and nothing
leaves by running its arrival backwards.

Two movements keep a share of a step until their verb is settled anew:
the sideways step (0.75 × `part`, 300ms), and [news](#news), whose
old and new content share one `part`, a rolling digit's too.

### Where the numbers come from

**The curves** describe one thing with weight. `t` is the share of the
time, each formula the share of the way behind it, and each token the
cubic Bézier nearest to it in two decimal places:

| Curve | What happens | Formula | `cubic-bezier` |
|---|---|---|---|
| `landing`, arrive | it runs out like a list let go: in each seventh of the time what is left shrinks to about a third | 1 − e^(−7t) | 0.15, 0.98, 0.29, 1 |
| `base`, move | it stands, picks up speed and runs out as an arrival does | 1 − (1 + 7t) · e^(−7t) | 0.24, 0.21, 0.15, 1 |
| `out`, leave | it is pushed away, faster and faster | t² | 0.3333, 0, 0.6667, 0.3333 (exact) |

What draws itself, a line or a bar, and what swings between two rests,
the live pulse, move on `base` like everything else. `pivot-glide`
keeps a curve of its own, even at both ends, for a whole view.

**The durations** grow by 50ms more each time: 100, 150, 250, 400,
600ms (steps of 50, 100, 150, 200), so each size is felt as one step
slower than the one before. **The beat** of parts that come one after
another (`duration.greet`, 75ms) is half of `quick`, and an arrival
travels `arrive-distance` (32px), `space-l`, the step between a title and
what follows it.

`node scripts/build.mjs --check` works all of this out again.

## One after another

The parts of one surface that arrive together (tiles building in, a place,
a side panel, the windows of a workspace) come in waves: at
most four, `motion.duration.greet` (75ms) apart everywhere, the title
in the first, everything after the third wave with the fourth. The order
is the reading order, from the front to the back, for windows too. In a
place a wave is a whole section
([A place called up](#a-place-called-up)). News that
several tiles get at once keeps the same beat. Where a finger draws the
surface in, the waves follow the finger instead of the time
([A finger on a surface](#a-finger-on-a-surface)). Under reduced motion
there are no waves: every part stands at once.

## Nothing out of nothing

What was not there a moment ago comes by its verb, however small it is:
a figure or a line on a lock screen arrives as something small, a
deeper list or a question that takes a form's place steps in sideways, a
busy line fades in and out as a state change, a new ground or picture
cross-fades. Nothing is simply there from one frame to the next.

There is one exception, and it is the hand: what someone types or drags
shows in the next frame (a search's places and hits, a slider's value, a
scroll), because there the person's own movement is the motion.

## Turning round

What is still coming can be sent away, and what is leaving can be called
back. Either turns round at once, from where it stands, on the curve of
its new direction, and takes only the share of that direction's time
that is left of its way, `motion.duration.press` (100ms) at least: a
panel closed halfway in leaves in half its leaving time. What turns
round again counts what is left of the whole way, not of the shortened
run it breaks off, so it is no more hurried the third time than the
first. No surface finishes first, starts over or jumps to an end to
turn. This holds for every surface, by whatever it is closed: a key, a
press, a finger. A state that changes back while it still changes (a
tint, a switch) turns round the same way.

## A finger on a surface

A surface a finger moves (a panel or a start screen drawn in from an
edge, a sheet drawn down over the bottom edge it came from, a row
dragged away) follows it one to one: nothing eases, lags or
runs ahead of the hand. Let go, it goes on or back as in
[Turning round](#turning-round), and two things decide which way:

- **its speed.** At `motion.transform.flick-speed` (0.5px a
  millisecond) or faster, the direction decides, also before half the
  way;
- slower, or at rest, **half the way** decides.

A mouse has no momentum: half the way decides for it.

**The finger leads the parts too.** Where a surface that is called up
brings its parts in one after another ([One after
another](#one-after-another)), a finger that draws it in brings them in
the same way: the farther it draws, the more of them are there. The
waves follow the surface's way instead of the time. The share of its way
that the surface has behind it is the share of their whole arrival that
the parts have behind them, counted from the start of the first wave to
the rest of the last. A side panel's takes 3 × 75 + 600 = 825ms, so with
the panel a third of the way in, its parts show what they would show
after 275ms; each keeps its own rise, fade and curve. A start screen's
takes the same time once it has four sections, and the windows behind it
step back by the same share.

- **The finger goes back:** the waves run back with it.
- **Let go to go on:** the rest of the waves runs on in time from what
  shows, for the share of their arrival that is left. None starts over
  and none jumps.
- **Let go to go back:** the parts leave from what shows as they do when
  the surface is closed, a side panel's with the panel, a start screen's
  all at once and downwards; nothing leaves by running its arrival
  backwards.

Drawn in all the way, the parts stand as soon as the surface does. This
holds for every surface a finger draws in whose parts come in waves when
it is called up: a side panel, a start screen. One that has no waves
gets none from the finger, and one that stands and is drawn out leaves
as it does when it is closed.

Under reduced motion the surface still follows the finger, always:
reduced motion takes away what moves by itself, and what the hand moves
is no animation. Its parts stand in it from the start. Let go, the rest
is done in one frame.

## Press

| Case | Duration · easing | Meaning |
|---|---|---|
| **Press** | `motion.duration.press` (100ms) in, `motion.duration.small` (250ms) back · `motion.easing.base` · a button, a word in a bar, a menu item, an entry of a floating list: scale `row-press-scale` (99%), as a selectable row; a tile: tilt up to `motion.transform.tile-tilt` (8°) towards the pressed point, scale `tile-press-scale` | "This heard you." A tile only where it opens something; a tile and a row show the whole sink even after a quick tap. One answer per press: what answers by changing (a toggle, a toggle button, segments, a slider) does not sink as well. |
| **Gesture hint** | `motion.transform.nudge-distance` (16px) the gesture's way and back, `motion.duration.small` (250ms) each way · `motion.easing.landing` | "Something goes this way here." Only on a part that answers a gesture nobody can see (a swipe), when someone taps it instead; it moves only after that tap, never on its own, and never on a part whose gesture shows itself. Words near it still name the gesture: the hint points at them, it does not replace them. Under reduced motion there is no hint; the words are enough. |

## Arrive and leave

| Case | Duration · easing | Meaning |
|---|---|---|
| **Tiles building in** | Each tile rises `motion.transform.arrive-distance` (32px) over `motion.duration.whole` (600ms) · `motion.easing.landing`, very quick at first and settling long; it is whole after `motion.duration.small` (250ms), on the same curve. Tiles follow one another in their order (`--rk-i`), `motion.duration.greet` (75ms) apart, four steps at most: the rest go with the fourth. Everything rests after 3 × 75 + 600 = 825ms | "This view is assembling itself from live data right now" — a first paint should not look like a static printed page. The travel is long enough to be seen arriving, not appearing, and it ends on the exact resting pixels, without overshoot. Only on arrival: the first paint, or a place that opens without a motion of its own. After a [place change](#go) its parts have already come in, and tiles do not rise again; sparklines draw in either way. A re-render of live data never replays it. The arrival lasts 3 × `duration-greet` + 2 × `duration-whole` + 50ms (1.475s), the time the last tile and a sparkline after it need; it is `data-rk-arriving` on the place (`turned` after a place change), which `arrive(el)` sets and removes (a framework router calls it after a client navigation), and a page without `rekta.js` sets and removes itself ([behaviour.md](behaviour.md)). |
| **Place called up** (a launcher, a start screen) | Its sections rise in waves, `motion.duration.greet` (75ms) apart, each part `motion.transform.arrive-distance` (32px) over `motion.duration.whole` (600ms) · `motion.easing.landing`; it leaves all at once, `motion.transform.nudge-distance` (16px) down with a fade, over `motion.duration.quick` (150ms) · `motion.easing.out`; [below](#a-place-called-up) | "Here is your tool, and away again." |
| **A word in the bar gives way** (to a message that comes in over it) | it goes and comes back as something small: out over `motion.duration.small` · `motion.easing.out`, back over `motion.duration.small` · `motion.easing.landing` | "Just making room; I am still here." |
| **Arriving, leaving** | Arriving, on `motion.easing.landing`: a row `motion.duration.part`, 6px from above with a fade; a tile `motion.duration.whole`, 6px rise, from 96%. Leaving: `motion.duration.quick` (150ms) · `motion.easing.out`, a row drifts 12px towards its trailing edge, a tile shrinks to 90%, with a fade. Then the rest close the gap (reorder). A control in a one-line bar (the app bar, a toolbar, a row of tags) has no path: it arrives and leaves by the fade alone: `motion.duration.small` arriving, being small, `motion.duration.quick` leaving, on the same curves. The bar's middle line arrives the same way. Leaving, it fades first and then its neighbours close the gap; arriving, the mirror: its neighbours glide apart first and it fades in once they have made room, so nothing lies over anything. A part that leaves while it is still arriving leaves from where it stands: its opacity and path as at that instant, with the duration and curve of leaving, so nothing jumps; under reduced motion it is gone at once | "This one is new; that one is gone." Filtering, archiving and undoing it, a live event, a pinned tile, a file dropped in. More than 60 changes at a time apply at once: motion is for a few things moving, not a whole list replaced. A path from above would lead out of a bar of fixed height, one towards the trailing edge into the next control. |
| **A row dragged away** | the row follows the pointer sideways towards its trailing edge; let go past half its width, or thrown that way ([A finger on a surface](#a-finger-on-a-surface)), it goes on out of sight with a fade over `motion.duration.quick` · `motion.easing.out` and the rest close the gap (reorder); let go before, or thrown back, it glides back over `motion.duration.small` · `motion.easing.base` | "Gone, the way you pushed it." The undo toast follows, as for every removal. |
| **Mode change (app bar)** | `motion.duration.part` · `motion.easing.landing`, 12px rise with a fade | "The bar now acts on your selection" — and back. Its commands change, the bar stays. |
| **Opening in place** (a tree branch, what a row or a section holds) | open `motion.duration.part` · `motion.easing.landing` to its height, with a fade; close `motion.duration.quick` · `motion.easing.base`, since what stands below comes to rest | "These belong to it." |
| **Toast** | `motion.duration.part` (400ms) · `motion.easing.landing`, 12px from its edge with a fade; leaving `motion.duration.quick` · `motion.easing.out`, 12px back | "Something happened"; a toast with an undo action shows a countdown rather than just vanishing, so the user can see their window closing. A notification from another program enters whole from the window's edge instead, without a fade, and leaves back out whole, in the same times: "this came from outside". |
| **Level indicator** | arrives as a toast, once; pressed again, it stays and its meter glides to the new value over `motion.duration.part` · `motion.easing.base` (as progress); it goes `timing.level` after the last change, as a toast leaves | "The key did this, and this is where it stands now." It never arrives twice for one run of presses. |
| **A message in place** (error summary, a refusal under a cell, waiting updates) | `motion.duration.part` · `motion.easing.landing`, fade + 8px from above; a cell's refusal and the button for waiting updates are small: `motion.duration.small` | "This needs you, here." Once on arrival; it does not move again, also when its words change while someone types. |
| **Status banner** | `motion.duration.part` (400ms) · `motion.easing.landing`, fade + 8px; it leaves over `motion.duration.quick` · `motion.easing.out`, 8px back up, whether its state ended or the person hid it. Its room opens and closes as a glide (`motion.duration.part` · `motion.easing.base`) | A persistent state change (e.g. "the system is halted") announces itself once via this fade-in, then stays static — its *colour* (not continued motion) carries which kind of halt it is. Hidden, it goes as an ended state goes: no motion of its own. |

### A place called up

A launcher or a start screen is called, not travelled to: it comes up to
you over what was there. It is called up and left many times an hour, so
it is there at once: no part waits for another place, for the windows
behind it or for its title.

- **Coming.** The first wave starts in the first frame: the title with
  the first section. Then section by section, from the front to the
  back, `motion.duration.greet` (75ms) apart, the fourth with all that
  follow; a search field and a strip of the sections come with the third
  wave, however few sections there are. In a stacked place
  ([compact](layout.md#window-size-classes)) a search field stands above the content and
  comes with the title, in the first wave. A section moves as one, its
  heading with its tiles. Each part rises
  `motion.transform.arrive-distance` (32px) over `motion.duration.whole`
  (600ms) and is whole after `motion.duration.small` (250ms), both on
  `motion.easing.landing`: the motion of every arrival, at its whole
  time. With four sections everything rests after 3 × 75 + 600 = 825ms.
- **Leaving.** Every part at once, over `motion.duration.quick` (150ms) ·
  `motion.easing.out`: it fades and goes `motion.transform.nudge-distance`
  (16px) down, against the way it came. The pressed part sinks in first
  and goes last, a beat (`motion.duration.greet`) after the rest and not
  before its press has sunk in (`motion.duration.press` after it began).
- **The windows behind it** step back while it comes and come forward
  while it leaves ([Step back](#step-back)).
- **In an app without windows behind it,** the place it is called from
  makes room: it fades where it stands (`motion.duration.quick` ·
  `motion.easing.out`, a pressed part last), then the place called up
  comes. When that has left, the other fades back in where it stood
  (`motion.duration.small` · `motion.easing.landing`): it was there all
  the time. This holds for every change with a place called up on one
  side, forward and back.
- **Between two of its pages** (a start screen and its list of all
  programs) you go as between any two places: sideways ([Go](#go)).
- **Turning round.** Sent away while it comes, or called back while it
  leaves, every part goes on at once from where it stands, without waves
  ([Turning round](#turning-round)). A finger that draws it in leads its
  waves ([A finger on a surface](#a-finger-on-a-surface)).
- **No title is carried** into it or out of it
  ([Place change in detail](#place-change-in-detail)): it comes with its
  first section, and a title on its way would hold the rest up.
- **Reduced motion:** the end states at once.

On the web `data-rk-called` marks such a place, in rekta-core
`rk_controller_set_called`. Only a place that is called up and left many
times an hour is one, never a place that should merely open faster:
between other places the way sideways says where you went, on or back
([Go](#go)).

## Step sideways

| Case | Duration · easing | Meaning |
|---|---|---|
| **Facet change (pivot)** | 0.75 × `motion.duration.part` (300ms) · `motion.easing.landing`, travels `motion.slide-distance` (24px) from the trailing edge, with a fade | "Same place, different facet." The direction of travel matches the facet's position in the pivot's fixed order. A pivot that picks the place (the top-level strip or list) goes to it instead ([Go](#go)). |
| **Next item, same place** (a queue, a wizard's step, a split's detail, a question or a countdown that takes a form's place, a deeper list in the same surface, a menu's second level among them) | as a facet change: 0.75 × `motion.duration.part` (300ms) · `motion.easing.landing`, `motion.slide-distance` (24px) with a fade, from the trailing edge going forward, from the leading edge going back; compact, a split's panes go as places do instead ([Go](#go)) | "The next one, where the last one was." Only after a real advance (next, previous, done, picking another item); never on the first display, and never when the same item only gets new data. |
| **Choosing in place** (a panel's group opens its list) | as the next item in a place: 0.75 × `motion.duration.part` · `motion.easing.landing`, `motion.slide-distance` with a fade, the list from the trailing edge; back, the group from the leading edge | "One level down, in the same place." The panel and its width stay. |

Both this and [going to a place](#go) move sideways, and they are told
apart by what moves. Here one part changes in a page that stands: it
moves as one block, by a short way. There everything goes: the whole
page leaves, and the next one comes part by part.

## Go

| Case | Duration · easing | Meaning |
|---|---|---|
| **Place change** | The place you leave slides `motion.transform.arrive-distance` (32px) towards the leading edge while it fades, every part at once, over `motion.duration.quick` (150ms) · `motion.easing.out`, the pressed part a beat later. Then the next one comes from the trailing side: each part travels the same 32px over `motion.duration.whole` (600ms) and is whole after `motion.duration.small` (250ms), both on `motion.easing.landing`, in waves `motion.duration.greet` (75ms) apart. Back, both run the other way round; right to left mirrors both. [Below](#place-change-in-detail) gives the waves, the pressed part and the title that is carried along | "You are now at a different place." The way it goes says whether you went on or back. A carried title adds "and you went into this one." Reserved for real navigation between places (a history entry, or the pivot that picks the place), never for a facet or section change. |
| **The pages of a place called up** (a start screen and its list of all programs) | as a place change; no title is carried ([A place called up](#a-place-called-up)) | "The other page of what you called." |

Nothing turns in depth: no part swings, tips or shows a back. The only
part that tilts is a [pressed](#press) one, under the finger.

### Place change in detail

The numbers are tokens; a native implementation reads them, never copies
them.

- **What a part is.** A tile, a control, a line of text, a row, or
  anything that shows something of its own; a plain layout box or a
  scroller lets its children go one by one. Parts out of the window's
  sight stand still.
- **The waves.** As in [a place called up](#a-place-called-up): the title
  with the first section, then section by section from the front to the
  back, the fourth with all that follow. After 3 × 75 + 600 = 825ms
  everything rests, and most of it is where it belongs long before.
- **Coming is the arrival.** Tiles do not build in again after it;
  sparklines still draw in.
- **The pressed part** sinks in first and goes last, a beat
  (`motion.duration.greet`) after the rest and not before its press has
  sunk in (`motion.duration.press` after it began). It leaves out of its
  press, with no step between the two. A tile opened without a press (by
  a key, by the router) first sinks in its middle, without tilting.
- **At rest nothing is left.** A part is let go in the frame it lands, on
  the pixels it rests on: nothing shifts, sharpens or settles afterwards.
  A part on its way past the side of the place gives nothing to scroll
  to.
- **The carried title.** A part that opens a place may name its title
  (`data-rk-carry` on the web, `rk_view_set_carry` in rekta-core). It
  does not go with its part: when the part leaves, the title stays where
  it stood while the rest of the place goes. Then it travels over
  `motion.duration.part` on `motion.easing.pivot-glide` to where the
  new place rests its title (its first `.rk-title`) and lands exactly on
  those pixels, growing to that title's size on the way; where the words
  differ, the old ones fade over the first half of the travel above the
  new ones. The new place's waves start half the travel (200ms) later
  than they would; the part that holds a title being carried back comes
  at once and lands with it. Back runs it the other way: the place's
  title travels into the part that opened it.
- **Turning round.** Sent back while it comes, or called back while it
  leaves, every part goes on at once from where it stands, without waves
  ([Turning round](#turning-round)). A title on its way stands where it
  is seen and travels on from there.
- **A finger** that draws a place in leads its waves
  ([A finger on a surface](#a-finger-on-a-surface)).
- **The place's name in the app bar** (`.rk-place-name`, where the strip
  stood) goes with the place: it belongs to the place, not to the bar. A
  router that changes only the area under the strip changes the whole
  place then.
- **Reduced motion:** the next place stands at once, its title too.

## Step back

**The windows step back, a place comes forward.** A full-screen place
(a start screen, an overview, a launcher, an editor of tiling areas, a
picker that covers the screen) over other programs' windows
takes all the attention, so the windows go back instead of staying where
they are, as they do behind a sheet.

- **Opening:** the windows shrink about the screen's centre to
  `motion.transform.step-back-scale` (0.86) and darken to
  `motion.transform.step-back-brightness` (0.78) over
  `motion.duration.part` · `motion.easing.base`; the place's ground
  (`glass`, with the blur behind it) fades in over the same time. The
  place's parts do not wait for them: they start coming in the same
  frame, as [a place called up](#a-place-called-up).
- **Closing:** the windows come back to their size and brightness over
  `motion.duration.part` · `motion.easing.base` and the ground fades
  out, from the frame on in which the parts start to leave.
- **Turned round** midway, the windows go on from where they stand.
- **Reduced motion:** the end states at once.

rekta.css and rekta-core draw no other programs' windows; the two tokens
are there for the surfaces that do.

## Glide

| Case | Duration · easing | Meaning |
|---|---|---|
| **Title picked down the side** | `motion.duration.small` (250ms) · `motion.easing.base`: the title in sight steps in by `space-m` and darkens; the one before steps back | "This one." The step says which was picked; the size stays, so the list never reflows. |
| **Pivot strip** | `motion.duration.part` (400ms) · `motion.easing.pivot-glide`: the strip glides by the new title's place in the order; the active title grows and the one before shrinks over `motion.duration.small` (250ms) · `motion.easing.base` | "Here, now." The glide shows where in the order you went; the size change, lighter and quicker, which title is in sight. |
| **Panorama scroll** | by the keys or the strip: `motion.duration.part` · `motion.easing.pivot-glide`; by wheel, touch or scrollbar: native scrolling; an active section indicator transitions over `motion.duration.small` (250ms) | "Same place, you're looking sideways." Not a place change and not a facet change — nothing about the current facet or place has changed, only the scroll position. |
| **Reordering (FLIP)** | `motion.duration.part` (400ms) · `motion.easing.base`, computed per-element (first/last/invert/play); dragged and keyboard-moved items alike | "Something just moved because of what you did" — an item leaving, arriving, or changing group should be *seen* moving, not just appear/disappear, so cause and effect stay visible. |
| **Resize and re-flow** | `motion.duration.part` (400ms) · `motion.easing.base`, FLIP: the resized box scales from its old size while its content fades back in over the last 45%; the boxes around it glide to their new places. A box that grows without scaling (only its edge moves, as a control in a one-line bar does) keeps its content standing, with no fade; a count in it still peeks (live tile news) | "This grew (or shrank), and the rest made room." A tile changing size, a grid re-flowing around it. Content is never seen stretched. |
| **Growing into a level** (a panel's opener tile opens its level) | as resize and re-flow: `motion.duration.part` (400ms) · `motion.easing.base`, FLIP. The level starts on the tile's box and scales to its own, its fill turning from the tile's to the panel's ground and its content fading in over the last 45%; what it grows over stays where it was, covered. Back, the mirror: the tile starts on the level's box and scales to its own, the ground turning to its fill and its words fading in over the last 45%, over what stood there all along. The motion is the same whatever the boxes: the level's box is the one states.md gives it (the height all the panel's levels share, its top edge at the tile's), not the whole panel below its head | "This area, opened where it stood." The tile does not go anywhere: the panel, its head and its width stay, and the level is the tile, grown. Under reduced motion the level stands at once, and the tile on the way back. |
| **A control scrolled into view** (by Tab) | `motion.duration.small` · `motion.easing.base`: the scroller glides by as much as it takes to show the control with its ring; focus is there at once. While the key is held it jumps | "It was just outside; here it is." |
| **Segments** | `motion.duration.small` · `motion.easing.base`: the ink block slides from the old choice to the new | "The choice moved here." The chosen label waits for the block; its text turns light halfway. |
| **Data morph** | `motion.duration.whole` (600ms) · `motion.easing.base`; the axis travels from the old extent to the new | "The same thing, measured again": new figures on the same labels bend the line or grow the bars to them. New labels redraw and draw in again. A sparkline moves its points the same way. |

Layers of a place that move at different speeds while it scrolls (a
parallax) are no case of any verb: the scroll already says "you're
looking sideways", and a second speed would say nothing more.

## Scrolling

The wheel, a key, a finger or the scrollbar sets the position at once:
what scrolls never lags behind the hand. Two answers lie over that
position, and both say something:

- **The gaps stretch: "you are going fast, and every item is still an
  item."** What the hand pushes ahead of it stays together, and only what
  follows is slow to come: the item under the hand stays under it, the
  gaps ahead of it, the way the content moves, stay as at rest, and each
  gap behind it grows by up to `motion.scroll.gap` (10px), in proportion
  to the speed, in full at `motion.scroll.speed` (1.8px a millisecond).
  So items farther behind the hand lie farther out. No gap grows by more,
  and none is ever closer than at rest, however unequal the items are:
  what stands between them (a heading) moves with them. Lists, tiles and
  the sections of a panorama all do.

  The hand is the finger, and after it lifts, for as long as the content
  runs on, the place where it lifted; with the wheel it is the pointer. A
  key and the scrollbar have no hand in the content: there everything
  follows, from the edge the content moves towards. When the way turns,
  the gaps close and open on the other side, and nothing jumps. Nor does
  it when the hand comes down elsewhere: a finger holds the item it
  finds, where it finds it, and the rest closes up to that. Near the end
  no item stands farther out than there is still to scroll, so the last
  one arrives where it rests.
- **The edge gives: "this is the end."** Scrolled on at the end, the
  content gives by up to `motion.scroll.give` (16px), less for every
  further bit, and comes back without overshoot.

A finger that draws the surface itself ([A finger on a
surface](#a-finger-on-a-surface)) scrolls nothing in it, so nothing there
stretches or gives; one that scrolls leaves the surface where it is.

**A row a key led to stays whole in view.** A key that leads to a row
outside the view scrolls just far enough to show it whole. It stays
whole, its focus ring included, while the gaps stretch: where they would
push it past the edge, the whole content gives way by that much, and the
gaps stay as wide as they are.

Both answers follow the speed smoothly (`motion.scroll.settle`, 70ms) and are
gone once the scroll rests: at rest nothing is moved and nothing is
computed. Only what someone scrolls answers, never a jump to a place, a
restored position or a glide. Presses and focus count where the items
are at rest. Under reduced motion there is neither.

## Refusal

What someone sent and the interface cannot take (a wrong password, a
form with an error) is answered where it was typed, in two movements at
once:

- **the sentence** that says what is wrong and what helps arrives under
  the field like every message in place: 8px from above with a fade,
  `motion.duration.part` · `motion.easing.landing`. Where the field stands on
  the edge itself, as in [a question of the
  system](shell.md#a-question-of-the-system), it arrives above the field, in
  the same way;
- **the field waves once**: `motion.transform.nudge-distance` (16px)
  towards the trailing edge over `motion.duration.press` (100ms) ·
  `motion.easing.base`, and back over `motion.duration.small` (250ms) ·
  `motion.easing.landing`. Once, never a shake: it says "here", it does
  not scold.

The field takes input from the first frame on; typing waits for neither.
The wave answers a send, so a check while someone fills a form shows only
its sentence. Under reduced motion there is no wave, and the sentence
stands at once.

## From the edge

| Case | Duration · easing | Meaning |
|---|---|---|
| **Sheets (dialogs, command entry)** | `motion.duration.part` (400ms) · `motion.easing.landing`, 16px from the top edge, its shaded + blurred backdrop fading in with it; leaving `motion.duration.quick` (150ms) · `motion.easing.out`, back up 16px, the shading fading out with it. It takes no input while it leaves; a close request or a press beside it ends the leaving at once | "A short question, from above; everything behind it stays exactly where it was." Sheets enter from the top edge (in a compact window from the bottom edge, next row), never scale in from the center, and leave the way they came. |
| **Sheets in a compact window** | `motion.duration.part` (400ms) · `motion.easing.landing`, whole from the bottom edge, its shading fading in with it; leaving `motion.duration.small` (250ms) · `motion.easing.out`, whole, back down over that edge. No fade: it travels its own height. A finger draws it down as well ([A finger on a surface](#a-finger-on-a-surface)), and the shading goes with it | The same short question, where the thumb is. It is still a part, so it arrives in a sheet's time; its way out is a long one, as a side panel's is. |
| **Side panel** | `motion.duration.whole` (600ms) · `motion.easing.landing`: the panel slides in whole from the trailing edge, its shading fading in with it; leaving `motion.duration.small` (250ms) · `motion.easing.out`, whole, the way it came. No fade: it travels its own width. Its parts rise in it as the parts of a place called up do: `motion.transform.arrive-distance` (32px) over `motion.duration.whole` · `motion.easing.landing`, whole after `motion.duration.small`, in waves, the title first, or led by the finger that draws the panel in ([A finger on a surface](#a-finger-on-a-surface)); they leave with the panel | "Settings and news for everything, from the side; everything behind it stays where it was." A sheet's meaning, from the side and for longer: something whole takes longer than a part, and a long way out longer than a short one. |
| **A question of the system** ([shell.md](shell.md#a-question-of-the-system)) | at every width as a sheet in a compact window: `motion.duration.part` (400ms) · `motion.easing.landing`, whole from the bottom edge, its shading fading in with it; leaving `motion.duration.small` (250ms) · `motion.easing.out`, whole, back down. From the same frame on, the middle of the bar fades out where it stands (`motion.duration.quick` · `motion.easing.out`) and the words beside it turn pale as a [state](#state) does. As the question starts to leave, the middle fades back in (`motion.duration.small` · `motion.easing.landing`) and the words turn back. Over a full screen the bar glides in and out with the question, in the same time on the same curve | "The bar itself asks you." |

**A question that follows a question** takes its place as the next item
does ([Step sideways](#step-sideways)): only its words step in, from the
trailing edge. The bar, the shading and the question's ground stand. Where
the next one needs more or less room, the ground grows or shrinks from
the bottom edge, `motion.duration.part` · `motion.easing.base`; its
content has its new lines at once and stands while the ground moves
([Glide](#glide)); so it does for a refusal that needs a
second line.

A notification from another program enters from the window's edge too
([toast](#arrive-and-leave)): it came from outside.

## Float

| Case | Duration · easing | Meaning |
|---|---|---|
| **Floating surface** | `motion.duration.small` (250ms) · `motion.easing.landing`, from its control: the edge at the control stands still while its last eighth (`motion.transform.float-reveal`), the side away from the control, is given free with a fade; leaves at once | "Options for this control, right here." |

## News

| Case | Duration · easing | Meaning |
|---|---|---|
| **Live tile news** | `motion.duration.part`. Peek: the old content leaves upwards by `motion.transform.peek-travel` (40%) of its height with `motion.easing.out` (0.6×), while the new one rises from 40% below with `motion.easing.base` (0.8×, after 0.2×); the tile clips both. A new status: everything the tile says peeks this way together, while its fill changes as a state does ([State](#state)); the tile itself stands | Peek: "a new number or line"; all of it: "a new status." A continuous reading (frames a second, requests a second) is no news: it changes in place. Inside a live region the change waits while the region is held. Several tiles with news within `duration-part` show it one after another in reading order, `motion.duration.greet` (75ms) apart, four steps at most (the rest with the fourth), so the order stays legible; each piece of news moves as it would alone, and only real news is ordered, never invented. Under reduced motion all of it appears at once. |

A tile that shows several items one after another peeks to the next one
the same way: "here is another of these"
([tiles.md](tiles.md#a-tile-with-several-items)). It is the one peek
without news, and it ends after one round.

A **digit that changes** (a clock's minute, its date, a countdown) rolls
as a tile's news peeks: only the digits that changed, the old one out
upwards and the new one in from below, over `motion.duration.part`;
the others stand. The figures are tabular, so nothing beside them moves.
A figure that someone moves (a slider's value) or that runs many times a
second changes at once.

## Draw

| Case | Duration · easing | Meaning |
|---|---|---|
| **Live indicators** | lines draw in over `motion.duration.whole` (600ms); bars grow over the same; the app bar's live pulse fades to a quarter and back over `motion.duration.pulse` (1400ms) · `motion.easing.base` | "This is updating right now." Reserved for genuinely live data — a finished/static item's charts render immediately, with no draw-in and no pulse, so stillness itself signals "done." |

## Wait

| Case | Duration · easing | Meaning |
|---|---|---|
| **Loading, pending** | a segment (`motion.busy.segment`) passes along a 2px line over `motion.duration.busy` (1200ms), linear, after `timing.busy-delay`; stands still at full width under reduced motion. A wait that blocks the screen shows the dots instead; a long one that holds the whole screen shows the large busy line, the same movement along `motion.busy.large-track` of the width, `space-s` thick, always from the left to the right, standing at full width in `text-faint` under reduced motion; at the start of a device, where an earlier stage left a mark, it runs between that mark and the word at the bottom edge (`motion.dots`, `motion.busy`; [data.md](data.md#progress) gives every number) | "Working on it." Never a shimmer or a pulse on placeholders: they stand still. |

## State

| Case | Duration · easing | Meaning |
|---|---|---|
| **State changes** (hover and press tint on whatever it lies, border, colour, underline, a busy line coming and going) | `motion.duration.small` (250ms) · `motion.easing.base` | The calm default for anything reacting to pointer/focus: nothing snaps, everything glides briefly. A column put back to its width, a value going stale, a progress bar's value glide the same way (progress over `motion.duration.part`). |
| **Whole-look change** (theme, accent, the ground or its picture) | `motion.duration.small` · `motion.easing.base` cross-fade (on the web a view transition, where the browser has them) | "Same page, new light." Nothing moves. |

A selected item's checkmark has no motion of its own: it fades in with
the item's fill, as a state change. Drawing it in would only repeat what
the fill already says. Virtual rows do not animate it: they are drawn again as they scroll.

## Other programs' windows

A surface that shows other programs' windows (a desktop shell, a window
manager, a remote desktop) gives each of their movements one of the
verbs above. None of it is tied to a particular desktop, compositor or
toolkit.

| Movement | Verb | Is | Why |
|---|---|---|---|
| A program starting, before its first window | [arrive, leave](#arrive-and-leave) | its running thing ([navigation.md](navigation.md#running-things-in-the-bar)) arrives in the app bar at once, as a control in a one-line bar does: its neighbours glide apart, then its icon and name fade in over `motion.duration.small`, in `text-primary`. After `timing.busy-delay` the loading line runs under its name ("Loading, pending") until the platform counts the start as over: when the first window comes, the line ends and the window arrives; when the program ends, or the platform's own wait for a start runs out with no window, the line ends and the running thing leaves as it came ("Arriving, leaving"). Rekta names no time of its own for that wait. A program that runs on without a window is then among the programs in the background ([navigation.md](navigation.md#programs-in-the-background)). A bar that holds no running things but names the window in front in its middle line names the program there, the same way | The press was heard and the program is on its way; the line says it is still coming, the window that it is here. |
| A window opening | [arrive, leave](#arrive-and-leave) | a tile arriving ("Arriving, leaving") | Something new is here. |
| A window opened from a tile | [arrive, leave](#arrive-and-leave) | a window opening, not a place change. Where the tile's place leaves with the press (a start screen), that place leaves as it always does ([a place called up](#a-place-called-up)), the pressed tile last, and the window arrives with the windows coming forward, from the same frame on; a window that comes later arrives when it comes | The place has done its work and goes; the window is something new, like any other. |
| A window closing | [arrive, leave](#arrive-and-leave) | a tile leaving; windows tiled beside it then close the gap ("Resize and re-flow") | That one is gone. |
| A window minimised | [arrive, leave](#arrive-and-leave) | leaving as a tile leaves, towards what holds it: over `motion.duration.quick` · `motion.easing.out` it shrinks about its centre to 90% and fades, travelling `motion.slide-distance` (24px) towards its running thing in the app bar; where the bar holds none, towards the edge that the place holding it comes from (a start screen called up from the bottom edge: down) | It is gone from sight, not gone: its way says where to find it. |
| A window restored | [arrive, leave](#arrive-and-leave) | the mirror, as a tile arrives: over `motion.duration.whole` · `motion.easing.landing` from 90% and 24px away on the same side, fading in | Back from where it was kept. |
| A window brought to the front (by a choice, a click, a key) | [state](#state) | no motion of its own: it is there at once; what changes with it (its title bar turning active, a see-through window turning opaque) changes as a state change | Nothing new arrived; the one you wanted is in front. |
| Re-arranging: tiling, maximising, restoring | [glide](#glide) | "Resize and re-flow" | It grew or shrank, and the rest made room. |
| A new window beside one already there | [glide](#glide) | the windows there first glide to their new places and sizes ("Resize and re-flow"), then the new one arrives as a tile, as any window opens | Room first, then the new one: both at once would be restless. |
| Full screen, entered or left | [glide](#glide) | "Resize and re-flow", with the app bar: the window's box grows from its frame to the whole screen over `motion.duration.part` · `motion.easing.base`, its picture hidden and fading in over the last 45%, while the bar glides out over its edge (`motion.duration.small` · `motion.easing.out`, [navigation.md](navigation.md#giving-way-to-full-screen)); leaving, the mirror, the bar gliding back in as an arrival (`motion.duration.part` · `motion.easing.landing`) | It grew to the whole screen, and the bar made room. |
| A window that opens in full screen (a game, a presentation) | [arrive, leave](#arrive-and-leave) | a window opening; only a change to or from full screen is the movement above | Something new is here, already at its size. |
| A window the person moves or resizes | [glide](#glide) | no motion of its own: it follows the pointer or finger directly and keeps its look (no wobble, nothing see-through beyond the person's choice); let go, it stays where it was let go, unless it docks | The hand moves it; anything added would lag behind the hand. |
| Docking: the preview of where a dragged window will go | [state](#state) | when the pointer reaches an edge where the window would dock, the preview fades in at its target as a state change (`motion.duration.small` · `motion.easing.base`); a new target (an edge, then a corner) glides it there over `motion.duration.part` · `motion.easing.base`; let go, the preview goes at once and the window re-flows into its place ("Resize and re-flow"); leaving the edge, the preview fades out over `motion.duration.small` | Where it will go, shown where it will be. |
| A window sent elsewhere by a key (a tile, the centre, another screen) | [glide](#glide) | "Resize and re-flow": its box glides to the new place; on a screen with another scale it takes its size there | It moved, and the rest made room. |
| A workspace | [go](#go) | a place change, its windows in waves ([One after another](#one-after-another)); a window taken along stays where it stood while the rest of the place goes, as a carried title does, and does not go with it | A different place, with its own windows; the one you took is still the same. |
| An overview of the windows | [step back](#step-back) | a full-screen place over them ([step back](#step-back)): the windows step back and its preview tiles arrive as a place called up; choosing one, its tile goes last while the windows come forward, the chosen one in front. The windows never travel into their tiles. A start screen that shows the running windows as preview tiles is such an overview | All of them as a place of their own, then back to the one you chose. |
| Showing the ground (every window aside for a moment) | [step back](#step-back) | not offered ([shell.md](shell.md#the-ground-of-a-workspace)) | The ground holds nothing to reach; the start screen does. |
| A program's dialog that holds its window (modal) | [from the edge](#from-the-edge) | a sheet over that window: from its top edge, its shading and blur over that window alone; the rest of the screen stays as it is | A short question about that window, from above; nothing else is asked. |
| A dialog that leaves its window usable (find, a tool window) | [arrive, leave](#arrive-and-leave) | a window: it opens and closes as one does | One more window to work in, not a question. |
| A program's popup (a menu, a list, a tooltip) | [float](#float) | a floating surface | For that control, right there. |
| A [see-through window](shell.md#see-through-windows) becoming active or inactive, or turning opaque or see-through for another reason | [state](#state) | a state change (`motion.duration.small` · `motion.easing.base`) | The same window where it was; only how much of what lies behind shows through changes. |
| **The windows step back, a place comes forward** | [step back](#step-back) | a verb of its own | A full-screen place over the windows. |
| From signing in to the first place | [go](#go) | the loading screen fades to the ground over `motion.duration.part` · `motion.easing.landing`; fixed bars glide in from their edges in the same time, on the same curve; the place's parts arrive as in a place change. Windows that come back with the session stand under the loading screen as it fades, with no opening motion of their own | The session is here; the place is the first thing in it. |
| Locking or leaving the session, and coming back to it | [step back](#step-back) | the windows step back and the lock or sign-in screen comes as a sheet; back, the mirror ([shell.md](shell.md#the-session)) | You leave it as it was, and find it so. |
| A question of the system itself (a permission, the system's password) | [from the edge](#from-the-edge) | it grows out of the middle of the app bar, whole from the bottom edge; the shading fades in with it over every screen, all but the bar ([shell.md](shell.md#a-question-of-the-system)) | The system asks, so everything waits for the answer. |
| A screen turning off or on, or changing its resolution, scale or rotation | [state](#state) | a whole-look change: the old picture cross-fades into the new over `motion.duration.small` · `motion.easing.base`; turning off fades to black over the same time, waking fades from black. Nothing turns or moves, a rotation neither | The same desktop, shown anew. |
| A window asking for attention, or a program not answering | [state](#state) | a state change on its running thing (`motion.duration.small` · `motion.easing.base`): the `warning` square and "waiting" or "not answering" ([navigation.md](navigation.md#running-things-in-the-bar)). Nothing blinks or pulses, and the window stays as it is | It needs you; it says so once, and goes on saying it quietly. |
| An edge or corner that calls a surface | [from the edge](#from-the-edge) | nothing as the pointer or a finger nears it: its answer is the surface it calls, following the finger | A hint never comes on its own ("Gesture hint"). |
| A picture taken of the screen | [from the edge](#from-the-edge) | no flash; its program says what it took, as a notification from another program ("Toast") | The picture is the program's news. |
| Something dropped on another program and refused, or a drag between programs cancelled | [glide](#glide) | it glides back to where it began over `motion.duration.small` · `motion.easing.base`, as a row let go before half its width does, thrown nowhere; a drop taken is the receiving program's arrival | Nothing moved; it is back where it was. |

**Reduced motion:** every movement in this table reaches its end state
at once ([below](#reduced-motion)); the loading line stands still at
full width, as everywhere.

**The pointer, magnifying the whole screen and a visible bell** belong
to the platform: Rekta adds nothing to them and suppresses nothing. A magnification a key changes shows as a
level indicator ([states.md](states.md#a-level-indicator)).

**A window's box while it re-flows.** Only the program can draw its
window at the new size, so while a window's picture is hidden in a
resize and re-flow, its box takes the average colour along the edge of
its last picture: a dark window stays dark as it grows. The picture is
never shown scaled; the new one fades in over the last 45%.

## Reduced motion

`prefers-reduced-motion: reduce` (or an explicit in-app motion-off
setting) sets every `motion.duration.*` token to `0s`. The `timing.*`
tokens stay: the toast's undo window is wall time the user needs, not
motion. A press under reduced motion only shrinks; it does not tilt. This must make every
case of every verb above instant, never skipped — the *end state*
each transition reaches (new place, new facet, reordered item, open
sheet) must still be reachable and still happen; only the perceptible
motion in between disappears. A build that hides content under reduced
motion rather than snapping to it instantly has a bug, not a feature.

Reduced motion takes away what moves by itself. What the hand moves is no
animation: a surface drawn by a finger follows it as always, its parts
standing in it, and once let go it stands at its end in one frame
([A finger on a surface](#a-finger-on-a-surface)).

Live indicators (the one category above that isn't a one-shot
transition) also stop under reduced motion — no pulsing, no drawing
animation — but the live *values* themselves must keep updating; reduced
motion removes animated presentation, not functionality.
