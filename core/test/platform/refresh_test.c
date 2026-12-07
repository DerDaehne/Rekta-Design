/* refresh_test.c: opens a window, moves a button, and once it rests prints the rate the frames followed ("hz N");
   with an argument, runs it as a command (a display switched to another mode) and moves the button again. For the
   platform tests. */
#include "rekta.h"
#include "rekta_test.h"
#include <stdio.h>
#include <stdlib.h>

static rk_view *button;
static const char *between;

static void report(void *user) {
  rk_stats s = { .size = sizeof s };
  rk_app_stats(&s);
  printf("%s hz %.0f\n", (const char *)user, s.hz);
  fflush(stdout);
}

static void quit(void *user) { report(user); rk_app_quit(0); }

static void again(void *user) {
  report(user);
  if (system(between) != 0) { rk_app_quit(1); return; }
  rk_view_nudge(button, 1, 0);
  rk_app_after(1000, quit, "after");
}

static void move(void *user) {
  (void)user;
  rk_view_nudge(button, 1, 0);
  rk_app_after(1000, between ? again : quit, "before");
}

static void launch(void *user) {
  (void)user;
  rk_window_desc d = { .size = sizeof d, .title = "refresh-test", .width = 300, .height = 200 };
  rk_window *win = rk_window_create(&d);
  rk_view *page = rk_vstack();
  button = rk_add(page, rk_button("move", NULL, NULL));
  rk_window_show(win, rk_controller_create_with_view(page, "refresh"));
  rk_app_after(500, move, NULL);
}

int main(int argc, char **argv) {
  between = argc > 1 ? argv[1] : NULL;
  rk_app_desc app = { .size = sizeof app, .name = "refresh-test", .launch = launch };
  return rk_app_main(&app);
}
