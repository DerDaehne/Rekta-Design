/* controller.c: controllers own views and come and go; places, panoramas and pivots contain them; sheets are
   presented over them. The motions follow motion.md: a place change turns, a facet change slides, a sheet comes
   from the top edge. */
#include "rk_internal.h"
#include "rk_tokens.h"

enum { K_PLAIN, K_PLACES, K_PANORAMA, K_PIVOT };

struct rk_controller {
  rk_object obj;
  rk_controller_class cls; void *state;
  int kind; void *impl; void (*impl_free)(void *);
  rk_view *view; char *title;
  rk_controller *parent;
  rk_window *window;
  rk_controller *sheet, *presenter;                        /* what it presents, what presented it */
  rk_view *sheet_shade, *sheet_box, *focus_before;
  rk_view *sheet_left;                                     /* its box while it leaves (borrowed): a close request ends that */
  rk_controller **embedded; int nembedded, embed_cap;      /* what it holds in its own views (rk_controller_embed) */
  bool appeared;
  bool transparent;                                        /* only holds embedded[0]: it stands for it */
  bool called;                                             /* called up and left many times an hour: it rises and leaves, it does not turn */
  void (*told)(void); void *told_user;                     /* places, a pivot, a sheet: hears what the user did */
};

static void strip_relevel(rk_controller *c);
/* What the user did, told: one hook a controller, typed by its kind (cast back to the type it was given as) */
static void tell(rk_controller *c, int index) {
  if (!c->told) return;
  if (c->kind == K_PIVOT) ((void (*)(rk_controller *, int, void *))c->told)(c, index, c->told_user);
  else ((void (*)(rk_controller *, void *))c->told)(c, c->told_user);
}
static void hear(rk_controller *c, void (*fn)(void), void *user) { c->told = fn; c->told_user = fn ? user : NULL; }
void rk_places_on_back(rk_controller *c, void (*fn)(rk_controller *places, void *user), void *user) {
  if (c && c->kind == K_PLACES) hear(c, (void (*)(void))fn, user); else rk__warn("rk_places_on_back: not places");
}
void rk_pivot_on_change(rk_controller *c, void (*fn)(rk_controller *pivot, int index, void *user), void *user) {
  if (c && c->kind == K_PIVOT) hear(c, (void (*)(void))fn, user); else rk__warn("rk_pivot_on_change: not a pivot");
}
void rk_controller_on_dismiss(rk_controller *c, void (*fn)(rk_controller *sheet, void *user), void *user) {
  if (c && c->kind == K_PLAIN) hear(c, (void (*)(void))fn, user); else rk__warn("rk_controller_on_dismiss: a sheet is a plain controller");
}
void rk__controller_set_transparent(rk_controller *c, bool t) {
  if (c->transparent == t) return;
  c->transparent = t;
  for (int i = 0; i < c->nembedded; i++) strip_relevel(c->embedded[i]);
  if (c->window && c->window->titlebar) rk__titlebar_update(c->window->titlebar);
}
bool rk__controller_presented(rk_controller *c) { return c && c->presenter; }
/* Let go of a controller held in another's views: it disappears, and its owner holds it no more. */
void rk__controller_unembed(rk_controller *child) {
  rk_controller *owner = child ? child->parent : NULL;
  if (!owner) return;
  for (int i = 0; i < owner->nembedded; i++) if (owner->embedded[i] == child) {
    memmove(owner->embedded + i, owner->embedded + i + 1, (size_t)(owner->nembedded - i - 1) * sizeof *owner->embedded);
    owner->nembedded--;
    child->parent = NULL;
    rk__controller_appear(child, false);
    child->window = NULL;
    rk_release(child);
    return;
  }
}
static rk_controller *stands_for(rk_controller *c) { return c->transparent && c->nembedded == 1 ? c->embedded[0] : NULL; }
/* What turns: a host's own view is only a box around the one it stands for, whose parts turn each by itself */
static rk_view *turning_view(rk_controller *c) { while (stands_for(c)) c = stands_for(c); return rk_controller_view(c); }
static rk_controller *holder(rk_controller *c) {           /* the parent, looking through a transparent host */
  rk_controller *up = c->parent;
  while (up && up->transparent) up = up->parent;
  return up;
}

static void controller_destroy(void *self) {
  rk_controller *c = self;
  if (c->sheet) { c->sheet->presenter = NULL; rk_release(c->sheet); }
  rk_release(c->focus_before);                             /* a sheet that never left: what had focus before it */
  for (int i = 0; i < c->nembedded; i++) { c->embedded[i]->parent = NULL; rk_release(c->embedded[i]); }   /* held by no one now */
  free(c->embedded);
  if (c->impl_free) c->impl_free(c->impl);
  if (c->view) { c->view->controller = NULL; rk_release(c->view); }
  if (c->cls.destroy) c->cls.destroy(c->state);
  free(c->title);
}
static const rk_type controller_type = { "rk_controller", controller_destroy };

rk_controller *rk_controller_create(const rk_controller_class *cls, void *state) {
  rk_controller *c = rk__new(&controller_type, sizeof *c);
  if (cls && RK__SIZED(cls, "rk_controller_create", "rk_controller_class")) memcpy(&c->cls, cls, RK_MIN((size_t)cls->size, sizeof c->cls));
  c->cls.size = sizeof c->cls;
  c->state = state;
  return c;
}

rk_controller *rk_controller_create_with_view(rk_view *view, const char *title) {
  rk_controller *c = rk_controller_create(NULL, NULL);
  c->view = view ? view : rk_view_create();                   /* takes the caller's reference */
  c->view->controller = c;
  rk__setstr(&c->title, title);
  return c;
}

void *rk_controller_state(rk_controller *c) { return c->state; }
static void pivot_title_changed(rk_controller *pivot, rk_controller *facet);
void rk_controller_set_title(rk_controller *c, const char *t) {
  rk__setstr(&c->title, t);
  if (c->parent && c->parent->kind == K_PIVOT) pivot_title_changed(c->parent, c);   /* its title in the strip, live */
  if (c->window && c->window->titlebar) rk__titlebar_update(c->window->titlebar);
}
rk_controller *rk_controller_parent(rk_controller *c) { return c->parent; }
rk_window *rk_controller_window(rk_controller *c) { return c->window; }

rk_view *rk_controller_view(rk_controller *c) {
  if (!c->view) {
    c->view = c->cls.load ? c->cls.load(c, c->state) : NULL;
    if (!c->view) c->view = rk_view_create();
    c->view->controller = c;
  }
  return c->view;
}

static rk_controller *visible_child(rk_controller *c);
static rk_controller *pivot_visible(rk_controller *c);
static int pivot_others(rk_controller *c, rk_controller ***others);   /* a wide pivot's facets beside the chosen one */

const char *rk_controller_title(rk_controller *c) { return c ? c->title : NULL; }

/* What the title bar names: the title of what shows, deepest first. */
const char *rk__controller_shown_title(rk_controller *c) {
  rk_controller *v = visible_child(c);
  if (v && v != c) { const char *t = rk__controller_shown_title(v); if (t && *t) return t; }
  return c->title;
}

void rk__controller_attach(rk_controller *c, rk_window *w) {
  c->window = w;
  rk_controller *v = visible_child(c), **others;
  if (v && v != c) rk__controller_attach(v, w);
  for (int i = 0, n = pivot_others(c, &others); i < n; i++) if (others[i] != v) rk__controller_attach(others[i], w);
  for (int i = 0; i < c->nembedded; i++) rk__controller_attach(c->embedded[i], w);
}

void rk__controller_appear(rk_controller *c, bool appear) {
  if (c->appeared == appear) return;
  c->appeared = appear;
  rk_controller *v = visible_child(c), **others;
  int nothers = pivot_others(c, &others);
  if (!appear) for (int i = 0; i < c->nembedded; i++) rk__controller_appear(c->embedded[i], false);
  if (!appear && v && v != c) rk__controller_appear(v, false);
  if (!appear) for (int i = 0; i < nothers; i++) if (others[i] != v) rk__controller_appear(others[i], false);
  if (appear && c->cls.appear) c->cls.appear(c, c->state);
  if (!appear && c->cls.disappear) c->cls.disappear(c, c->state);
  if (appear && v && v != c) rk__controller_appear(v, true);
  if (appear) for (int i = 0; i < nothers; i++) if (others[i] != v) rk__controller_appear(others[i], true);
  if (appear) for (int i = 0; i < c->nembedded; i++) rk__controller_appear(c->embedded[i], true);
}

/* A controller inside another's views, as UIKit's child view controllers: the owner holds it, gives it its window and
   tells it when it appears and goes; a sheet it presents is shown. Returns the child's view, a reference to add where
   it goes in the owner's views. */
rk_view *rk_controller_embed(rk_controller *owner, rk_controller *child) {
  if (!owner || !child || child->parent || child == owner) {
    rk__error("rk_controller_embed: %s", !owner || !child ? "NULL" : child == owner ? "a controller cannot hold itself" : "the child already has a parent");
    if (child && !child->parent && child != owner) rk_release(child);
    return NULL;
  }
  owner->embedded = rk__grow(owner->embedded, &owner->embed_cap, owner->nembedded + 1, sizeof *owner->embedded);
  owner->embedded[owner->nembedded++] = child;            /* takes the caller's reference */
  child->parent = owner;
  strip_relevel(child);
  if (owner->window) rk__controller_attach(child, owner->window);
  if (owner->appeared) rk__controller_appear(child, true);
  return rk_retain(rk_controller_view(child));
}

/* Places ---------------------------------------------------------------------------------------------------------- */

typedef struct turn { rk_view **units; int n, cap; } turn;   /* the units of a place turning */
static void turn_release(turn *t) { for (int i = 0; i < t->n; i++) rk_release(t->units[i]); t->n = 0; }

typedef struct places {
  rk_controller *self;
  rk_controller **stack; int n, cap;
  rk_view **focus_return; int fcap;                        /* where focus was on each place, for coming back to it */
  turn out;                                                /* the units of the place leaving */
  rk_controller *leaving;                                  /* owned while it turns away after back */
  bool leaving_owned;
  uint32_t timer;
  struct swap *pending;
  struct carry *carry;                                     /* a title carried into the next place */
  rk_view *lift; uint32_t lift_timer;                      /* that title, until its part starts to turn */
} places;

static void carry_end(struct carry *cr);
static void places_free(void *p) {
  places *pl = p;
  if (pl->timer) rk_app_cancel(pl->timer);
  if (pl->lift_timer) rk_app_cancel(pl->lift_timer);
  rk_release(pl->lift);
  if (pl->carry) carry_end(pl->carry);
  free(pl->pending);
  if (pl->leaving_owned) rk_release(pl->leaving);
  for (int i = 0; i < pl->fcap; i++) rk_release(pl->focus_return[i]);
  free(pl->focus_return);
  for (int i = 0; i < pl->n; i++) { pl->stack[i]->parent = NULL; rk_release(pl->stack[i]); }
  turn_release(&pl->out);
  free(pl->stack); free(pl->out.units); free(pl);
}

static void fill_layout(rk_view *v, void *st) {
  (void)st;
  rk_insets p = v->padding;
  for (int i = 0; i < v->nkids; i++) rk__set_frame(v->kids[i], (rk_rect){ p.left, p.top, RK_MAX(0.0f, v->frame.w - p.left - p.right), RK_MAX(0.0f, v->frame.h - p.top - p.bottom) });
}

/* A place shows a page of its own set in from the window's edges, as a pivot sets its facets in: space-xl at the
   sides (space-m in a compact window), space-l above and below. A panorama, a pivot or places inside set themselves. */
static void places_layout(rk_view *v, void *st) {
  (void)st;
  rk_window *w = rk__view_window(v);
  bool compact = w && (w->size.w < 760 || w->size.h < 481);
  float side = rk_metric_of(compact ? RK_SPACE_M : RK_SPACE_XL), l = rk_metric_of(RK_SPACE_L);
  for (int i = 0; i < v->nkids; i++) {
    rk_view *k = v->kids[i];
    bool page = k->controller && k->controller->kind == K_PLAIN && !stands_for(k->controller);
    rk_insets in = page ? (rk_insets){ l, side, l, side } : (rk_insets){ 0, 0, 0, 0 };
    rk__set_frame(k, (rk_rect){ in.left, in.top, RK_MAX(0.0f, v->frame.w - in.left - in.right), RK_MAX(0.0f, v->frame.h - in.top - in.bottom) });
  }
}
static const rk_class places_class = { { sizeof(rk_view_class), "rk_places", NULL, NULL, places_layout, NULL, NULL }, NULL, NULL };

static rk_controller *visible_child(rk_controller *c) {
  if (stands_for(c)) return stands_for(c);
  if (c->kind == K_PLACES) { places *p = c->impl; return p->n ? p->stack[p->n - 1] : NULL; }
  if (c->kind == K_PIVOT) return pivot_visible(c);
  return c;
}

rk_controller *rk_places(rk_controller *home) {
  rk_controller *c = rk_controller_create(NULL, NULL);
  places *p = rk__alloc(sizeof *p);
  p->self = c;
  c->kind = K_PLACES; c->impl = p; c->impl_free = places_free;
  c->view = rk__view_create(&places_class, NULL);
  c->view->controller = c;
  if (home) {
    p->stack = rk__grow(p->stack, &p->cap, 1, sizeof *p->stack);
    p->stack[p->n++] = home;                                   /* takes the caller's reference */
    home->parent = c;
    rk__view_add(c->view, rk_controller_view(home));
  }
  return c;
}

int rk_places_depth(rk_controller *c) { return c->kind == K_PLACES ? ((places *)c->impl)->n : 0; }

/* The turn: a place change (motion.md). Its units are the parts a place shows, in reading order. Each turns around
   the leading edge of the box that clips it, in a time that follows its size: a small unit turns quicker than a large
   one, as something light starts and stops sooner than something heavy. */

