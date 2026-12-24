# Accessibility

## Keyboard first

Every action reachable by pointer is reachable by keyboard, not the
other way around — keyboard support is not an add-on layered onto a
mouse-first design. Panoramas and pivots both have a keyboard model for
moving along them (see [navigation.md](navigation.md#keyboard)); a
sideways-scrolling panorama that can only be driven by a mouse wheel or
drag is not a complete implementation of it. A jump to a section moves
focus to its heading; a place change moves focus to the new place's
title, and back returns it to the control that opened the place.

## Focus on fills

A focus ring must stay visible no matter what it's drawn on, including
a full-colour tile fill (see [tiles.md](tiles.md)) — a ring colour that
works on a neutral background but disappears on a status fill is a
defect, not an edge case. The practical rule from the source
implementation: draw the ring in the *current text colour* of whatever
it's on (inside the element, as an inset ring) rather than in a single
fixed accent colour, since text colour was already chosen to clear AA
against every fill it can appear on (see [colour.md](colour.md)). A
fixed-colour ring is acceptable only on neutral surfaces where it is
separately contrast-checked: there the ring is the accent (`focus`),
which clears ≥ 3:1 against both `bg` and `surface` in every theme by
the accent's own rule. On a fill of the accent itself (a selected row,
the accent surface) it takes the fill's text colour, as on any fill.

The ring goes around a control's whole target, not around its visible
shape: a button that is only its word shows a ring as large as the
target it can be pressed in ([forms.md](forms.md#how-a-control-is-known)).

**When the ring shows.** It is the keyboard's: it comes with the first
key that moves the focus and goes with the next press of a pointer or a
finger, also when that press lands on the control that wears it. After a
click or a tap no control wears one, wherever the focus went: not a
button, not a select, not the first control of a sheet a click has
opened. A key that moves nothing (a bare Shift) brings none, and neither
does the shortcut that leaves the window: whoever remembers that a key
came last forgets it as the window loses the focus, so what had the
focus gets it back as it was. One thing always shows it: a field with a
caret, a click into it included, since the next key goes there. The ring
never stands for "chosen": that is a fill of ink or accent, a check or a
square ([colour.md](colour.md#focus-hover-disabled)), and the entry of a
list that Enter would take is tinted, with the ring only where a key led
there. Under more contrast it wears the ring after a press too, beside
its tint, which is too quiet alone; so it does under forced colours,
which drop the tint.

The ring travels: from one
control of a group (a menu, a bar, a grid of tiles, a list) to the next
it moves over `motion.duration.press` (100ms) · `motion.easing.base`, so
the eye follows it. Between groups it jumps, and while a key is held it
jumps too, since a ring still on its way would trail the key. Focus
itself is there at once: Enter acts on the new control, whatever the
ring still shows. Under reduced motion it always jumps.

A container that clips its content keeps its children's focus ring
whole: a control flush with the container's edge shows its ring in
full, so the container leaves the ring's reach (its width plus its
offset) free at that edge, and one that scrolls a focused control into
view brings its ring with it.

## Reduced motion

Covered in full in [motion.md](motion.md): every duration token goes to
zero, every transition becomes instant rather than skipped, and this is
driven by both the OS-level `prefers-reduced-motion` signal and an
explicit in-app override, so a user who wants it off can turn it off
even on a platform/OS that doesn't expose the system setting.

## More contrast, less transparency

Someone who asks the system for more contrast gets it without forced
colours: every text pair at 7:1, a frame in its full colour on every
status tile (the word stays), a 2px frame on every button without a
fill ([forms.md](forms.md#buttons)), opaque glass and opaque windows of
other programs. Forced colours frame every button in the system's
colours. Someone who asks for less transparency gets a solid app bar,
opaque windows and no blur. Both follow the system
and an in-app override (`Rekta.prefs`: `contrast`, `transparency`),
like reduced motion. The values are in [colour.md](colour.md#more-contrast-less-transparency).

## Touch targets

Any interactive control reachable on a touch surface has a minimum
target size of 44px on a side (44×44 CSS px in the web build); controls
in a thumb-reachable bottom bar on narrow viewports (see
[navigation.md](navigation.md)) are sized at the upper end of that range
rather than the minimum, since they're deliberately placed for one-handed
reach.
A control without a frame keeps its whole target: under a coarse
pointer a button is never under 44px high, whatever the density.

## Pointer and touch

- **Hover is never the only way.** Hover tints exist only where a
  pointer can rest (on the web `(hover: hover)`); on touch they would
  stick after a tap.
- **Dragging never activates.** A drag that starts on a tile or row, or
  a text selection inside one, cancels the click. A fine pointer can
  select text in tiles and rows; touch gets no selection and no
  long-press callout on them.
- **Fields stay at 16px on touch**, so a phone never zooms the page
  when a field takes focus.
- **Sheets keep the page still.** The page behind a sheet does not
  scroll, and a tap on the shading cancels the sheet unless it holds
  unsaved input.
- **A gesture is never the only way.** A sheet a finger can draw away
  also has its button, Escape and the shading.

## Also non-negotiable (carried from the source product, kept general)

- **Colour is never the only signal.** Every status tile also states its
  status as a word (see [tiles.md](tiles.md)), the app bar's live square
  always has its word beside it, and every chart has a text
  equivalent (an accessible name/description stating the current value
  and trend in words, not just a line).
- **Contrast is checked, not assumed.** See [colour.md](colour.md) and
  `node scripts/build.mjs --check`, which fails the build when a text,
  mark or focus pair drops below its minimum (7:1 for text under
  more contrast), when text on glass over white or black does, when
  text in a see-through window at the slight step does, when two
  statuses come closer than 0.09 (OKLab) under protanopia or deuteranopia, or
  when a named accent or a content fill comes closer to a status than
  the rule allows ([colour.md](colour.md#apart-from-status)). Under
  tritanopia (blue-yellow, far rarer) the marks of all
  four keep 0.10 too, but the tiles of info and success come to about 0.06
  in light and 0.03 in dark under more contrast: the check reports the measured distances on every build
  instead of failing, because pulling those two apart would cost the
  calm hues the tiles depend on, and the word on each tile already says
  which is which.
- **Errors state cause and remedy together**, at the point of the error
  — not just "something went wrong," and not in a location disconnected
  from the control that caused it.
