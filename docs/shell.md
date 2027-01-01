# The app shell: icons, title bar, installing, offline, the workspace, the session and the system's questions

## Icons

Sixty-three icons on one grid (`src/icons/*.svg`): 20 × 20, a 1.6 stroke,
square ends (`butt` caps, `miter` joins), no fill except where a shape
is solid by nature (the dots of `more` and `grip`, the half disc of
`theme`). They are drawn in the text colour, so they follow every theme
and forced colours.

- **Devices and media:** `speaker`, `microphone`, `wireless`,
  `bluetooth`, `battery`, `music`, and `previous` and `next` for a
  track (`back` and `forward` are for places, not media). A muted or
  lost state strikes its glyph through corner to corner:
  `speaker-muted`, `microphone-muted`, and `offline` for `wireless`.
  The battery shows no level: the value stands beside it as a word
  ("battery 64%"), so it is read, not guessed from a fill.

- **On the web:** `dist/rekta.icons.svg` is a sprite of `<symbol id="rk-i-NAME">`.
  Inline it once in the page (or reference the file) and use
  `<svg class="rk-icon"><use href="#rk-i-search"/></svg>`, or
  `Rekta.icon('search')`. `rk-icon--16` is the small size.
- **Other platforms:** `dist/rekta.icons.json` lists each icon's shapes
  (`path`, `circle`) with their attributes, the grid, the stroke width,
  the caps and joins: enough to draw them with any vector API.
- **Sizes:** 20px beside words and in the app bar, 16px inside a field or
  beside small words, `size.tile-icon` (48) and `size.tile-icon-large`
  (96) on a launch tile. No others.