/* A view turns as one when it is a tile or shows something of its own (a class that draws, a fill, a rule); a plain
   layout box lets its children turn one by one, so each row, label and button keeps its heft, and so does one that
   clips: its parts turn from its edge. Parts out of the window's sight stand still. */
static bool turns_whole(rk_view *k) {
  if (rk__is_tile(k) || !k->nkids || k->rule_top || k->rule_bottom || k->fill_role || (k->fill[0] & 0xff)) return true;
  return k->cls && k->cls->pub.draw;
}

static void collect_units(rk_view *v, turn *t) {
  for (int i = 0; i < v->nkids; i++) {
    rk_view *k = v->kids[i];
    if (k->hidden || !rk__view_visible(k)) continue;
    rk_window *w = rk__view_window(k);
    rk_rect r = rk__window_rect(k);
    if (w && (r.x >= w->size.w || r.y >= w->size.h || r.x + r.w <= 0 || r.y + r.h <= 0)) continue;
    if (turns_whole(k)) {
      t->units = rk__grow(t->units, &t->cap, t->n + 1, sizeof *t->units);
      t->units[t->n++] = rk_retain(k);
    } else collect_units(k, t);
  }
}

static int unit_order(const void *a, const void *b) {
  rk_rect p = rk__window_rect(*(rk_view *const *)a), q = rk__window_rect(*(rk_view *const *)b);
  int rp = (int)lroundf(p.y / RK_TOK_TURNSTILE_ROW), rq = (int)lroundf(q.y / RK_TOK_TURNSTILE_ROW);
  if (rp != rq) return rp - rq;
  return p.x < q.x ? -1 : p.x > q.x;
}

static rk_view *clip_box(rk_view *u, rk_view *place) {
  for (rk_view *p = u->parent; p; p = p->parent) if (p->clip || p == place) return p;
  return place;
}

/* a row's perspective grows with its reach from the edge it turns about, so a wide row turns as flat as a narrow one */
static float turn_perspective(float reach) { return roundf(RK_TOK_TURNSTILE_PERSPECTIVE + RK_TOK_TURNSTILE_REACH * RK_MAX(0.0f, reach)); }

/* A unit's time against the token's grows with its area, against a tile's (heft-reference squared, 150 x 150):
   heft-tile x (area / tile)^heft-exponent, held between heft-min and heft-max: a line of text about 0.6, a tile 0.8,
   a wide tile 1.0, a table 1.4. */
static double heft(rk_rect r) {
  float k = RK_TOK_HEFT_TILE * powf(RK_MAX(1.0f, r.w * r.h) / (RK_TOK_HEFT_REFERENCE * RK_TOK_HEFT_REFERENCE), RK_TOK_HEFT_EXPONENT);
  return RK_CLAMP(k, RK_TOK_HEFT_MIN, RK_TOK_HEFT_MAX);
}

/* The turn as rekta.css has it: leaving parts swing turnstile-out-angle, gathering speed (ease-turn-out), whole for
   turn-out-whole of their time; arriving parts swing in from turnstile-in-angle, quick at first, and land with a
   trace of speed left (ease-turn-in), so the motion ends when the animation does. Heft also sets when a part starts:
   (heft - heft-min) x heft-spread x duration-stagger after the turn begins, light parts first, heavy ones later.
   Parts of one size (heft within 0.05) follow one another in reading order, half a duration-stagger apart, six steps
   at most: the size leads, the order only sorts what weighs the same. */
#define TURN_CLASSES 32                                    /* heft x 20, up to 1.4 x 20 = 28 */
static void turn_starts(turn *t, int n, rk_view *pressed, double *hs, double *at) {
  int seen[TURN_CLASSES] = { 0 };
  double step = rk_duration_of(RK_DURATION_STAGGER);
  for (int i = 0; i < n; i++) {
    hs[i] = heft(rk__window_rect(t->units[i]));
    if (t->units[i] == pressed) { at[i] = 0; continue; }
    int key = RK_CLAMP((int)lround(hs[i] * 20), 0, TURN_CLASSES - 1), k = seen[key]++;
    at[i] = (hs[i] - RK_TOK_HEFT_MIN) * RK_TOK_HEFT_SPREAD * step + RK_MIN(k, 6) * step / 2;
  }
}
static const float turn_ease_out[4] = RK_TOK_EASE_TURN_OUT, turn_ease_in[4] = RK_TOK_EASE_TURN_IN;

/* The units of a place in turning order, the pressed one last, and for each its row slot, how far that row reaches
   from its clip box's leading edge (the farther, the flatter the perspective), its heft and when it starts. */
typedef struct plan { int n; int *slots; float *reach; double *hs, *starts; } plan;
static void plan_free(plan *p) { free(p->slots); free(p->reach); free(p->hs); free(p->starts); }

static plan turn_gather(turn *t, rk_view *place, rk_view *pressed) {
  turn_release(t);
  collect_units(place, t);
  if (t->n > 1) qsort(t->units, (size_t)t->n, sizeof *t->units, unit_order);
  for (int i = 0; i < t->n; i++) if (t->units[i] == pressed) {
    memmove(t->units + i, t->units + i + 1, (size_t)(t->n - i - 1) * sizeof *t->units);
    t->units[t->n - 1] = pressed;
    break;
  }
  int slot = -1, key = INT32_MIN, n = t->n;
  size_t m = (size_t)RK_MAX(n, 1);
  plan p = { n, rk__alloc(m * sizeof(int)), rk__alloc(m * sizeof(float)), rk__alloc(m * sizeof(double)), rk__alloc(m * sizeof(double)) };
  for (int i = 0; i < n; i++) {
    rk_view *u = t->units[i];
    rk_rect r = rk__window_rect(u), cr = rk__window_rect(clip_box(u, place));
    int k = u == pressed ? INT32_MAX : (int)lroundf(r.y / RK_TOK_TURNSTILE_ROW);
    if (k != key) { slot++; key = k; p.reach[slot] = 0; }
    p.slots[i] = slot;
    p.reach[slot] = RK_MAX(p.reach[slot], r.x + r.w - cr.x);
  }
  turn_starts(t, n, pressed, p.hs, p.starts);
  return p;
}

/* where a unit turns from: the leading edge of its clip box, at its own middle, or its top when flush with the box's */
static void turn_pivot(rk_transform *t, rk_view *u, rk_view *place, float reach) {
  rk_rect r = rk__window_rect(u), cr = rk__window_rect(clip_box(u, place));
  t->origin_x = r.w > 0 ? (cr.x - r.x) / r.w : 0;
  t->origin_y = fabsf(r.y - cr.y) < RK_TOK_TURNSTILE_FLUSH ? 0 : 0.5f;
  t->perspective = turn_perspective(reach);
}

/* Leaving: each unit swings toward the viewer, then fades, light ones first, over
   duration-short by its heft; the pressed tile keeps its press and goes last, once its press has sunk in
   (duration-press), and the press gives way along its turn. Returns when the place can go: its last unit turn-overlap
   through, fading, so the next swings in without a gap. */
static double turn_out(turn *t, rk_view *place, rk_view *pressed, bool back, rk_view *lift, double *lift_at) {
  plan pl = turn_gather(t, place, pressed);
  int n = pl.n;
  double *hs = pl.hs, *starts = pl.starts;
  double out = rk_duration_of(RK_DURATION_SHORT), end = 0;
  float angle = back ? RK_TOK_TURNSTILE_OUT_ANGLE : -RK_TOK_TURNSTILE_OUT_ANGLE;
  double last = 0;                                         /* the pressed tile goes when the last other does */
  for (int i = 0; i < n; i++) if (t->units[i] != pressed) last = RK_MAX(last, starts[i]);
  for (int i = 0; i < n; i++) {
    rk_view *u = t->units[i];
    double h = hs[i], at = u == pressed ? last : starts[i], d = out * h;
    if (u == pressed) at = RK_MAX(at, rk_duration_of(RK_DURATION_PRESS) - (rk_app_now() - u->press_since));
    /* a carried title stands: at once when it is a part of its own, else when its part starts to turn */
    if (lift && u == lift) { *lift_at = 0; continue; }
    if (lift && rk__view_within(lift, u)) *lift_at = at;
    rk_transform from = u->ptransform, to = u->transform;
    turn_pivot(&to, u, place, pl.reach[pl.slots[i]]);
    to.rotate_y = angle; to.rotate_x = 0; to.scale_x = to.scale_y = 1;
    if (u != pressed) { from = u->transform; from.origin_x = to.origin_x; from.origin_y = to.origin_y; from.perspective = to.perspective; }
    float o0 = u->popacity, o1 = 0;
    rk__animate_transform(u, &from, &to, d, at, turn_ease_out);
    rk__animate(u, RK_PROP_OPACITY, &o0, &o1, 1, (1 - RK_TOK_TURN_OUT_WHOLE) * d, at + RK_TOK_TURN_OUT_WHOLE * d, rk__ease_base);
    u->pressed = 0;
    end = RK_MAX(end, at + RK_TOK_TURN_OVERLAP * d);
  }
  plan_free(&pl);
  return end;
}

/* The place is gone: its units stand as they were, for when it comes back. */
static void turn_reset(turn *t) {
  for (int i = 0; i < t->n; i++) {
    rk_view *u = t->units[i];
    rk__anim_cancel(u, RK_PROP_TRANSFORM); rk__anim_cancel(u, RK_PROP_OPACITY);
    u->ptransform = u->transform; u->popacity = u->opacity;
  }
  turn_release(t);
}

/* The carried title (motion.md): a view marked rk_view_set_carry in the part that opens a place is its title. It does
   not turn away with its part: when the part starts to turn, a picture of it stands where it was (the view itself
   goes transparent) while the rest of the place turns away. Then it travels over duration-moderate on
   ease-pivot-glide to the new place's title (its first RK_TEXT_TITLE label) and lands on it: the new title's picture
   grows from the old one's place and size to its own, under the old picture, which fades over the first half, so the
   same words never change. The new place's parts arrive from the middle of the travel on; the part that holds a title
   carried back lands with it. Back runs it the other way, from the place's title into the part that opened it. The
   pictures stand in the window's carries, above the content. */
typedef struct carry {
  places *pl;
  rk_view *layer, *from, *to;                              /* to: NULL while the title stands */
  rk_bitmap *a, *b; rk_rect ra, rb;
  bool flown, held;
  bool over, ending; int calls;                            /* ended; callbacks still to come: freed after the last */
} carry;

static const float ease_glide[4] = RK_TOK_EASE_PIVOT_GLIDE, ease_linear[4] = { 0, 0, 1, 1 };

static void carry_picture(rk_canvas *c, rk_bitmap *b, float x, float y, float s, float alpha) {
  float k = c->scale, w = b->w * s, h = b->h * s, x0 = c->ox + x * k, y0 = c->oy + y * k;
  float q[8] = { x0, y0, x0 + w, y0, x0 + w, y0 + h, x0, y0 + h };
  rk__composite(c->target, rk__canvas_clip(c), b, q, alpha * c->alpha);
}

static void carry_draw(rk_view *v, rk_canvas *c, void *st) {
  carry *cr = st;
  if (!cr->a) return;
  if (!cr->b) { carry_picture(c, cr->a, cr->ra.x, cr->ra.y, 1, 1); return; }   /* standing */
  float t = RK_CLAMP(v->pvalue, 0.0f, 1.0f), e = rk__ease(ease_glide, t), k0 = cr->rb.h > 0 ? cr->ra.h / cr->rb.h : 1;
  float s = k0 + (1 - k0) * e, x = cr->ra.x + (cr->rb.x - cr->ra.x) * e, y = cr->ra.y + (cr->rb.y - cr->ra.y) * e;
  carry_picture(c, cr->b, x, y, s, 1);
  if (t < 0.5f) carry_picture(c, cr->a, x, y, s / k0, 1 - t / 0.5f);
}
static const rk_class carry_class = { { sizeof(rk_view_class), "rk_carry", carry_draw, NULL, NULL, NULL, NULL }, NULL, NULL };

static void carry_end(carry *cr) {
  if (cr->over) return;
  cr->over = cr->ending = true;
  if (cr->pl->carry == cr) cr->pl->carry = NULL;
  for (int i = 0; i < 2; i++) {
    rk_view *v = i ? cr->to : cr->from;
    if (!v) continue;
    v->popacity = v->opacity; rk__view_dirty(v);
    rk_release(v);
  }
  rk__anim_cancel(cr->layer, RK_PROP_VALUE);
  rk__view_detach(cr->layer);
  rk__bitmap_free(cr->a); rk__bitmap_free(cr->b);
  cr->ending = false;
  if (!cr->calls) free(cr);
}
/* a callback has come: true when the carry has ended meanwhile (and is freed after the last one) */
static bool carry_called(carry *cr) {
  cr->calls--;
  if (!cr->over) return false;
  if (!cr->ending && !cr->calls) free(cr);
  return true;
}

/* the title leaves its part: its picture stands where it was */
static void carry_lift(places *pl, rk_view *from) {
  rk_window *w = rk__view_window(from);
  if (!w || !w->carries || !rk__view_visible(from)) return;
  carry *cr = rk__alloc(sizeof *cr);
  cr->pl = pl; cr->from = rk_retain(from); cr->ra = rk__window_rect(from); cr->a = rk__snapshot(from, true);
  cr->layer = rk__view_create(&carry_class, cr); cr->layer->passthrough = true;
  rk__view_add(w->carries, cr->layer); rk_release(cr->layer);
  rk__set_frame(cr->layer, (rk_rect){ 0, 0, w->size.w, w->size.h });
  from->popacity = 0; rk__view_dirty(from); rk__view_dirty(cr->layer);
  pl->carry = cr;
  if (!cr->a) carry_end(cr);
}
static void carry_lift_now(void *user) {
  places *pl = user;
  pl->lift_timer = 0;
  if (pl->lift) carry_lift(pl, pl->lift);
  rk_release(pl->lift); pl->lift = NULL;
}

