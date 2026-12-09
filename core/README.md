# rekta-core

Rekta Design as native views in C, for Windows, macOS and Linux. The web keeps
`rekta.css` and `rekta.js`; both follow the same tokens, icons and motion. The
design and the ABI rules are in [docs/core.md](../docs/core.md); the whole API
is [include/rekta.h](include/rekta.h).

- No dependency beyond the system: Win32, Cocoa, or Wayland (libwayland,
  libxkbcommon) with Xlib as the fallback. Glyphs come from
  `third_party/stb_truetype.h` and pictures from `third_party/stb_image.h`
  (both public domain); Figtree is built in.
- Declared: a build function says what a window shows from the app's state;
  the library keeps the views and, after every handler, changes only what
  differs, with the design's motion. The view tree it stands on is public, for
  custom views and anything a declaration cannot say.
- One header, one translation unit (`src/rekta.c`), plus `src/platform_cocoa.m`
  on macOS.
- A software renderer: every platform draws the same pixels, and the tests
  check them without a screen.

## Try it with Nix

The flake at the root brings everything the demo needs, on Linux and macOS:

```sh
nix run github:DerDaehne/Rekta-Design    # build and start the demo
nix develop                              # in a clone: the compiler, make, Wayland, X11 and node; then make -C core
nix flake check                          # builds and runs the tests and the reference images
```

The demo is a panorama of sections, one for each part of the core: tiles
(the press, the turn to a place, peek, flip, tiles that come and go, reflow),
live data, motion (sheet, toasts, cross-fade), controls (every button, progress,
rows, a custom view drawn with the canvas), long lists and tables, a desk (a
tree beside its detail in a split, rows to put in order, a place to drop
pictures), type and icons, and the settings.
Tab moves focus, Enter presses, Page Up and Page Down go by section, Escape goes
back. `demo --shots DIR` takes the same tour without a screen.

## Build

```sh
make               # build/librekta.a and build/demo
make test          # 644 checks and 39 reference images, headless (the comparison needs node), the built-in words
make shots         # the demo's tour as PNGs in build/shots
make sanitize      # tests and demo under AddressSanitizer and UBSan
make modules       # each source compiled on its own; the unity build only joins them
make abi           # the shared library exports the header's functions and nothing else
```

On Windows, run `build.bat` (or `build.bat test`, `build.bat shared`) from a
Developer Command Prompt, or use MinGW with `make`.

`make install` (with `PREFIX`, default `/usr/local`) puts the static and the
shared library, the header, the man page and `rekta.pc` in place, so an app
builds with `cc app.c $(pkg-config --cflags --libs rekta)`. The shared library
(`librekta.so.0.6`, `librekta.0.6.dylib`, `rekta.dll`) exports only the
header's `RK_API` functions, which `make abi` checks; before 1.0 the soname
carries the minor version, since a minor version may still break the ABI.

To compile it into your own build instead, take `src/rekta.c` (and `src/platform_cocoa.m` with `-fobjc-arc` on macOS)
and link:

| OS | link with |
|---|---|
| Linux | `-lwayland-client -lwayland-cursor -lxkbcommon -lrt -lX11 -lXext -lm -lpthread -ldl` (or `-DRK_NO_WAYLAND` and only the X11 half) |
| macOS | `-framework Cocoa -framework QuartzCore` |
| Windows | `user32 gdi32 advapi32` |

Define `RK_HEADLESS_ONLY` for a build without a windowing system (tests,
servers); `RK_HEADLESS=1` in the environment runs any build without a screen.

## A first app

`examples/hello.c`, built with the library and run by `make test`; `man ./man/rekta.3`
explains every call in it. The app keeps its state; `today` says what the window
shows from it, and runs again after every handler.