- **Whose icon:** what the product itself says takes one of these; the
  coloured picture of a program stands only for that program ([picture
  icons](#picture-icons)).
- **Use:** an icon goes beside a word. Alone (an app-bar or toolbar
  button), it has an accessible name and a tooltip with that name. New
  icons follow the same grid and stroke; `--check` fails an icon that
  is off the grid.

### Picture icons

Products show icons they did not draw: an app's icon, a site's favicon,
an integration's logo, another program's status icon. They are coloured
and off Rekta's grid, so one rule holds for all of them, on the web and
natively, whatever icon theme or tray protocol they come from.

- **A single-colour variant first.** Where the source offers one (a
  "symbolic" icon), use it and draw it in the text colour like Rekta's
  own (on the web an inline SVG with `currentColor`); it then follows
  every theme and forced colours.
- **Otherwise the picture**, in fixed sizes: 20px in rows, menus,
  toasts and the app bar, as Rekta's icons; `size.tile-icon` (48) and
  `size.tile-icon-large` (96) only on a launch tile
  ([tiles.md](tiles.md#tile-content-patterns)). Drawn from the nearest
  larger size the source offers, never stretched up. On the web:
  `img.rk-picture`.
- **Only on a neutral ground** (`bg`, `surface`, glass), never on a
  status fill: its own colours would fight the fill's meaning. A row
  that carries one and turns selected keeps it as it is, beside the
  checkmark.
- **Always with a word**, as every icon: the app's or sender's name
  beside it (or as its accessible name where the word stands elsewhere,
  on a launch tile).
- **Its colours are never a status.** A red app icon says nothing about
  failure; the status word and square say that, next to it.

## Window buttons

A title bar that draws the window's own buttons (a native app without
the system's frame, rekta-core, a web app in a frameless native shell)
draws minimise, maximise (restore while maximised) and close:

- **Quiet icon buttons:** the bar's height and `touch-target` wide, at
  its trailing end, each with its name ("minimize", "maximize" or
  "restore", "close") as its accessible name. They take no focus from
  Tab: the system's own keys and window menu do the same. On the web:
  `.rk-btn.rk-btn--icon.rk-btn--quiet` in `.rk-titlebar-win`.
- **Icons:** `minus`, `maximize` (one square) and `restore` (two), and
  `close`.
- **Hover and press** as any quiet button: the hover tint and the text
  colour. **Close never turns red:** the error colour means "failed",
  and a close button is not a failure.
- **Maximised:** the middle button shows `restore` and says "restore";
  the bar keeps its height and loses no part.
- **Inactive** (another window is the active one): the app's name steps
  back to `text-quiet`, the colour of the place's name; the
  buttons stay. `titlebar()` writes `data-rk-inactive`
  on the bar; rekta-core does it from the platform's focus.
- **A caption from elsewhere** ("Document — App", a program's own title):
  the part that names the thing (the document) takes the app's name's
  place and weight; the part that names the program takes the place's
  light weight after it. Where the two cannot be told apart, the whole
  caption is the app's name.
- On macOS the system's buttons stay where they are (rekta-core keeps
  their room at the leading edge).

## Title bar

An installed app has no browser around it, so Rekta draws its own title
bar (`rk-titlebar`): the window's drag area, on the ground, with no line
below; a back button that follows the router, the app's name, and the
current place's name in light weight. Its controls are not part of the
drag area.

- **Installed PWA:** with `"display_override": ["window-controls-overlay", …]`
  in the manifest, the browser leaves the title bar to the page; the bar
  takes `titlebar-area-*`, so the window's own buttons keep their room.
- **Native shells:** Electron (`titleBarStyle: 'hidden'`,
  `titleBarOverlay`), Tauri (`decorations: false`) or a WebView set
  `data-rk-titlebar` on the root to show it, and `--rk-titlebar-controls`
  to the width their window buttons need.
- In a browser tab it stays hidden: the browser has its own.

## Installing and offline

- **Manifest:** a name, a start URL and scope of `./`, `standalone` with
  the window-controls overlay first, a background and theme colour per
  theme (`theme-color` metas), an SVG icon, 192 and 512px PNGs and a
  maskable one (its content inside the safe zone). The values are the
  ground's, `color.*.bg` in `rekta.tokens.json`; the manifest's
  background, which has no theme, takes the light one.
- **The system's bar around the app has the colour of the ground that
  shows,** also when the person chose another theme, the black ground or
  more contrast than the system asks for, and when the system changes. On
  the web: write a `theme-color` meta for light and one for dark, for the
  first picture; from `start()` on, each holds the `--rk-bg` that shows.
  A page without one gets none.
- **Service worker:** caches every file of the app on install, so the
  app opens offline; serves from the cache first. Its version is a hash
  of the files, so every change makes a new one.
- **Updates never surprise.** A new version installs in the background
  and waits; a toast says "A new version is ready" with "reload". It
  takes over only when asked, never under someone mid-task.
- **Offline says so:** the banner's offline state, and live regions turn
  offline (see [live.md](live.md)); what the app saved keeps working.
  Someone offline on purpose may hide the banner: it folds into the app
  bar's word until the connection is back
  ([states.md](states.md#a-lasting-state)).
- **Install** stays the browser's offer: the app keeps the prompt and
  offers it on its own button; where the browser does not offer it, the
  button says why.
- **Nothing shows blurred behind a phone's status bar.** Installed on a
  phone or tablet, the top edge is kept free and opaque, in the colour of what
  begins right below it (the ground, or a stage): as tall as the area the
  system reserves there, and 12px where it reports none. Content ends
  under it, never half shows through; the banner, the section strip, the
  page's own header and every message begin below it, and a sheet at the
  top edge keeps its own ground there while its content scrolls.
  Installed with a mouse, the area is kept as far as
  the system reserves one. A desktop window and a page embedded in another
  keep none. On the web:
  `<div class="rk-topedge" aria-hidden="true"></div>` first in `.rk`
  (`start()` adds it where it is missing), `viewport-fit=cover`, and
  `--rk-topedge-fill` for a stage of another colour. `--rk-topedge-h` is
  its height, for a sticky header of your own. A page has one, in the
  `.rk` that begins at the window's top: `start()` takes the first.

## The ground of a workspace

A surface that other content lies on as a whole (a desktop behind
windows, a kiosk's screen, a full-screen surface behind places) has the
page's ground by default: plain `bg`, in every theme. Any other ground
may take its place, as the product's choice or the person's: a picture,
a pattern (an imprint of tiles, say) or a gradient. People like to make
the place theirs, and what lies on the ground carries the information,
so Rekta holds what lies on it, not the ground:

- **No words on it bare.** Text, icons and marks stand on glass, a
  surface or a sheet, never straight on a picture, a pattern or a
  gradient.
- **Nothing to show it for.** A shell offers no command that moves every
  window aside to show the ground ("show the desktop"): no text, icon or
  mark stands on it bare, so the ground holds nothing to reach. What a
  person would look for there is on the start screen, and they call that
  instead.
- **Glass holds over any ground.** Text on glass is measured over white
  and over black, and a ground's colours lie between the two
  ([colour.md](colour.md#text-on-glass)): what holds there holds over
  every picture, and glass needs nothing of its own for one. Its blur
  averages the ground under it, as it does a page.
- **Settings change what lies on it.** Under more contrast and less
  transparency, and on the black ground, glass is opaque (the ground's
  colour, or black), so nothing of the ground shows through it; the
  chosen ground stays where nothing lies on it. Forced colours replace
  it as every other colour.
- **It covers the surface:** a picture is scaled until it fills it and
  cropped about its centre, or about a point it names, never stretched
  or bordered, on a portrait screen as on an ultra-wide one.
- **An accent may come with it.** A product that ships a picture may
  set its accent with it, in its slot
  ([colour.md](colour.md#product-slots)) and checked as every accent;
  it does not join the named accents ([colour.md](colour.md#a-pictures-accents)).
  A theme made from the picture may come with it too, as
  [dusk](colour.md#dusk) comes from sky; the person can still pick
  another theme.

### Advice on a ground

Rekta advises on a ground and never refuses one. It is measured as
seen: the picture laid over the product's `bg`, so a transparent part
counts as the colour that shows through it. A grid of 16 × 9 cells lies
over the whole picture, not over the part a crop shows. Each cell gives
its average colour (its band: what a blur leaves of it, the mean of the
stored sRGB values, not of linear light) and its darkest and lightest
colour; a cell that a picture smaller than the grid leaves empty takes
the pixel under its centre:

| Advice | Measured | Why |
|---|---|---|
| Calm | No more than a quarter of the cells holds more than 3:1 between its darkest and lightest colour. | Hard edges, stripes and fine detail draw the eye from what lies on the ground. |
| Grey under glass | The glass over each band stays below a chroma of 0.05 (OKLCH), under which Rekta counts a colour as grey ([colour.md](colour.md#apart-from-status)). | A ground that tints the glass colours the place around every word. |

There is no advice on lightness: a ground as light as paper or as dark
as night keeps text on glass, as white and black do.

`groundSamples({ data, width, height })` in `rekta.color.js` takes a
picture's pixels as seen (a canvas's `ImageData`, filled with `bg`
before the picture is drawn) and gives its bands and cells;
`groundCheck(bands, cells, theme)` gives what it advises
against in words, the share of busy cells, the chroma of the glass,
and, for information, the lowest contrast of text on the glass over a
band. The showcase's picture keeps the advice in every theme, and
`--check` measures it there.

**A hint, once.** When a person chooses a ground the advice speaks
against, a hint beneath the choice says so in their terms, and the
choice stands: "This picture is busy; glass and text stay readable.",
"This picture tints the glass; text stays readable." It comes once the
picture is measured, after the choice, so it is also said in a polite
live region.

## See-through windows

A surface that shows other programs' windows (a desktop shell, a window
manager) draws them opaque. It may let the person see through them, to
keep an eye on what lies behind: a choice of the person's, never the
default, and no system setting asks for it. The windows are other
programs': Rekta does not know their colours, so their text keeps no
measured contrast once it shows through
([colour.md](colour.md#text-in-see-through-windows)). As on a ground,
Rekta says what that costs and leaves the choice standing.

- **Which windows**, one of three: none (the default); the inactive
  ones, every window but the one with the keyboard; or all but full
  screen. A window and its own dialogs and popups count as one: while
  one of them has the keyboard, all of them are the active window.
  While a surface of the shell itself (a menu, a panel, a sheet, a start
  screen) holds the keyboard, the window that had it stays the active
  one; it turns inactive only when another program's window gets the
  keyboard, or when it goes.
- **How much**, one of two steps in words, never a number: slight
  (the default; `window-translucent-slight`, 90%) or strong
  (`window-translucent-strong`, 82%, as much as glass lets through).
  The whole window takes it, its text too.
- **Always opaque:** a window in full screen, a window kept above all
  others (a picture in picture, a window pinned on top), and the active
  window's own dialogs and popups.
- **Blurred behind, as glass is.** What lies behind a see-through window
  blurs, so its words stand on an average, never on a picture's detail
  or another window's text.
- **Opaque wherever glass is:** under more contrast, under less
  transparency, under forced colours and on the black ground every
  window is opaque, whatever
  the person chose; the choice comes back when the setting ends.
- **Moving:** becoming active or inactive is a state change, as is every
  change between see-through and opaque; stepping back shrinks and
  darkens see-through windows as it does opaque ones
  ([motion.md](motion.md#other-programs-windows)).

**A hint, once.** When the person turns see-through windows on, a hint
beneath the choice says what it costs, and the choice stands; it is also
said in a polite live region, as the hint on a ground is.

The words, in the languages Rekta ships its own words in
([behaviour.md](behaviour.md#words-and-numbers)):

| Part | English | German |
|---|---|---|
| The choice | see-through windows | durchscheinende fenster |
| None | none | keine |
| The inactive ones | inactive | inaktive |
| All but full screen | all but full screen | alle außer vollbild |
| The steps | how much | wie stark |
| Slight | slight | leicht |
| Strong | strong | stark |
| The hint | Text in other apps can be harder to read now; its contrast depends on what lies behind. | Text in anderen Apps kann jetzt schwerer lesbar sein; sein Kontrast hängt davon ab, was dahinter liegt. |

## The session

Actions that concern the whole session (lock, switch user, sign out,
restart, power off) are called by one fixed key or control from any
state, and they are a choice between equal ways, not a question: so
neither a banner (a lasting state) nor an ordinary sheet (a short
question).

- **The bar.** A sheet across the full width at the top in the banner's
  geometry: a large light word in the first tile column ("session" or
  the account's name), the actions as buttons behind it, on `surface`
  without a status, the sheet's shading behind it: a modal surface, like
  every sheet (on the web `dialog.rk-sheet.rk-session`, run by
  `sheet()`). It comes in once as the banner does, a fade and 8px over
  `duration-part`, and leaves as every sheet does.
- **The actions.** The most frequent (lock) is the primary button, the
  others quiet, each an icon beside its word. Restart and power off ask
  nothing more: calling the bar was the question, and the bar is the
  answer. (Unsaved work in the apps is theirs to guard as they close.)
- **Closing:** Escape, the shading, back or its close button; focus
  returns where it was; reduced motion, at once.

```html
<dialog class="rk-sheet rk-session" closedby="any" aria-labelledby="s-word">
  <form method="dialog">
    <span class="rk-banner-head"><span class="rk-banner-word" id="s-word">session</span></span>
    <p class="rk-actions">
      <button class="rk-btn rk-btn--primary" value="lock"><svg class="rk-icon" aria-hidden="true"><use href="#rk-i-lock"/></svg>lock</button>
      <button class="rk-btn rk-btn--quiet" value="switch"><svg class="rk-icon" aria-hidden="true"><use href="#rk-i-user"/></svg>switch user</button>
      <button class="rk-btn rk-btn--quiet" value="out">sign out</button>
      <button class="rk-btn rk-btn--quiet" value="restart"><svg class="rk-icon" aria-hidden="true"><use href="#rk-i-refresh"/></svg>restart</button>
      <button class="rk-btn rk-btn--quiet" value="off">power off</button>
    </p>
    <button class="rk-btn rk-btn--icon rk-btn--quiet rk-sheet-close" value="cancel" aria-label="close"><svg class="rk-icon" aria-hidden="true"><use href="#rk-i-close"/></svg></button>
  </form>
</dialog>
```

**Leaving the session.** Two movements, each an existing meaning
([motion.md](motion.md)): before the session is locked or left, its
windows step back as they do under a full-screen place, without shading
or blur, over `duration-part` · `ease-base` ("you are leaving this
session; it stays as it was"); then the lock or sign-in screen comes
from above, whole, as a sheet does (`duration-part` · `ease-landing`, 16px
and a fade), over the whole screen ("who are you?"); its parts do not
build in again. Where switching sessions is a hard cut (a console of
its own, another display), the session being left draws the first and
the screen that follows the second; nothing moves in between. Reduced
motion: both at once.

**Windows closing as it goes.** Once the session is being left and its
windows have stepped back, a window that closes has no motion of its
own: the session stays as it stepped back until the next screen comes.

**Coming back.** Once the answer is taken, the lock screen leaves as a
sheet does (`duration-quick` · `ease-out`, 16px back up, with a
fade), on every screen at once, a second screen's time with it. When it
is `turn-overlap` (75%) out, the windows come forward from stepping back
over `duration-part` · `ease-base`: about half a second in all. They
wait for it here, unlike behind a full-screen place that closes: the
lock screen hides the session until it is almost gone. Reduced motion: at once.

### The lock and sign-in screen

The screen between a person and their session is a place of its own,
on the ground, with three things in three corners and nothing in the
middle:

- **Time and date**, at the leading top: the time in the display step
  (read from across the room; on the web `.rk-display`), the date below
  it as a fact line.
- **The account and its field**, at the leading bottom: the account's
  name as the screen's one bold title, the password field under it with
  its label, and the button. While the answer is awaited, the dots run
  between field and button at the field's width (a wait that blocks,
  [data.md](data.md#progress)); a refusal is said under the field, the
  field waves once ([motion.md](motion.md#refusal)) and the input stays
  ([forms.md](forms.md#when-the-server-says-no)). A quiet button below switches
  the account.
- **A status area**, at the trailing bottom: what is playing, the
  number of new messages; figures and words, no controls and no
  content, since no one has signed in yet.

A second screen shows only the time, as an inactive title
(`title` × `typography.scale.pivot`, `text-quiet`); the screen the person turns
to takes the display step. An app decides which status it shows there.

## A question of the system

Whether a program may change something, and the secret that proves who
allows it (a password, a PIN), is the system's own question. It is no
window and no sheet over the screen: it **grows out of the middle of the
app bar**, where the eye goes for the time and the windows anyway, and
it is as wide as the question.

**What it says**, from top to bottom, on the ground (`bg`):

- **Who asks**, small (`small`, `text-quiet`), with the program's
  picture icon before the name where there is one.
- **The matter**, large (`lead`): "Install apps".
- **What it touches**, when there is more to say, in one small sentence:
  "Affects 3 packages."
- **The field's label**: "your password". It names the secret that is
  asked for, and whose it is: where several people may answer, "Ada's
  password", and it changes with the choice.
- **The last row**, at the height of the bar (56px) and in its place: the field,
  "allow" as the primary button, "deny" beside it.

Who asks and the matter both come from the system, from its own list of
programs and permissions, never from the window that asks. They are
plain text: no markup, no link and no picture of the asker's is drawn.
**The name is a hint, not a proof.** No window can rebuild the bar, take
its clock away or dim another screen, but a program in full screen can
paint any picture, this one too. So the question never claims to be
genuine, with a seal or a word.

**Its size.** As wide as its longest line or its last row, at least two
tile units with their gap (`2 × size.tile-unit + space-s`) and the
padding, at most a sheet's width (512px); then the lines break. `space-l`
inside at the top and the sides (`space-m` at the sides in a compact
window), `space-s` between the lines. Buttons too long for one row stand
one under the other. It stands
on the bottom edge and grows upwards with its words. It keeps the
distance from the top edge that every sheet keeps; beyond that its words
scroll, and the last row stays in place.

**The bar around it** is still the same bar, and it does only this one
thing:

- the middle gives way: the clock, the running things and the middle line
  are gone while the question stands, and so is a word its edge would cut;
- the words left and right stay where they are and turn pale
  (`disabled`, their marks too); a coloured [picture icon](#picture-icons)
  keeps its colours. Nothing on the bar can be used.

Behind it lies a sheet's shading, over everything but the bar. A press
on it does nothing, and the field keeps the keyboard: a question of the
system is answered, not clicked away.

**The keyboard.** The field has it at once. Enter allows, Escape denies,
Tab goes on to the buttons and round. While the question stands no window
gets a key and no shortcut runs. Afterwards the focus is back where it
was. Where nothing has to be typed there is no field; then the safe
answer, "deny", is the primary button and has the keyboard, so a key
meant for a window never allows.

**When an answer counts.** The question appears where people are
clicking and typing anyway: over the clock and the windows in the bar,
in the middle of a sentence. So a press or a key answers only if it
began once the question was wholly here: `timing.second-press` (500ms)
after it appeared, which outlasts its arrival and the second half of a
double click. An earlier one does nothing. The same time runs anew for each question
that follows another, so nobody allows what they have not seen. It is
wall time: reduced motion, where the question stands at once, leaves it
alone. A key held down answers once at most, however long it is held:
one try with a secret, one question denied. Typing into the field is no
answer: it counts from the first moment, and nothing typed is lost.

**Several people may answer.** A select above the field's label, named
"answer as", says who does; the person signed in is chosen where they may
answer. Another choice empties the field; the keyboard stays with the
select, so the arrow keys go through everyone.

**While it is checked** the primary button runs as a pending action
([states.md](states.md#pending-actions)), and the field keeps what was
typed and takes nothing more. Escape and "deny" still work.

**A wrong secret** is a refusal ([motion.md](motion.md#refusal)). The
field stands on the edge, so the sentence has no room under it: it stands
between the label and the field. Its line is kept from the start, so a
short sentence moves nothing; a longer one breaks and never widens the
question. What was typed stays and is selected, so the next key replaces
it. The question stands until the secret is right or the person denies.

**The secret** leaves the field at every end: allowed, denied, followed
by the next question or taken away. It goes to the check and nowhere else.

**Several questions** come one after another, never side by side. "1 of 2"
stands at the end of the first line while more than one is waiting, and
counts up when another arrives. Allowing or denying answers only the one
in sight; the next takes its place.

**Full screen.** The bar comes with the question and goes with it, as one.

**Taken away.** A question that disappears without an answer, because what
shows it ended, is denied, and the next one comes.

**Several screens.** The question stands on the screen that has the
keyboard. The others take the same shading, without words, and no press.

**A narrow window.** Once the window is no wider than the question, it
takes the whole width and covers the bar. Where the field would be
narrower than a tile unit, it takes a line of its own above the buttons.
With the on-screen keyboard up, the question stands above it. A finger
draws it down as any sheet at that edge, which denies.

**A screen reader** hears an alert that holds the focus, named by who
asks and the matter, then its place among several, what it touches and
the field with its label. A question that follows is said in the same way,
though the surface stands. The refusal is said at once, and again with the
field. The words of the bar are out of reach, as everything behind it is.

**Settings.** Reduced motion: it stands at once, and the bar changes at
once. More contrast and less transparency: as every sheet, its shading
without blur under less transparency; it is opaque anyway.

On the web `question()` draws it
([behaviour.md](behaviour.md#question-who-what-text-picture-secret-people-allow-deny-check-)),
as a modal dialog over the page's own `.rk-appbar`; a page without a bar
gets it at the bottom edge. A page knows one window only, so other screens
are the shell's to shade.

```js
const allowed = await Rekta.question({
  who: 'Software', what: 'Install apps', text: 'Affects 3 packages.',
  check: async (secret) => ((await isRight(secret)) ? '' : 'That password is not right.'),
});
```