/* it has arrived; it is the place's own once the part that holds it has landed too */
static void carry_flown(rk_view *v, void *user) { (void)v; carry *cr = user; if (carry_called(cr)) return; cr->flown = true; if (!cr->held) carry_end(cr); }
static void carry_landed(rk_view *v, void *user) { (void)v; carry *cr = user; if (carry_called(cr)) return; cr->held = false; if (cr->flown) carry_end(cr); }

static bool carry_fly(carry *cr, double d) {
  cr->rb = rk__window_rect(cr->to); cr->b = rk__snapshot(cr->to, true);
  if (!cr->b) { carry_end(cr); return false; }
  cr->to->popacity = 0; rk__view_dirty(cr->to);
  float a = 0, b = 1;
  cr->calls++;
  rk__animate_cb(cr->layer, RK_PROP_VALUE, &a, &b, 1, d, 0, ease_linear, carry_flown, cr);
  return true;
}

static const float rise_ease[4] = RK_TOK_EASE_LANDING;
static bool is_strip(rk_view *v);

/* the first title of a place, or else its first pivot's strip */
static rk_view *find_mark(rk_view *v) {
  if (!v || v->hidden) return NULL;
  if (rk__is_title(v) || is_strip(v)) return v;
  for (int i = 0; i < v->nkids; i++) { rk_view *f = find_mark(v->kids[i]); if (f) return f; }
  return NULL;
}

/* What a change with a place called up on either side is (motion.md): neither place turns. page: both are called up,
   the change goes sideways. */
typedef struct change { bool called, page; } change;
static change change_of(rk_controller *from, rk_controller *to) {
  bool a = from && from->called, b = to && to->called;
  return (change){ a || b, a && b };
}
static double beat(void) { return rk__reduced() ? 0 : RK_TOK_DURATION_GREET; }

/* A place called up leaves: every part at once, over duration-quick on ease-out, fading out and going nudge-distance
   down; as a page of such a place, arrive-distance towards the leading edge, back the other way. The place it was called
   from gives way where it stands, by the fade alone. Each goes from what shows. The pressed part sinks first and goes a
   beat after the rest. Returns when all have gone. */
static double leave_out(turn *t, rk_view *place, rk_view *pressed, bool back, bool page, bool own) {
  turn_release(t);
  collect_units(place, t);
  float seen = 0, dx = page ? (back ? 1 : -1) * RK_TOK_ARRIVE_DISTANCE : 0, dy = own && !page ? RK_TOK_NUDGE_DISTANCE : 0;
  for (int i = 0; i < t->n; i++) seen = RK_MAX(seen, t->units[i]->popacity);
  double quick = rk__reduced() ? 0 : RK_TOK_DURATION_QUICK, d = RK_MAX(quick * seen, rk_duration_of(RK_DURATION_PRESS)), end = 0;
  for (int i = 0; i < t->n; i++) {
    rk_view *u = t->units[i];
    double at = u == pressed ? RK_MAX(beat(), rk_duration_of(RK_DURATION_PRESS) - (rk_app_now() - u->press_since)) : 0;
    rk_transform from = u->ptransform, to = u->transform;
    to.translate_x = from.translate_x + dx; to.translate_y = from.translate_y + dy;
    float o0 = u->popacity, o1 = 0;
    rk__animate_transform(u, &from, &to, d, at, rk__ease_out);
    rk__animate(u, RK_PROP_OPACITY, &o0, &o1, 1, d, at, rk__ease_out);
    u->pressed = 0;
    end = RK_MAX(end, at + d);
  }
  return end;
}

/* Which section each part of a place is in, counted in the order of the views: 0 before the first. A section is a
   panorama's, or what follows a heading (RK_TEXT_GROUP). */
static void sections_of(rk_view *v, turn *t, int *of, int *n) {
  for (int i = 0; i < v->nkids; i++) {
    rk_view *k = v->kids[i];
    if (k->hidden) continue;
    if (rk__is_group(k) || (k->nkids && k->kids[0]->section)) (*n)++;   /* a panorama's section goes whole, in its box */
    int at = 0;
    while (at < t->n && t->units[at] != k) at++;
    if (at < t->n) of[at] = *n;
    else if (!turns_whole(k)) sections_of(k, t, of, n);
  }
}

/* The wave each part comes with: the title with the first section, then section by section, the fourth with all that
   follow; a strip that is not the title and a text field outside the sections with the third, but in a stacked place,
   where the field stands above the content, the field with the title. Tiles or a list before the first heading are a section of their
   own. */
static int *waves_of(turn *t, rk_view *place) {
  int n = 0, *of = rk__alloc((size_t)RK_MAX(t->n, 1) * sizeof(int));
  sections_of(place, t, of, &n);
  rk_view *mark = find_mark(place);
  rk_window *w = rk__view_window(place);
  bool stacked = w && (w->size.w < 760 || w->size.h < 481);
  bool *used = rk__alloc((size_t)(n + 1) * sizeof(bool)), early = false;
  for (int i = 0; i < t->n; i++) {
    rk_view *u = t->units[i];
    bool head = mark && rk__view_within(mark, u);
    if (head) of[i] = 0;                                   /* wherever it lies among the views */
    used[of[i]] = true;
    if (!of[i] && !head && !is_strip(u)) early = early || rk__is_tile(u) || u->nkids;
  }
  for (int i = 0; i < t->n; i++) {
    int rank = early ? 0 : -1;
    for (int k = 1; k <= of[i]; k++) rank += used[k];
    bool strip = is_strip(t->units[i]) && t->units[i] != mark, field = t->units[i]->access == RK_ACCESS_TEXT_FIELD;
    of[i] = !of[i] && (strip || (field && !stacked)) ? 2 : RK_CLAMP(rank, 0, 3);
  }
  free(used);
  return of;
}

/* A place called up comes: each part travels arrive-distance over duration-long on ease-landing, from below, or from
   the side as a page of such a place, and is whole after duration-short, in waves duration-greet apart (waves_of). The
   place it was called from comes back where it stood, by the fade alone. */
static void rise_in(rk_view *place, bool back, bool page, bool own) {
  turn t = { 0 };
  rk__layout_pending();
  collect_units(place, &t);
  int *wave = waves_of(&t, place);
  double fade = rk_duration_of(RK_DURATION_SHORT), d = own ? rk_duration_of(RK_DURATION_LONG) : fade;
  float dx = page ? (back ? -1 : 1) * RK_TOK_ARRIVE_DISTANCE : 0, dy = own && !page ? RK_TOK_ARRIVE_DISTANCE : 0;
  for (int i = 0; i < t.n; i++) {
    rk_view *u = t.units[i];
    rk_transform from = u->transform, to = u->transform;
    from.translate_x += dx; from.translate_y += dy;
    float o0 = 0, o1 = u->opacity;
    double at = own ? wave[i] * beat() : 0;
    rk__animate_transform(u, &from, &to, d, at, rise_ease);
    rk__animate(u, RK_PROP_OPACITY, &o0, &o1, 1, fade, at, rise_ease);
  }
  free(wave);
  turn_release(&t);
  free(t.units);
}

/* Arriving: each unit swings in from the other side, fading in over turn-in-whole, light ones first, over
   duration-moderate by its heft. The place assembles itself; nothing builds in after it. Back runs it the other
   way round. A carried title travels in, the rest from the middle of its travel on, the part that holds the title at
   once so as to land with it. */
static void turn_in(rk_view *place, bool back, carry *cr) {
  turn t = { 0 };
  rk__layout_pending();
  plan pl = turn_gather(&t, place, NULL);
  int n = pl.n;
  double in = rk_duration_of(RK_DURATION_MODERATE);
  rk_view *host = NULL;
  if (cr) {
    for (int i = 0; i < n; i++) if (t.units[i] != cr->to && rk__view_within(cr->to, t.units[i])) host = t.units[i];
    cr->held = host != NULL;
    if (!carry_fly(cr, in)) { cr = NULL; host = NULL; }
  }
  for (int i = 0; i < n; i++) {
    rk_view *u = t.units[i];
    if (cr && u == cr->to) continue;                       /* it stands, transparent, while its picture travels */
    double d = in * pl.hs[i], at = !cr ? pl.starts[i] : u == host ? RK_MAX(0.0, in - d) : pl.starts[i] + in / 2;
    rk_transform from = u->transform, to = u->transform;
    turn_pivot(&from, u, place, pl.reach[pl.slots[i]]);
    to.origin_x = from.origin_x; to.origin_y = from.origin_y; to.perspective = from.perspective;
    from.rotate_y = back ? -RK_TOK_TURNSTILE_IN_ANGLE : RK_TOK_TURNSTILE_IN_ANGLE;
    float o0 = 0, o1 = u->opacity;
    if (u == host) { cr->calls++; rk__animate_transform_cb(u, &from, &to, d, at, turn_ease_in, carry_landed, cr); }
    else rk__animate_transform(u, &from, &to, d, at, turn_ease_in);
    rk__animate(u, RK_PROP_OPACITY, &o0, &o1, 1, RK_TOK_TURN_IN_WHOLE * d, at, rk__ease_base);
  }
  plan_free(&pl);
  turn_release(&t);
  free(t.units);
}

/* The two halves of a change between places: the turn, or with a place called up what that one does. */
static double place_out(turn *t, rk_controller *old, rk_controller *to, rk_view *pressed, bool back, rk_view *lift, double *lift_at) {
  change ch = change_of(old, to);
  return ch.called ? leave_out(t, turning_view(old), pressed, back, ch.page, old->called) : turn_out(t, turning_view(old), pressed, back, lift, lift_at);
}
static void place_in(change ch, rk_controller *to, bool back, carry *cr) {
  if (ch.called) rise_in(turning_view(to), back, ch.page, to->called);
  else turn_in(turning_view(to), back, cr);
}

/* The turn for what is not a controller: the panes of a split, which turn as places do. */
struct turn *rk__turn_new(void) { return rk__alloc(sizeof(turn)); }
void rk__turn_free(struct turn *t) { if (t) { turn_reset(t); free(t->units); free(t); } }
double rk__turn_away(struct turn *t, rk_view *place, bool back) { return turn_out(t, place, NULL, back, NULL, NULL); }
void rk__turn_settle(struct turn *t) { turn_reset(t); }
void rk__turn_arrive(rk_view *place, bool back) { turn_in(place, back, NULL); }

/* the first view in v marked to carry, or the first place title */
static rk_view *find_view(rk_view *v, bool title) {
  if (!v || v->hidden) return NULL;
  if (title ? rk__is_title(v) : v->carry) return v;
  for (int i = 0; i < v->nkids; i++) { rk_view *f = find_view(v->kids[i], title); if (f) return f; }
  return NULL;
}

void rk_controller_set_called(rk_controller *c, bool called) { if (c) c->called = called; }

typedef struct swap { rk_controller *places, *to; bool back; change change; } swap;

/* The leaving place is gone: the next one turns in. */
static void swap_now(void *user) {
  swap *s = user;
  rk_controller *c = s->places;
  places *pl = c->impl;
  pl->timer = 0; pl->pending = NULL;
  rk_controller *old = pl->leaving;
  bool owned = pl->leaving_owned;
  pl->leaving = NULL; pl->leaving_owned = false;
  turn_reset(&pl->out);
  if (pl->lift_timer) { rk_app_cancel(pl->lift_timer); pl->lift_timer = 0; rk_release(pl->lift); pl->lift = NULL; }   /* not lifted yet: no travel */
  if (old) { rk__view_detach(rk_controller_view(old)); rk__controller_appear(old, false); }
  rk_view *nv = rk_controller_view(s->to);
  nv->ptransform = nv->transform; nv->popacity = nv->opacity;
  rk__view_add(c->view, nv);
  rk__controller_attach(s->to, c->window);
  int at = pl->n - 1;
  rk_view *opener = s->back && at >= 0 && at < pl->fcap ? pl->focus_return[at] : NULL;
  carry *cr = pl->carry;
  if (cr) {                                                /* where the standing title lands */
    rk__layout_pending();
    rk_view *to = s->back ? find_view(opener, false) : find_view(turning_view(s->to), true);
    if (to && rk__view_visible(to) && rk_duration_of(RK_DURATION_MODERATE) > 0) cr->to = rk_retain(to); else { carry_end(cr); cr = NULL; }
  }
  place_in(s->change, s->to, s->back, cr);
  if (c->appeared) rk__controller_appear(s->to, true);
  rk_window *w = c->window;
  if (w) {
    rk_view *f = opener;
    if (f && rk__view_window(f) == w) rk_window_focus(w, f); else rk_window_focus(w, NULL);
    if (w->titlebar) rk__titlebar_update(w->titlebar);
  }
  if (owned) rk_release(old);
  free(s);
}

static void start_turn(rk_controller *c, rk_controller *old, bool owned, rk_controller *to, bool back, rk_view *pressed) {
  places *pl = c->impl;
  if (pl->pending) { rk_app_cancel(pl->timer); swap_now(pl->pending); }   /* a turn still running finishes at once */
  if (pl->carry) carry_end(pl->carry);
  pl->leaving = old; pl->leaving_owned = owned;
  swap *s = rk__alloc(sizeof *s);
  s->places = c; s->to = to; s->back = back; s->change = change_of(old, to);
  /* a title to carry: forward the opened part's into the new place's title, back the place's into the part that
     opened it; only when both are there (with a place called up, leave_out lifts none) */
  rk_view *lift = NULL;
  if (old && old->view && rk_duration_of(RK_DURATION_MODERATE) > 0) {
    int at = pl->n - 1;
    rk_view *opener = back && at >= 0 && at < pl->fcap ? pl->focus_return[at] : NULL;
    lift = back ? find_view(turning_view(old), true) : find_view(pressed, false);
    if (lift && !(back ? find_view(opener, false) : find_view(turning_view(to), true))) lift = NULL;
  }
  double lift_at = -1;
  double wait = old && old->view && rk__view_visible(old->view) ? place_out(&pl->out, old, to, pressed, back, lift, &lift_at) : 0;
  if (lift_at == 0) carry_lift(pl, lift);
  else if (lift_at > 0) { pl->lift = rk_retain(lift); pl->lift_timer = rk_app_after(lift_at, carry_lift_now, pl); }
  if (wait <= 0) { swap_now(s); return; }
  pl->pending = s;
  pl->timer = rk_app_after(wait, swap_now, s);
}

