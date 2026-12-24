# Sound

Rekta is quiet. A sound reaches someone who is not looking, so it is
spent only where that helps, and everything else is silent: pressing,
opening, closing, typing, switching, locking, signing in and out.

## Three reasons

| Reason | Means | Sounds for |
|---|---|---|
| **Arrival** | "This came without you." | a notification that shows as a toast; a critical one |
| **Answer** | "Your hand set this." | something set by hand that is heard, or hardly seen: the volume, a screenshot |
| **Refusal** | "This does not work." | something the person asked for that cannot be done, or that fails on its way |

A sound without one of these reasons is left out.

- **Never the only sign.** A sound goes with something to see: the
  toast, the sentence, the level indicator. Whoever turns sound off, or
  cannot hear it, misses nothing.
- **Arrival follows the toast; answer and refusal follow the hand.**
  Every notification that shows as a toast and brings no sound of its
  own sounds with it, but for work with progress (next), and as far as
  [the table below](#when-it-is-silent) lets it: in a call the toast
  comes without its sound. One that goes to the centre only
  ([live.md](live.md#a-notification-centre)) is silent. An answer or a
  refusal was called by the person, so do not disturb does not hold it
  back.
- **Work with progress begins silent.** The notification of a copy, a
  transfer or an export shows its toast and plays nothing as it starts:
  the person has just started it and sees it. It plays nothing as it
  ends well either. If it fails, that is a refusal and sounds as one:
  the person has looked away by then, and what they asked for is not
  done.
- **A program's own sound wins.** A notification that brings a sound is
  heard with that one, in the figure's place, never with both. It also
  takes the figure's row in the table below: silent where the figure is
  silent, quieter where the figure is quieter.

## When it is silent

Each cell is a factor on the level: 1 sounds, 0 is silent. Where several
situations hold at once, the smallest factor counts.

| Event | calm | music | call | do not disturb | full screen | locked |
|---|---|---|---|---|---|---|
| `notification` | 1 | 0.4 | 0 | 0 | 0 | 0 |
| `critical` | 1 | 1 | 0.4 | 1 | 1 | 0 |
| `refusal` | 1 | 1 | 0.4 | 1 | 1 | 0 |
| `volume` | 1 | 1 | 1 | 1 | 1 | 1 |

"Music" is anything that plays for longer, a film too; a "call" is an
open microphone. Behind a lock screen nobody is there, or strangers are,
so only the volume answers.

The screenshot's figure belongs to the family as an answer. Which
surface plays it, and its row in this table, are not settled.

## The figure says the reason

A figure is one or more tones, and its shape says the reason: an arrival
rises by a fifth, a refusal is one low tone twice, an answer stays on
one tone. A critical notification is the arrival twice: longer, never
louder.

| Event | Reason | Notes: start in ms × base |
|---|---|---|
| `notification` | arrival | 0 × 1, 150 × 1.5 |
| `critical` | arrival | 0 × 1, 150 × 1.5, 450 × 1, 600 × 1.5 |
| `refusal` | refusal | 0 × 0.75, 100 × 0.75 |
| `volume` | answer | 0 × 1 |
| `screenshot` | answer | 0 × 2, 60 × 2 |

These times are part of what is heard, not motion: reduced motion leaves
them as they are.

## The tone

One voice for the whole family, clear, like a struck glass: three sines
that start together and die away together. Rekta gives the recipe, not a
file; a platform builds its tones from these values and delivers them
its own way. They ship as `sound` in `dist/rekta.tokens.json` (source
`tokens/rekta.sound.json`).

| Value | Is | Means |
|---|---|---|
| `base` | 587 | The base tone in Hz; a note multiplies it. |
| `partials` | 1 × 0.75, 2 × 0.18, 3 × 0.05 | The sines of a tone: multiple of its frequency × share of its level (the tone, its octave, the twelfth). |
| `peak` | 0.5 | The top of a tone's envelope, as a share of full scale. |
| `floor` | 0.0001 | Where the envelope starts and ends, as a share of full scale. |
| `attack` | 6 | ms from the tone's start to `peak`. |
| `decay` | 400 | ms from the tone's start back to `floor`; there the tone ends. |
| `longest` | 1000 | ms no figure exceeds. |

The envelope is exponential both ways. With `t` in ms from the tone's
start:

```text
t ≤ attack:  envelope = floor × (peak / floor) ^ (t / attack)
then:        envelope = peak × (floor / peak) ^ ((t − attack) / (decay − attack))
tone(t)    = envelope × Σ share × sin(2π × base × note × multiple × t / 1000)
```

Notes that overlap add up; the sum stays below full scale, so nothing is
limited or compressed.

## One level, one switch

- **One level for the family,** quieter than speech and music. The
  recipe does not bring that by itself: at full level it is about as
  loud as speech. The platform sets the family's one level below both,
  and how far below is judged by ear. The family plays on the system's
  channel for event sounds, so that channel's volume sets it and muting
  the channel silences it. No sound is louder than its family to be
  noticed.
- **The volume's answer** sounds at the new volume: it is the sample of
  what was set.
- **A figure never starts over itself.** When its event comes again while
  it still sounds (three notifications in half a second, one refusal
  after another, a volume key held down), it sounds to its end and does
  not start again: two of it at once would be louder than the family. The
  figure of another event sounds meanwhile. What came meanwhile is not
  made up for, with one exception: when a figure of the volume ends and
  the volume has changed since, the last value set sounds once, so the
  answer heard last is never an old one.
- **One switch** in the settings turns the family off and on, and it is
  on by default. It is named "sounds" (German "klänge").