```c
/* hello.c: a first app. A section of tiles, a button that counts, a tile that opens something. */
#include "rekta.h"

static int finished = 312;                         /* the state: the window shows what is here */

static void build_one(rk_view *button, void *user) { finished++; }   /* the window follows: the new number peeks in */

static void open_notes(rk_view *tile, void *user) {
  rk_window_toast(rk_view_window(tile), "Release notes are on their way.", NULL, NULL, NULL);
}

static void today(void *user) {                    /* what the window shows: built again after every handler */
  RK_PANORAMA() RK_SECTION("today") {
    RK_LABEL("Today", .style = RK_TEXT_GROUP);
    RK_TILES() {
      RK_TILE(rk_ui_fmt("%d", finished), .label = "finished today", .status = RK_STATUS_SUCCESS, .span = { 2, 1 });
      RK_TILE("0.3", .label = "release notes", .on_press = open_notes);   /* it presses, and opens something */
    }
    RK_BUTTON("build one", .on_press = build_one);
  }
}

static void launch(void *user) {
  rk_window_desc desc = { .size = sizeof desc, .title = "My tool", .width = 960, .height = 640, .build = today };
  rk_window_create(&desc);
}

int main(void) {
  rk_app_desc app = { .size = sizeof app, .name = "My tool", .id = "de.example.tool", .launch = launch };
  return rk_app_main(&app);
}
```

A live value changes with its meaning, never with numbers you pick. Declared,
the change is the motion: a tile's new number peeks in, a new status turns it
over, a new span makes the grid room, a key that goes leaves and the rest close
up after it:

```c
RK_TILES() for (int i = 0; i < app.nbuilds; i++)
  RK_TILE(rk_ui_fmt("%d", app.builds[i].minutes), RK_ID(app.builds[i].id), .label = "minutes",
          .status = app.builds[i].failed ? RK_STATUS_ERROR : RK_STATUS_SUCCESS, .span = { app.builds[i].big ? 2 : 1, 1 });
```

Underneath, the same by hand, for a custom view or an experiment the
declaration does not cover:

```c
rk_view_transition(tile, RK_TRANSITION_PEEK);   /* a new number peeks in */
rk_tile_set_stat(tile, "13", "builds today");

rk_animate_begin(RK_MOTION_REFLOW);             /* it grows; the grid makes room */
rk_view_set_span(tile, 2, 2);
rk_animate_commit();
```

## Status

Stages 1 and 2 of [docs/core.md](../docs/core.md#stages): tokens, renderer,
views, controllers (places with the turn, panorama, pivot, sheets), motion, the
press, focus everywhere and the keyboard, toasts, undo, the title bar, text
fields and areas with the clipboard and input methods, every script through the
system's fonts, checkboxes, options, toggles, segments, sliders, steppers, selects, comboboxes and dates, scroll views, pictures, menus, long lists, tables
that sort, resize and edit, trees, splits whose next item slides in from the
side of travel (`rk_split_reveal`), rows the user puts in order, files
dragged in from the system and a place to drop them, the system's file chooser
and notifications, pivots along the top or down the side, tooltips, views
disabled with their reason, confirmations, controllers inside another's views,
what a product makes its own (a domain's colour code on sparklines and tags,
the toast and stale timings, the tile unit, and every word the library says
through `rk_app_set_strings`: toasts, confirmations, selects, crumbs, grips,
toggles, the date picker's months and days, the status words, a list's count
in the plural forms of the app's language, the names read aloud for the
window's buttons and an untitled drop, and figures with the app's decimal
sign, digit groups and compact forms, `rk_format_number`), pivots that show their facets side by side from
`size.pivot-wide` up, and misuse said through a log instead of crashing; headless, Wayland and X11 tested here (Wayland is
the default where a compositor answers; `RK_PLATFORM=x11` picks X11), Win32 and
Cocoa built and tested in CI. A reference gallery holds core to the web: the
same specimens drawn by both (`make gallery`, then `node test/gallery.mjs
core/build/gallery`), compared in size, extent, colour and shape in CI.

Not there yet: screen readers (the accessibility tree is built, the bridges to
UI Automation, NSAccessibility and AT-SPI are stage 3), several windows' focus
between them, the scripts that join or reorder (Arabic, Hebrew, the Indic
scripts: set a character at a time, unshaped), and a date box that follows the
locale: it keeps the ISO order and its empty yyyy, mm and dd.