void rk_places_go(rk_controller *c, rk_controller *place) {
  if (c->kind != K_PLACES || !place) { rk_release(place); return; }
  places *pl = c->impl;
  rk_controller *old = pl->n ? pl->stack[pl->n - 1] : NULL;
  if (old == place) { rk_release(place); return; }
  rk_window *w = c->window;
  if (pl->n - 1 >= 0 && pl->n - 1 < 64) {                  /* back will put focus here again */
    pl->focus_return = rk__grow(pl->focus_return, &pl->fcap, pl->n, sizeof *pl->focus_return);
    rk_release(pl->focus_return[pl->n - 1]);
    pl->focus_return[pl->n - 1] = w && w->focus ? rk_retain(w->focus) : NULL;
  }
  pl->stack = rk__grow(pl->stack, &pl->cap, pl->n + 1, sizeof *pl->stack);
  pl->stack[pl->n++] = place;                                  /* takes the caller's reference */
  place->parent = c;
  start_turn(c, old, false, place, false, w ? w->activated : NULL);
}

void rk_places_back(rk_controller *c) {
  if (c->kind != K_PLACES) return;
  places *pl = c->impl;
  if (pl->n <= 1) return;
  rk_controller *old = pl->stack[--pl->n];               /* the reference moves to the turn */
  start_turn(c, old, true, pl->stack[pl->n - 1], true, NULL);
}

/* The strip: a pivot's or a panorama's titles. The active one is large; the others are scaled to 0.6 of it and
   change size over pivot-size. The strip glides by the active title's place in the order, so the title before it
   stays whole and in reach. */

typedef struct strip {
  char **titles; int n, active;
  bool nav, side, level_set;                                /* side: a pivot's titles as a list down the leading side */
  bool want_side;                                          /* asked for down the side; a narrow window keeps them on top */
  rk_glide *in;                                            /* down the side: each title's step in, 1 for the place in sight */
  rk_controller *pivot;                                    /* a pivot's strip: the nav level when nothing holds the pivot */
  rk_glide *scale;                                         /* each title's size, 1 active, INACTIVE otherwise */
  rk_glide glide;                                          /* how far the strip has slid */
  void (*select)(void *owner, int index); void *owner;
} strip;

#define INACTIVE 0.6f

static rk_textfmt strip_fmt(rk_view *v, strip *s) {
  return rk__textfmt(s->nav && !s->side ? RK_TEXT_NAV : RK_TEXT_PIVOT, rk__host_width(v));
}
static float strip_rest(strip *s, int i) { return i == s->active || s->side ? 1 : INACTIVE; }

/* Sizes and the slide glide: a change of section while one is under way carries on from its speed. */
static float strip_scale(strip *s, int i, double now) { return s->scale ? rk__glide_at(&s->scale[i], now, NULL, NULL) : (i == s->active ? 1 : INACTIVE); }
static float strip_glide(strip *s, double now) { return rk__glide_at(&s->glide, now, NULL, NULL); }

static bool strip_moving(strip *s, double now) {
  if (rk__glide_moving(&s->glide, now)) return true;
  for (int i = 0; s->scale && i < s->n; i++) if (rk__glide_moving(&s->scale[i], now) || rk__glide_moving(&s->in[i], now)) return true;
  return false;
}

static float strip_pad(strip *s) { return s->nav ? rk_metric_of(RK_SPACE_XL) : 0; }

/* where each title starts at its final size, and the glide that keeps the title before the active one whole */
static float strip_target(rk_view *v, strip *s) {
  rk_textfmt f = strip_fmt(v, s);
  float gap = rk_metric_of(RK_SPACE_L), x = strip_pad(s), prev = 0, total;
  for (int i = 0; i < s->n; i++) {
    if (i == s->active - 1) prev = x - strip_pad(s);
    x += rk__text_width(s->titles[i], -1, &f) * (i == s->active ? 1 : INACTIVE) + gap;
  }
  total = x - gap + strip_pad(s);
  float over = RK_MAX(0.0f, total - v->frame.w);
  return s->active > 0 ? RK_CLAMP(prev, 0.0f, over) : 0;
}

static void strip_level(strip *s);

/* Down the side: one title a line from the top, flush with the facets, all at one size. The one in sight steps in
   by space-m and darkens over pivot-size; the one before steps back: the motion says which was picked. */
static float side_line(rk_textfmt *f, float k) { return f->size * k * f->line + rk_metric_of(RK_SPACE_XS); }

static rk_size side_measure(rk_view *v, strip *s) {
  rk_textfmt f = strip_fmt(v, s);
  float w = 0, h = 0;
  for (int i = 0; i < s->n; i++) { w = RK_MAX(w, rk__text_width(s->titles[i], -1, &f)); h += side_line(&f, 1); }
  return (rk_size){ strip_pad(s) + rk_metric_of(RK_SPACE_M) + w + rk_metric_of(RK_SPACE_XL), h };
}

static void side_draw(rk_view *v, rk_canvas *c, strip *s, double now) {
  rk_textfmt f = strip_fmt(v, s);
  float y = 0, step = rk_metric_of(RK_SPACE_M);
  for (int i = 0; i < s->n; i++) {
    float in = rk__glide_at(&s->in[i], now, NULL, NULL);
    rk__text_draw(c, s->titles[i], -1, strip_pad(s) + in * step, y, &f, rk__mix(rk_color_of(RK_ROLE_TEXT_MEDIUM), rk_color_of(RK_ROLE_TEXT), in));
    y += side_line(&f, 1);
  }
}

static int side_hit(rk_view *v, strip *s, float py) {
  rk_textfmt f = strip_fmt(v, s);
  float y = 0;
  for (int i = 0; i < s->n; i++) { float h = side_line(&f, 1); if (py >= y && py < y + h) return i; y += h; }
  return -1;
}

static rk_size strip_measure(rk_view *v, rk_size avail, void *st) {
  strip *s = st;
  strip_level(s);
  if (s->side) return side_measure(v, s);
  rk_textfmt f = strip_fmt(v, s);
  return (rk_size){ isfinite(avail.w) ? avail.w : 600, RK_MAX(rk_metric_of(RK_TOUCH_TARGET), f.size * f.line) };
}

static void strip_draw(rk_view *v, rk_canvas *c, void *st) {
  strip *s = st;
  double now = rk_app_now();
  if (s->side) {
    side_draw(v, c, s, now);
    if (strip_moving(s, now)) { rk__view_dirty(v); rk__app_request_frame(); }
    return;
  }
  rk_textfmt f = strip_fmt(v, s);
  float gap = rk_metric_of(RK_SPACE_L), x = strip_pad(s) - strip_glide(s, now), H = v->pframe.h;
  float base = H - (f.size * f.line - rk__text_ascent(&f));      /* every title scales about the active one's baseline */
  rk_canvas_push_clip(c, (rk_rect){ 0, 0, v->pframe.w, H + 8 });
  for (int i = 0; i < s->n; i++) {
    float k = strip_scale(s, i, now);
    rk_textfmt g = f; g.size = f.size * k;
    rk__text_draw(c, s->titles[i], -1, x, base - rk__text_ascent(&g), &g, rk_color_of(i == s->active ? RK_ROLE_TEXT : RK_ROLE_TEXT_MEDIUM));
    x += rk__text_width(s->titles[i], -1, &f) * k + gap;
  }
  rk_canvas_pop_clip(c);
  if (strip_moving(s, now)) { rk__view_dirty(v); rk__app_request_frame(); }
}

static bool pivot_tab(rk_controller *pivot);
static bool strip_event(rk_view *v, const rk_event *e, void *st) {
  strip *s = st;
  if (e->type == RK_EVENT_KEY_DOWN && e->key == RK_KEY_TAB && !(e->mods & RK_MOD_SHIFT) && s->pivot && pivot_tab(s->pivot)) return true;
  if (e->type == RK_EVENT_POINTER_UP && e->button == 0 && s->side) {
    int i = side_hit(v, s, e->position.y);
    if (i >= 0 && s->select) s->select(s->owner, i);
    return true;
  }
  if (e->type == RK_EVENT_POINTER_UP && e->button == 0) {
    double now = rk_app_now();
    rk_textfmt f = strip_fmt(v, s);
    float gap = rk_metric_of(RK_SPACE_L), x = strip_pad(s) - strip_glide(s, now);
    for (int i = 0; i < s->n; i++) {
      float w = rk__text_width(s->titles[i], -1, &f) * strip_scale(s, i, now);
      if (e->position.x >= x - gap / 2 && e->position.x < x + w + gap / 2) { if (s->select) s->select(s->owner, i); return true; }
      x += w + gap;
    }
    return true;
  }
  if (e->type == RK_EVENT_KEY_DOWN && (e->key == RK_KEY_HOME || e->key == RK_KEY_END) && !e->mods && s->n) {
    if (s->select) s->select(s->owner, e->key == RK_KEY_HOME ? 0 : s->n - 1);
    return true;
  }
  uint32_t back = s->side ? RK_KEY_UP : RK_KEY_LEFT, on = s->side ? RK_KEY_DOWN : RK_KEY_RIGHT;
  if (e->type == RK_EVENT_KEY_DOWN && (e->key == back || e->key == on) && s->n) {
    int i = (s->active + (e->key == on ? 1 : -1) + s->n) % s->n;
    if (s->select) s->select(s->owner, i);
    return true;
  }
  return false;
}

static void strip_destroy(void *st) {
  strip *s = st;
  for (int i = 0; i < s->n; i++) free(s->titles[i]);
  free(s->titles); free(s->scale); free(s->in); free(s);
}

static const rk_class strip_class = { { sizeof(rk_view_class), "rk_strip", strip_draw, strip_measure, NULL, strip_event, strip_destroy }, NULL, NULL };
static bool is_strip(rk_view *v) { return v->cls == &strip_class; }

static rk_view *strip_create(bool nav, void (*select)(void *, int), void *owner) {
  strip *s = rk__alloc(sizeof *s);
  s->nav = nav; s->select = select; s->owner = owner;
  rk_view *v = rk__view_create(&strip_class, s);
  v->focusable = true;
  v->access = RK_ACCESS_TAB_LIST;
  return v;
}

static void strip_insert(rk_view *v, int index, const char *title) {
  strip *s = v->state;
  index = RK_CLAMP(index, 0, s->n);
  int cap = s->n;                                          /* the three grow together */
  s->titles = rk__grow(s->titles, &cap, s->n + 1, sizeof *s->titles); cap = s->n;
  s->scale = rk__grow(s->scale, &cap, s->n + 1, sizeof *s->scale); cap = s->n;
  s->in = rk__grow(s->in, &cap, s->n + 1, sizeof *s->in);
  int after = s->n - index;
  memmove(s->titles + index + 1, s->titles + index, (size_t)after * sizeof *s->titles);
  memmove(s->scale + index + 1, s->scale + index, (size_t)after * sizeof *s->scale);
  memmove(s->in + index + 1, s->in + index, (size_t)after * sizeof *s->in);
  s->n++;
  if (s->n > 1 && index <= s->active) s->active++;         /* the title in sight stays in sight */
  s->titles[index] = rk__strdup(title ? title : "");
  rk__glide_set(&s->scale[index], strip_rest(s, index));
  rk__glide_set(&s->in[index], index == s->active);
  rk__view_relayout_up(v);
}

static void strip_remove(rk_view *v, int index) {
  strip *s = v->state;
  if (index < 0 || index >= s->n) return;
  free(s->titles[index]);
  int after = s->n - index - 1;
  memmove(s->titles + index, s->titles + index + 1, (size_t)after * sizeof *s->titles);
  memmove(s->scale + index, s->scale + index + 1, (size_t)after * sizeof *s->scale);
  memmove(s->in + index, s->in + index + 1, (size_t)after * sizeof *s->in);
  s->n--;
  if (s->active > index || s->active >= s->n) s->active = RK_MAX(0, s->active - 1);
  for (int i = 0; i < s->n; i++) { rk__glide_set(&s->scale[i], strip_rest(s, i)); rk__glide_set(&s->in[i], i == s->active); }
  rk__view_relayout_up(v);
}

static void strip_set_title(rk_view *v, int index, const char *title) {
  strip *s = v->state;
  if (index < 0 || index >= s->n) return;
  rk__setstr(&s->titles[index], title ? title : "");
  rk__view_relayout_up(v);
}

static void strip_activate(rk_view *v, int index) {
  strip *s = v->state;
  if (index == s->active || index < 0 || index >= s->n) return;
  double now = rk_app_now();
  s->active = index;
  for (int i = 0; i < s->n; i++) {
    rk__glide_to(&s->scale[i], now, strip_rest(s, i), rk_duration_of(RK_DURATION_PIVOT_SIZE));
    rk__glide_to(&s->in[i], now, i == index, rk_duration_of(RK_DURATION_PIVOT_SIZE));
  }
  if (!s->side) rk__glide_to(&s->glide, now, strip_target(v, s), rk_duration_of(RK_DURATION_PIVOT_GLIDE));
  rk__view_dirty(v);
  rk__app_request_frame();
}

/* Panorama -------------------------------------------------------------------------------------------------------- */

typedef struct section { char *title; rk_view *view, *box; float width, x, max; } section;
typedef struct panorama {
  rk_controller *self; section *secs; int n, cap; rk_view *strip, *track; float max_scroll;
  float gap;                                                   /* between the sections (pano_gap) */
  int latch; double latch_at;                                  /* what the current wheel gesture moves */
  float boost;                                                 /* wheel acceleration */
} panorama;

