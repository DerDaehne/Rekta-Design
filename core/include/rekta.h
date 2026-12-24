/* rekta.h: Rekta Design core, native views for desktop apps (Windows, macOS, Linux).
 *
 * Start with "Declared UI" below: a build function says what a window shows, from the app's state, and the library
 * keeps the screen in step. The view tree and controllers it stands on are public too - for views of your own and
 * for anything the declarations do not reach.
 *
 * The ABI rules (docs/core.md):
 *   - C99. Functions rk_noun_verb, types rk_noun, constants RK_NOUN.
 *   - Value types cross by value and never change layout. Units are logical pixels.
 *   - Objects are opaque and reference counted. One rule for who owns what:
 *       - a view or controller constructor returns a reference you own (rk_label(), rk_vstack(), rk_pivot(), ...);
 *       - every call that puts a view or controller somewhere takes that reference over: adding it to a view, a
 *         panorama, a pivot, places, a scroll, a split or a menu slot, showing it in a window, presenting it, giving
 *         it to rk_controller_create_with_view(). What is in the tree belongs to the tree; you never release it;
 *       - a view that is already in a tree moves when you add it elsewhere - nothing to retain;
 *       - a window belongs to the app from rk_window_create() until it closes: the pointer you get is borrowed;
 *       - every other pointer you get is borrowed, valid while what it points to is in the tree or open.
 *     rk_retain() keeps one beyond that; rk_release() lets it go. Both report a pointer that is no Rekta object, or
 *     one already freed, through rk_app_set_log().
 *   - Descriptors that may grow start with `uint32_t size`; set it to sizeof the struct.
 *   - Callbacks are a function pointer plus a `void *user`.
 *   - Strings are UTF-8 and NUL-terminated; the library copies what it keeps.
 *   - Everything runs on the main thread; rk_app_post is the one function another thread may call.
 */
#ifndef REKTA_H
#define REKTA_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define RK_VERSION_MAJOR 0
#define RK_VERSION_MINOR 8
#define RK_VERSION_PATCH 0
#define RK_VERSION ((RK_VERSION_MAJOR << 16) | (RK_VERSION_MINOR << 8) | RK_VERSION_PATCH)

#if defined(_WIN32) && defined(RK_SHARED)
#  ifdef RK_BUILD
#    define RK_API __declspec(dllexport)
#  else
#    define RK_API __declspec(dllimport)
#  endif
#elif defined(__GNUC__) && defined(RK_SHARED)
#  define RK_API __attribute__((visibility("default")))
#else
#  define RK_API
#endif

