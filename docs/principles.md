# Principles

Seven principles say what Rekta wants, six [promises](#promises) say
what it never gives up, and everything else is a [default](#defaults):
the main case of a pattern, which a component may leave with a reason.
Every rule in these pages answers to a principle and gives its own
reason. So does every value: none stands there because another system
has it, and `node scripts/build.mjs --check` works the rules out again.
The words they use are in the [glossary](#glossary).

## One language for every surface

Rekta is one design language for every surface a product has: a shell
around other programs (a launcher, a lock screen, a notification
centre), a desktop app, a phone, a web app. It is first the design of a
desktop shell and its apps; the web is a profile of it, for installable
apps (PWAs). The same tokens, patterns and motion apply on each; a new
kind of surface gets new patterns in the same language, not a second
system.

Why: a person who has learnt one surface reads every other one, and a
product made of several surfaces reads as one product. How each
platform implements it: [platforms.md](platforms.md).

## Decide what matters

Each screen is there for one thing above all: a number, a state, a
question, a short sentence. Decide what it is, make it big and clear,
and strip what does not serve it. What stays is quieter and smaller;
nothing stays only because there is room for it.

Why: what stands alone is read first, and every part beside it takes
some of that attention away. Where it shows: the one thing that takes
the hero size ([typography.md](typography.md#what-matters)), the one
main title of a screen
([typography.md](typography.md#three-level-title-hierarchy)) and a tile sized by the importance of what it shows
([tiles.md](tiles.md#full-colour-status-tiles)).

## Content over chrome

The information is the interface. It sits directly on the ground,
grouped by space and by type; a hairline parts only a table's rows and
a menu's groups, never the rows of a list; never by a
card, a panel or a background shape around it. A tile is filled because
its fill is information, its status, not a container around it
([tiles.md](tiles.md#no-cards)). A row is the control: nothing needs a
box around it to be pressed or read.

Why: a box competes with what it holds for the eye; without it, the
words and numbers are read first. How a section spaces its parts:
[layout.md](layout.md#a-sections-space).

## Type creates the structure

Size, weight and space say what leads, what belongs together and what
follows. A title names the screen, a heading opens a section, a quiet
kicker gives the context above them, and the gaps between them group
what they hold. The order of a screen is read from its type, not from
lines and frames.

Why: type carries the meaning and the order at once, so a structure made
of type spends nothing on the screen that is not content. The levels and
the scale: [typography.md](typography.md).

## Words, shapes and motion are the controls

A control is known by its word, its shape and how it answers, not by a
box drawn around it: its word set small and semibold in lowercase, a
shape that carries its state (a toggle's ink, the chosen segment's
block, a tile's fill), the hover tint where a pointer rests, and the
sink when it is pressed. However small its visible shape, its target
keeps its full size ([promises](#promises)).

Why: a box around a word only repeats that the word can be pressed;
without it the screen keeps what acts and what it means. The words:
[typography.md](typography.md#weight-and-case); the size of a control:
[forms.md](forms.md#one-size-of-control); the press:
[tiles.md](tiles.md#press).

## Every motion means one thing

A motion is never decoration. It answers one question without words,
and the same question always gets the same motion:

- *Where am I now?* The whole place goes, and the next one comes.
- *Same place, another facet?* The facet slides in from its side.
- *Am I only looking sideways?* The panorama scrolls.
- *What is new, what is live?* A new thing arrives, a tile with news
  peeks, a live line draws in.
- *What did my action do?* What moved is seen moving, so cause and
  effect stay together.
- *Which one did I open?* Its title travels into the place it opens.

Every duration and curve is a token, and under reduced motion every
motion is instant ([promises](#promises)).

Why: a motion that means one thing teaches itself; a motion for show
teaches the eye to look away. Every motion and its meaning:
[motion.md](motion.md).

## Places, panorama, pivot, tiles: the core

- A **place** is where the person is: one screen with a name, reached
  by a press and left by back
  ([navigation.md](navigation.md#places-history-and-back)).
- A **panorama** is one place wider than the window, moved through
  sideways, by wheel, drag, swipe or keys. It is for one screen with
  more content than fits, grouped into named sections
  ([layout.md](layout.md#panorama)).
- A **pivot** is one place's ordered, named facets: the active one large,
  the others visible, dimmed, in a fixed order. It switches between views
  of the *same* thing, never between unrelated destinations
  ([navigation.md](navigation.md#pivot)).
- A **tile** is information that fills its whole area: its size follows
  the importance of what it shows, and its fill says at a glance what
  state it is in, or in a set without status, what it opens
  ([tiles.md](tiles.md)).

The panorama and the pivot exist at every level a product needs: a
top-level pivot picks the place; a panorama or a nested pivot orders
what is inside it.

Why: each answers one question a person always has (where am I, what
else is here, which facet, what state), so a person who has learnt them
reads every product made of them.

## Promises

Six rules hold in every pattern, product and component. No default
outweighs them, and no reason lets a component leave them.

1. **Contrast.** Text holds AA (4.5:1) on every ground and fill it can
   stand on, in every theme, and 7:1 under more contrast. The build
   measures each pair and fails when one falls short
   ([colour.md](colour.md#contrast-rule-aa-on-every-fill),
   [accessibility.md](accessibility.md#more-contrast-less-transparency)).
2. **Status means status.** A status colour in a status position means
   that status and nothing else: never emphasis, selection, a brand or a
   chart series. It never speaks alone; its word stands with it
   ([colour.md](colour.md#status-vocabulary)).
3. **Keyboard.** Every control is reached and used by keyboard; whatever
   a pointer can do, a key can do
   ([accessibility.md](accessibility.md#keyboard-first),
   [navigation.md](navigation.md#keyboard)).
4. **Reduced motion.** Under reduced motion every motion is instant,
   never skipped: the end state still comes, only the way there goes.
   What the hand draws still follows it, since that is no animation
   ([motion.md](motion.md#reduced-motion)).
5. **The focus ring.** Keyboard focus always shows its ring, visible on
   every ground and fill it lands on and never cut by what holds it
   ([accessibility.md](accessibility.md#focus-on-fills),
   [colour.md](colour.md#focus-hover-disabled)).
6. **The 44 px target.** Where a touch screen is present, every
   control's target is at least 44px on a side (`size.touch-target`),
   whatever its visible shape
   ([accessibility.md](accessibility.md#touch-targets),
   [forms.md](forms.md#one-size-of-control)).

Only the person may loosen a promise, for themselves and where a page
offers it, and Rekta says what it costs: see-through windows trade other
programs' contrast for a view of what lies behind
([shell.md](shell.md#see-through-windows)).

## Defaults

Everything else is a default. A page describes the main case of its
pattern, with tokens, not every variant: what most products need, said
once and exactly. A product or a component may leave a default where
its case is not the main one; it decides that itself, says why, keeps
every promise, and builds what it does instead from these principles and
the tokens. Where a page says what a product may decide for itself, that
is a choice, not leaving a default. A default that stands in the way of
a good component is wrong, and Rekta changes it. How to build an element
Rekta does not have, and how to leave a default well:
[own-elements.md](own-elements.md).

## Glossary

| Word | Means |
|---|---|
| **What matters** | The one thing a screen is there for: a number, a state, a question, a short sentence. It is the biggest and clearest thing on the screen; the rest serves it or goes ([Decide what matters](#decide-what-matters)). |
| **Chrome** | Whatever on a screen is not content: frames, bars, panels, borders, backgrounds and ornament around what the person came for. Rekta keeps only the chrome that lets the person act or find their way ([Content over chrome](#content-over-chrome)). |
| **Box** | A drawn frame or a filled background whose only job is to enclose: a card, a boxed panel, a border around a word. Rekta groups by space and type and marks a control by its word and shape. A tile is no box: its fill is information. |
| **Hairline** | A thin line (1px, `line`) that parts a table's rows and a menu's groups, never the rows of a list ([layout.md](layout.md#lines-only-where-they-structure-data)). It is quiet on purpose: it parts, it does not frame, and it is never the only edge of a control. |
| **Shape** | A form that says something by itself: a tile's fill, a status square, a toggle's ink, the chosen segment's block, the focus ring. A shape carries a meaning or a state; a box only encloses. |
| **Motion verb** | What a motion does, as one verb with one meaning: a pressed tile sinks, a place goes, a facet slides, a new row arrives, a tile peeks. Two motions that mean the same are one verb; a motion without a meaning has no verb and is left out ([Every motion means one thing](#every-motion-means-one-thing)). |
| **Pull-in** | A page arriving from the side: its parts come in one after another in reading order, the title first, quick and braking hard at the end, like a train pulling into a station. Leaving is its mirror. It says: this page is arriving. |
| **Continuity** | An element the person chose carries on from one view into the next, so the eye keeps the thread through the change: a title travels into the place it opens ([motion.md](motion.md#place-change-in-detail)). |
| **Promise** | One of the six rules every pattern, product and component keeps; only the person may loosen one, for themselves, where a page offers it ([Promises](#promises)). |
| **Default** | Any other rule: the main case of a pattern. A product or a component may leave it with a reason, keeping every promise ([Defaults](#defaults)). |