static float section_width(section *s) {
  if (s->width > 0) return s->width;
  return 3 * rk_metric_of(RK_TILE_UNIT) + 2 * rk_metric_of(RK_SPACE_S) + 2 * rk_metric_of(RK_SPACE_XL);
}

/* A section's box clips it and scrolls it up and down when it is taller than the panorama. */
static void secbox_draw(rk_view *v, rk_canvas *c, void *st) {
  (void)c; (void)st;
  if (v->nkids) v->kids[0]->ptransform.translate_y = -v->pvalue;
}
static const rk_class secbox_class = { { sizeof(rk_view_class), "rk_section", secbox_draw, NULL, NULL, NULL, NULL }, NULL, NULL };

/* Where section j starts with a gap of g, the first one at 0. */
static float pano_start(panorama *p, int j, float g) {
  float x = 0;
  for (int i = 0; i < j; i++) x += section_width(&p->secs[i]) + g;
  return x;
}
/* the window's edge, `edge` past the first section's start, lies inside a section, space-xl from either of its ends */
static bool pano_inside(panorama *p, float edge, float g) {
  float xl = rk_metric_of(RK_SPACE_XL);
  for (int i = 0; i < p->n; i++) {
    float x = pano_start(p, i, g);
    if (x + xl <= edge + 0.5f && edge - 0.5f <= x + section_width(&p->secs[i]) - xl) return true;
  }
  return false;
}
static bool pano_fits(panorama *p, float edge, float g) { return pano_start(p, p->n, g) - g <= edge + 1; }
/* A panorama that reaches past its window never ends flush on a section edge, so something always says there is more
   (layout.md): the sections keep their size and the gap between them (space-xl) changes by as little as it takes,
   never below space-m, until the edge falls inside a section, space-xl from either of its ends; a last section cut by
   less than that fits instead, when a smaller gap lets it. When everything fits, the gap stays. */
static float pano_gap(panorama *p, float W) {
  float xl = rk_metric_of(RK_SPACE_XL), least = rk_metric_of(RK_SPACE_M), edge = W - xl, best = xl;
  if (p->n < 2 || pano_fits(p, edge, xl) || pano_inside(p, edge, xl)) return xl;
  float change = INFINITY, all = pano_start(p, p->n, 0);
  for (int j = 0; j <= p->n; j++) {
    float before = pano_start(p, j, 0);
    float ways[2] = { j == 0 ? floorf((edge - all) / (float)(p->n - 1))           /* everything fits */
                      : j < p->n ? floorf((edge - xl - before) / (float)j) : -1,  /* section j shows space-xl */
                      j > 1 ? ceilf((edge + xl - before) / (float)(j - 1)) : -1 };   /* section j - 1 reaches space-xl past it */
    for (int k = 0; k < 2; k++)
      if (ways[k] >= least && fabsf(ways[k] - xl) < change && (pano_inside(p, edge, ways[k]) || pano_fits(p, edge, ways[k]))) { best = ways[k]; change = fabsf(ways[k] - xl); }
  }
  return best;
}

static int pano_active(panorama *p, float scroll);
static void pano_layout(rk_view *v, void *st) {
  panorama *p = st;
  float W = v->frame.w, H = v->frame.h, xl = rk_metric_of(RK_SPACE_XL), sp = rk_metric_of(RK_SPACE_S);
  float gap = pano_gap(p, W);
  int keep = p->n && v->value > 0 && p->gap > 0 && gap != p->gap ? pano_active(p, v->value) : -1;   /* a new gap keeps the section */
  p->gap = gap;
  rk_size ss = rk__measure(p->strip, (rk_size){ W, INFINITY });
  float top = rk_metric_of(RK_SPACE_S);
  rk__set_frame(p->strip, (rk_rect){ 0, top, W, ss.h });
  float ty = top + ss.h, th = H - ty;
  float x = xl;
  for (int i = 0; i < p->n; i++) {
    section *s = &p->secs[i];
    float w = section_width(s);
    s->x = x;
    rk__set_frame(s->box, (rk_rect){ x, 0, w, th });
    float inner = w - sp;                                       /* room for the scroll edge, as padding-right */
    rk_size n = rk__measure(s->view, (rk_size){ inner, INFINITY });
    float h = RK_MAX(n.h, th - 2 * xl);                         /* space-xl above and below a section's content */
    rk__set_frame(s->view, (rk_rect){ 0, xl, inner, h });
    s->max = RK_MAX(0.0f, h + 2 * xl - th);
    if (s->box->value > s->max) s->box->value = s->box->pvalue = s->max;
    x += w + gap;
  }
  if (p->n) x += xl - gap;                                     /* after the last section, the padding */
  /* the last section may reach the left edge */
  p->max_scroll = p->n ? RK_MAX(0.0f, RK_MIN(p->secs[p->n - 1].x - xl, x - W)) : 0;
  if (p->n && x - xl <= W) p->max_scroll = 0;
  rk__set_frame(p->track, (rk_rect){ 0, ty, RK_MAX(W, x), th });
  if (keep >= 0) { rk__anim_cancel(v, RK_PROP_VALUE); v->value = v->pvalue = RK_MIN(p->secs[keep].x - xl, p->max_scroll); }
  if (v->value > p->max_scroll) { v->value = v->pvalue = p->max_scroll; }
}

static int pano_active(panorama *p, float scroll) {
  int a = 0;
  float xl = rk_metric_of(RK_SPACE_XL);
  for (int i = 0; i < p->n; i++) if (p->secs[i].x - xl <= scroll + section_width(&p->secs[i]) / 2) a = i;
  return a;
}

static void pano_draw(rk_view *v, rk_canvas *c, void *st) {
  (void)c;
  panorama *p = st;
  p->track->ptransform.translate_x = -v->pvalue;
  strip_activate(p->strip, pano_active(p, v->value));
}

/* Scrolling rides a spring: it sets off gently, a new wheel step adds to where it is going without stopping it,
   and it comes to rest without a bump. */
static void scroll_value(rk_view *v, float to, float max, double settle) {
  to = RK_CLAMP(to, 0.0f, max);
  v->value = to;
  rk__animate_spring(v, RK_PROP_VALUE, to, settle);
  rk__view_dirty(v);
}

#define SETTLE_WHEEL 260.0                                     /* ms a wheel step takes to come to rest */
#define SETTLE_GO 520.0                                        /* ms to bring a section in */

/* Scroll ---------------------------------------------------------------------------------------------------------- */
/* A view that clips its content and scrolls it up and down on the panorama's spring. The wheel moves it until an end
   (then what holds it moves); keys a focused view inside leaves (Up, Down, Page Up, Page Down, Home, End) move it;
   focus landing inside brings the view in sight. A thin bar, the grip alone, stands in a gutter of its own while the content overflows, and drags. */

typedef struct scroller { float max; bool dragging; float drag_y, drag_value; rk_view *view, *rail; } scroller;

#define BAR_W RK_TOK_SCROLLBAR_THICKNESS
#define BAR_MIN RK_TOK_SCROLLBAR_GRIP_MIN
/* The gutter, as wide as Chromium's thin bar reserves: the content is laid out narrower by it while it overflows, so the
   rail and the grip never lie over content and the rail takes presses only in space of its own. */
#define RAIL_W 10.0f

static void scroller_to(scroller *s, float to, double settle) {
  if (s->max <= 0) return;
  scroll_value(s->view, to, s->max, settle);
  rk__view_dirty(s->rail);
}

static void scroller_layout(rk_view *v, void *st) {
  scroller *s = st;
  if (v->nkids < 2) return;
  rk_view *c = v->kids[0];
  float w = v->frame.w;
  rk_size n = rk__measure(c, (rk_size){ w, INFINITY });
  if (n.h > v->frame.h) {                                   /* narrower content is never shorter, so it still overflows */
    w -= RAIL_W;
    n = rk__measure(c, (rk_size){ w, INFINITY });
  }
  float h = RK_MAX(n.h, v->frame.h);
  rk__set_frame(c, (rk_rect){ 0, 0, w, h });
  rk__set_frame(s->rail, (rk_rect){ v->frame.w - RAIL_W, 0, RAIL_W, v->frame.h });
  s->max = RK_MAX(0.0f, h - v->frame.h);
  s->rail->passthrough = s->max <= 0;
  if (v->value > s->max) v->value = v->pvalue = s->max;
}

static rk_size scroller_measure(rk_view *v, rk_size avail, void *st) {
  (void)st;
  if (!v->nkids) return (rk_size){ 0, 0 };
  rk_size n = rk__measure(v->kids[0], (rk_size){ avail.w, INFINITY });
  return (rk_size){ isfinite(avail.w) ? avail.w : n.w, n.h };
}

static void scroller_draw(rk_view *v, rk_canvas *c, void *st) {
  (void)c; (void)st;
  if (v->nkids) v->kids[0]->ptransform.translate_y = -v->pvalue;
}

static bool scroller_event(rk_view *v, const rk_event *e, void *st) {
  scroller *s = st;
  if (s->max <= 0) return false;
  if (e->type == RK_EVENT_WHEEL) {
    float to = RK_CLAMP(v->value + e->wheel_y, 0.0f, s->max);
    if (to == v->value) return false;                          /* at its end: what holds it moves */
    scroller_to(s, to, SETTLE_WHEEL);
    return true;
  }
  if (e->type != RK_EVENT_KEY_DOWN || (e->mods & (RK_MOD_CTRL | RK_MOD_ALT | RK_MOD_SUPER))) return false;
  float page = RK_MAX(40.0f, v->frame.h - 40), to = v->value;
  switch (e->key) {
    case RK_KEY_UP: to -= 40; break;
    case RK_KEY_DOWN: to += 40; break;
    case RK_KEY_PAGE_UP: to -= page; break;
    case RK_KEY_PAGE_DOWN: to += page; break;
    case RK_KEY_HOME: to = 0; break;
    case RK_KEY_END: to = s->max; break;
    default: return false;
  }
  to = RK_CLAMP(to, 0.0f, s->max);
  if (to == v->value) return false;
  scroller_to(s, to, SETTLE_WHEEL);
  return true;
}

static void scroller_free(void *st) { free(st); }
static const rk_class scroll_class = { { sizeof(rk_view_class), "rk_scroll", scroller_draw, scroller_measure, scroller_layout, scroller_event, scroller_free }, NULL, NULL };

/* The bar: a rail along the right edge that draws the grip and drags it. */
static void thumb_of(scroller *s, float H, float *y, float *h) {
  *h = RK_MAX(BAR_MIN, H * H / (H + s->max));
  *y = s->max > 0 ? (H - *h) * s->view->pvalue / s->max : 0;
}
static void rail_draw(rk_view *v, rk_canvas *c, void *st) {
  scroller *s = st;
  if (s->max <= 0) return;
  float y, h;
  thumb_of(s, v->pframe.h, &y, &h);
  rk_window *w = rk__view_window(v);
  bool lit = s->dragging || (w && w->hover == v);
  rk_canvas_fill_rect(c, (rk_rect){ (v->pframe.w - BAR_W) / 2, y, BAR_W, h }, rk_color_of(lit ? RK_ROLE_TEXT_MEDIUM : RK_ROLE_TEXT_LOW));
  if (s->view->pvalue != s->view->value) rk__view_dirty(v);   /* it follows the glide */
}
static bool rail_event(rk_view *v, const rk_event *e, void *st) {
  scroller *s = st;
  if (s->max <= 0) return false;
  float H = v->frame.h, y, h;
  thumb_of(s, H, &y, &h);
  switch (e->type) {
    case RK_EVENT_POINTER_DOWN:
      if (e->button) return false;
      if (e->position.y < y || e->position.y > y + h) { scroller_to(s, s->max * (e->position.y - h / 2) / (H - h), SETTLE_GO); return true; }
      s->dragging = true; s->drag_y = e->position.y; s->drag_value = s->view->value;
      rk__view_dirty(v);
      return true;
    case RK_EVENT_POINTER_MOVE:
      if (!s->dragging) return false;
      s->view->value = s->view->pvalue = RK_CLAMP(s->drag_value + (e->position.y - s->drag_y) * s->max / RK_MAX(1.0f, H - h), 0.0f, s->max);
      rk__anim_cancel(s->view, RK_PROP_VALUE);
      rk__view_dirty(s->view);
      return true;
    case RK_EVENT_POINTER_UP: if (!s->dragging) return false; s->dragging = false; rk__view_dirty(v); return true;
    default: return false;
  }
}
static const rk_class rail_class = { { sizeof(rk_view_class), "rk_scroll_bar", rail_draw, NULL, NULL, rail_event, NULL }, NULL, NULL };

rk_view *rk_scroll(rk_view *content) {
  scroller *s = rk__alloc(sizeof *s);
  rk_view *v = rk__view_create(&scroll_class, s);
  s->view = v;
  v->clip = true;
  v->scrolls = true; v->grow = 1;                          /* in a stack it fills what is left and scrolls */
  v->access = RK_ACCESS_GROUP;
  if (content) { rk__view_add(v, content); rk_release(content); }
  else { rk_view *empty = rk_view_create(); rk__view_add(v, empty); rk_release(empty); }
  s->rail = rk__view_create(&rail_class, s);
  s->rail->hover_lit = true;
  s->rail->passthrough = true;                             /* until the layout finds it overflows */
  rk__view_add(v, s->rail); rk_release(s->rail);
  return v;
}

void rk_view_reveal(rk_view *v) { if (v) rk__reveal(v); }

static void pano_scroll_to(rk_view *v, panorama *p, float to, double settle) {
  scroll_value(v, to, p->max_scroll, settle);
  strip_activate(p->strip, pano_active(p, v->value));
}

static void pano_select(void *owner, int i) {
  panorama *p = owner;
  rk_view *v = p->self->view;
  if (i < 0 || i >= p->n) return;
  pano_scroll_to(v, p, p->secs[i].x - rk_metric_of(RK_SPACE_XL), SETTLE_GO);
}

/* One wheel gesture moves one thing: started over a section that can still scroll that way, it scrolls the
   section; otherwise the panorama goes sideways. The choice holds for the gesture (wheel-latch). */