#ifdef __cplusplus
extern "C" {
#endif

/* Values ---------------------------------------------------------------------------------------------------------- */

typedef struct rk_point { float x, y; } rk_point;
typedef struct rk_size { float w, h; } rk_size;
typedef struct rk_rect { float x, y, w, h; } rk_rect;
typedef struct rk_insets { float top, right, bottom, left; } rk_insets;   /* the CSS order */
typedef uint32_t rk_color;                                                 /* 0xRRGGBBAA, straight alpha */
#define RK_AUTO 0.0f                               /* a size, a width: the natural one */

/* A view's transform, applied around its origin (0..1 of its size; 0.5, 0.5 is the centre). Rotations in degrees;
   rotate_x and rotate_y turn the view in depth, seen with the given perspective (0: the token's). */
typedef struct rk_transform {
  float translate_x, translate_y;
  float scale_x, scale_y;
  float rotate_x, rotate_y, rotate_z;
  float origin_x, origin_y;
  float perspective;
} rk_transform;

RK_API uint32_t rk_version(void);
RK_API rk_transform rk_transform_identity(void);

/* Objects --------------------------------------------------------------------------------------------------------- */

typedef struct rk_window rk_window;
typedef struct rk_view rk_view;
typedef struct rk_controller rk_controller;
typedef struct rk_canvas rk_canvas;                /* only valid inside a draw callback */

RK_API void *rk_retain(void *object);              /* returns object */
RK_API void rk_release(void *object);              /* NULL is allowed */

/* Tokens: the theme's colours by role, metrics, durations --------------------------------------------------------- */

typedef enum rk_role {
  RK_ROLE_NONE = 0,                                /* no fill */
  RK_ROLE_BG, RK_ROLE_SURFACE, RK_ROLE_SURFACE_2,
  RK_ROLE_TEXT, RK_ROLE_LINE, RK_ROLE_TEXT_FAINT, RK_ROLE_TEXT_QUIET,
  RK_ROLE_ACCENT, RK_ROLE_ON_ACCENT,
  RK_ROLE_INFO_FULL, RK_ROLE_INFO_SOFT, RK_ROLE_INFO_TILE,
  RK_ROLE_SUCCESS_FULL, RK_ROLE_SUCCESS_SOFT, RK_ROLE_SUCCESS_TILE,
  RK_ROLE_WARNING_FULL, RK_ROLE_WARNING_SOFT, RK_ROLE_WARNING_TILE,
  RK_ROLE_ERROR_FULL, RK_ROLE_ERROR_SOFT, RK_ROLE_ERROR_TILE,
  RK_ROLE_FOCUS, RK_ROLE_HOVER, RK_ROLE_DISABLED, RK_ROLE_BEHIND, RK_ROLE_GLASS,
  /* added later, at its end: the content fills, a tile's fill in a set without a status (rk_tile_set_content) */
  RK_ROLE_CONTENT_TEAL, RK_ROLE_CONTENT_STEEL, RK_ROLE_CONTENT_VIOLET, RK_ROLE_CONTENT_PLUM, RK_ROLE_CONTENT_ROSE,
  RK_ROLE_HOVER_FILL,                              /* the veil on a filled part; RK_ROLE_HOVER is the one on a ground */
  /* deprecated names, for one release: the same roles under their new names */
  RK_ROLE_TEXT_LOW = RK_ROLE_LINE, RK_ROLE_TEXT_MEDIUM = RK_ROLE_TEXT_FAINT, RK_ROLE_TEXT_HIGH = RK_ROLE_TEXT_QUIET,
  RK_ROLE_SHADING = RK_ROLE_BEHIND,
  RK_ROLE_FORCE32 = 0x7fffffff
} rk_role;

typedef enum rk_metric {
  RK_SPACE_XS, RK_SPACE_S, RK_SPACE_M, RK_SPACE_L, RK_SPACE_XL,
  RK_RADIUS_S, RK_RADIUS_M, RK_RADIUS_L, RK_RADIUS_TILE,
  RK_TILE_UNIT, RK_APPBAR_HEIGHT, RK_TOUCH_TARGET, RK_PANE_MIN,
  RK_CONTROL_HEIGHT, RK_ROW_HEIGHT, RK_CONTROL_PADDING,   /* these three follow the density */
  RK_PIVOT_WIDE,                                   /* from what width a pivot shows its facets side by side; 0 never */
  RK_METRIC_FORCE32 = 0x7fffffff
} rk_metric;

typedef enum rk_duration {
  RK_DURATION_PRESS, RK_DURATION_SMALL, RK_DURATION_PART, RK_DURATION_WHOLE, RK_DURATION_STAGGER,
  RK_DURATION_FLOAT, RK_DURATION_PIVOT_GLIDE, RK_DURATION_PIVOT_SIZE,
  RK_TIMING_TOAST, RK_TIMING_TAP_DELAY, RK_TIMING_LONG_PRESS, RK_TIMING_TIP_DELAY,
  RK_TIMING_STALE,                                 /* live data without an update this long is stale (the app's to show) */
  RK_TIMING_TYPE_AHEAD,                            /* letters typed less than this apart form one prefix to jump to */
  /* deprecated names, for one release: the same durations under their new names */
  RK_DURATION_SHORT = RK_DURATION_SMALL, RK_DURATION_MODERATE = RK_DURATION_PART, RK_DURATION_LONG = RK_DURATION_WHOLE,
  RK_DURATION_FORCE32 = 0x7fffffff
} rk_duration;

RK_API rk_color rk_color_of(rk_role role);         /* in the current theme and accent */
RK_API float rk_metric_of(rk_metric metric);       /* logical px, in the current density */
RK_API double rk_duration_of(rk_duration d);       /* ms; motion durations are 0 under reduced motion, timings stay */

/* App ------------------------------------------------------------------------------------------------------------- */

typedef struct rk_app_desc {
  uint32_t size;                                   /* sizeof(rk_app_desc) */
  const char *name;                                /* shown by the system */
  const char *id;                                  /* reverse DNS, e.g. "de.example.tool" */
  void (*launch)(void *user);                      /* create the first window here */
  void (*terminate)(void *user);                   /* the last window closed or rk_app_quit was called */
  void *user;
  bool headless;                                   /* no screen: a virtual clock and windows in memory (tests) */
} rk_app_desc;

RK_API int rk_app_main(const rk_app_desc *desc);  /* runs until quit; returns the exit code */
RK_API void rk_app_quit(int code);
RK_API void rk_app_post(void (*fn)(void *user), void *user);    /* any thread: run fn on the main thread soon */
RK_API double rk_app_now(void);                    /* ms, monotonic (virtual when headless) */
RK_API uint32_t rk_app_after(double ms, void (*fn)(void *user), void *user);   /* once; an id, never 0 */
RK_API uint32_t rk_app_every(double ms, void (*fn)(void *user), void *user);   /* again and again */
RK_API void rk_app_cancel(uint32_t id);            /* a timer, or a change listener */
RK_API bool rk_app_notify(const char *title, const char *body);   /* a system notification; false where there is none */

typedef enum rk_theme { RK_THEME_SYSTEM, RK_THEME_LIGHT, RK_THEME_DARK, RK_THEME_FORCE32 = 0x7fffffff } rk_theme;
typedef enum rk_motion_pref { RK_MOTION_PREF_SYSTEM, RK_MOTION_PREF_ON, RK_MOTION_PREF_OFF, RK_MOTION_PREF_FORCE32 = 0x7fffffff } rk_motion_pref;
typedef enum rk_density { RK_DENSITY_SYSTEM, RK_DENSITY_COMFORTABLE, RK_DENSITY_COMPACT, RK_DENSITY_FORCE32 = 0x7fffffff } rk_density;

RK_API void rk_app_set_theme(rk_theme theme);
RK_API bool rk_app_is_dark(void);
RK_API void rk_app_set_motion(rk_motion_pref motion);
RK_API bool rk_app_is_reduced_motion(void);
RK_API void rk_app_set_density(rk_density density);
/* The product's accent, per theme (docs/colour.md): the text on it is the theme's ground or ink, whichever stands out
   more, and under more contrast the same accent. Each value should hold 3:1 on bg and surface, its text 4.5:1 (7:1 under
   more contrast), and stay apart from status - 0.09 (OKLab) from every status colour, 0.05 under protanopia and
   deuteranopia, its hue 20 degrees from each status hue unless its chroma is below 0.05; one that does not is still
   set, and said through rk_app_set_log. Dark 0 takes light; 0, 0: the ink of the theme. */
RK_API void rk_app_set_accent(rk_color light, rk_color dark);
/* More contrast (docs/colour.md): the contrast colours, every text pair at 7:1, and a 2px frame in its full colour on
   each status tile. Off until set: an app that reads the system's high-contrast setting passes it on. */
RK_API void rk_app_set_contrast(bool more);
/* The black ground (docs/colour.md): in the dark theme the ground and glass are black, for OLED screens; surfaces, text,
   status and the accent stay the dark theme's, and it lies over more contrast too. Off until set: a person's choice,
   no system setting asks for it. The light theme stays as it is. */
RK_API void rk_app_set_black(bool black);
/* A domain's colour code, as the web's --rk-series-1 to -8 (docs/data.md): colours its users already read, such as
   heart-rate zones, for small marks only - a tile's sparkline, a row's tag square (rk_tile_set_code, rk_row_set_code),
   a custom view's marks - never text, never a fill. Per theme, as the accent; dark 0 takes light; 0, 0: ink again.
   Each value should hold 3:1 on bg and surface and stand 0.09 apart (OKLab) under protanopia and deuteranopia from
   every other code set; one that does not is still set, and said through rk_app_set_log. */
RK_API void rk_app_set_series(int code, rk_color light, rk_color dark);   /* code 1 to 8 */
/* A named accent (tokens/rekta.accents.json): "ink", "teal", "steel", "violet", "plum" or "rose", a checked pair for
   each theme and for more contrast. For one release "mauve" gives violet, "pink" and "magenta" give rose. False, and said, for a name that is not one; the accent stays. */
RK_API bool rk_app_set_accent_named(const char *name);
RK_API rk_color rk_series_of(int code);            /* in the current theme; ink while it has no value */
/* What a product may change (docs/platforms.md, Product overrides); motion, colours and the type scale stay the
   design's. A metric: RK_TILE_UNIT, RK_PIVOT_WIDE (0: no pivot goes wide). A timing: RK_TIMING_TOAST (how long a
   toast stays, and so the undo window), RK_TIMING_STALE. Below 0: the token's again. Any other is said, not set. */
RK_API void rk_app_set_metric(rk_metric metric, float px);
RK_API void rk_app_set_timing(rk_duration timing, double ms);
/* A counting word's forms, as CLDR's plural categories (the web's Intl.PluralRules): English says one and other,
   Polish one, few, many and other. */
typedef enum rk_plural { RK_PLURAL_ZERO, RK_PLURAL_ONE, RK_PLURAL_TWO, RK_PLURAL_FEW, RK_PLURAL_MANY, RK_PLURAL_OTHER, RK_PLURAL_FORCE32 = 0x7fffffff } rk_plural;
/* The words the library says itself, as the web's Rekta.strings: English until an app sets its own (copied). A
   field NULL keeps the English word; undone, move, a counting word's forms and the compact figures are formats with
   one %s. A counting word given in any form is the app's in all of them: a form it leaves NULL takes its other.
   NULL: the English words again. */
typedef struct rk_strings {
  uint32_t size;                                   /* sizeof(rk_strings) */
  const char *undo, *redo;                         /* a toast's action after rk_window_do, after an undo */
  const char *undone;                              /* the toast after an undo: "Undone: %s", the action's label */
  const char *ok, *cancel;                         /* a confirmation's answers, where its desc names none */
  const char *choose;                              /* a select with nothing chosen yet: "choose one" */
  const char *back;                                /* a split's crumb without a title: "back" */
  const char *move;                                /* a grip, read aloud: "move %s", its row's title */
  const char *on, *off;                            /* beside a toggle */
  /* added later, as rk_strings grows: at its end */
  const char *months[12];                          /* the date picker's month: "January" to "December" */
  const char *weekdays[7];                         /* its columns, Monday first: "Mo" to "Su" */
  const char *status[5];                           /* a status's word, by rk_status: "idle" (none), "active", "done",
                                                      "waiting", "failed" */
  const char *items[RK_PLURAL_OTHER + 1];          /* a list's count, read aloud, by rk_plural: "%s item" (one), "%s items"
                                                      (other); %s is the figure */
  const char *minimize, *maximize, *close;         /* the window's buttons, read aloud */
  const char *files;                               /* a drop without a title, read aloud */
  const char *decimal, *group;                     /* a figure's decimal sign and digit group: ".", "," ("": none) */
  const char *thousand, *million, *billion, *trillion;   /* compact figures, %s the number shortened: "%sK", "%sM",
                                                      "%sB", "%sT"; "": not shortened at that size (German: "", then
                                                      "%s Mio.", "%s Mrd.", "%s Bio.") */
  int group_min;                                   /* the digits before the first group a figure needs to be grouped, as
                                                      CLDR's minimum grouping digits: 0 or 1 English (1,234), 2 German
                                                      (1234, but 12.345) */
  int (*plural)(long n);                           /* n's rk_plural, for the counting words; NULL: English (1 one, the
                                                      rest other); one outside rk_plural is other */
  const char *restore;                             /* the window's maximize button while it is maximized, read aloud */
} rk_strings;
RK_API void rk_app_set_strings(const rk_strings *strings);
/* A figure in the app's words, as the web's number(): up to two decimals, the decimal sign and digit groups of
   rk_strings (1,234.5; German 1234,5 and 12.345); compact, from a thousand up, shortened with one decimal at most (1.2K,
   2.5M; German 1234,5 and 2,5 Mio.). Returns the figure's length; out holds what fits, NUL-terminated, as snprintf. */
RK_API size_t rk_format_number(char *out, size_t size, double v, bool compact);
/* A font file (TrueType or OpenType, or a collection's first face) for the characters Figtree lacks, tried before the
   system's: an app that writes Japanese may bring its own. False when it cannot be read or drawn with. */
RK_API bool rk_app_add_font(const char *path);
RK_API uint32_t rk_app_on_change(void (*fn)(void *user), void *user);   /* theme, motion, density or accent changed; rk_app_cancel ends it */
/* Misuse - a descriptor without its size, a call on the wrong kind of view, an icon that does not exist - is reported
   here, never passed over in silence; stderr until an app sets its own. */
typedef enum rk_log_level { RK_LOG_ERROR, RK_LOG_WARNING, RK_LOG_LEVEL_FORCE32 = 0x7fffffff } rk_log_level;
RK_API void rk_app_set_log(void (*fn)(rk_log_level level, const char *message, void *user), void *user);

/* Window ---------------------------------------------------------------------------------------------------------- */

typedef struct rk_window_desc {
  uint32_t size;                                   /* sizeof(rk_window_desc) */
  const char *title;
  float width, height;                             /* content size; 0: 1280 × 800 */
  float min_width, min_height;                     /* 0: pane-min × 320 */
  bool system_frame;                               /* keep the system's title bar instead of Rekta's */
  void (*build)(void *user);                       /* declares what it shows (see Declared UI); NULL: rk_window_show */
  void *user;                                      /* build's and on_key's */
  bool (*on_key)(rk_window *window, uint32_t key, uint32_t mods, void *user);   /* a declared window's: a key no view
                                                      took (a shortcut, Ctrl+N); true: taken */
} rk_window_desc;

RK_API rk_window *rk_window_create(const rk_window_desc *desc);   /* an open window lives until closed */
RK_API void rk_window_show(rk_window *window, rk_controller *root);  /* takes root; again: another root */
RK_API rk_controller *rk_window_root(rk_window *window);
RK_API void rk_window_close(rk_window *window);
RK_API void rk_window_set_title(rk_window *window, const char *title);
RK_API rk_size rk_window_size(rk_window *window);
RK_API void rk_window_set_size(rk_window *window, float width, float height);   /* logical px; not while maximized */
RK_API float rk_window_scale(rk_window *window);   /* device pixels per logical px */
RK_API void rk_window_on_close(rk_window *window, bool (*should_close)(rk_window *window, void *user), void *user);
RK_API bool rk_window_focus(rk_window *window, rk_view *view);  /* false if the view cannot take focus */
RK_API rk_view *rk_window_focused(rk_window *window);
/* The system's file chooser over the window, filtered by accept: extensions (".png,.jpg") or families ("image/" with
   a star); NULL or "" takes any file. chosen() comes later with the paths, or with none if it was cancelled. False
   when the system has none here. */
typedef enum rk_choose { RK_CHOOSE_ONE, RK_CHOOSE_MANY, RK_CHOOSE_FORCE32 = 0x7fffffff } rk_choose;
RK_API bool rk_window_choose_files(rk_window *window, const char *accept, rk_choose choose,
                                   void (*chosen)(rk_window *window, const char *const *files, int count, void *user), void *user);
/* A window's history, as the web's undoStack(): rk_window_do runs an action and remembers it (up to 50) - its toast
   offers undo. Ctrl (Cmd) and Z undoes, with Shift or Ctrl+Y redoes, outside text fields. Each window has its own. */
typedef struct rk_action {
  uint32_t size;                                   /* sizeof(rk_action) */
  const char *label;                               /* what the toast says: "archived 3 builds" */
  void (*run)(void *user), (*undo)(void *user);
  void *user;
  void (*free_user)(void *user);                   /* NULL, or lets user go when the action leaves the history */
} rk_action;
RK_API void rk_window_do(rk_window *window, const rk_action *action);
RK_API bool rk_window_undo(rk_window *window);     /* false: nothing to undo */
RK_API bool rk_window_redo(rk_window *window);

/* A toast: a short message from the top edge, with an optional action (undo, retry) that keeps it for the toast
   timing and shows the time running out. */
RK_API void rk_window_toast(rk_window *window, const char *message, const char *action, void (*on_action)(void *user), void *user);
/* A level indicator, for a value the user changed by a key (volume, brightness, zoom): a toast without an action, an
   icon from the set (NULL: none), the word, a meter at value (0 to 1) and the figure ("60%"). Again with the same word
   while it shows, it stays and only its value glides; it goes timing.level after the last change. */
RK_API void rk_window_level(rk_window *window, const char *icon, const char *word, float value, const char *figure);

/* Views ----------------------------------------------------------------------------------------------------------- */

typedef enum rk_layout {
  RK_LAYOUT_MANUAL,                                /* children keep the frames set on them */
  RK_LAYOUT_VSTACK, RK_LAYOUT_HSTACK,              /* stacks: gap, padding, alignment, grow */
  RK_LAYOUT_TILES,                                 /* the tile grid: units of tile-unit, gap space-s, spans */
  RK_LAYOUT_OVERLAY,                               /* every child fills the padded bounds */
  RK_LAYOUT_FORCE32 = 0x7fffffff
} rk_layout;

/* AUTO: a column stretches its children across, a row keeps them to the start; both start along. */
typedef enum rk_align { RK_ALIGN_AUTO, RK_ALIGN_STRETCH, RK_ALIGN_START, RK_ALIGN_CENTER, RK_ALIGN_END, RK_ALIGN_BETWEEN, RK_ALIGN_FORCE32 = 0x7fffffff } rk_align;

typedef enum rk_access_role {
  RK_ACCESS_NONE, RK_ACCESS_GROUP, RK_ACCESS_TEXT, RK_ACCESS_HEADING, RK_ACCESS_BUTTON, RK_ACCESS_LINK,
  RK_ACCESS_LIST, RK_ACCESS_LIST_ITEM, RK_ACCESS_TAB_LIST, RK_ACCESS_TAB, RK_ACCESS_TAB_PANEL, RK_ACCESS_DIALOG,
  RK_ACCESS_IMAGE, RK_ACCESS_PROGRESS, RK_ACCESS_STATUS, RK_ACCESS_TEXT_FIELD, RK_ACCESS_MENU, RK_ACCESS_TABLE,
  RK_ACCESS_CHECKBOX, RK_ACCESS_RADIO_GROUP, RK_ACCESS_SWITCH, RK_ACCESS_SLIDER, RK_ACCESS_SPIN_BUTTON, RK_ACCESS_COMBO_BOX,
  RK_ACCESS_TREE, RK_ACCESS_SEPARATOR,
  RK_ACCESS_FORCE32 = 0x7fffffff
} rk_access_role;

typedef enum rk_press { RK_PRESS_NONE, RK_PRESS_TILE, RK_PRESS_ROW, RK_PRESS_FLAT, RK_PRESS_FORCE32 = 0x7fffffff } rk_press;

RK_API rk_view *rk_view_create(void);              /* a plain view; see rk_vstack() and the like for containers */

/* the tree: adding takes the child over and returns it, so it can be kept to change it later */
RK_API rk_view *rk_add(rk_view *parent, rk_view *child);
RK_API rk_view *rk_insert(rk_view *parent, rk_view *child, int index);
RK_API void rk_view_remove(rk_view *child);       /* from its parent; gone unless you retained it */
RK_API void rk_view_reorder(rk_view *view, rk_view *const *children, int count);   /* in this order, none taken out: focus stays */
RK_API rk_view *rk_view_parent(rk_view *view);
RK_API int rk_view_count(rk_view *view);
RK_API rk_view *rk_view_child(rk_view *view, int index);
RK_API rk_window *rk_view_window(rk_view *view);
RK_API void rk_view_set_name(rk_view *view, const char *name);  /* for finding it: tests, the gallery */
RK_API rk_view *rk_view_find(rk_view *root, const char *name);   /* by name; a button's is its label (or icon) until set */
RK_API void rk_view_set_menu(rk_view *view, rk_view *menu);   /* takes menu: a button opens it; another view on a right click or Shift+F10 */

/* geometry */
RK_API rk_rect rk_view_frame(rk_view *view);      /* in the parent */
RK_API void rk_view_set_frame(rk_view *view, rk_rect frame);    /* used by a MANUAL parent */
RK_API rk_rect rk_view_bounds(rk_view *view);     /* 0, 0, width, height */
RK_API rk_point rk_view_to_window(rk_view *view, rk_point p);
RK_API rk_size rk_view_measure(rk_view *view, rk_size available);   /* its natural size; inf where unbounded */

/* look */
RK_API void rk_view_set_fill(rk_view *view, rk_role role);
RK_API void rk_view_set_fill_color(rk_view *view, rk_color light, rk_color dark);
RK_API void rk_view_set_radius(rk_view *view, float radius);
enum { RK_RULE_TOP = 1, RK_RULE_BOTTOM = 2 };
RK_API void rk_view_set_rules(rk_view *view, uint32_t rules);   /* hairlines in text-low: RK_RULE_TOP | RK_RULE_BOTTOM; 0 none */
RK_API void rk_view_set_opacity(rk_view *view, float opacity);
RK_API float rk_view_opacity(rk_view *view);
RK_API void rk_view_set_transform(rk_view *view, rk_transform transform);
RK_API rk_transform rk_view_transform(rk_view *view);
RK_API void rk_view_set_hidden(rk_view *view, bool hidden);
RK_API bool rk_view_is_hidden(rk_view *view);
RK_API void rk_view_set_clip(rk_view *view, bool clip);
/* The title of the part it is in: when the part opens a place (rk_places_go), the title travels into the place's
   title (its first RK_TEXT_TITLE label) instead of leaving with it, and back into the part. */
RK_API void rk_view_set_carry(rk_view *view, bool carry);

/* layout: the view's own, then what its parent's layout reads from it */
RK_API void rk_view_set_layout(rk_view *view, rk_layout layout);
RK_API void rk_view_set_padding(rk_view *view, rk_insets padding);
RK_API void rk_view_set_gap(rk_view *view, float gap);
RK_API void rk_view_set_align(rk_view *view, rk_align main, rk_align cross);
/* A weight, as CSS flex: 1 or Compose's weight - views with grow share what the others leave in a stack, never less
   than their content; a list or a scroll view may shrink and then scrolls (they have grow 1 from the start). */
RK_API void rk_view_set_grow(rk_view *view, float grow);
RK_API void rk_view_set_size(rk_view *view, float width, float height);   /* fixed; 0: natural */
RK_API void rk_view_set_min_size(rk_view *view, float width, float height);
RK_API void rk_view_set_span(rk_view *view, int columns, int rows);       /* in a TILES parent */
RK_API void rk_view_relayout(rk_view *view);
RK_API void rk_view_redraw(rk_view *view);

/* interaction */
RK_API void rk_view_set_press(rk_view *view, rk_press press);   /* nudges where pressed; activates on release */
RK_API void rk_view_set_focusable(rk_view *view, bool focusable);
/* Disabled, a view and everything in it take no presses, keys or values, built-in views draw greyed, and Tab passes it
   by - unless it has a tooltip, which then says why it is off and Tab still reaches it. */
RK_API void rk_view_set_enabled(rk_view *view, bool enabled);
RK_API bool rk_view_is_enabled(rk_view *view);        /* false when it or a view holding it is disabled */
/* A short ink label after tip-delay under the pointer, at once on keyboard focus; NULL removes it. It repeats or
   completes what the view says, never the only way to learn it. */
RK_API void rk_view_set_tooltip(rk_view *view, const char *text);
RK_API void rk_view_on_activate(rk_view *view, void (*fn)(rk_view *view, void *user), void *user);
/* The one place for data a view owns: free_user lets it go with the view. Callback user pointers elsewhere are
   borrowed - keep what they point to here, or on a controller's state, so it lives exactly as long. */
RK_API void rk_view_set_user(rk_view *view, void *user, void (*free_user)(void *user));
RK_API void *rk_view_user(rk_view *view);

/* accessibility */
RK_API void rk_view_set_access(rk_view *view, rk_access_role role, const char *label);
RK_API void rk_view_set_access_value(rk_view *view, const char *value);

/* Custom views: a class with callbacks, as a UIView subclass overrides draw and layoutSubviews. */

typedef enum rk_event_type {
  RK_EVENT_POINTER_DOWN, RK_EVENT_POINTER_UP, RK_EVENT_POINTER_MOVE, RK_EVENT_POINTER_ENTER, RK_EVENT_POINTER_LEAVE,
  RK_EVENT_WHEEL, RK_EVENT_KEY_DOWN, RK_EVENT_KEY_UP, RK_EVENT_TEXT, RK_EVENT_FOCUS, RK_EVENT_BLUR,
  RK_EVENT_COMPOSE,                                /* text an input method is composing; "" when it is done */
  /* Files dragged from the system: DRAG_MOVE asks the view under the pointer, and its parents, whether they take them
     (true: they do; the system shows a copy). The one that took them hears DRAG_LEAVE when they go elsewhere, or the
     DROP with their paths. Files dropped where nothing takes them are refused. DRAG_ENTER is the platform's; views
     see it as a DRAG_MOVE. */
  RK_EVENT_DRAG_ENTER, RK_EVENT_DRAG_MOVE, RK_EVENT_DRAG_LEAVE, RK_EVENT_DROP,
  RK_EVENT_FORCE32 = 0x7fffffff
} rk_event_type;

/* Keys: printable keys are their uppercase ASCII code ('A', '1'); named keys from 0x100, in ranges kept for them so
   new ones never move the old. */
typedef enum rk_key {
  RK_KEY_NONE = 0, RK_KEY_TAB = 9, RK_KEY_ENTER = 13, RK_KEY_ESCAPE = 27, RK_KEY_SPACE = 32,
  RK_KEY_LEFT = 0x100, RK_KEY_RIGHT, RK_KEY_UP, RK_KEY_DOWN, RK_KEY_HOME, RK_KEY_END, RK_KEY_PAGE_UP, RK_KEY_PAGE_DOWN,
  RK_KEY_BACKSPACE, RK_KEY_DELETE, RK_KEY_INSERT,
  RK_KEY_BACK = 0x130,                             /* the mouse's or the keyboard's back */
  RK_KEY_F1 = 0x140, RK_KEY_F2, RK_KEY_F3, RK_KEY_F4, RK_KEY_F5, RK_KEY_F6, RK_KEY_F7, RK_KEY_F8, RK_KEY_F9, RK_KEY_F10,
  RK_KEY_F11, RK_KEY_F12, RK_KEY_F24 = RK_KEY_F1 + 23,   /* F13 to F24 follow F12 */
  RK_KEY_FORCE32 = 0x7fffffff
} rk_key;
enum { RK_MOD_SHIFT = 1, RK_MOD_CTRL = 2, RK_MOD_ALT = 4, RK_MOD_SUPER = 8 };   /* RK_MOD_SUPER is Cmd on macOS */

typedef struct rk_event {
  uint32_t size;                                   /* sizeof the library's rk_event; read only what you know */
  rk_event_type type;
  double time;                                     /* ms */
  rk_point position;                               /* pointer events: in the receiving view */
  int button;                                      /* 0 primary, 1 secondary, 2 middle */
  float wheel_x, wheel_y;                          /* logical px */
  uint32_t key;                                    /* an rk_key, or a printable key's uppercase ASCII code */
  uint32_t mods;                                   /* RK_MOD_* */
  const char *text;                                /* RK_EVENT_TEXT, RK_EVENT_COMPOSE: UTF-8 */
  const char *const *files; int nfiles;            /* RK_EVENT_DROP: the files' paths, UTF-8, valid for the call */
} rk_event;

typedef struct rk_view_class {
  uint32_t size;                                   /* sizeof(rk_view_class) */
  const char *name;
  void (*draw)(rk_view *view, rk_canvas *canvas, void *state);
  rk_size (*measure)(rk_view *view, rk_size available, void *state);
  void (*layout)(rk_view *view, void *state);      /* place the children with rk_view_set_frame */
  bool (*event)(rk_view *view, const rk_event *event, void *state);   /* true: taken, else it goes up the chain */
  void (*destroy)(void *state);
} rk_view_class;

RK_API rk_view *rk_view_create_custom(const rk_view_class *cls, void *state);
RK_API void *rk_view_state(rk_view *view);
/* For a custom view: a number that moves with the design's motion - set inside rk_animate_begin(RK_MOTION_MORPH) it
   takes duration-whole, outside a block duration-small - and the value to draw with while it does. */
RK_API void rk_view_animate_value(rk_view *view, float target);
RK_API float rk_view_value(rk_view *view);
typedef enum rk_cursor { RK_CURSOR_DEFAULT, RK_CURSOR_TEXT, RK_CURSOR_RESIZE_COLUMN, RK_CURSOR_FORCE32 = 0x7fffffff } rk_cursor;
RK_API void rk_view_set_cursor(rk_view *view, rk_cursor cursor);   /* the pointer's shape over it; DEFAULT: its parent's */

/* Built-in views -------------------------------------------------------------------------------------------------- */

typedef enum rk_text_style {
  RK_TEXT_BODY,                                    /* size-body, regular, line-height body */
  RK_TEXT_STRONG,                                  /* size-body, semibold */
  RK_TEXT_SMALL,                                   /* size-small */
  RK_TEXT_META,                                    /* size-meta, text-high, tabular figures */
  RK_TEXT_LABEL,                                   /* size-small, semibold, text-high */
  RK_TEXT_KICKER,                                  /* size-small, semibold, text-high, tracked */
  RK_TEXT_GROUP,                                   /* size-lead, regular, tight */
  RK_TEXT_TITLE,                                   /* size-title, semibold */
  RK_TEXT_STAT,                                    /* size-title, medium, tabular figures: a tile's number */
  RK_TEXT_PIVOT,                                   /* size-title, light: a pivot title */
  RK_TEXT_NAV,                                     /* size-nav, light: a place's strip */
  RK_TEXT_DISPLAY,                                 /* size-display, light, tabular figures: read from across a room */
  RK_TEXT_FORCE32 = 0x7fffffff
} rk_text_style;

typedef enum rk_status { RK_STATUS_NONE, RK_STATUS_INFO, RK_STATUS_SUCCESS, RK_STATUS_WARNING, RK_STATUS_ERROR, RK_STATUS_FORCE32 = 0x7fffffff } rk_status;

/* Containers with the spacing the design gives them; change it with rk_view_set_gap() and the like. */
RK_API rk_view *rk_vstack(void);                   /* top to bottom, gap space-m (SwiftUI VStack, a flex column) */
RK_API rk_view *rk_hstack(void);                   /* left to right, gap space-s, aligned to the start (HStack) */
RK_API rk_view *rk_tile_grid(void);                /* tiles in units of tile-unit, gap space-s */

RK_API rk_view *rk_label(const char *text, rk_text_style style);   /* wraps at its width */
RK_API void rk_label_set_text(rk_view *label, const char *text);
RK_API void rk_label_set_style(rk_view *label, rk_text_style style);
RK_API void rk_label_set_color(rk_view *label, rk_role role);

/* RK_BUTTON_DESTRUCTIVE: the button that takes an action that cannot be undone (forms.md, "the destructive button"),
   its word in ink behind the error square, never filled; the safe answer beside it is the primary one. A button is
   its word: only the primary one is filled, and under more contrast one without a fill draws its 2px frame. */
typedef enum rk_button_kind { RK_BUTTON_DEFAULT, RK_BUTTON_PRIMARY, RK_BUTTON_QUIET, RK_BUTTON_BAR, RK_BUTTON_DESTRUCTIVE, RK_BUTTON_FORCE32 = 0x7fffffff } rk_button_kind;
/* A button keeps its own width, also in a column. */
RK_API rk_view *rk_button(const char *label, void (*on_press)(rk_view *button, void *user), void *user);   /* on_press may be NULL */
RK_API void rk_button_set_label(rk_view *button, const char *label);
RK_API void rk_button_set_kind(rk_view *button, rk_button_kind kind);   /* RK_BUTTON_DEFAULT until set */
RK_API void rk_button_set_icon(rk_view *button, const char *icon);      /* from the icon set; NULL removes it */

/* A tile: one status fill, one idea - a value and what it counts. Sizes are spans in a tile grid
   (rk_view_set_span). A tile with an activate handler presses and opens something; without one it only informs. */
RK_API rk_view *rk_tile(const char *value, const char *label);   /* no status until rk_tile_set_status() */
RK_API void rk_tile_set_status(rk_view *tile, rk_status status, const char *word);
RK_API void rk_tile_set_stat(rk_view *tile, const char *value, const char *label);
RK_API void rk_tile_set_message(rk_view *tile, const char *message);     /* NULL removes it */
RK_API void rk_tile_set_series(rk_view *tile, const float *values, int count);   /* a sparkline (one value: flat); 0 removes it */
RK_API void rk_tile_set_progress(rk_view *tile, float progress);        /* 0..1; < 0 removes it */
RK_API void rk_tile_set_code(rk_view *tile, int code);   /* its sparkline in a domain colour (rk_app_set_series); 0: ink */
/* Content fills (docs/tiles.md): in a tile grid that opts in, a tile without a status takes the main colour of what it
   opens, RK_ROLE_CONTENT_TEAL to RK_ROLE_CONTENT_ROSE (RK_ROLE_NONE: plain). A grid with a status tile in it shows
   none: every tile is plain, and the status keeps its fill. Off again with false: the whole grid plain. Under more
   contrast the content fills are the surface. */
RK_API void rk_tile_grid_set_content(rk_view *grid, bool on);
RK_API void rk_tile_set_content(rk_view *tile, rk_role fill);

/* Hairline rows: a title on the left, a meta or a status tag on the right. */
RK_API rk_view *rk_rows(void);
RK_API rk_view *rk_rows_add(rk_view *rows, const char *title, const char *meta, rk_status status);   /* the row, borrowed */
/* A row is a view: rk_insert moves it, rk_view_remove takes it out, and it presses, has a tooltip or a menu like any. */
RK_API void rk_row_set(rk_view *row, const char *title, const char *meta, rk_status status);
/* A code (1 to 8, rk_app_set_series) makes the right side a tag: its square in the code's colour, its words (the meta,
   or the status word) in ink. 0: none. */
RK_API void rk_row_set_code(rk_view *row, int code);
/* Rows the user puts in order: each gets a grip that drags it (4 px, then it lifts and the others step aside) or, from
   the keyboard, Space picks it up, Up and Down move it, Space puts it down and Escape puts it back; Alt with Up or Down
   moves it at once. moved() hears each move to keep the app's order (and its undo); rk_rows_move moves one, gliding. */
RK_API void rk_rows_set_sortable(rk_view *rows, void (*moved)(rk_view *rows, int from, int to, void *user), void *user);
RK_API bool rk_rows_move(rk_view *rows, int from, int to);   /* false when out of range, the same place or not sortable */

/* A menu floats by what opened it: below it when it fits, else above when it fits, else on the side with more room,
   inside the window (its rows scroll when it is taller); at the opener's leading edge, or centred (rk_menu_set_align).
   One item a row - a lowercase verb or
   option, a key hint at the end; an item with a check (rk_menu_set_check) toggles and stays open, any other closes
   the menu and then runs its handler. Up, Down, Home, End, a letter, Enter or Space, Escape. */
RK_API rk_view *rk_menu(void);
RK_API int rk_menu_add(rk_view *menu, const char *label, const char *key, void (*fn)(rk_view *menu, int item, void *user), void *user);   /* the item's index */
RK_API void rk_menu_add_separator(rk_view *menu);
RK_API void rk_menu_add_label(rk_view *menu, const char *label);   /* a group's name */
RK_API void rk_menu_clear(rk_view *menu);                          /* every item goes: build it again */
typedef enum rk_checkmark { RK_CHECKMARK_NONE, RK_CHECKMARK_OFF, RK_CHECKMARK_ON, RK_CHECKMARK_FORCE32 = 0x7fffffff } rk_checkmark;   /* NONE: no square */
RK_API void rk_menu_set_check(rk_view *menu, int item, rk_checkmark check);
RK_API rk_checkmark rk_menu_check(rk_view *menu, int item);
RK_API void rk_menu_set_enabled(rk_view *menu, int item, bool enabled);
RK_API void rk_menu_open(rk_view *menu, rk_view *from);            /* below from; focus goes back to it */
RK_API void rk_menu_open_at(rk_view *menu, rk_view *from, rk_point point);   /* at a point in from: a context menu */
RK_API void rk_menu_close(rk_view *menu);
RK_API rk_view *rk_menu_opener(rk_view *menu);                    /* what opened it, while open and in a handler */
RK_API void rk_menu_set_align(rk_view *menu, rk_align align);      /* RK_ALIGN_CENTER: centred on a centred opener */
RK_API void rk_menu_set_icon(rk_view *menu, int item, const char *icon);   /* from the icon set, at the start; NULL removes it */

/* A view that scrolls its content up and down: the wheel, the keys a focused view inside leaves, and focus landing
   inside move it, on the panorama's spring; a thin bar, the grip alone, stands in a gutter of its own (the content is narrower
   by it) while the content overflows; line, medium under the pointer and while dragged. Takes content. */
RK_API rk_view *rk_scroll(rk_view *content);
RK_API void rk_view_reveal(rk_view *view);                 /* every scroll it is in brings it in sight */

/* A picture from a PNG or JPEG file, or from those bytes in memory (copied). Its size is known at once; it is decoded
   away from the UI thread and fades in where a placeholder stood. It shows whole (contain) or fills its view (cover),
   its shape kept; its natural size is its pixels, smaller where it has less room. */
typedef enum rk_fit { RK_FIT_CONTAIN, RK_FIT_COVER, RK_FIT_FORCE32 = 0x7fffffff } rk_fit;
RK_API rk_view *rk_image(const char *path);
RK_API rk_view *rk_image_from_memory(const void *data, size_t size);
RK_API void rk_image_set_fit(rk_view *image, rk_fit fit);
RK_API bool rk_image_size(rk_view *image, int *width, int *height);   /* its pixels; false when it cannot be read */

/* Controls that hold a value, as the web's. Each holds a number - 0 or 1, the chosen index (-1: none yet), the
   number, a date as yyyymmdd - that the app reads and sets; the change handler hears what the user changes, never what
   the app sets (a field's handler too). */
RK_API rk_view *rk_check(const char *label, bool on);       /* a checkbox: Space toggles */
RK_API rk_view *rk_choices(const char *const *options, int count, int chosen);   /* options, one chosen (-1: none yet) */
RK_API rk_view *rk_toggle(const char *label, bool on);      /* the toggle switch, "on" or "off" beside it */
RK_API rk_view *rk_segments(const char *const *options, int count, int chosen);  /* two to five, side by side */
RK_API rk_view *rk_slider(double min, double max, double step, double value);   /* step 0: continuous */
RK_API rk_view *rk_stepper(double min, double max, double step, double value);  /* minus, the number, plus */
RK_API rk_view *rk_select(const char *const *options, int count, int chosen);    /* one of a list, from a menu below */
RK_API rk_view *rk_date(int year, int month, int day);    /* 0, 0, 0: none yet */
RK_API bool rk_date_value(rk_view *date, int *year, int *month, int *day);   /* false: none yet */
RK_API void rk_date_set_value(rk_view *date, int year, int month, int day);   /* 0, 0, 0 clears it */
/* A month to look at (a calendar at a clock): the picker's month on the ground, Monday first, today framed; it
   chooses nothing and takes no focus. 0, 0: this month. */
RK_API rk_view *rk_month(int year, int month);
RK_API void rk_month_set(rk_view *view, int year, int month);
RK_API double rk_control_value(rk_view *control);
RK_API void rk_control_set_value(rk_view *control, double value);   /* a number snaps to the range and step; an index it lacks is ignored */
RK_API void rk_control_on_change(rk_view *control, void (*fn)(rk_view *control, void *user), void *user);
RK_API void rk_control_set_label(rk_view *control, const char *label);   /* a check's or a toggle's */
RK_API void rk_control_set_options(rk_view *control, const char *const *options, int count);   /* choices, segments, a select; a choice it lacks goes */
RK_API void rk_control_set_range(rk_view *control, double min, double max, double step);   /* a slider's or a stepper's; the value fits in */

/* A text field, as the web's: a label above, the input, a hint below - or an error, its cause and remedy, marked.
   One line, edited with the desktop's keys and the pointer; Enter submits. With more lines it is a text area: the
   text wraps at its width, Enter breaks a line and Ctrl+Enter submits. */
RK_API rk_view *rk_field(const char *label, const char *placeholder);   /* either may be NULL */
RK_API const char *rk_field_text(rk_view *field);          /* UTF-8; valid until the text changes */
RK_API void rk_field_set_text(rk_view *field, const char *text);
RK_API void rk_field_set_label(rk_view *field, const char *label);
RK_API void rk_field_set_placeholder(rk_view *field, const char *placeholder);
RK_API void rk_field_set_hint(rk_view *field, const char *hint);     /* below the input; NULL removes it */
RK_API void rk_field_set_error(rk_view *field, const char *error);   /* the cause and remedy, marked, in the hint's place */
RK_API void rk_field_on_change(rk_view *field, void (*fn)(rk_view *field, void *user), void *user);   /* what the user types, not rk_field_set_text */
RK_API void rk_field_on_submit(rk_view *field, void (*fn)(rk_view *field, void *user), void *user);   /* Enter */
RK_API void rk_field_set_lines(rk_view *field, int lines);   /* the lines it shows; 1, the default, is one line */
RK_API void rk_field_set_secret(rk_view *field, bool secret);   /* a password: dots shown, never copied or read aloud */
RK_API void rk_field_set_options(rk_view *field, const char *const *options, int count);   /* a combobox: suggestions as you type */

/* A long list: only the rows in sight are drawn and nothing is kept for each item - item() fills a row while it is
   drawn, so the strings it gives need to last only for the call (out->size says how much of the struct this library
   knows). Hairline rows, selected with a press: a click selects one and shows it (on_show); Ctrl+click toggles and
   starts selecting several; Shift+click takes a range. Letters go to the next row whose title starts with them, as
   in a tree. In a stack it fills what the others leave, and scrolls. */
typedef struct rk_list_item { uint32_t size; const char *title, *meta; rk_status status; } rk_list_item;
RK_API rk_view *rk_list(int count, void (*item)(int index, rk_list_item *out, void *user), void *user);
RK_API void rk_list_set_count(rk_view *list, int count);   /* the items changed: drawn again */
/* What identifies an item, called with the list's user: then the selection and the active row follow the items when
   they move (a sort, items added above). Without keys an item is its index, and a sort lets the selection go. */
RK_API void rk_list_set_key(rk_view *list, uint64_t (*key)(int index, void *user));
RK_API void rk_list_on_show(rk_view *list, void (*fn)(rk_view *list, int index, void *user), void *user);
RK_API void rk_list_on_change(rk_view *list, void (*fn)(rk_view *list, void *user), void *user);   /* the user changed the selection */
/* Delete (or Backspace) on the active row asks fn to remove it, reversibly (rk_window_do, with undo in its toast); the
   next row takes its place, the one before at the end. NULL: the keys do nothing here. */
RK_API void rk_list_on_remove(rk_view *list, void (*fn)(rk_view *list, int index, void *user), void *user);
RK_API bool rk_list_is_selected(rk_view *list, int index);
RK_API int rk_list_selection_count(rk_view *list);
RK_API int rk_list_selection(rk_view *list, int *indices, int max);   /* fills up to max, in order; returns how many there are */
RK_API void rk_list_select(rk_view *list, int index, bool selected);   /* the app's choice: drawn, not told */
RK_API void rk_list_clear_selection(rk_view *list);
RK_API int rk_list_active(rk_view *list);                  /* the row the keyboard is on; -1 when empty */
RK_API void rk_list_scroll_to(rk_view *list, int index);   /* glides it into sight and makes it the active row */

/* A place to drop files: a dashed edge that turns solid while files are over it. accept filters them as the file
   chooser does; files() hears those taken and those refused, only when one was taken. A click or Enter opens the
   system's file chooser with the same filter. Files dropped where nothing takes them are refused. */
RK_API rk_view *rk_drop(const char *title, const char *hint, const char *accept,
                        void (*files)(rk_view *drop, const char *const *taken, int ntaken, const char *const *refused, int nrefused, void *user), void *user);

/* A tree: items that hold items, opened and closed in place. The app adds the items and keeps their numbers; parent
   -1 is the top. A click, Enter or Space selects an item and shows it (on_show); selection never follows focus. A
   click on the chevron or a double click opens or closes; Right and Left open and close or go in and up; * opens every
   sibling; letters go to the next item that starts with them (one prefix while typed within timing.type-ahead). Long
   trees go in an rk_scroll. */
RK_API rk_view *rk_tree(void);
RK_API int rk_tree_add(rk_view *tree, int parent, const char *title);   /* the new item's number, or -1 */
RK_API void rk_tree_set_meta(rk_view *tree, int item, const char *meta, rk_status status);   /* on the right, as a row's */
RK_API void rk_tree_set_open(rk_view *tree, int item, bool open);   /* glides as a click does */
RK_API void rk_tree_set_all_open(rk_view *tree, bool open);
RK_API bool rk_tree_is_open(rk_view *tree, int item);
RK_API void rk_tree_select(rk_view *tree, int item);   /* -1: none; shows nothing */
RK_API int rk_tree_selected(rk_view *tree);
RK_API int rk_tree_parent(rk_view *tree, int item);   /* -1 at the top */
RK_API const char *rk_tree_title(rk_view *tree, int item);
RK_API void rk_tree_set_title(rk_view *tree, int item, const char *title);
RK_API void rk_tree_set_user(rk_view *tree, int item, void *user);   /* the app's own, for its item */
RK_API void *rk_tree_user(rk_view *tree, int item);
RK_API void rk_tree_remove(rk_view *tree, int item);      /* with everything under it; its number is not given again */
RK_API void rk_tree_move(rk_view *tree, int item, int before);   /* among its siblings, before another (-1: the end) */
RK_API void rk_tree_clear(rk_view *tree);                 /* every item; numbers start again at 0 */
RK_API void rk_tree_on_show(rk_view *tree, void (*fn)(rk_view *tree, int item, void *user), void *user);
RK_API void rk_tree_on_toggle(rk_view *tree, void (*fn)(rk_view *tree, int item, bool open, void *user), void *user);

/* A split: a list beside its detail. Sideways (the split 760 px wide or more, the window 481 px tall or more) the two
   stand side by side and the handle between them drags the list's width: no pane narrower than pane-min, four tiles
   wide at first, a double click gives that back. Compact one pane shows at a time: rk_split_set_detail_shown goes to
   the detail, whose crumb (the title) and Escape go back. Each pane scrolls itself: give it an rk_scroll where it may
   be long. */
RK_API rk_view *rk_split(rk_view *list, rk_view *detail, const char *title);   /* takes both; title: the list's, for the crumb */
RK_API void rk_split_set_detail_shown(rk_view *split, bool shown);   /* sideways: an item where there was none slides in
                                                                        from the trailing side; compact: goes as a place */
/* The detail's next item, as the web's split().reveal(dir): sideways it slides in from the side of travel - dir 1 the
   trailing side (next, another item picked), -1 the leading side (previous), 0 not at all (the same item, or only its
   new data). Compact the detail comes in where the list showed, and stays still where it shows already. Call it after
   a real advance only: the first display, and the same item shown again, never slide. */
RK_API void rk_split_reveal(rk_view *split, int dir);
RK_API bool rk_split_is_detail_shown(rk_view *split);     /* compact: which pane shows */
RK_API bool rk_split_is_sideways(rk_view *split);
RK_API void rk_split_on_back(rk_view *split, void (*fn)(rk_view *split, void *user), void *user);   /* compact: the user went back to the list (the crumb, Escape) */
RK_API void rk_split_set_width(rk_view *split, float width);   /* the list's, as remembered; 0: its own */
RK_API float rk_split_width(rk_view *split);              /* as laid out now */
RK_API void rk_split_on_resize(rk_view *split, void (*fn)(rk_view *split, float width, void *user), void *user);   /* to remember it */

/* A table is a list with columns - every rk_list_ call works on it. The head stays put; a click on a sortable head
   sorts by it, ascending then descending: the app sorts its rows in on_sort and the table draws them again. */
enum { RK_COLUMN_NUMERIC = 1, RK_COLUMN_SORTABLE = 2, RK_COLUMN_EDITABLE = 4 };   /* numbers sit to the right */
typedef enum rk_sort { RK_SORT_NONE, RK_SORT_ASCENDING, RK_SORT_DESCENDING, RK_SORT_FORCE32 = 0x7fffffff } rk_sort;
RK_API rk_view *rk_table(int count, const char *(*cell)(int row, int column, void *user), void *user);
RK_API int rk_table_add_column(rk_view *table, const char *title, float width, uint32_t flags);   /* width RK_AUTO: shares the rest */
RK_API int rk_table_insert_column(rk_view *table, int index, const char *title, float width, uint32_t flags);
RK_API void rk_table_remove_column(rk_view *table, int column);
RK_API void rk_table_set_column(rk_view *table, int column, const char *title, uint32_t flags);
RK_API void rk_table_on_sort(rk_view *table, void (*fn)(rk_view *table, int column, rk_sort sort, void *user), void *user);
RK_API void rk_table_set_sort(rk_view *table, int column, rk_sort sort);   /* shows the sort the rows have */
RK_API void rk_table_set_column_width(rk_view *table, int column, float width);   /* as a drag leaves it; 0: its own */
RK_API float rk_table_column_width(rk_view *table, int column);   /* as laid out now */
/* Editing a cell: a double click or F2 opens it, Enter or Tab keeps the value (Tab goes on to the next editable cell),
   Escape puts the old one back. commit() returns NULL to take the value, or why not - shown below the cell, which
   stays open. */
RK_API void rk_table_on_edit(rk_view *table, const char *(*commit)(rk_view *table, int row, int column, const char *value, void *user), void *user);
RK_API void rk_table_edit(rk_view *table, int row, int column);   /* opens the cell for editing */

RK_API rk_view *rk_icon(const char *name, rk_role color);   /* 20 × 20 from the icon set */
RK_API void rk_icon_set(rk_view *icon, const char *name, rk_role color);
RK_API rk_view *rk_progress(float progress);                /* < 0: indeterminate */
RK_API void rk_progress_set_value(rk_view *progress, float value);

/* Controllers ----------------------------------------------------------------------------------------------------- */

typedef struct rk_controller_class {
  uint32_t size;                                   /* sizeof(rk_controller_class) */
  const char *name;
  rk_view *(*load)(rk_controller *controller, void *state);         /* build the root view; return a reference */
  void (*appear)(rk_controller *controller, void *state);           /* it became visible (after any motion) */
  void (*disappear)(rk_controller *controller, void *state);
  bool (*event)(rk_controller *controller, const rk_event *event, void *state);   /* the responder chain */
  void (*destroy)(void *state);
} rk_controller_class;

RK_API rk_controller *rk_controller_create(const rk_controller_class *cls, void *state);
RK_API rk_controller *rk_controller_create_with_view(rk_view *view, const char *title);   /* takes view; no class needed */
RK_API void *rk_controller_state(rk_controller *controller);
RK_API rk_view *rk_controller_view(rk_controller *controller);    /* loads it on first use */
RK_API void rk_controller_set_title(rk_controller *controller, const char *title);
RK_API const char *rk_controller_title(rk_controller *controller);   /* as set; the title bar names what shows */
RK_API rk_controller *rk_controller_parent(rk_controller *controller);
/* A controller inside another's views (a pivot in a page): the owner takes child, gives it its window, tells it when
   it appears and goes, and shows the sheets it presents. Returns child's view as a reference: add it where it goes. */
RK_API rk_view *rk_controller_embed(rk_controller *owner, rk_controller *child);
RK_API rk_window *rk_controller_window(rk_controller *controller);

/* Places: a navigation stack. Going to a place sends the old one away sideways and brings the new one in from the other
   side, in waves; back (Escape, the back button, Alt+Left, the mouse's back button) goes the other way and puts focus
   back where it was. */
RK_API rk_controller *rk_places(rk_controller *home);   /* takes home */
RK_API void rk_places_go(rk_controller *places, rk_controller *place);   /* takes place */
RK_API void rk_places_back(rk_controller *places);
RK_API int rk_places_depth(rk_controller *places);
RK_API void rk_places_on_back(rk_controller *places, void (*fn)(rk_controller *places, void *user), void *user);   /* the user went back (Escape, the back key) */
/* A place that is called up and left again many times an hour (a launcher, a start surface): a change to or from it, by
   places or a pivot that picks the place, does not go sideways. It rises, section after section, and leaves all at
   once, downwards; the other place fades where it stands. Between two such places the change goes sideways again. */
RK_API void rk_controller_set_called(rk_controller *place, bool called);

/* Panorama: one place laid out sideways in sections under a strip of their titles that glides by place. */
RK_API rk_controller *rk_panorama(void);
RK_API void rk_panorama_add(rk_controller *panorama, const char *title, rk_view *section, float width);   /* takes section; width 0: natural */
RK_API void rk_panorama_insert(rk_controller *panorama, int index, const char *title, rk_view *section, float width);   /* takes section */
RK_API void rk_panorama_remove(rk_controller *panorama, int index);
RK_API void rk_panorama_set_title(rk_controller *panorama, int index, const char *title);
RK_API void rk_panorama_set_width(rk_controller *panorama, int index, float width);

/* Pivot: facets of one place in a fixed order; the active title is large; a change slides from its side. */
RK_API rk_controller *rk_pivot(void);
RK_API void rk_pivot_add(rk_controller *pivot, const char *title, rk_view *page);   /* takes page, as rk_panorama_add */
RK_API void rk_pivot_add_controller(rk_controller *pivot, rk_controller *facet);  /* takes facet; its title, live */
RK_API void rk_pivot_insert_controller(rk_controller *pivot, int index, rk_controller *facet);   /* takes facet */
RK_API void rk_pivot_remove(rk_controller *pivot, int index);   /* the one in sight going: the one before it shows */
RK_API void rk_pivot_select(rk_controller *pivot, int index);
RK_API int rk_pivot_selected(rk_controller *pivot);
RK_API void rk_pivot_on_change(rk_controller *pivot, void (*fn)(rk_controller *pivot, int index, void *user), void *user);   /* the user picked a facet */
typedef enum rk_pivot_layout { RK_PIVOT_TOP, RK_PIVOT_SIDE, RK_PIVOT_LAYOUT_FORCE32 = 0x7fffffff } rk_pivot_layout;
RK_API void rk_pivot_set_layout(rk_controller *pivot, rk_pivot_layout layout);   /* titles along the top or down the leading side */
/* Wide: from a width of the facets' room up, every facet shows, side by side as panorama sections, and the strip is a
   jump list that follows the scroll - a title (a click; Left, Right, Home, End with focus staying on the strip)
   glides its facet to the leading edge over pivot-glide, Tab goes into the facet chosen, a facet scrolled to the
   leading edge becomes the one chosen and the chosen one stays while it is whole in sight. Narrower, one facet at a
   time again, the one last chosen. A pivot that picks the place, or with its titles down the side, never goes wide.
   width 0: the app's (RK_PIVOT_WIDE, 1300 px until rk_app_set_metric); below 0: never. */
RK_API void rk_pivot_set_wide(rk_controller *pivot, float width);
RK_API bool rk_pivot_is_wide(rk_controller *pivot);

/* Sheets: a short question from the top edge over a shaded backdrop. Escape or a click on the shading dismisses. */
RK_API void rk_controller_present(rk_controller *presenter, rk_controller *sheet);   /* takes sheet */
RK_API void rk_controller_dismiss(rk_controller *sheet);
RK_API void rk_controller_on_dismiss(rk_controller *sheet, void (*fn)(rk_controller *sheet, void *user), void *user);   /* the user dismissed it: Escape, the shading */
/* A short question in a sheet, as the web's confirm(): the safe answer is the primary button and has focus (cancel,
   for what cannot be undone, and ok is then RK_BUTTON_DESTRUCTIVE); Escape and the shading answer cancel. answered()
   hears it once. */
typedef struct rk_confirm_desc {
  uint32_t size;                                   /* sizeof(rk_confirm_desc) */
  const char *title, *text, *kicker;               /* the question; a line under it; a word above it */
  const char *ok, *cancel;                         /* NULL: the app's words (rk_strings): "ok", "cancel" */
  bool cancel_is_safe;
} rk_confirm_desc;
RK_API rk_controller *rk_confirm(rk_controller *presenter, const rk_confirm_desc *desc, void (*answered)(bool ok, void *user), void *user);   /* its sheet, borrowed: dismiss it to withdraw the question */

/* Motion ---------------------------------------------------------------------------------------------------------- */

typedef enum rk_motion {
  RK_MOTION_STATE,                                 /* duration-small, ease-base: colour, opacity, transform */
  RK_MOTION_REFLOW,                                /* duration-part: what the layout moves or resizes glides */
  RK_MOTION_ENTER,                                 /* views added build in */
  RK_MOTION_LEAVE,                                 /* views removed leave first; the rest close up */
  RK_MOTION_MORPH,                                 /* duration-whole: values */
  RK_MOTION_FORCE32 = 0x7fffffff
} rk_motion;

typedef enum rk_transition { RK_TRANSITION_PEEK, RK_TRANSITION_FLIP, RK_TRANSITION_CROSSFADE, RK_TRANSITION_FORCE32 = 0x7fffffff } rk_transition;

RK_API void rk_animate_begin(rk_motion motion);    /* blocks nest; the innermost motion wins */
RK_API void rk_animate_on_done(void (*fn)(void *user), void *user);
RK_API void rk_animate_commit(void);
RK_API void rk_view_transition(rk_view *view, rk_transition transition);   /* call before changing the view */
/* A view that answers a gesture nobody can see (a swipe) hints at it when it is only tapped: it moves nudge-distance
   the gesture's way (dx, dy: (1, 0) right, (0, -1) up) and back, duration-small each way. Call it from the tap. */
RK_API void rk_view_nudge(rk_view *view, float dx, float dy);

/* Declared UI -----------------------------------------------------------------------------------------------------
 *
 * The way to build with Rekta. A build function says what a window shows now, from the app's state, top to bottom;
 * the library makes the views, and after anything that may have changed the state it builds again and changes only
 * what differs - with the design's motion: a tile's new value peeks in, a new status with all it says, what comes builds
 * in, what goes leaves and the rest close up, a new size or order glides, a place opened goes.
 *
 *     static struct { int finished; bool asking; } app = { 312 };
 *
 *     static void build_one(rk_view *button, void *user) { app.finished++; }     // only the state: the screen follows
 *
 *     static void today(void *user) {
 *       RK_PANORAMA() RK_SECTION("today") {
 *         RK_TILES() RK_TILE(rk_ui_fmt("%d", app.finished), .label = "finished today", .status = RK_STATUS_SUCCESS, .span = { 2, 1 });
 *         RK_BUTTON("build one", .on_press = build_one);
 *       }
 *     }
 *
 *     rk_window_create(&(rk_window_desc){ .size = sizeof(rk_window_desc), .title = "My tool", .build = today });
 *
 * The rules:
 *   - It builds again after every handler, timer, post and press or key the library dispatches, before the next frame.
 *     State changed anywhere else - a custom view's own event, code before rk_app_main - calls rk_ui_update().
 *   - Bind a value (.on = &app.wifi) and the user's change is written there; or give it (.value) and hear .on_change.
 *     The library sets what the declaration changed, never what the user changed: typing is never overwritten.
 *   - Who a view is: its .key (or .id) among its siblings, else its place among the unkeyed siblings of its kind. Give
 *     a key to everything that comes and goes in a list, so it keeps its focus, text and motion.
 *   - Strings and arrays are copied or compared when a macro runs: a local buffer or rk_ui_fmt() is fine. Bound
 *     pointers, .user and .data are kept, and used until the next build declares the view again - in a scope skipped
 *     by .version, until it is built again. Point them at the app's state, never at a local of the build.
 *   - A scope ({ ... } after a container) ends at its brace; break or continue inside it ends the scope, not a loop
 *     around it. No return or goto out of one.
 *   - A field 0 is the default: the design's gap, the kind's size, no tooltip, enabled. rk_ui grows only at its end.
 *   - Controllers stay underneath: RK_PLACES, RK_PIVOT, RK_PANORAMA and sheets declare them, RK_HOST puts any view
 *     made by hand (a custom view), and rk_ui_view() puts a declared view into a tree made by hand.
 */

typedef enum rk_ui_kind {
  RK_UI_NONE,
  /* views that hold views, declared in a scope */
  RK_UI_VSTACK, RK_UI_HSTACK, RK_UI_TILES, RK_UI_ROWS, RK_UI_SCROLL, RK_UI_SPLIT,
  /* views */
  RK_UI_LABEL, RK_UI_BUTTON, RK_UI_TILE, RK_UI_ROW, RK_UI_ICON, RK_UI_PROGRESS, RK_UI_IMAGE, RK_UI_SPACER,
  RK_UI_FIELD, RK_UI_CHECK, RK_UI_TOGGLE, RK_UI_CHOICES, RK_UI_SEGMENTS, RK_UI_SLIDER, RK_UI_STEPPER, RK_UI_SELECT,
  RK_UI_DATE, RK_UI_DROP,
  /* collections: a list and a table are data-driven; a tree's items and a table's columns are declared */
  RK_UI_LIST, RK_UI_TABLE, RK_UI_COLUMN, RK_UI_TREE, RK_UI_ITEM,
  RK_UI_SEPARATOR, RK_UI_HEADING,                                /* in a menu (.menu) */
  /* navigation */
  RK_UI_PANORAMA, RK_UI_SECTION, RK_UI_PIVOT, RK_UI_PAGE, RK_UI_PLACES, RK_UI_PLACE, RK_UI_SHEET, RK_UI_CONFIRM,
  RK_UI_HOST,                                                    /* a view made by hand: .make once, .update at each build */
  RK_UI_KIND_FORCE32 = 0x7fffffff
} rk_ui_kind;

/* What a change of content shows. AUTO: a tile's new value peeks in and a new status peeks with all it says (FLIP); the
   rest change in place. A new .pulse plays the change again with nothing else new. */
typedef enum rk_ui_change { RK_UI_AUTO, RK_UI_IN_PLACE, RK_UI_PEEK, RK_UI_FLIP, RK_UI_CROSSFADE, RK_UI_CHANGE_FORCE32 = 0x7fffffff } rk_ui_change;

typedef struct rk_day { int year, month, day; } rk_day;   /* a date; year 0: none */
#define RK_NO_GAP (-1.0f)                                  /* .gap: none at all (0 is the design's) */

typedef struct rk_ui {
  uint32_t size;                                   /* sizeof(rk_ui): the macros set it */
  rk_ui_kind kind;
  const char *text;                                /* the macro's first argument: a label's text, a button's, a tile's value,
                                                      a row's or an item's title, the label of a field, a check or a toggle,
                                                      the title of a section, page, place, sheet, column or drop, an
                                                      image's path, a confirmation's question, a split's list (its crumb);
                                                      a panorama's, pivot's or places' title, for the title bar */
  const char *key;                                 /* who it is among its siblings; also its name for rk_view_find */
  uint64_t id;                                     /* or a number for who it is (0: none; RK_ID counts from 0) */

  /* what else it says */
  const char *label;                               /* a tile's: what the value counts; a confirmation's word above it */
  const char *meta;                                /* a row's or an item's; a tile's status word */
  const char *message;                             /* a tile's; a confirmation's line under the question */
  const char *hint, *error;                        /* a field's (an error takes the hint's place); a drop's hint */
  const char *placeholder;                         /* a field's */
  const char *icon;                                /* a button's; an icon's name */
  const char *shortcut;                            /* a menu item's key hint, as navigation.md writes one: "Ctrl+E",
                                                      "Ctrl+Shift+Z" (Ctrl, Alt, Shift, Super, then the key) */
  const char *tooltip;
  const char *access;                              /* what a screen reader says, where the view says too little (an icon) */
  const char *accept;                              /* a drop's filter: ".png,.jpg", "image/" with a star */
  const char *ok, *cancel;                         /* a confirmation's answers: "ok", "cancel" */

  /* how it looks */
  rk_text_style style;                             /* a label's */
  rk_role color;                                   /* a label's, an icon's */
  rk_role fill;                                    /* any view's background */
  rk_button_kind button;
  rk_status status;                                /* a tile's, a row's, an item's */
  uint32_t rules;                                  /* RK_RULE_TOP | RK_RULE_BOTTOM */
  rk_fit fit;                                      /* an image's */
  bool side;                                       /* a pivot's titles down the leading side */
  bool cancel_is_safe;                             /* a confirmation: cancel is the primary answer */

  /* what the app gives it */
  float progress;                                  /* a progress bar's, 0..1; a tile's bar when above 0 or busy */
  bool busy;                                       /* a progress bar with no end known; a tile with work under way */
  const float *series; int nseries;                /* a tile's sparkline */
  const char *const *options; int count;           /* choices, segments, a select, a field's suggestions; count: also a
                                                      list's or a table's rows */
  double value;                                    /* given, not bound: 0 or 1, the chosen option (-1: none), the number,
                                                      a date as yyyymmdd, a pivot's page - set when it changes */
  double min, max, step;                           /* a slider's or a stepper's (0 and 0: 0 to 100) */
  const char *input;                               /* a field's text, given, not bound */
  rk_checkmark check;                              /* a menu item's square, given */
  int lines;                                       /* a field's: more than 1 makes it a text area */
  bool secret;                                     /* a field's: a password */
  const void *data; size_t data_size;              /* an image's bytes, instead of a path */

  /* bound: the user's change is written here, then it builds again */
  bool *on;                                        /* a check, a toggle; a menu item's square */
  int *chosen;                                     /* choices, segments, a select; a pivot's page; the item a list or a
                                                      table shows; a menu item is checked, a tree's item selected, when
                                                      *chosen == .value - picking it writes .value there (a tree's
                                                      .chosen and .on_press stand for its items') */
  double *number;                                  /* a slider, a stepper */
  rk_day *day;                                     /* a date */
  char *buffer; size_t buffer_size;                /* a field's text, cut to fit */
  bool *open;                                      /* a place, a sheet, a confirmation, a split's detail, a branch; the
                                                      user's back, Escape or crumb writes false */

  /* layout */
  struct { int columns, rows; } span;              /* in RK_TILES; 0: 1 */
  float width, height;                             /* fixed; 0: natural. A column's or a section's width */
  float min_width, min_height;
  float grow;                                      /* a weight in a stack; 0: the kind's (1 for lists, splits, places) */
  float gap;                                       /* a container's; 0: the design's, RK_NO_GAP: none */
  rk_insets padding;
  rk_align align, cross;                           /* a stack's, along and across; AUTO: the kind's */
  uint32_t flags;                                  /* a column's: RK_COLUMN_NUMERIC | SORTABLE | EDITABLE */
  rk_sort sort;                                    /* a column's: the sort its rows have, shown in its head */
  bool disabled;                                   /* greyed, takes nothing; its tooltip says why */
  bool focus;                                      /* takes focus when it is made, and again when this turns true */

  /* behaviour: callbacks get .user, or the user the build was given when it is NULL */
  void *user;
  void (*on_press)(rk_view *view, void *user);     /* activated: a button, a tile, a row, an item; a confirmation's ok */
  void (*on_change)(rk_view *view, void *user);    /* the user changed its value, its text, a list's selection, a page */
  void (*on_submit)(rk_view *view, void *user);    /* Enter in a field */
  void (*on_close)(rk_view *view, void *user);     /* the user closed a place, a sheet, a split's detail; cancel */
  void (*on_select)(rk_view *view, int index, void *user);   /* a list's or a table's item shown */
  void (*menu)(void *user);                        /* declares the menu it opens: RK_ITEM, RK_SEPARATOR, RK_HEADING */
  void (*item)(int index, rk_list_item *out, void *user);   /* a list's row, while it is drawn */
  uint64_t (*item_key)(int index, void *user);     /* a list's or a table's: who an item is, so a selection follows it */
  const char *(*cell)(int row, int column, void *user);     /* a table's */
  void (*on_sort)(rk_view *table, int column, rk_sort sort, void *user);
  const char *(*on_edit)(rk_view *table, int row, int column, const char *value, void *user);   /* NULL takes it */
  void (*on_move)(rk_view *rows, int from, int to, void *user);   /* rows the user puts in order */
  void (*on_files)(rk_view *drop, const char *const *taken, int ntaken, const char *const *refused, int nrefused, void *user);
  rk_view *(*make)(void *user);                    /* RK_HOST: makes its view (a reference), once */
  void (*update)(rk_view *view, void *user);       /* RK_HOST: at every build */

  /* the work it can skip, the motion it can play */
  uint32_t version;                                /* a scope with the same non-zero version as last time is not built
                                                      again: what it holds keeps its last description, bound pointers
                                                      too; a list's or a table's: its rows are drawn again only when it
                                                      changes (0: at every build) */
  uint32_t pulse;                                  /* a new one plays its change again; a split's: its detail's next item */
  rk_ui_change change;

  /* added later, as rk_ui grows: at its end */
  int code;                                        /* a tile's sparkline, a row's tag: a domain colour, 1 to 8 */
  float wide;                                      /* a pivot's: from what width its facets show side by side (0: the
                                                      app's, below 0: never) */
  int reveal;                                      /* a split's: a new .pulse is its detail's next item (rk_split_reveal),
                                                      from the trailing side (0 or 1) or the leading side (-1); the same
                                                      .pulse, the same item: no slide */
  rk_role content;                                 /* a tile's content fill (rk_tile_set_content), RK_ROLE_CONTENT_* */
  bool content_fills;                              /* a tile grid's: its tiles without a status take their content fill */
} rk_ui;

/* A window built from a declaration is made by rk_window_create (rk_window_desc.build). Elsewhere, a declared view
   in a tree made by hand: build runs now and after anything that may change the state; user is borrowed. It holds
   views - places, pivots, panoramas and sheets go in a window's build. */
RK_API rk_view *rk_ui_view(void (*build)(void *user), void *user);
RK_API void rk_ui_update(rk_view *view);           /* the state changed where the library cannot see: build again. NULL: all */
/* What the macros call, only inside a build: open a view whose content follows until rk_ui_close (false: the content
   is not built - its version is the same, or it is not open); put a view whole. */
RK_API bool rk_ui_open(const rk_ui *ui);
RK_API void rk_ui_close(void);
RK_API void rk_ui_put(const rk_ui *ui);
/* Text formatted for a declaration, valid until the build ends: RK_TILE(rk_ui_fmt("%d", n), ...). */
RK_API const char *rk_ui_fmt(const char *format, ...);

/* The macros (C99; C++20 with the fields in rk_ui's order, and -Wno-missing-field-initializers). A view's first argument is what it says, the rest
   are fields by name: RK_TILE("12", .label = "builds today", .status = RK_STATUS_SUCCESS). One that holds views takes a
   scope after it: RK_VSTACK(.gap = RK_NO_GAP) { ... }. */
#ifdef __cplusplus
/* C++20 designated initializers: the fields in the order rk_ui declares them */
static inline const rk_ui *rk_ui_ref_(const rk_ui &ui) { return &ui; }
#define RK_UI(kind_, ...) rk_ui_ref_(rk_ui{ .size = sizeof(rk_ui), .kind = (kind_), __VA_ARGS__ })
#else
#define RK_UI(kind_, ...) (&(const rk_ui){ .size = sizeof(rk_ui), .kind = (kind_), __VA_ARGS__ })
#endif
#define RK_ID(n) .id = (uint64_t)(n) + 1               /* who it is by a number from 0: .id itself takes 0 as none */
#define RK_OPTIONS(array) .options = (array), .count = (int)(sizeof(array) / sizeof((array)[0]))   /* a static array's */
/* A scope is two loops, so a break or a continue inside it still closes it (it leaves the scope, not a loop around
   it); each scope's names are its own, so nested scopes shadow nothing. */
#if defined(__COUNTER__)
#  define RK_UI_ID_ __COUNTER__
#else
#  define RK_UI_ID_ __LINE__
#endif
#define RK_UI_CAT_(a, b) a##b
#define RK_UI_CAT(a, b) RK_UI_CAT_(a, b)
#define RK_UI_SCOPE(node) RK_UI_SCOPE_(node, RK_UI_ID_)
#define RK_UI_SCOPE_(node, id) RK_UI_SCOPE__(node, RK_UI_CAT(rk_ui_open_, id), RK_UI_CAT(rk_ui_done_, id))
#define RK_UI_SCOPE__(node, o, d) for (int o = rk_ui_open(node), d = !o; !d; d = 1, rk_ui_close()) for (; o; o = 0)

#define RK_VSTACK(...)   RK_UI_SCOPE(RK_UI(RK_UI_VSTACK, __VA_ARGS__))
#define RK_HSTACK(...)   RK_UI_SCOPE(RK_UI(RK_UI_HSTACK, __VA_ARGS__))
#define RK_TILES(...)    RK_UI_SCOPE(RK_UI(RK_UI_TILES, __VA_ARGS__))
#define RK_ROWS(...)     RK_UI_SCOPE(RK_UI(RK_UI_ROWS, __VA_ARGS__))       /* holds RK_ROW */
#define RK_SCROLL(...)   RK_UI_SCOPE(RK_UI(RK_UI_SCROLL, __VA_ARGS__))
#define RK_SPLIT(...)    RK_UI_SCOPE(RK_UI(RK_UI_SPLIT, .text = __VA_ARGS__))   /* two views: the list, then its detail */

#define RK_LABEL(...)    rk_ui_put(RK_UI(RK_UI_LABEL, .text = __VA_ARGS__))
#define RK_BUTTON(...)   rk_ui_put(RK_UI(RK_UI_BUTTON, .text = __VA_ARGS__))
#define RK_TILE(...)     rk_ui_put(RK_UI(RK_UI_TILE, .text = __VA_ARGS__))
#define RK_ROW(...)      rk_ui_put(RK_UI(RK_UI_ROW, .text = __VA_ARGS__))
#define RK_ICON(...)     rk_ui_put(RK_UI(RK_UI_ICON, .icon = __VA_ARGS__))
#define RK_PROGRESS(...) rk_ui_put(RK_UI(RK_UI_PROGRESS, __VA_ARGS__))
#define RK_IMAGE(...)    rk_ui_put(RK_UI(RK_UI_IMAGE, .text = __VA_ARGS__))
#define RK_SPACER(...)   rk_ui_put(RK_UI(RK_UI_SPACER, __VA_ARGS__))
#define RK_FIELD(...)    rk_ui_put(RK_UI(RK_UI_FIELD, .text = __VA_ARGS__))
#define RK_CHECK(...)    rk_ui_put(RK_UI(RK_UI_CHECK, .text = __VA_ARGS__))
#define RK_TOGGLE(...)   rk_ui_put(RK_UI(RK_UI_TOGGLE, .text = __VA_ARGS__))
#define RK_CHOICES(...)  rk_ui_put(RK_UI(RK_UI_CHOICES, __VA_ARGS__))
#define RK_SEGMENTS(...) rk_ui_put(RK_UI(RK_UI_SEGMENTS, __VA_ARGS__))
#define RK_SLIDER(...)   rk_ui_put(RK_UI(RK_UI_SLIDER, __VA_ARGS__))
#define RK_STEPPER(...)  rk_ui_put(RK_UI(RK_UI_STEPPER, __VA_ARGS__))
#define RK_SELECT(...)   rk_ui_put(RK_UI(RK_UI_SELECT, __VA_ARGS__))
#define RK_DATE(...)     rk_ui_put(RK_UI(RK_UI_DATE, __VA_ARGS__))
#define RK_DROP(...)     rk_ui_put(RK_UI(RK_UI_DROP, .text = __VA_ARGS__))

#define RK_LIST(...)     rk_ui_put(RK_UI(RK_UI_LIST, __VA_ARGS__))
#define RK_TABLE(...)    RK_UI_SCOPE(RK_UI(RK_UI_TABLE, __VA_ARGS__))      /* holds RK_COLUMN */
#define RK_COLUMN(...)   rk_ui_put(RK_UI(RK_UI_COLUMN, .text = __VA_ARGS__))
#define RK_TREE(...)     RK_UI_SCOPE(RK_UI(RK_UI_TREE, __VA_ARGS__))       /* holds RK_ITEM */
#define RK_ITEM(...)     RK_UI_SCOPE(RK_UI(RK_UI_ITEM, .text = __VA_ARGS__))   /* in a tree it may hold items; in a menu */
#define RK_SEPARATOR(...) rk_ui_put(RK_UI(RK_UI_SEPARATOR, __VA_ARGS__))
#define RK_HEADING(...)  rk_ui_put(RK_UI(RK_UI_HEADING, .text = __VA_ARGS__))

#define RK_PANORAMA(...) RK_UI_SCOPE(RK_UI(RK_UI_PANORAMA, __VA_ARGS__))   /* holds RK_SECTION; .text: its title */
#define RK_SECTION(...)  RK_UI_SCOPE(RK_UI(RK_UI_SECTION, .text = __VA_ARGS__))
#define RK_PIVOT(...)    RK_UI_SCOPE(RK_UI(RK_UI_PIVOT, __VA_ARGS__))      /* holds RK_PAGE */
#define RK_PAGE(...)     RK_UI_SCOPE(RK_UI(RK_UI_PAGE, .text = __VA_ARGS__))
#define RK_PLACES(...)   RK_UI_SCOPE(RK_UI(RK_UI_PLACES, __VA_ARGS__))     /* holds RK_PLACE: the open ones, in order */
#define RK_PLACE(...)    RK_UI_SCOPE(RK_UI(RK_UI_PLACE, .text = __VA_ARGS__))
#define RK_SHEET(...)    RK_UI_SCOPE(RK_UI(RK_UI_SHEET, .text = __VA_ARGS__))
#define RK_CONFIRM(...)  rk_ui_put(RK_UI(RK_UI_CONFIRM, .text = __VA_ARGS__))
#define RK_HOST(...)     rk_ui_put(RK_UI(RK_UI_HOST, __VA_ARGS__))

/* Drawing (custom views) ------------------------------------------------------------------------------------------ */

RK_API void rk_canvas_fill_rect(rk_canvas *canvas, rk_rect rect, rk_color color);
RK_API void rk_canvas_fill_round_rect(rk_canvas *canvas, rk_rect rect, float radius, rk_color color);
RK_API void rk_canvas_stroke_rect(rk_canvas *canvas, rk_rect rect, float width, rk_color color);   /* inside the rect */
RK_API void rk_canvas_fill_polygon(rk_canvas *canvas, const rk_point *points, int count, rk_color color);
RK_API void rk_canvas_polyline(rk_canvas *canvas, const rk_point *points, int count, float width, rk_color color);
RK_API void rk_canvas_icon(rk_canvas *canvas, const char *name, rk_rect rect, rk_color color);
RK_API float rk_canvas_text(rk_canvas *canvas, const char *text, rk_point origin, rk_text_style style, rk_color color);  /* one line from its top left; returns the width */
RK_API void rk_canvas_push_clip(rk_canvas *canvas, rk_rect rect);
RK_API void rk_canvas_pop_clip(rk_canvas *canvas);
RK_API rk_size rk_text_measure(const char *text, rk_text_style style, float max_width);   /* max_width 0: one line */

#ifdef __cplusplus
}
#endif

#endif /* REKTA_H */
