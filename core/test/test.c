/* test.c: rekta-core without a screen. It includes the library (white box), checks tokens, rasterizer, text, layout,
   motion, input, navigation and reference counts, and writes reference scenes as PNGs for test/compare.mjs.
   Usage: test OUT_DIR */
#include "../src/rekta.c"

static int passes, fails;
static const char *out = "test-out";
#define CHECK(cond, ...) do { if (cond) passes++; else { fails++; printf("FAIL %s:%d: ", __FILE__, __LINE__); printf(__VA_ARGS__); printf("\n"); } } while (0)
#define CLOSE_TO(a, b, eps) (fabs((double)(a) - (double)(b)) <= (eps))

static void shot(rk_window *w, const char *name) {
  char path[1024];
  snprintf(path, sizeof path, "%s/%s.png", out, name);
  CHECK(rk_window_snapshot(w, path), "write %s", path);
}

static rk_window *window(float w, float h) {
  rk_window_desc d = { .size = sizeof d, .title = "test", .width = w, .height = h };
  rk_window *win = rk_window_create(&d);
  return win;
}

/* takes content */
static void show(rk_window *w, rk_view *content, const char *title) {
  rk_window_show(w, rk_controller_create_with_view(content, title));
  rk_app_run_for(50);
}

static void done(rk_window *w) { rk_window_close(w); }

/* a column with the gap and padding a test measures against */
static rk_view *col(float gap, float pad) {
  rk_view *v = rk_vstack();
  rk_view_set_gap(v, gap);
  rk_view_set_padding(v, (rk_insets){ pad, pad, pad, pad });
  return v;
}

/* Tokens, easing ------------------------------------------------------------------------------------------------- */

static void test_tokens(void) {
  CHECK(rk_color_of(RK_ROLE_BG) == 0xfaf8f4ffu, "light bg %08x", rk_color_of(RK_ROLE_BG));
  CHECK(rk_color_of(RK_ROLE_INFO_TILE) == 0x73a4f3ffu, "info tile");
  CHECK(rk_metric_of(RK_TILE_UNIT) == 150, "tile unit");
  CHECK(rk_metric_of(RK_CONTROL_HEIGHT) == 32, "compact control height on a desktop: %g", rk_metric_of(RK_CONTROL_HEIGHT));
  rk_app_set_density(RK_DENSITY_COMFORTABLE);
  CHECK(rk_metric_of(RK_CONTROL_HEIGHT) == 44, "comfortable control height");
  rk_app_set_density(RK_DENSITY_SYSTEM);
  CHECK(rk_duration_of(RK_DURATION_SMALL) == 250, "short");
  rk_app_set_motion(RK_MOTION_PREF_OFF);
  CHECK(rk_duration_of(RK_DURATION_SMALL) == 0 && rk_duration_of(RK_TIMING_TOAST) == 5000, "reduced motion zeroes motion, keeps timings");
  rk_app_set_motion(RK_MOTION_PREF_SYSTEM);
  rk_app_set_theme(RK_THEME_DARK);
  CHECK(rk_color_of(RK_ROLE_BG) == 0x1b1916ffu, "dark bg");
  rk_app_set_theme(RK_THEME_SYSTEM);
  /* the curves half way, worked out from their rules (docs/motion.md): 1 - (1 + 7t)e^-7t, 1 - e^-7t, t^2 */
  CHECK(CLOSE_TO(rk__ease(rk__ease_base, 0.5f), 0.8704f, 0.012), "ease-base 0.5 = %f", rk__ease(rk__ease_base, 0.5f));
  CHECK(rk__ease(rk__ease_base, 0) == 0 && rk__ease(rk__ease_base, 1) == 1, "ease ends");
  CHECK(CLOSE_TO(rk__ease(rk__ease_landing, 0.5f), 0.9707f, 0.01), "ease-landing is a run-out, 1 - e^-7t: %f half way", rk__ease(rk__ease_landing, 0.5f));
  CHECK(CLOSE_TO(rk__ease(rk__ease_out, 0.5f), 0.25f, 0.002), "ease-out 0.5 = %f", rk__ease(rk__ease_out, 0.5f));
  /* the names that left are the new ones for one release */
  CHECK(RK_ROLE_TEXT_LOW == RK_ROLE_LINE && RK_ROLE_TEXT_MEDIUM == RK_ROLE_TEXT_FAINT && RK_ROLE_TEXT_HIGH == RK_ROLE_TEXT_QUIET && RK_ROLE_SHADING == RK_ROLE_BEHIND, "the roles' old names");
  CHECK(RK_DURATION_SHORT == RK_DURATION_SMALL && RK_DURATION_MODERATE == RK_DURATION_PART && RK_DURATION_LONG == RK_DURATION_WHOLE, "the durations' old names");
  rk_app_set_motion(RK_MOTION_PREF_ON);
  CHECK(rk_duration_of(RK_DURATION_SMALL) == 250 && rk_duration_of(RK_DURATION_PART) == 400 && rk_duration_of(RK_DURATION_WHOLE) == 600, "250, 400 and 600 ms, as before");
  rk_app_set_motion(RK_MOTION_PREF_SYSTEM);
  rk_app_set_theme(RK_THEME_LIGHT);
  CHECK(rk_color_of(RK_ROLE_TEXT_QUIET) == 0x554e45ffu && rk_color_of(RK_ROLE_TEXT_FAINT) == 0x6a6258ffu && rk_color_of(RK_ROLE_LINE) == 0xd8d0c3ffu, "the quiet text, the faint text and the line, as before");
  CHECK(rk_color_of(RK_ROLE_HOVER) == 0x1f1a141au && rk_color_of(RK_ROLE_HOVER_FILL) == 0xfaf8f41au, "the veil on a ground is ink, the one on a fill is the ground");
  rk_app_set_theme(RK_THEME_SYSTEM);
  CHECK(rk_version() == RK_VERSION, "version");
}

/* Raster ---------------------------------------------------------------------------------------------------------- */

static uint32_t px(rk_bitmap *b, int x, int y) { return b->px[(size_t)y * b->stride + x]; }

static void test_raster(void) {
  rk_bitmap *b = rk__bitmap_create(20, 20);
  rk_irect all = { 0, 0, 20, 20 };
  rk__fill_rect(b, all, 2.5f, 2, 10, 10, 0xff000000u);
  CHECK((px(b, 2, 5) >> 24) >= 126 && (px(b, 2, 5) >> 24) <= 129, "half-covered edge pixel: %u", px(b, 2, 5) >> 24);
  CHECK((px(b, 5, 5) >> 24) == 255 && px(b, 12, 5) == 0, "inside solid, outside empty");
  rk__bitmap_clear(b, 0);
  rk_path p = { 0 };
  rk__path_move(&p, 2.5f, 2); rk__path_line(&p, 10, 2); rk__path_line(&p, 10, 10); rk__path_line(&p, 2.5f, 10); rk__path_close(&p);
  rk__path_fill(b, all, &p, 0xff000000u);
  CHECK((px(b, 2, 5) >> 24) >= 126 && (px(b, 2, 5) >> 24) <= 129 && (px(b, 5, 5) >> 24) == 255, "path coverage equals the rect's: %u", px(b, 2, 5) >> 24);
  /* two strokes over each other add up and clamp, never cancel */
  rk__bitmap_clear(b, 0);
  rk__path_reset(&p);
  float a[4] = { 2, 10, 18, 10 }, c[4] = { 10, 2, 10, 18 };
  rk__path_stroke(&p, a, 2, false, 2, false);
  rk__path_stroke(&p, c, 2, false, 2, false);
  rk__path_fill(b, all, &p, 0xff000000u);
  CHECK((px(b, 10, 10) >> 24) == 255 && (px(b, 9, 9) >> 24) == 255, "crossing strokes stay solid");
  rk__path_free(&p);
  rk__bitmap_free(b);
  CHECK(rk__pm(0xff000080u, 1) == 0x80800000u, "premultiplied: %08x", rk__pm(0xff000080u, 1));
  int first, count;
  CHECK(rk__icon_find("archive", &first, &count) && count > 0 && !rk__icon_find("nope", &first, &count), "icons by name");
}

/* Text ------------------------------------------------------------------------------------------------------------ */

static void test_text(void) {
  rk_textfmt f = rk__textfmt(RK_TEXT_BODY, 0);
  CHECK(f.size == 15 && f.weight == 400 && CLOSE_TO(f.line, 1.5, 1e-6), "body style");
  float av = rk__text_width("AV", -1, &f), a = rk__text_width("A", -1, &f), v = rk__text_width("V", -1, &f);
  CHECK(av < a + v - 0.3f, "kerning pulls A and V together: %f vs %f", av, a + v);
  rk_textfmt s = rk__textfmt(RK_TEXT_STAT, 1280);
  CHECK(CLOSE_TO(rk__text_width("1", -1, &s), rk__text_width("8", -1, &s), 1e-3), "tabular figures in a stat");
  CHECK(CLOSE_TO(s.size, RK_CLAMP(0.028f * 1280, 30.0f, 48.0f), 1e-3), "fluid stat size: %f", s.size);
  int n;
  rk_line *lines = rk__text_lines("A tile's whole area is one fill, and the fill is its status.", &f, 160, &n);
  CHECK(n >= 3, "wraps: %d lines", n);
  for (int i = 0; i < n; i++) CHECK(lines[i].width <= 160.5f, "line %d fits: %f", i, lines[i].width);
  free(lines);
  char many[4000] = "";
  for (int i = 0; i < 300; i++) strcat(many, "line\n");
  CHECK(rk__text_wrap_size(many, &f, 0, NULL) == 300, "300 lines, every one of them");
  rk_size m = rk_text_measure("one line", RK_TEXT_SMALL, 0);
  CHECK(CLOSE_TO(m.h, 13 * 1.35, 1e-3), "one line's height: %f", m.h);
}

static int measured;
static float counted_width(const char *s, const rk_textfmt *f) { measured++; return rk__text_width(s, -1, f); }
static int counted_int(int v) { measured++; return v; }
static double counted_double(double v) { measured++; return v; }

static void test_min_max_evaluate_once(void) {
  rk_textfmt f = rk__textfmt(RK_TEXT_BODY, 0);
  /* the shape of the toggle's word room: the widest of two measured words, at least a minimum */
  measured = 0;
  float room = RK_MAX(2.2f * f.size, RK_MAX(counted_width("on", &f), counted_width("off", &f)));
  CHECK(measured == 2, "the widest of two words measures each once: %d", measured);
  CHECK(room >= 2.2f * f.size, "the room keeps its minimum: %f", room);
  measured = 0;
  (void)RK_MAX(0.0f, counted_width("a", &f));
  (void)RK_MIN(counted_width("a", &f), 1000.0f);
  (void)RK_CLAMP(counted_width("a", &f), 0.0f, 1.0f);
  CHECK(measured == 3, "max, min and clamp measure once each: %d", measured);
  measured = 0;
  CHECK(RK_MIN(counted_int(3), counted_int(5)) == 3 && RK_MAX(counted_int(3), 5) == 5 && RK_CLAMP(counted_int(9), 0, 4) == 4, "ints");
  CHECK(measured == 4, "ints are evaluated once: %d", measured);
  measured = 0;
  CHECK(RK_MAX(0.0, counted_double(-2.0)) == 0.0 && RK_MIN(counted_double(1.5), 2.0) == 1.5, "doubles");
  CHECK(measured == 2, "doubles are evaluated once: %d", measured);
  CHECK(sizeof(RK_MAX(1.0f, 2)) == sizeof(float) && sizeof(RK_MAX(1, 2)) == sizeof(int) && sizeof(RK_MAX(1.0, 2.0f)) == sizeof(double), "the result keeps the type of the arguments");
  CHECK(RK_MAX(0.5f, 0) == 0.5f && RK_MIN(-0.5f, 0) == -0.5f && RK_CLAMP(0.25f, 0, 1) == 0.25f, "a float mixed with an int stays a float");
}

static void test_min_max_unsigned(void) {
  CHECK(RK_MIN((size_t)-1, (size_t)1) == 1 && RK_MAX((size_t)-1, (size_t)1) == (size_t)-1, "the largest size_t stays the largest");
  CHECK(RK_MIN((unsigned)-1, 1u) == 1u && RK_CLAMP((unsigned)-1, 0u, 7u) == 7u, "the largest unsigned stays the largest");
  CHECK(RK__GENERIC_EXT _Generic(RK_MIN((size_t)1, (size_t)2), size_t: 1, default: 0), "the minimum of two sizes is a size");
  CHECK(RK__GENERIC_EXT _Generic(RK_MAX(1u, 2u), unsigned int: 1, default: 0), "the maximum of two unsigned is unsigned");
  struct { char guard[8]; char out[16]; } b = { "GGGGGGG", "" };
  size_t n = rk_format_number(b.out, SIZE_MAX, 1234.5, false);
  CHECK(n == 7 && !strcmp(b.out, "1,234.5") && !strcmp(b.guard, "GGGGGGG"), "the largest size writes nothing before the text: %s %s", b.out, b.guard);
}

/* Layout---------------------------------------------------------------------------------------------------------- */

static void test_layout(void) {
  rk_window *w = window(800, 600);
  rk_view *root = col(8, 16);
  rk_view *row = rk_add(root, rk_hstack());
  rk_view_set_gap(row, 10);
  rk_view_set_align(row, RK_ALIGN_START, RK_ALIGN_STRETCH);    /* as a plain view: children fill its height */
  rk_view *a = rk_add(row, rk_view_create()), *b = rk_add(row, rk_view_create());
  rk_view_set_size(a, 100, 40);
  rk_view_set_grow(b, 1); rk_view_set_min_size(b, 0, 40);
  rk_view *grid = rk_add(root, rk_tile_grid());
  rk_view *big = rk_add(grid, rk_tile(NULL, NULL));
  rk_view *t1 = rk_add(grid, rk_tile(NULL, NULL)), *t2 = rk_add(grid, rk_tile(NULL, NULL)), *t3 = rk_add(grid, rk_tile(NULL, NULL));
  rk_tile_set_status(big, RK_STATUS_INFO, NULL);
  rk_view_set_span(big, 2, 2);
  rk_view_set_size(grid, 3 * 150 + 2 * 8, 0);
  show(w, root, "layout");
  rk_rect fb = rk_view_frame(b), fa = rk_view_frame(a);
  CHECK(fa.w == 100 && fb.x == 110 && CLOSE_TO(fb.w, 800 - 32 - 110, 0.01), "row: fixed then grow (%g %g)", fb.x, fb.w);
  CHECK(rk_view_frame(t1).x == 316 && rk_view_frame(t1).y == 0, "dense: the first small tile beside the big one");
  CHECK(rk_view_frame(t2).x == 316 && rk_view_frame(t2).y == 158, "dense: the second below it");
  CHECK(rk_view_frame(t3).x == 0 && rk_view_frame(t3).y == 316, "dense: the third in the next row");
  CHECK(rk_view_frame(grid).h == 3 * 150 + 2 * 8, "grid height: %g", rk_view_frame(grid).h);
  /* a resize in a REFLOW block glides: half way, the tile is between its sizes and its content is faded */
  rk_animate_begin(RK_MOTION_REFLOW);
  rk_view_set_span(t1, 2, 1);
  rk_animate_commit();
  CHECK(rk_view_frame(t1).w == 308, "model frame at once: %g", rk_view_frame(t1).w);
  rk_app_run_for(150);
  CHECK(t1->pframe.w > 150 && t1->pframe.w < 308, "presented frame between: %g", t1->pframe.w);
  CHECK(t1->content_alpha == 0, "content faded while it resizes");
  rk_app_run_for(400);
  CHECK(t1->pframe.w == 308 && t1->content_alpha == 1, "settled: %g", t1->pframe.w);
  /* LEAVE: the view leaves first, then the rest close up */
  rk_animate_begin(RK_MOTION_LEAVE);
  rk_view_remove(t2);
  rk_animate_commit();
  CHECK(rk_view_count(grid) == 4 && t2->leaving, "still there while it leaves");
  rk_app_run_for(600);
  CHECK(rk_view_count(grid) == 3, "gone after it left");
  done(w);
}

/* A control in a one-line row has no path: it fades in once the others have made room, and fades out. */
static void test_bar_motion(void) {
  rk_window *w = window(600, 200);
  rk_view *root = col(16, 32), *bar = rk_add(root, rk_hstack());
  rk_view *one = rk_add(bar, rk_button("one", NULL, NULL)), *three = rk_add(bar, rk_button("three", NULL, NULL));
  (void)one;
  show(w, root, "bar");
  float x0 = three->frame.x;
  rk_animate_begin(RK_MOTION_ENTER);
  rk_view *two = rk_insert(bar, rk_button("two", NULL, NULL), 1);
  rk_animate_commit();
  rk_app_run_for(200);
  CHECK(three->frame.x > x0 && three->pframe.x > x0 && three->pframe.x < three->frame.x, "its neighbour glides to make room (%g)", three->pframe.x);
  CHECK(two->popacity == 0 && two->ptransform.translate_y == 0, "the new control waits unseen while it does, with no path (%g)", two->popacity);
  rk_app_run_for(300);
  CHECK(two->popacity > 0 && two->popacity < 1 && two->ptransform.translate_y == 0, "then fades in where it stands (%g)", two->popacity);
  rk_app_run_for(400);
  CHECK(two->popacity == 1 && !two->entering, "and is there");
  rk_animate_begin(RK_MOTION_LEAVE);
  rk_view_remove(two);
  rk_animate_commit();
  rk_app_run_for(80);
  CHECK(two->leaving && two->popacity < 1 && two->ptransform.translate_x == 0, "leaving, it only fades (%g)", two->ptransform.translate_x);
  rk_app_run_for(600);
  CHECK(rk_view_count(bar) == 2, "and is gone");
  done(w);
}

/* A panorama never ends flush on a section edge: at every window width the edge falls inside a section, space-xl from
   either of its ends, the gap changed as little as that takes and never below space-m; when everything fits, the gap
   is space-xl. A new gap keeps the section in sight. */
static void test_panorama_edge(void) {
  rk_window *w = window(1000, 500);
  rk_controller *pano = rk_panorama();
  for (int i = 0; i < 4; i++) rk_panorama_add(pano, "section", col(16, 0), 0);
  rk_window_show(w, pano);
  rk_app_run_for(50);
  panorama *p = pano->impl;
  float xl = rk_metric_of(RK_SPACE_XL), m = rk_metric_of(RK_SPACE_M), sw = section_width(&p->secs[0]);
  int bad = 0, changed = 0, fits = 0, worst = 0;
  for (float width = 700; width <= 2500; width += 5) {
    rk_window_set_size(w, width, 500);
    rk_app_run_for(1);
    float W = rk_controller_view(pano)->frame.w, edge = W - xl, gap = p->secs[1].x - p->secs[0].x - sw;
    bool fit = p->secs[3].x + sw - xl <= edge + 1, inside = false;
    for (int i = 0; i < 4; i++) { float x = p->secs[i].x - xl; if (x + xl <= edge + 0.5f && edge - 0.5f <= x + sw - xl) inside = true; }
    if (fit) { fits++; if (gap < m || gap > xl) bad++; continue; }   /* a last section cut by less than space-xl may fit */
    if (!inside || gap < m || p->secs[2].x - p->secs[1].x - sw != gap) bad++;
    if (gap != xl) { changed++; worst = RK_MAX(worst, (int)fabsf(gap - xl)); }
  }
  CHECK(bad == 0 && changed > 0 && fits > 0, "the edge always falls inside a section, the gaps even (%d wrong, %d widths changed, by %d px at most)", bad, changed, worst);
  CHECK(worst <= (int)(2 * xl), "the gap changes by little: %d px at most", worst);
  /* the edge would fall in the gap after the second section: the gap grows until the second reaches space-xl past it */
  rk_window_set_size(w, 1000, 500);
  rk_app_run_for(1);
  pano_select(p, 1);
  rk_app_run_for(800);
  float W0 = rk_controller_view(pano)->frame.w;
  rk_window_set_size(w, (2 * sw + xl + 8) + xl + (1000 - W0), 500);   /* the edge 8 px into the gap after the second */
  rk_app_run_for(1);
  float W = rk_controller_view(pano)->frame.w, gap = p->secs[1].x - p->secs[0].x - sw;
  CHECK(gap != xl && pano_inside(p, W - xl, gap), "flush, the gap changes (%g)", gap);
  CHECK(CLOSE_TO(rk_controller_view(pano)->value, p->secs[1].x - xl, 0.5), "and the section in sight stays (%g, %g)", rk_controller_view(pano)->value, p->secs[1].x - xl);
  done(w);
}

/* Sent back while its title still travels: the title stands where it is seen, at the size it has there, and goes home. */
static void test_carry_sent_back(rk_window *w, rk_controller *pc, rk_view *part) {
  places *pl = pc->impl;
  rk_view *there = col(16, 0);
  rk_add(there, rk_label("Another title", RK_TEXT_TITLE));
  rk_add(there, rk_label("A line of its own.", RK_TEXT_BODY));
  w->activated = part;
  rk_window_focus(w, part);
  rk_places_go(pc, rk_controller_create_with_view(there, "another"));
  double t0 = rk_app_now();
  while (!(pl->carry && pl->carry->b) && rk_app_now() - t0 < 2000) rk_app_run_for(8);
  rk_app_run_for(150);
  rk_rect seen = carry_at(pl->carry, pl->carry->layer->pvalue), start = pl->carry->ra, end = pl->carry->rb;
  CHECK(seen.h > start.h + 1 && seen.h < end.h - 1, "the title is on its way (%g between %g and %g)", seen.h, start.h, end.h);
  rk_places_back(pc);
  carry *cr = pl->carry;
  CHECK(cr && !cr->b && cr->ra.x == seen.x && cr->ra.y == seen.y && fabsf(cr->sa * end.h - seen.h) < 0.01f, "sent back, it stands where it was seen, no larger (%g, %g px)", cr ? cr->ra.y : -1, cr ? cr->sa * end.h : -1);
  rk_app_run_for(1800);
  CHECK(!pl->carry && w->carries->nkids == 0 && rk_places_depth(pc) == 1, "and is home again, nothing left");
}

/* A carried title (motion.md): the opened part's title stands while its place leaves, travels into the new place's
   title and lands on it, the rest of the new place arriving from the middle of the travel; back, the other way. */
static void test_carry(void) {
  rk_window *w = window(800, 600);
  rk_view *home = col(16, 0), *part = rk_add(home, col(4, 8));
  rk_view *name = rk_add(part, rk_label("Nightly import", RK_TEXT_GROUP));
  rk_add(part, rk_label("failed twice this week", RK_TEXT_META));
  for (int i = 0; i < 3; i++) rk_add(home, rk_label("A line of the home place.", RK_TEXT_BODY));
  rk_view_set_carry(name, true);
  part->focusable = true;
  rk_controller *pc = rk_places(rk_controller_create_with_view(home, "home"));
  rk_window_show(w, pc);
  rk_app_run_for(50);
  rk_view *there = col(16, 0), *title = rk_add(there, rk_label("Nightly import", RK_TEXT_TITLE));
  rk_view *rows = rk_add(there, rk_rows());
  rk_rows_add(rows, "Last run", "2:14", RK_STATUS_ERROR);
  rk_window_focus(w, part);
  w->activated = part;
  rk_rect from = rk__window_rect(name);
  rk_places_go(pc, rk_controller_create_with_view(there, "nightly"));
  places *pl = pc->impl;
  rk_app_run_for(30);
  CHECK(pl->carry && name->popacity == 0 && !pl->carry->to, "leaving, the title stands as a picture while its place leaves");
  double t0 = rk_app_now();
  while (pl->carry && !pl->carry->to && rk_app_now() - t0 < 2000) rk_app_run_for(8);
  CHECK(pl->carry && pl->carry->to == title && title->popacity == 0, "then it travels to the new place's title");
  rk_app_run_for(100);
  float t = pl->carry ? pl->carry->layer->pvalue : -1;
  rk_view *row = rows->nkids ? rows->kids[0] : rows;              /* a part: the rows come one by one */
  CHECK(t > 0.1f && t < 0.5f && row->popacity == 0 && row->ptransform.translate_x == RK_TOK_ARRIVE_DISTANCE, "the rest wait for the middle of the travel (%g, %g)", t, row->ptransform.translate_x);
  rk_app_run_for(1500);
  rk_rect to = rk__window_rect(title);
  CHECK(!pl->carry && title->popacity == 1 && name->popacity == 1 && w->carries->nkids == 0, "it lands, and the title is the place's own; nothing is left");
  CHECK(fabsf(to.y - from.y) > 0 || fabsf(to.x - from.x) > 0, "it went somewhere");
  rk_places_back(pc);
  rk_app_run_for(30);
  CHECK(pl->carry && title->popacity == 0, "back, the place's title stands");
  rk_app_run_for(1800);
  CHECK(!pl->carry && name->popacity == 1 && w->carries->nkids == 0, "and travels into the part that opened it");   /* the place it left is gone, title and all */
  test_carry_sent_back(w, pc, part);
  rk_app_set_motion(RK_MOTION_PREF_OFF);
  w->activated = part;
  rk_places_go(pc, rk_controller_create_with_view(col(16, 0), "plain"));
  CHECK(!pl->carry && name->popacity == 1, "reduced motion: nothing travels");
  rk_app_set_motion(RK_MOTION_PREF_SYSTEM);
  rk_app_run_for(100);
  done(w);
}

/* A gesture hint: nudge-distance the gesture's way, then back to rest; nothing under reduced motion. */
static void test_nudge(void) {
  rk_window *w = window(600, 400);
  rk_view *root = col(8, 16), *grid = rk_add(root, rk_tile_grid()), *t = rk_add(grid, rk_tile("3", "swipe to dismiss"));
  show(w, root, "nudge");
  rk_view_nudge(t, -1, 0);
  rk_app_run_for(60);
  CHECK(t->ptransform.translate_x < -RK_TOK_NUDGE_DISTANCE / 2 && t->ptransform.translate_y == 0, "quick away, the gesture's way (%g)", t->ptransform.translate_x);
  rk_app_run_for(rk_duration_of(RK_DURATION_SMALL));
  CHECK(t->ptransform.translate_x > -RK_TOK_NUDGE_DISTANCE && t->ptransform.translate_x < 0, "on its way back (%g)", t->ptransform.translate_x);
  rk_app_run_for(rk_duration_of(RK_DURATION_SMALL));
  CHECK(t->ptransform.translate_x == 0 && t->anims == 0, "and rests where it was, without a bounce (%g)", t->ptransform.translate_x);
  float lo = 0;
  rk_view_nudge(t, 0, 1);
  for (int i = 0; i < 40; i++) { rk_app_run_for(16); lo = RK_MIN(lo, t->ptransform.translate_y); }
  CHECK(lo >= 0 && t->ptransform.translate_y == 0, "down and back, never past its rest (%g)", lo);
  rk_app_set_motion(RK_MOTION_PREF_OFF);
  rk_view_nudge(t, 1, 0);
  CHECK(t->ptransform.translate_x == 0 && t->anims == 0, "reduced motion: no hint");
  rk_app_set_motion(RK_MOTION_PREF_SYSTEM);
  done(w);
}

/* Input ----------------------------------------------------------------------------------------------------------- */

static int activations;
static void on_activate(rk_view *v, void *u) { (void)v; (void)u; activations++; }

static void click(rk_window *w, rk_point p, double hold) {
  rk_event e = { sizeof e, RK_EVENT_POINTER_DOWN, 0, p, 0, 0, 0, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &e);
  rk_app_run_for(hold);
  e.type = RK_EVENT_POINTER_UP;
  rk_window_inject(w, &e);
}

static void key(rk_window *w, uint32_t k, uint32_t mods) {
  rk_event e = { sizeof e, RK_EVENT_KEY_DOWN, 0, { 0, 0 }, 0, 0, 0, k, mods, NULL, NULL, 0 };
  rk_window_inject(w, &e);
}

static void test_input(void) {
  rk_window *w = window(800, 600);
  rk_view *root = col(8, 16);
  rk_view *grid = rk_add(root, rk_tile_grid());
  rk_view *t = rk_add(grid, rk_tile("0", "presses"));
  rk_tile_set_status(t, RK_STATUS_WARNING, NULL);
  rk_view_on_activate(t, on_activate, NULL);
  rk_view *b = rk_add(root, rk_button("go", on_activate, NULL));
  show(w, root, "input");
  rk_rect r = rk__window_rect(t);
  /* pressed near the top left, the tile tilts there: that edge goes back */
  rk_event e = { sizeof e, RK_EVENT_POINTER_DOWN, 0, { r.x + 10, r.y + 10 }, 0, 0, 0, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &e);
  rk_app_run_for(120);
  CHECK(t->ptransform.rotate_x > 4 && t->ptransform.rotate_y < -4 && CLOSE_TO(t->ptransform.scale_x, 0.97, 0.001), "press pose %g %g %g", t->ptransform.rotate_x, t->ptransform.rotate_y, t->ptransform.scale_x);
  /* released a little outside the tile: the widened hit area still counts it */
  e.type = RK_EVENT_POINTER_UP; e.position = (rk_point){ r.x - 8, r.y + 10 };
  rk_window_inject(w, &e);
  CHECK(activations == 1, "activated on release (%d)", activations);
  rk_app_run_for(400);
  CHECK(t->ptransform.scale_x == 1 && t->ptransform.rotate_x == 0, "back at rest");
  /* the keyboard: Tab reaches the tile, then the button; Enter presses and activates after the sink */
  rk_window_focus(w, NULL);                                   /* the click focused the tile; start from nothing */
  key(w, RK_KEY_TAB, 0);
  CHECK(rk_window_focused(w) == t && w->focus_visible, "Tab focuses the tile");
  key(w, RK_KEY_TAB, 0);
  CHECK(rk_window_focused(w) == b, "then the button");
  key(w, RK_KEY_TAB, RK_MOD_SHIFT);
  CHECK(rk_window_focused(w) == t, "Shift+Tab goes back");
  key(w, RK_KEY_ENTER, 0);
  CHECK(activations == 1, "Enter: the tile sinks first");
  rk_app_run_for(150);
  CHECK(activations == 2, "then activates (%d)", activations);
  /* a peek runs inside the tile */
  rk_view_transition(t, RK_TRANSITION_PEEK);
  rk_tile_set_stat(t, "1", "press");
  rk_app_run_for(150);
  CHECK(t->transition == RK_TRANSITION_PEEK + 1 && t->transition_t > 0.2f && t->transition_t < 0.6f, "peek running: %g", t->transition_t);
  shot(w, "motion-peek");
  rk_app_run_for(400);
  CHECK(t->transition == 0 && !t->snapshot, "peek done");
  done(w);
}

/* Navigation ------------------------------------------------------------------------------------------------------ */

static rk_controller *places_for_test;
static void go_place(rk_view *v, void *u) {
  (void)v; (void)u;
  rk_view *p = col(16, 0);                                     /* the place sets it in */
  rk_add(p, rk_label("A place", RK_TEXT_TITLE));
  rk_view *rows = rk_add(p, rk_rows());
  rk_rows_add(rows, "Nightly import", NULL, RK_STATUS_ERROR);
  rk_rows_add(rows, "schema.sql", "4 kB", RK_STATUS_NONE);
  rk_places_go(places_for_test, rk_controller_create_with_view(p, "a place"));
}

/* Scrolling glides: it starts gently, never overshoots, keeps its speed when the target moves on, and comes to rest in
   about the time it was given. */
static void test_spring(void) {
  rk_window *w = window(400, 300);
  rk_view *v = rk_view_create();
  rk_view_set_size(v, 100, 100);
  rk_retain(v);
  show(w, v, "spring");
  v->pvalue = 0;
  rk__animate_spring(v, RK_PROP_VALUE, 1000, 500);
  float prev = 0, prev_step = 0, max_step = 0, max_jerk = 0;
  bool monotonic = true;
  double t0 = rk_app_now();
  rk_app_run_for(1000.0 / 60);
  CHECK(v->pvalue > 0 && v->pvalue < 40, "it sets off gently (%.1f after one frame)", v->pvalue);
  while (rk__anim_running() && rk_app_now() - t0 < 2000) {
    float step = v->pvalue - prev;
    if (step < -0.01f || v->pvalue > 1000.01f) monotonic = false;
    max_step = RK_MAX(max_step, step);
    if (prev_step > 0) max_jerk = RK_MAX(max_jerk, fabsf(step - prev_step));
    prev_step = step; prev = v->pvalue;
    rk_app_run_for(1000.0 / 60);
  }
  double took = rk_app_now() - t0;
  CHECK(monotonic, "no overshoot");
  CHECK(v->pvalue == 1000, "it lands exactly (%.2f)", v->pvalue);
  CHECK(took > 450 && took < 700, "it rests in about the time given (%.0f ms for 500, a long way)", took);
  CHECK(max_jerk < 0.25f * max_step, "speed changes smoothly frame to frame (jerk %.1f, top step %.1f)", max_jerk, max_step);
  /* a second wheel step while moving: no stop, no jump */
  v->pvalue = 0;
  rk__animate_spring(v, RK_PROP_VALUE, 48, 260);
  rk_app_run_for(80);
  float before = v->pvalue;
  rk_app_run_for(1000.0 / 60);
  float speed = v->pvalue - before;
  rk__animate_spring(v, RK_PROP_VALUE, 96, 260);
  before = v->pvalue;
  rk_app_run_for(1000.0 / 60);
  CHECK(v->pvalue - before >= speed * 0.8f, "a new target keeps the speed (%.2f, was %.2f)", v->pvalue - before, speed);
  rk_app_run_for(600);
  CHECK(v->pvalue == 96 && !rk__anim_running(), "and rests at the new target (%.2f)", v->pvalue);
  rk_release(v);
  done(w);
}

/* The API's one rule: what is added belongs to the tree. Nothing to release, nothing left over. */
static int logged;                                             /* misuse the library reported (rk_app_set_log) */
static char logged_last[256];
static void test_log(rk_log_level level, const char *message, void *user) { (void)level; (void)user; logged++; snprintf(logged_last, sizeof logged_last, "%s", message); if (getenv("RK_TEST_LOG")) fprintf(stderr, "log: %s\n", message); }
static int pressed_count;
static void count_press(rk_view *v, void *u) { (void)v; (void)u; pressed_count++; }

/* Text: where lines may break (CJK between characters, kinsoku), and a face for what Figtree lacks. */
static int breaks(const char *s, int *at, int max) {
  int n = 0, len = (int)strlen(s);
  for (int i = 0; i < len && n < max;) { i = rk__text_next_break(s, i, len); at[n++] = i; }
  return n;
}

static void test_fonts(void) {
  int at[16], n;
  n = breaks("two words-here", at, 16);
  CHECK(n == 3 && at[0] == 4 && at[1] == 10 && at[2] == 14, "Latin: after spaces and hyphens (%d: %d %d %d)", n, at[0], at[1], at[2]);
  n = breaks("\xe6\xbc\xa2\xe5\xad\x97\xe3\x80\x82\xe3\x81\x8b", at, 16);   /* 漢字。か */
  CHECK(n == 3 && at[0] == 3 && at[1] == 9 && at[2] == 12, "CJK: between characters, never before 。 (%d: %d %d %d)", n, at[0], at[1], at[2]);
  n = breaks("\xe3\x81\x82\xe3\x80\x8c\xe3\x81\x84", at, 16);   /* あ「い */
  CHECK(n == 2 && at[0] == 3 && at[1] == 9, "nor after 「 (%d: %d %d)", n, at[0], at[1]);
  n = breaks("Rekta \xed\x95\x9c\xea\xb8\x80", at, 16);   /* Rekta 한글 */
  CHECK(n == 3 && at[0] == 6 && at[1] == 9 && at[2] == 12, "Latin, then Hangul (%d: %d %d %d)", n, at[0], at[1], at[2]);
  rk_textfmt f = rk__textfmt(RK_TEXT_BODY, 0);
  const char *jp = "\xe6\x97\xa5\xe6\x9c\xac\xe8\xaa\x9e\xe3\x81\xae\xe6\x96\x87\xe7\xab\xa0\xe3\x81\xaf\xe7\xa9\xba\xe7\x99\xbd\xe3\x81\xaa\xe3\x81\x97\xe3\x81\xa7\xe6\x8a\x98\xe3\x82\x8a\xe8\xbf\x94\xe3\x81\x99\xe3\x80\x82";
  float one = rk__text_width("\xe6\x97\xa5", -1, &f);
  rk_line *lines = rk__text_lines(jp, &f, one * 5.5f, &n);
  bool fit = n > 2;
  for (int i = 0; i < n; i++) fit = fit && lines[i].width <= one * 5.5f + 0.5f && lines[i].len % 3 == 0;
  CHECK(fit, "Japanese without spaces wraps at the width, a character at a time (%d lines)", n);
  CHECK(!memcmp(jp + lines[n - 1].start + lines[n - 1].len - 3, "\xe3\x80\x82", 3) && lines[n - 1].len > 3, "and 。 never starts a line");
  free(lines);

  /* a face for what Figtree lacks: any font this system has that has one of these */
  static const char *const files[] = { "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/TTF/DejaVuSans.ttf", "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
                                       "C:\\Windows\\Fonts\\seguisym.ttf", "C:\\Windows\\Fonts\\arial.ttf", "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
                                       "/System/Library/Fonts/Apple Symbols.ttf" };
  static const int wanted[] = { 0x2211, 0x221e, 0x2318, 0x2603, 0xd55c, 0x6f22 };   /* ∑ ∞ ⌘ ☃ 한 漢 */
  font *figtree = font_for(400);
  const char *file = NULL;
  for (size_t i = 0; i < sizeof files / sizeof *files && !file; i++) { FILE *t = fopen(files[i], "rb"); if (t) { fclose(t); file = files[i]; } }
  if (!file) { printf("  (no font to fall back on here: the fallback checks are skipped)\n"); return; }
  CHECK(rk_app_add_font(file), "an app's font is taken (%s)", file);
  int cp = 0;
  for (size_t i = 0; i < sizeof wanted / sizeof *wanted && !cp; i++)
    if (!stbtt_FindGlyphIndex(&figtree->info, wanted[i]) && face_has(&fonts[RK_FONT_FILE_COUNT], wanted[i])) cp = wanted[i];
  if (!cp) { printf("  (%s has none of the characters Figtree lacks: skipped)\n", file); return; }
  unsigned char u[5] = { 0 };
  rk__utf8_put(u, cp);
  int g = 0, gb = 0;
  font *face = fallback_for(cp, 400, &g), *bold = fallback_for(cp, 600, &gb);
  CHECK(face == &fonts[RK_FONT_FILE_COUNT] && g && bold == face, "U+%04X comes from it, at any weight", cp);
  rk_window *w = window(200, 80);
  rk_view *l = rk_label((const char *)u, RK_TEXT_TITLE);
  show(w, l, "fallback");
  rk_app_run_for(50);
  rk_bitmap *b = w->fb;
  rk_rect r = rk__window_rect(l);
  int ink = 0;
  for (int y = (int)r.y; b && y < (int)(r.y + r.h) && y < b->h; y++)
    for (int x = (int)r.x; x < (int)(r.x + r.w) && x < b->w; x++) if ((b->px[y * b->stride + x] & 0xff) < 0x80) ink++;
  CHECK(ink > 20, "and is drawn (%d dark pixels)", ink);
  CHECK(!rk_app_add_font("/no/such/font.ttf"), "a file that is not there is refused");
  done(w);
}

/* Disabled means it: no press, no Enter, no value; Tab passes it by unless it has a tooltip, its reason, which then
   shows on focus; a disabled column disables what it holds. A tooltip comes after tip-delay under the pointer. */
static void test_enabled(void) {
  rk_window *w = window(600, 400);
  rk_view *page = col(16, 16);
  rk_view *b = rk_add(page, rk_button("send", count_press, NULL));
  rk_view *plain = rk_add(page, rk_button("plain", count_press, NULL));
  rk_view *group = rk_add(page, rk_vstack());
  rk_view *chk = rk_add(group, rk_check("done", false));
  show(w, page, "enabled");
  int before = pressed_count;
  rk_view_set_enabled(b, false);
  CHECK(!rk_view_is_enabled(b) && rk_view_is_enabled(plain), "rk_view_is_enabled");
  rk_view_tap(b);
  rk_window_focus(w, b);
  rk_window_key(w, RK_KEY_ENTER);
  rk_app_run_for(200);
  CHECK(pressed_count == before, "a disabled button fires neither on a click nor on Enter (%d)", pressed_count - before);
  CHECK(rk_window_focused(w) != b, "nor takes focus without a reason");
  rk_view_set_tooltip(b, "add a recipient first");
  CHECK(rk_window_focus(w, b), "with a reason it takes focus");
  rk_window_key(w, RK_KEY_ENTER);
  rk_app_run_for(200);
  CHECK(pressed_count == before, "and still does not fire");
  w->focus_visible = true;
  rk_window_focus(w, NULL);
  rk_window_key(w, RK_KEY_TAB);
  CHECK(rk_window_focused(w) == b && w->tip && w->tip_for == b, "Tab reaches it and its reason shows at once");
  rk_window_key(w, RK_KEY_ESCAPE);
  CHECK(!w->tip, "Escape takes the tooltip away");
  rk_view_set_enabled(group, false);
  CHECK(!rk_view_is_enabled(chk), "a disabled column disables what it holds");
  rk_view_tap(chk);
  CHECK(rk_control_value(chk) == 0, "its checkbox does not toggle");
  rk_view_set_enabled(group, true);
  rk_view_tap(chk);
  CHECK(rk_control_value(chk) == 1, "enabled again, it does");
  /* under the pointer: after tip-delay, not before; leaving hides it */
  rk_view_set_tooltip(plain, "a plain button");
  rk_rect r = rk__window_rect(plain);
  rk_event e = { sizeof e, RK_EVENT_POINTER_MOVE, rk_app_now(), { r.x + 4, r.y + 4 }, 0, 0, 0, 0, 0, NULL, NULL, 0 };
  rk__tip_hide(w, false); w->tip_hid = -1e9;
  rk_window_inject(w, &e);
  rk_app_run_for(rk_duration_of(RK_TIMING_TIP_DELAY) / 2);
  CHECK(!w->tip, "no tooltip before tip-delay");
  rk_app_run_for(rk_duration_of(RK_TIMING_TIP_DELAY));
  CHECK(w->tip && w->tip_for == plain, "the tooltip after tip-delay");
  shot(w, "tooltip");
  e.position = (rk_point){ 590, 390 };
  rk_window_inject(w, &e);
  CHECK(!w->tip, "leaving hides it");
  done(w);
}

/* No fixed limits: ten thousand tiles each get their own cell, six hundred children each a frame; a long list with no
   height of its own fills what its column leaves and scrolls, as a flex: 1 list does on the web. */
static void list_item(int i, rk_list_item *out, void *u);
static void test_limits(void) {
  rk_window *w = window(800, 600);
  rk_view *page = col(8, 0);
  rk_view *grid = rk_add(page, rk_tile_grid());
  for (int i = 0; i < 10000; i++) rk_add(grid, rk_tile("1", "x"));
  rk_view_set_span(rk_view_child(grid, 9999), 2, 2);
  rk_view *stack = rk_add(page, rk_vstack());
  for (int i = 0; i < 600; i++) rk_add(stack, rk_label("line", RK_TEXT_BODY));
  show(w, rk_scroll(page), "limits");
  rk__layout_pending();
  bool distinct = true;
  rk_rect a = rk_view_frame(rk_view_child(grid, 0)), z = rk_view_frame(rk_view_child(grid, 9998)), big = rk_view_frame(rk_view_child(grid, 9999));
  for (int i = 1; i < 10000 && distinct; i++) {
    rk_rect f = rk_view_frame(rk_view_child(grid, i)), e = rk_view_frame(rk_view_child(grid, i - 1));
    if (f.w <= 0 || (f.x == e.x && f.y == e.y)) distinct = false;
  }
  CHECK(distinct && z.y > a.y && big.w > z.w && big.y >= z.y, "10000 tiles, each in a cell of its own, the last one 2 x 2");
  rk_rect last = rk_view_frame(rk_view_child(stack, 599)), before = rk_view_frame(rk_view_child(stack, 598));
  CHECK(last.h > 0 && last.y > before.y, "the 600th child of a column has its frame (%.0f)", last.y);
  done(w);
  w = window(600, 400);
  page = col(8, 16);
  rk_add(page, rk_label("above", RK_TEXT_BODY));
  rk_view *list = rk_add(page, rk_list(100000, list_item, NULL));
  rk_add(page, rk_button("below", NULL, NULL));
  show(w, page, "fill");
  rk_rect lf = rk_view_frame(list), pf = rk_view_frame(page);
  CHECK(lf.h > 100 && lf.y + lf.h < pf.h, "a list with no height fills what its column leaves (%.0f of %.0f)", lf.h, pf.h);
  rk_window_focus(w, list);
  key(w, RK_KEY_END, 0);
  rk_app_run_for(1200);
  CHECK(list->pvalue > 1000, "and scrolls (%.0f)", list->pvalue);
  done(w);
}

/* Damage is honest: after each change, what the frames drew piece by piece is what drawing everything shows. And a
   label's new text draws about the label, not the window. */
static int damage_lies(rk_window *w) {
  rk_app_run_for(1500);                                     /* every motion ends; the frames drew only their damage */
  rk_bitmap *b = w->fb;
  size_t n = (size_t)b->h * b->stride;
  uint32_t *was = rk__alloc(n * sizeof *was);
  memcpy(was, b->px, n * sizeof *was);
  w->needs_draw = true; w->damage_all = true;
  rk__window_frame(w, rk_app_now());
  int off = 0;
  for (int y = 0; y < b->h; y++) for (int x = 0; x < b->w; x++) {
    uint32_t p = b->px[(size_t)y * b->stride + x], q = was[(size_t)y * b->stride + x];
    int d = 0;
    for (int k = 0; k < 32; k += 8) d = RK_MAX(d, abs((int)((p >> k) & 255) - (int)((q >> k) & 255)));
    if (d > 8) off++;
  }
  free(was);
  return off;
}

static void test_damage(void) {
  rk_window *w = window(800, 500);
  rk_view *page = col(12, 16);
  rk_view *title = rk_add(page, rk_label("Builds", RK_TEXT_TITLE));
  rk_view *row = rk_add(page, rk_hstack());
  rk_view *a = rk_add(row, rk_button("one", NULL, NULL));
  rk_view *bt = rk_add(row, rk_button("two", NULL, NULL));
  rk_view *rows = rk_add(page, rk_rows());
  rk_rows_add(rows, "first", "1", RK_STATUS_NONE);
  rk_view *seg = rk_add(page, rk_segments((const char *const[]){ "all", "failed", "waiting" }, 3, 0));
  rk_view *note = rk_add(page, rk_label("a note", RK_TEXT_BODY));
  show(w, page, "damage");
  CHECK(damage_lies(w) == 0, "at rest: nothing stale");
  rk_stats st;
  memset(&st, 0, sizeof st); st.size = sizeof st;
  rk_app_stats_reset();
  rk_label_set_text(note, "a longer note now");
  rk_app_run_for(100);
  rk_app_stats(&st);
  CHECK(st.pixels < 800.0 * 500 / 10, "a label's new text draws about the label (%.0f of %d pixels)", st.pixels, 800 * 500);
  CHECK(damage_lies(w) == 0, "a label's new text: nothing stale (%d)", damage_lies(w));
  rk_label_set_text(title, "Builds and releases");
  CHECK(damage_lies(w) == 0, "a title that grows: nothing stale");
  rk_view_set_hidden(a, true);
  CHECK(damage_lies(w) == 0, "a button hidden, the other moves over: nothing stale");
  rk_view_set_hidden(a, false);
  CHECK(damage_lies(w) == 0, "and shown again");
  rk_rows_add(rows, "second", "2", RK_STATUS_INFO);
  CHECK(damage_lies(w) == 0, "a row added, what is below moves down: nothing stale");
  rk_view_remove(rk_view_child(rows, 0));
  CHECK(damage_lies(w) == 0, "a row removed: nothing stale");
  rk_control_set_value(seg, 2);
  CHECK(damage_lies(w) == 0, "segments: nothing stale");
  w->focus_visible = true;
  rk_window_focus(w, bt);
  CHECK(damage_lies(w) == 0, "a focus ring: nothing stale");
  rk_window_key(w, RK_KEY_TAB);
  CHECK(damage_lies(w) == 0, "focus moves on: nothing stale");
  rk_view_set_enabled(bt, false);
  CHECK(damage_lies(w) == 0, "disabled: nothing stale");
  done(w);
}

/* Only what changed reaches the screen: a frame with nothing new presents nothing, a label's new text presents about
   the label, and a window at rest presents nothing at all. */
static void test_present(void) {
  rk_window *w = window(800, 500);
  rk_view *page = col(12, 16);
  rk_add(page, rk_label("Builds", RK_TEXT_TITLE));
  rk_view *note = rk_add(page, rk_label("a note", RK_TEXT_BODY));
  show(w, page, "present");
  rk_app_run_for(1500);
  rk__headless_presents = 0; rk__headless_presented = 0;
  rk_app_run_for(5000);
  CHECK(rk__headless_presents == 0, "a window at rest presents nothing (%d frames)", rk__headless_presents);
  w->needs_draw = true;
  rk__window_frame(w, rk_app_now());
  CHECK(rk__headless_presents == 0, "a frame with nothing new presents nothing (%d)", rk__headless_presents);
  rk_label_set_text(note, "a longer note now");
  rk_app_run_for(100);
  CHECK(rk__headless_presents > 0 && rk__headless_presented < 800.0 * 500 / 10,
        "a label's new text presents about the label (%.0f of %d pixels)", rk__headless_presented, 800 * 500);
  done(w);
}

/* Frames follow the rate of the display while something moves, asked again as each motion starts: a window moved to
   a slower display, or a display switched to another mode, moves at the new rate from its next motion. */
static uint32_t frames_moving(rk_view *v, double ms, double *hz) {
  rk_app_run_for(1500);
  rk_app_stats_reset();
  rk__headless_rate_asks = 0;
  rk_view_nudge(v, 1, 0);
  rk_app_run_for(ms);
  rk_stats st = { .size = sizeof st };
  rk_app_stats(&st);
  *hz = st.hz;
  return st.frames;
}

static void test_frame_rate(void) {
  rk_window *w = window(400, 300);
  rk_view *page = col(12, 16);
  rk_view *b = rk_add(page, rk_button("swipe", NULL, NULL));
  show(w, page, "rate");
  double hz;
  rk__headless_hz = 144;
  uint32_t n = frames_moving(b, 200, &hz);
  CHECK(CLOSE_TO(hz, 144, 1e-6) && n >= 27 && n <= 30, "a display at 144 Hz: 144 frames a second (%u in 200 ms at %g)", n, hz);
  int open = 0;
  for (rk_window *o = rk__windows(); o; o = o->next) open++;
  CHECK(rk__headless_rate_asks == open, "a motion asks each window's display once, not on every frame (%d times, %d windows)",
        rk__headless_rate_asks, open);
  rk__headless_hz = 60;
  n = frames_moving(b, 200, &hz);
  CHECK(CLOSE_TO(hz, 60, 1e-6) && n >= 11 && n <= 13, "moved to a display at 60 Hz: the next motion at 60 (%u in 200 ms at %g)", n, hz);
  CHECK(rk__headless_rate_asks == open, "the next motion asks once more (%d times, %d windows)", rk__headless_rate_asks, open);
  rk__headless_hz = 240;
  n = frames_moving(b, 200, &hz);
  CHECK(CLOSE_TO(hz, 240, 1e-6) && n >= 44 && n <= 49, "a display at 240 Hz: 240 (%u in 200 ms at %g)", n, hz);
  rk__headless_hz = 0;
  n = frames_moving(b, 200, &hz);
  CHECK(CLOSE_TO(hz, 60, 1e-6) && n >= 11 && n <= 13, "a display that cannot say: 60 (%u in 200 ms at %g)", n, hz);
  done(w);
}

static void test_api(void) {
  int before = rk__live_views;
  rk_window *w = window(600, 400);
  rk_view *page = rk_vstack();
  rk_view *grid = rk_add(page, rk_tile_grid());
  rk_view *t = rk_add(grid, rk_tile("12", "builds"));
  CHECK(rk_view_parent(t) == grid && rk_view_count(grid) == 1, "rk_add returns the child, in place");
  rk_view *b = rk_add(rk_add(page, rk_hstack()), rk_button("pin a tile", count_press, NULL));
  CHECK(rk_view_find(page, "pin a tile") == b, "a button is found by its label");
  rk_view_set_name(t, "builds");
  CHECK(rk_view_find(page, "builds") == t, "a view by its name");
  show(w, page, "api");
  rk_view_tap(b);
  CHECK(pressed_count == 1, "rk_view_tap presses it (%d)", pressed_count);
  rk_window_focus(w, b);
  rk_window_key(w, RK_KEY_ENTER);
  rk_app_run_for(200);
  CHECK(pressed_count == 2, "rk_window_key: Enter presses the focused button (%d)", pressed_count);
  rk_view *moved = rk_insert(page, t, 0);                      /* a view in the tree moves: nothing to retain */
  CHECK(moved == t && rk_view_parent(t) == page && rk_view_count(grid) == 0, "rk_insert moves a view already in the tree");
  rk_view *label = rk_add(grid, rk_label("one", RK_TEXT_BODY));
  rk_add(page, label);                                         /* moved, then changed: still alive */
  rk_label_set_text(label, "two");
  CHECK(rk_view_parent(label) == page, "a label added again moves and stays alive");
  int was_logged = logged;
  CHECK(!rk_insert(label, page, 0) && logged == was_logged + 1, "a view cannot hold its own parent, and it is reported");
  rk_view_remove(t);
  rk_app_run_for(50);
  done(w);
  rk_app_run_for(50);
  CHECK(rk__live_views == before, "nothing left over (%d views, %d before)", rk__live_views, before);
}

/* A long list draws only the rows in sight; its selection is by a press. */
static int item_calls, shown = -1, selection_changes;
static void list_item(int i, rk_list_item *out, void *u) {
  static char title[32];
  (void)u;
  item_calls++;
  snprintf(title, sizeof title, "Build #%d", 4000 + i);
  out->title = title;
  out->status = i % 7 == 3 ? RK_STATUS_ERROR : RK_STATUS_NONE;
  out->meta = i % 7 == 3 ? NULL : "4 kB";
}
static void list_show(rk_view *l, int i, void *u) { (void)l; (void)u; shown = i; }
static void list_change(rk_view *l, void *u) { (void)l; (void)u; selection_changes++; }

static void tap_row(rk_window *w, rk_view *list, int row, uint32_t mods) {
  rk_rect r = rk__window_rect(list);
  rk_point p = { r.x + 40, r.y + (row + 0.5f) * rk_metric_of(RK_ROW_HEIGHT) - list->pvalue };
  rk_event e = { sizeof e, RK_EVENT_POINTER_DOWN, 0, p, 0, 0, 0, 0, mods, NULL, NULL, 0 };
  rk_window_inject(w, &e);
  e.type = RK_EVENT_POINTER_UP;
  rk_window_inject(w, &e);
}

static void test_list(void) {
  rk_window *w = window(480, 400);
  rk_view *page = col(8, 16);
  rk_view *list = rk_add(page, rk_list(100000, list_item, NULL));
  rk_view_set_size(list, 0, 300);
  rk_list_on_show(list, list_show, NULL);
  rk_list_on_change(list, list_change, NULL);
  show(w, page, "list");
  float H = rk_metric_of(RK_ROW_HEIGHT);
  int in_sight = (int)ceilf(300 / H) + 1;
  item_calls = 0;
  rk_window_snapshot(w, "/dev/null");
  CHECK(item_calls > 0 && item_calls <= in_sight, "a frame asks only for the rows in sight (%d of 100000, %d fit)", item_calls, in_sight);
  tap_row(w, list, 2, 0);
  CHECK(shown == 2 && rk_list_selection_count(list) == 1 && rk_list_is_selected(list, 2), "a click selects one and shows it (%d)", shown);
  tap_row(w, list, 5, RK_MOD_CTRL);
  CHECK(rk_list_selection_count(list) == 2 && shown == 2, "Ctrl+click toggles, starts selecting several, shows nothing");
  tap_row(w, list, 7, 0);
  CHECK(rk_list_selection_count(list) == 3, "while selecting, a click toggles");
  key(w, RK_KEY_ESCAPE, 0);
  CHECK(rk_list_selection_count(list) == 0, "Escape ends it");
  tap_row(w, list, 3, 0);
  tap_row(w, list, 6, RK_MOD_SHIFT);
  CHECK(rk_list_selection_count(list) == 4 && rk_list_is_selected(list, 4), "Shift+click takes a range (%d)", rk_list_selection_count(list));
  CHECK(selection_changes >= 6, "every change is told (%d)", selection_changes);
  rk_window_focus(w, list);
  w->focus_visible = true;
  key(w, RK_KEY_DOWN, 0); key(w, RK_KEY_DOWN, 0);
  rk_app_run_for(400);
  shot(w, "list");
  key(w, RK_KEY_END, 0);
  rk_app_run_for(1200);
  CHECK(CLOSE_TO(list->pvalue, 100000 * H - 300, 0.5), "End glides to the last row (%g)", list->pvalue);
  rk_event wheel = { sizeof wheel, RK_EVENT_WHEEL, 0, { 200, 200 }, 0, 0, -480, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &wheel);
  rk_app_run_for(600);
  CHECK(CLOSE_TO(list->pvalue, 100000 * H - 300 - 480, 0.5), "the wheel scrolls it (%g)", list->pvalue);
  rk_list_set_count(list, 5);
  rk_app_run_for(100);
  CHECK(rk_list_selection_count(list) == 2 && list->value == 0, "fewer items: what is gone is no longer selected (%d)", rk_list_selection_count(list));
  done(w);
}

/* A text field: the desktop's keys and the pointer; the caret blinks a while after an edit, then wakes nothing. */
static int field_changes, field_submits;
static void on_field_change(rk_view *f, void *u) { (void)f; (void)u; field_changes++; }
static void on_field_submit(rk_view *f, void *u) { (void)f; (void)u; field_submits++; }

static void type_text(rk_window *w, const char *t) {
  rk_event e = { sizeof e, RK_EVENT_TEXT, 0, { 0, 0 }, 0, 0, 0, 0, 0, t, NULL, 0 };
  rk_window_inject(w, &e);
}

static void test_field(void) {
  rk_window *w = window(480, 320);
  rk_view *page = col(16, 24);
  rk_view *name = rk_add(page, rk_field("Name", "As it appears on the badge"));
  rk_view *mail = rk_add(page, rk_field("Mail", NULL));
  rk_field_on_change(name, on_field_change, NULL);
  rk_field_on_submit(name, on_field_submit, NULL);
  show(w, page, "field");
  rk_window_focus(w, name);
  type_text(w, "Hallo Welt");
  CHECK(!strcmp(rk_field_text(name), "Hallo Welt") && field_changes == 1, "typing (%s)", rk_field_text(name));
  for (int i = 0; i < 4; i++) key(w, RK_KEY_LEFT, RK_MOD_SHIFT);
  type_text(w, "Rekta");
  CHECK(!strcmp(rk_field_text(name), "Hallo Rekta"), "Shift+Left selects, typing replaces (%s)", rk_field_text(name));
  key(w, RK_KEY_BACKSPACE, RK_MOD_CTRL);
  CHECK(!strcmp(rk_field_text(name), "Hallo "), "Ctrl+Backspace deletes a word (%s)", rk_field_text(name));
  key(w, RK_KEY_HOME, 0); key(w, RK_KEY_END, RK_MOD_SHIFT); key(w, 'C', RK_MOD_CTRL); key(w, RK_KEY_END, 0); key(w, 'V', RK_MOD_CTRL);
  CHECK(!strcmp(rk_field_text(name), "Hallo Hallo "), "copy and paste (%s)", rk_field_text(name));
  key(w, 'A', RK_MOD_CTRL); key(w, 'X', RK_MOD_CTRL);
  CHECK(!strcmp(rk_field_text(name), ""), "Ctrl+A, Ctrl+X");
  type_text(w, "Grüße €");
  key(w, RK_KEY_BACKSPACE, 0);
  CHECK(!strcmp(rk_field_text(name), "Grüße "), "Backspace takes a whole character (%s)", rk_field_text(name));
  key(w, RK_KEY_LEFT, 0); key(w, RK_KEY_LEFT, 0); key(w, RK_KEY_LEFT, 0); key(w, RK_KEY_DELETE, 0);   /* before ß, two bytes */
  CHECK(!strcmp(rk_field_text(name), "Grüe "), "Left over a two-byte character, Delete (%s)", rk_field_text(name));
  key(w, RK_KEY_ENTER, 0);
  CHECK(field_submits == 1, "Enter submits");
  /* an input method: what it composes shows at the caret and is not text yet; what it commits is */
  rk_event pe = { sizeof pe, RK_EVENT_COMPOSE, 0, { 0, 0 }, 0, 0, 0, 0, 0, "ka", NULL, 0 };
  rk_window_inject(w, &pe);
  CHECK(!strcmp(rk_field_text(name), "Grüe ") && ((field *)name->state)->preedit, "composing is shown, not typed");
  type_text(w, "ko");
  pe.text = "";
  rk_window_inject(w, &pe);
  CHECK(!strcmp(rk_field_text(name), "Grükoe ") && !((field *)name->state)->preedit, "the committed text is typed at the caret (%s)", rk_field_text(name));
  /* the pointer: a click at the start, a double click on the word */
  rk_field_set_text(name, "badge name");
  rk_rect r = rk__window_rect(name);
  float y = r.y + r.h / 2 + 8;
  click(w, (rk_point){ r.x + 13, y }, 10);
  type_text(w, "<");
  CHECK(!strcmp(rk_field_text(name), "<badge name"), "a click places the caret (%s)", rk_field_text(name));
  rk_event d = { sizeof d, RK_EVENT_POINTER_DOWN, rk_app_now(), { r.x + 12 + rk_text_measure("<badge na", RK_TEXT_BODY, 0).w, y }, 0, 0, 0, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &d); d.type = RK_EVENT_POINTER_UP; rk_window_inject(w, &d);
  d.type = RK_EVENT_POINTER_DOWN; d.time += 100; rk_window_inject(w, &d); d.type = RK_EVENT_POINTER_UP; rk_window_inject(w, &d);
  type_text(w, "tag");
  CHECK(!strcmp(rk_field_text(name), "<badge tag"), "a double click takes the word (%s)", rk_field_text(name));
  /* the field's own history: typing runs together a word at a time */
  rk_field_set_text(name, "");
  const char *keys[] = { "a", "b", " ", "c", "d" };
  for (int i = 0; i < 5; i++) type_text(w, keys[i]);
  key(w, 'Z', RK_MOD_CTRL);
  CHECK(!strcmp(rk_field_text(name), "ab"), "Ctrl+Z takes back the last word (%s)", rk_field_text(name));
  key(w, 'Z', RK_MOD_CTRL);
  CHECK(!strcmp(rk_field_text(name), ""), "and the one before (%s)", rk_field_text(name));
  key(w, 'Z', RK_MOD_CTRL | RK_MOD_SHIFT); key(w, 'Y', RK_MOD_CTRL);
  CHECK(!strcmp(rk_field_text(name), "ab cd"), "Ctrl+Shift+Z and Ctrl+Y redo (%s)", rk_field_text(name));
  rk_field_set_text(name, "<badge tag");
  /* a field that wants something else says why, and how */
  rk_field_set_text(mail, "ada@");
  rk_field_set_error(mail, "Add the part after @, such as example.com.");
  key(w, RK_KEY_HOME, RK_MOD_SHIFT);
  rk_app_run_for(200);
  shot(w, "field");
  CHECK(ntimers > 0, "the caret blinks after an edit");
  rk_app_run_for(11000);
  CHECK(ntimers == 0 && ((field *)name->state)->lit, "ten seconds on, it stays lit and no timer runs (%d)", ntimers);
  done(w);
}

/* Menus float by what opened them; keys and choices as states.md says. */
static int menu_chosen = -1, menu_calls;
static void on_menu(rk_view *m, int item, void *u) { (void)m; (void)u; menu_chosen = item; menu_calls++; }

static void test_menu(void) {
  rk_window *w = window(560, 420);
  rk_view *page = col(16, 24);
  rk_view *row = rk_add(page, rk_hstack());
  rk_view *more = rk_add(row, rk_button("more", NULL, NULL));
  rk_view *m = rk_menu();
  int open_i = rk_menu_add(m, "open", "Enter", on_menu, NULL);
  int rename_i = rk_menu_add(m, "rename", "F2", on_menu, NULL);
  rk_menu_add_separator(m);
  rk_menu_add_label(m, "show");
  int done_i = rk_menu_add(m, "done", NULL, on_menu, NULL);
  int failed_i = rk_menu_add(m, "failed", NULL, on_menu, NULL);
  int delete_i = rk_menu_add(m, "delete (needs rights)", "Del", on_menu, NULL);
  rk_menu_set_check(m, done_i, RK_CHECKMARK_ON);
  rk_menu_set_check(m, failed_i, RK_CHECKMARK_OFF);
  rk_menu_set_enabled(m, delete_i, false);
  rk_view_set_menu(more, m);
  rk_view *tile = rk_add(rk_add(page, rk_tile_grid()), rk_tile("12", "builds"));
  rk_view *ctx = rk_menu();
  rk_menu_add(ctx, "pin to start", NULL, on_menu, NULL);
  rk_view_set_menu(tile, ctx);
  show(w, page, "menu");

  rk_view_tap(more);
  rk_app_run_for(200);
  rk_rect b = rk__window_rect(more), mr = rk__window_rect(m);
  CHECK(w->floats->nkids == 1 && rk_window_focused(w) == m && rk_menu_opener(m) == more, "a menu button opens its menu, focus in it");
  CHECK(mr.y >= b.y + b.h && fabsf(mr.x - b.x) < 1, "below the button, at its leading edge (%g %g)", mr.x, mr.y);
  key(w, RK_KEY_DOWN, 0); key(w, RK_KEY_DOWN, 0);
  key(w, RK_KEY_ENTER, 0);
  CHECK(menu_chosen == rename_i && w->floats->nkids == 0 && rk_window_focused(w) == more, "Down, Enter: chosen, closed, focus back (%d)", menu_chosen);
  key(w, RK_KEY_ENTER, 0);                                     /* the button, from the keyboard */
  rk_app_run_for(200);
  CHECK(w->floats->nkids == 1 && ((menu *)m->state)->active == open_i, "from the keyboard, the first item is active");
  key(w, 'D', 0);
  CHECK(((menu *)m->state)->active == done_i, "a letter jumps to the next item starting with it");
  key(w, RK_KEY_UP, 0); key(w, RK_KEY_UP, 0); key(w, RK_KEY_UP, 0);
  CHECK(((menu *)m->state)->active == delete_i, "Up wraps, past the label and the line (%d)", ((menu *)m->state)->active);
  menu_calls = 0;
  key(w, RK_KEY_ENTER, 0);
  CHECK(menu_calls == 0 && w->floats->nkids == 1, "a disabled item does nothing");
  key(w, RK_KEY_UP, 0); key(w, RK_KEY_SPACE, 0);
  CHECK(rk_menu_check(m, failed_i) == RK_CHECKMARK_ON && w->floats->nkids == 1 && menu_chosen == failed_i, "a check toggles and the menu stays");
  rk_app_run_for(100);
  shot(w, "menu");
  key(w, RK_KEY_ESCAPE, 0);
  CHECK(w->floats->nkids == 0 && rk_window_focused(w) == more, "Escape closes, focus back");
  rk_view_tap(more);
  click(w, (rk_point){ 500, 380 }, 10);
  CHECK(w->floats->nkids == 0, "a press outside closes it");
  /* a context menu: a right click at the pointer, Shift+F10 below the view */
  rk_rect t = rk__window_rect(tile);
  rk_event rc = { sizeof rc, RK_EVENT_POINTER_DOWN, 0, { t.x + 40, t.y + 30 }, 1, 0, 0, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &rc); rc.type = RK_EVENT_POINTER_UP; rk_window_inject(w, &rc);
  rk_rect cr = rk__window_rect(ctx);
  CHECK(w->floats->nkids == 1 && rk_menu_opener(ctx) == tile && fabsf(cr.x - (t.x + 40)) < 1, "a right click opens the context menu at the pointer");
  key(w, RK_KEY_ESCAPE, 0);
  rk_window_focus(w, tile->focusable ? tile : NULL);
  tile->focusable = true; rk_window_focus(w, tile);
  key(w, RK_KEY_F10, RK_MOD_SHIFT);
  CHECK(w->floats->nkids == 1 && rk_window_focused(w) == ctx, "Shift+F10 opens it from the keyboard");
  key(w, RK_KEY_ESCAPE, 0);
  /* near the bottom edge: above */
  rk_menu_open_at(ctx, tile, (rk_point){ 10, 380 - t.y });
  cr = rk__window_rect(ctx);
  CHECK(cr.y + cr.h <= 420 - 15, "never outside the window (%g)", cr.y + cr.h);
  rk_menu_close(ctx);
  /* states.md's one rule: it fits on neither side, so it takes the side with more room, moved back inside the window */
  rk_menu_open_at(m, tile, (rk_point){ 10, 200 - t.y });
  mr = rk__window_rect(m);
  float edge = rk_metric_of(RK_SPACE_M);
  CHECK(mr.h > 200 && mr.y >= edge - 0.5f && mr.y + mr.h <= 420 - edge + 0.5f, "a menu that fits on neither side stays inside the window (%g to %g)", mr.y, mr.y + mr.h);
  rk_menu_close(m);
  /* centred on a centred control, still inside the window */
  rk_menu_set_align(m, RK_ALIGN_CENTER);
  rk_menu_open_at(m, tile, (rk_point){ 280 - t.x, 40 - t.y });
  mr = rk__window_rect(m);
  CHECK(fabsf(mr.x + mr.w / 2 - 280) <= 0.5f, "RK_ALIGN_CENTER centres it on its opener (%g)", mr.x + mr.w / 2);
  rk_menu_close(m);
  rk_menu_open_at(m, tile, (rk_point){ 540 - t.x, 40 - t.y });
  mr = rk__window_rect(m);
  CHECK(mr.x + mr.w <= 560 - edge + 0.5f, "centred near the window's edge, it stays inside (%g)", mr.x + mr.w);
  rk_menu_close(m);
  rk_menu_set_align(m, RK_ALIGN_START);
  /* taller than the window: it keeps to it and its rows scroll to the active one */
  rk_view *tall = rk_menu();
  for (int i = 0; i < 20; i++) rk_menu_add(tall, i == 19 ? "zebra" : "item", NULL, on_menu, NULL);
  rk_retain(m);                                                /* the button lets go of its menu for the tall one */
  rk_view_set_menu(more, tall);
  rk_view_tap(more);
  rk_app_run_for(200);
  rk_rect tr = rk__window_rect(tall);
  CHECK(tr.y >= edge - 0.5f && tr.y + tr.h <= 420 - edge + 0.5f, "a menu taller than the window keeps to it (%g to %g)", tr.y, tr.y + tr.h);
  key(w, RK_KEY_END, 0);
  menu *tm = tall->state;
  float last = row_top(tm, 19) - tm->scroll;
  CHECK(tm->active == 19 && tm->scroll > 0 && last >= 0 && last + rk_metric_of(RK_ROW_HEIGHT) <= tr.h + 0.5f, "End scrolls its rows to the last one (%g)", tm->scroll);
  key(w, RK_KEY_ESCAPE, 0);
  rk_view_set_menu(more, m);                                   /* takes m back, lets go of the tall one */
  /* an icon per item: at the start, and once one has one, every row's words start at one edge */
  rk_view *im = rk_menu();
  rk_menu_add(im, "network", NULL, on_menu, NULL);
  int sound_i = rk_menu_add(im, "sound and the devices that play it", NULL, on_menu, NULL);
  float plain = menu_measure(im, (rk_size){ 1000, 1000 }, im->state).w;
  rk_menu_set_icon(im, sound_i, "speaker");
  float with = menu_measure(im, (rk_size){ 1000, 1000 }, im->state).w;
  CHECK(((menu *)im->state)->items[sound_i].icon && plain > 192 && with >= plain + 20 + rk_metric_of(RK_SPACE_S) - 0.5f, "an icon makes room at the start (%g, was %g)", with, plain);
  rk_menu_set_icon(im, sound_i, NULL);
  CHECK(!((menu *)im->state)->items[sound_i].icon, "and goes again");
  rk_release(im);
  done(w);
}

/* A table is a list with columns: the head stays, a click on a sortable head sorts. */
static int sorted_col = -2, sorted_dir;
static const char *table_cell(int row, int col, void *u) {
  static char buf[32];
  (void)u;
  if (col == 0) { snprintf(buf, sizeof buf, "Build #%d", 4000 + row); return buf; }
  if (col == 1) return row % 3 ? "done" : "failed";
  snprintf(buf, sizeof buf, "%d min", 3 + (row * 7) % 40);
  return buf;
}
static void table_sort(rk_view *t, int col, rk_sort sort, void *u) { (void)t; (void)u; sorted_col = col; sorted_dir = sort == RK_SORT_ASCENDING ? 1 : -1; }

/* The selection follows the items, not the rows they stand on: with keys a sort or new items above keep the same
   builds selected and the keyboard on the same one; without keys a sort lets the selection go rather than mark the
   wrong ones. The app selects too, and reads the selection back. */
static int order[8], norder;                                   /* the app's rows: build ids in the order shown */
static uint64_t build_key(int index, void *u) { (void)u; return (uint64_t)order[index]; }
static const char *build_cell(int row, int col, void *u) { static char buf[16]; (void)u; (void)col; snprintf(buf, sizeof buf, "#%d", order[row]); return buf; }
static void build_sort(rk_view *t, int col, rk_sort sort, void *u) {
  int dir = sort == RK_SORT_ASCENDING ? 1 : -1;
  (void)t; (void)col; (void)u;
  for (int i = 0; i < norder; i++) for (int j = i + 1; j < norder; j++) if ((order[j] < order[i]) == (dir > 0)) { int x = order[i]; order[i] = order[j]; order[j] = x; }
}

static void test_list_keys(void) {
  rk_window *w = window(400, 360);
  rk_view *page = col(8, 16);
  rk_view *t = rk_add(page, rk_table(0, build_cell, NULL));
  rk_table_add_column(t, "build", 0, RK_COLUMN_SORTABLE);
  rk_table_on_sort(t, build_sort, NULL);
  norder = 5;
  for (int i = 0; i < norder; i++) order[i] = 10 + i;           /* #10 .. #14 */
  rk_list_set_count(t, norder);
  rk_list_set_key(t, build_key);
  show(w, page, "keys");
  rk_list_select(t, 1, true); rk_list_select(t, 3, true);        /* #11 and #13 */
  int sel[8], n = rk_list_selection(t, sel, 8);
  CHECK(n == 2 && sel[0] == 1 && sel[1] == 3 && rk_list_selection_count(t) == 2, "the app selects, and reads it back (%d)", n);
  rk_list_scroll_to(t, 3);                                       /* the keyboard on #13 */
  rk_rect r = rk__window_rect(t);
  click(w, (rk_point){ r.x + 60, r.y + 10 }, 10);                /* ascending: as it was */
  click(w, (rk_point){ r.x + 60, r.y + 10 }, 10);                /* descending: #14 #13 #12 #11 #10 */
  n = rk_list_selection(t, sel, 8);
  CHECK(order[0] == 14 && n == 2 && sel[0] == 1 && sel[1] == 3 && order[sel[0]] == 13 && order[sel[1]] == 11, "sorted the other way, #11 and #13 stay selected where they went");
  CHECK(order[rk_list_active(t)] == 13, "and the keyboard stays on #13 (row %d)", rk_list_active(t));
  memmove(order + 1, order, (size_t)norder * sizeof *order); order[0] = 99; norder++;   /* a new build above */
  rk_list_set_count(t, norder);
  n = rk_list_selection(t, sel, 8);
  CHECK(n == 2 && order[sel[0]] == 13 && order[sel[1]] == 11 && order[rk_list_active(t)] == 13, "a new item above: the same builds, one row down");
  memmove(order, order + 1, (size_t)(norder - 1) * sizeof *order); norder--;          /* #99 again gone, and #13 too */
  for (int i = 0; i < norder; i++) if (order[i] == 13) { memmove(order + i, order + i + 1, (size_t)(norder - i - 1) * sizeof *order); norder--; break; }
  rk_list_set_count(t, norder);
  CHECK(rk_list_selection_count(t) == 1 && order[rk_list_selection(t, sel, 8) ? sel[0] : 0] == 11, "an item gone leaves the selection");
  rk_list_clear_selection(t);
  CHECK(rk_list_selection_count(t) == 0, "rk_list_clear_selection");
  rk_list_set_key(t, NULL);                                      /* without keys */
  rk_list_select(t, 0, true);
  click(w, (rk_point){ r.x + 60, r.y + 10 }, 10);
  CHECK(rk_list_selection_count(t) == 0, "without keys a sort lets the selection go instead of marking other items");
  done(w);
}

/* Shell patterns: Delete removes a list's row (the next takes its place); a level indicator stays and glides when the
   same key comes again, and goes timing.level after the last change; the title bar steps back when the window is not
   the active one, and its middle button is named maximize (restore while maximized, from the app's words too). */
static void remove_build(rk_view *t, int index, void *u) {
  (void)u;
  memmove(order + index, order + index + 1, (size_t)(norder - index - 1) * sizeof *order); norder--;
  rk_list_set_count(t, norder);
}

static void test_shell(void) {
  rk_window *w = window(400, 360);
  rk_view *page = col(8, 16);
  rk_view *t = rk_add(page, rk_table(0, build_cell, NULL));
  rk_table_add_column(t, "build", 0, 0);
  norder = 4;
  for (int i = 0; i < norder; i++) order[i] = 20 + i;           /* #20 .. #23 */
  rk_list_set_count(t, norder);
  rk_list_set_key(t, build_key);
  show(w, page, "shell");
  rk_window_focus(w, t);
  rk_list_scroll_to(t, 1);
  key(w, RK_KEY_DELETE, 0);
  CHECK(norder == 4, "without rk_list_on_remove, Delete removes nothing");
  rk_list_on_remove(t, remove_build, NULL);
  key(w, RK_KEY_DELETE, 0);
  CHECK(norder == 3 && order[1] == 22 && rk_list_active(t) == 1, "Delete removes the active row, the next takes its place (#%d)", order[rk_list_active(t)]);
  rk_list_scroll_to(t, 2);
  key(w, RK_KEY_BACKSPACE, 0);
  CHECK(norder == 2 && rk_list_active(t) == 1 && order[1] == 22, "at the end the one before takes it (row %d)", rk_list_active(t));
  /* a level indicator */
  rk_window_level(w, "theme", "brightness", 0.4f, "40%");
  rk_app_run_for(300);
  CHECK(w->toasts->nkids == 1, "a level indicator shows as a toast");
  rk_view *lv = w->toasts->kids[0];
  toast *ts = lv->state;
  CHECK(ts->meter && CLOSE_TO(ts->meter->pvalue, 0.4, 0.001) && !strcmp(((label *)ts->figure->state)->text, "40%"), "its meter and figure");
  rk_app_run_for(RK_TOK_TIMING_LEVEL - 500);
  rk_window_level(w, "theme", "brightness", 0.6f, "60%");
  rk_app_run_for(rk_duration_of(RK_DURATION_PART) / 2);
  CHECK(w->toasts->nkids == 1 && w->toasts->kids[0] == lv && ts->meter->pvalue > 0.4f && ts->meter->pvalue < 0.6f, "the same word again: it stays and the value glides (%.2f)", ts->meter->pvalue);
  rk_app_run_for(RK_TOK_TIMING_LEVEL - 500);
  CHECK(lv->parent && !lv->leaving && !strcmp(((label *)ts->figure->state)->text, "60%"), "its time starts again with the change");
  rk_app_run_for(1500);
  CHECK(w->toasts->nkids == 0, "and it goes timing.level after the last change");
  rk_window_level(w, NULL, "volume", 0.2f, "20%");
  rk_app_run_for(300);
  rk_window_level(w, NULL, "zoom", 0.5f, "50%");
  rk_app_run_for(400);
  CHECK(w->toasts->nkids == 1 && strcmp(((toast *)w->toasts->kids[0]->state)->word, "zoom") == 0, "another word takes the place, as any toast");
  /* the title bar */
  rk_view *bar = w->titlebar;
  CHECK(bar->nkids == 3 && !strcmp(bar->kids[1]->access_label, "maximize") && !strcmp(((button *)bar->kids[1]->state)->icon, "maximize"), "the middle button maximizes, with the maximize icon");
  CHECK(CLOSE_TO(bar->kids[0]->frame.w, rk_metric_of(RK_TOUCH_TARGET), 0.01), "each window button is touch-target wide (%.0f)", bar->kids[0]->frame.w);
  rk__window_set_active(w, false);
  CHECK(w->inactive, "another window active: the title steps back");
  rk__window_set_active(w, true);
  CHECK(!w->inactive, "active again");
  CHECK(!strcmp(rk__words()->restore, "restore"), "restore is an English word until the app's");
  rk_app_set_strings(&(rk_strings){ .size = sizeof(rk_strings), .restore = "wiederherstellen" });
  CHECK(!strcmp(rk__words()->restore, "wiederherstellen") && !strcmp(rk__words()->maximize, "maximize"), "a word added after plural is the app's too");
  rk_app_set_strings(NULL);
  CHECK(!strcmp(rk__words()->restore, "restore"), "and English again");
  done(w);
}

static void test_table(void) {
  rk_window *w = window(560, 360);
  rk_view *page = col(8, 16);
  rk_view *t = rk_add(page, rk_table(1000, table_cell, NULL));
  rk_table_add_column(t, "build", 0, RK_COLUMN_SORTABLE);
  rk_table_add_column(t, "status", 120, 0);
  rk_table_add_column(t, "time", 100, RK_COLUMN_NUMERIC | RK_COLUMN_SORTABLE);
  rk_table_on_sort(t, table_sort, NULL);
  rk_list_on_show(t, list_show, NULL);
  rk_view_set_size(t, 0, 280);
  show(w, page, "table");
  rk_rect r = rk__window_rect(t);
  click(w, (rk_point){ r.x + 60, r.y + 10 }, 10);
  CHECK(sorted_col == 0 && sorted_dir == 1, "a click on a sortable head sorts it ascending");
  click(w, (rk_point){ r.x + 60, r.y + 10 }, 10);
  CHECK(sorted_col == 0 && sorted_dir == -1, "again: descending");
  click(w, (rk_point){ r.x + r.w - 160, r.y + 10 }, 10);
  CHECK(sorted_col == 0, "a head that does not sort does nothing");
  click(w, (rk_point){ r.x + r.w - 40, r.y + 10 }, 10);
  CHECK(sorted_col == 2 && sorted_dir == 1, "the time column sorts");
  float H = rk_metric_of(RK_ROW_HEIGHT), hh = ((list *)t->state)->ncols ? head_height(t->state) : 0;
  shown = -1;
  click(w, (rk_point){ r.x + 60, r.y + hh + 2.5f * H }, 10);
  CHECK(shown == 2 && rk_list_is_selected(t, 2), "a click on a row selects it and shows it (%d)", shown);
  rk_list_scroll_to(t, 500);
  rk_app_run_for(900);
  CHECK(t->pvalue > 400 * H && rk_window_view_at(w, (rk_point){ r.x + 60, r.y + 10 }) == t, "scrolled far; the head stays on top");
  rk_list_scroll_to(t, 0);
  rk_app_run_for(900);
  shot(w, "table");
  /* a column's edge drags its width; twice on it gives the column its own back; the pointer shows the edge */
  list *L = t->state;
  float edge = r.x + L->cols[1].x + L->cols[1].w, y = r.y + 10;
  rk_event mv = { sizeof mv, RK_EVENT_POINTER_MOVE, 0, { edge + 2, y }, 0, 0, 0, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &mv);
  CHECK(w->cursor == RK__CURSOR_COL_RESIZE, "over a column's edge the pointer shows it (%d)", w->cursor);
  rk_event dn = { sizeof dn, RK_EVENT_POINTER_DOWN, 0, { edge, y }, 0, 0, 0, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &dn);
  mv.position = (rk_point){ edge + 60, y + 30 }; rk_window_inject(w, &mv);
  dn.type = RK_EVENT_POINTER_UP; dn.position = mv.position; rk_window_inject(w, &dn);
  CHECK(CLOSE_TO(rk_table_column_width(t, 1), 180, 0.5) && sorted_col == 2, "a drag widens it, and sorts nothing (%.0f)", rk_table_column_width(t, 1));
  mv.position = (rk_point){ r.x + 60, r.y + hh + 2 * H }; rk_window_inject(w, &mv);
  CHECK(w->cursor == RK__CURSOR_ARROW, "over the rows, the arrow");
  edge = r.x + L->cols[1].x + L->cols[1].w;
  dn.type = RK_EVENT_POINTER_DOWN; dn.position = (rk_point){ edge, y }; rk_window_inject(w, &dn);
  mv.position = (rk_point){ edge - 500, y }; rk_window_inject(w, &mv);
  dn.type = RK_EVENT_POINTER_UP; rk_window_inject(w, &dn);
  CHECK(rk_table_column_width(t, 1) == 48, "never narrower than 48 (%.0f)", rk_table_column_width(t, 1));
  rk_app_run_for(500);
  edge = r.x + L->cols[1].x + L->cols[1].w;
  click(w, (rk_point){ edge, y }, 10); click(w, (rk_point){ edge, y }, 10);
  CHECK(rk_table_column_width(t, 1) == 120, "a double click on the edge: its own width again (%.0f)", rk_table_column_width(t, 1));
  /* the head from the keyboard: Up from the first row goes in; sorting and widths without the pointer */
  rk_window_focus(w, t);
  key(w, RK_KEY_HOME, 0); key(w, RK_KEY_UP, 0);
  CHECK(L->head == 2, "Up from the first row: into the head, at the sorted column (%d)", L->head);
  key(w, RK_KEY_LEFT, 0); key(w, RK_KEY_ENTER, 0);
  CHECK(L->head == 1 && sorted_col == 2, "Left moves; Enter on a column that does not sort does nothing");
  key(w, RK_KEY_LEFT, 0); key(w, RK_KEY_ENTER, 0);
  CHECK(sorted_col == 0 && sorted_dir == 1, "Enter sorts by the column (%d %d)", sorted_col, sorted_dir);
  float w0 = rk_table_column_width(t, 0), m = rk_metric_of(RK_SPACE_M);
  key(w, RK_KEY_RIGHT, RK_MOD_CTRL);
  CHECK(CLOSE_TO(rk_table_column_width(t, 0), w0 + m, 0.5), "Ctrl+Right widens it by space-m (%.0f)", rk_table_column_width(t, 0));
  key(w, RK_KEY_LEFT, RK_MOD_CTRL | RK_MOD_SHIFT);
  CHECK(CLOSE_TO(rk_table_column_width(t, 0), w0 - 3 * m, 0.5), "Ctrl+Shift+Left narrows it four times that (%.0f)", rk_table_column_width(t, 0));
  w->focus_visible = true;
  rk_app_run_for(100);
  shot(w, "table-head");
  key(w, RK_KEY_DOWN, 0);
  CHECK(L->head == -1 && L->active == 0, "Down: back to the rows");
  done(w);
}

/* Controls that hold a value: checkbox, options, toggle, segments. */
static int control_changes;
static void control_changed(rk_view *v, void *u) { (void)v; (void)u; control_changes++; }

static void test_controls(void) {
  rk_window *w = window(520, 520);
  rk_view *page = col(8, 16);
  rk_view *chk = rk_add(page, rk_check("Remember this device", false));
  static const char *const often[] = { "daily", "weekly", "never" }, *const span[] = { "day", "week", "month" };
  rk_view *opt = rk_add(page, rk_choices(often, 3, 1));
  rk_view *tog = rk_add(page, rk_toggle("Live tiles", false));
  rk_view *seg = rk_add(page, rk_segments(span, 3, 0));
  rk_view *sld = rk_add(page, rk_slider(0, 100, 5, 40));
  rk_view *stp = rk_add(page, rk_stepper(1, 12, 1, 3));
  rk_view *ctl[] = { chk, opt, tog, seg, sld, stp };
  for (int i = 0; i < 6; i++) rk_control_on_change(ctl[i], control_changed, NULL);
  show(w, page, "controls");
  rk_view_tap(chk);
  CHECK(rk_control_value(chk) == 1 && control_changes == 1, "a click checks it");
  rk_window_focus(w, chk); key(w, RK_KEY_SPACE, 0);
  CHECK(rk_control_value(chk) == 0 && control_changes == 2, "Space unchecks it");
  rk_rect r = rk__window_rect(opt);
  float H = rk_metric_of(RK_CONTROL_HEIGHT);
  click(w, (rk_point){ r.x + 30, r.y + 2.5f * H }, 10);
  CHECK(rk_control_value(opt) == 2, "a click chooses an option (%g)", rk_control_value(opt));
  rk_window_focus(w, opt); key(w, RK_KEY_DOWN, 0);
  CHECK(rk_control_value(opt) == 0, "Down goes round to the first (%g)", rk_control_value(opt));
  key(w, RK_KEY_UP, 0);
  CHECK(rk_control_value(opt) == 2 && control_changes == 5, "Up back to the last");
  rk_view_tap(tog);
  rk_app_run_for(rk_duration_of(RK_DURATION_SMALL) / 2);
  CHECK(rk_control_value(tog) == 1 && tog->pvalue > 0.1f && tog->pvalue < 0.9f, "the toggle turns on, its thumb on the way (%.2f)", tog->pvalue);
  rk_app_run_for(400);
  CHECK(tog->pvalue == 1, "and there");
  int before = control_changes;
  rk_control_set_value(tog, 0);
  rk_app_run_for(400);
  CHECK(rk_control_value(tog) == 0 && control_changes == before, "the app sets it without a change heard");
  rk_view_tap(tog);
  r = rk__window_rect(seg);
  segments *sg = seg->state;
  click(w, (rk_point){ r.x + sg->x[2] + 10, r.y + r.h / 2 }, 10);
  rk_app_run_for(rk_duration_of(RK_DURATION_SMALL) / 2);
  CHECK(rk_control_value(seg) == 2 && seg->pvalue > 0.1f && seg->pvalue < 0.9f, "a segment is chosen, the ink block sliding (%.2f)", seg->pvalue);
  rk_window_focus(w, seg);
  key(w, RK_KEY_LEFT, 0); CHECK(rk_control_value(seg) == 1, "Left: the one before");
  key(w, RK_KEY_HOME, 0); key(w, RK_KEY_END, 0); CHECK(rk_control_value(seg) == 2, "Home and End");
  rk_control_set_value(seg, 7);
  CHECK(rk_control_value(seg) == 2, "a value it cannot take is ignored");
  /* the slider: a press puts it there, a drag follows, it snaps to its step; keys */
  slider *sl = sld->state;
  r = rk__window_rect(sld);
  float x0, x1;
  slider_track(sld, sl, &x0, &x1);
  rk_event p = { sizeof p, RK_EVENT_POINTER_DOWN, 0, { r.x + x0 + (x1 - x0) * 0.71f, r.y + r.h / 2 }, 0, 0, 0, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &p);
  CHECK(rk_control_value(sld) == 70, "a press on the track moves it there, on its step (%g)", rk_control_value(sld));
  p.type = RK_EVENT_POINTER_MOVE; p.position.x = r.x + x1 + 200; rk_window_inject(w, &p);
  p.type = RK_EVENT_POINTER_UP; rk_window_inject(w, &p);
  CHECK(rk_control_value(sld) == 100, "a drag past the end stops at the end (%g)", rk_control_value(sld));
  rk_window_focus(w, sld);
  key(w, RK_KEY_LEFT, 0); CHECK(rk_control_value(sld) == 95, "Left: a step down (%g)", rk_control_value(sld));
  key(w, RK_KEY_PAGE_DOWN, 0); CHECK(rk_control_value(sld) == 85, "Page Down: a tenth (%g)", rk_control_value(sld));
  key(w, RK_KEY_HOME, 0); CHECK(rk_control_value(sld) == 0, "Home: the start");
  rk_control_set_value(sld, 42.6);
  CHECK(rk_control_value(sld) == 45, "the app's value snaps too (%g)", rk_control_value(sld));
  /* the stepper: a press steps, a held one repeats, typing and Enter take a number, the ends hold */
  r = rk__window_rect(stp);
  float bw = rk_metric_of(RK_CONTROL_HEIGHT);
  click(w, (rk_point){ r.x + r.w - bw / 2, r.y + r.h / 2 }, 10);
  CHECK(rk_control_value(stp) == 4, "plus steps up (%g)", rk_control_value(stp));
  click(w, (rk_point){ r.x + r.w - bw / 2, r.y + r.h / 2 }, 400 + 80 * 3 + 40);
  CHECK(rk_control_value(stp) >= 8 && rk_control_value(stp) <= 9, "held, it repeats (%g)", rk_control_value(stp));
  rk_window_focus(w, stp);
  type_text(w, "1"); type_text(w, "1");
  CHECK(rk_control_value(stp) <= 9, "typing waits for Enter");
  key(w, RK_KEY_ENTER, 0);
  CHECK(rk_control_value(stp) == 11, "Enter takes it (%g)", rk_control_value(stp));
  type_text(w, "40"); key(w, RK_KEY_ENTER, 0);
  CHECK(rk_control_value(stp) == 12, "past the end: the end (%g)", rk_control_value(stp));
  type_text(w, "5"); key(w, RK_KEY_ESCAPE, 0);
  CHECK(rk_control_value(stp) == 12, "Escape puts the number back");
  key(w, RK_KEY_DOWN, 0); key(w, RK_KEY_HOME, 0); key(w, RK_KEY_DOWN, 0);
  CHECK(rk_control_value(stp) == 1, "Down, Home, and no lower than the start (%g)", rk_control_value(stp));
  rk_view_set_enabled(chk, false);
  rk_view_tap(chk);
  CHECK(rk_control_value(chk) == 0 && rk_window_focused(w) != chk, "disabled: no change, no focus");
  rk_control_set_value(chk, 1);
  rk_control_set_value(stp, 3);
  rk_window_focus(w, seg);
  key(w, RK_KEY_LEFT, 0);
  w->focus_visible = true;
  rk_app_run_for(500);
  shot(w, "inputs");
  done(w);
}

/* Pictures: PNG and JPEG, decoded away from the UI thread, fitted, faded in; what cannot be read says so. */
static const unsigned char test_jpeg[] = { 255,216,255,224,0,16,74,70,73,70,0,1,1,0,0,1,0,1,0,0,255,219,0,67,0,2,1,1,1,1,1,2,1,1,1,2,2,2,2,2,4,3,2,2,2,2,5,4,4,3,4,6,5,6,6,6,5,6,6,6,7,9,8,6,7,9,7,6,6,8,11,8,9,10,10,10,10,10,6,8,11,12,11,10,12,9,10,10,10,255,219,0,67,1,2,2,2,2,2,2,5,3,3,5,10,7,6,7,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,255,192,0,17,8,0,8,0,16,3,1,17,0,2,17,1,3,17,1,255,196,0,31,0,0,1,5,1,1,1,1,1,1,0,0,0,0,0,0,0,0,1,2,3,4,5,6,7,8,9,10,11,255,196,0,181,16,0,2,1,3,3,2,4,3,5,5,4,4,0,0,1,125,1,2,3,0,4,17,5,18,33,49,65,6,19,81,97,7,34,113,20,50,129,145,161,8,35,66,177,193,21,82,209,240,36,51,98,114,130,9,10,22,23,24,25,26,37,38,39,40,41,42,52,53,54,55,56,57,58,67,68,69,70,71,72,73,74,83,84,85,86,87,88,89,90,99,100,101,102,103,104,105,106,115,116,117,118,119,120,121,122,131,132,133,134,135,136,137,138,146,147,148,149,150,151,152,153,154,162,163,164,165,166,167,168,169,170,178,179,180,181,182,183,184,185,186,194,195,196,197,198,199,200,201,202,210,211,212,213,214,215,216,217,218,225,226,227,228,229,230,231,232,233,234,241,242,243,244,245,246,247,248,249,250,255,196,0,31,1,0,3,1,1,1,1,1,1,1,1,1,0,0,0,0,0,0,1,2,3,4,5,6,7,8,9,10,11,255,196,0,181,17,0,2,1,2,4,4,3,4,7,5,4,4,0,1,2,119,0,1,2,3,17,4,5,33,49,6,18,65,81,7,97,113,19,34,50,129,8,20,66,145,161,177,193,9,35,51,82,240,21,98,114,209,10,22,36,52,225,37,241,23,24,25,26,38,39,40,41,42,53,54,55,56,57,58,67,68,69,70,71,72,73,74,83,84,85,86,87,88,89,90,99,100,101,102,103,104,105,106,115,116,117,118,119,120,121,122,130,131,132,133,134,135,136,137,138,146,147,148,149,150,151,152,153,154,162,163,164,165,166,167,168,169,170,178,179,180,181,182,183,184,185,186,194,195,196,197,198,199,200,201,202,210,211,212,213,214,215,216,217,218,226,227,228,229,230,231,232,233,234,242,243,244,245,246,247,248,249,250,255,218,0,12,3,1,0,2,17,3,17,0,63,0,249,110,191,159,207,245,240,249,206,191,223,195,252,71,63,255,217 };   /* 16 x 8: red left, blue right */

static uint32_t fb_at(rk_window *w, float x, float y) { return w->fb->px[(int)(y * w->scale) * w->fb->stride + (int)(x * w->scale)]; }
static bool near_rgb(uint32_t p, uint32_t rgb, int tol) {   /* upscaling smooths a little, as browsers do */
  for (int sh = 0; sh <= 16; sh += 8) if (abs((int)((p >> sh) & 255) - (int)((rgb >> sh) & 255)) > tol) return false;
  return true;
}

static void test_image(void) {
  /* a 4 x 2 PNG: red, green, blue, white over black, a hole, half red, yellow */
  uint32_t px[8] = { 0xffff0000u, 0xff00ff00u, 0xff0000ffu, 0xffffffffu, 0xff000000u, 0x00000000u, 0x80800000u, 0xffffff00u };
  rk_bitmap bm = { 4, 2, 4, px, 8, NULL };
  char path[600];
  snprintf(path, sizeof path, "%s/../four-by-two.png", out);   /* beside the shots, not among them */
  CHECK(rk__png_write(&bm, path), "a PNG to read (%s)", path);
  rk_window *w = window(420, 360);
  rk_view *page = col(8, 16);
  rk_view *png = rk_add(page, rk_image(path));
  rk_view *cover = rk_add(page, rk_image(path));
  rk_view *jpg = rk_add(page, rk_image_from_memory(test_jpeg, sizeof test_jpeg));
  rk_view *bad = rk_add(page, rk_image_from_memory("not a picture", 13));
  rk_view *none = rk_add(page, rk_image("/no/such/picture.png"));
  rk_view_set_size(png, 80, 40);
  rk_view_set_size(cover, 40, 40); rk_image_set_fit(cover, RK_FIT_COVER);
  rk_view_set_size(jpg, 64, 32);
  int iw, ih;
  CHECK(rk_image_size(png, &iw, &ih) && iw == 4 && ih == 2, "its size is known at once (%d x %d)", iw, ih);
  CHECK(!rk_image_size(bad, &iw, &ih) && !rk_image_size(none, NULL, NULL), "bytes that are no picture, and a missing file, say so");
  show(w, page, "image");
  rk_app_run_for(600);
  CHECK(((image *)png->state)->ready && ((image *)jpg->state)->ready && png->pvalue == 1, "decoded and faded in");
  rk_rect r = rk__window_rect(png);
  uint32_t red = fb_at(w, r.x + 10, r.y + 10), half = fb_at(w, r.x + 50, r.y + 30), hole = fb_at(w, r.x + 30, r.y + 30), yellow = fb_at(w, r.x + 70, r.y + 30);
  CHECK(near_rgb(red, 0xff0000, 16) && near_rgb(yellow, 0xffff00, 16), "each pixel where it belongs, scaled up (%06x %06x)", red & 0xffffff, yellow & 0xffffff);
  CHECK(near_rgb(hole, rk_color_of(RK_ROLE_BG) >> 8, 16), "a hole shows what is under it (%06x)", hole & 0xffffff);
  CHECK(((half >> 16) & 255) > 0xf0 && ((half >> 8) & 255) > 0x70 && ((half >> 8) & 255) < 0x90, "half red over white is pink (%06x)", half & 0xffffff);
  rk_rect cr = rk__window_rect(cover);
  CHECK((fb_at(w, cr.x + 1, cr.y + 1) & 0xffffff) != (rk_color_of(RK_ROLE_BG) >> 8) && (fb_at(w, cr.x + 1, cr.y + 38) & 0xffffff) != (rk_color_of(RK_ROLE_BG) >> 8), "cover fills its box, corner to corner");
  rk_rect jr = rk__window_rect(jpg);
  uint32_t left = fb_at(w, jr.x + 10, jr.y + 16), right = fb_at(w, jr.x + 54, jr.y + 16);
  CHECK(((left >> 16) & 255) > 180 && (left & 255) < 80 && (right & 255) > 180 && ((right >> 16) & 255) < 80, "a JPEG, red and blue (%06x %06x)", left & 0xffffff, right & 0xffffff);
  /* shrinking averages: a 4 x 2 picture in 2 x 1 */
  uint32_t small[2];
  resample(px, 4, 2, small, 2, 1);
  CHECK(((small[0] >> 24) & 255) > 0xb0 && ((small[0] >> 24) & 255) < 0xd0, "shrunk, a hole and its neighbours average out (alpha %02x)", (small[0] >> 24) & 255);
  shot(w, "image");
  /* a big picture is scaled by the worker; a new size gets a new copy, the old one standing in meanwhile */
  rk_bitmap big = { 1200, 1000, 1200, rk__alloc(1200 * 1000 * sizeof(uint32_t)), 1200 * 1000, NULL };
  for (int i = 0; i < 1200 * 1000; i++) big.px[i] = 0xff000000u | (uint32_t)((i % 1200) * 255 / 1199) << 16;
  char bigpath[600];
  snprintf(bigpath, sizeof bigpath, "%s/../big.png", out);
  CHECK(rk__png_write(&big, bigpath), "a big PNG to read");
  free(big.px);
  rk_view *large = rk_add(page, rk_image(bigpath));
  rk_view_set_size(large, 120, 100);
  rk_app_run_for(300);
  image *li = large->state;
  CHECK(li->shown && li->fitted.w == (int)(120 * w->scale) && !li->fitting, "a big picture: its copy came from the worker (%d)", li->fitted.w);
  rk_view_set_size(large, 60, 50);
  rk_app_run_for(300);
  CHECK(li->fitted.w == (int)(60 * w->scale) && li->fitted.h == (int)(50 * w->scale), "a new size, a new copy (%d x %d)", li->fitted.w, li->fitted.h);
  done(w);
}

/* A scroll view: the wheel, the keys focus leaves, focus coming into sight, the bar. */
static int scroll_taps;
static void scroll_tap(rk_view *v, void *u) { (void)v; scroll_taps = (int)(intptr_t)u; }

static void test_scroll(void) {
  rk_window *w = window(360, 300);
  rk_view *page = col(8, 16);
  rk_view *list = rk_vstack();
  rk_view *b[40];
  for (int i = 0; i < 40; i++) { char t[16]; snprintf(t, sizeof t, "item %d", i); b[i] = rk_add(list, rk_button(t, scroll_tap, (void *)(intptr_t)i)); }
  rk_view *sc = rk_add(page, rk_scroll(list));
  rk_view_set_size(sc, 0, 200);
  show(w, page, "scroll");
  scroller *s = sc->state;
  CHECK(s->max > 1000 && sc->value == 0, "taller than it is: it scrolls (%.0f)", s->max);
  rk_rect r = rk__window_rect(sc);
  rk_event wh = { sizeof wh, RK_EVENT_WHEEL, 0, { r.x + 40, r.y + 100 }, 0, 0, 0, 0, 0, NULL, NULL, 0 };
  wh.wheel_y = 300; rk_window_inject(w, &wh);
  rk_app_run_for(500);
  CHECK(sc->pvalue == 300, "the wheel glides it (%.0f)", sc->pvalue);
  shot(w, "scroll");
  rk_app_run_for(1000);
  CHECK(!s->rail->passthrough, "the bar stays, however long nothing moves");
  /* what shows is what a press reaches */
  rk_view *hit = rk_window_view_at(w, (rk_point){ r.x + 30, r.y + 10 });
  int expect = -1;
  for (int i = 0; i < 40; i++) if (hit == b[i]) expect = i;
  CHECK(expect > 0, "what a press reaches is what shows after scrolling (item %d)", expect);
  rk_view_tap(b[expect]);
  CHECK(scroll_taps == expect, "and it is pressed (%d)", scroll_taps);
  wh.wheel_y = 99999; rk_window_inject(w, &wh);
  rk_app_run_for(500);
  CHECK(sc->value == s->max, "no further than the end");
  /* focus: keys it leaves, and coming into sight */
  rk_window_focus(w, b[0]);
  rk_view_reveal(b[0]);
  rk_app_run_for(500);
  CHECK(sc->value == 0, "a view revealed comes into sight (%.0f)", sc->value);
  key(w, RK_KEY_END, 0); rk_app_run_for(500);
  CHECK(sc->value == s->max, "End, which a button leaves, goes to the end");
  key(w, RK_KEY_HOME, 0); key(w, RK_KEY_PAGE_DOWN, 0); rk_app_run_for(500);
  CHECK(sc->value == 200 - 40, "Home, then Page Down: a page (%.0f)", sc->value);
  rk_window_focus(w, b[0]); key(w, RK_KEY_HOME, 0);
  for (int i = 0; i < 25; i++) key(w, RK_KEY_TAB, 0);
  rk_app_run_for(500);
  rk_rect br = rk__window_rect(b[25]);
  CHECK(rk_window_focused(w) == b[25] && br.y >= r.y && br.y + br.h <= r.y + r.h, "Tab brings what it focuses into sight (%.0f in %.0f..%.0f)", br.y, r.y, r.y + r.h);
  /* the bar drags */
  wh.wheel_y = -99999; rk_window_inject(w, &wh); rk_app_run_for(500);
  wh.wheel_y = 10; rk_window_inject(w, &wh); rk_app_run_for(300);
  float ty, th;
  thumb_of(s, r.h, &ty, &th);
  rk_event d = { sizeof d, RK_EVENT_POINTER_DOWN, 0, { r.x + r.w - 2, r.y + ty + th / 2 }, 0, 0, 0, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &d);
  d.type = RK_EVENT_POINTER_MOVE; d.position.y += (r.h - th) / 2; rk_window_inject(w, &d);
  d.type = RK_EVENT_POINTER_UP; rk_window_inject(w, &d);
  CHECK(fabsf(sc->value - (10 + s->max / 2)) < 2, "dragging the bar halfway down scrolls half the way (%.0f of %.0f)", sc->value, s->max);
  done(w);
}

/* The thin bar, read from the pixels: the grip alone, in its colours, square, inset in a gutter of its own. */
static uint32_t pixel_at(rk_window *w, float x, float y) {
  rk_window_snapshot(w, "/dev/null");
  return w->fb->px[(int)(y * w->scale) * w->fb->stride + (int)(x * w->scale)];
}
static rk_view *scroll_of(int n, rk_view **first) {
  rk_view *list = rk_vstack();
  for (int i = 0; i < n; i++) { rk_view *b = rk_add(list, rk_field("name", "type here")); if (!i) *first = b; }
  rk_view *sc = rk_scroll(list);
  rk_view_set_size(sc, 0, 200);
  return sc;
}
static void bar_pointer(rk_window *w, rk_event_type type, float x, float y) {
  rk_event e = { sizeof e, type, 0, { x, y }, 0, 0, 0, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &e);
}

static void test_scroll_bar(void) {
  rk_window *w = window(360, 300);
  rk_view *first = NULL, *page = col(8, 16);
  rk_view *sc = rk_add(page, scroll_of(40, &first));
  show(w, page, "scroll bar");
  scroller *s = sc->state;
  rk_rect r = rk__window_rect(sc), fr = rk__window_rect(first);
  float gy, gh, gx = r.x + r.w - (RAIL_W + BAR_W) / 2;       /* the grip's leading edge: 2px inside the gutter */
  thumb_of(s, r.h, &gy, &gh);
  uint32_t low = rk__pm(rk_color_of(RK_ROLE_LINE), 1), medium = rk__pm(rk_color_of(RK_ROLE_TEXT_FAINT), 1);
  CHECK(low != medium, "the two greys differ");
  CHECK(BAR_W == 6 && BAR_MIN == 11 && RAIL_W == 10, "the grip is 6px across, at least 11px long, in a gutter of 10px (%g, %g, %g)", BAR_W, BAR_MIN, RAIL_W);
  CHECK(CLOSE_TO(fr.x + fr.w, r.x + r.w - RAIL_W, 0.5), "the content is laid out a gutter narrower (%g of %g)", fr.x + fr.w, r.x + r.w);
  CHECK(rk_window_view_at(w, (rk_point){ r.x + r.w - 12, r.y + 40 }) != NULL && rk_window_view_at(w, (rk_point){ r.x + r.w - 12, r.y + 40 })->cls != &rail_class, "in the content, a press reaches it");
  CHECK(rk_window_view_at(w, (rk_point){ r.x + r.w - 5, r.y + 40 }) == s->rail, "in the gutter, a press reaches the bar");
  float mid = r.y + gy + gh / 2;
  CHECK(pixel_at(w, gx, mid) == low && pixel_at(w, gx + BAR_W - 1, mid) == low, "the grip rests in line, 6px across");
  CHECK(pixel_at(w, gx - 1, mid) != low && pixel_at(w, gx + BAR_W, mid) != low, "and has nothing beside it: 2px of gutter on each side");
  CHECK(pixel_at(w, gx, r.y + gy) == low && pixel_at(w, gx + BAR_W - 1, r.y + gy + gh - 1) == low, "its corners are square");
  rk_app_run_for(50);
  w->needs_draw = false;
  bar_pointer(w, RK_EVENT_POINTER_MOVE, gx + 2, mid);
  CHECK(w->needs_draw, "the pointer coming onto the bar asks for a frame");
  CHECK(pixel_at(w, gx, mid) == medium, "under the pointer the grip is text-faint");
  w->needs_draw = false;
  bar_pointer(w, RK_EVENT_POINTER_MOVE, r.x + 20, mid);
  CHECK(w->needs_draw, "the pointer leaving the bar asks for a frame");
  CHECK(pixel_at(w, gx, mid) == low, "and the grip is back at rest");
  rk_app_run_for(50);
  w->needs_draw = false;
  bar_pointer(w, RK_EVENT_POINTER_MOVE, r.x + 20, mid - 40);
  bar_pointer(w, RK_EVENT_POINTER_MOVE, r.x + 30, mid + 40);
  CHECK(w->hover != s->rail && !w->needs_draw, "the pointer moving between two plain views asks for no frame");
  bar_pointer(w, RK_EVENT_POINTER_MOVE, gx + 2, mid);
  bar_pointer(w, RK_EVENT_POINTER_DOWN, gx + 2, mid);
  CHECK(s->dragging && pixel_at(w, gx, mid) == medium, "while dragged it is text-faint");
  bar_pointer(w, RK_EVENT_POINTER_UP, gx + 2, mid);
  done(w);

  w = window(360, 300);
  page = col(8, 16);
  sc = rk_add(page, scroll_of(400, &first));
  show(w, page, "long scroll bar");
  s = sc->state; r = rk__window_rect(sc);
  thumb_of(s, r.h, &gy, &gh);
  mid = r.y + gy + 5;
  CHECK(gh == BAR_MIN && pixel_at(w, gx, mid) == low && pixel_at(w, gx, r.y + gy + BAR_MIN) != low, "content far longer than the view: the grip is never shorter than its minimum (%g)", gh);
  done(w);

  w = window(360, 300);
  page = col(8, 16);
  sc = rk_add(page, scroll_of(3, &first));
  show(w, page, "short scroll");
  s = sc->state; r = rk__window_rect(sc); fr = rk__window_rect(first);
  rk_view *edge = rk_window_view_at(w, (rk_point){ r.x + r.w - 5, r.y + 10 });
  CHECK(s->max <= 0 && edge && edge->cls != &rail_class && fr.x + fr.w == r.x + r.w, "nothing overflows: no gutter, no grip, nothing at the edge takes presses");
  done(w);
}

/* A select opens a menu of its options; a field with options suggests them as you type. */
static void test_select(void) {
  rk_window *w = window(460, 420);
  rk_view *page = col(8, 16);
  static const char *const fruit[] = { "apple", "banana", "cherry", "damson" };
  static const char *const city[] = { "Berlin", "Bern", "Bonn", "Hamburg", "Munich" };
  rk_view *sel = rk_add(page, rk_select(fruit, 4, -1));
  rk_view *town = rk_add(page, rk_field("City", "Where you live"));
  rk_field_set_options(town, city, 5);
  rk_control_on_change(sel, control_changed, NULL);
  show(w, page, "select");
  CHECK(rk_control_value(sel) == -1, "nothing chosen yet");
  rk_view_tap(sel);
  rk_app_run_for(200);
  CHECK(w->floats->nkids == 1 && rk_window_focused(w) == w->floats->kids[0], "a press opens its menu");
  key(w, RK_KEY_DOWN, 0); key(w, RK_KEY_DOWN, 0); key(w, RK_KEY_ENTER, 0);
  rk_app_run_for(100);
  CHECK(rk_control_value(sel) == 1 && w->floats->nkids == 0 && rk_window_focused(w) == sel, "Down, Down, Enter: banana, and focus is back (%g)", rk_control_value(sel));
  key(w, RK_KEY_DOWN, 0);
  CHECK(rk_control_value(sel) == 2 && w->floats->nkids == 0, "Down on the box changes it in place");
  key(w, 'D', 0);
  CHECK(rk_control_value(sel) == 3, "a letter jumps to its option");
  key(w, RK_KEY_ENTER, 0);
  rk_app_run_for(100);
  CHECK(w->floats->nkids == 1 && rk__menu_active(w->floats->kids[0]) == 3, "Enter opens it at the chosen option");
  key(w, RK_KEY_ESCAPE, 0);
  CHECK(w->floats->nkids == 0 && rk_control_value(sel) == 3, "Escape closes it, the choice stays");

  rk_window_focus(w, town);
  type_text(w, "b");
  rk_app_run_for(100);
  rk_view *list = w->floats->nkids ? w->floats->kids[0] : NULL;
  CHECK(list && rk_window_focused(w) == town && ((menu *)list->state)->n == 4, "typing shows the options that contain it, focus stays in the field (%d)", list ? ((menu *)list->state)->n : 0);
  type_text(w, "e"); type_text(w, "r");
  CHECK(list && ((menu *)list->state)->n == 2, "fewer as it narrows (%d)", list ? ((menu *)list->state)->n : 0);
  w->focus_visible = true;
  key(w, RK_KEY_DOWN, 0);
  rk_app_run_for(250);
  shot(w, "select");
  key(w, RK_KEY_ENTER, 0);
  CHECK(!strcmp(rk_field_text(town), "Berlin") && w->floats->nkids == 0, "Down and Enter take one (%s)", rk_field_text(town));
  key(w, 'Z', RK_MOD_CTRL);
  CHECK(!strcmp(rk_field_text(town), "ber"), "an edit like any other: Ctrl+Z takes it back (%s)", rk_field_text(town));
  type_text(w, "x");
  CHECK(w->floats->nkids == 0 && !strcmp(rk_field_text(town), "berx"), "nothing matches: no list, the text stays");
  key(w, RK_KEY_BACKSPACE, 0); key(w, RK_KEY_BACKSPACE, 0);
  CHECK(w->floats->nkids == 0, "deleting does not open it");
  key(w, RK_KEY_DOWN, 0);
  CHECK(w->floats->nkids == 1, "Down opens it");
  key(w, RK_KEY_ESCAPE, 0);
  CHECK(w->floats->nkids == 0 && rk_window_focused(w) == town, "Escape closes it, focus stays");
  rk_field_set_text(town, "");
  type_text(w, "m");
  rk_app_run_for(250);
  list = w->floats->nkids ? w->floats->kids[0] : NULL;
  rk_rect lr = list ? rk__window_rect(list) : (rk_rect){ 0, 0, 0, 0 };
  float y = lr.y + rk_metric_of(RK_SPACE_XS) + rk_metric_of(RK_ROW_HEIGHT) * 1.5f;   /* Hamburg, Munich: the second */
  click(w, (rk_point){ lr.x + 40, y }, 10);
  CHECK(!strcmp(rk_field_text(town), "Munich") && rk_window_focused(w) == town, "a click takes one (%s)", rk_field_text(town));
  done(w);
}

/* A date: year, month and day from the keys, or a day from the month below it. */
static void test_date(void) {
  rk_window *w = window(420, 480);
  rk_view *page = col(8, 16);
  rk_view *due = rk_add(page, rk_date(2024, 2, 28));
  rk_view *none = rk_add(page, rk_date(0, 0, 0));
  rk_control_on_change(due, control_changed, NULL);
  show(w, page, "date");
  CHECK(rk_control_value(due) == 20240228 && rk_control_value(none) == 0, "its value is the number; none is 0");
  rk_window_focus(w, due);
  key(w, RK_KEY_RIGHT, 0); key(w, RK_KEY_UP, 0);
  CHECK(rk_control_value(due) == 20240328, "Right to the month, Up: March (%g)", rk_control_value(due));
  key(w, RK_KEY_RIGHT, 0); key(w, RK_KEY_UP, 0);
  CHECK(rk_control_value(due) == 20240329, "the day goes up (%g)", rk_control_value(due));
  rk_control_set_value(due, 20240229);
  key(w, RK_KEY_LEFT, 0); key(w, RK_KEY_LEFT, 0); key(w, RK_KEY_UP, 0);
  CHECK(rk_control_value(due) == 20250228, "a year on from the 29th of February: the 28th (%g)", rk_control_value(due));
  rk_control_set_value(due, 20240230);
  CHECK(rk_control_value(due) == 20250228, "a day that does not exist is refused");
  rk_window_focus(w, none);
  type_text(w, "2023"); type_text(w, "2"); type_text(w, "14");
  CHECK(rk_control_value(none) == 20230214, "typed: 2023, 2, 14 (%g)", rk_control_value(none));
  key(w, RK_KEY_LEFT, 0); type_text(w, "13");
  CHECK(rk_control_value(none) == 20230214, "month 13 is not taken");
  /* the month below it */
  key(w, RK_KEY_ENTER, 0);
  rk_app_run_for(200);
  rk_view *sheet = w->floats->nkids ? w->floats->kids[0] : NULL;
  CHECK(sheet && rk_window_focused(w) == sheet, "Enter opens the month, the keys in it");
  w->focus_visible = true;
  rk_app_run_for(100);
  shot(w, "date");
  key(w, RK_KEY_RIGHT, 0); key(w, RK_KEY_DOWN, 0);
  CHECK(sheet && ((date_sheet *)sheet->state)->cur == 20230222, "Right a day, Down a week (%d)", sheet ? ((date_sheet *)sheet->state)->cur : 0);
  key(w, RK_KEY_PAGE_DOWN, 0); key(w, RK_KEY_PAGE_DOWN, RK_MOD_SHIFT);
  CHECK(sheet && ((date_sheet *)sheet->state)->cur == 20240322, "Page Down a month, with Shift a year (%d)", sheet ? ((date_sheet *)sheet->state)->cur : 0);
  key(w, RK_KEY_PAGE_UP, 0); key(w, RK_KEY_END, 0);
  CHECK(sheet && ((date_sheet *)sheet->state)->cur == 20240229, "End: the month's last day (%d)", sheet ? ((date_sheet *)sheet->state)->cur : 0);
  key(w, RK_KEY_ENTER, 0);
  CHECK(rk_control_value(none) == 20240229 && !w->floats->nkids && rk_window_focused(w) == none, "Enter takes it; focus is back (%g)", rk_control_value(none));
  rk_rect r = rk__window_rect(none);
  click(w, (rk_point){ r.x + r.w - 20, r.y + r.h / 2 }, 10);
  rk_app_run_for(200);
  CHECK(w->floats->nkids == 1, "the calendar opens it too");
  key(w, RK_KEY_ESCAPE, 0);
  CHECK(!w->floats->nkids && rk_control_value(none) == 20240229 && rk_window_focused(w) == none, "Escape closes it as it was");
  key(w, RK_KEY_ENTER, 0);
  rk_app_run_for(200);
  sheet = w->floats->kids[0];
  rk_rect sr = rk__window_rect(sheet), cell = day_cell(20240229, 10);
  click(w, (rk_point){ sr.x + cell.x + cell.w / 2, sr.y + cell.y + cell.h / 2 }, 10);
  CHECK(rk_control_value(none) == 20240210, "a click takes a day (%g)", rk_control_value(none));
  CHECK(weekday(2026, 10, 13) == 1 && weekday(2000, 1, 1) == 5 && add_days(20231231, 1) == 20240101 && add_months(20240131, 1) == 20240229, "the calendar's arithmetic");
  done(w);
}

/* Editing a cell: a double click or F2 opens it; Enter or Tab keeps the value, Escape puts the old one back; the app
   may refuse, and the cell says why and stays open. */
static char comp_name[8][32] = { "Tile", "Rows", "Tag", "Sheet", "Toast", "Menu", "Field", "Table" };
static char comp_group[8][32] = { "surfaces", "lists", "status", "surfaces", "motion", "surfaces", "inputs", "lists" };
static int commits;
static const char *comp_cell(int row, int col, void *u) { (void)u; return col == 0 ? comp_name[row] : col == 1 ? comp_group[row] : "4 kB"; }
static const char *comp_commit(rk_view *t, int row, int col, const char *value, void *u) {
  (void)t; (void)u;
  if (col == 1 && !*value) return "A component needs a group.";
  snprintf(col == 0 ? comp_name[row] : comp_group[row], 32, "%s", value);
  commits++;
  return NULL;
}

/* A month to look at: the picker's month without its edge, choosing nothing, named for a screen reader. */
static void test_month(void) {
  rk_view *m = rk_month(2026, 10);
  rk_size sz = month_measure(m, (rk_size){ 1000, 1000 }, m->state);
  CHECK(fabsf(sz.w - sheet_size().w) < 0.5f && fabsf(sz.w - (7 * RK_TOK_DAY_CELL + 2 * rk_metric_of(RK_SPACE_S))) < 0.5f, "a month is seven day cells wide (%g)", sz.w);
  CHECK(!m->focusable && m->access_label && !strcmp(m->access_label, "October 2026"), "it takes no focus and is named by its month (%s)", m->access_label ? m->access_label : "(none)");
  rk_month_set(m, 0, 0);
  int now = today();
  CHECK(((month_view *)m->state)->cur == ymd(now / 10000, now / 100 % 100, 1), "0, 0: this month");
  rk_release(m);
}

static void test_cell_edit(void) {
  rk_window *w = window(560, 360);
  rk_view *page = col(8, 16);
  rk_view *t = rk_add(page, rk_table(8, comp_cell, NULL));
  rk_table_add_column(t, "component", 0, RK_COLUMN_EDITABLE);
  rk_table_add_column(t, "group", 180, RK_COLUMN_EDITABLE);
  rk_table_add_column(t, "size", 90, RK_COLUMN_NUMERIC);
  rk_table_on_edit(t, comp_commit, NULL);
  rk_view_set_size(t, 0, 260);
  rk_view *save = rk_add(page, rk_button("save", NULL, NULL));
  show(w, page, "cells");
  list *L = t->state;
  rk_rect r = rk__window_rect(t);
  float H = rk_metric_of(RK_ROW_HEIGHT), hh = head_height(L), gx = r.x + L->cols[1].x + 20, ry = r.y + hh + 2.5f * H;
  click(w, (rk_point){ gx, ry }, 10); click(w, (rk_point){ gx, ry }, 10);
  CHECK(L->editor && L->edit_row == 2 && L->edit_col == 1 && rk__view_within(rk_window_focused(w), L->editor), "a double click opens the cell");
  CHECK(!strcmp(rk_field_text(L->editor), "status"), "with its value in it (%s)", L->editor ? rk_field_text(L->editor) : "-");
  type_text(w, "states");
  key(w, RK_KEY_ENTER, 0);
  CHECK(!L->editor && !strcmp(comp_group[2], "states") && rk_window_focused(w) == t, "typing replaces it, Enter keeps it (%s)", comp_group[2]);
  key(w, RK_KEY_F1 + 1, 0);
  CHECK(L->editor && L->edit_col == 0 && L->edit_row == 2, "F2 opens the row's first editable cell");
  type_text(w, "Label");
  key(w, RK_KEY_ESCAPE, 0);
  CHECK(!L->editor && !strcmp(comp_name[2], "Tag") && rk_window_focused(w) == t, "Escape puts the old value back (%s)", comp_name[2]);
  key(w, RK_KEY_F1 + 1, 0);
  int before = commits;
  key(w, RK_KEY_TAB, 0);
  CHECK(L->editor && L->edit_col == 1 && commits == before, "Tab goes on to the next editable cell; nothing changed, nothing committed");
  key(w, RK_KEY_BACKSPACE, 0); key(w, RK_KEY_ENTER, 0);
  CHECK(L->editor && !strcmp(comp_group[2], "states"), "a refusal: the cell stays open");
  rk_app_run_for(100);
  shot(w, "table-edit");
  type_text(w, "inputs"); key(w, RK_KEY_ENTER, 0);
  CHECK(!L->editor && !strcmp(comp_group[2], "inputs"), "then a value it takes (%s)", comp_group[2]);
  key(w, RK_KEY_TAB, RK_MOD_SHIFT);
  CHECK(rk_window_focused(w) == save, "outside the editor, Tab moves focus as ever");
  rk_window_focus(w, t);
  key(w, RK_KEY_F1 + 1, 0); type_text(w, "Badge");
  click(w, (rk_point){ r.x + 60, r.y + hh + 5.5f * H }, 10);
  CHECK(!L->editor && !strcmp(comp_name[2], "Badge") && rk_window_focused(w) == t, "a click elsewhere keeps the value (%s)", comp_name[2]);
  done(w);
}

/* A text area: the same field with more lines - wrapped at its width, Enter breaks a line, Ctrl+Enter submits. */
static void test_textarea(void) {
  rk_window *w = window(420, 360);
  rk_view *page = col(16, 24);
  rk_view *area = rk_add(page, rk_field("Notes", "What happened?"));
  rk_view *line = rk_add(page, rk_field("One line", NULL));
  rk_field_set_lines(area, 4);
  rk_field_on_submit(area, on_field_submit, NULL);
  rk_field_set_text(line, "set before it is laid out");
  show(w, page, "text area");
  rk_app_run_for(50);
  CHECK(((field *)line->state)->scroll == 0, "text set before the layout starts at the start (%.0f)", ((field *)line->state)->scroll);
  field *f = area->state;
  CHECK(rk__window_rect(area).h > rk__window_rect(line).h + 3 * 20, "four lines tall (%.0f)", rk__window_rect(area).h);
  rk_field_set_text(area, "The build on Thursday failed twice before anyone noticed, and the second time it took the docs with it.");
  rk_app_run_for(50);
  bool fits = f->nlines > 1;
  for (int k = 0; k < f->nlines; k++) fits = fits && width(f, f->starts[k], line_stop(f, k)) <= f->wrap_w;
  CHECK(fits, "the text wraps at the width, every line within it (%d lines)", f->nlines);
  bool at_spaces = true;
  for (int k = 1; k < f->nlines; k++) at_spaces = at_spaces && f->text[f->starts[k] - 1] == ' ';
  CHECK(at_spaces, "and wraps at spaces");

  rk_window_focus(w, area);
  rk_field_set_text(area, "first");
  int submits = field_submits;
  key(w, RK_KEY_ENTER, 0); type_text(w, "second line");
  CHECK(!strcmp(rk_field_text(area), "first\nsecond line") && field_submits == submits, "Enter breaks a line (%s)", rk_field_text(area));
  key(w, RK_KEY_UP, 0);
  CHECK(f->caret == 5, "Up goes to the line above, as near the column as it has (%d)", f->caret);
  key(w, RK_KEY_DOWN, 0);
  CHECK(f->caret == 17, "Down comes back to the column it started from (%d)", f->caret);
  key(w, RK_KEY_HOME, 0);
  CHECK(f->caret == 6, "Home keeps to the line (%d)", f->caret);
  key(w, RK_KEY_HOME, RK_MOD_CTRL);
  CHECK(f->caret == 0, "Ctrl+Home goes to the start (%d)", f->caret);
  key(w, RK_KEY_ENTER, RK_MOD_CTRL);
  CHECK(field_submits == submits + 1, "Ctrl+Enter submits");
  key(w, RK_KEY_END, RK_MOD_CTRL);
  rk_field_set_text(line, NULL);
  char *paste = rk__strdup("\r\nthird\r\nfourth\rfifth");
  rk__setstr(&clipboard, NULL);
  if (!rk__platform()->clip_set) { clipboard = paste; paste = NULL; } else rk__platform()->clip_set(paste);
  free(paste);
  key(w, 'V', RK_MOD_CTRL);
  CHECK(!strcmp(rk_field_text(area), "first\nsecond line\nthird\nfourth\nfifth"), "pasted breaks are kept, as \\n (%s)", rk_field_text(area));
  CHECK(f->scroll_y > 0, "five lines in four: it scrolls to keep the caret in sight (%.0f)", f->scroll_y);
  rk_window_focus(w, line);
  key(w, 'V', RK_MOD_CTRL);
  CHECK(!strcmp(rk_field_text(line), " third fourth fifth"), "in one line they are spaces (%s)", rk_field_text(line));

  /* the pointer: a click on a line puts the caret there; the wheel scrolls */
  rk_window_focus(w, area);
  rk_rect r = rk__window_rect(area);
  float lh = line_h(f), top = r.y + input_rect(area, f).y + input_pad_y(f) - f->scroll_y;
  click(w, (rk_point){ r.x + 12 + width(f, 6, 9), top + 1.5f * lh }, 10);
  CHECK(f->caret == 6 + 3, "a click on the second line (%d)", f->caret);
  rk_event over = { sizeof over, RK_EVENT_POINTER_MOVE, 0, { r.x + 40, top + lh }, 0, 0, 0, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &over);
  CHECK(w->cursor == RK__CURSOR_TEXT, "over the text, the I-beam");
  over.position.y = r.y + 4; rk_window_inject(w, &over);
  CHECK(w->cursor == RK__CURSOR_ARROW, "over the label, the arrow");
  rk_event wh = { sizeof wh, RK_EVENT_WHEEL, rk_app_now(), { r.x + 40, r.y + r.h - 20 }, 0, 0, 0, 0, 0, NULL, NULL, 0 };
  wh.wheel_y = -200;
  rk_window_inject(w, &wh);
  CHECK(f->scroll_y == 0, "the wheel scrolls it back to the top (%.0f)", f->scroll_y);
  /* a selection over a break */
  rk_field_set_text(area, "Thursday's build failed twice.\nThe docs went with it.\nNobody noticed until Friday, when the release notes had no pages left to point to.");
  key(w, RK_KEY_HOME, RK_MOD_CTRL); key(w, RK_KEY_DOWN, 0);
  key(w, RK_KEY_END, RK_MOD_SHIFT); key(w, RK_KEY_RIGHT, RK_MOD_SHIFT); key(w, RK_KEY_RIGHT, RK_MOD_SHIFT | RK_MOD_CTRL);
  rk_app_run_for(200);
  shot(w, "textarea");
  CHECK(!strncmp(rk_field_text(area) + sel_lo(f), "The docs went with it.\nNobody", (size_t)(sel_hi(f) - sel_lo(f))), "Shift extends over the break");
  done(w);
}

/* Focus everywhere: whatever takes a press or a key takes focus, and Tab reaches it - a toast's action too. */
static int acts;
static void act(rk_view *v, void *u) { (void)v; (void)u; acts++; }
static void toast_acted(void *u) { (void)u; acts += 10; }
static void menu_noop(rk_view *m, int i, void *u) { (void)m; (void)i; (void)u; }

static bool takes_input(const rk_view *v) {
  if (v->press != RK_PRESS_NONE || v->on_activate || v->menu) return true;
  const char *n = v->cls ? v->cls->pub.name : "";
  return !strcmp(n, "rk_field") || !strcmp(n, "rk_list") || !strcmp(n, "rk_strip") || !strcmp(n, "rk_check") || !strcmp(n, "rk_choices") ||
         !strcmp(n, "rk_toggle") || !strcmp(n, "rk_segments") || !strcmp(n, "rk_slider") || !strcmp(n, "rk_stepper") || !strcmp(n, "rk_select") || !strcmp(n, "rk_date");
}
static int unreachable(const rk_view *v, const rk_view *skip) {
  if (v == skip || v->hidden) return 0;
  int n = takes_input(v) && !v->focusable;
  if (n) fprintf(stderr, "  not focusable: %s\n", v->cls ? v->cls->pub.name : "(plain view)");
  for (int i = 0; i < v->nkids; i++) n += unreachable(v->kids[i], skip);
  return n;
}

static void test_focus(void) {
  rk_window *w = window(900, 600);
  rk_controller *home = rk_panorama();
  rk_view *s1 = col(16, 0);
  rk_view *save = rk_add(s1, rk_button("save", act, NULL));
  rk_view *more = rk_add(s1, rk_button("more", NULL, NULL));
  rk_view *m = rk_menu(); rk_menu_add(m, "export", NULL, menu_noop, NULL); rk_view_set_menu(more, m);
  rk_view *t = rk_add(rk_add(s1, rk_tile_grid()), rk_tile("3", "builds"));
  rk_view_on_activate(t, act, NULL);
  rk_view *rows = rk_add(s1, rk_rows());
  rk_view_on_activate(rk_rows_add(rows, "Release notes", "today", RK_STATUS_NONE), act, NULL);
  rk_add(s1, rk_field("Name", NULL));
  rk_view *l = rk_add(s1, rk_list(50, list_item, NULL)); rk_view_set_size(l, 300, 200);
  rk_view *tb = rk_add(s1, rk_table(50, table_cell, NULL)); rk_table_add_column(tb, "build", 0, 0); rk_view_set_size(tb, 300, 200);
  for (int i = 0; i < 30; i++) rk_add(s1, rk_label("A line that makes the section taller than the window.", RK_TEXT_BODY));
  rk_panorama_add(home, "focus", s1, 0);
  rk_panorama_add(home, "second", col(16, 0), 0);
  rk_window_show(w, rk_places(home));
  rk_app_run_for(100);
  CHECK(unreachable(w->root, w->titlebar) == 0, "everything that takes a press or a key takes focus");
  /* Tab goes round all of them and comes back */
  rk_view *seen[64]; int n = 0;
  rk_window_focus(w, NULL);
  for (int i = 0; i < 64; i++) {
    key(w, RK_KEY_TAB, 0);
    if (n && rk_window_focused(w) == seen[0]) break;
    seen[n++] = rk_window_focused(w);
  }
  int want = 0;
  rk_view *expect[] = { save, more, t, l, tb };
  for (int i = 0; i < 5; i++) for (int j = 0; j < n; j++) if (seen[j] == expect[i]) { want++; break; }
  CHECK(want == 5 && n >= 8, "Tab reaches each of them and comes round (%d stops)", n);
  /* with nothing focused, Up and Down scroll the section in sight, as a page does */
  rk_window_focus(w, NULL);
  rk_view *box = s1->parent;
  float y0 = box->value;
  key(w, RK_KEY_DOWN, 0); key(w, RK_KEY_DOWN, 0);
  rk_app_run_for(400);
  CHECK(box->value > y0 + 60, "Down scrolls the section (%.0f)", box->value);
  key(w, RK_KEY_UP, 0); key(w, RK_KEY_UP, 0); key(w, RK_KEY_UP, 0);
  rk_app_run_for(400);
  CHECK(box->value == 0, "Up brings it back (%.0f)", box->value);
  /* a toast's action: last in the order; focus holds it; Escape dismisses it and focus goes back */
  rk_window_focus(w, save);
  rk_window_toast(w, "Archived.", "undo", toast_acted, NULL);
  rk_app_run_for(300);
  rk_view *toast = w->toasts->kids[0];
  key(w, RK_KEY_TAB, RK_MOD_SHIFT);
  CHECK(rk__view_within(rk_window_focused(w), toast), "Shift+Tab from the first goes round to the toast's action");
  rk_app_run_for(rk_duration_of(RK_TIMING_TOAST) + 1500);
  CHECK(toast->parent && !toast->leaving, "focus holds the toast past its time");
  key(w, RK_KEY_ESCAPE, 0);
  CHECK(toast->leaving && rk_window_focused(w) == save && acts == 0, "Escape dismisses it, focus goes back");
  rk_app_run_for(400);
  /* Enter on the action runs it; focus goes back too */
  rk_window_toast(w, "Archived again.", "undo", toast_acted, NULL);
  rk_app_run_for(300);
  key(w, RK_KEY_TAB, RK_MOD_SHIFT);
  key(w, RK_KEY_ENTER, 0);
  rk_app_run_for(300);
  CHECK(acts == 10 && rk_window_focused(w) == save, "Enter on the action runs it (%d), focus goes back", acts);
  /* the pointer on it holds it too; off it, it goes */
  rk_window_focus(w, NULL);
  rk_window_toast(w, "Hovered.", NULL, NULL, NULL);
  rk_app_run_for(300);
  toast = w->toasts->kids[w->toasts->nkids - 1];
  rk_rect tr = rk__window_rect(toast);
  rk_event mv = { sizeof mv, RK_EVENT_POINTER_MOVE, rk_app_now(), { tr.x + 20, tr.y + tr.h / 2 }, 0, 0, 0, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &mv);
  rk_app_run_for(rk_duration_of(RK_TIMING_TOAST) + 1500);
  CHECK(!toast->leaving, "the pointer holds it");
  mv.position = (rk_point){ 20, 500 }; mv.time = rk_app_now();
  rk_window_inject(w, &mv);
  rk_app_run_for(1500);
  CHECK(w->toasts->nkids == 0, "off it, it goes");
  done(w);
}

/* The app's history: an action runs and is remembered; its toast offers undo; Ctrl+Z outside fields. */
static int counter;
static void count_up(void *u) { (void)u; counter++; }
static void count_down(void *u) { (void)u; counter--; }

static void test_undo(void) {
  rk_window *w = window(480, 300);
  show(w, col(8, 16), "undo");
  rk_action act = { .size = sizeof act, .label = "Archived one.", .run = count_up, .undo = count_down };
  rk_window_do(w, &act);
  act.label = "Archived another.";
  rk_window_do(w, &act);
  rk_app_run_for(300);
  CHECK(counter == 2 && w->toasts->nkids >= 1, "actions run, a toast offers undo");
  key(w, 'Z', RK_MOD_CTRL);
  CHECK(counter == 1, "Ctrl+Z undoes the last (%d)", counter);
  key(w, 'Z', RK_MOD_CTRL); key(w, 'Z', RK_MOD_CTRL);
  CHECK(counter == 0 && !rk_window_undo(w), "back to the start, and no further (%d)", counter);
  key(w, 'Z', RK_MOD_CTRL | RK_MOD_SHIFT);
  CHECK(counter == 1, "Ctrl+Shift+Z redoes (%d)", counter);
  act.label = "Something new.";
  rk_window_do(w, &act);
  CHECK(counter == 2 && !rk_window_redo(w), "a new action: what was undone cannot come back");
  rk_app_run_for(6000);
  done(w);
}

/* A tree: items in items; the keys and the pointer as the web's .rk-tree; a branch opens over its height. */
static int tree_shown = -1, tree_toggles;
static void tree_show(rk_view *t, int item, void *u) { (void)t; (void)u; tree_shown = item; }
static void tree_toggled(rk_view *t, int item, bool open, void *u) { (void)t; (void)item; (void)open; (void)u; tree_toggles++; }
/* Collections change: a row says something new, a tree loses a branch or everything, keeps the app's data for an
   item, a menu is built again. */
static void test_collections(void) {
  rk_window *w = window(500, 400);
  rk_view *page = col(8, 16);
  rk_view *rows = rk_add(page, rk_rows());
  rk_view *r0 = rk_rows_add(rows, "Nightly import", NULL, RK_STATUS_WARNING);
  rk_rows_add(rows, "Docs", "3 kB", RK_STATUS_NONE);
  rk_view *tr = rk_add(page, rk_tree());
  int a = rk_tree_add(tr, -1, "a"), a1 = rk_tree_add(tr, a, "a1"), b = rk_tree_add(tr, -1, "b");
  static int payload = 42;
  rk_tree_set_user(tr, a1, &payload);
  show(w, page, "collections");
  rk_row_set(r0, "Nightly import", "done", RK_STATUS_SUCCESS);
  CHECK(!strcmp(((row *)r0->state)->title, "Nightly import") && ((row *)r0->state)->status == RK_STATUS_SUCCESS, "rk_row_set changes a row in place");
  rk_insert(rows, r0, 1);
  CHECK(rk_view_child(rows, 1) == r0, "a row moves like any view");
  CHECK(rk_tree_user(tr, a1) == &payload && rk_tree_user(tr, b) == NULL, "a tree item keeps the app's data");
  rk_tree_set_title(tr, b, "bee");
  CHECK(!strcmp(rk_tree_title(tr, b), "bee"), "and a new title");
  rk_tree_select(tr, a1);
  rk_tree_remove(tr, a);
  CHECK(rk_tree_title(tr, a) == NULL && rk_tree_title(tr, a1) == NULL && rk_tree_selected(tr) == -1 && !strcmp(rk_tree_title(tr, b), "bee"), "a branch removed: it and what was under it, and its selection");
  int c = rk_tree_add(tr, -1, "c");
  CHECK(c > b, "removed numbers are not given again (%d)", c);
  rk_tree_clear(tr);
  CHECK(rk_tree_title(tr, b) == NULL && rk_tree_add(tr, -1, "fresh") == 0, "cleared: numbers start again");
  rk_view *m = rk_menu();
  rk_menu_add(m, "one", NULL, NULL, NULL);
  rk_menu_clear(m);
  CHECK(rk_menu_add(m, "again", NULL, NULL, NULL) == 0, "a menu cleared is built again from 0");
  rk_release(m);
  CHECK(damage_lies(w) == 0, "and drawn honestly");
  done(w);
}

/* A pivot inside a page is held by the page's controller: its facets hear appear, know their window, present a
   sheet; nested, it picks a facet (it slides) rather than the place. Pivot facets are views, as panorama sections;
   a facet controller's title changes in the strip. */
static int appeared_count;
static void facet_appear(rk_controller *c, void *st) { (void)c; (void)st; appeared_count++; }

static void test_embed(void) {
  rk_window *w = window(800, 500);
  rk_view *page = rk_vstack();
  rk_controller *place = rk_controller_create_with_view(page, "notes");
  rk_controller *pivot = rk_pivot();
  rk_pivot_add(pivot, "summary", rk_label("the summary", RK_TEXT_BODY));
  rk_controller_class cls = { sizeof cls, "files", NULL, facet_appear, NULL, NULL, NULL };
  rk_controller *files = rk_controller_create(&cls, NULL);
  rk_controller_set_title(files, "files");
  rk_pivot_add_controller(pivot, files);
  rk_add(page, rk_label("Notes", RK_TEXT_TITLE));
  rk_view *pv = rk_add(page, rk_controller_embed(place, pivot));
  rk_view_set_grow(pv, 1);
  rk_window_show(w, rk_places(place));
  rk_app_run_for(400);
  CHECK(rk_controller_parent(pivot) == place && rk_controller_window(pivot) == w, "embedded: the pivot has its owner and the window");
  CHECK(!((struct strip *)((struct pivot *)pivot->impl)->strip->state)->nav, "nested, the pivot picks a facet, not the place");
  appeared_count = 0;
  rk_pivot_select(pivot, 1);
  rk_app_run_for(800);
  CHECK(appeared_count == 1 && rk_controller_window(files) == w, "the facet controller appears and knows its window");
  rk_controller_present(files, rk_controller_create_with_view(rk_label("a question", RK_TEXT_BODY), "ask"));
  rk_app_run_for(600);
  CHECK(w->sheets->nkids > 0, "and its sheet is shown");
  rk_controller_dismiss(files->sheet);
  rk_app_run_for(600);
  rk_controller_set_title(files, "attachments");
  CHECK(!strcmp(((struct strip *)((struct pivot *)pivot->impl)->strip->state)->titles[1], "attachments"), "a facet's new title shows in the strip");
  int was = logged;
  CHECK(!rk_controller_embed(place, pivot) && logged == was + 1, "a controller with a parent is not embedded twice, and it is said");
  done(w);
}

/* A short question answers once: ok, cancel, or Escape as cancel; the safe answer has focus. A secret field shows
   dots, keeps the text for the app, and gives nothing to the clipboard or a screen reader. */
static int answers, answer_ok;
static void answered(bool ok, void *u) { (void)u; answers++; answer_ok = ok; }

static void test_confirm_secret(void) {
  rk_window *w = window(700, 460);
  rk_view *page = col(12, 16);
  rk_view *pw = rk_add(page, rk_field("password", NULL));
  rk_field_set_secret(pw, true);
  show(w, page, "confirm");
  rk_controller *home = rk_window_root(w);
  rk_window_focus(w, pw);
  type_text(w, "hunter2");
  CHECK(!strcmp(rk_field_text(pw), "hunter2") && !strcmp(pw->access_value, ""), "a secret field keeps the text for the app, none for a screen reader");
  key(w, 'A', RK_MOD_CTRL); key(w, 'C', RK_MOD_CTRL);
  char *clip = rk__platform()->clip_get ? rk__platform()->clip_get() : NULL;
  CHECK(!clip || !strstr(clip, "hunter2"), "nor for the clipboard");
  free(clip);
  rk_confirm_desc d = { .size = sizeof d, .title = "Delete 3 builds?", .text = "This cannot be undone.", .ok = "delete", .cancel_is_safe = true };
  answers = 0;
  rk_confirm(home, &d, answered, NULL);
  rk_app_run_for(500);
  rk_view *focused = rk_window_focused(w);
  CHECK(focused && focused->cls == &button_class && !strcmp(((button *)focused->state)->label, "cancel"), "the safe answer has focus");
  rk_view *del = rk_view_find(w->sheets, "delete");
  CHECK(del && ((button *)del->state)->kind == RK_BUTTON_DESTRUCTIVE, "what cannot be undone is the destructive button");
  shot(w, "confirm");
  rk_window_key(w, RK_KEY_ENTER);
  rk_app_run_for(600);
  CHECK(answers == 1 && !answer_ok && !w->sheets->nkids, "Enter on cancel: answered no, once, and gone");
  rk_confirm(home, &d, answered, NULL);
  rk_app_run_for(500);
  rk_view_tap(rk_view_find(w->sheets, "delete"));
  rk_app_run_for(600);
  CHECK(answers == 2 && answer_ok, "delete: answered yes");
  rk_confirm(home, &d, answered, NULL);
  rk_app_run_for(500);
  rk_window_key(w, RK_KEY_ESCAPE);
  rk_app_run_for(600);
  CHECK(answers == 3 && !answer_ok, "Escape answers cancel");
  /* an answer is given as the sheet starts to leave; a close request while it leaves changes none and asks nothing, it
     only ends the leaving at once; focus comes back once the sheet has gone */
  rk_window_focus(w, pw);
  rk_confirm(home, &d, answered, NULL);
  rk_app_run_for(500);
  rk_view_tap(rk_view_find(w->sheets, "delete"));
  rk_app_run_for(30);
  bool leaving = w->sheets->nkids > 0, held = !rk_window_focused(w);
  click(w, (rk_point){ 350, 420 }, 10);
  CHECK(leaving && held && answers == 4 && answer_ok && !w->sheets->nkids, "delete, then a tap on the shading while it leaves: still yes, gone at once (%d %d)", answers, answer_ok);
  CHECK(rk_window_focused(w) == pw, "focus is back once the sheet has gone");
  rk_confirm(home, &d, answered, NULL);
  rk_app_run_for(500);
  rk_view_tap(rk_view_find(w->sheets, "delete"));
  rk_app_run_for(30);
  key(w, RK_KEY_ESCAPE, 0);
  CHECK(answers == 5 && answer_ok && !w->sheets->nkids, "Escape while it leaves: still yes, gone at once");
  done(w);
}

/* While a sheet leaves, a press beside its box reaches what is there and ends the leaving; one in its box does nothing. */
static int pressed_beneath;
static void press_beneath(rk_view *b, void *u) { (void)b; (void)u; pressed_beneath++; }

static void test_sheet_leaving_press(void) {
  rk_window *w = window(700, 460);
  rk_view *page = rk_view_create();
  rk_view_set_frame(rk_add(page, rk_button("beneath", press_beneath, NULL)), (rk_rect){ 0, 0, 700, 460 });
  show(w, page, "beneath");
  rk_confirm_desc d = { .size = sizeof d, .title = "Delete 3 builds?", .ok = "delete", .cancel_is_safe = true };
  answers = 0;
  for (int inside = 0; inside < 2; inside++) {
    rk_confirm(rk_window_root(w), &d, answered, NULL);
    rk_app_run_for(500);
    rk_view *yes = rk_view_find(w->sheets, "delete");
    rk_rect r = rk__window_rect(yes);
    pressed_beneath = 0;
    rk_view_tap(yes);
    rk_app_run_for(30);
    bool leaving = w->sheets->nkids > 0;
    click(w, inside ? (rk_point){ r.x + r.w / 2, r.y + r.h / 2 } : (rk_point){ 350, 420 }, 10);
    if (inside) CHECK(leaving && !pressed_beneath && w->sheets->nkids, "a second click on a leaving sheet's button presses nothing beneath and ends nothing (%d)", pressed_beneath);
    else CHECK(leaving && pressed_beneath == 1 && !w->sheets->nkids, "a press beside a leaving sheet reaches the page, and the sheet is gone (%d)", pressed_beneath);
    rk_app_run_for(600);
    CHECK(answers == inside + 1 && answer_ok && !w->sheets->nkids, "its answer stays, given once (%d)", answers);
  }
  done(w);
}

/* The box moves up as it leaves: a second click near its bottom edge, where it stood, still presses nothing, neither in the
   page nor in a sheet that came over it. */
static void test_sheet_leaving_where_it_stood(void) {
  rk_window *w = window(700, 460);
  rk_view *page = rk_view_create();
  rk_view_set_frame(rk_add(page, rk_button("beneath", press_beneath, NULL)), (rk_rect){ 0, 0, 700, 460 });
  show(w, page, "beneath");
  rk_confirm_desc d = { .size = sizeof d, .title = "Delete 3 builds?", .ok = "delete", .cancel_is_safe = true };
  for (int over = 0; over < 2; over++) {
    answers = 0; pressed_beneath = 0;
    rk_confirm(rk_window_root(w), &d, answered, NULL);
    rk_app_run_for(500);
    rk_view *yes = rk_view_find(w->sheets, "delete"), *box = w->sheets->kids[1];
    rk_rect stood = rk__window_rect(box), at = rk__window_rect(yes);
    rk_point p = over ? (rk_point){ at.x + at.w / 2, at.y + at.h / 2 } : (rk_point){ stood.x + stood.w / 2, stood.y + stood.h - 1 };
    rk_view_tap(yes);
    if (over) rk_confirm(rk_window_root(w), &d, answered, NULL);
    rk_app_run_for(120);
    rk_rect now = rk__window_rect(box);
    bool left = box->leaving && now.y + now.h < stood.y + stood.h - 2;
    click(w, p, 10);
    CHECK(left && !pressed_beneath && answers == 1, over ? "nor does it answer the sheet that came over it (%d, %d)" : "a second click where a leaving sheet stood presses nothing beneath (%d, %d)", pressed_beneath, answers);
    rk_app_run_for(600);
    if (over) { rk_view_tap(rk_view_find(w->sheets, "delete")); rk_app_run_for(600); }
    CHECK(answers == over + 1 && !w->sheets->nkids, "and all is gone then (%d)", answers);
  }
  done(w);
}

/* The calls say what they do and say when they are misused: a timer once or again, listeners that end, a history per
   window, a date by its parts, a field told only of the user, segments with none yet, a custom view's value moving
   with the motion; a wrong kind, a missing size, an unknown icon or another thread reported. */
static int ticks, changes;
static void tick(void *u) { (void)u; ticks++; }
static void changed_look(void *u) { (void)u; changes++; }
static void field_told(rk_view *f, void *u) { (void)f; (void)u; changes++; }
static void act_up(void *u) { (*(int *)u)++; }
static void act_down(void *u) { (*(int *)u)--; }
static void *off_thread(void *u) { (void)u; rk_release(rk_label("from elsewhere", RK_TEXT_BODY)); return NULL; }

/* What a view says and offers changes after it is made: every property has its setter. */
static void test_setters(void) {
  rk_view *b = rk_button("save", NULL, NULL);
  rk_size was = rk_view_measure(b, (rk_size){ INFINITY, INFINITY });
  rk_button_set_label(b, "save everything");
  CHECK(rk_view_measure(b, (rk_size){ INFINITY, INFINITY }).w > was.w && rk_view_find(b, "save everything") == b, "a button's new label is drawn and found");
  rk_release(b);
  rk_view *l = rk_label("Today", RK_TEXT_BODY);
  float h = rk_view_measure(l, (rk_size){ 400, INFINITY }).h;
  rk_label_set_style(l, RK_TEXT_GROUP);
  CHECK(rk_view_measure(l, (rk_size){ 400, INFINITY }).h > h, "a label takes a new style");
  rk_release(l);
  const char *three[] = { "a", "b", "c" }, *two[] = { "x", "y" };
  rk_view *seg = rk_segments(three, 3, 2), *sel = rk_select(three, 3, 1), *ch = rk_choices(three, 3, 0);
  rk_control_set_options(seg, two, 2); rk_control_set_options(sel, two, 2); rk_control_set_options(ch, two, 2);
  CHECK(rk_control_value(seg) == -1 && rk_control_value(sel) == 1 && rk_control_value(ch) == 0, "new options keep a choice they have, let go one they lack");
  rk_release(seg); rk_release(sel); rk_release(ch);
  rk_view *sl = rk_slider(0, 100, 10, 80);
  rk_control_set_range(sl, 0, 50, 5);
  CHECK(rk_control_value(sl) == 50, "a new range fits the value in (%g)", rk_control_value(sl));
  rk_release(sl);
  rk_view *k = rk_check("wifi", true), *f = rk_field("Mail", "name@example.com"), *i = rk_icon("home", RK_ROLE_TEXT);
  int said = logged;
  rk_control_set_label(k, "bluetooth"); rk_field_set_label(f, "Address"); rk_field_set_placeholder(f, "street"); rk_icon_set(i, "bell", RK_ROLE_ACCENT);
  CHECK(logged == said, "setters on their own kinds say nothing (%s)", logged_last);
  rk_release(k); rk_release(f); rk_release(i);
  rk_view *row = rk_hstack(), *a1 = rk_add(row, rk_label("a", RK_TEXT_BODY));
  rk_view_set_frame(row, (rk_rect){ 0, 0, 200, 100 });
  rk__layout(row);
  CHECK(rk_view_frame(a1).h < 100, "a row keeps its children to the start across (AUTO)");
  rk_release(row);
}

static void test_api_rules(void) {
  rk_view *bar = rk_hstack();
  rk_view *more = rk_add(bar, rk_button(NULL, NULL, NULL));
  rk_button_set_icon(more, "more");
  rk_view *edit = rk_add(bar, rk_button("edit", NULL, NULL));
  rk_button_set_icon(edit, "edit");
  CHECK(rk_view_find(bar, "more") == more && rk_view_find(bar, "edit") == edit, "a button is found by its label, or its icon alone");
  rk_release(bar);
  ticks = 0;
  rk_app_after(10, tick, NULL);
  uint32_t every = rk_app_every(10, tick, NULL);
  rk_app_run_for(55);
  rk_app_cancel(every);
  int t1 = ticks;
  rk_app_run_for(50);
  CHECK(t1 >= 5 && ticks == t1, "after runs once, every again and again until cancelled (%d)", t1);
  changes = 0;
  uint32_t l = rk_app_on_change(changed_look, NULL);
  rk_app_set_theme(RK_THEME_DARK);
  rk_app_cancel(l);
  rk_app_set_theme(RK_THEME_LIGHT);
  CHECK(changes == 1, "a change listener ends with rk_app_cancel (%d)", changes);
  rk_window *a = window(400, 300), *b = window(400, 300);
  show(a, col(8, 8), "a"); show(b, col(8, 8), "b");
  int na = 0, nb = 0;
  rk_window_do(a, &(rk_action){ .size = sizeof(rk_action), .label = "a", .run = act_up, .undo = act_down, .user = &na });
  rk_window_do(b, &(rk_action){ .size = sizeof(rk_action), .label = "b", .run = act_up, .undo = act_down, .user = &nb });
  CHECK(rk_window_undo(a) && na == 0 && nb == 1 && !rk_window_undo(a), "undo in one window takes back only what was done there");
  int was = logged;
  rk_window_do(a, &(rk_action){ .label = "no size", .run = act_up, .user = &na });
  CHECK(na == 0 && logged == was + 1, "an action without its size: not run, and said");
  done(b);
  rk_view *page = col(8, 8);
  rk_view *date = rk_add(page, rk_date(2026, 10, 14));
  rk_view *f = rk_add(page, rk_field("name", NULL));
  rk_view *seg = rk_add(page, rk_segments((const char *const[]){ "a", "b" }, 2, -1));
  show(a, page, "rules");
  int y, m, d;
  CHECK(rk_date_value(date, &y, &m, &d) && y == 2026 && m == 10 && d == 14, "a date by its parts");
  rk_date_set_value(date, 0, 0, 0);
  CHECK(!rk_date_value(date, NULL, NULL, NULL), "cleared: none");
  changes = 0;
  rk_field_on_change(f, field_told, NULL);
  rk_field_set_text(f, "set by the app");
  rk_window_focus(a, f); type_text(a, "!");
  CHECK(changes == 1, "a field's handler hears the user, not the app (%d)", changes);
  CHECK(rk_control_value(seg) == -1, "segments may have none chosen yet");
  was = logged;
  rk_label_set_text(seg, "x");
  rk_tree_add(f, -1, "x");
  CHECK(logged == was + 2 && strstr(logged_last, "rk_tree_add") && strstr(logged_last, "not a tree"), "a call on the wrong kind of view is said: %s", logged_last);
  was = logged;
  rk_release(rk_icon("no-such-icon", RK_ROLE_TEXT));
  CHECK(logged == was + 1 && strstr(logged_last, "no-such-icon"), "an unknown icon is said");
  rk_view *custom = rk_add(page, rk_view_create());
  rk_animate_begin(RK_MOTION_MORPH);
  rk_view_animate_value(custom, 1);
  rk_animate_commit();
  rk_app_run_for(rk_duration_of(RK_DURATION_WHOLE) / 2);
  float mid = rk_view_value(custom);
  rk_app_run_for(rk_duration_of(RK_DURATION_WHOLE));
  CHECK(mid > 0.1f && mid < 0.99f && rk_view_value(custom) == 1, "a custom view's value moves with the morph motion (%.2f half way)", mid);
#if !defined(_WIN32)
  was = logged;
  pthread_t th;
  pthread_create(&th, NULL, off_thread, NULL);
  pthread_join(th, NULL);
  CHECK(logged > was && strstr(logged_last, "another thread"), "a call from another thread is said");
#endif
  done(a);
}

static void test_tree(void) {
  rk_window *w = window(560, 420);
  rk_view *root = col(16, 24);
  rk_view *tr = rk_add(root, rk_tree());
  int src = rk_tree_add(tr, -1, "src"), ui = rk_tree_add(tr, src, "ui");
  int button = rk_tree_add(tr, ui, "button.c"), field = rk_tree_add(tr, ui, "field.c");
  int core = rk_tree_add(tr, src, "core.c"), docs = rk_tree_add(tr, -1, "docs");
  int guide = rk_tree_add(tr, docs, "guide.md"), readme = rk_tree_add(tr, -1, "README.md");
  rk_tree_set_meta(tr, core, "failed", RK_STATUS_ERROR);
  rk_tree_set_meta(tr, readme, "2 kB", RK_STATUS_NONE);
  rk_tree_on_show(tr, tree_show, NULL);
  rk_tree_on_toggle(tr, tree_toggled, NULL);
  show(w, root, "tree");
  float H = rk_metric_of(RK_ROW_HEIGHT);
  CHECK(CLOSE_TO(tr->frame.h, 3 * H, 0.5f), "closed, only the top rows: %g", tr->frame.h);
  CHECK(rk_tree_parent(tr, field) == ui && !strcmp(rk_tree_title(tr, guide), "guide.md"), "parents and titles");
  /* the keyboard: Right opens, Right again goes in, Down moves without selecting */
  rk_window_focus(w, tr);
  key(w, RK_KEY_RIGHT, 0);
  CHECK(rk_tree_is_open(tr, src) && tree_toggles == 1, "Right opens the branch");
  rk_app_run_for(120);
  CHECK(tr->frame.h > 3 * H + 1 && tr->frame.h < 5 * H - 1, "half open, the rows below make room: %g", tr->frame.h);
  rk_app_run_for(300);
  CHECK(CLOSE_TO(tr->frame.h, 5 * H, 0.5f), "open: its two rows too");
  key(w, RK_KEY_RIGHT, 0);
  key(w, RK_KEY_RIGHT, 0);
  key(w, RK_KEY_RIGHT, 0);
  key(w, RK_KEY_DOWN, 0);
  CHECK(rk_tree_is_open(tr, ui) && rk_tree_selected(tr) == -1, "in and open, nothing selected yet");
  key(w, RK_KEY_ENTER, 0);
  CHECK(tree_shown == field && rk_tree_selected(tr) == field, "Enter selects and shows: %d", tree_shown);
  /* Left goes up, then closes */
  key(w, RK_KEY_LEFT, 0);
  key(w, RK_KEY_LEFT, 0);
  CHECK(!rk_tree_is_open(tr, ui), "Left goes up to the branch, then closes it");
  /* a letter: the next row that starts with it */
  type_text(w, "r");
  key(w, RK_KEY_ENTER, 0);
  CHECK(tree_shown == readme, "a letter goes to README.md");
  /* * opens every sibling */
  type_text(w, "*");
  rk_app_run_for(400);
  CHECK(rk_tree_is_open(tr, src) && rk_tree_is_open(tr, docs), "* opens the siblings");
  /* the pointer: a click on the chevron opens without selecting; a click on the row selects and shows */
  rk_rect r = rk__window_rect(tr);
  float ui_y = r.y + 1.5f * H;                                 /* src, ui, ... */
  click(w, (rk_point){ r.x + rk_metric_of(RK_SPACE_M) + 8, ui_y }, 30);
  rk_app_run_for(400);
  CHECK(rk_tree_is_open(tr, ui) && rk_tree_selected(tr) == readme, "the chevron opens, the selection stays");
  click(w, (rk_point){ r.x + 120, r.y + 2.5f * H }, 30);       /* button.c */
  CHECK(tree_shown == button, "a click selects and shows button.c: %d", tree_shown);
  rk_app_run_for(500);
  click(w, (rk_point){ r.x + 120, r.y + 5.5f * H }, 30);       /* docs: twice opens and closes */
  rk_app_run_for(60);
  click(w, (rk_point){ r.x + 120, r.y + 5.5f * H }, 30);
  CHECK(!rk_tree_is_open(tr, docs), "a double click closes docs");
  rk_app_run_for(500);
  rk_window_focus(w, tr);                                      /* from the keyboard again: the active row is ringed */
  key(w, RK_KEY_DOWN, 0);
  rk_app_run_for(300);
  shot(w, "tree");
  done(w);
}

/* A split: side by side with a handle that drags the list's width; compact, one pane at a time, as places. */
static float split_told = -1;
static void split_resized(rk_view *sp, float width, void *u) { (void)sp; (void)u; split_told = width; }
static void split_item(int index, rk_list_item *out, void *user) {
  static char t[32];
  (void)user;
  snprintf(t, sizeof t, "Run %d", 4182 - index);
  out->title = t; out->meta = index % 3 ? "done" : NULL; out->status = index % 3 ? RK_STATUS_NONE : RK_STATUS_ERROR;
}
static void pointer(rk_window *w, int type, rk_point p) {
  rk_event e = { sizeof e, type, rk_app_now(), p, 0, 0, 0, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &e);
}

static void test_split(void) {
  rk_window *w = window(1100, 560);
  rk_view *detail = col(16, 0);
  rk_add(detail, rk_label("Run 4182", RK_TEXT_GROUP));
  rk_add(detail, rk_label("Nightly import, failed after 3 min.", RK_TEXT_BODY));
  rk_view *sp = rk_split(rk_list(40, split_item, NULL), detail, "runs");
  rk_split_on_resize(sp, split_resized, NULL);
  rk_window_show(w, rk_controller_create_with_view(sp, "runs"));
  rk_app_run_for(100);
  float own = 4 * rk_metric_of(RK_TILE_UNIT) + 3 * rk_metric_of(RK_SPACE_S), min = rk_metric_of(RK_PANE_MIN);
  CHECK(rk_split_is_sideways(sp) && CLOSE_TO(rk_split_width(sp), own, 0.5f), "sideways, the list four tiles wide: %g", rk_split_width(sp));
  rk_view *handle = rk_view_child(sp, 3);
  rk_rect hr = rk__window_rect(handle);
  CHECK(CLOSE_TO(hr.w, 9, 0.1f) && CLOSE_TO(hr.x + hr.w / 2 - rk__window_rect(sp).x, own + 0.5f, 0.6f), "the handle lies over the hairline");
  CHECK(CLOSE_TO(rk__window_rect(detail).x - rk__window_rect(sp).x, own + 1 + rk_metric_of(RK_SPACE_L), 0.5f), "the detail starts space-l after it");
  /* the keyboard */
  rk_window_focus(w, handle);
  key(w, RK_KEY_RIGHT, 0);
  CHECK(CLOSE_TO(rk_split_width(sp), own + 16, 0.5f) && CLOSE_TO(split_told, own + 16, 0.5f), "Right widens by space-m and tells");
  key(w, RK_KEY_LEFT, RK_MOD_SHIFT);
  CHECK(CLOSE_TO(rk_split_width(sp), own + 16 - 64, 0.5f), "Shift+Left by four times that");
  key(w, RK_KEY_HOME, 0);
  CHECK(CLOSE_TO(rk_split_width(sp), min, 0.5f), "Home: the narrowest, pane-min");
  key(w, RK_KEY_END, 0);
  CHECK(CLOSE_TO(rk_split_width(sp), rk__window_rect(sp).w - min - 1, 0.5f), "End: the widest, the detail at pane-min");
  /* the pointer: a drag, then a double click gives the own width back */
  rk_split_set_width(sp, 500);
  rk_app_run_for(50);
  hr = rk__window_rect(handle);
  rk_point at = { hr.x + 4, hr.y + 100 };
  pointer(w, RK_EVENT_POINTER_DOWN, at);
  pointer(w, RK_EVENT_POINTER_MOVE, (rk_point){ at.x + 30, at.y });
  pointer(w, RK_EVENT_POINTER_MOVE, (rk_point){ at.x + 60, at.y });
  pointer(w, RK_EVENT_POINTER_UP, (rk_point){ at.x + 60, at.y });
  CHECK(CLOSE_TO(rk_split_width(sp), 560, 0.5f) && CLOSE_TO(split_told, 560, 0.5f), "a drag moves the edge with the pointer: %g", rk_split_width(sp));
  rk_app_run_for(500);
  hr = rk__window_rect(handle);
  click(w, (rk_point){ hr.x + 4, hr.y + 100 }, 20);
  rk_app_run_for(60);
  click(w, (rk_point){ hr.x + 4, hr.y + 100 }, 20);
  CHECK(CLOSE_TO(rk_split_width(sp), own, 0.5f) && split_told == 0, "a double click: its own width again");
  rk_split_set_detail_shown(sp, true);
  rk_window_focus(w, NULL);                                    /* the handle lets go of the focus: a hairline again */
  rk_app_run_for(600);
  shot(w, "split");
  /* compact: one pane at a time, the crumb and Escape go back */
  rk__window_resized(w, 560, 560, 1);
  rk_app_run_for(100);
  CHECK(!rk_split_is_sideways(sp) && rk_split_is_detail_shown(sp) && rk_view_child(sp, 0)->hidden, "compact: the detail shown before stays");
  key(w, RK_KEY_ESCAPE, 0);
  rk_app_run_for(1200);
  CHECK(!rk_split_is_detail_shown(sp) && rk_view_child(sp, 1)->hidden, "nothing focused, Escape still goes back to the list");
  rk_split_set_detail_shown(sp, true);
  rk_app_run_for(120);
  CHECK(!rk_split_is_detail_shown(sp) && !rk_view_child(sp, 0)->hidden, "the list leaves first");
  rk_app_run_for(1200);
  CHECK(rk_split_is_detail_shown(sp) && rk_window_focused(w) == rk_view_child(sp, 2), "then the detail, the crumb focused");
  shot(w, "split-compact");
  key(w, RK_KEY_ESCAPE, 0);
  rk_app_run_for(1200);
  CHECK(!rk_split_is_detail_shown(sp), "Escape goes back to the list");
  done(w);
}

/* Compact, the panes of a split go as places do: forward to the detail, the other way round back to the list; asked back
   while one still leaves, the running change finishes first and the list is what shows in the end. */
static void test_split_compact_change(void) {
  rk_window *w = window(560, 560);
  rk_view *list = col(16, 0), *detail = col(16, 0);
  rk_view *row = rk_add(list, rk_label("runs", RK_TEXT_BODY)), *line = rk_add(detail, rk_label("Run 4182", RK_TEXT_BODY));
  rk_view *sp = rk_split(list, detail, "runs");
  rk_window_show(w, rk_controller_create_with_view(sp, "runs"));
  rk_app_run_for(600);
  rk_split_set_detail_shown(sp, true);
  rk_app_run_for(60);
  CHECK(row->ptransform.translate_x < 0, "to the detail, the list leaves towards the leading edge (%g)", row->ptransform.translate_x);
  rk_app_run_for(1200);
  rk_split_set_detail_shown(sp, false);
  rk_app_run_for(60);
  CHECK(line->ptransform.translate_x > 0, "back, the detail leaves towards the trailing edge (%g)", line->ptransform.translate_x);
  rk_app_run_for(1200);
  rk_split_set_detail_shown(sp, true);
  rk_app_run_for(60);
  rk_split_set_detail_shown(sp, false);
  rk_app_run_for(1200);
  CHECK(!rk_split_is_detail_shown(sp) && !list->hidden, "asked back while the list leaves, the list shows");
  done(w);
}

/* The detail's next item slides in from the side of travel, only after a real advance (docs/motion.md, next item). */
static void test_split_reveal(void) {
  rk_window *w = window(1100, 560);
  rk_view *detail = rk_label("Run 4182", RK_TEXT_GROUP);
  rk_view *sp = rk_split(rk_label("runs", RK_TEXT_BODY), detail, "runs");
  rk_split_reveal(sp, 1);
  rk_window_show(w, rk_controller_create_with_view(sp, "runs"));
  rk_app_run_for(30);
  CHECK(rk_split_is_detail_shown(sp) && detail->ptransform.translate_x == 0 && !detail->anims, "the first display never slides");
  rk_split_set_detail_shown(sp, false);
  rk_split_set_detail_shown(sp, true);
  rk_app_run_for(30);
  CHECK(detail->ptransform.translate_x > 0 && detail->ptransform.translate_x < RK_TOK_SLIDE_DISTANCE && detail->popacity < 1,
        "an item where there was none slides in from the trailing side (%g)", detail->ptransform.translate_x);
  rk_app_run_for(600);
  rk_split_set_detail_shown(sp, true);
  rk_app_run_for(30);
  CHECK(detail->ptransform.translate_x == 0 && !detail->anims, "the same item shown again stays still");
  rk_split_reveal(sp, -1);
  rk_app_run_for(30);
  CHECK(detail->ptransform.translate_x < 0 && detail->ptransform.translate_x > -RK_TOK_SLIDE_DISTANCE, "the previous item comes from the leading side (%g)", detail->ptransform.translate_x);
  rk_app_run_for(600);
  CHECK(detail->ptransform.translate_x == 0 && detail->popacity == 1, "and stands where the last one was");
  rk_split_reveal(sp, 0);
  rk_app_run_for(30);
  CHECK(detail->ptransform.translate_x == 0 && !detail->anims, "0: a replace, still");
  rk_split_reveal(sp, 1);
  rk_app_run_for(30);
  CHECK(detail->ptransform.translate_x > 0, "the next item from the trailing side (%g)", detail->ptransform.translate_x);
  rk_app_run_for(600);
  /* compact: the panes come and go instead, and a detail in sight stays still */
  rk__window_resized(w, 560, 560, 1);
  rk_split_set_detail_shown(sp, false);
  rk_app_run_for(1200);
  CHECK(!rk_split_is_sideways(sp) && !rk_split_is_detail_shown(sp), "compact, the list");
  rk_split_reveal(sp, 1);
  rk_app_run_for(1200);
  CHECK(rk_split_is_detail_shown(sp) && !rk_view_child(sp, 1)->hidden && rk_view_child(sp, 0)->hidden, "compact: the next item brings the detail");
  rk_split_reveal(sp, -1);
  rk_app_run_for(30);
  CHECK(rk_split_is_detail_shown(sp) && detail->ptransform.translate_x == 0 && !detail->anims, "compact, the detail in sight: still");
  int was = logged;
  rk_split_reveal(detail, 1);
  CHECK(logged == was + 1, "a label is no split: said");
  done(w);
}

/* Sortable rows: the grip drags a row, the others step aside; the keyboard picks it up, moves it, puts it down. */
static int sort_from = -1, sort_to = -1, sort_moves;
static void sort_moved(rk_view *rows, int from, int to, void *u) { (void)rows; (void)u; sort_from = from; sort_to = to; sort_moves++; }
static const char *row_title(rk_view *rows, int i) { return ((row *)rk_view_child(rows, i)->state)->title; }

static void test_sort(void) {
  rk_window *w = window(520, 420);
  rk_view *root = col(16, 24);
  rk_view *rows = rk_add(root, rk_rows());
  static const char *const steps[] = { "Check out", "Build", "Test", "Package", "Deploy" };
  for (int i = 0; i < 5; i++) rk_rows_add(rows, steps[i], i == 4 ? "manual" : NULL, RK_STATUS_NONE);
  rk_rows_set_sortable(rows, sort_moved, NULL);
  show(w, root, "sort");
  rk_view *r0 = rk_view_child(rows, 0), *g0 = ((row *)r0->state)->grip;
  CHECK(g0 && g0->focusable, "each row has a grip that takes focus");
  float H = r0->frame.h;
  rk_rect gr = rk__window_rect(g0);
  rk_point at = { gr.x + 12, gr.y + gr.h / 2 };
  /* a press and a release without moving: no move */
  click(w, at, 30);
  CHECK(sort_moves == 0, "a click on the grip moves nothing");
  /* a drag: 3 px is not yet one; then the row lifts and follows, the others step aside */
  pointer(w, RK_EVENT_POINTER_DOWN, at);
  pointer(w, RK_EVENT_POINTER_MOVE, (rk_point){ at.x, at.y + 3 });
  CHECK(!((row *)r0->state)->lifted, "3 px: not lifted yet");
  pointer(w, RK_EVENT_POINTER_MOVE, (rk_point){ at.x, at.y + 2.2f * H });
  rk_app_run_for(300);
  rk_view *r1 = rk_view_child(rows, 0);                          /* the lifted row is drawn last */
  CHECK(((row *)r0->state)->lifted && rk_view_child(rows, 4) == r0, "lifted and drawn above the others");
  CHECK(CLOSE_TO(r0->ptransform.translate_y, 2.2f * H, 0.5f) && r1->ptransform.translate_y < -H + 1, "it follows; Build stepped up: %g", r1->ptransform.translate_y);
  shot(w, "sort");
  pointer(w, RK_EVENT_POINTER_UP, (rk_point){ at.x, at.y + 2.2f * H });
  CHECK(sort_moves == 1 && sort_from == 0 && sort_to == 2, "let go: moved from 0 to 2 (%d %d)", sort_from, sort_to);
  CHECK(!strcmp(row_title(rows, 0), "Build") && !strcmp(row_title(rows, 2), "Check out"), "in its new place");
  rk_app_run_for(600);
  CHECK(r0->ptransform.translate_y == 0 && !((row *)r0->state)->lifted, "settled");
  /* the keyboard: Space picks Deploy up, Up twice, Space puts it down */
  rk_view *dep = rk_view_child(rows, 4);
  rk_window_focus(w, ((row *)dep->state)->grip);
  key(w, RK_KEY_SPACE, 0);
  CHECK(((row *)dep->state)->lifted, "Space picks it up");
  key(w, RK_KEY_UP, 0); key(w, RK_KEY_UP, 0);
  key(w, RK_KEY_SPACE, 0);
  CHECK(rk_view_child(rows, 2) == dep && !((row *)dep->state)->lifted && sort_to == 2, "Up twice, Space puts it down at 2");
  /* Escape puts it back where it was picked up */
  key(w, RK_KEY_ENTER, 0); key(w, RK_KEY_DOWN, 0); key(w, RK_KEY_ESCAPE, 0);
  CHECK(rk_view_child(rows, 2) == dep && !((row *)dep->state)->lifted, "Escape puts it back");
  /* Alt+Down moves at once; rk_rows_move from the app */
  key(w, RK_KEY_DOWN, RK_MOD_ALT);
  CHECK(rk_view_child(rows, 3) == dep, "Alt+Down moves it at once");
  CHECK(rk_rows_move(rows, 3, 0) && rk_view_child(rows, 0) == dep && !rk_rows_move(rows, 0, 0), "rk_rows_move");
  rk_app_run_for(600);
  done(w);
}

/* A place to drop files: files dragged over it make the edge solid; dropped, the filter sorts them; a click asks the
   system's chooser. Nothing else takes files, so dropped beside it they are refused. */
static int drop_taken, drop_refused, drop_calls;
static char drop_first[64];
static void dropped(rk_view *d, const char *const *taken, int nt, const char *const *refused, int nr, void *u) {
  (void)d; (void)refused; (void)u;
  drop_calls++; drop_taken = nt; drop_refused = nr;
  snprintf(drop_first, sizeof drop_first, "%s", nt ? taken[0] : "");
}
static bool drag(rk_window *w, int type, rk_point p, const char *const *files, int n) {
  rk_event e = { sizeof e, type, rk_app_now(), p, 0, 0, 0, 0, 0, NULL, files, n };
  return rk__window_drag(w, &e);
}

static void test_drop(void) {
  rk_window *w = window(520, 360);
  rk_view *root = col(16, 24);
  rk_add(root, rk_label("files", RK_TEXT_LABEL));
  rk_view *d = rk_add(root, rk_drop("Drop pictures here", "or choose them · nothing leaves your device", "image/*", dropped, NULL));
  rk_add(root, rk_label("Beside the place, files are refused.", RK_TEXT_BODY));
  show(w, root, "drop");
  CHECK(d->frame.h >= 120, "120 px tall at least: %g", d->frame.h);
  shot(w, "drop");
  rk_rect r = rk__window_rect(d);
  rk_point in = { r.x + r.w / 2, r.y + r.h / 2 }, out = { r.x + 10, r.y + r.h + 30 };
  static const char *const files[] = { "/home/ada/a.png", "/home/ada/notes.txt", "/home/ada/C.JPG" };
  CHECK(drag(w, RK_EVENT_DRAG_ENTER, in, NULL, 0) && ((drop_zone *)d->state)->over, "dragged over it: taken, the edge solid");
  rk_app_run_for(300);
  shot(w, "drop-over");
  CHECK(!drag(w, RK_EVENT_DRAG_MOVE, out, NULL, 0) && !((drop_zone *)d->state)->over, "beside it: nothing takes them, it lets go");
  CHECK(!drag(w, RK_EVENT_DROP, out, files, 3) && drop_calls == 0, "dropped beside it: refused, nothing heard");
  drag(w, RK_EVENT_DRAG_ENTER, in, NULL, 0);
  CHECK(drag(w, RK_EVENT_DROP, in, files, 3), "dropped on it: taken");
  CHECK(drop_calls == 1 && drop_taken == 2 && drop_refused == 1 && !strcmp(drop_first, "/home/ada/a.png"), "image/* takes a.png and C.JPG, refuses notes.txt");
  CHECK(!((drop_zone *)d->state)->over, "the edge dashed again");
  static const char *const only_text[] = { "/home/ada/notes.txt" };
  drag(w, RK_EVENT_DROP, in, only_text, 1);
  CHECK(drop_calls == 1, "only refused files: nothing heard");
  CHECK(rk__accepts(".pdf, .md", "Report.PDF") && !rk__accepts(".pdf", "pdf") && rk__accepts("application/pdf", "a.pdf") && rk__accepts(NULL, "x"), "the filter");
  /* a click asks the system's chooser; its answer goes through the same filter */
  static const char *const chosen[] = { "/tmp/photo.jpeg", "/tmp/readme.md" };
  rk__headless_choice = chosen; rk__headless_nchoice = 2;
  click(w, in, 30);
  rk_app_run_for(300);
  CHECK(drop_calls == 2 && drop_taken == 1 && !strcmp(drop_first, "/tmp/photo.jpeg"), "a click: the chooser's photo taken (%d)", drop_calls);
  rk__headless_choice = NULL; rk__headless_nchoice = 0;
  done(w);
}

/* A notification goes to the system as given; without a title there is nothing to show. */
static void test_notify(void) {
  rk__headless_note[0] = 0;
  CHECK(rk_app_notify("Build 42 passed", "in 3 min") && !strcmp(rk__headless_note, "Build 42 passed: in 3 min"), "a notification: %s", rk__headless_note);
  CHECK(rk_app_notify("Synced", NULL) && !strcmp(rk__headless_note, "Synced: "), "no body: the title alone");
  CHECK(!rk_app_notify("", "lost") && !rk_app_notify(NULL, "lost") && !strcmp(rk__headless_note, "Synced: "), "no title: nothing");
}

/* A pivot down the side: its titles in a list, Up and Down pick, the one in sight steps in; a top pivot goes to the place. */
static void test_side_pivot(void) {
  rk_window *w = window(900, 500);
  rk_controller *nav = rk_pivot();
  static const char *const names[] = { "home", "builds", "people" };
  rk_view *pages[3];
  for (int i = 0; i < 3; i++) {
    pages[i] = col(16, 0);
    rk_add(pages[i], rk_label(names[i], RK_TEXT_GROUP));
    rk_view *rows = rk_add(pages[i], rk_rows());
    rk_rows_add(rows, "Nightly import", "failed", RK_STATUS_ERROR);
    rk_rows_add(rows, "schema.sql", "4 kB", RK_STATUS_NONE);
    rk_pivot_add(nav, names[i], pages[i]);
  }
  rk_pivot_set_layout(nav, RK_PIVOT_SIDE);
  rk_window_show(w, nav);
  rk_app_run_for(100);
  rk_view *strip = rk_view_child(rk_controller_view(nav), 0);
  rk_rect sr = rk__window_rect(strip), pr = rk__window_rect(pages[0]);
  CHECK(pr.x >= sr.x + sr.w && fabsf(pr.y - sr.y) < 1, "the titles stand beside the page, level with it");
  rk_window_focus(w, strip);
  key(w, RK_KEY_DOWN, 0);
  CHECK(rk_pivot_selected(nav) == 1, "Down picks the next title");
  rk_app_run_for(120);
  CHECK(rk_view_window(pages[0]) == w && rk_view_window(pages[1]) != w, "the place in sight leaves first");
  rk_app_run_for(1200);
  CHECK(rk_view_window(pages[1]) == w && rk_view_window(pages[0]) != w, "then the next one is there");
  rk_view *row = rk_view_child(rk_view_child(pages[1], 1), 1);
  CHECK(row->popacity == 1 && row->ptransform.translate_x == 0, "every part has come to rest");
  shot(w, "pivot-side");
  key(w, RK_KEY_UP, 0);
  rk_app_run_for(1200);
  CHECK(rk_pivot_selected(nav) == 0 && rk_view_window(pages[0]) == w, "Up goes back");
  /* a narrow window keeps the titles along the top, as the web's compact class does; wide again, down the side */
  rk__window_resized(w, 600, 500, 1);
  rk_app_run_for(100);
  sr = rk__window_rect(strip); pr = rk__window_rect(pages[0]);
  CHECK(pr.y >= sr.y + sr.h && sr.w > 500, "narrow: the strip runs along the top, the page below it");
  key(w, RK_KEY_RIGHT, 0);
  CHECK(rk_pivot_selected(nav) == 1, "narrow: Right picks the next title");
  rk_app_run_for(1200);
  shot(w, "pivot-side-narrow");
  rk__window_resized(w, 900, 500, 1);
  rk_app_run_for(100);
  sr = rk__window_rect(strip); pr = rk__window_rect(pages[1]);
  CHECK(pr.x >= sr.x + sr.w && fabsf(pr.y - sr.y) < 1, "wide again: the titles stand beside the page");
  done(w);
}

static void test_navigation(void) {
  rk_window *w = window(900, 600);
  rk_controller *home = rk_panorama();
  rk_view *s1 = col(16, 0);
  rk_add(s1, rk_label("Tiles, not cards.", RK_TEXT_GROUP));
  rk_view *grid = rk_add(s1, rk_tile_grid());
  rk_view *t = rk_add(grid, rk_tile("0.3", "release notes"));
  rk_tile_set_status(t, RK_STATUS_INFO, NULL);
  rk_view_on_activate(t, go_place, NULL);
  for (int i = 0; i < 4; i++) rk_tile_set_status(rk_add(grid, rk_tile("12", "builds")), i % 2 ? RK_STATUS_SUCCESS : RK_STATUS_NONE, NULL);
  rk_panorama_add(home, "rekta", s1, 0);
  rk_view *s2 = col(16, 0);
  rk_add(s2, rk_label("Second", RK_TEXT_GROUP));
  rk_panorama_add(home, "second", s2, 0);
  places_for_test = rk_places(home);
  rk_window_show(w, places_for_test);
  rk_app_run_for(100);
  rk_rect r = rk__window_rect(t);
  click(w, (rk_point){ r.x + r.w / 2, r.y + r.h / 2 }, 60);
  CHECK(rk_places_depth(places_for_test) == 2, "a tile goes to a place");
  rk_app_run_for(60);
  shot(w, "motion-go-out");
  rk_app_run_for(245);
  shot(w, "motion-go-in");
  rk_app_run_for(800);
  const char *title = rk__controller_shown_title(places_for_test);   /* what the title bar names */
  CHECK(title && !strcmp(title, "a place"), "title of the place: %s", title ? title : "(none)");
  shot(w, "place");
  key(w, RK_KEY_ESCAPE, 0);
  CHECK(rk_places_depth(places_for_test) == 1, "Escape goes back");
  rk_app_run_for(1200);
  CHECK(rk_view_window(t) == w && t->popacity == 1 && t->ptransform.rotate_y == 0, "home is back as it was");
  /* the wheel moves the panorama sideways; the strip follows */
  rk_event wheel = { sizeof wheel, RK_EVENT_WHEEL, 0, { 450, 300 }, 0, 0, 600, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &wheel);
  rk_app_run_for(800);
  CHECK(rk_controller_view(home)->value > 0, "scrolled: %g", rk_controller_view(home)->value);
  /* a sheet from the top edge; Escape lets it leave the way it came */
  rk_view *q = col(16, 0);
  rk_add(q, rk_label("Reset the demo?", RK_TEXT_GROUP));
  rk_view *btn = rk_add(q, rk_button("reset", NULL, NULL));
  rk_button_set_kind(btn, RK_BUTTON_PRIMARY);
  rk_controller_present(home, rk_controller_create_with_view(q, "Reset?"));
  rk_app_run_for(400);
  CHECK(w->sheets->nkids == 2 && rk_window_focused(w) == btn, "a sheet: shading and box, focus inside");
  shot(w, "sheet");
  key(w, RK_KEY_ESCAPE, 0);
  rk_app_run_for(400);
  CHECK(w->sheets->nkids == 0, "dismissed");
  rk_window_toast(w, "One thing archived.", "undo", NULL, NULL);
  rk_app_run_for(400);
  CHECK(w->toasts->nkids == 1, "a toast");
  shot(w, "toast");
  rk_app_run_for(5400);
  CHECK(w->toasts->nkids == 0, "gone after its time");
  done(w);
}

/* A place called up (motion.md) rises in
   waves, section after section, and leaves all at once, downwards; between two such places the change goes sideways.
   The plan is read from the animations as they start; the frames after it show that every part comes to rest, and
   whether any turned. */
#define WATCHED 8
typedef struct watch {
  double begin[WATCHED], dur[WATCHED], fade[WATCHED], fade_begin[WATCHED];
  float x0[WATCHED], y0[WATCHED], angle0[WATCHED], turn;                 /* where each starts; the farthest angle seen after */
  bool landing[WATCHED];                                    /* both its curves are ease-landing */
  bool entered, rested;
} watch;

static const anim *anim_of(rk_view *v, int prop) {
  for (int k = 0; k < nanims; k++) if (anims[k].view == v && anims[k].prop == prop) return &anims[k];
  return NULL;
}

static bool runs_on(rk_view *v, const float curve[4]) {
  const anim *t = anim_of(v, RK_PROP_TRANSFORM);
  return t && !memcmp(t->ease, curve, 4 * sizeof *curve);
}

/* What arrives sideways or comes to rest never runs on the curve of leaving, which ends at full speed. */
static void test_arrival_curves(void) {
  rk_window *w = window(1100, 560);
  rk_view *detail = rk_label("Run 4182", RK_TEXT_GROUP);
  rk_view *sp = rk_split(rk_label("runs", RK_TEXT_BODY), detail, "runs");
  rk_window_show(w, rk_controller_create_with_view(sp, "runs"));
  rk_app_run_for(600);
  rk_split_reveal(sp, 1);
  rk_app_run_for(30);
  rk_split_reveal(sp, 1);
  rk_app_run_for(5);
  CHECK(runs_on(detail, rk__ease_landing), "a split's next item arrives on ease-landing");
  done(w);

  w = window(560, 560);
  rk_controller *facets = rk_pivot();
  rk_view *second = col(16, 0);
  rk_pivot_add(facets, "one", col(16, 0));
  rk_pivot_add(facets, "two", second);
  rk_controller *places = rk_pivot();                          /* a facet pivot sits inside a place */
  rk_pivot_add_controller(places, facets);
  rk_window_show(w, places);
  rk_app_run_for(600);
  rk_pivot_select(facets, 1);
  rk_app_run_for(5);
  const anim *slide = anim_of(second, RK_PROP_TRANSFORM);
  CHECK(slide && slide->from[0] == RK_TOK_SLIDE_DISTANCE && runs_on(second, rk__ease_landing), "a facet arrives on ease-landing");
  done(w);

  w = window(560, 420);
  rk_view *root = col(16, 24), *tr = rk_add(root, rk_tree());
  int src = rk_tree_add(tr, -1, "src");
  rk_tree_add(tr, src, "core.c");
  show(w, root, "tree");
  const node *branch = &((tree *)tr->state)->nodes[src];
  rk_tree_set_open(tr, src, true);
  CHECK(branch->grow.ease == rk__ease_landing, "a branch opens on ease-landing");
  rk_app_run_for(600);
  rk_tree_set_open(tr, src, false);
  CHECK(branch->grow.ease == rk__ease_base, "it closes on ease-base: the rows below come to rest");
  done(w);
}

/* Pressing an accent fill lays the neutral its words are not: in dark teal the words are the ground, so the veil is
   light and the fill gets lighter. */
static void test_accent_veil(void) {
  CHECK(rk__accent_veil() == rk_color_of(RK_ROLE_HOVER_FILL), "ink keeps the veil of a fill");
  rk_app_set_accent_named("teal");
  CHECK(rk__accent_veil() == rk_color_of(RK_ROLE_HOVER_FILL), "ink words on light teal: the ground's veil");
  rk_app_set_theme(RK_THEME_DARK);
  CHECK(rk__accent_veil() == rk_color_of(RK_ROLE_HOVER), "ground words on dark teal: ink's veil");
  rk_window *w = window(420, 320);
  rk_view *root = col(16, 24);
  rk_view *button = rk_add(root, rk_button("run", NULL, NULL)), *tr = rk_add(root, rk_tree());
  rk_button_set_kind(button, RK_BUTTON_PRIMARY);
  rk_tree_add(tr, -1, "src");
  show(w, root, "veil");
  rk_tree_select(tr, 0);
  rk_app_run_for(600);
  rk_view *fills[2] = { button, tr };
  for (int i = 0; i < 2; i++) {
    rk_rect r = rk__window_rect(fills[i]);
    rk_point at = { r.x + 3, r.y + rk_metric_of(RK_ROW_HEIGHT) / 2 };
    uint32_t rest = pixel_at(w, at.x, at.y);
    pointer(w, RK_EVENT_POINTER_DOWN, at);
    rk_app_run_for(600);
    uint32_t under = pixel_at(w, at.x, at.y);
    CHECK((under >> 8 & 0xff) > (rest >> 8 & 0xff), "pressed, accent fill %d gets lighter: %08x to %08x", i, rest, under);
    pointer(w, RK_EVENT_POINTER_UP, at);
    rk_app_run_for(600);
  }
  done(w);
  rk_app_set_theme(RK_THEME_SYSTEM);
  rk_app_set_accent(0, 0);
}

static void watch_places(rk_window *w, rk_view **u, int n, watch *r) {
  const float landing[4] = RK_TOK_EASE_LANDING;
  memset(r, 0, sizeof *r);
  double t0 = rk_app_now();
  while (!r->entered && rk_app_now() - t0 < 3000) {
    rk_app_run_for(1);
    r->entered = rk_view_window(u[0]) == w;
  }
  for (int i = 0; r->entered && i < n; i++) {
    const anim *t = anim_of(u[i], RK_PROP_TRANSFORM), *o = anim_of(u[i], RK_PROP_OPACITY);
    if (!t || !o) { r->entered = false; break; }
    r->begin[i] = t->delay; r->dur[i] = t->dur; r->x0[i] = t->from[0]; r->y0[i] = t->from[1]; r->angle0[i] = t->from[5];
    r->fade[i] = o->dur; r->fade_begin[i] = o->delay;
    r->landing[i] = !memcmp(t->ease, landing, sizeof landing) && !memcmp(o->ease, landing, sizeof landing);
  }
  for (int ms = 0; r->entered && ms < 3000 && !r->rested; ms += 5) {
    rk_app_run_for(5);
    r->rested = true;
    for (int i = 0; i < n; i++) {
      r->turn = RK_MAX(r->turn, fabsf(u[i]->ptransform.rotate_y));
      r->rested = r->rested && u[i]->ptransform.translate_x == 0 && u[i]->ptransform.translate_y == 0 && u[i]->ptransform.rotate_y == 0 && u[i]->popacity == 1;
    }
  }
}

/* A launcher: a title, its tiles, and four headings with a tile each: units 0 title, 1 and 2 tiles, then heading and
   tile in turn; entered from a home that is, or is not, called up itself */
#define PARTS 8
typedef struct launcher { rk_window *w; rk_controller *pl, *home, *place; rk_view *units[PARTS], *last, *door, *homes[2]; } launcher;

static launcher launcher_make(bool home_called) {
  launcher l; memset(&l, 0, sizeof l); l.w = window(900, 1200);
  rk_view *h = col(16, 0);
  l.homes[0] = rk_add(h, rk_label("Home", RK_TEXT_TITLE));
  l.homes[1] = l.door = rk_add(rk_add(h, rk_tile_grid()), rk_tile("", "launcher"));
  l.home = rk_controller_create_with_view(h, "home");
  rk_controller_set_called(l.home, home_called);
  l.pl = rk_places(l.home);
  rk_window_show(l.w, l.pl);
  rk_app_run_for(1500);
  rk_view *p = col(16, 0), *grid;
  l.units[0] = rk_add(p, rk_label("Launcher", RK_TEXT_TITLE));
  grid = rk_add(p, rk_tile_grid());
  for (int i = 1; i < 3; i++) l.units[i] = rk_add(grid, rk_tile("", "an app"));
  for (int i = 0; i < 4; i++) {
    rk_view *head = rk_add(p, rk_label("a section", RK_TEXT_GROUP)), *tile = rk_add(rk_add(p, rk_tile_grid()), rk_tile("", "an app"));
    if (3 + 2 * i < PARTS) l.units[3 + 2 * i] = head;
    if (4 + 2 * i < PARTS) l.units[4 + 2 * i] = tile;
    l.last = tile;
  }
  l.place = rk_controller_create_with_view(p, "launcher");
  rk_controller_set_called(l.place, true);
  return l;
}

/* How the parts u leave, read as they start to: the way each goes, when, how long, and what still shows of it */
typedef struct leaving { bool all, out, turned; float x[WATCHED], y[WATCHED], from_y[WATCHED], from_o[WATCHED]; double at[WATCHED], dur[WATCHED]; } leaving;
static leaving leaving_of(rk_view **u, int n) {
  const float out[4] = RK_TOK_EASE_OUT;
  leaving r; memset(&r, 0, sizeof r); r.all = r.out = true;
  for (int i = 0; i < n; i++) {
    const anim *t = anim_of(u[i], RK_PROP_TRANSFORM), *o = anim_of(u[i], RK_PROP_OPACITY);
    if (!t || !o) { r.all = false; return r; }
    r.x[i] = t->to[0] - t->from[0]; r.y[i] = t->to[1] - t->from[1]; r.at[i] = t->delay; r.dur[i] = t->dur;
    r.from_y[i] = t->from[1]; r.from_o[i] = o->from[0];
    r.all = r.all && o->to[0] == 0 && o->delay == t->delay && o->dur == t->dur;
    r.out = r.out && !memcmp(t->ease, out, sizeof out) && !memcmp(o->ease, out, sizeof out);
    r.turned = r.turned || t->to[5] != 0;
  }
  return r;
}

static watch launcher_go(launcher *l) {
  watch r;
  rk_places_go(l->pl, l->place);
  watch_places(l->w, l->units, PARTS, &r);
  return r;
}

static void test_rise(void) {
  double beat = RK_TOK_DURATION_GREET, d = rk_duration_of(RK_DURATION_WHOLE), fade = rk_duration_of(RK_DURATION_SMALL);
  launcher l = launcher_make(false);
  watch r = launcher_go(&l);
  CHECK(r.entered && r.rested, "a place called up is entered and every part comes to rest");
  CHECK(r.turn == 0 && r.angle0[0] == 0, "a place called up is not turned in (%g degrees)", r.turn);
  bool way = true, whole = true;
  for (int i = 0; i < PARTS; i++) {
    way = way && r.y0[i] == RK_TOK_ARRIVE_DISTANCE && r.x0[i] == 0 && r.landing[i];
    whole = whole && r.dur[i] == d && r.fade[i] == fade && r.fade_begin[i] == r.begin[i];
  }
  CHECK(way, "each part rises arrive-distance from below on ease-landing (%g, %g px)", r.x0[0], r.y0[0]);
  CHECK(whole, "over the whole duration-whole, whole after duration-small (%g, %g ms)", r.dur[0], r.fade[0]);
  CHECK(r.begin[0] == 0 && r.begin[1] == 0 && r.begin[2] == 0, "the title comes with the first section, at once (%g, %g, %g)", r.begin[0], r.begin[1], r.begin[2]);
  CHECK(r.begin[3] == beat && r.begin[4] == beat && r.begin[5] == 2 * beat && r.begin[6] == 2 * beat && r.begin[7] == 3 * beat, "then section by section, a beat apart, each heading with its tiles (%g, %g, %g, %g, %g)", r.begin[3], r.begin[4], r.begin[5], r.begin[6], r.begin[7]);
  done(l.w);
  /* the picture: the first section well up, the last ones on their way */
  l = launcher_make(false);
  rk_places_go(l.pl, l.place);
  while (rk_view_window(l.units[0]) != l.w) rk_app_run_for(1);
  const anim *last = anim_of(l.last, RK_PROP_TRANSFORM);
  CHECK(last && last->delay == 3 * beat, "a fifth section comes with the fourth (%g)", last ? last->delay : -1);
  rk_app_run_for(2.5 * beat);
  shot(l.w, "motion-rise");
  done(l.w);
  /* reduced motion: all at once */
  rk_app_set_motion(RK_MOTION_PREF_OFF);
  l = launcher_make(false);
  rk_places_go(l.pl, l.place);
  rk_app_run_for(1);
  bool there = rk_view_window(l.units[0]) == l.w;
  for (int i = 0; i < PARTS; i++) there = there && l.units[i]->ptransform.translate_y == 0 && l.units[i]->popacity == 1;
  CHECK(there && !rk__anim_running(), "reduced motion: every part is there at once");
  rk_places_back(l.pl);
  rk_app_run_for(1);
  CHECK(rk_view_window(l.homes[0]) == l.w && l.homes[0]->popacity == 1 && !rk__anim_running(), "and gone at once");
  done(l.w);
  rk_app_set_motion(RK_MOTION_PREF_SYSTEM);
}

static void test_called_leaves(void) {
  double quick = RK_TOK_DURATION_QUICK, beat = RK_TOK_DURATION_GREET;
  launcher l = launcher_make(false);
  /* the place it is called from gives way where it stands, the pressed tile last */
  rk_window_focus(l.w, l.door); l.w->activated = l.door; l.door->press_since = rk_app_now() - 1000;
  rk_places_go(l.pl, l.place);
  leaving h = leaving_of(l.homes, 2);
  CHECK(h.all && h.out && !h.turned && h.x[0] == 0 && h.y[0] == 0 && h.y[1] == 0 && h.dur[0] == quick, "the place before it fades where it stands over duration-quick (%g, %g px, %g ms)", h.x[0], h.y[0], h.dur[0]);
  CHECK(h.at[0] == 0 && h.at[1] == beat, "the pressed part goes last, a beat after the rest (%g, %g)", h.at[0], h.at[1]);
  watch r;
  watch_places(l.w, l.units, PARTS, &r);
  rk_places_back(l.pl);
  leaving o = leaving_of(l.units, PARTS);
  bool same = o.all && o.out && !o.turned;
  for (int i = 0; i < PARTS; i++) same = same && o.at[i] == 0 && o.dur[i] == quick && o.x[i] == 0 && o.y[i] == RK_TOK_NUDGE_DISTANCE;
  CHECK(same, "it leaves all at once: every part nudge-distance down, fading, over duration-quick on ease-out (%g px, %g ms, after %g)", o.y[0], o.dur[0], o.at[PARTS - 1]);
  watch_places(l.w, l.homes, 2, &r);
  CHECK(r.entered && r.rested && r.turn == 0 && r.y0[0] == 0 && r.x0[0] == 0 && r.begin[1] == 0 && r.fade[0] == rk_duration_of(RK_DURATION_SMALL), "the place before it comes back where it stood, by the fade alone (%g px, %g ms)", r.y0[0], r.fade[0]);
  done(l.w);
  /* a press that has just begun sinks first */
  l = launcher_make(false);
  rk_window_focus(l.w, l.door); l.w->activated = l.door; l.door->press_since = rk_app_now();
  rk_places_go(l.pl, l.place);
  h = leaving_of(l.homes, 2);
  CHECK(h.at[1] == rk_duration_of(RK_DURATION_PRESS), "a fresh press sinks in first (%g ms)", h.at[1]);
  /* sent away while it still comes, it goes on from what shows */
  while (rk_view_window(l.units[0]) != l.w) rk_app_run_for(1);
  rk_app_run_for(1.2 * beat);
  float y = l.units[0]->ptransform.translate_y, a = l.units[0]->popacity;
  rk_places_back(l.pl);
  o = leaving_of(l.units, PARTS);
  CHECK(y > 1 && a < 1 && o.all && o.from_y[0] == y && o.from_o[0] == a && o.from_o[7] == 0 && o.y[0] == RK_TOK_NUDGE_DISTANCE, "sent away on its way in, each part goes from where it stands (%g px at %g, part 8 at %g)", o.from_y[0], o.from_o[0], o.from_o[7]);
  CHECK(o.dur[0] < quick && o.dur[0] >= rk_duration_of(RK_DURATION_PRESS), "in the share of the time that is left (%g ms)", o.dur[0]);
  done(l.w);
}

/* Between two places, both called up or neither: the one that goes slides to the side it goes to, the next comes from
   the other side */
static void test_sideways(bool called) {
  double beat = RK_TOK_DURATION_GREET;
  float away = RK_TOK_ARRIVE_DISTANCE;
  launcher l = launcher_make(called);
  rk_controller_set_called(l.place, called);
  rk_places_go(l.pl, l.place);
  leaving o = leaving_of(l.homes, 2);
  CHECK(o.all && o.out && !o.turned && o.x[0] == -away && o.y[0] == 0 && o.dur[0] == RK_TOK_DURATION_QUICK && o.at[0] == 0, "forward, the page goes arrive-distance towards the leading edge over duration-quick (%g, %g px)", o.x[0], o.y[0]);
  watch r;
  watch_places(l.w, l.units, PARTS, &r);
  CHECK(r.entered && r.rested && r.turn == 0 && r.x0[0] == away && r.x0[7] == away && r.y0[0] == 0, "the next comes from the trailing side (%g, %g px)", r.x0[0], r.y0[0]);
  CHECK(r.begin[0] == 0 && r.begin[3] == beat && r.begin[7] == 3 * beat && r.dur[0] == rk_duration_of(RK_DURATION_WHOLE), "in waves, over duration-whole (%g, %g, %g ms)", r.begin[3], r.begin[7], r.dur[0]);
  rk_places_back(l.pl);
  o = leaving_of(l.units, PARTS);
  CHECK(o.all && o.x[0] == away && o.x[7] == away && o.y[0] == 0, "back, it goes the other way (%g px)", o.x[0]);
  watch_places(l.w, l.homes, 2, &r);
  CHECK(r.entered && r.x0[0] == -away && r.y0[0] == 0, "and the one before comes from the leading side (%g px)", r.x0[0]);
  done(l.w);
}

/* A page of a pivot: a heading and four tiles */
static rk_view *rise_page(rk_view **units) {
  rk_view *page = col(16, 0), *grid;
  units[0] = rk_add(page, rk_label("Heading", RK_TEXT_GROUP));
  grid = rk_add(page, rk_tile_grid());
  for (int i = 1; i < 5; i++) units[i] = rk_add(grid, rk_tile("", "an app"));
  return page;
}

/* A pivot that is the place picks a facet that is called up: it rises, and leaves downwards */
static void test_rise_pivot(void) {
  rk_window *w = window(900, 600);
  rk_view *u0[5], *u1[5];
  rk_controller *nav = rk_pivot(), *calm = rk_controller_create_with_view(rise_page(u0), "calm"), *called = rk_controller_create_with_view(rise_page(u1), "called");
  rk_controller_set_called(called, true);
  rk_pivot_add_controller(nav, calm);
  rk_pivot_add_controller(nav, called);
  rk_window_show(w, nav);
  rk_app_run_for(1500);
  rk_pivot_select(nav, 1);
  watch r;
  watch_places(w, u1, 5, &r);
  CHECK(r.entered && r.rested && r.turn == 0 && r.y0[0] == RK_TOK_ARRIVE_DISTANCE, "a facet called up rises when the pivot picks it (%g px, %g degrees)", r.y0[0], r.turn);
  CHECK(r.begin[0] == 0 && r.begin[1] == 0 && r.begin[4] == 0, "a single section comes whole, at once (%g, %g)", r.begin[1], r.begin[4]);
  rk_pivot_select(nav, 0);
  leaving o = leaving_of(u1, 5);
  CHECK(o.all && !o.turned && o.y[0] == RK_TOK_NUDGE_DISTANCE && o.at[4] == 0, "picked away from, it leaves downwards (%g px)", o.y[0]);
  watch_places(w, u0, 5, &r);
  CHECK(r.entered && r.turn == 0 && r.y0[0] == 0, "the facet before it fades in where it stood (%g degrees)", r.turn);
  done(w);
}

/* What a called place holds, entered from a home: watches n of its parts */
static watch enter_called(rk_window *w, rk_controller *place, rk_view **u, int n) {
  rk_view *home = col(16, 0);
  rk_add(home, rk_label("Home", RK_TEXT_TITLE));
  rk_controller *pl = rk_places(rk_controller_create_with_view(home, "home"));
  rk_controller_set_called(place, true);
  rk_window_show(w, pl);
  rk_app_run_for(1500);
  rk_places_go(pl, place);
  watch r;
  watch_places(w, u, n, &r);
  return r;
}

/* A panorama's sections go whole, and its strip, which is the title here, comes with the first */
static void test_rise_panorama(void) {
  double beat = RK_TOK_DURATION_GREET;
  rk_window *w = window(1400, 600);
  rk_controller *pan = rk_panorama();
  rk_view *u[4];
  for (int i = 0; i < 3; i++) {
    rk_view *s = col(16, 0);
    rk_add(s, rk_label("a heading in it", RK_TEXT_GROUP));
    rk_panorama_add(pan, "a section", s, 300);
    u[1 + i] = rk_view_parent(s);
  }
  u[0] = ((panorama *)pan->impl)->strip;
  watch r = enter_called(w, pan, u, 4);
  CHECK(r.entered && r.begin[0] == 0 && r.begin[1] == 0 && r.begin[2] == beat && r.begin[3] == 2 * beat, "the strip with the first section, then section by section (%g, %g, %g, %g)", r.begin[0], r.begin[1], r.begin[2], r.begin[3]);
  done(w);
}

/* Under a title, a strip of its own comes with the third wave, however few sections there are */
static void test_rise_strip_third(void) {
  rk_window *w = window(900, 600);
  rk_view *root = col(16, 0), *page[5];
  rk_controller *place = rk_controller_create_with_view(root, "launcher"), *inner = rk_pivot();
  rk_pivot_add_controller(inner, rk_controller_create_with_view(rise_page(page), "one"));
  rk_view *title = rk_add(root, rk_label("Launcher", RK_TEXT_TITLE));
  rk_add(root, rk_controller_embed(place, inner));
  rk_view *u[2] = { title, rk_view_child(rk_controller_view(inner), 0) };
  watch r = enter_called(w, place, u, 2);
  CHECK(r.entered && r.begin[0] == 0 && r.begin[1] == 2 * RK_TOK_DURATION_GREET, "the title first, the strip with the third wave (%g, %g)", r.begin[0], r.begin[1]);
  done(w);
}

/* A field to search in stands above the content in a stacked place, narrow or low, and comes with the title there */
static void test_rise_field(void) {
  const struct { float w, h; double at; } size[] = { { 900, 600, 2 * RK_TOK_DURATION_GREET }, { 760, 481, 2 * RK_TOK_DURATION_GREET }, { 759, 600, 0 }, { 900, 480, 0 } };
  for (int i = 0; i < 4; i++) {
    rk_window *w = window(size[i].w, size[i].h);
    rk_view *root = col(16, 0), *u[4];
    u[0] = rk_add(root, rk_label("Launcher", RK_TEXT_TITLE));
    u[1] = rk_add(root, rk_field("Search", NULL));
    u[2] = rk_add(root, rk_label("One", RK_TEXT_GROUP));
    u[3] = rk_add(root, rk_label("Two", RK_TEXT_GROUP));
    watch r = enter_called(w, rk_controller_create_with_view(root, "launcher"), u, 4);
    CHECK(r.entered && r.begin[0] == 0 && r.begin[1] == size[i].at, "%g by %g: the search field at %g ms (%g)", size[i].w, size[i].h, size[i].at, r.begin[1]);
    CHECK(r.begin[2] == 0 && r.begin[3] == RK_TOK_DURATION_GREET, "%g by %g: the sections keep their waves (%g, %g)", size[i].w, size[i].h, r.begin[2], r.begin[3]);
    done(w);
  }
}

/* The place's title is its first title, else its first pivot's strip */
static void test_rise_strip_leads(void) {
  rk_window *w = window(900, 600);
  rk_view *home = col(16, 0), *u0[5], *u1[5];
  rk_add(home, rk_label("Home", RK_TEXT_TITLE));
  rk_controller *pl = rk_places(rk_controller_create_with_view(home, "home")), *inner = rk_pivot();
  rk_pivot_add_controller(inner, rk_controller_create_with_view(rise_page(u0), "one"));
  rk_pivot_add_controller(inner, rk_controller_create_with_view(rise_page(u1), "two"));
  rk_controller_set_called(inner, true);
  rk_window_show(w, pl);
  rk_app_run_for(1500);
  rk_places_go(pl, inner);
  rk_view *strip = rk_view_child(rk_controller_view(inner), 0);
  rk_view *units[2] = { strip, ((pivot *)inner->impl)->body };
  watch r;
  watch_places(w, units, 2, &r);
  CHECK(r.entered && r.turn == 0 && r.begin[0] == 0, "with no title, the strip of its pivot comes first (%g ms)", r.begin[0]);
  CHECK(r.begin[1] == 0, "and the only section with it (%g)", r.begin[1]);
  done(w);
}

/* No title is carried into a place called up: it comes with its first section, at once */
static void test_rise_carry(void) {
  launcher l = launcher_make(false);
  rk_view *name = rk_label("Launcher", RK_TEXT_GROUP);
  rk_view_set_carry(name, true);
  rk_add(l.door, name);
  rk_window_focus(l.w, l.door); l.w->activated = l.door;
  watch r = launcher_go(&l);
  CHECK(r.entered && !((places *)l.pl->impl)->carry && r.begin[0] == 0 && r.y0[0] == RK_TOK_ARRIVE_DISTANCE && r.begin[1] == 0, "the title rises with the first section, none flies (%g, %g ms)", r.begin[0], r.begin[1]);
  done(l.w);
}

/* Scenes for the reference images --------------------------------------------------------------------------------- */

static rk_view *add_tile(rk_view *grid, rk_status st, const char *v, const char *l, int c, int r) {
  rk_view *t = rk_add(grid, rk_tile(v, l));
  rk_tile_set_status(t, st, NULL);
  rk_view_set_span(t, c, r);
  return t;
}

static void scene_tiles(const char *name, float scale) {
  rk_window *w = window(720, 560);
  if (scale != 1) rk__window_resized(w, 720, 560, scale);
  rk_view *root = col(16, 32);
  rk_add(root, rk_label("Tiles, not cards.", RK_TEXT_GROUP));
  rk_view *grid = rk_add(root, rk_tile_grid());
  rk_view *seen = add_tile(grid, RK_STATUS_INFO, "1 / 3", "sections seen", 2, 2);
  rk_tile_set_message(seen, "Every section you move to counts.");
  rk_tile_set_progress(seen, 0.33f);
  add_tile(grid, RK_STATUS_WARNING, "4", "waiting", 1, 1);
  add_tile(grid, RK_STATUS_ERROR, "1", "failed", 1, 1);
  float s[12] = { 4, 6, 5, 9, 8, 12, 11, 15, 13, 16, 14, 18 };
  rk_tile_set_series(add_tile(grid, RK_STATUS_NONE, "118", "requests a second", 2, 1), s, 12);
  add_tile(grid, RK_STATUS_SUCCESS, "312", "finished today", 1, 1);
  show(w, root, "tiles");
  shot(w, name);
  done(w);
}

static void scene_type(void) {
  rk_window *w = window(720, 520);
  rk_view *root = col(8, 32);
  rk_add(root, rk_label("Title, semibold", RK_TEXT_TITLE));
  rk_add(root, rk_label("A group heading", RK_TEXT_GROUP));
  rk_add(root, rk_label("a kicker, tracked", RK_TEXT_KICKER));
  rk_add(root, rk_label("Body text in Figtree at size-s with the body line height, wrapping at the width of its column as a paragraph does. AV To Wa.", RK_TEXT_BODY));
  rk_add(root, rk_label("Strong text", RK_TEXT_STRONG));
  rk_add(root, rk_label("Small text", RK_TEXT_SMALL));
  rk_add(root, rk_label("label", RK_TEXT_LABEL));
  rk_add(root, rk_label("meta 0123456789", RK_TEXT_META));
  rk_add(root, rk_label("summary", RK_TEXT_PIVOT));
  rk_view *icons = rk_add(root, rk_hstack());
  rk_view_set_gap(icons, 12);
  rk_view_set_align(icons, RK_ALIGN_START, RK_ALIGN_STRETCH);
  for (int i = 0; i < RK_ICON_COUNT; i += 3) rk_add(icons, rk_icon(rk_icon_defs[i].name, RK_ROLE_TEXT));
  show(w, root, "type");
  shot(w, "type");
  done(w);
}

static void scene_controls(const char *name) {
  rk_window *w = window(720, 420);
  rk_view *root = col(16, 32);
  rk_view *row = rk_add(root, rk_hstack());
  rk_button_set_kind(rk_add(row, rk_button("primary", NULL, NULL)), RK_BUTTON_PRIMARY);
  rk_add(row, rk_button("default", NULL, NULL));
  rk_button_set_kind(rk_add(row, rk_button("quiet", NULL, NULL)), RK_BUTTON_QUIET);
  rk_view *off = rk_add(row, rk_button("disabled", NULL, NULL));
  rk_view_set_enabled(off, false);
  rk_view_set_tooltip(off, "nothing to do yet");
  rk_view *bar = rk_add(row, rk_button("archive", NULL, NULL));
  rk_button_set_kind(bar, RK_BUTTON_BAR);
  rk_button_set_icon(bar, "archive");
  rk_view *rows = rk_add(root, rk_rows());
  rk_rows_add(rows, "Nightly import", NULL, RK_STATUS_ERROR);
  rk_rows_add(rows, "Release notes", NULL, RK_STATUS_WARNING);
  rk_rows_add(rows, "Deploy to staging", NULL, RK_STATUS_SUCCESS);
  rk_rows_add(rows, "schema.sql", "4 kB", RK_STATUS_NONE);
  rk_add(root, rk_progress(0.6f));
  show(w, root, "controls");
  shot(w, name);
  done(w);
}

/* News on several tiles at once comes one after another in reading order, duration-greet apart, four steps at most;
   another window keeps its own order. */
static void test_news_order(void) {
  rk_window *w = window(720, 400), *w2 = window(400, 240);
  rk_view *root = col(16, 32), *grid = rk_add(root, rk_tile_grid()), *t[6];
  for (int i = 0; i < 6; i++) t[i] = add_tile(grid, RK_STATUS_INFO, "1", "news", 1, 1);
  rk_view *root2 = col(16, 32), *other = add_tile(rk_add(root2, rk_tile_grid()), RK_STATUS_INFO, "1", "news", 1, 1);
  show(w, root, "news"); show(w2, root2, "news elsewhere");
  for (int i = 5; i >= 0; i--) { rk_view_transition(t[i], RK_TRANSITION_PEEK); rk_tile_set_stat(t[i], "2", "news"); }
  rk_view_transition(other, RK_TRANSITION_PEEK); rk_tile_set_stat(other, "2", "news");
  rk_app_run_for(300);
  float s[6];
  for (int i = 0; i < 6; i++) s[i] = t[i]->transition_t;
  float g = (float)(RK_TOK_DURATION_GREET / rk_duration_of(RK_DURATION_PART));
  CHECK(s[0] > 0 && fabsf(s[0] - s[1] - g) < 0.01f && fabsf(s[1] - s[2] - g) < 0.01f && fabsf(s[2] - s[3] - g) < 0.01f && s[3] == s[4] && s[4] == s[5] && s[5] > 0,
        "tile news goes in reading order, duration-greet apart, four steps: %.3f %.3f %.3f %.3f %.3f %.3f", s[0], s[1], s[2], s[3], s[4], s[5]);
  CHECK(fabsf(other->transition_t - s[0]) < 0.01f, "another window's news keeps its own order (%.3f)", other->transition_t);
  rk_app_run_for(700);
  CHECK(t[5]->transition == 0 && t[0]->transition == 0, "and all of it lands");
  done(w); done(w2);
}

static void scene_flip(void) {
  rk_window *w = window(400, 240);
  rk_view *root = col(16, 32);
  rk_view *t = add_tile(rk_add(root, rk_tile_grid()), RK_STATUS_INFO, "3", "runners", 1, 1);
  show(w, root, "flip");
  rk_view_transition(t, RK_TRANSITION_FLIP);
  rk_color before = t->pfill;
  rk_tile_set_status(t, RK_STATUS_ERROR, NULL);
  rk_app_run_for(100);
  CHECK(t->pfill != before && t->pfill != rk__resolve_fill(t), "with a new status the fill glides from one colour to the other");
  shot(w, "motion-status-out");
  rk_app_run_for(200);
  shot(w, "motion-status-in");
  rk_app_run_for(400);
  done(w);
}

/* Declared UI -------------------------------------------------------------------------------------------------------- */

typedef struct decl {
  int count, ids[8], nids, builds, makes, updates, style, menus;
  bool done, big, host, pressable, controlled, sounds;
  float progress;
  const char *button;
  char typed[64];
} decl;

static void decl_count(rk_view *v, void *user) { (void)v; ((decl *)user)->count++; }
static void decl_typed(rk_view *v, void *user) { decl *s = user; snprintf(s->typed, sizeof s->typed, "%s", rk_field_text(v)); }
static void decl_item(int i, rk_list_item *out, void *user) { (void)user; static char t[32]; snprintf(t, sizeof t, "item %d", i); out->title = t; }
static rk_view *decl_make(void *user) { ((decl *)user)->makes++; return rk_list(1000000, decl_item, NULL); }
static void decl_refresh(rk_view *list, void *user) { ((decl *)user)->updates++; rk_list_set_count(list, 1000000 - ((decl *)user)->count); }

static void decl_sounds(rk_view *v, void *user) { ((decl *)user)->sounds = rk_control_value(v) != 0; }
static void decl_menu(void *user) { ((decl *)user)->menus++; RK_ITEM("resize"); }

static void decl_build(void *user) {
  decl *s = user;
  char n[16];
  s->builds++;
  snprintf(n, sizeof n, "%d", s->count);
  RK_VSTACK() {
    RK_LABEL("Today", .key = "title", .style = (rk_text_style)s->style);
    RK_TILES() {
      RK_TILE(n, .key = "count", .label = "pressed", .status = s->done ? RK_STATUS_SUCCESS : RK_STATUS_INFO, .span = { s->big ? 2 : 1, 1 }, .on_press = decl_count);
      RK_TILE("51", .label = "icons", .menu = decl_menu);
    }
    RK_HSTACK(.key = "controls") {
      RK_TOGGLE("Sounds", .key = "sounds", .value = s->sounds, .on_change = decl_sounds);   /* the app keeps it */
      RK_CHECK("Mine", .key = "mine");                                                      /* the user keeps it */
      RK_ICON("bell", .key = "bell");
    }
    RK_PROGRESS(.key = "bar", .progress = s->progress);
    RK_ROWS(.key = "rows") {
      for (int i = 0; i < s->nids; i++) {
        snprintf(n, sizeof n, "row %d", s->ids[i]);                /* a local buffer, again and again: copied */
        RK_ROW(n, .id = (uint64_t)s->ids[i], .on_press = s->pressable ? decl_count : NULL);
      }
    }
    RK_FIELD("Mail", .key = "mail", .hint = s->typed[0] ? "Enter saves it." : "We write once a week.", .input = s->controlled ? s->typed : NULL, .on_change = decl_typed);
    RK_BUTTON(s->button ? s->button : "count", .key = "button", .on_press = decl_count);
    if (s->host) RK_HOST(.key = "list", .make = decl_make, .update = decl_refresh, .height = 200);
  }
}

static void decl_unclosed(void *user) {
  (void)user;
  RK_VSTACK() {
    RK_LABEL("left open");
    return;                                                      /* skips the scope's close: said, and closed */
  }
}

static rk_view *kid(rk_view *v, int i) { return rk_view_child(v, i); }

static void test_declare(void) {
  decl s = { .ids = { 1, 2, 3 }, .nids = 3 };
  rk_window *w = window(800, 760);
  rk_view *page = rk_ui_view(decl_build, &s);
  CHECK(s.builds == 1 && rk_view_count(page) == 1, "a declared view is built at once (%d builds)", s.builds);
  show(w, page, "declared");
  rk_app_run_for(400);
  rk_view *t = rk_view_find(page, "count"), *rows = rk_view_find(page, "rows"), *title = rk_view_find(page, "title");
  rk_view *r1 = kid(rows, 0), *r2 = kid(rows, 1), *r3 = kid(rows, 2), *mail = rk_view_find(page, "mail");
  CHECK(t && rk__is_tile(t) && rows && rk_view_count(rows) == 3 && title && mail, "the views as declared, found by their keys");
  CHECK(!strcmp(((tile *)t->state)->value, "0") && ((tile *)t->state)->status == RK_STATUS_INFO, "the tile as declared");

  /* nothing changed: nothing changes */
  int views = rk__live_views, b0 = s.builds;
  rk_ui_update(page);
  CHECK(s.builds == b0 + 1 && rk_view_find(page, "count") == t && kid(rows, 1) == r2 && rk__live_views == views && rk__anim_count() == 0,
        "built again with nothing new: the same views, nothing made, nothing moving (%d views, %u moving)", rk__live_views - views, rk__anim_count());

  /* a new value peeks in, so does a new status with all the tile says, a new span glides */
  s.count = 5;
  rk_ui_update(page);
  CHECK(t->transition == RK_TRANSITION_PEEK + 1 && !strcmp(((tile *)t->state)->value, "5") && !strcmp(((tile *)t->state)->old_value, "0"),
        "a tile's new value reaches it and peeks in");
  rk_app_run_for(600);
  s.done = true;
  rk_ui_update(page);
  CHECK(t->transition == RK_TRANSITION_FLIP + 1 && ((tile *)t->state)->status == RK_STATUS_SUCCESS, "a new status is news");
  rk_app_run_for(600);
  float narrow = t->frame.w;
  s.big = true;
  rk_ui_update(page);
  rk_app_run_for(60);
  CHECK(t->frame.w > narrow + 100 && t->pframe.w > narrow && t->pframe.w < t->frame.w - 1, "a new span glides (%g to %g, drawn at %g)", narrow, t->frame.w, t->pframe.w);
  rk_app_run_for(600);
  CHECK(t->pframe.w == t->frame.w && rk__anim_count() == 0, "and comes to rest");

  /* a handler only changes the state; the view is built again after it */
  int before = s.builds;
  rk_view_tap(rk_view_find(page, "button"));
  rk_app_run_for(50);
  CHECK(s.count == 6 && s.builds > before && !strcmp(((tile *)t->state)->value, "6"), "after a declared handler the view follows (%d)", s.count);
  rk_app_run_for(600);

  /* keyed rows: one comes at the top, the others stay who they are */
  views = rk__live_views;
  s.ids[0] = 4; s.ids[1] = 1; s.ids[2] = 2; s.ids[3] = 3; s.nids = 4;
  rk_ui_update(page);
  rk_view *r4 = kid(rows, 0);
  CHECK(rk_view_count(rows) == 4 && kid(rows, 1) == r1 && kid(rows, 2) == r2 && kid(rows, 3) == r3 && r4->entering && rk__anim_count() > 0,
        "a keyed row comes at the top and builds in; the others are the same views");
  CHECK(!strcmp(((rk__row *)r4->state)->title, "row 4"), "its title, from a buffer used for every row");
  rk_app_run_for(600);
  CHECK(!r4->entering && rk__live_views == views + 1, "it settles: one view more (%d)", rk__live_views - views);
  s.ids[0] = 4; s.ids[1] = 1; s.ids[2] = 3; s.nids = 3;
  rk_ui_update(page);
  CHECK(r2->leaving && rk_view_count(rows) == 4, "a row taken out leaves first");
  rk_app_run_for(600);
  CHECK(rk_view_count(rows) == 3 && kid(rows, 2) == r3 && rk__live_views == views, "then it is gone, and nothing is left over (%d)", rk__live_views - views);
  /* moved: 3 to the top; the longest run in order (4, 1) stays put, so only 3 moves */
  s.pressable = true;
  rk_ui_update(page);
  rk_window_focus(w, r1);
  s.ids[0] = 3; s.ids[1] = 4; s.ids[2] = 1;
  rk_ui_update(page);
  CHECK(kid(rows, 0) == r3 && kid(rows, 1) == r4 && kid(rows, 2) == r1 && rk_view_count(rows) == 3, "keyed rows move: the same views in the new order");
  CHECK(rk_window_focused(w) == r1, "focus stays on its row while the others move");
  s.ids[0] = 1; s.ids[1] = 4; s.ids[2] = 3;
  rk_ui_update(page);
  CHECK(kid(rows, 0) == r1 && kid(rows, 2) == r3 && rk_window_focused(w) == r1, "the focused row itself moves, and keeps focus");
  rk_app_run_for(600);
  s.pressable = false;
  rk_ui_update(page);

  /* a field: what the user typed stays, and so do focus and the caret */
  rk_window_focus(w, mail);
  type_text(w, "ada@example");
  CHECK(!strcmp(s.typed, "ada@example") && !strcmp(((field *)mail->state)->hint, "Enter saves it."), "typing reaches the state; the hint follows it");
  s.count++;
  rk_ui_update(page);
  CHECK(!strcmp(rk_field_text(mail), "ada@example") && rk_window_focused(w) == mail, "a build leaves what was typed, and focus, alone");
  s.controlled = true;
  rk_ui_update(page);
  key(w, RK_KEY_LEFT, 0); key(w, RK_KEY_LEFT, 0);
  type_text(w, "x");
  CHECK(!strcmp(s.typed, "ada@exampxle") && !strcmp(rk_field_text(mail), "ada@exampxle") && ((field *)mail->state)->caret == 10, "controlled: the app's text equals the field's, so the caret stays (%d)", ((field *)mail->state)->caret);
  snprintf(s.typed, sizeof s.typed, "%s", "grace@example.com");
  rk_ui_update(page);
  CHECK(!strcmp(rk_field_text(mail), "grace@example.com"), "the app's new text reaches the field");
  s.controlled = false;
  rk_ui_update(page);

  /* a property the view takes only when made: a new view in the old one's place, focus with it */
  rk_view *b1 = rk_view_find(page, "button");
  rk_window_focus(w, b1);
  views = rk__live_views;
  s.button = "count again";
  rk_ui_update(page);
  rk_view *b2 = rk_view_find(page, "button");
  CHECK(b2 == b1 && !strcmp(((button *)b2->state)->label, "count again") && rk__live_views == views && rk_window_focused(w) == b2,
        "a button's new label reaches the same button, focus and all");
  s.style = RK_TEXT_TITLE;
  rk_ui_update(page);
  CHECK(rk_view_find(page, "title") == title && ((label *)title->state)->style == RK_TEXT_TITLE, "a label's new style: the same label");

  /* a view the app makes: once, then told at every build; a million rows, a few views */
  views = rk__live_views;
  s.host = true;
  rk_ui_update(page);
  rk_app_run_for(600);
  rk_view *list = rk_view_find(page, "list");
  s.count++;
  rk_ui_update(page);
  CHECK(list && rk_view_find(page, "list") == list && s.makes == 1 && s.updates == 2, "a hosted view is made once and updated at each build (%d, %d)", s.makes, s.updates);
  CHECK(rk__live_views - views < 8, "a million rows stay data: %d views", rk__live_views - views);
  rk_ui_update(NULL);
  CHECK(s.updates == 3, "rk_ui_update(NULL) builds every declared view");
  s.host = false;
  rk_ui_update(page);
  rk_app_run_for(600);
  CHECK(rk__live_views == views && !rk_view_find(page, "list"), "it goes as any view (%d)", rk__live_views - views);

  /* controls: the app's value reaches the view; the user's stays when the app keeps none */
  rk_view *sounds = rk_view_find(page, "sounds"), *mine = rk_view_find(page, "mine"), *bar = rk_view_find(page, "bar");
  rk_view_tap(sounds); rk_view_tap(mine);
  rk_app_run_for(50);
  CHECK(s.sounds && rk_control_value(sounds) == 1 && rk_control_value(mine) == 1, "a toggle's change reaches the state; a check keeps the user's");
  s.sounds = false; s.progress = 0.5f;
  rk_ui_update(page);
  CHECK(rk_control_value(sounds) == 0 && rk_control_value(mine) == 1 && bar->value == 0.5f, "the app's value reaches its toggle, the progress bar glides to its own");
  rk_view *menu = kid(rk_view_parent(t), 1)->menu;
  rk_ui_update(page);
  CHECK(menu && kid(rk_view_parent(t), 1)->menu == menu && s.menus == 0 && rk__is_object(rk_view_find(page, "bell"), &rk__view_type),
        "a closed menu is not declared, its view made once; an icon is declared too");
  rk_menu_open(menu, kid(rk_view_parent(t), 1));
  int menus = s.menus;
  rk_ui_update(page);
  CHECK(menus == 1 && s.menus == 2 && rk_menu_check(menu, 0) == RK_CHECKMARK_NONE, "it is declared as it opens, and at each build while open");
  rk_menu_close(menu);
  rk_app_run_for(400);

  /* misuse is said */
  int was = logged;
  rk_ui_put(RK_UI(RK_UI_LABEL, .text = "nowhere"));
  CHECK(logged == was + 1, "declaring outside a build is said");
  rk_view *open = rk_ui_view(decl_unclosed, NULL);
  CHECK(logged == was + 2 && rk_view_count(open) == 1 && rk_view_count(kid(open, 0)) == 1, "a scope left open is said, and closed (%s)", logged_last);
  rk_release(open);
  rk_ui_update(rows);
  CHECK(logged == was + 3, "updating a view that is not declared is said");
  done(w);
  CHECK(ui_roots == NULL, "a declared view goes with its window");
}

/* The same page, imperative and declared, drawn the same - also while it moves. */
static int hello_count = 312;
static rk_view *hello_tile;
static void hello_press(rk_view *b, void *u) {
  (void)b; (void)u;
  char text[16];
  snprintf(text, sizeof text, "%d", ++hello_count);
  rk_view_transition(hello_tile, RK_TRANSITION_PEEK);
  rk_tile_set_stat(hello_tile, text, "finished today");
}
static rk_view *hello_imperative(void) {
  rk_view *page = rk_vstack();
  rk_add(page, rk_label("Today", RK_TEXT_GROUP));
  rk_view *tiles = rk_add(page, rk_tile_grid());
  hello_tile = rk_add(tiles, rk_tile("312", "finished today"));
  rk_tile_set_status(hello_tile, RK_STATUS_SUCCESS, NULL);
  rk_view_set_span(hello_tile, 2, 1);
  rk_add(tiles, rk_tile("0.3", "release notes"));
  rk_add(page, rk_button("build one", hello_press, NULL));
  return page;
}
static int hello_declared_count = 312;
static void hello_declared_press(rk_view *b, void *u) { (void)b; (void)u; hello_declared_count++; }
static void hello_declared(void *user) {
  char builds[16];
  (void)user;
  snprintf(builds, sizeof builds, "%d", hello_declared_count);
  RK_LABEL("Today", .style = RK_TEXT_GROUP);                    /* the section's own title: space-l to what follows */
  RK_TILES() {
    RK_TILE(builds, .label = "finished today", .status = RK_STATUS_SUCCESS, .span = { 2, 1 });
    RK_TILE("0.3", .label = "release notes");
  }
  RK_BUTTON("build one", .on_press = hello_declared_press);
}
static bool same_pixels(rk_window *a, rk_window *b) {
  if (a->fb->w != b->fb->w || a->fb->h != b->fb->h) return false;
  for (int y = 0; y < a->fb->h; y++) if (memcmp(a->fb->px + (size_t)y * a->fb->stride, b->fb->px + (size_t)y * b->fb->stride, (size_t)a->fb->w * 4)) return false;
  return true;
}
static void test_declare_same_pixels(void) {
  rk_window *a = window(640, 400), *b = window(640, 400);
  rk_controller *pa = rk_panorama(), *pb = rk_panorama();
  rk_panorama_add(pa, "today", hello_imperative(), 0);
  rk_panorama_add(pb, "today", rk_ui_view(hello_declared, NULL), 0);
  rk_window_show(a, pa); rk_window_show(b, pb);
  rk_app_run_for(1200);
  CHECK(same_pixels(a, b), "hello, declared, draws what hello draws");
  rk_view_tap(rk_view_find(rk_controller_view(pa), "build one"));
  rk_view_tap(rk_view_find(rk_controller_view(pb), "build one"));
  rk_app_run_for(120);
  CHECK(hello_count == hello_declared_count && same_pixels(a, b), "and the same while the new number peeks in");
  rk_app_run_for(600);
  CHECK(same_pixels(a, b), "and when it rests");
  done(a); done(b);
}


/* Declared windows: bound values, navigation, collections, menus ---------------------------------------------------- */

typedef struct dform {
  bool wifi, agree; int size, changes, ticks; double volume, count; rk_day day; char name[16];
} dform;
static const char *const dsizes[] = { "small", "medium", "large" };
static void dform_changed(rk_view *v, void *u) { (void)v; ((dform *)u)->changes++; }
static void dform_tick(void *u) { dform *f = u; f->count = 7; f->ticks++; }
static void dform_build(void *user) {
  dform *f = user;
  RK_TOGGLE("Wi-Fi", .key = "wifi", .on = &f->wifi, .on_change = dform_changed);
  RK_SEGMENTS(.key = "size", .options = dsizes, .count = 3, .chosen = &f->size);
  RK_SLIDER(.key = "volume", .min = 0, .max = 10, .step = 1, .number = &f->volume);
  RK_STEPPER(.key = "count", .min = 0, .max = 9, .step = 1, .number = &f->count);
  RK_DATE(.key = "day", .day = &f->day);
  RK_FIELD("Name", .key = "name", .buffer = f->name, .buffer_size = sizeof f->name);
  RK_CHECK("I agree", .key = "agree", .on = &f->agree);
  RK_BUTTON("go", .key = "go", .disabled = !f->agree, .tooltip = f->agree ? NULL : "agree first");
}

static rk_view *in_window(rk_window *w, const char *name) { return rk_view_find(w->root, name); }

static void test_declared_bindings(void) {
  dform f = { .day = { 2026, 10, 14 } };
  rk_window_desc d = { .size = sizeof d, .title = "form", .width = 800, .height = 900, .build = dform_build, .user = &f };
  rk_window *w = rk_window_create(&d);
  rk_app_run_for(300);
  rk_view *wifi = in_window(w, "wifi"), *size = in_window(w, "size"), *vol = in_window(w, "volume"), *count = in_window(w, "count");
  rk_view *day = in_window(w, "day"), *name = in_window(w, "name"), *agree = in_window(w, "agree"), *go = in_window(w, "go");
  CHECK(wifi && size && vol && count && day && name && agree && go && rk_window_root(w), "a window built from a declaration shows it");
  int y, m, dd;
  CHECK(rk_date_value(day, &y, &m, &dd) && y == 2026 && m == 10 && dd == 14, "a bound date shows the app's day");
  rk_view_tap(wifi);
  rk_app_run_for(50);
  CHECK(f.wifi && f.changes == 1 && rk_control_value(wifi) == 1, "the user's change is written where it is bound, then told");
  f.wifi = false;
  rk_ui_update(NULL);
  CHECK(rk_control_value(wifi) == 0, "the app's change to a bound value reaches the view");
  rk_window_focus(w, size); key(w, RK_KEY_RIGHT, 0);
  rk_window_focus(w, vol); key(w, RK_KEY_RIGHT, 0); key(w, RK_KEY_RIGHT, 0);
  CHECK(f.size == 1 && f.volume == 2, "segments and a slider write their choice and number (%d, %g)", f.size, f.volume);
  rk_window_focus(w, day); key(w, RK_KEY_UP, 0);
  CHECK(f.day.year != 2026 || f.day.month != 10 || f.day.day != 14, "a date writes the day the user picks (%d-%d-%d)", f.day.year, f.day.month, f.day.day);
  rk_window_focus(w, name);
  type_text(w, "Ada Lovelace Byron");
  CHECK(!strcmp(f.name, "Ada Lovelace By") && !strcmp(rk_field_text(name), "Ada Lovelace By"), "a bound field's text is cut to fit its buffer, and so is the field (%s)", rk_field_text(name));
  CHECK(!rk_view_is_enabled(go) && go->tooltip, "a declared view is disabled with its reason");
  rk_view_tap(agree);
  rk_app_run_for(50);
  CHECK(f.agree && rk_view_is_enabled(go) && !go->tooltip, "and enabled when the state says so");
  rk_app_after(10, dform_tick, &f);
  rk_app_run_for(40);
  CHECK(f.ticks == 1 && rk_control_value(count) == 7, "after the app's timer the view follows, with no call for it");
  done(w);
  rk_app_run_for(50);
}

typedef struct dnav { int tab, closes, deleted, kept, opens; bool detail, sheet, asking; } dnav;
static void dnav_open(rk_view *v, void *u) { (void)v; dnav *n = u; n->detail = true; n->opens++; }
static void dnav_close(rk_view *v, void *u) { (void)v; ((dnav *)u)->closes++; }
static void dnav_delete(rk_view *v, void *u) { (void)v; ((dnav *)u)->deleted++; }
static void dnav_keep(rk_view *v, void *u) { (void)v; ((dnav *)u)->kept++; }
static void dnav_build(void *user) {
  dnav *n = user;
  RK_PLACES() {
    RK_PLACE("home") {
      RK_PIVOT(.key = "pivot", .chosen = &n->tab) {
        RK_PAGE("today") { RK_BUTTON("open", .key = "open", .on_press = dnav_open); }
        RK_PAGE("later") { RK_LABEL("later", .key = "later"); }
      }
    }
    RK_PLACE("detail", .open = &n->detail, .on_close = dnav_close) {
      RK_LABEL("the detail", .key = "detail");
      RK_SHEET("note", .open = &n->sheet) { RK_LABEL("a note", .key = "note"); }
    }
  }
  RK_CONFIRM("Delete it?", .open = &n->asking, .ok = "delete", .on_press = dnav_delete, .on_close = dnav_keep);
}

static rk_controller *places_of(rk_window *w) {
  rk_controller *c = rk_window_root(w);
  return c && c->nembedded == 1 ? c->embedded[0] : NULL;
}

static void test_declared_navigation(void) {
  dnav n = { 0 };
  rk_window_desc d = { .size = sizeof d, .title = "nav", .width = 900, .height = 600, .build = dnav_build, .user = &n };
  rk_window *w = rk_window_create(&d);
  rk_app_run_for(600);
  rk_controller *places = places_of(w);
  rk_view *pv = in_window(w, "pivot");
  CHECK(places && places->kind == K_PLACES && rk_places_depth(places) == 1 && pv, "declared places start at their first place");
  CHECK(pv && pv->controller && ((strip *)((pivot *)pv->controller->impl)->strip->state)->nav, "a pivot alone in a place is the place: its titles take the nav level");
  rk_view_tap(in_window(w, "open"));
  rk_app_run_for(1500);
  CHECK(n.opens == 1 && rk_places_depth(places) == 2 && in_window(w, "detail") && rk__view_visible(in_window(w, "detail")), "a place opened by the state comes");
  key(w, RK_KEY_ESCAPE, 0);
  rk_app_run_for(1500);
  CHECK(!n.detail && n.closes == 1 && rk_places_depth(places) == 1, "Escape goes back: the binding is written false and on_close told");
  n.detail = true;
  rk_ui_update(NULL);
  rk_app_run_for(1500);
  n.sheet = true;
  rk_ui_update(NULL);
  rk_app_run_for(400);
  CHECK(rk_places_depth(places) == 2 && w->sheets->nkids > 0 && in_window(w, "note"), "a sheet comes down when the state opens it");
  key(w, RK_KEY_ESCAPE, 0);
  rk_app_run_for(400);
  CHECK(!n.sheet && rk_places_depth(places) == 2, "Escape takes the sheet away and writes its binding; the place stays");
  n.detail = false;
  rk_ui_update(NULL);
  rk_app_run_for(1500);
  CHECK(rk_places_depth(places) == 1 && n.closes == 1, "the app closes a place: it goes back, and on_close is not told");
  n.tab = 1;
  rk_ui_update(NULL);
  rk_app_run_for(1500);
  CHECK(rk_pivot_selected(pv->controller) == 1, "a bound page is shown");
  rk_view *strip_v = ((pivot *)pv->controller->impl)->strip;
  rk_window_focus(w, strip_v);
  key(w, RK_KEY_LEFT, 0);
  rk_app_run_for(1500);
  CHECK(n.tab == 0 && rk_pivot_selected(pv->controller) == 0, "the user's page is written back (%d)", n.tab);
  n.asking = true;
  rk_ui_update(NULL);
  rk_app_run_for(400);
  rk_view *del = rk_view_find(w->sheets, "delete");
  CHECK(del != NULL, "a confirmation asks when the state says so");
  if (del) rk_view_tap(del);
  rk_app_run_for(400);
  CHECK(!n.asking && n.deleted == 1 && n.kept == 0, "its ok runs on_press and closes it");
  n.asking = true;
  rk_ui_update(NULL);
  rk_app_run_for(400);
  key(w, RK_KEY_ESCAPE, 0);
  rk_app_run_for(400);
  CHECK(!n.asking && n.kept == 1, "Escape is cancel: on_close");
  done(w);
  rk_app_run_for(50);
}

typedef struct dcoll { int n, shown, sort, sorted, opened, file, any; bool third, hidden, src_open, swap, docs, can_export; } dcoll;
static void dcoll_item(int i, rk_list_item *out, void *u) { (void)u; static char t[32]; snprintf(t, sizeof t, "item %d", i); out->title = t; }
static const char *dcoll_cell(int r, int c, void *u) { (void)u; static char t[32]; snprintf(t, sizeof t, "%d:%d", r, c); return t; }
static void dcoll_sort(rk_view *v, int c, rk_sort s, void *u) { (void)v; (void)c; (void)s; ((dcoll *)u)->sorted++; }
static void dcoll_open(rk_view *v, void *u) { (void)v; ((dcoll *)u)->opened++; }
static void dcoll_any(rk_view *v, void *u) { (void)v; ((dcoll *)u)->any++; }
static void dcoll_menu(void *u) {
  dcoll *c = u;
  RK_HEADING("sort by");
  RK_ITEM("name", .chosen = &c->sort, .value = 0);
  RK_ITEM("size", .chosen = &c->sort, .value = 1);
  RK_SEPARATOR();
  RK_ITEM("hidden files", .on = &c->hidden);
  RK_ITEM("export", .shortcut = "Ctrl+E", .disabled = !c->can_export);
}
static int tree_first(rk_view *v) { return tree_of(v)->first; }   /* the order a tree shows its top items in */
static int tree_next(rk_view *v, int item) { return tree_of(v)->nodes[item].next; }
static void tree_click(rk_view *v, int item) { tree *t = tree_of(v); t->show(v, item, t->show_user); }   /* as a click on it */

static void dcoll_build(void *user) {
  dcoll *c = user;
  RK_HSTACK(.align = RK_ALIGN_START) {
    RK_LIST(.key = "list", .count = c->n, .item = dcoll_item, .chosen = &c->shown, .width = 200, .height = 200);
    RK_TABLE(.key = "table", .count = c->n, .cell = dcoll_cell, .on_sort = dcoll_sort, .width = 300, .height = 200) {
      RK_COLUMN("name");
      RK_COLUMN("size", .flags = RK_COLUMN_NUMERIC | RK_COLUMN_SORTABLE);
      if (c->third) RK_COLUMN("note");
    }
    RK_TREE(.key = "tree", .width = 200, .chosen = &c->file, .on_press = dcoll_any) {
      if (c->swap && c->docs) RK_ITEM("docs", .key = "docs");
      RK_ITEM("src", .key = "src", .open = &c->src_open) {
        RK_ITEM("main.c", .key = "main.c", .value = 1, .on_press = dcoll_open);
        RK_ITEM("view.c", .key = "view.c", .value = 2, .meta = "12 KB");
      }
      if (!c->swap && c->docs) RK_ITEM("docs", .key = "docs");
    }
    RK_BUTTON("more", .key = "more", .menu = dcoll_menu);
  }
}

static void test_declared_collections(void) {
  dcoll c = { .n = 50, .shown = -1, .file = -1, .docs = true };
  rk_window_desc d = { .size = sizeof d, .title = "collections", .width = 1000, .height = 500, .build = dcoll_build, .user = &c };
  rk_window *w = rk_window_create(&d);
  rk_app_run_for(400);
  rk_view *lv = in_window(w, "list"), *tv = in_window(w, "table"), *tree = in_window(w, "tree"), *more = in_window(w, "more");
  CHECK(lv && tv && tree && more && ((list *)tv->state)->ncols == 2, "a list, a table with its declared columns, a tree, a button with a menu");
  c.shown = 3;
  rk_ui_update(NULL);
  CHECK(rk_list_is_selected(lv, 3) && rk_list_selection_count(lv) == 1, "a list shows the bound item");
  c.third = true;
  rk_ui_update(NULL);
  CHECK(in_window(w, "table") == tv && ((list *)tv->state)->ncols == 3, "a column added: the same table");
  c.third = false;
  rk_ui_update(NULL);
  CHECK(in_window(w, "table") == tv && ((list *)tv->state)->ncols == 2 && !strcmp(((list *)tv->state)->cols[1].title, "size"), "a column taken out: from the same table");
  CHECK(!strcmp(rk_tree_title(tree, 0), "src") && !strcmp(rk_tree_title(tree, 1), "main.c") && rk_tree_parent(tree, 1) == 0, "a tree's declared items");
  c.src_open = true;
  rk_ui_update(NULL);
  CHECK(rk_tree_is_open(tree, 0), "a bound branch opens");
  rk_window_focus(w, tree);
  key(w, RK_KEY_LEFT, 0);
  rk_app_run_for(50);
  CHECK(!c.src_open && !rk_tree_is_open(tree, 0), "the user closes it: written back");
  tree_click(tree, 2);
  CHECK(c.file == 2 && c.any == 1 && c.opened == 0, "an item shown: the tree's .chosen and .on_press stand for its items'");
  tree_click(tree, 1);
  CHECK(c.file == 1 && c.any == 1 && c.opened == 1, "an item's own .on_press before the tree's");
  c.docs = false;
  rk_ui_update(NULL);
  CHECK(in_window(w, "tree") == tree && rk_tree_title(tree, 3) == NULL, "an item taken out goes from the same tree");
  c.docs = true; c.swap = true;
  rk_ui_update(NULL);
  int first = tree_first(tree);
  CHECK(in_window(w, "tree") == tree && !strcmp(rk_tree_title(tree, first), "docs") && !strcmp(rk_tree_title(tree, tree_next(tree, first)), "src")
        && rk_tree_is_open(tree, 0) == c.src_open, "items in a new order: the same tree, in it");
  rk_view *menu = more->menu;
  rk_view_tap(more);
  rk_app_run_for(300);
  CHECK(menu && rk_menu_check(menu, 1) == RK_CHECKMARK_ON && rk_menu_check(menu, 2) == RK_CHECKMARK_OFF && rk_menu_check(menu, 4) == RK_CHECKMARK_OFF,
        "a declared menu: a choice checked where it is bound, a square for a bound flag");
  key(w, RK_KEY_DOWN, 0); key(w, RK_KEY_DOWN, 0);
  key(w, RK_KEY_ENTER, 0);
  rk_app_run_for(300);
  CHECK(c.sort == 1 && rk_menu_check(menu, 2) == RK_CHECKMARK_ON && rk_menu_check(menu, 1) == RK_CHECKMARK_OFF, "picking a choice writes it, and the marks follow (%d)", c.sort);
  done(w);
  rk_app_run_for(50);
}

typedef struct dskip { int builds, inner; uint32_t version; int pulse; } dskip;
static void dskip_build(void *u) {
  dskip *s = u;
  s->builds++;
  RK_VSTACK(.version = s->version) {
    s->inner++;
    RK_TILES() RK_TILE("1", .key = "tile", .label = "stays", .status = RK_STATUS_SUCCESS, .pulse = (uint32_t)s->pulse);
  }
}
static void test_declared_skip(void) {
  dskip s = { .version = 1 };
  rk_window *w = window(400, 300);
  rk_view *v = rk_ui_view(dskip_build, &s);
  show(w, v, "skip");
  rk_app_run_for(300);
  int inner = s.inner;
  rk_ui_update(v);
  CHECK(s.inner == inner && rk_view_find(v, "tile"), "a scope with the same version is not built again; what it holds stays");
  s.version = 2;
  rk_ui_update(v);
  CHECK(s.inner == inner + 1, "a new version builds it");
  rk_view *t = rk_view_find(v, "tile");
  s.pulse = 1; s.version = 3;
  rk_ui_update(v);
  CHECK(t->transition == RK_TRANSITION_FLIP + 1, "a new pulse shows as news with nothing else new");
  rk_app_run_for(600);
  done(w);
}

typedef struct dmore { bool detail; int order[3], moves, tab, closes; } dmore;
static void dmore_moved(rk_view *v, int from, int to, void *u) {
  (void)v;
  dmore *m = u;
  int x = m->order[from];
  if (from < to) memmove(m->order + from, m->order + from + 1, (size_t)(to - from) * sizeof *m->order);
  else memmove(m->order + to + 1, m->order + to, (size_t)(from - to) * sizeof *m->order);
  m->order[to] = x; m->moves++;
}
static void dmore_closed(rk_view *v, void *u) { (void)v; ((dmore *)u)->closes++; }
static void dmore_build(void *user) {
  dmore *m = user;
  static const char *const names[] = { "one", "two", "three" };
  RK_SPLIT("list", .key = "split", .open = &m->detail, .on_close = dmore_closed) {
    RK_SCROLL(.key = "scroll") for (int i = 0; i < 40; i++) RK_LABEL("a line among many", .id = (uint64_t)i + 1);
    RK_ROWS(.key = "rows", .on_move = dmore_moved) for (int i = 0; i < 3; i++) RK_ROW(names[m->order[i]], .id = (uint64_t)m->order[i] + 1);
  }
}
static void dtop_build(void *user) {
  RK_PIVOT(.key = "pivot", .chosen = &((dmore *)user)->tab) {
    RK_PAGE("one") RK_LABEL("first");
    RK_PAGE("two") RK_LABEL("second");
  }
}
static void dview_build(void *user) { (void)user; RK_PIVOT() RK_PAGE("nowhere") RK_LABEL("no"); }

static void test_declared_more(void) {
  dmore m = { .order = { 0, 1, 2 } };
  rk_window_desc d = { .size = sizeof d, .title = "more", .width = 500, .height = 400, .build = dmore_build, .user = &m };   /* compact */
  rk_window *w = rk_window_create(&d);
  rk_app_run_for(400);
  rk_view *split = in_window(w, "split"), *rows = in_window(w, "rows"), *scroll = in_window(w, "scroll");
  CHECK(split && rows && scroll && !rk_split_is_sideways(split) && !rk_split_is_detail_shown(split), "a declared split, compact: its list first");
  m.detail = true;
  rk_ui_update(NULL);
  rk_app_run_for(1500);
  CHECK(rk_split_is_detail_shown(split), "a bound detail comes");
  key(w, RK_KEY_ESCAPE, 0);
  rk_app_run_for(1500);
  CHECK(!m.detail && m.closes == 1 && !rk_split_is_detail_shown(split), "Escape back to the list writes the binding and tells on_close");
  m.detail = true;
  rk_ui_update(NULL);
  rk_app_run_for(1500);
  rk_view *first = rk_view_child(rows, 0);
  rk_window_focus(w, ((rk__row *)first->state)->grip);
  key(w, RK_KEY_DOWN, RK_MOD_ALT);
  rk_app_run_for(800);
  CHECK(m.moves == 1 && m.order[1] == 0 && rk_view_child(rows, 1) == first && rk_view_count(rows) == 3, "a row the user moves: the app's order follows, the same views (%d: %d %d %d, grip %p)", m.moves, m.order[0], m.order[1], m.order[2], (void *)((rk__row *)first->state)->grip);
  done(w);
  rk_app_run_for(50);

  dmore t = { 0 };
  rk_window_desc d2 = { .size = sizeof d2, .title = "top", .width = 900, .height = 600, .build = dtop_build, .user = &t };
  w = rk_window_create(&d2);
  rk_app_run_for(400);
  rk_view *pv = in_window(w, "pivot");
  CHECK(pv && ((strip *)((pivot *)pv->controller->impl)->strip->state)->nav && rk_window_root(w)->transparent, "a pivot alone at a window's top is the place");
  done(w);
  rk_app_run_for(50);
  int was = logged;
  rk_view *v = rk_ui_view(dview_build, NULL);
  CHECK(logged > was && rk_view_count(v) == 0, "navigation in rk_ui_view is said, not built (%s)", logged_last);
  rk_release(v);
}

/* The review's findings, held: given values move, bound ones hold; break closes; what bounces back is said ---------- */

typedef struct dfix {
  bool allowed, asking, second, filter, sheet; int n, keys, refused; char text[16]; bool focus_name;
} dfix;
static void dfix_refuse(rk_view *v, void *u) { (void)v; dfix *f = u; f->allowed = false; f->refused++; }
static void dfix_clear(rk_view *v, void *u) { (void)v; ((dfix *)u)->text[0] = 0; }
static void dfix_next(rk_view *v, void *u) { (void)v; ((dfix *)u)->second = true; }
static bool dfix_key(rk_window *w, uint32_t key, uint32_t mods, void *u) { (void)w; if (key == 'N' && (mods & RK_MOD_CTRL)) { ((dfix *)u)->keys++; return true; } return false; }
static void dfix_build(void *user) {
  dfix *f = user;
  RK_PIVOT(.key = "pivot") { RK_PAGE("one") RK_LABEL("first"); RK_PAGE("two") RK_LABEL("second"); }   /* given: the user's page stays */
  RK_TOGGLE("Allowed", .key = "allowed", .on = &f->allowed, .on_change = dfix_refuse);                    /* bound: the app refuses */
  RK_FIELD("Name", .key = "name", .buffer = f->text, .buffer_size = sizeof f->text, .on_submit = dfix_clear, .focus = f->focus_name);
  for (int i = 0; i < 4; i++) RK_HSTACK(RK_ID(i)) { RK_LABEL(rk_ui_fmt("box %d", i)); if (i == 1) break; }
  RK_LABEL("after the boxes", .key = "after");
  RK_VSTACK(.key = "filtered", .change = RK_UI_IN_PLACE) for (int i = 0; i < f->n; i++) RK_LABEL("line", RK_ID(i));
  RK_CONFIRM("first?", .open = &f->asking, .on_close = dfix_next);
  RK_CONFIRM("second?", .open = &f->second);
  if (f->sheet) RK_SHEET("bounces");                                                                      /* no .open: it comes back */
}

static void test_declared_fixes(void) {
  dfix f = { .n = 5 };
  rk_window_desc d = { .size = sizeof d, .title = "fixes", .width = 900, .height = 700, .build = dfix_build, .user = &f, .on_key = dfix_key };
  rk_window *w = rk_window_create(&d);
  rk_app_run_for(400);
  int said;
  rk_view *pv = in_window(w, "pivot"), *strip_v = ((pivot *)pv->controller->impl)->strip;
  rk_window_focus(w, strip_v);
  key(w, RK_KEY_RIGHT, 0);
  rk_app_run_for(800);
  rk_ui_update(NULL);
  CHECK(rk_pivot_selected(pv->controller) == 1, "a pivot without a binding keeps the page the user picked");
  rk_view *al = in_window(w, "allowed");
  rk_view_tap(al);
  rk_app_run_for(50);
  CHECK(f.refused == 1 && !f.allowed && rk_control_value(al) == 0, "bound: the app refuses the user's change and the view holds the app's");
  rk_view *name = in_window(w, "name");
  rk_window_focus(w, name);
  type_text(w, "hello");
  key(w, RK_KEY_ENTER, 0);
  rk_app_run_for(50);
  CHECK(!f.text[0] && !*rk_field_text(name), "bound: the app clears the field's text");
  rk_view *after = in_window(w, "after"), *root_v = rk_view_parent(after);
  int boxes = 0;
  for (int i = 0; i < rk_view_count(root_v); i++) if (rk_view_child(root_v, i)->layout == RK_LAYOUT_HSTACK) boxes++;
  CHECK(boxes == 4 && rk_view_parent(after) == rk_view_parent(in_window(w, "pivot")), "a break inside a scope closes it, not the loop: what follows stands beside it (%d boxes)", boxes);
  rk_view *filtered = in_window(w, "filtered");
  f.n = 2;
  rk_ui_update(NULL);
  CHECK(rk_view_count(filtered) == 2, "in an RK_UI_IN_PLACE scope what goes is gone at once (%d)", rk_view_count(filtered));
  key(w, 'N', RK_MOD_CTRL);
  CHECK(f.keys == 1, "a key no view takes reaches the window's on_key");
  f.focus_name = true;
  rk_window_focus(w, al);
  rk_ui_update(NULL);
  CHECK(rk_window_focused(w) == name, "a view declared with .focus takes it");
  said = logged;
  rk_ui_open(RK_UI(RK_UI_LABEL, .text = "x"));                  /* outside a build: said */
  CHECK(logged == said + 1, "misuse outside a build is said");
  f.asking = true;
  rk_ui_update(NULL);
  rk_app_run_for(400);
  key(w, RK_KEY_ESCAPE, 0);
  rk_app_run_for(400);
  CHECK(!f.asking && f.second && w->sheets->nkids > 0, "an answer that asks again: the next question comes after the first is gone");
  key(w, RK_KEY_ESCAPE, 0);
  rk_app_run_for(400);
  f.sheet = true;
  rk_ui_update(NULL);
  rk_app_run_for(400);
  said = logged;
  key(w, RK_KEY_ESCAPE, 0);                                       /* the sheet that bounces */
  rk_app_run_for(400);
  CHECK(w->sheets->nkids > 0 && logged > said && strstr(logged_last, "closed by the user"), "closed by the user, declared open again: it comes back, and that is said (%d sheets, %d said)", w->sheets->nkids, logged - said);
  done(w);
  rk_app_run_for(50);
}

static void dwarn_build(void *u) { (void)u; RK_FIELD("Mail", .label = "x"); RK_ROWS() { RK_ROW("a", .key = "same"); RK_ROW("b", .key = "same"); } }
/* A controller's parts change in place: the same panorama, pivot and table, its sections, pages and columns moved,
   renamed and taken out where they stand. */
typedef struct dslots { int order, gone, renamed; } dslots;

static void dslots_build(void *user) {
  dslots *s = user;
  static const char *names[] = { "a", "b", "c" };
  int order[3][3] = { { 0, 1, 2 }, { 2, 0, 1 }, { 1, 2, 0 } };
  RK_HSTACK(.align = RK_ALIGN_START) {
    RK_PANORAMA("pano", .key = "pano", .width = 400, .height = 300) {
      for (int i = 0; i < 3; i++) {
        int k = order[s->order][i];
        if (k == s->gone) continue;
        RK_SECTION(k == 0 && s->renamed ? "first" : names[k], .key = names[k], .width = s->renamed && k == 1 ? 240 : 0) RK_LABEL(names[k]);
      }
    }
    RK_PIVOT(.key = "pivot", .width = 300, .height = 300) {
      for (int i = 0; i < 3; i++) {
        int k = order[s->order][i];
        if (k == s->gone) continue;
        RK_PAGE(names[k], .key = names[k]) RK_LABEL(names[k]);
      }
    }
    RK_TABLE(.key = "table", .count = 3, .cell = dcoll_cell, .width = 300, .height = 200) {
      for (int i = 0; i < 3; i++) {
        int k = order[s->order][i];
        if (k == s->gone) continue;
        RK_COLUMN(k == 0 && s->renamed ? "first" : names[k], .key = names[k], .flags = k == 0 && s->renamed ? RK_COLUMN_NUMERIC : 0);
      }
    }
  }
}

static const char *pano_title(void *c, int i) { panorama *p = ((rk_controller *)c)->impl; return i < p->n ? p->secs[i].title : NULL; }
static const char *pivot_title(void *c, int i) { pivot *p = ((rk_controller *)c)->impl; return i < p->n ? rk_controller_title(p->facets[i]) : NULL; }
static const char *column_title(void *v, int i) { list *l = ((rk_view *)v)->state; return i < l->ncols ? l->cols[i].title : NULL; }
static bool titles(const char *(*get)(void *, int), void *of, const char *want) {   /* "c a b": in that order, no more */
  char got[64] = ""; int i = 0;
  for (const char *t; (t = get(of, i)); i++) { if (i) strcat(got, " "); strcat(got, t); }
  return !strcmp(got, want);
}

static void test_declared_in_place(void) {
  dslots s = { .gone = -1 };
  rk_window_desc d = { .size = sizeof d, .title = "in place", .width = 1100, .height = 400, .build = dslots_build, .user = &s };
  rk_window *w = rk_window_create(&d);
  rk_app_run_for(400);
  rk_view *pano = in_window(w, "pano"), *pv = in_window(w, "pivot"), *tv = in_window(w, "table");
  CHECK(pano && pano->controller && pv && pv->controller && tv, "a panorama, a pivot and a table");
  rk_controller *pc = pano->controller, *vc = pv->controller;
  CHECK(titles(pano_title, pc, "a b c") && titles(pivot_title, vc, "a b c")
        && titles(column_title, tv, "a b c"), "their parts as declared");
  rk_pivot_select(vc, 2);                          /* the user turns to "c" */
  rk_app_run_for(600);
  rk_controller *shown = ((pivot *)vc->impl)->facets[2];
  s.order = 1;
  rk_ui_update(NULL);
  rk_app_run_for(600);
  CHECK(in_window(w, "pano") == pano && in_window(w, "pivot") == pv && in_window(w, "table") == tv, "a new order: the same panorama, pivot and table");
  CHECK(titles(pano_title, pc, "c a b") && titles(pivot_title, vc, "c a b")
        && titles(column_title, tv, "c a b"), "their parts moved where declared");
  CHECK(((pivot *)vc->impl)->facets[rk_pivot_selected(vc)] == shown && rk_pivot_selected(vc) == 0, "the page in sight stays in sight where it went");
  s.gone = 0;
  rk_ui_update(NULL);
  rk_app_run_for(600);
  CHECK(titles(pano_title, pc, "c b") && titles(pivot_title, vc, "c b")
        && titles(column_title, tv, "c b"), "a part taken out where it stood");
  s.gone = -1; s.order = 2; s.renamed = 1;
  rk_ui_update(NULL);
  rk_app_run_for(600);
  CHECK(titles(pano_title, pc, "b c first") && titles(pivot_title, vc, "b c a")
        && titles(column_title, tv, "b c first"), "back in, moved and renamed in one build");
  CHECK(((panorama *)pc->impl)->secs[0].width == 240 && (((list *)tv->state)->cols[2].flags & RK_COLUMN_NUMERIC), "a section's width and a column's flags, in place");
  CHECK(in_window(w, "pano") == pano && in_window(w, "pivot") == pv && in_window(w, "table") == tv, "still the same ones");
  done(w);
  rk_app_run_for(50);
}

static void test_declared_warnings(void) {
  int said = logged;
  rk_view *v = rk_ui_view(dwarn_build, NULL);
  CHECK(logged >= said + 2, "a field it does not read and a key two siblings share are said (%d)", logged - said);
  rk_release(v);
}

/* What a product makes its own (docs/platforms.md, Product overrides): the words, a domain's colour code, the toast
   and stale timings, the tile unit and the pivot's wide threshold - and nothing else. */
static rk_view *find_said(rk_view *v, const char *text) {   /* the view that says text, to a screen reader */
  if (v->access_label && !strcmp(v->access_label, text)) return v;
  for (int i = 0; i < v->nkids; i++) { rk_view *f = find_said(v->kids[i], text); if (f) return f; }
  return NULL;
}
static int pixels_of(rk_window *w, rk_rect r, rk_color c) {   /* device pixels in r (window px) drawn in c, opaque */
  int n = 0, x0 = (int)RK_MAX(0.0f, r.x), y0 = (int)RK_MAX(0.0f, r.y), x1 = (int)RK_MIN((float)w->fb->w, r.x + r.w), y1 = (int)RK_MIN((float)w->fb->h, r.y + r.h);
  for (int y = y0; y < y1; y++) for (int x = x0; x < x1; x++) {
    uint32_t p = w->fb->px[(size_t)y * w->fb->stride + x];
    int dr = abs((int)((p >> 16) & 255) - (int)(c >> 24)), dg = abs((int)((p >> 8) & 255) - (int)((c >> 16) & 255)), db = abs((int)(p & 255) - (int)((c >> 8) & 255));
    if ((p >> 24) == 255 && dr <= 3 && dg <= 3 && db <= 3) n++;
  }
  return n;
}
static int product_told;
static void product_tell(rk_controller *c, int i, void *u) { (void)c; (void)i; (void)u; product_told++; }

static void test_product_words(void) {
  const rk_strings *e = rk__words();
  CHECK(!strcmp(e->undo, "undo") && !strcmp(e->undone, "Undone: %s") && !strcmp(e->choose, "choose one") && !strcmp(e->back, "back"), "English until an app says otherwise");
  char said[64];
  rk__say(said, sizeof said, "%s: 100%%", "done");
  CHECK(!strcmp(said, "done: 100%"), "a word's format: its one %%s and a percent sign (%s)", said);
  rk__say(said, 8, "Undone: %s", "a long label");
  CHECK(!strcmp(said, "Undone:"), "cut to fit (%s)", said);
  rk_strings de = { .size = sizeof de, .undo = "rückgängig", .redo = "wiederholen", .undone = "Rückgängig: %s", .ok = "ja", .cancel = "abbrechen",
                    .choose = "bitte wählen", .back = "zurück", .move = "%s verschieben", .on = "an", .off = "aus" };
  rk_app_set_strings(&de);
  rk_window *w = window(700, 460);
  rk_view *page = col(12, 16);
  rk_view *sel = rk_add(page, rk_select((const char *const[]){ "a", "b" }, 2, -1));
  rk_add(page, rk_toggle("wifi", true));
  rk_view *rows = rk_add(page, rk_rows());
  rk_view *row = rk_rows_add(rows, "schema.sql", NULL, RK_STATUS_NONE);
  rk_rows_set_sortable(rows, NULL, NULL);
  show(w, page, "words");
  rk_controller *home = rk_window_root(w);
  rk_textfmt body = rk__textfmt(RK_TEXT_BODY, 0);
  CHECK(rk_view_measure(sel, (rk_size){ INFINITY, INFINITY }).w >= rk__text_width("bitte wählen", -1, &body) && !strcmp(rk__words()->choose, "bitte wählen"), "a select with none chosen says the app's word");
  CHECK(((rk__row *)row->state)->grip && !strcmp(((rk__row *)row->state)->grip->access_label, "schema.sql verschieben"), "a grip says the app's move: %s", ((rk__row *)row->state)->grip ? ((rk__row *)row->state)->grip->access_label : "(none)");
  int n = 0;
  rk_window_do(w, &(rk_action){ .size = sizeof(rk_action), .label = "3 archiviert", .run = act_up, .undo = act_down, .user = &n });
  rk_app_run_for(300);
  CHECK(rk_view_find(w->toasts, "rückgängig") != NULL, "the toast offers the app's undo");
  rk_window_undo(w);
  rk_app_run_for(300);
  CHECK(find_said(w->toasts, "Rückgängig: 3 archiviert") && rk_view_find(w->toasts, "wiederholen"), "an undo says so in the app's words, and offers its redo");
  rk_confirm_desc d = { .size = sizeof d, .title = "Löschen?" };
  rk_confirm(home, &d, NULL, NULL);
  rk_app_run_for(500);
  CHECK(rk_view_find(w->sheets, "ja") && rk_view_find(w->sheets, "abbrechen"), "a confirmation answers in the app's words");
  rk_window_key(w, RK_KEY_ESCAPE);
  rk_app_run_for(600);
  rk_view *sp = rk_split(rk_label("list", RK_TEXT_BODY), rk_label("detail", RK_TEXT_BODY), NULL);
  CHECK(sp && !strcmp(((split *)sp->state)->crumb->access_label, "zurück"), "a split's crumb without a title: the app's back");
  rk_release(sp);
  int was = logged;
  rk_app_set_strings(&(rk_strings){ .size = sizeof(rk_strings), .undone = "Rückgängig: %d", .move = "%s und %s" });
  CHECK(logged == was + 2 && !strcmp(rk__words()->undone, "Undone: %s") && !strcmp(rk__words()->move, "move %s") && !strcmp(rk__words()->ok, "ok"),
        "a format without exactly one %%s is said and the English stays; a new table replaces the old (%s)", logged_last);
  was = logged;
  rk_app_set_strings(&(rk_strings){ .undo = "nope" });
  CHECK(logged == was + 1 && !strcmp(rk__words()->undo, "undo"), "a table without its size: said, not read");
  rk_app_set_strings(NULL);
  CHECK(!strcmp(rk__words()->cancel, "cancel") && !strcmp(rk__words()->on, "on"), "NULL: the English words again");
  done(w);
}

/* The rest of the words, the counts and the figures: a German table, then a Polish one with few and many. */
static const char *figure_of(double v, bool compact) { static char s[64]; rk_format_number(s, sizeof s, v, compact); return s; }
static int polish(long n) {
  long t = n % 10, h = n % 100;
  return n == 1 ? RK_PLURAL_ONE : t >= 2 && t <= 4 && (h < 12 || h > 14) ? RK_PLURAL_FEW : RK_PLURAL_MANY;
}
static int always_few(long n) { (void)n; return RK_PLURAL_FEW; }
static void count_item(int index, rk_list_item *out, void *user) { (void)index; (void)user; out->title = "a"; }

static void test_product_counts(void) {
  /* English figures, as the web's number() */
  char s[64];
  CHECK(!strcmp(figure_of(1234.5, false), "1,234.5") && !strcmp(figure_of(12.3, false), "12.3") && !strcmp(figure_of(0.004, false), "0") && !strcmp(figure_of(-0.001, false), "0"),
        "English figures: two decimals at most, digit groups, never -0 (%s)", figure_of(1234.5, false));
  CHECK(!strcmp(figure_of(1234.5, true), "1.2K") && !strcmp(figure_of(2.5e6, true), "2.5M") && !strcmp(figure_of(1e3, true), "1K") && !strcmp(figure_of(-1500, true), "-1.5K") &&
        !strcmp(figure_of(999950, true), "1M") && !strcmp(figure_of(3e9, true), "3B") && !strcmp(figure_of(999, true), "999"), "compact from a thousand up: 1.2K, 2.5M, 999,950 is 1M (%s)", figure_of(999950, true));
  CHECK(rk_format_number(s, 4, 1234.5, false) == 7 && !strcmp(s, "1,2") && rk_format_number(NULL, 0, 1234.5, false) == 7, "the length of the whole figure, cut to fit as snprintf");
  CHECK(!strcmp(figure_of(NAN, false), "NaN") && !strcmp(figure_of(-INFINITY, true), "-Infinity"), "what is no number says so, as the web's");
  rk_window *w = window(720, 560);
  rk_view *list = rk_list(1, count_item, NULL);
  CHECK(list->access_value && !strcmp(list->access_value, "1 item"), "a list of one: \"%s\"", list->access_value ? list->access_value : "");
  rk_list_set_count(list, 12345);
  CHECK(!strcmp(list->access_value, "12,345 items"), "and of many, its figure grouped: \"%s\"", list->access_value);
  /* German */
  rk_strings de = { .size = sizeof de,
    .months = { "Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember" },
    .weekdays = { "Mo", "Di", "Mi", "Do", "Fr", "Sa", "So" },
    .status = { "ruhig", "aktiv", "erledigt", "wartet", "fehlgeschlagen" },
    .items = { [RK_PLURAL_ONE] = "%s Eintrag", [RK_PLURAL_OTHER] = "%s Einträge" },
    .minimize = "minimieren", .maximize = "maximieren", .close = "schließen", .files = "Dateien",
    .decimal = ",", .group = ".", .thousand = "", .million = "%s Mio.", .billion = "%s Mrd.", .trillion = "%s Bio.", .group_min = 2 };
  rk_app_set_strings(&de);
  CHECK(!strcmp(figure_of(1234.5, true), "1234,5") && !strcmp(figure_of(12345.6, true), "12.345,6") && !strcmp(figure_of(2.5e6, true), "2,5 Mio.") &&
        !strcmp(figure_of(1234567.25, false), "1.234.567,25") && !strcmp(figure_of(999950, true), "999.950"), "German figures: 1234,5, 12.345,6, 2,5 Mio. (%s)", figure_of(2.5e6, true));
  rk_view *page = rk_hstack(), *left = rk_add(page, col(8, 16)), *right = rk_add(page, col(12, 16));
  rk_view *date = rk_add(left, rk_date(2024, 2, 14));
  rk_add(left, list);
  rk_view_set_size(list, 0, 80);
  rk_view_set_size(left, 320, 0);
  rk_view_set_size(right, 380, 0);
  rk_view *rows = rk_add(right, rk_rows());
  rk_rows_add(rows, "schema.sql", NULL, RK_STATUS_SUCCESS);
  rk_rows_add(rows, "import.sql", NULL, RK_STATUS_ERROR);
  rk_view *tile = rk_add(rk_add(right, rk_tile_grid()), rk_tile("12", "Läufe"));
  rk_view_set_span(tile, 2, 1);
  rk_tile_set_status(tile, RK_STATUS_INFO, NULL);
  rk_add(right, rk_slider(0, 10, 0.5, 2.5));
  rk_add(right, rk_stepper(0, 20000, 100, 12500));
  rk_view *drop = rk_add(right, rk_drop(NULL, "hier ablegen", NULL, NULL, NULL));
  show(w, page, "Wörter");
  CHECK(!strcmp(rk__status_word(RK_STATUS_SUCCESS), "erledigt") && strstr(tile->access_label, "aktiv"), "a status's word, on a tag and a tile: %s", tile->access_label);
  CHECK(!strcmp(drop->access_label, "Dateien"), "a drop without a title: the app's files");
  CHECK(!strcmp(list->access_value, "12.345 Einträge"), "a count made in English, in the app's words once laid out: \"%s\"", list->access_value);
  rk_list_set_count(list, 1);
  CHECK(!strcmp(list->access_value, "1 Eintrag"), "and its one: \"%s\"", list->access_value);
  CHECK(w->titlebar->nkids == 3 && !strcmp(w->titlebar->kids[0]->access_label, "minimieren") && !strcmp(w->titlebar->kids[2]->access_label, "schließen"), "the window's buttons, read aloud in the app's words");
  rk_window_focus(w, date);
  key(w, RK_KEY_ENTER, 0);
  rk_app_run_for(300);
  rk_view *sheet = w->floats->nkids ? w->floats->kids[0] : NULL;
  CHECK(sheet && sheet->access_label && !strcmp(sheet->access_label, "Februar 2024"), "the month in the app's words: %s", sheet && sheet->access_label ? sheet->access_label : "(none)");
  key(w, RK_KEY_PAGE_DOWN, 0);
  CHECK(sheet && !strcmp(sheet->access_label, "März 2024"), "and the next: %s", sheet ? sheet->access_label : "(none)");
  key(w, RK_KEY_PAGE_UP, 0);
  rk_app_run_for(100);
  shot(w, "words-de");                                         /* Di, Mi; erledigt, fehlgeschlagen, aktiv; 2,5 and 12.500 */
  key(w, RK_KEY_ESCAPE, 0);
  rk_app_run_for(300);
  /* Polish: one, few, many; the form left out takes other */
  rk_strings pl = { .size = sizeof pl, .items = { [RK_PLURAL_ONE] = "%s plik", [RK_PLURAL_FEW] = "%s pliki", [RK_PLURAL_MANY] = "%s plików", [RK_PLURAL_OTHER] = "%s pliku" },
                    .decimal = ",", .group = "\xc2\xa0", .group_min = 2, .plural = polish };
  rk_app_set_strings(&pl);
  const char *const want[][2] = { { "1", "1 plik" }, { "3", "3 pliki" }, { "5", "5 plików" }, { "22", "22 pliki" }, { "112", "112 plików" }, { "12345", "12\xc2\xa0" "345 plików" } };
  bool all = true;
  for (int i = 0; i < RK_COUNT(want); i++) {
    rk__count(s, sizeof s, rk__words()->items, atol(want[i][0]));
    if (strcmp(s, want[i][1])) { all = false; printf("  %s: %s\n", want[i][0], s); }
  }
  CHECK(all, "Polish counts pick one, few and many with the app's plural");
  rk_app_set_strings(&(rk_strings){ .size = sizeof(rk_strings), .items = { [RK_PLURAL_OTHER] = "%s Stück" } });
  rk__count(s, sizeof s, rk__words()->items, 1);
  CHECK(!strcmp(s, "1 Stück"), "a counting word given only as other is the app's in every form, never half English: %s", s);
  rk_app_set_strings(&(rk_strings){ .size = sizeof(rk_strings), .items = { [RK_PLURAL_ONE] = "%s plik", [RK_PLURAL_OTHER] = "%s pliku" }, .plural = always_few });
  rk__count(s, sizeof s, rk__words()->items, 3);
  CHECK(!strcmp(s, "3 pliku"), "a form missing takes other: %s", s);
  int was = logged;
  rk_app_set_strings(&(rk_strings){ .size = sizeof(rk_strings), .items = { [RK_PLURAL_ONE] = "%d plik" }, .million = "Mio.", .thousand = "" });
  CHECK(logged == was + 2 && !strcmp(figure_of(2.5e6, true), "2.5M") && !strcmp(figure_of(1500, true), "1,500"),
        "a form or a compact figure without its %%s is said and the English stays; \"\" is not shortened (%s)", figure_of(1500, true));
  rk_app_set_strings(&(rk_strings){ .size = offsetof(rk_strings, months), .undo = "rückgängig" });
  CHECK(!strcmp(rk__words()->undo, "rückgängig") && !strcmp(rk__words()->months[0], "January") && !strcmp(figure_of(1234.5, false), "1,234.5"),
        "a table from before months: the words it knows, English for the rest");
  rk_app_set_strings(NULL);
  CHECK(!strcmp(rk__status_word(RK_STATUS_ERROR), "failed") && !strcmp(figure_of(2.5e6, true), "2.5M"), "NULL: English words and figures again");
  rk_app_run_for(50);
  CHECK(strstr(tile->access_label, "active") && !strcmp(drop->access_label, "files") && !strcmp(w->titlebar->kids[2]->access_label, "close") && !strcmp(list->access_value, "1 item"),
        "what is read aloud follows once laid out: %s", tile->access_label);
  done(w);
}

static void test_product_overrides(void) {
  CHECK(rk_metric_of(RK_PIVOT_WIDE) == 1300 && rk_duration_of(RK_TIMING_STALE) == 30000, "size.pivot-wide and timing.stale from the tokens");
  int was = logged;
  rk_app_set_metric(RK_SPACE_M, 3);
  rk_app_set_timing(RK_DURATION_SMALL, 1);
  CHECK(logged == was + 2 && rk_metric_of(RK_SPACE_M) == 16 && rk_duration_of(RK_DURATION_SMALL) == 250, "the design's own values are said, not set");
  rk_app_set_timing(RK_TIMING_STALE, 60000);
  rk_app_set_motion(RK_MOTION_PREF_OFF);
  CHECK(rk_duration_of(RK_TIMING_STALE) == 60000, "a product's stale timing, kept under reduced motion");
  rk_app_set_motion(RK_MOTION_PREF_SYSTEM);
  rk_app_set_timing(RK_TIMING_STALE, -1);
  CHECK(rk_duration_of(RK_TIMING_STALE) == 30000, "below 0: the token's again");
  rk_window *w = window(800, 500);
  rk_view *page = col(16, 16);
  rk_view *grid = rk_add(page, rk_tile_grid());
  rk_view *t = rk_add(grid, rk_tile("12", "builds"));
  show(w, page, "overrides");
  CHECK(fabsf(rk_view_frame(t).w - 150) < 0.5f, "a tile of the token's unit");
  rk_app_set_metric(RK_TILE_UNIT, 170);
  rk_app_run_for(600);
  CHECK(rk_metric_of(RK_TILE_UNIT) == 170 && fabsf(rk_view_frame(t).w - 170) < 0.5f, "the product's tile unit lays the grid out again (%g)", rk_view_frame(t).w);
  rk_app_set_metric(RK_TILE_UNIT, -1);
  rk_app_run_for(600);
  CHECK(fabsf(rk_view_frame(t).w - 150) < 0.5f, "and back");
  rk_app_set_timing(RK_TIMING_TOAST, 10000);
  rk_window_toast(w, "kept longer", NULL, NULL, NULL);
  rk_app_run_for(7000);
  CHECK(w->toasts->nkids == 1, "a toast stays for the product's toast timing");
  rk_app_run_for(5000);
  CHECK(w->toasts->nkids == 0, "and then goes");
  rk_app_set_timing(RK_TIMING_TOAST, -1);
  CHECK(rk_duration_of(RK_TIMING_TOAST) == 5000, "the toast's token again");
  done(w);
}

static void test_product_codes(void) {
  CHECK(rk_series_of(1) == rk_color_of(RK_ROLE_TEXT) && rk_series_of(0) == rk_color_of(RK_ROLE_TEXT), "a code without a value is ink");
  CHECK(CLOSE_TO(rk__contrast(0x000000ffu, 0xffffffffu), 21, 1e-9) && CLOSE_TO(rk__contrast(0x5489b6ffu, 0xffffffffu), 3.729549, 1e-5), "WCAG contrast, as color.mjs");
  CHECK(CLOSE_TO(rk__distance(0x5489b6ffu, 0x7d8d5effu, 0), 0.139153, 1e-5) && CLOSE_TO(rk__distance(0x5489b6ffu, 0x7d8d5effu, 1), 0.137028, 1e-5)
        && CLOSE_TO(rk__distance(0x5489b6ffu, 0x7d8d5effu, 2), 0.142140, 1e-5) && CLOSE_TO(rk__distance(0x5489b6ffu, 0x7d8d5effu, 3), 0.091339, 1e-5),
        "OKLab distance seen and under protanopia, deuteranopia, tritanopia, as color.mjs (%f)", rk__distance(0x5489b6ffu, 0x7d8d5effu, 1));
  int was = logged;
  rk_app_set_series(6, 0xd8d8dbffu, 0);
  CHECK(logged > was && strstr(logged_last, "code 6") && strstr(logged_last, "3:1"), "a code too faint on the ground is said: %s", logged_last);
  CHECK(rk_series_of(6) == 0xd8d8dbffu, "and still set");
  rk_app_set_series(6, 0, 0);
  static const rk_color zones[5][2] = { { 0x5489b6ffu, 0x4f8ac6ffu }, { 0x147175ffu, 0x3ebfc6ffu }, { 0x7c8c5dffu, 0xa3e4a4ffu }, { 0x805b21ffu, 0xd79f4affu }, { 0x6d2a27ffu, 0xc9635dffu } };
  was = logged;
  for (int i = 0; i < 5; i++) rk_app_set_series(i + 1, zones[i][0], zones[i][1]);
  CHECK(logged == was, "the showcase's five heart-rate zones pass, as build.mjs --check holds them (%s)", logged == was ? "" : logged_last);
  CHECK(rk_series_of(2) == 0x147175ffu, "a code's value in the light theme");
  rk_app_set_theme(RK_THEME_DARK);
  CHECK(rk_series_of(2) == 0x3ebfc6ffu, "and in the dark");
  rk_app_set_theme(RK_THEME_SYSTEM);
  was = logged;
  rk_app_set_series(7, 0x5a8cb0ffu, 0x5a8cb0ffu);
  CHECK(logged > was && strstr(logged_last, "apart") && strstr(logged_last, "0.09"), "a code too close to another under colour blindness is said: %s", logged_last);
  rk_app_set_series(7, 0, 0);
  was = logged;
  rk_app_set_series(9, 0x147175ffu, 0);
  CHECK(logged == was + 1 && strstr(logged_last, "1 to 8"), "a code outside 1 to 8 is said");
  /* small marks take a code: a tile's sparkline, a row's tag square; the words stay ink */
  rk_window *w = window(700, 460);
  rk_view *page = col(16, 16);
  rk_view *grid = rk_add(page, rk_tile_grid());
  rk_view *t = rk_add(grid, rk_tile("142", "bpm"));
  rk_view_set_span(t, 2, 1);
  rk_tile_set_series(t, (const float[]){ 120, 128, 150, 142, 161, 139 }, 6);
  rk_view *rows = rk_add(page, rk_rows());
  rk_view *row = rk_rows_add(rows, "zone 2", "31 min", RK_STATUS_NONE);
  show(w, page, "codes");
  rk_app_run_for(100);
  CHECK(pixels_of(w, rk__window_rect(t), 0x147175ffu) == 0 && pixels_of(w, rk__window_rect(row), 0x147175ffu) == 0, "without a code: nothing in the code's colour");
  rk_tile_set_code(t, 2);
  rk_row_set_code(row, 2);
  rk_app_run_for(100);
  int line = pixels_of(w, rk__window_rect(t), 0x147175ffu), square = pixels_of(w, rk__window_rect(row), 0x147175ffu);
  CHECK(line > 40 && square >= 36, "the sparkline and the tag's square take code 2 (%d, %d pixels)", line, square);
  CHECK(pixels_of(w, rk__window_rect(row), rk_color_of(RK_ROLE_TEXT)) > 20, "the tag's words stay ink");
  shot(w, "codes");
  rk_tile_set_code(t, 4);
  rk_app_run_for(100);
  CHECK(pixels_of(w, rk__window_rect(t), 0x147175ffu) == 0 && pixels_of(w, rk__window_rect(t), 0x805b21ffu) > 40, "another code, another colour");
  for (int i = 1; i <= 8; i++) rk_app_set_series(i, 0, 0);
  rk_app_run_for(100);
  CHECK(pixels_of(w, rk__window_rect(t), 0x805b21ffu) == 0 && rk_series_of(4) == rk_color_of(RK_ROLE_TEXT), "a code without a value: ink, as on the web");
  was = logged;
  rk_tile_set_code(t, 12);
  rk_row_set_code(t, 1);
  CHECK(logged == was + 2, "a code out of range, a row's call on a tile: said");
  done(w);
}

/* Letters jump in a list and a tree (docs/navigation.md): typed within timing.type-ahead they form a prefix, the same
   letter again moves on. */
static const char *const fruit[] = { "apple", "apricot", "banana", "blueberry", "Cherry" };
static void fruit_item(int i, rk_list_item *out, void *u) { (void)u; out->title = fruit[i]; }
static void test_type_ahead(void) {
  rk_window *w = window(400, 400);
  rk_view *page = col(16, 16);
  rk_view *l = rk_add(page, rk_list(5, fruit_item, NULL));
  rk_view_set_size(l, 300, 200);
  rk_view *tr = rk_add(page, rk_tree());
  rk_tree_add(tr, -1, "alpha"); rk_tree_add(tr, -1, "beta"); rk_tree_add(tr, -1, "bravo"); rk_tree_add(tr, -1, "charlie");
  show(w, page, "type-ahead");
  rk_window_focus(w, l);
  type_text(w, "b");
  CHECK(rk_list_active(l) == 2, "a letter goes to the first row that starts with it (%d)", rk_list_active(l));
  type_text(w, "b");
  CHECK(rk_list_active(l) == 3, "the same letter again: the next one (%d)", rk_list_active(l));
  type_text(w, "c");
  CHECK(rk_list_active(l) == 3, "typed at once, \"bbc\" is a prefix nothing starts with: it stays (%d)", rk_list_active(l));
  rk_app_run_for(1100);
  type_text(w, "a"); type_text(w, "p"); type_text(w, "r");
  CHECK(rk_list_active(l) == 1, "after a pause a new prefix: \"apr\" finds apricot (%d)", rk_list_active(l));
  rk_app_run_for(1100);
  type_text(w, "C");
  CHECK(rk_list_active(l) == 4, "case does not matter (%d)", rk_list_active(l));
  rk_window_focus(w, tr);
  rk_app_run_for(1100);
  type_text(w, "b"); type_text(w, "r");
  CHECK(((tree *)tr->state)->active == 2, "in a tree too: \"br\" finds bravo (%d)", ((tree *)tr->state)->active);
  done(w);
}

/* More contrast: the contrast colours (the tokens' light-contrast and dark-contrast) and a frame on status tiles. */
/* Buttons are their words (docs/forms.md, "Buttons"): no frame at rest, a 2px frame in the word's colour under more
   contrast while primary stays its fill, a destructive one's error square before its word in ink, and a sink to
   row-press-scale, without a tilt, when pressed. */
static rk_rect leading_edge(rk_view *b) { rk_rect r = rk__window_rect(b); return (rk_rect){ r.x, r.y + 4, 2, r.h - 8 }; }
static void test_button_words(void) {
  rk_window *w = window(400, 300);
  rk_view *page = col(16, 16);
  rk_view *plain = rk_add(page, rk_button("save", NULL, NULL));
  rk_view *danger = rk_add(page, rk_button("delete", NULL, NULL));
  rk_view *primary = rk_add(page, rk_button("send", NULL, NULL));
  rk_button_set_kind(danger, RK_BUTTON_DESTRUCTIVE);
  rk_button_set_kind(primary, RK_BUTTON_PRIMARY);
  show(w, page, "button words");
  rk_app_run_for(100);
  rk_color ink = rk_color_of(RK_ROLE_TEXT), error = rk_color_of(RK_ROLE_ERROR_FULL);
  CHECK(pixels_of(w, leading_edge(plain), ink) == 0 && pixels_of(w, leading_edge(danger), ink) == 0, "a button and a destructive one draw no frame");
  CHECK(pixels_of(w, rk__window_rect(danger), error) == (int)(RK_FIX_TAG_SQUARE * RK_FIX_TAG_SQUARE), "a destructive button carries the 8px error square (%d pixels)", pixels_of(w, rk__window_rect(danger), error));
  CHECK(pixels_of(w, rk__window_rect(danger), ink) > 20, "and its word in ink");
  rk_app_set_contrast(true);
  rk_app_run_for(400);
  ink = rk_color_of(RK_ROLE_TEXT);
  int edge = (int)(2 * (rk__window_rect(plain).h - 8));
  CHECK(pixels_of(w, leading_edge(plain), ink) == edge && pixels_of(w, leading_edge(danger), ink) == edge, "more contrast: a 2px frame in the word's colour");
  CHECK(pixels_of(w, leading_edge(primary), rk_color_of(RK_ROLE_ACCENT)) == edge, "primary stays its fill, with no frame of another colour");
  rk_app_set_contrast(false);
  rk_app_run_for(400);
  rk_rect r = rk__window_rect(plain);
  rk_event e = { sizeof e, RK_EVENT_POINTER_DOWN, 0, { r.x + 6, r.y + 6 }, 0, 0, 0, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &e);
  rk_app_run_for(150);
  CHECK(CLOSE_TO(plain->ptransform.scale_x, RK_TOK_ROW_PRESS_SCALE, 0.0001) && plain->ptransform.rotate_x == 0 && plain->ptransform.rotate_y == 0, "a pressed button sinks to row-press-scale, without a tilt (%g)", plain->ptransform.scale_x);
  e.type = RK_EVENT_POINTER_UP;
  rk_window_inject(w, &e);
  rk_app_run_for(400);
  CHECK(plain->ptransform.scale_x == 1, "and comes back");
  done(w);
}

/* What a button is not (docs/forms.md, "Buttons"): a quiet one's word is text-high, a destructive one is wider by its
   square and its gap, disabled it is grey with its square, a disabled primary has no fill and, under more contrast,
   a grey frame, and a bar button does not sink when pressed. */
static void test_button_words_edges(void) {
  rk_window *w = window(400, 400);
  rk_view *page = col(16, 16);
  rk_view *plain = rk_add(page, rk_button("delete", NULL, NULL)), *danger = rk_add(page, rk_button("delete", NULL, NULL));
  rk_view *quiet = rk_add(page, rk_button("later", NULL, NULL)), *gone = rk_add(page, rk_button("remove", NULL, NULL));
  rk_view *nope = rk_add(page, rk_button("send", NULL, NULL)), *bar = rk_add(page, rk_button("more", NULL, NULL));
  rk_button_set_kind(danger, RK_BUTTON_DESTRUCTIVE); rk_button_set_kind(gone, RK_BUTTON_DESTRUCTIVE);
  rk_button_set_kind(quiet, RK_BUTTON_QUIET); rk_button_set_kind(nope, RK_BUTTON_PRIMARY); rk_button_set_kind(bar, RK_BUTTON_BAR);
  rk_view_set_enabled(gone, false); rk_view_set_enabled(nope, false);
  show(w, page, "button words, edges");
  rk_app_run_for(100);
  rk_color grey = rk_color_of(RK_ROLE_DISABLED);
  CHECK(pixels_of(w, rk__window_rect(quiet), rk_color_of(RK_ROLE_TEXT_QUIET)) > 20, "a quiet button's word is text-high");
  CHECK(CLOSE_TO(rk__window_rect(danger).w - rk__window_rect(plain).w, RK_FIX_TAG_SQUARE + rk_metric_of(RK_SPACE_S), 1.0f), "a destructive button is wider by its square and gap (%g)", rk__window_rect(danger).w - rk__window_rect(plain).w);
  CHECK(pixels_of(w, rk__window_rect(gone), rk_color_of(RK_ROLE_ERROR_FULL)) == 0 && pixels_of(w, rk__window_rect(gone), grey) >= (int)(RK_FIX_TAG_SQUARE * RK_FIX_TAG_SQUARE), "a disabled destructive button's square is grey");
  CHECK(pixels_of(w, leading_edge(nope), grey) == 0 && pixels_of(w, leading_edge(nope), rk_color_of(RK_ROLE_ACCENT)) == 0, "a disabled primary button has no fill and no frame");
  rk_rect r = rk__window_rect(bar);
  rk_event e = { sizeof e, RK_EVENT_POINTER_DOWN, 0, { r.x + 6, r.y + 6 }, 0, 0, 0, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &e);
  rk_app_run_for(150);
  CHECK(bar->ptransform.scale_x == 1, "a bar button does not sink (%g)", bar->ptransform.scale_x);
  e.type = RK_EVENT_POINTER_UP;
  rk_window_inject(w, &e);
  rk_app_set_contrast(true);
  rk_app_run_for(400);
  CHECK(pixels_of(w, leading_edge(nope), grey) == (int)(2 * (rk__window_rect(nope).h - 8)), "under more contrast a disabled primary button has a grey frame");
  rk_app_set_contrast(false);
  done(w);
}

static void test_contrast(void) {
  rk_color high = rk_color_of(RK_ROLE_TEXT_QUIET), tile = rk_color_of(RK_ROLE_ERROR_TILE), bg = rk_color_of(RK_ROLE_BG);
  rk_window *w = window(400, 240);
  rk_view *page = col(16, 16);
  rk_view *grid = rk_add(page, rk_tile_grid());
  rk_view *t = rk_add(grid, rk_tile("3", "failed"));
  rk_tile_set_status(t, RK_STATUS_ERROR, NULL);
  show(w, page, "contrast");
  rk_app_run_for(100);
  rk_color full = rk_color_of(RK_ROLE_ERROR_FULL);
  CHECK(pixels_of(w, rk__window_rect(t), full) == 0, "no frame on a status tile in the normal case");
  rk_app_set_contrast(true);
  rk_app_run_for(400);
  CHECK(rk_color_of(RK_ROLE_TEXT_QUIET) != high && rk__contrast(rk_color_of(RK_ROLE_TEXT_QUIET), rk_color_of(RK_ROLE_SURFACE)) >= 7, "more contrast: secondary text at 7:1 on surface (%.2f)", rk__contrast(rk_color_of(RK_ROLE_TEXT_QUIET), rk_color_of(RK_ROLE_SURFACE)));
  CHECK(rk_color_of(RK_ROLE_ERROR_TILE) != tile && rk__contrast(rk_color_of(RK_ROLE_TEXT), rk_color_of(RK_ROLE_ERROR_TILE)) >= 7, "the error tile shifted until ink holds 7:1");
  CHECK(rk_color_of(RK_ROLE_GLASS) == bg && rk_color_of(RK_ROLE_BG) == bg, "glass is the ground");
  CHECK(pixels_of(w, rk__window_rect(t), rk_color_of(RK_ROLE_ERROR_FULL)) > 100, "a status tile is framed in its full colour (%d pixels)", pixels_of(w, rk__window_rect(t), rk_color_of(RK_ROLE_ERROR_FULL)));
  rk_app_set_theme(RK_THEME_DARK);
  rk_app_run_for(400);
  CHECK(rk__contrast(rk_color_of(RK_ROLE_TEXT), rk_color_of(RK_ROLE_SUCCESS_TILE)) >= 7 && rk__contrast(rk_color_of(RK_ROLE_TEXT), rk_color_of(RK_ROLE_WARNING_TILE)) >= 7, "and in the dark");
  rk_app_set_theme(RK_THEME_SYSTEM);
  rk_app_set_contrast(false);
  rk_app_run_for(400);
  CHECK(rk_color_of(RK_ROLE_TEXT_QUIET) == high && rk_color_of(RK_ROLE_ERROR_TILE) == tile, "and back");
  done(w);
}

/* The black ground (docs/colour.md): the dark theme on black, over more contrast too; the light theme keeps its own. */
static void test_black(void) {
  rk_color light = rk_color_of(RK_ROLE_BG);
  rk_app_set_black(true);
  CHECK(rk_color_of(RK_ROLE_BG) == light, "the light theme keeps its ground");
  rk_app_set_theme(RK_THEME_DARK);
  CHECK(rk_color_of(RK_ROLE_BG) == 0x000000ffu && rk_color_of(RK_ROLE_GLASS) == 0x000000ffu, "dark: the ground and glass are black");
  CHECK(rk_color_of(RK_ROLE_SURFACE) == 0x2a2723ffu && rk_color_of(RK_ROLE_TEXT) == 0xf5f1eaffu, "surface and text stay the dark theme's");
  CHECK(rk_color_of(RK_ROLE_ACCENT) == rk_color_of(RK_ROLE_TEXT) && rk_color_of(RK_ROLE_ON_ACCENT) == 0x000000ffu, "ink, with the black ground's colour on it");
  rk_app_set_contrast(true);
  CHECK(rk_color_of(RK_ROLE_BG) == 0x000000ffu && rk__contrast(rk_color_of(RK_ROLE_TEXT_FAINT), rk_color_of(RK_ROLE_SURFACE)) >= 7, "over more contrast too");
  CHECK(rk_app_set_accent_named("teal") && rk_color_of(RK_ROLE_ACCENT) == 0x3fb4b2ffu, "a named accent takes its dark pair");
  rk_app_set_accent(0, 0);
  rk_app_set_contrast(false);
  rk_app_set_black(false);
  CHECK(rk_color_of(RK_ROLE_BG) == 0x1b1916ffu, "and back to the dark ground");
  rk_app_set_theme(RK_THEME_SYSTEM);
}

/* A section's space (docs/layout.md): its content space-xl from the top, its group title space-l from what follows,
   any other two blocks the column's own gap. */
static void test_section_space(void) {
  rk_window *w = window(900, 600);
  rk_controller *pano = rk_panorama();
  rk_view *s = col(16, 0);
  rk_view *title = rk_add(s, rk_label("Space", RK_TEXT_GROUP));
  rk_view *one = rk_add(s, rk_label("one", RK_TEXT_BODY)), *two = rk_add(s, rk_label("two", RK_TEXT_BODY));
  rk_panorama_add(pano, "space", s, 0);
  rk_window_show(w, pano);
  rk_app_run_for(100);
  rk_rect box = rk__window_rect(s->parent), t = rk__window_rect(title), a = rk__window_rect(one), b = rk__window_rect(two);
  float l = rk_metric_of(RK_SPACE_L), xl = rk_metric_of(RK_SPACE_XL);
  CHECK(CLOSE_TO(t.y - box.y, xl, 0.5), "the section's content stands space-xl from its top (%g)", t.y - box.y);
  CHECK(CLOSE_TO(a.y - (t.y + t.h), l, 0.5), "its title stands space-l from what follows (%g)", a.y - (t.y + t.h));
  CHECK(CLOSE_TO(b.y - (a.y + a.h), 16, 0.5), "any other two blocks keep the column's gap (%g)", b.y - (a.y + a.h));
  done(w);
}

/* Checked controls stand in ink with the ground on them; a named accent fills only the primary button (docs/colour.md). */
static void test_checked_ink(void) {
  CHECK(rk_app_set_accent_named("teal"), "teal");
  rk_window *w = window(500, 400);
  rk_view *page = col(16, 16);
  static const char *const options[] = { "one", "two" };
  rk_view *check = rk_add(page, rk_check("done", true)), *radio = rk_add(page, rk_choices(options, 2, 0));
  rk_view *toggle = rk_add(page, rk_toggle("calm", true)), *segments = rk_add(page, rk_segments(options, 2, 0));
  rk_view *slider = rk_add(page, rk_slider(0, 100, 1, 60)), *primary = rk_add(page, rk_button("go", NULL, NULL));
  rk_button_set_kind(primary, RK_BUTTON_PRIMARY);
  show(w, page, "checked");
  rk_app_run_for(400);
  rk_color ink = rk_color_of(RK_ROLE_TEXT), accent = rk_color_of(RK_ROLE_ACCENT);
  CHECK(accent != ink && pixels_of(w, rk__window_rect(primary), accent) > 200, "the primary button takes the accent");
  rk_view *checked[] = { check, radio, toggle, segments, slider };
  static const char *const name[] = { "a checked box", "a chosen radio", "a toggle that is on", "a chosen segment", "a slider's fill" };
  for (int i = 0; i < 5; i++) {
    rk_rect r = rk__window_rect(checked[i]);
    CHECK(pixels_of(w, r, accent) == 0 && pixels_of(w, r, ink) > 20, "%s stands in ink (%d accent pixels)", name[i], pixels_of(w, r, accent));
  }
  rk_app_set_accent(0, 0);
  done(w);
}

/* The accent's rules and the named accents (docs/colour.md), and content fills in a tile grid (docs/tiles.md). */
static void test_accents(void) {
  double chroma;
  CHECK(CLOSE_TO(rk__hue(0x3355aaffu, &chroma), 265.014, 1e-2) && CLOSE_TO(chroma, 0.142, 1e-3), "OKLCH hue and chroma, as color.mjs (%f, %f)", rk__hue(0x3355aaffu, NULL), chroma);
  int was = logged;
  rk_app_set_accent(0x7a2a8cffu, 0xd39be0ffu);
  CHECK(logged == was, "the docs' plum holds every rule (%s)", logged == was ? "" : logged_last);
  CHECK(rk_color_of(RK_ROLE_ACCENT) == 0x7a2a8cffu && rk_color_of(RK_ROLE_ON_ACCENT) == 0xfaf8f4ffu, "the text on a dark accent is the ground");
  rk_app_set_accent(0x0a6effffu, 0);
  CHECK(logged > was && strstr(logged_last, "hue") && strstr(logged_last, "info"), "an accent in a status's hue is said: %s", logged_last);
  CHECK(rk_color_of(RK_ROLE_ACCENT) == 0x0a6effffu, "and still set");
  was = logged;
  CHECK(rk_app_set_accent_named("teal") && logged == was, "a named accent");
  CHECK(rk_color_of(RK_ROLE_ACCENT) == 0x009392ffu && rk_color_of(RK_ROLE_ON_ACCENT) == 0x1f1a14ffu, "teal with ink on it in light");
  rk_app_set_theme(RK_THEME_DARK);
  CHECK(rk_color_of(RK_ROLE_ACCENT) == 0x0b9695ffu, "its dark value in dark");
  rk_app_set_contrast(true);
  CHECK(rk_color_of(RK_ROLE_ACCENT) == 0x3fb4b2ffu && rk__contrast(rk_color_of(RK_ROLE_ACCENT), rk_color_of(RK_ROLE_ON_ACCENT)) >= 7, "its own pair at 7:1 under more contrast");
  rk_app_set_contrast(false);
  rk_app_set_theme(RK_THEME_SYSTEM);
  was = logged;
  CHECK(!rk_app_set_accent_named("lime") && logged == was + 1 && rk_color_of(RK_ROLE_ACCENT) == 0x009392ffu, "a name that is not one: said, the accent stays");
  /* names that left stand for the accent in their place, and say nothing */
  static const struct { const char *left; rk_color light; } gone[3] = { { "mauve", 0x8455beffu }, { "pink", 0xd6539affu }, { "magenta", 0xd6539affu } };
  was = logged;
  for (int i = 0; i < 3; i++) {
    rk_app_set_accent_named("ink");
    CHECK(rk_app_set_accent_named(gone[i].left) && rk_color_of(RK_ROLE_ACCENT) == gone[i].light && logged == was, "%s leads to its successor (%08x)", gone[i].left, rk_color_of(RK_ROLE_ACCENT));
  }
  rk_app_set_accent(0, 0);
  CHECK(rk_color_of(RK_ROLE_ACCENT) == rk_color_of(RK_ROLE_TEXT), "0, 0: ink again");

  /* content fills: only in a grid that opts in, never beside a status, plain under more contrast */
  rk_window *w = window(700, 300);
  rk_view *page = col(16, 16);
  rk_view *grid = rk_add(page, rk_tile_grid());
  rk_view *mail = rk_add(grid, rk_tile("mail", NULL)), *notes = rk_add(grid, rk_tile("notes", NULL)), *plain = rk_add(grid, rk_tile("files", NULL));
  rk_tile_set_content(mail, RK_ROLE_CONTENT_TEAL);
  rk_tile_set_content(notes, RK_ROLE_CONTENT_VIOLET);
  show(w, page, "content");
  rk_app_run_for(100);
  rk_color teal = rk_color_of(RK_ROLE_CONTENT_TEAL), violet = rk_color_of(RK_ROLE_CONTENT_VIOLET), surface = rk_color_of(RK_ROLE_SURFACE);
  CHECK(pixels_of(w, rk__window_rect(mail), teal) == 0, "without the grid's opt-in a tile stays plain");
  rk_tile_grid_set_content(grid, true);
  rk_app_run_for(100);
  CHECK(pixels_of(w, rk__window_rect(mail), teal) > 1000 && pixels_of(w, rk__window_rect(notes), violet) > 1000 && pixels_of(w, rk__window_rect(plain), surface) > 1000, "opted in: each tile its content fill, one without stays surface");
  CHECK(rk__contrast(rk_color_of(RK_ROLE_TEXT), teal) >= 4.5 && rk__contrast(rk_color_of(RK_ROLE_TEXT), violet) >= 4.5, "ink at AA on them");
  shot(w, "content");
  was = logged;
  rk_tile_set_status(plain, RK_STATUS_ERROR, NULL);
  rk_app_run_for(400);
  CHECK(logged == was + 1 && pixels_of(w, rk__window_rect(mail), teal) == 0 && pixels_of(w, rk__window_rect(mail), surface) > 1000, "a status tile in the grid: said, and every tile plain");
  rk_tile_set_status(plain, RK_STATUS_NONE, NULL);
  rk_app_run_for(400);
  CHECK(pixels_of(w, rk__window_rect(mail), teal) > 1000, "the status gone, the fills come back");
  rk_app_set_contrast(true);
  rk_app_run_for(400);
  CHECK(rk_color_of(RK_ROLE_CONTENT_TEAL) == rk_color_of(RK_ROLE_SURFACE) && pixels_of(w, rk__window_rect(mail), teal) == 0, "more contrast: the set is plain");
  rk_app_set_contrast(false);
  rk_tile_grid_set_content(grid, false);
  rk_app_run_for(400);
  CHECK(pixels_of(w, rk__window_rect(mail), teal) == 0, "one switch off: the whole set plain");
  was = logged;
  rk_tile_set_content(mail, RK_ROLE_ERROR_TILE);
  rk_tile_grid_set_content(page, true);
  CHECK(logged == was + 2, "a status's role as content, a grid that is not one: said");
  done(w);
}

/* Facets side by side: from the pivot's wide width up, every facet shows; the strip is a jump list that follows. */
static void test_wide_pivot(void) {
  rk_window *w = window(1500, 700);
  rk_view *page = col(16, 32);
  rk_controller *owner = rk_controller_create_with_view(page, "record");
  rk_controller *piv = rk_pivot();
  static const char *const names[] = { "summary", "laps", "zones", "notes", "files" };
  rk_view *facets[5], *buttons[5];
  for (int i = 0; i < 5; i++) {
    facets[i] = col(16, 0);
    rk_add(facets[i], rk_label(names[i], RK_TEXT_GROUP));
    buttons[i] = rk_add(facets[i], rk_button(names[i], NULL, NULL));
    rk_pivot_add(piv, names[i], facets[i]);
  }
  rk_add(page, rk_label("Ride", RK_TEXT_TITLE));
  rk_view *pv = rk_add(page, rk_controller_embed(owner, piv));
  rk_view_set_grow(pv, 1);
  rk_pivot_on_change(piv, product_tell, NULL);
  rk_window_show(w, owner);
  rk_app_run_for(200);
  pivot *p = piv->impl;
  CHECK(rk_pivot_is_wide(piv), "from size.pivot-wide (1300) up a facet pivot is wide");
  bool all = true;
  for (int i = 0; i < 5; i++) all = all && rk_view_window(facets[i]) == w;
  rk_rect f0 = rk__window_rect(facets[0]), f1 = rk__window_rect(facets[1]);
  float edge = f0.x, unit = 3 * rk_metric_of(RK_TILE_UNIT) + 2 * rk_metric_of(RK_SPACE_S) + 2 * rk_metric_of(RK_SPACE_XL);
  CHECK(all && fabsf(f0.w - unit) < 0.5f && fabsf(f1.x - (f0.x + f0.w + rk_metric_of(RK_SPACE_XL))) < 0.5f, "every facet shows, side by side, three tiles wide and space-xl apart");
  shot(w, "pivot-wide");
  rk_window_focus(w, p->strip);
  product_told = 0;
  key(w, RK_KEY_RIGHT, 0);
  CHECK(rk_pivot_selected(piv) == 1 && rk_window_focused(w) == p->strip && product_told == 1, "Right picks the next title; focus stays on the strip");
  rk_app_run_for(rk_duration_of(RK_DURATION_PIVOT_GLIDE) / 2);
  float mid = rk__window_rect(facets[1]).x;
  rk_app_run_for(rk_duration_of(RK_DURATION_PIVOT_GLIDE));
  CHECK(mid > edge + 1 && mid < f1.x - 1 && fabsf(rk__window_rect(facets[1]).x - edge) < 0.5f, "its facet glides to the leading edge over pivot-glide (%g half way)", mid);
  key(w, RK_KEY_END, 0);
  rk_app_run_for(800);
  rk_rect last = rk__window_rect(facets[4]), body = rk__window_rect(p->body);
  CHECK(rk_pivot_selected(piv) == 4 && fabsf(last.x + last.w - (body.x + body.w)) < 0.5f, "End: the last facet, as far as the facets scroll");
  key(w, RK_KEY_HOME, 0);
  key(w, RK_KEY_RIGHT, 0); key(w, RK_KEY_RIGHT, 0);
  rk_app_run_for(800);
  key(w, RK_KEY_TAB, 0);
  CHECK(rk_window_focused(w) == buttons[2], "Tab goes into the facet chosen, not the first");
  key(w, RK_KEY_TAB, 0);
  rk_app_run_for(800);
  CHECK(rk_window_focused(w) == buttons[3] && rk_pivot_selected(piv) == 2, "Tab on goes through the next facet; whole in sight, the chosen one stays");
  key(w, RK_KEY_TAB, 0);
  rk_app_run_for(800);
  rk_rect f4 = rk__window_rect(facets[4]);
  body = rk__window_rect(p->body);
  CHECK(rk_window_focused(w) == buttons[4] && rk_pivot_selected(piv) == 4 && f4.x + f4.w <= body.x + body.w + 0.5f, "a facet out of sight that focus reaches comes in, and is chosen");
  rk_window_focus(w, p->strip);
  key(w, RK_KEY_HOME, 0);
  rk_app_run_for(800);
  product_told = 0;
  rk_event wheel = { sizeof wheel, RK_EVENT_WHEEL, 0, { f0.x + 200, f0.y + 200 }, 0, 0, 600, 0, 0, NULL, NULL, 0 };
  rk_window_inject(w, &wheel);
  rk_app_run_for(600);
  CHECK(rk_pivot_selected(piv) == 1 && product_told == 1, "a facet scrolled to the leading edge becomes the one chosen (%d)", rk_pivot_selected(piv));
  wheel.wheel_y = 8;
  rk_window_inject(w, &wheel);
  rk_app_run_for(600);
  CHECK(rk_pivot_selected(piv) == 1 && product_told == 1, "the chosen one stays while it is whole in sight");
  /* narrower: one facet at a time again, the one last chosen */
  rk__window_resized(w, 1000, 700, 1);
  rk_app_run_for(200);
  CHECK(!rk_pivot_is_wide(piv) && rk_view_window(facets[1]) == w && rk_view_window(facets[0]) != w && rk_view_window(facets[2]) != w, "narrower: the facet last chosen alone");
  key(w, RK_KEY_RIGHT, 0);
  rk_app_run_for(800);
  CHECK(rk_pivot_selected(piv) == 2 && rk_view_window(facets[2]) == w && rk_view_window(facets[1]) != w, "and it picks one facet at a time");
  rk_pivot_set_wide(piv, 900);
  rk_app_run_for(200);
  CHECK(rk_pivot_is_wide(piv) && fabsf(rk__window_rect(facets[2]).x - edge) < 0.5f, "a pivot's own threshold; wide again, the chosen facet at the leading edge");
  rk_pivot_set_wide(piv, -1);
  rk_app_run_for(200);
  CHECK(!rk_pivot_is_wide(piv), "below 0: never");
  rk_pivot_set_wide(piv, 0);
  rk__window_resized(w, 1500, 700, 1);
  rk_app_set_metric(RK_PIVOT_WIDE, 0);
  rk_app_run_for(200);
  CHECK(!rk_pivot_is_wide(piv), "the app's threshold 0: no pivot goes wide");
  rk_app_set_metric(RK_PIVOT_WIDE, 1400);
  rk_app_run_for(200);
  CHECK(rk_pivot_is_wide(piv), "the app's own threshold (1400 at 1500)");
  rk_app_set_metric(RK_PIVOT_WIDE, -1);
  rk_pivot_remove(piv, 0);
  rk_pivot_insert_controller(piv, 0, rk_controller_create_with_view(col(16, 0), "again"));
  rk_app_run_for(200);
  CHECK(p->n == 5 && rk_view_window(rk_controller_view(p->facets[0])) == w && rk_view_window(facets[4]) == w && p->body->nkids == 5, "wide, a facet goes and comes with the rest in sight");
  done(w);
  /* a pivot that picks the place never goes wide */
  w = window(1500, 700);
  rk_controller *nav = rk_pivot();
  for (int i = 0; i < 3; i++) rk_pivot_add(nav, names[i], col(16, 0));
  rk_window_show(w, nav);
  rk_app_run_for(200);
  CHECK(!rk_pivot_is_wide(nav), "a pivot that is the place stays one place at a time");
  done(w);
}

/* Declared: a tile's and a row's .code, a pivot's .wide; and the turn is a new place's arrival: its tiles do not build
   in again after it. */
typedef struct dprod { int tab; bool open; } dprod;
static void dprod_build(void *user) {
  dprod *s = user;
  RK_PLACES() {
    RK_PLACE("ride") {
      RK_LABEL("Ride", .style = RK_TEXT_TITLE);
      RK_PIVOT(.key = "pivot", .wide = 800, .chosen = &s->tab) {
        RK_PAGE("summary") {
          RK_TILES() RK_TILE("142", .key = "bpm", .label = "bpm", .series = (const float[]){ 1, 3, 2, 4 }, .nseries = 4, .code = 2);
          RK_ROWS() RK_ROW("zone 2", .key = "z2", .meta = "31 min", .code = 2);
        }
        RK_PAGE("laps") RK_LABEL("laps", .key = "laps");
        RK_PAGE("notes") RK_LABEL("notes", .key = "notes");
      }
    }
    RK_PLACE("detail", .open = &s->open) RK_TILES() RK_TILE("7", .key = "arrived", .label = "laps");
  }
}
static void test_declared_product(void) {
  dprod s = { 0 };
  rk_window_desc d = { .size = sizeof d, .title = "product", .width = 1000, .height = 600, .build = dprod_build, .user = &s };
  rk_window *w = rk_window_create(&d);
  rk_app_run_for(600);
  rk_view *pv = in_window(w, "pivot"), *bpm = in_window(w, "bpm"), *z2 = in_window(w, "z2");
  CHECK(pv && pv->controller && rk_pivot_is_wide(pv->controller) && in_window(w, "laps") && in_window(w, "notes"), ".wide: every page side by side from 800 up");
  CHECK(bpm && ((tile *)bpm->state)->code == 2 && z2 && ((rk__row *)z2->state)->code == 2, ".code on a tile and a row");
  if (pv && pv->controller) {
    rk_window_focus(w, ((pivot *)pv->controller->impl)->strip);
    key(w, RK_KEY_RIGHT, 0);
    rk_app_run_for(800);
  }
  CHECK(s.tab == 1, "wide, the user's page is written back (%d)", s.tab);
  s.open = true;
  rk_ui_update(NULL);
  rk_app_run_for(140);
  rk_view *arrived = in_window(w, "arrived");
  CHECK(!arrived || !arrived->entering, "a new place's tiles are not built in: the turn is their arrival");
  rk_app_run_for(1500);
  arrived = in_window(w, "arrived");
  CHECK(arrived && !arrived->entering && arrived->popacity == 1 && arrived->ptransform.rotate_y == 0 && arrived->ptransform.translate_y == 0, "turned in, and standing");
  done(w);
  rk_app_run_for(50);
}

/* A declared split: a new .pulse is the detail's next item, from .reveal's side; the same pulse slides nothing. */
typedef struct dreveal { int item, dir; uint32_t pulse; bool open; } dreveal;
static void dreveal_build(void *user) {
  dreveal *r = user;
  RK_SPLIT("runs", .key = "split", .open = &r->open, .pulse = r->pulse, .reveal = r->dir) {
    RK_LABEL("runs");
    RK_LABEL(rk_ui_fmt("Run %d", 4182 - r->item), .key = "detail");
  }
}
static void test_declared_reveal(void) {
  dreveal r = { .open = true };
  rk_window_desc d = { .size = sizeof d, .title = "reveal", .width = 1100, .height = 560, .build = dreveal_build, .user = &r };
  rk_window *w = rk_window_create(&d);
  rk_app_run_for(400);
  rk_view *sp = in_window(w, "split"), *pane = sp ? ((split *)sp->state)->detail : NULL;
  CHECK(pane && rk_split_is_sideways(sp) && rk_split_is_detail_shown(sp) && pane->ptransform.translate_x == 0, "declared open: shown, still at the first display");
  r.item = 1; r.pulse = 1;
  rk_ui_update(NULL);
  rk_app_run_for(30);
  CHECK(pane && pane->ptransform.translate_x > 0 && rk_view_find(sp, "detail"), "a new .pulse: the next item from the trailing side (%g)", pane ? pane->ptransform.translate_x : 0);
  rk_app_run_for(600);
  r.item = 0; r.pulse = 2; r.dir = -1;
  rk_ui_update(NULL);
  rk_app_run_for(30);
  CHECK(pane && pane->ptransform.translate_x < 0, ".reveal -1: the previous one from the leading side (%g)", pane ? pane->ptransform.translate_x : 0);
  rk_app_run_for(600);
  r.item = 5;
  rk_ui_update(NULL);
  rk_app_run_for(30);
  CHECK(pane && pane->ptransform.translate_x == 0 && !pane->anims, "the same .pulse: a replace, no slide");
  done(w);
  rk_app_run_for(50);
}

/* Main ------------------------------------------------------------------------------------------------------------ */

static void launch(void *user) {
  (void)user;
  /* a window that stays open, so closing a test's window does not end the app */
  rk_window *keeper = window(100, 100);
  test_tokens();
  test_raster();
  test_text();
  test_min_max_evaluate_once();
  test_min_max_unsigned();
  test_layout();
  test_input();
  test_api();
  test_fonts();
  test_list();
  test_field();
  test_menu();
  test_table();
  test_cell_edit();
  test_controls();
  test_image();
  test_scroll();
  test_scroll_bar();
  test_select();
  test_date();
  test_textarea();
  test_undo();
  test_focus();
  test_navigation();
  test_rise();
  test_called_leaves();
  test_sideways(true);
  test_sideways(false);
  test_rise_pivot();
  test_rise_panorama();
  test_rise_strip_third();
  test_rise_field();
  test_rise_strip_leads();
  test_rise_carry();
  test_month();
  test_side_pivot();
  test_tree();
  test_split();
  test_split_compact_change();
  test_split_reveal();
  test_arrival_curves();
  test_accent_veil();
  test_sort();
  test_drop();
  test_notify();
  test_enabled();
  test_limits();
  test_damage();
  test_present();
  test_frame_rate();
  test_list_keys();
  test_shell();
  test_collections();
  test_embed();
  test_confirm_secret();
  test_sheet_leaving_press();
  test_sheet_leaving_where_it_stood();
  test_setters();
  test_api_rules();
  test_spring();
  test_news_order();
  test_bar_motion();
  test_nudge();
  test_panorama_edge();
  test_carry();
  { int lv = rk__live_views; test_declare(); rk_app_run_for(800); if (getenv("RK_LEAKS")) fprintf(stderr, "test_declare: %d views more\n", rk__live_views - lv); }
  { int lv = rk__live_views; test_declare_same_pixels(); rk_app_run_for(800); if (getenv("RK_LEAKS")) fprintf(stderr, "test_declare_same_pixels: %d views more\n", rk__live_views - lv); }
  { int lv = rk__live_views; test_declared_bindings(); rk_app_run_for(800); if (getenv("RK_LEAKS")) fprintf(stderr, "test_declared_bindings: %d views more\n", rk__live_views - lv); }
  { int lv = rk__live_views; test_declared_navigation(); rk_app_run_for(800); if (getenv("RK_LEAKS")) fprintf(stderr, "test_declared_navigation: %d views more\n", rk__live_views - lv); }
  { int lv = rk__live_views; test_declared_collections(); rk_app_run_for(800); if (getenv("RK_LEAKS")) fprintf(stderr, "test_declared_collections: %d views more\n", rk__live_views - lv); }
  { int lv = rk__live_views; test_declared_more(); rk_app_run_for(800); if (getenv("RK_LEAKS")) fprintf(stderr, "more: %d views more\n", rk__live_views - lv); }
  { int lv = rk__live_views; test_declared_reveal(); rk_app_run_for(800); if (getenv("RK_LEAKS")) fprintf(stderr, "test_declared_reveal: %d views more\n", rk__live_views - lv); }
  { int lv = rk__live_views; test_declared_fixes(); rk_app_run_for(800); if (getenv("RK_LEAKS")) fprintf(stderr, "fixes alone: %d\n", rk__live_views - lv); test_declared_warnings(); rk_app_run_for(800); if (getenv("RK_LEAKS")) fprintf(stderr, "fixes: %d views more\n", rk__live_views - lv); }
  { int lv = rk__live_views; test_declared_in_place(); rk_app_run_for(800); if (getenv("RK_LEAKS")) fprintf(stderr, "test_declared_in_place: %d views more\n", rk__live_views - lv); }
  { int lv = rk__live_views; test_declared_skip(); rk_app_run_for(800); if (getenv("RK_LEAKS")) fprintf(stderr, "test_declared_skip: %d views more\n", rk__live_views - lv); }
  test_product_words();
  test_product_counts();
  test_product_overrides();
  test_product_codes();
  test_contrast();
  test_button_words();
  test_button_words_edges();
  test_black();
  test_section_space();
  test_checked_ink();
  test_accents();
  test_type_ahead();
  test_wide_pivot();
  { int lv = rk__live_views; test_declared_product(); rk_app_run_for(800); if (getenv("RK_LEAKS")) fprintf(stderr, "test_declared_product: %d views more\n", rk__live_views - lv); }
  scene_tiles("tiles", 1);
  scene_tiles("tiles-2x", 2);                                  /* twice the pixels: only sharper */
  scene_type();
  scene_controls("controls");
  scene_flip();
  rk_app_set_theme(RK_THEME_DARK);
  scene_tiles("tiles-dark", 1);
  scene_controls("controls-dark");
  rk_app_set_theme(RK_THEME_SYSTEM);
  rk__prefs.system_reduced = false;
  rk_app_run_for(400);
  done(keeper);
  CHECK(rk__live_views == 0, "every view released: %d left", rk__live_views);
  rk_app_quit(0);
}

int main(int argc, char **argv) {
  setvbuf(stdout, NULL, _IONBF, 0);
  if (argc > 1) out = argv[1];
#if defined(_WIN32)
  CreateDirectoryA(out, NULL);
#else
  char cmd[1100];
  snprintf(cmd, sizeof cmd, "mkdir -p '%s'", out);
  if (system(cmd)) return 2;
#endif
  rk_app_set_log(test_log, NULL);
  rk_app_desc d = { sizeof d, "test", "de.rekta.test", launch, NULL, NULL, true };
  rk_app_main(&d);
  printf("%d checks passed, %d failed\n", passes, fails);
  return fails ? 1 : 0;
}