static bool pano_event(rk_view *v, const rk_event *e, void *st) {
  panorama *p = st;
  if (e->type == RK_EVENT_WHEEL) {
    bool sideways = fabsf(e->wheel_x) > fabsf(e->wheel_y);
    float d = sideways ? e->wheel_x : e->wheel_y;
    if (d == 0) return false;
    double now = rk_app_now();
    int target = -1;                                            /* -1: the panorama */
    if (now - p->latch_at < RK_TOK_TIMING_WHEEL_LATCH && p->latch >= -1) target = p->latch;
    else if (!sideways) {
      float x = e->position.x + v->pvalue;
      for (int i = 0; i < p->n; i++) {
        section *s = &p->secs[i];
        if (x >= s->x && x < s->x + section_width(s) && s->max > 0 && ((d > 0 && s->box->value < s->max) || (d < 0 && s->box->value > 0))) target = i;
      }
    }
    /* wheel steps in quick succession go further each time (a touchpad's small, continuous steps as they are) */
    if (fabsf(d) >= 40 && now - p->latch_at < 90) p->boost = RK_MIN(p->boost * 1.25f, 4.0f); else p->boost = 1;
    d *= p->boost;
    p->latch = target; p->latch_at = now;
    if (target >= 0) scroll_value(p->secs[target].box, p->secs[target].box->value + d, p->secs[target].max, SETTLE_WHEEL);
    else pano_scroll_to(v, p, v->value + d, SETTLE_WHEEL);
    return true;
  }
  if (e->type == RK_EVENT_KEY_DOWN) {
    int a = pano_active(p, v->value);
    if (e->key == RK_KEY_PAGE_DOWN) { pano_select(p, RK_MIN(a + 1, p->n - 1)); return true; }
    if (e->key == RK_KEY_PAGE_UP) { pano_select(p, RK_MAX(a - 1, 0)); return true; }
    if (e->key == RK_KEY_HOME && !(e->mods & RK_MOD_SHIFT)) { pano_select(p, 0); return true; }
    if (e->key == RK_KEY_END && !(e->mods & RK_MOD_SHIFT)) { pano_select(p, p->n - 1); return true; }
    if ((e->key == RK_KEY_UP || e->key == RK_KEY_DOWN) && !e->mods && p->n && p->secs[a].max > 0) {   /* the section in sight scrolls, as a page does */
      section *s = &p->secs[a];
      float to = RK_CLAMP(s->box->value + (e->key == RK_KEY_DOWN ? 40.0f : -40.0f), 0.0f, s->max);
      if (to == s->box->value) return false;
      scroll_value(s->box, to, s->max, SETTLE_WHEEL);
      return true;
    }
  }
  return false;
}

static void pano_free(void *st) {
  panorama *p = st;
  for (int i = 0; i < p->n; i++) free(p->secs[i].title);
  free(p->secs); free(p);
}
static const rk_class pano_class = { { sizeof(rk_view_class), "rk_panorama", pano_draw, NULL, pano_layout, pano_event, NULL }, NULL, NULL };

rk_controller *rk_panorama(void) {
  rk_controller *c = rk_controller_create(NULL, NULL);
  panorama *p = rk__alloc(sizeof *p);
  p->self = c;
  p->latch = -2;
  c->kind = K_PANORAMA; c->impl = p; c->impl_free = pano_free;
  c->view = rk__view_create(&pano_class, p);
  c->view->controller = c;
  c->view->clip = true;
  p->strip = strip_create(true, pano_select, p);
  p->track = rk_view_create();
  rk__view_add(c->view, p->track); rk_release(p->track);
  rk__view_add(c->view, p->strip); rk_release(p->strip);
  return c;
}

void rk_panorama_add(rk_controller *c, const char *title, rk_view *section_view, float width) {
  rk_panorama_insert(c, c && c->kind == K_PANORAMA ? ((panorama *)c->impl)->n : 0, title, section_view, width);
}

void rk_panorama_insert(rk_controller *c, int index, const char *title, rk_view *section_view, float width) {
  if (!c || c->kind != K_PANORAMA || !section_view) { if (c && c->kind != K_PANORAMA) rk__error("rk_panorama_insert: not a panorama"); rk_release(section_view); return; }
  panorama *p = c->impl;
  index = RK_CLAMP(index, 0, p->n);
  p->secs = rk__grow(p->secs, &p->cap, p->n + 1, sizeof *p->secs);
  memmove(p->secs + index + 1, p->secs + index, (size_t)(p->n - index) * sizeof *p->secs);
  p->n++;
  section *s = &p->secs[index];
  memset(s, 0, sizeof *s);
  s->title = rk__strdup(title); s->view = section_view; s->width = width;
  section_view->section = true;
  s->box = rk__view_create(&secbox_class, NULL);
  s->box->clip = true;
  s->box->access = RK_ACCESS_GROUP;
  rk__setstr(&s->box->access_label, title);
  rk__view_add(s->box, section_view);
  rk_release(section_view);                                    /* the section box holds it now */
  rk__view_insert(p->track, s->box, index);
  rk_release(s->box);
  strip_insert(p->strip, index, title);
}

void rk_panorama_remove(rk_controller *c, int index) {
  if (!c || c->kind != K_PANORAMA) { rk__error("rk_panorama_remove: not a panorama"); return; }
  panorama *p = c->impl;
  if (index < 0 || index >= p->n) return;
  section *s = &p->secs[index];
  rk__view_detach(s->box);                                     /* with its section */
  free(s->title);
  memmove(p->secs + index, p->secs + index + 1, (size_t)(p->n - index - 1) * sizeof *p->secs);
  p->n--;
  strip_remove(p->strip, index);
  rk__view_relayout_up(c->view);
}

void rk_panorama_set_title(rk_controller *c, int index, const char *title) {
  if (!c || c->kind != K_PANORAMA) { rk__error("rk_panorama_set_title: not a panorama"); return; }
  panorama *p = c->impl;
  if (index < 0 || index >= p->n) return;
  rk__setstr(&p->secs[index].title, title);
  rk__setstr(&p->secs[index].box->access_label, title);
  strip_set_title(p->strip, index, title);
}

void rk_panorama_set_width(rk_controller *c, int index, float width) {
  if (!c || c->kind != K_PANORAMA) { rk__error("rk_panorama_set_width: not a panorama"); return; }
  panorama *p = c->impl;
  if (index < 0 || index >= p->n) return;
  p->secs[index].width = width;
  rk__view_relayout_up(c->view);
}

/* Keyboard focus never lands out of sight: the section scrolls it into view, the panorama brings the section. */
void rk__reveal(rk_view *v) { rk__reveal_rect(v, (rk_rect){ 0, 0, v->frame.w, v->frame.h }); }

static void pivot_reveal(rk_view *body, rk_view *v);
void rk__reveal_rect(rk_view *v, rk_rect r) {
  for (rk_view *a = v->parent; a; a = a->parent) {
    pivot_reveal(a, v);
    if (a->cls == &secbox_class && a->nkids) {
      rk_view *content = a->kids[0];
      float y = 0;
      for (rk_view *x = v; x && x != content; x = x->parent) y += x->frame.y;
      float top = y + r.y + content->frame.y, bottom = top + r.h, view_h = a->frame.h, off = a->value;
      float max = RK_MAX(0.0f, content->frame.h + 2 * content->frame.y - view_h);
      if (top - off < 0) scroll_value(a, top - rk_metric_of(RK_SPACE_M), max, SETTLE_WHEEL);
      else if (bottom - off > view_h) scroll_value(a, bottom - view_h + rk_metric_of(RK_SPACE_M), max, SETTLE_WHEEL);
    }
    if (a->cls == &scroll_class && a->nkids) {
      scroller *sc = a->state;
      rk_view *content = a->kids[0];
      float y = 0;
      for (rk_view *x = v; x && x != content; x = x->parent) y += x->frame.y;
      float top = y + r.y, bottom = top + r.h, view_h = a->frame.h, off = a->value, m = rk_metric_of(RK_SPACE_S);
      if (top - off < 0) scroller_to(sc, top - m, SETTLE_WHEEL);
      else if (bottom - off > view_h) scroller_to(sc, bottom - view_h + m, SETTLE_WHEEL);
    }
    if (a->cls == &pano_class) {
      panorama *p = a->state;
      for (int i = 0; i < p->n; i++) {
        for (rk_view *x = v; x; x = x->parent) if (x == p->secs[i].box) {
          float left = p->secs[i].x - a->value, W = a->frame.w;
          if (left < 0 || left + section_width(&p->secs[i]) > W) pano_select(p, i);
          return;
        }
      }
    }
  }
}

/* Pivot ----------------------------------------------------------------------------------------------------------- */

typedef struct pivot {
  rk_controller *self; rk_controller **facets; int n, cap, sel; rk_view *strip, *body;
  turn out; rk_controller *leaving; uint32_t timer; bool back;   /* a place change: the facet turning away */
  float wide_at;                                           /* rk_pivot_set_wide: 0 the app's width, below 0 never */
  bool wide, jump;                                         /* facets side by side; jump: the chosen one to the edge at once */
  double following;                                        /* until then a glide is under way, not a scroll to follow */
} pivot;

static void pivot_select_cb(void *owner, int i) {         /* the user picked it */
  rk_controller *c = ((pivot *)owner)->self;
  int was = ((pivot *)owner)->sel;
  rk_pivot_select(c, i);
  if (((pivot *)owner)->sel != was) tell(c, i);
}
static void pivot_free(void *st) {
  pivot *p = st;
  if (p->timer) rk_app_cancel(p->timer);
  turn_release(&p->out);
  for (int i = 0; i < p->n; i++) { p->facets[i]->parent = NULL; rk_release(p->facets[i]); }
  free(p->out.units); free(p->facets); free(p);
}

static rk_controller *pivot_visible(rk_controller *c) { pivot *p = c->impl; return p->n ? p->facets[p->sel] : NULL; }
static int pivot_others(rk_controller *c, rk_controller ***others) {
  if (c->kind != K_PIVOT || !((pivot *)c->impl)->wide) return 0;
  *others = ((pivot *)c->impl)->facets;
  return ((pivot *)c->impl)->n;
}

/* Wide (navigation.md): every facet side by side as panorama sections, three tiles wide unless its page has a width
   of its own, space-xl apart, in a body that scrolls sideways on the panorama's spring. The strip stays, a jump list:
   a title glides its facet to the leading edge over pivot-glide; the facet at the leading edge after a scroll is the
   one chosen, and the chosen one stays while it is whole in sight. */
static float facet_w(pivot *p, int i) {
  rk_view *f = rk_controller_view(p->facets[i]);
  return f->fixed_w > 0 ? f->fixed_w : 3 * rk_metric_of(RK_TILE_UNIT) + 2 * rk_metric_of(RK_SPACE_S) + 2 * rk_metric_of(RK_SPACE_XL);
}
static float facet_x(pivot *p, int i) {                    /* from the start of the facets' room */
  float x = 0;
  for (int k = 0; k < i; k++) x += facet_w(p, k) + rk_metric_of(RK_SPACE_XL);
  return x;
}
static float body_room(pivot *p) { rk_view *b = p->body; return RK_MAX(0.0f, b->frame.w - b->padding.left - b->padding.right); }
static float body_max(pivot *p) { return p->n ? RK_MAX(0.0f, facet_x(p, p->n - 1) + facet_w(p, p->n - 1) - body_room(p)) : 0; }
static float facet_start(pivot *p, int i) { return RK_CLAMP(facet_x(p, i), 0.0f, body_max(p)); }

static void body_layout(rk_view *v, void *st) {
  pivot *p = st;
  if (!p->wide) { fill_layout(v, NULL); return; }
  rk_insets pad = v->padding;
  float h = RK_MAX(0.0f, v->frame.h - pad.top - pad.bottom);
  for (int i = 0; i < p->n; i++) rk__set_frame(rk_controller_view(p->facets[i]), (rk_rect){ pad.left + facet_x(p, i), pad.top, facet_w(p, i), h });
  float max = body_max(p);
  if (p->jump && v->frame.w > 0) { rk__anim_cancel(v, RK_PROP_VALUE); v->value = v->pvalue = facet_start(p, p->sel); p->jump = false; }
  if (v->value > max) { rk__anim_cancel(v, RK_PROP_VALUE); v->value = v->pvalue = max; }
}

static void body_draw(rk_view *v, rk_canvas *c, void *st) {
  (void)c;
  pivot *p = st;
  if (p->wide) for (int i = 0; i < v->nkids; i++) v->kids[i]->ptransform.translate_x = v->kids[i]->transform.translate_x - v->pvalue;
}

/* The facet at the leading edge is the one chosen - unless the chosen one is still whole in sight, or a glide to it is
   under way; at the end, the last. */
static void pivot_follow(pivot *p) {
  if (!p->wide || !p->n || rk_app_now() < p->following) return;
  float at = p->body->value, room = body_room(p), max = body_max(p), left = facet_x(p, p->sel) - at;
  if (left >= -1 && left + facet_w(p, p->sel) <= room + 1) return;
  int i = -1;
  for (int k = 0; k < p->n && i < 0; k++) if (facet_x(p, k) + facet_w(p, k) - at > 1 + facet_w(p, k) / 2) i = k;
  if (at >= max - 1) i = p->n - 1;
  if (i < 0 || i == p->sel) return;
  p->sel = i;
  strip_activate(p->strip, i);
  rk_controller *c = p->self;
  if (c->window && c->window->titlebar) rk__titlebar_update(c->window->titlebar);
  tell(c, i);
}

/* One wheel gesture over the facets moves them sideways, as the panorama's sections, once what is under the pointer
   can scroll no further; at either end it goes on to what holds the pivot. */
