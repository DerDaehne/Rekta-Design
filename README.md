# Rekta Design

Rekta Design is a platform-neutral design language: an information-dense,
motion-guided way to lay out a desktop shell (a launcher, a lock screen,
a bar, a notification centre) and the apps that run in it. It is written
for that desktop first; the web is a profile of it, for installable apps
(PWAs). It was distilled from a prototype built for one web product
(kabai studio) into a specification any project — a shell, a native
app, a web app — can implement.

Its name comes from Latin *recta*, the straight line: sharp edges, a
strict grid, square corners (a tile's are eased by 2px, no more). Its signature layout is the
**panorama**, a canvas
wider than the window that the user moves through sideways, with
**live tiles** carrying real information instead of icons, organised
into **pivots** (ordered facets of one place).

## Principles

1. [**One language for every surface.**](docs/principles.md#one-language-for-every-surface)
   A shell, a desktop app, a phone and the web share the same tokens,
   patterns and motion.
2. [**Decide what matters.**](docs/principles.md#decide-what-matters)
   The one thing a screen is there for is big and clear; the rest is
   quieter, or gone.
3. [**Content over chrome.**](docs/principles.md#content-over-chrome)
   No cards, no boxed panels: information sits on the ground, grouped by
   space and type.
4. [**Type creates the structure.**](docs/principles.md#type-creates-the-structure)
   Size, weight and space say what leads and what belongs together.
5. [**Words, shapes and motion are the controls.**](docs/principles.md#words-shapes-and-motion-are-the-controls)
   A control is known by its word, its shape and how it answers, not by a
   box around it.
6. [**Every motion means one thing.**](docs/principles.md#every-motion-means-one-thing)
   Each answers one question (where am I, what changed, what did my
   press do), never decoration.
7. [**Places, panorama, pivot, tiles: the core.**](docs/principles.md#places-panorama-pivot-tiles-the-core)
   A place wider than the screen, its facets in a fixed order, tiles
   whose fill is their status.

Six [promises](docs/principles.md#promises) hold everywhere: contrast,
status means status, keyboard, reduced motion, the focus ring and the
44px target. Everything else is a
[default](docs/principles.md#defaults), which a component may leave
with a reason.

Full write-ups: [docs/principles.md](docs/principles.md),
[docs/layout.md](docs/layout.md), [docs/navigation.md](docs/navigation.md),
[docs/typography.md](docs/typography.md), [docs/colour.md](docs/colour.md),
[docs/tiles.md](docs/tiles.md), [docs/motion.md](docs/motion.md),
[docs/sound.md](docs/sound.md),
[docs/accessibility.md](docs/accessibility.md),
[docs/platforms.md](docs/platforms.md),
[docs/behaviour.md](docs/behaviour.md), [docs/states.md](docs/states.md),
[docs/collections.md](docs/collections.md), [docs/forms.md](docs/forms.md),
[docs/own-elements.md](docs/own-elements.md) (building what Rekta does not have).

## What's in the box

Rekta has no dependencies on any framework. It ships in four layers, and
each one is usable without the next: the specification, the tokens and
icons it is written in, the web profile, and rekta-core. Every
implementation — the web profile, rekta-core, a toolkit's theme, a shell
— reads the same specification and tokens; none of them is the design.

| Layer | Files | For |
|---|---|---|
| **Specification** | `docs/*.md`: the rules (what each part means, how it behaves, what it must never do), the patterns of a desktop shell and of an app, and the behaviour contract | Every platform. [docs/platforms.md](docs/platforms.md) is the guide for implementing it, with a glossary of what the docs' words mean on each platform. |
| **Tokens and icons** | `tokens/rekta.tokens.json` (source, [DTCG](https://tr.designtokens.org/format/)), `tokens/rekta.accents.json` (named accents), `tokens/rekta.sound.json` (the sound family as a recipe), `dist/rekta.tokens.json` (resolved, platform-neutral), `dist/rekta.tokens.css` (`--rk-` custom properties), `dist/rekta.color.js` (the colour rules: contrast, colour blindness, an accent's check and derivation, a ground's advice); `src/icons/*.svg` (source), `dist/rekta.icons.svg` (a sprite), `dist/rekta.icons.json` (the shapes as data) | Every platform: the one source of every colour, size, duration and curve, and 63 icons on a 20px grid, stroke 1.6, square ends ([docs/shell.md](docs/shell.md)). Another party implements Rekta for any toolkit from these. |
| **Web profile** | `dist/rekta.css`, `dist/rekta.fonts.css` with `dist/fonts/`: tiles, rows, tags, buttons, fields and every input, pivots, panoramas, the app bar and title bar, sheets, toasts, the status banner, menus and context menus, tooltips, tables, trees, long lists, splits, charts, meters, progress (classes `.rk-*`); `dist/rekta.js` (ES module), `dist/rekta.global.js` (classic script, `window.Rekta`): press, routes and back, the panorama's wheel and keyboard, pivots, toasts and an undo history, the banner, live regions, menus, selection, tables, trees, long lists, sorting by hand, forms and inputs, charts, tooltips, the title bar, installing and offline | Installable web apps (PWAs), and web apps with any framework or none. The reference implementation of the app patterns and of some of the shell's, such as the session bar, the side panel, the recent stack and the level indicator. The few rules on the root are listed in [behaviour.md](docs/behaviour.md#rules-on-the-root); the whole contract is [docs/behaviour.md](docs/behaviour.md). |
| **rekta-core** | `core/` (`include/rekta.h`, `src/rekta.c`): C99, no dependency beyond the system; `nix run` starts its demo | Desktop apps on Windows, macOS and Linux without web technology: the same tokens, icons and motion, views and controllers composed as in UIKit, a software renderer that draws the same pixels everywhere. One implementation of the specification among several, beside the web profile and any toolkit's theme. See [core/README.md](core/README.md) and [docs/core.md](docs/core.md). |

## Using it on the web

```html
<link rel="stylesheet" href="rekta.tokens.css">
<link rel="stylesheet" href="rekta.fonts.css">
<link rel="stylesheet" href="rekta.css">
<script type="module">
  import * as Rekta from './rekta.js';
  Rekta.start();                                   // prefs, press, sheets, first-paint build-in
  Rekta.places({ home: 'home' });                  // places, addresses, back
  Rekta.panorama(document.querySelector('.rk-panorama'), { pivot: document.querySelector('.rk-pivot') });
</script>
```

Theme, density, motion, contrast and transparency follow the system and
can be overridden on the root element (`data-theme`, `data-density`,
`data-motion`, `data-contrast`, `data-transparency`) or with
`Rekta.prefs.set()`. Dusk, a third theme with a light and a dark variant
(`data-theme="dusk"`), and the black ground for OLED screens
(`data-ground="black"`) are choices no system setting makes. Script state lives in `data-rk-*` attributes, never
in classes, so a framework that owns `className` keeps working. The
whole contract, with every hook, attribute and event, is in
[docs/behaviour.md](docs/behaviour.md).

## Building and checking

```sh
node scripts/build.mjs           # writes dist/ (no dependencies, no network)
node scripts/build.mjs --check   # contrast, colour-blind separation, every --rk- read defined; needs git and a git checkout
node scripts/build.mjs --check-product product.css   # a product's accent and colour codes
node scripts/build.mjs --accent '#049896'   # an accent for every theme from one colour
node scripts/build-site.mjs      # dist/ plus the site in _site/
node scripts/build-site.mjs --serve
node test/site.mjs               # the site's pages, links and old addresses; with --browser every page in Chromium
PLAYWRIGHT=/path/to/playwright/index.mjs node test/smoke.mjs --jobs 3   # clicks through the showcase in Chromium, in three parts at once; --only, --part: see its head
sh scripts/scan-secrets.sh       # before every push: secrets and private details (CONTRIBUTING.md)
```

Node 20 or later. `--check` reads the files git tracks or would add, so
it needs git and a git checkout; the plain build and the site build run
from a source archive too. The smoke test needs Playwright, which the
repository does not depend on.

## Site

`site/` is the site, built in Rekta on `dist/`, as pages to read:

- `/`, the home page (`site/pages/home.html`), one thought after another.
- `/shell/`, a desktop built with Rekta, with its film (`site/pages/shell.html`).
- `/reference/`, a page per topic, each explaining a part of the system by
  being it.
- `/example/`, **the showcase**: every topic in one panorama, an installable
  app that works offline.

`site/index.html` is the one source of the last two. A section added there
gets its page in the reference, its link and its old address from the build
(`scripts/lib/site-pages.mjs`). An element on a line of its own with
`data-in="place"` stands only in the showcase, one with
`data-in="reading"` only in the reference. All addresses are relative, so
the site works under any path. Numbers in the copy come from the tokens at
build time.

The site stands in English and, under `/de/`, in German. The English page
is the one source of the structure; `site/de.mjs` holds the German by the
English text it stands for, and scripts name what they show as
`tx\`…\``. The build names every text that lacks its German, and
`test/site.mjs` fails on it, on a German text nobody uses any more and on
a language link that leads nowhere. The documents in `docs/` are English.

`.github/workflows/pages.yml` builds it and deploys it to GitHub Pages
on every push to `main` (and by hand).

## Status

**0.8: places glide instead of turning over, and work with an assistant, with
people and in steps has its own parts.** 0.2 laid the foundation: one token source for every
platform, the component stylesheet and a framework-free behaviour
script, with routes and back, window-size classes, density and a
keyboard model. 0.3 adds rekta-core, native views in C with a declared
UI, and on the web data states, menus, context menus and tooltips,
tables with selection, columns and editing, trees, long lists,
splits, a command palette, search and filters, forms and every input,
the live contract and an undo history, charts, meters and progress, an
icon set, the title bar of an installed app, and installing and offline.
0.4 makes the web part fit apps with a framework router and a server:
`pivot()` and `strip()` for framework-held state, toasts with a server's
undo window and a status, a banner that knows when a state began, the
places in the app bar, forms in sheets that ask before input goes,
destructive and icon buttons, plural-aware strings and TypeScript
declarations. 0.5 makes it hold under real servers and routers (undo
windows on the clock, sheets that keep asking, facets that come and go,
scroll offsets for any router) and brings rekta-core level with the web:
its words, a domain's colour code, the product overrides and facets side
by side. 0.6 widens it to every surface a product has: more contrast
and less transparency, named and derived accents, content fills, and
the patterns of a system's own surfaces (a launcher with launch tiles, a
lock screen, a notification centre, a side panel, the session, other
programs' windows and toasts), with motion to match (a title carried
into its place, places called up that rise at once, a gesture hint).
0.7 settles what all of them share: seven principles and six promises,
twelve verbs of motion with one curve each and five times by size, lines
only where they structure data, square corners, three heights, buttons
that are their words, a focus ring for the keyboard, nine type sizes in
Figtree, warm neutrals, and sound as a recipe. A person can choose dusk,
a black ground, a picture behind a workspace and see-through windows.
0.8 lets every place come from the side in waves, brings sheets on a phone
up from the bottom edge, and adds a conversation, a person, facts in
pairs, rows that open in place, the steps of a flow and blocks of code.
Next: date ranges, rich text, and rekta-core level with the web again
(#160). See
[CHANGELOG.md](CHANGELOG.md).

## License

- **Code, design tokens, scripts, CSS and JavaScript** (`tokens/`,
  `src/`, `scripts/`, `site/` source, `test/`, everything generated in
  `dist/`): [MIT](LICENSE).
- **Documentation** (this README and `docs/`): [CC BY 4.0](LICENSE-docs). Suggested attribution:
  "Rekta Design by DerDaehne, CC BY 4.0".
- **Figtree** (bundled with the site in `site/fonts/figtree/`): SIL Open
  Font License 1.1, see [`site/fonts/figtree/OFL.txt`](site/fonts/figtree/OFL.txt).

Some token values derive from another system published under Apache-2.0;
[NOTICE](NOTICE) has the details, also of the typeface.
