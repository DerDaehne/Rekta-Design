#!/bin/sh
# refresh.sh: the frames follow the display's rate. Under an X server with the dummy video driver at 144 Hz, a window
# moves at 144; the display switched to 60 Hz while it is open, its next motion moves at 60; a window on a 60 Hz monitor
# beside a 144 Hz one moves at 60. Under a headless Weston at 144 Hz, a window moves at 144. Needs Xorg with the dummy
# driver (XORG names the server, XORG_MODULES adds a module path), xrandr, libXrandr, weston and the X11 and Wayland
# headers. Run from core/: sh test/platform/refresh.sh
set -e
out=$(mktemp -d "${TMPDIR:-/tmp}/rekta-refresh.XXXXXX")
cc -std=c99 -O1 -Iinclude $(pkg-config --cflags wayland-client wayland-cursor xkbcommon) test/platform/refresh_test.c src/rekta.c -o "$out/refresh" \
  $(pkg-config --libs wayland-client wayland-cursor xkbcommon) -lrt -lX11 -lXext -lm -lpthread -ldl
cat > "$out/xorg.conf" <<'CONF'
Section "Device"
  Identifier "card"
  Driver "dummy"
  VideoRam 64000
EndSection
Section "Monitor"
  Identifier "screen"
  HorizSync 5-1000
  VertRefresh 10-500
  Modeline "800x600_144" 87.84 800 840 880 900 600 610 620 678
  Modeline "800x600_60" 40.00 800 840 968 1056 600 601 605 628
EndSection
Section "Screen"
  Identifier "screen"
  Device "card"
  Monitor "screen"
  DefaultDepth 24
  SubSection "Display"
    Depth 24
    Modes "800x600_144" "800x600_60"
  EndSubSection
EndSection
CONF
# an X server takes a relative -config from a user who is not root
(cd "$out" && exec ${XORG:-/usr/lib/xorg/Xorg} :75 -noreset -nolisten tcp -logfile xorg.log -config xorg.conf ${XORG_MODULES:+-modulepath "$XORG_MODULES"}) >/dev/null 2>&1 & xorg=$!
export XDG_RUNTIME_DIR="$out"
weston --backend=headless --socket=wl-rate --idle-time=0 --refresh-rate=144000 >/dev/null 2>&1 & weston=$!
trap 'kill $xorg $weston 2>/dev/null; rm -rf "$out"' EXIT
for i in $(seq 50); do test -S "$out/wl-rate" && DISPLAY=:75 xrandr >/dev/null 2>&1 && break; sleep 0.2; done
output=$(DISPLAY=:75 xrandr | awk '/ connected/ { print $1; exit }')
DISPLAY=:75 RK_PLATFORM=x11 "$out/refresh" "xrandr --output $output --mode 800x600_60" > "$out/x11"
grep -q "^before hz 144$" "$out/x11" && grep -q "^after hz 60$" "$out/x11" || { echo "x11 rate: wrong"; cat "$out/x11"; exit 1; }
echo "x11 rate: 144 Hz, and 60 after the display switched while open"
DISPLAY=:75 xrandr --fb 1600x600
DISPLAY=:75 xrandr --addmode DUMMY1 800x600_60
DISPLAY=:75 xrandr --output DUMMY1 --mode 800x600_60 --pos 0x0 --output "$output" --mode 800x600_144 --pos 800x0
DISPLAY=:75 RK_PLATFORM=x11 "$out/refresh" > "$out/x11-two"
grep -q "^before hz 60$" "$out/x11-two" || { echo "x11 rate on two monitors: wrong"; cat "$out/x11-two"; exit 1; }
echo "x11 rate: 60 Hz on the 60 Hz monitor beside a 144 Hz one"
env -u DISPLAY WAYLAND_DISPLAY=wl-rate "$out/refresh" > "$out/wayland"
grep -q "^before hz 144$" "$out/wayland" || { echo "wayland rate: wrong"; cat "$out/wayland"; exit 1; }
echo "wayland rate: 144 Hz from the output that shows the window"