static bool body_event(rk_view *v, const rk_event *e, void *st) {
  pivot *p = st;
  if (!p->wide || e->type != RK_EVENT_WHEEL) return false;
  float d = fabsf(e->wheel_x) > fabsf(e->wheel_y) ? e->wheel_x : e->wheel_y, max = body_max(p);
  float to = RK_CLAMP(v->value + d, 0.0f, max);
  if (to == v->value) return false;
  p->following = 0;                                         /* the user takes over from a glide */
  scroll_value(v, to, max, SETTLE_WHEEL);
  pivot_follow(p);
  return true;
}

static const rk_class pivot_body_class = { { sizeof(rk_view_class), "rk_pivot_body", body_draw, NULL, body_layout, body_event, NULL }, NULL, NULL };

static void pivot_glide(pivot *p, int i) {
  rk_view *b = p->body;
  if (b->frame.w <= 0) { p->jump = true; return; }         /* not laid out yet: there at once when it is */
  float from = b->pvalue, to = facet_start(p, i);
  double d = rk_duration_of(RK_DURATION_PIVOT_GLIDE);
  b->value = to;
  rk__animate(b, RK_PROP_VALUE, &from, &to, 1, d, 0, rk__ease_glide);
  p->following = rk_app_now() + d + 50;
  rk__view_dirty(b);
}

/* From the strip into the facet chosen, not the first in the page. */
static bool pivot_tab(rk_controller *c) {
  pivot *p = c->impl;
  if (!p->wide || !p->n) return false;
  rk_window *w = rk__view_window(p->body);
  rk_view *f = rk__first_focusable(rk_controller_view(p->facets[p->sel]));
  if (!w || !f) return false;
  w->focus_visible = true;
  return rk_window_focus(w, f);
}

/* Focus landing in a facet out of sight (Tab on through the facets) glides it in, and it is the one chosen. */
static void pivot_reveal(rk_view *body, rk_view *v) {
  if (body->cls != &pivot_body_class) return;
  pivot *p = body->state;
  if (!p->wide) return;
  for (int i = 0; i < p->n; i++) {
    rk_view *f = rk_controller_view(p->facets[i]);
    if (!rk__view_within(v, f)) continue;
    float left = facet_x(p, i) - body->value;
    if (left >= -1 && left + facet_w(p, i) <= body_room(p) + 1) return;
    bool told = i != p->sel;
    p->sel = i;
    strip_activate(p->strip, i);
    pivot_glide(p, i);
    if (told) tell(p->self, i);
    return;
  }
}

/* Wide or not, as the facets' room is now: going wide every facet comes in beside the chosen one, which stays where
   it was (with the focus in it) and starts at the leading edge; going narrow only the chosen one stays. */
static void pivot_widen(pivot *p, float room) {
  strip *s = p->strip->state;
  rk_controller *c = p->self;
  strip_level(s);                                          /* whether it picks the place, before its first measure */
  float at = p->wide_at > 0 ? p->wide_at : p->wide_at < 0 ? 0 : rk_metric_of(RK_PIVOT_WIDE);
  bool wide = !s->nav && !s->side && at > 0 && room >= at && p->n > 0;
  if (wide == p->wide) return;
  p->wide = wide;
  rk_view *b = p->body;
  for (int i = 0; i < p->n; i++) {
    if (i == p->sel) continue;
    rk_controller *f = p->facets[i];
    rk_view *fv = rk_controller_view(f);
    if (wide) {
      rk__view_insert(b, fv, i < p->sel ? i : b->nkids);
      rk__controller_attach(f, c->window);
      if (c->appeared) rk__controller_appear(f, true);
    } else {
      rk__view_detach(fv);
      rk__controller_appear(f, false);
      fv->ptransform.translate_x = fv->transform.translate_x;
    }
  }
  rk__anim_cancel(b, RK_PROP_VALUE);
  b->value = b->pvalue = 0;
  p->jump = wide;
  if (!wide && p->n) { rk_view *fv = rk_controller_view(p->facets[p->sel]); fv->ptransform.translate_x = fv->transform.translate_x; }
  rk__view_relayout_up(b);
}

/* A pivot that is the place - the window's root, or a place among places - picks the place (navigation.md): its strip
   takes the nav level, as the panorama's does, and its facets start where the strip's first title does. Held in a
   page, a panorama or another pivot it picks a facet. */
static void strip_level(strip *s) {
  if (!s->pivot) return;
  rk_controller *up = holder(s->pivot);
  bool top = !up || up->kind == K_PLACES;                  /* it is the place; held in a page it picks a facet */
  for (rk_controller *a = up; a && top; a = holder(a)) if (a->kind == K_PIVOT || a->kind == K_PANORAMA) top = false;
  if (top == s->nav && s->level_set) return;
  s->nav = top; s->level_set = true;
  pivot *p = s->pivot->impl;
  float xl = top ? rk_metric_of(RK_SPACE_XL) : 0;
  rk_view_set_padding(p->body, (rk_insets){ 0, xl, 0, s->side ? 0 : xl });
}

/* Along the top the titles are the facets' heading; down the side they are a list beside them, as tabs are in a
   browser either way. Same facets, same keys turned a quarter, same motion. A window narrower than 760 px or lower
   than 481 px (the web's compact class) keeps them along the top, where a small screen has room for them. */
static void pivot_mode(pivot *p) {
  strip *s = p->strip->state;
  rk_view *v = p->self->view;
  rk_window *w = rk__view_window(v);
  bool narrow = w && (w->size.w < 760 || w->size.h < 481), side = s->want_side && !narrow;
  if (side == s->side) return;
  s->side = side; s->level_set = false;
  for (int i = 0; i < s->n; i++) rk__glide_set(&s->scale[i], strip_rest(s, i));
  rk__glide_set(&s->glide, 0);
  v->layout = side ? RK_LAYOUT_HSTACK : RK_LAYOUT_VSTACK;
  v->gap = side ? 0 : rk_metric_of(RK_SPACE_M);
  v->padding = (rk_insets){ side ? rk_metric_of(RK_SPACE_L) : 0, 0, 0, 0 };   /* the list and its facet start together, clear of the bar */
  strip_level(s);
}

static void pivot_layout(rk_view *v, void *st) {
  pivot *p = st;
  pivot_mode(p);
  pivot_widen(p, v->frame.w - v->padding.left - v->padding.right);
  rk__stack(v, !((strip *)p->strip->state)->side);
}

static const rk_class pivot_class = { { sizeof(rk_view_class), "rk_pivot", NULL, NULL, pivot_layout, NULL, NULL }, NULL, NULL };

void rk_pivot_set_layout(rk_controller *c, rk_pivot_layout layout) {
  if (c->kind != K_PIVOT) return;
  pivot *p = c->impl;
  strip *s = p->strip->state;
  s->want_side = layout == RK_PIVOT_SIDE;
  pivot_mode(p);
  rk__view_relayout_up(c->view);
}

void rk_pivot_set_wide(rk_controller *c, float width) {
  if (!c || c->kind != K_PIVOT) { rk__error("rk_pivot_set_wide: not a pivot"); return; }
  ((pivot *)c->impl)->wide_at = width;
  rk__view_relayout_up(c->view);
}
bool rk_pivot_is_wide(rk_controller *c) { return c && c->kind == K_PIVOT && ((pivot *)c->impl)->wide; }

rk_controller *rk_pivot(void) {
  rk_controller *c = rk_controller_create(NULL, NULL);
  pivot *p = rk__alloc(sizeof *p);
  p->self = c;
  c->kind = K_PIVOT; c->impl = p; c->impl_free = pivot_free;
  rk_view *v = rk__view_create(&pivot_class, p);
  rk_view_set_layout(v, RK_LAYOUT_VSTACK);                 /* how it measures; pivot_layout lays it out either way */
  rk_view_set_gap(v, rk_metric_of(RK_SPACE_M));
  rk_view_set_align(v, RK_ALIGN_START, RK_ALIGN_STRETCH);
  c->view = v; v->controller = c;
  p->strip = strip_create(false, pivot_select_cb, p);
  ((strip *)p->strip->state)->pivot = c;
  p->body = rk__view_create(&pivot_body_class, p);
  p->body->grow = 1;
  p->body->clip = true;
  rk__view_add(v, p->strip); rk_release(p->strip);
  rk__view_add(v, p->body); rk_release(p->body);
  return c;
}

/* Held somewhere new: a pivot asks again whether it picks the place or a facet. */
static void strip_relevel(rk_controller *c) {
  if (c->kind != K_PIVOT) return;
  pivot *p = c->impl;
  ((strip *)p->strip->state)->level_set = false;
  strip_level(p->strip->state);
  rk__view_relayout_up(c->view);
}

static void pivot_title_changed(rk_controller *c, rk_controller *facet) {
  pivot *p = c->impl;
  strip *s = p->strip->state;
  for (int i = 0; i < p->n && i < s->n; i++) if (p->facets[i] == facet) { rk__setstr(&s->titles[i], facet->title ? facet->title : ""); rk__view_relayout_up(p->strip); }
}

/* A facet that is a view, as a panorama's section is; or a controller, loaded when it is first shown. */
void rk_pivot_add(rk_controller *c, const char *title, rk_view *page) {
  if (c->kind != K_PIVOT || !page) { if (c->kind != K_PIVOT) rk__error("rk_pivot_add: not a pivot"); rk_release(page); return; }
  rk_pivot_add_controller(c, rk_controller_create_with_view(page, title));
}

void rk_pivot_add_controller(rk_controller *c, rk_controller *facet) {
  rk_pivot_insert_controller(c, c && c->kind == K_PIVOT ? ((pivot *)c->impl)->n : 0, facet);
}

void rk_pivot_insert_controller(rk_controller *c, int index, rk_controller *facet) {
  if (!c || c->kind != K_PIVOT || !facet) { if (c && c->kind != K_PIVOT) rk__error("rk_pivot_insert_controller: not a pivot"); rk_release(facet); return; }
  pivot *p = c->impl;
  index = RK_CLAMP(index, 0, p->n);
  p->facets = rk__grow(p->facets, &p->cap, p->n + 1, sizeof *p->facets);
  memmove(p->facets + index + 1, p->facets + index, (size_t)(p->n - index) * sizeof *p->facets);
  p->facets[index] = facet;                                    /* takes the caller's reference */
  p->n++;
  facet->parent = c;
  strip_insert(p->strip, index, facet->title);
  if (p->n == 1 || p->wide) {                                  /* wide, every facet is in sight */
    rk__view_insert(p->body, rk_controller_view(facet), index);
    rk__controller_attach(facet, c->window);
    if (c->appeared) rk__controller_appear(facet, true);
  }
  if (p->n > 1 && index <= p->sel) p->sel++;                   /* the facet in sight stays in sight */
}

static void pivot_arrive(void *user);
/* A facet goes; the one in sight going, the one before it shows (the first, when it was the first) - at once. */
void rk_pivot_remove(rk_controller *c, int index) {
  if (!c || c->kind != K_PIVOT) { rk__error("rk_pivot_remove: not a pivot"); return; }
  pivot *p = c->impl;
  if (index < 0 || index >= p->n) return;
  if (p->timer) { rk_app_cancel(p->timer); p->timer = 0; pivot_arrive(p); }   /* a turn under way ends first */
  rk_controller *gone = p->facets[index];
  bool shown = index == p->sel;
  if (shown || p->wide) { rk__view_detach(rk_controller_view(gone)); rk__controller_appear(gone, false); }
  memmove(p->facets + index, p->facets + index + 1, (size_t)(p->n - index - 1) * sizeof *p->facets);
  p->n--;
  strip_remove(p->strip, index);
  if (p->sel > index || p->sel >= p->n) p->sel = RK_MAX(0, p->sel - 1);
  if (!p->n) p->wide = false;
  if (shown && p->n && !p->wide) {
    rk_controller *to = p->facets[p->sel];
    rk__view_add(p->body, rk_controller_view(to));
    rk__controller_attach(to, c->window);
    if (c->appeared) rk__controller_appear(to, true);
  }
  gone->parent = NULL;
  rk_release(gone);
  if (c->window && c->window->titlebar) rk__titlebar_update(c->window->titlebar);
}

/* A pivot that picks the place turns it: the facet in sight turns away, then the next one turns in. One later in
   the order turns forward, one earlier the way back. */
static void pivot_arrive(void *user) {
  pivot *p = user;
  rk_controller *c = p->self, *old = p->leaving, *to = p->facets[p->sel];
  p->timer = 0; p->leaving = NULL;
  turn_reset(&p->out);
  rk__view_detach(rk_controller_view(old));
  rk__controller_appear(old, false);
  rk_view *nv = rk_controller_view(to);
  nv->ptransform = nv->transform; nv->popacity = nv->opacity;
  rk__view_add(p->body, nv);
  rk__controller_attach(to, c->window);
  place_in(change_of(old, to), to, p->back, NULL);
  if (c->appeared) rk__controller_appear(to, true);
  if (c->window && c->window->titlebar) rk__titlebar_update(c->window->titlebar);
}

/* A facet change slides the new facet in from its side, slide-distance, with a fade, over 0.75 × duration-moderate. */
void rk_pivot_select(rk_controller *c, int index) {
  if (c->kind != K_PIVOT) return;
  pivot *p = c->impl;
  if (index < 0 || index >= p->n) return;
  if (p->wide) {                                               /* wide: it glides to the leading edge, chosen at once */
    p->sel = index;
    strip_activate(p->strip, index);
    pivot_glide(p, index);
    if (c->window && c->window->titlebar) rk__titlebar_update(c->window->titlebar);
    return;
  }
  if (index == p->sel) return;
  if (p->timer) { rk_app_cancel(p->timer); pivot_arrive(p); }      /* a turn still running finishes at once */
  rk_controller *old = p->facets[p->sel], *to = p->facets[index];
  int dir = index > p->sel ? 1 : -1;
  p->sel = index;
  strip_activate(p->strip, index);
  if (((strip *)p->strip->state)->nav) {
    p->leaving = old; p->back = dir < 0;
    double wait = rk__view_visible(rk_controller_view(old)) ? place_out(&p->out, old, to, NULL, p->back, NULL, NULL) : 0;
    if (wait > 0) p->timer = rk_app_after(wait, pivot_arrive, p); else pivot_arrive(p);
    return;
  }
  rk__view_detach(rk_controller_view(old));               /* the controller keeps its view */
  rk__controller_appear(old, false);
  rk_view *nv = rk_controller_view(to);
  rk__view_add(p->body, nv);
  rk__controller_attach(to, c->window);
  rk__layout_pending();
  rk_transform t0 = nv->transform, t1 = nv->transform;
  if (((strip *)p->strip->state)->side) t0.translate_y += dir * RK_TOK_SLIDE_DISTANCE;   /* from below or above, where its title is */
  else t0.translate_x += dir * RK_TOK_SLIDE_DISTANCE;
  double d = 0.75 * rk_duration_of(RK_DURATION_MODERATE);
  float a0 = 0, a1 = nv->opacity;
  rk__animate_transform(nv, &t0, &t1, d, 0, rk__ease_out);
  rk__animate(nv, RK_PROP_OPACITY, &a0, &a1, 1, d, 0, rk__ease_out);
  if (c->appeared) rk__controller_appear(to, true);
}

int rk_pivot_selected(rk_controller *c) { return c->kind == K_PIVOT ? ((pivot *)c->impl)->sel : -1; }

/* Sheets ---------------------------------------------------------------------------------------------------------- */

/* The sheet layer: the shading fills the window; each sheet hangs from the top edge, up to 32rem wide. Its top
   corners sit above the window, so only the bottom ones show their radius. */
static void sheets_layout(rk_view *v, void *st) {
  (void)st;
  float W = v->frame.w, H = v->frame.h, r = rk_metric_of(RK_RADIUS_M);
  for (int i = 0; i < v->nkids; i++) {
    rk_view *k = v->kids[i];
    if (k->owner) {                                         /* a sheet box */
      float w = RK_MIN(512.0f, W);
      rk_size s = rk__measure(k, (rk_size){ w, INFINITY });
      rk__set_frame(k, (rk_rect){ (W - w) / 2, -r, w, RK_MIN(s.h, H - rk_metric_of(RK_SPACE_XL) + r) });
    } else rk__set_frame(k, (rk_rect){ 0, 0, W, H });
  }
}
const rk_class rk__sheets_class = { { sizeof(rk_view_class), "rk_sheets", NULL, NULL, sheets_layout, NULL, NULL }, NULL, NULL };

static void user_dismiss(rk_controller *sheet) { rk_retain(sheet); rk_controller_dismiss(sheet); tell(sheet, 0); rk_release(sheet); }
/* A sheet that is leaving has its answer: a further close request (Escape, the shading) changes none and asks nothing,
   it only ends the leaving at once (docs/behaviour.md, sheet()). Ending its motion ends it: sheet_gone runs. */
static void sheet_finish(rk_controller *sheet) { if (sheet->sheet_left) rk__anim_cancel(sheet->sheet_left, RK_PROP_TRANSFORM); }
static void shade_tap(rk_view *v, void *user) { (void)v; rk_controller *sheet = user; if (sheet->sheet_left) sheet_finish(sheet); else user_dismiss(sheet); }

rk_view *rk__first_focusable(rk_view *v) {
  if (v->hidden) return NULL;
  if (v->focusable) return v;
  for (int i = 0; i < v->nkids; i++) { rk_view *f = rk__first_focusable(v->kids[i]); if (f) return f; }
  return NULL;
}

void rk_controller_present(rk_controller *presenter, rk_controller *sheet) {
  rk_window *w = presenter->window;
  if (!w || !sheet) { rk_release(sheet); return; }
  if (presenter->sheet) rk_controller_dismiss(presenter->sheet);
  presenter->sheet = sheet;                                    /* takes the caller's reference */
  sheet->presenter = presenter;
  sheet->window = w;
  rk_view *shade = rk_view_create();
  rk_view_set_fill(shade, RK_ROLE_SHADING);
  rk_view_on_activate(shade, shade_tap, sheet);
  shade->press = RK_PRESS_FLAT; shade->focusable = false;
  rk_view *box = rk_view_create();
  float m = rk_metric_of(RK_SPACE_M), l = rk_metric_of(RK_SPACE_L), r = rk_metric_of(RK_RADIUS_M);
  rk_view_set_layout(box, RK_LAYOUT_VSTACK);
  /* space-xl at the sides in a sideways window, as the web's (min-width: 760px) and (min-height: 481px) */
  float side = w->size.w >= RK_TOK_BP_SIDEWAYS_SCROLL_MIN && w->size.h > RK_TOK_BP_SHORT_HEIGHT ? rk_metric_of(RK_SPACE_XL) : m;
  rk_view_set_padding(box, (rk_insets){ l + r, side, l, side });
  rk_view_set_fill(box, RK_ROLE_BG);
  box->radius = r;
  box->owner = sheet;                                       /* marks it as a box; borrowed */
  box->access = RK_ACCESS_DIALOG;
  rk__setstr(&box->access_label, sheet->title);
  rk__view_add(box, rk_controller_view(sheet));
  sheet->sheet_shade = shade; sheet->sheet_box = box;
  rk__view_add(w->sheets, shade); rk_release(shade);
  rk__view_add(w->sheets, box); rk_release(box);
  rk__layout_pending();
  double d = rk_duration_of(RK_DURATION_SHORT);
  float a0 = 0, a1 = 1;
  rk__animate(shade, RK_PROP_OPACITY, &a0, &a1, 1, d, 0, rk__ease_in);
  rk__animate(box, RK_PROP_OPACITY, &a0, &a1, 1, d, 0, rk__ease_in);
  rk_transform t0 = box->transform, t1 = box->transform;
  t0.translate_y -= 16;
  rk__animate_transform(box, &t0, &t1, d, 0, rk__ease_in);
  sheet->focus_before = w->focus ? rk_retain(w->focus) : NULL;
  rk_view *f = rk__first_focusable(box);
  w->focus = NULL;
  if (f) rk_window_focus(w, f);
  rk__controller_appear(sheet, true);
}

/* Focus goes back to what had it once the sheet has gone, unless it has gone elsewhere meanwhile (states.md). */
static void focus_back(rk_window *w, rk_view *f) {
  if (w && !w->focus && f && rk__view_window(f) == w) rk_window_focus(w, f);
  rk_release(f);
}

/* The box that left, and its shading: only these go - the sheet may have been presented again meanwhile. */
typedef struct gone_box { rk_controller *sheet; rk_view *shade; rk_window *window; rk_view *focus; } gone_box;
static void sheet_gone(rk_view *box, void *user) {
  gone_box *g = user;
  rk_controller *sheet = g->sheet;
  if (sheet->sheet_box == box) { sheet->sheet_box = sheet->sheet_shade = NULL; }
  if (sheet->sheet_left == box) sheet->sheet_left = NULL;
  if (g->shade) { if (g->shade->parent) rk__view_detach(g->shade); rk_release(g->shade); }
  if (box->parent) rk__view_detach(box);
  focus_back(g->window, g->focus);
  free(g);
  rk_release(sheet);
}

void rk_controller_dismiss(rk_controller *sheet) {
  rk_controller *p = sheet ? sheet->presenter : NULL;
  if (!p || p->sheet != sheet) return;
  rk_window *w = sheet->window;
  p->sheet = NULL; sheet->presenter = NULL;
  rk__controller_appear(sheet, false);
  rk_view *box = sheet->sheet_box, *shade = sheet->sheet_shade, *f = sheet->focus_before;
  sheet->focus_before = NULL;
  if (w) w->focus = NULL;                                   /* nothing in the leaving sheet takes a key */
  if (!box) { focus_back(w, f); rk_release(sheet); return; }
  double d = 0.8 * rk_duration_of(RK_DURATION_SHORT);
  float a0 = box->popacity, a1 = 0, s0 = shade ? shade->popacity : 0;
  rk_transform t0 = box->ptransform, t1 = box->transform;
  t1.translate_y -= 16;
  if (shade) rk__animate(shade, RK_PROP_OPACITY, &s0, &a1, 1, d, 0, rk__ease_out);
  rk__animate(box, RK_PROP_OPACITY, &a0, &a1, 1, d, 0, rk__ease_out);
  box->leaving = true;                                      /* the shading still takes a tap: it ends the leaving */
  sheet->sheet_box = sheet->sheet_shade = NULL;            /* presented again, it gets a box of its own */
  sheet->sheet_left = box;
  gone_box *g = rk__alloc(sizeof *g);
  g->sheet = sheet; g->shade = shade ? rk_retain(shade) : NULL; g->window = w; g->focus = f;
  rk__animate_transform_cb(box, &t0, &t1, d, 0, rk__ease_out, sheet_gone, g);
}

/* A short question, as the web's confirm(): a kicker, the question as a group heading, a line, cancel and ok. The
   safe answer is the primary button and has focus; where that is cancel, ok cannot be undone and is the destructive
   button. Escape and the shading answer cancel. answered() hears it once. */
typedef struct asking { void (*answered)(bool ok, void *user); void *user; bool told; rk_controller *sheet; } asking;
static void ask_tell(asking *a, bool ok) { if (a->told) return; a->told = true; if (a->answered) a->answered(ok, a->user); }
static void ask_ok(rk_view *b, void *user) { (void)b; asking *a = user; ask_tell(a, true); rk_controller_dismiss(a->sheet); }
static void ask_cancel(rk_view *b, void *user) { (void)b; asking *a = user; ask_tell(a, false); rk_controller_dismiss(a->sheet); }
static void ask_gone(rk_controller *c, void *st) { (void)c; ask_tell(st, false); }   /* Escape, the shading */
static void ask_free(void *st) { free(st); }

rk_controller *rk_confirm(rk_controller *presenter, const rk_confirm_desc *desc, void (*answered)(bool ok, void *user), void *user) {
  rk_confirm_desc d = { sizeof d, "", NULL, NULL, NULL, NULL, false };
  if (RK__SIZED(desc, "rk_confirm", "rk_confirm_desc")) memcpy(&d, desc, RK_MIN((size_t)desc->size, sizeof d));
  if (!presenter || !presenter->window) { rk__error("rk_confirm: the presenter is in no window"); if (answered) answered(false, user); return NULL; }
  asking *a = rk__alloc(sizeof *a);
  a->answered = answered; a->user = user;
  rk_view *page = rk_vstack();
  if (d.kicker && *d.kicker) rk_add(page, rk_label(d.kicker, RK_TEXT_KICKER));
  rk_add(page, rk_label(d.title ? d.title : "", RK_TEXT_GROUP));
  if (d.text && *d.text) rk_add(page, rk_label(d.text, RK_TEXT_BODY));
  rk_view *row = rk_add(page, rk_hstack());
  rk_view *cancel = rk_add(row, rk_button(d.cancel ? d.cancel : rk__words()->cancel, ask_cancel, a));
  rk_view *ok = rk_add(row, rk_button(d.ok ? d.ok : rk__words()->ok, ask_ok, a));
  rk_view *safe = d.cancel_is_safe ? cancel : ok;
  rk_button_set_kind(safe, RK_BUTTON_PRIMARY);
  if (d.cancel_is_safe) rk_button_set_kind(ok, RK_BUTTON_DESTRUCTIVE);
  rk_controller_class cls = { sizeof cls, "rk_confirm", NULL, NULL, ask_gone, NULL, ask_free };
  rk_controller *sheet = rk_controller_create(&cls, a);
  sheet->view = page; page->controller = sheet;
  rk__setstr(&sheet->title, d.title);
  a->sheet = sheet;
  rk_controller_present(presenter, sheet);
  rk_window *w = presenter->window;
  w->focus_visible = true;
  rk_window_focus(w, safe);
  return sheet;
}

/* Window keys and the chain --------------------------------------------------------------------------------------- */

static rk_controller *find_places(rk_controller *c) {
  for (int guard = 0; c && guard < 16; guard++) {
    if (c->kind == K_PLACES) return c;
    if (stands_for(c)) c = stands_for(c);
    else if (c->kind == K_PIVOT) c = pivot_visible(c); else return NULL;
  }
  return NULL;
}

bool rk__window_key(rk_window *w, const rk_event *e) {
  if (e->type != RK_EVENT_KEY_DOWN) return false;
  if (e->mods & (RK_MOD_CTRL | RK_MOD_SUPER)) {                 /* the app's history, outside text fields */
    if (e->key == 'Z') return e->mods & RK_MOD_SHIFT ? rk_window_redo(w) : rk_window_undo(w);
    if (e->key == 'Y') return rk_window_redo(w);
  }
  bool back = e->key == RK_KEY_BACK || (e->key == RK_KEY_LEFT && (e->mods & RK_MOD_ALT));
  if (e->key == RK_KEY_ESCAPE) {
    for (int i = w->sheets->nkids - 1; i >= 0; i--) {
      rk_view *k = w->sheets->kids[i];
      if (k->owner && !k->leaving) { user_dismiss(k->owner); return true; }
    }
    for (int i = w->sheets->nkids - 1; i >= 0; i--) {         /* only leaving: Escape ends that, and goes no further */
      rk_view *k = w->sheets->kids[i];
      if (k->owner && k->leaving && ((rk_controller *)k->owner)->sheet_left == k) { sheet_finish(k->owner); return true; }
    }
    back = true;
  }
  if (back) {
    rk_controller *pl = find_places(w->controller);
    if (pl && rk_places_depth(pl) > 1) { rk_places_back(pl); tell(pl, rk_places_depth(pl)); return true; }
  }
  return false;
}

rk_view *rk__controller_key_view(rk_controller *c) {
  for (int guard = 0; c && guard < 32; guard++) {
    rk_controller *v = visible_child(c);
    if (!v || v == c) return rk_controller_view(c);
    c = v;
  }
  return c ? rk_controller_view(c) : NULL;
}

bool rk__controller_event(rk_controller *c, const rk_event *e) {
  return c->cls.event ? c->cls.event(c, e, c->state) : false;
}
