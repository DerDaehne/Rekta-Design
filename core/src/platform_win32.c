/* platform_win32.c: Windows through Win32. Rekta's own title bar replaces the caption (WM_NCCALCSIZE), keeping the
   system's resize edges, snapping and shadow; the parts of a frame that changed go up with SetDIBitsToDevice;
   DPI and the frame rate are the monitor's that holds the window; the theme
   comes from the registry (AppsUseLightTheme) and the motion setting from SPI_GETCLIENTAREAANIMATION. Functions
   newer than Windows 7, and the input method's (imm32.dll), are looked up at run time, so the library links only
   against the DLLs it always did. */
#include "rk_internal.h"
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef UNICODE
#define UNICODE
#endif
#include <windows.h>
#include <windowsx.h>
#include <imm.h>
#include <ole2.h>
#include <shellapi.h>
#include <commdlg.h>

#ifndef WM_DPICHANGED
#define WM_DPICHANGED 0x02E0
#endif
#ifndef WM_MOUSEHWHEEL
#define WM_MOUSEHWHEEL 0x020E
#endif

typedef struct wwin {
  rk_window *w; HWND hwnd; bool own_frame; const rk_bitmap *last; float scale; int minw, minh;
  RECT caret; bool caret_known;                                /* a field's caret, device pixels: the input method's place */
  int cursor;                                                  /* the pointer's shape over the content */
  struct drop_target *drop;                                    /* files dragged in (OLE), when ole32 is there */
} wwin;

static HINSTANCE inst;
static DWORD main_thread;
static LARGE_INTEGER freq, t0;
static const wchar_t *CLASS = L"RektaWindow";
typedef UINT(WINAPI *GetDpiForWindow_t)(HWND);
typedef HRESULT(WINAPI *DwmSetWindowAttribute_t)(HWND, DWORD, LPCVOID, DWORD);
typedef struct { int l, r, t, b; } margins_t;
typedef HIMC(WINAPI *ImmGetContext_t)(HWND);
typedef BOOL(WINAPI *ImmReleaseContext_t)(HWND, HIMC);
typedef LONG(WINAPI *ImmGetCompositionStringW_t)(HIMC, DWORD, LPVOID, DWORD);
typedef BOOL(WINAPI *ImmSetCompositionWindow_t)(HIMC, LPCOMPOSITIONFORM);
typedef BOOL(WINAPI *ImmSetCandidateWindow_t)(HIMC, LPCANDIDATEFORM);
typedef BOOL(WINAPI *ImmNotifyIME_t)(HIMC, DWORD, DWORD, DWORD);
static ImmGetContext_t pImmGetContext;
static ImmReleaseContext_t pImmReleaseContext;
static ImmGetCompositionStringW_t pImmGetCompositionStringW;
static ImmSetCompositionWindow_t pImmSetCompositionWindow;
static ImmSetCandidateWindow_t pImmSetCandidateWindow;
static ImmNotifyIME_t pImmNotifyIME;
typedef HRESULT(WINAPI *DwmExtendFrame_t)(HWND, const margins_t *);
static GetDpiForWindow_t pGetDpiForWindow;
static DwmSetWindowAttribute_t pDwmSetWindowAttribute;
static DwmExtendFrame_t pDwmExtendFrame;

static double w_now(void) {
  LARGE_INTEGER t;
  QueryPerformanceCounter(&t);
  return (double)(t.QuadPart - t0.QuadPart) * 1000.0 / (double)freq.QuadPart;
}

static float dpi_of(HWND h) {
  UINT dpi = pGetDpiForWindow && h ? pGetDpiForWindow(h) : 0;
  if (!dpi) { HDC dc = GetDC(NULL); dpi = (UINT)GetDeviceCaps(dc, LOGPIXELSX); ReleaseDC(NULL, dc); }
  return dpi ? dpi / 96.0f : 1.0f;
}

static wchar_t *wide(const char *s) {
  int n = MultiByteToWideChar(CP_UTF8, 0, s ? s : "", -1, NULL, 0);
  wchar_t *w = rk__alloc((size_t)n * sizeof(wchar_t));
  MultiByteToWideChar(CP_UTF8, 0, s ? s : "", -1, w, n);
  return w;
}

static uint32_t mods_now(void) {
  return (GetKeyState(VK_SHIFT) < 0 ? RK_MOD_SHIFT : 0) | (GetKeyState(VK_CONTROL) < 0 ? RK_MOD_CTRL : 0) |
         (GetKeyState(VK_MENU) < 0 ? RK_MOD_ALT : 0) | ((GetKeyState(VK_LWIN) < 0 || GetKeyState(VK_RWIN) < 0) ? RK_MOD_SUPER : 0);
}

static uint32_t key_of(WPARAM vk) {
  switch (vk) {
    case VK_TAB: return RK_KEY_TAB; case VK_RETURN: return RK_KEY_ENTER; case VK_ESCAPE: return RK_KEY_ESCAPE; case VK_SPACE: return RK_KEY_SPACE;
    case VK_LEFT: return RK_KEY_LEFT; case VK_RIGHT: return RK_KEY_RIGHT; case VK_UP: return RK_KEY_UP; case VK_DOWN: return RK_KEY_DOWN;
    case VK_HOME: return RK_KEY_HOME; case VK_END: return RK_KEY_END; case VK_PRIOR: return RK_KEY_PAGE_UP; case VK_NEXT: return RK_KEY_PAGE_DOWN;
    case VK_BACK: return RK_KEY_BACKSPACE; case VK_DELETE: return RK_KEY_DELETE; case VK_BROWSER_BACK: return RK_KEY_BACK;
    default: break;
  }
  if (vk >= VK_F1 && vk <= VK_F24) return (rk_key)(RK_KEY_F1 + (vk - VK_F1));
  if (vk == VK_INSERT) return RK_KEY_INSERT;
  if ((vk >= 'A' && vk <= 'Z') || (vk >= '0' && vk <= '9')) return (uint32_t)vk;
  return RK_KEY_NONE;
}

static void send(wwin *x, rk_event_type type, LPARAM lp, int button) {
  rk_event e;
  memset(&e, 0, sizeof e);
  e.size = sizeof e; e.type = type; e.time = w_now(); e.button = button; e.mods = mods_now();
  e.position = (rk_point){ GET_X_LPARAM(lp) / x->scale, GET_Y_LPARAM(lp) / x->scale };
  rk__window_event(x->w, &e);
}

/* One part of the frame goes up: its rows, from its first, as a top-down image of their own, so the source never
   counts rows from the bottom (as Windows does for an image's first scan line). */
static void blit_part(wwin *x, HDC dc, rk_irect r) {
  const rk_bitmap *fb = x->last;
  if (!fb) return;
  r = rk__irect_meet(r, (rk_irect){ 0, 0, fb->w, fb->h });
  if (rk__irect_empty(r)) return;
  int h = r.y1 - r.y0;
  BITMAPINFO bi;
  memset(&bi, 0, sizeof bi);
  bi.bmiHeader.biSize = sizeof bi.bmiHeader;
  bi.bmiHeader.biWidth = fb->stride; bi.bmiHeader.biHeight = -h;
  bi.bmiHeader.biPlanes = 1; bi.bmiHeader.biBitCount = 32; bi.bmiHeader.biCompression = BI_RGB;
  SetDIBitsToDevice(dc, r.x0, r.y0, (DWORD)(r.x1 - r.x0), (DWORD)h, r.x0, 0, 0, (UINT)h, fb->px + (size_t)r.y0 * fb->stride, &bi, DIB_RGB_COLORS);
}

static void blit(wwin *x, HDC dc) { if (x->last) blit_part(x, dc, (rk_irect){ 0, 0, x->last->w, x->last->h }); }

static void sync_size(wwin *x) {
  RECT r;
  GetClientRect(x->hwnd, &r);
  rk__window_resized(x->w, (r.right - r.left) / x->scale, (r.bottom - r.top) / x->scale, x->scale);
}

/* The input method: its composition and candidate windows go to the field's caret; what it composes is shown by the
   field, underlined (RK_EVENT_COMPOSE), and what it commits is typed (RK_EVENT_TEXT). */
static void ime_place(wwin *x) {
  if (!pImmGetContext || !x->caret_known) return;
  HIMC imc = pImmGetContext(x->hwnd);
  if (!imc) return;
  COMPOSITIONFORM cf;
  memset(&cf, 0, sizeof cf);
  cf.dwStyle = CFS_POINT; cf.ptCurrentPos.x = x->caret.left; cf.ptCurrentPos.y = x->caret.top;
  pImmSetCompositionWindow(imc, &cf);
  CANDIDATEFORM cand;
  memset(&cand, 0, sizeof cand);
  cand.dwIndex = 0; cand.dwStyle = CFS_EXCLUDE; cand.ptCurrentPos.x = x->caret.left; cand.ptCurrentPos.y = x->caret.bottom; cand.rcArea = x->caret;
  pImmSetCandidateWindow(imc, &cand);
  pImmReleaseContext(x->hwnd, imc);
}

static void ime_send(wwin *x, rk_event_type type, const char *text) {
  rk_event e;
  memset(&e, 0, sizeof e);
  e.size = sizeof e; e.type = type; e.time = w_now(); e.text = text;
  rk__window_event(x->w, &e);
}

/* One of the composition's strings, as UTF-8 (malloc'd), or NULL. */
static char *ime_string(HIMC imc, DWORD which) {
  LONG bytes = pImmGetCompositionStringW(imc, which, NULL, 0);
  if (bytes < 0) return NULL;
  wchar_t *ws = rk__alloc((size_t)bytes + sizeof(wchar_t));
  if (bytes) pImmGetCompositionStringW(imc, which, ws, (DWORD)bytes);
  ws[bytes / sizeof(wchar_t)] = 0;
  int n = WideCharToMultiByte(CP_UTF8, 0, ws, -1, NULL, 0, NULL, NULL);
  char *u = rk__alloc(n > 0 ? (size_t)n : 1);
  if (n > 0) WideCharToMultiByte(CP_UTF8, 0, ws, -1, u, n, NULL, NULL);
  free(ws);
  return u;
}

static HCURSOR cursor_of(int shape) { return LoadCursor(NULL, shape == RK__CURSOR_TEXT ? IDC_IBEAM : shape == RK__CURSOR_COL_RESIZE ? IDC_SIZEWE : IDC_ARROW); }
static void w_cursor(void *n, int shape) { wwin *x = n; if (x) { x->cursor = shape; SetCursor(cursor_of(shape)); } }

static void w_text_input(void *n, bool on, rk_rect caret) {
  wwin *x = n;
  if (!x || !pImmGetContext) return;
  if (!on) {                                                   /* the field let go: what was being composed goes */
    HIMC imc = pImmGetContext(x->hwnd);
    if (imc) { pImmNotifyIME(imc, NI_COMPOSITIONSTR, CPS_CANCEL, 0); pImmReleaseContext(x->hwnd, imc); }
    x->caret_known = false;
    return;
  }
  float k = x->scale;
  RECT r = { (LONG)(caret.x * k), (LONG)(caret.y * k), (LONG)((caret.x + caret.w) * k), (LONG)((caret.y + caret.h) * k) };
  if (x->caret_known && EqualRect(&r, &x->caret)) return;
  x->caret = r; x->caret_known = true;
  ime_place(x);
}

static LRESULT CALLBACK proc(HWND h, UINT msg, WPARAM wp, LPARAM lp) {
  wwin *x = (wwin *)GetWindowLongPtrW(h, GWLP_USERDATA);
  if (!x) {
    if (msg == WM_NCCREATE) { x = ((CREATESTRUCTW *)lp)->lpCreateParams; SetWindowLongPtrW(h, GWLP_USERDATA, (LONG_PTR)x); x->hwnd = h; }
    return DefWindowProcW(h, msg, wp, lp);
  }
  switch (msg) {
    case WM_NCCALCSIZE:
      if (wp && x->own_frame) {
        /* the whole window is client area; maximized, it stays inside the monitor */
        if (IsZoomed(h)) {
          NCCALCSIZE_PARAMS *p = (NCCALCSIZE_PARAMS *)lp;
          int f = GetSystemMetrics(SM_CXFRAME) + GetSystemMetrics(SM_CXPADDEDBORDER);
          p->rgrc[0].left += f; p->rgrc[0].top += f; p->rgrc[0].right -= f; p->rgrc[0].bottom -= f;
        }
        return 0;
      }
      break;
    case WM_NCHITTEST:
      if (x->own_frame && !IsZoomed(h)) {
        POINT pt = { GET_X_LPARAM(lp), GET_Y_LPARAM(lp) };
        RECT r;
        ScreenToClient(h, &pt);
        GetClientRect(h, &r);
        int b = (int)(6 * x->scale);
        bool L = pt.x < b, R = pt.x >= r.right - b, T = pt.y < b, B = pt.y >= r.bottom - b;
        if (T) return L ? HTTOPLEFT : R ? HTTOPRIGHT : HTTOP;
        if (B) return L ? HTBOTTOMLEFT : R ? HTBOTTOMRIGHT : HTBOTTOM;
        if (L) return HTLEFT;
        if (R) return HTRIGHT;
        return HTCLIENT;
      }
      break;
    case WM_GETMINMAXINFO: {
      MINMAXINFO *m = (MINMAXINFO *)lp;
      m->ptMinTrackSize.x = x->minw; m->ptMinTrackSize.y = x->minh;
      return 0;
    }
    case WM_SIZE: sync_size(x); rk__window_frame(x->w, w_now()); return 0;
    case WM_ACTIVATE: rk__window_set_active(x->w, LOWORD(wp) != WA_INACTIVE); break;
    case WM_DPICHANGED: {
      x->scale = HIWORD(wp) / 96.0f;
      RECT *r = (RECT *)lp;
      SetWindowPos(h, NULL, r->left, r->top, r->right - r->left, r->bottom - r->top, SWP_NOZORDER | SWP_NOACTIVATE);
      sync_size(x);
      return 0;
    }
    case WM_ERASEBKGND: return 1;
    case WM_PAINT: {
      PAINTSTRUCT ps;
      HDC dc = BeginPaint(h, &ps);
      blit(x, dc);
      EndPaint(h, &ps);
      rk__window_invalidate(x->w);
      return 0;
    }
    case WM_CLOSE: rk__window_close_request(x->w); return 0;
    case WM_SETTINGCHANGE: case WM_THEMECHANGED: rk__app_settings_changed(); break;
    case WM_MOUSEMOVE: send(x, RK_EVENT_POINTER_MOVE, lp, 0); return 0;
    case WM_LBUTTONDOWN: SetCapture(h); send(x, RK_EVENT_POINTER_DOWN, lp, 0); return 0;
    case WM_LBUTTONUP: ReleaseCapture(); send(x, RK_EVENT_POINTER_UP, lp, 0); return 0;
    case WM_RBUTTONDOWN: send(x, RK_EVENT_POINTER_DOWN, lp, 1); return 0;
    case WM_RBUTTONUP: send(x, RK_EVENT_POINTER_UP, lp, 1); return 0;
    case WM_MBUTTONDOWN: send(x, RK_EVENT_POINTER_DOWN, lp, 2); return 0;
    case WM_MBUTTONUP: send(x, RK_EVENT_POINTER_UP, lp, 2); return 0;
    case WM_XBUTTONDOWN: {
      rk_event e;
      memset(&e, 0, sizeof e);
      e.size = sizeof e; e.type = RK_EVENT_KEY_DOWN; e.time = w_now(); e.key = RK_KEY_BACK;
      if (GET_XBUTTON_WPARAM(wp) == XBUTTON1) rk__window_event(x->w, &e);
      return TRUE;
    }
    case WM_MOUSEWHEEL: case WM_MOUSEHWHEEL: {
      POINT pt = { GET_X_LPARAM(lp), GET_Y_LPARAM(lp) };
      ScreenToClient(h, &pt);
      rk_event e;
      memset(&e, 0, sizeof e);
      e.size = sizeof e; e.type = RK_EVENT_WHEEL; e.time = w_now(); e.mods = mods_now();
      e.position = (rk_point){ pt.x / x->scale, pt.y / x->scale };
      float d = GET_WHEEL_DELTA_WPARAM(wp) / (float)WHEEL_DELTA * 48;
      if (msg == WM_MOUSEWHEEL) e.wheel_y = -d; else e.wheel_x = d;
      if ((e.mods & RK_MOD_SHIFT) && msg == WM_MOUSEWHEEL) { e.wheel_x = e.wheel_y; e.wheel_y = 0; }
      rk__window_event(x->w, &e);
      return 0;
    }
    case WM_KEYDOWN: case WM_SYSKEYDOWN: case WM_KEYUP: case WM_SYSKEYUP: {
      bool down = msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN;
      if (msg == WM_SYSKEYDOWN && wp == VK_F4) break;          /* Alt+F4 closes, as always */
      uint32_t k = key_of(wp);
      if (k) {
        rk_event e;
        memset(&e, 0, sizeof e);
        e.size = sizeof e; e.type = down ? RK_EVENT_KEY_DOWN : RK_EVENT_KEY_UP; e.time = w_now(); e.key = k; e.mods = mods_now();
        rk__window_event(x->w, &e);
      }
      if (msg == WM_SYSKEYDOWN || msg == WM_SYSKEYUP) return 0;   /* no menu mode on Alt or F10 */
      break;
    }
    case WM_SETCURSOR: if (LOWORD(lp) == HTCLIENT) { SetCursor(cursor_of(x->cursor)); return TRUE; } break;
    case WM_IME_SETCONTEXT: lp &= ~(LPARAM)ISC_SHOWUICOMPOSITIONWINDOW; break;   /* the field shows the composition */
    case WM_IME_STARTCOMPOSITION: ime_place(x); return 0;
    case WM_IME_COMPOSITION: {
      if (!pImmGetContext) break;
      HIMC imc = pImmGetContext(h);
      if (!imc) break;
      if (lp & GCS_RESULTSTR) {                                /* committed: typed, as one piece */
        char *u = ime_string(imc, GCS_RESULTSTR);
        ime_send(x, RK_EVENT_COMPOSE, "");
        if (u && *u) ime_send(x, RK_EVENT_TEXT, u);
        free(u);
      }
      if (lp & GCS_COMPSTR) { char *u = ime_string(imc, GCS_COMPSTR); ime_send(x, RK_EVENT_COMPOSE, u ? u : ""); free(u); }
      pImmReleaseContext(h, imc);
      return 0;                                                /* no WM_IME_CHAR: the text has been typed */
    }
    case WM_IME_ENDCOMPOSITION: ime_send(x, RK_EVENT_COMPOSE, ""); return 0;
    case WM_CHAR: {
      static wchar_t high;
      wchar_t c = (wchar_t)wp;
      if (c >= 0xD800 && c < 0xDC00) { high = c; return 0; }
      wchar_t s[3] = { c, 0, 0 };
      if (c >= 0xDC00 && c < 0xE000 && high) { s[0] = high; s[1] = c; high = 0; }
      if (s[0] < 0x20 || s[0] == 0x7f) return 0;
      uint32_t m = mods_now();
      if ((m & RK_MOD_CTRL) && !(m & RK_MOD_ALT)) return 0;     /* Ctrl shortcuts are keys, not text; AltGr is text */
      char u[16];
      int n = WideCharToMultiByte(CP_UTF8, 0, s, -1, u, (int)sizeof u, NULL, NULL);
      if (n <= 0) return 0;
      rk_event e;
      memset(&e, 0, sizeof e);
      e.size = sizeof e; e.type = RK_EVENT_TEXT; e.time = w_now(); e.text = u; e.mods = m;
      rk__window_event(x->w, &e);
      return 0;
    }
    default: break;
  }
  return DefWindowProcW(h, msg, wp, lp);
}

static bool w_init(const rk_app_desc *d) {
  (void)d;
  inst = GetModuleHandleW(NULL);
  main_thread = GetCurrentThreadId();
  QueryPerformanceFrequency(&freq); QueryPerformanceCounter(&t0);
  HMODULE user = GetModuleHandleW(L"user32.dll");
  typedef BOOL(WINAPI *SetDpiCtx_t)(HANDLE);
  SetDpiCtx_t setctx = user ? (SetDpiCtx_t)(void (*)(void))GetProcAddress(user, "SetProcessDpiAwarenessContext") : NULL;
  if (setctx) setctx((HANDLE)-4);                              /* per monitor, version 2 */
  else { typedef BOOL(WINAPI *SetAware_t)(void); SetAware_t aware = user ? (SetAware_t)(void (*)(void))GetProcAddress(user, "SetProcessDPIAware") : NULL; if (aware) aware(); }
  pGetDpiForWindow = user ? (GetDpiForWindow_t)(void (*)(void))GetProcAddress(user, "GetDpiForWindow") : NULL;
  HMODULE imm = LoadLibraryW(L"imm32.dll");
  if (imm) {
    pImmGetContext = (ImmGetContext_t)(void (*)(void))GetProcAddress(imm, "ImmGetContext");
    pImmReleaseContext = (ImmReleaseContext_t)(void (*)(void))GetProcAddress(imm, "ImmReleaseContext");
    pImmGetCompositionStringW = (ImmGetCompositionStringW_t)(void (*)(void))GetProcAddress(imm, "ImmGetCompositionStringW");
    pImmSetCompositionWindow = (ImmSetCompositionWindow_t)(void (*)(void))GetProcAddress(imm, "ImmSetCompositionWindow");
    pImmSetCandidateWindow = (ImmSetCandidateWindow_t)(void (*)(void))GetProcAddress(imm, "ImmSetCandidateWindow");
    pImmNotifyIME = (ImmNotifyIME_t)(void (*)(void))GetProcAddress(imm, "ImmNotifyIME");
    if (!pImmReleaseContext || !pImmGetCompositionStringW || !pImmSetCompositionWindow || !pImmSetCandidateWindow || !pImmNotifyIME) pImmGetContext = NULL;
  }
  HMODULE dwm = LoadLibraryW(L"dwmapi.dll");
  if (dwm) {
    pDwmSetWindowAttribute = (DwmSetWindowAttribute_t)(void (*)(void))GetProcAddress(dwm, "DwmSetWindowAttribute");
    pDwmExtendFrame = (DwmExtendFrame_t)(void (*)(void))GetProcAddress(dwm, "DwmExtendFrameIntoClientArea");
  }
  WNDCLASSEXW wc;
  memset(&wc, 0, sizeof wc);
  wc.cbSize = sizeof wc; wc.style = CS_HREDRAW | CS_VREDRAW; wc.lpfnWndProc = proc; wc.hInstance = inst;
  wc.hCursor = LoadCursor(NULL, IDC_ARROW); wc.lpszClassName = CLASS;
  wc.hIcon = LoadIcon(inst, MAKEINTRESOURCE(1));
  return RegisterClassExW(&wc) != 0 || GetLastError() == ERROR_CLASS_ALREADY_EXISTS;
}

static void note_remove(void);
static void w_shutdown(void) { note_remove(); UnregisterClassW(CLASS, inst); }

static void dark_frame(wwin *x) {
  BOOL dark = rk__dark();
  if (pDwmSetWindowAttribute) pDwmSetWindowAttribute(x->hwnd, 20 /* DWMWA_USE_IMMERSIVE_DARK_MODE */, &dark, sizeof dark);
}

/* Files dragged in: an IDropTarget for each window, written out in C, through ole32 and shell32 looked up at run
   time. Each enter and move asks the window whether a view under the pointer takes the files (a copy) or not; the
   drop hands it their paths. */
typedef HRESULT(WINAPI *OleInitialize_t)(LPVOID);
typedef HRESULT(WINAPI *RegisterDragDrop_t)(HWND, LPDROPTARGET);
typedef HRESULT(WINAPI *RevokeDragDrop_t)(HWND);
typedef void(WINAPI *ReleaseStgMedium_t)(LPSTGMEDIUM);
typedef UINT(WINAPI *DragQueryFileW_t)(HDROP, UINT, LPWSTR, UINT);
static RegisterDragDrop_t pRegisterDragDrop;
static RevokeDragDrop_t pRevokeDragDrop;
static ReleaseStgMedium_t pReleaseStgMedium;
static DragQueryFileW_t pDragQueryFileW;
static bool ole_tried;
static const GUID iid_unknown = { 0x00000000, 0x0000, 0x0000, { 0xC0, 0, 0, 0, 0, 0, 0, 0x46 } };
static const GUID iid_drop_target = { 0x00000122, 0x0000, 0x0000, { 0xC0, 0, 0, 0, 0, 0, 0, 0x46 } };

typedef struct drop_target { IDropTarget iface; LONG refs; wwin *x; bool files, taken; } drop_target;

static bool has_files(IDataObject *data) {
  FORMATETC f = { CF_HDROP, NULL, DVASPECT_CONTENT, -1, TYMED_HGLOBAL };
  return data && data->lpVtbl->QueryGetData(data, &f) == S_OK;
}

static bool dt_ask(drop_target *t, rk_event_type type, POINTL pt, const char *const *files, int n) {
  POINT p = { pt.x, pt.y };
  ScreenToClient(t->x->hwnd, &p);
  rk_event e;
  memset(&e, 0, sizeof e);
  e.size = sizeof e; e.type = type; e.time = rk_app_now();
  e.position = (rk_point){ p.x / t->x->scale, p.y / t->x->scale };
  e.files = files; e.nfiles = n;
  bool r = rk__window_drag(t->x->w, &e);
  rk__app_request_frame();
  return r;
}

static HRESULT STDMETHODCALLTYPE dt_query(IDropTarget *self, REFIID riid, void **out) {
  if (!memcmp(riid, &iid_unknown, sizeof(GUID)) || !memcmp(riid, &iid_drop_target, sizeof(GUID))) { *out = self; self->lpVtbl->AddRef(self); return S_OK; }
  *out = NULL;
  return E_NOINTERFACE;
}
static ULONG STDMETHODCALLTYPE dt_addref(IDropTarget *self) { return (ULONG)InterlockedIncrement(&((drop_target *)self)->refs); }
static ULONG STDMETHODCALLTYPE dt_release(IDropTarget *self) {
  drop_target *t = (drop_target *)self;
  LONG n = InterlockedDecrement(&t->refs);
  if (!n) free(t);
  return (ULONG)n;
}
static HRESULT STDMETHODCALLTYPE dt_enter(IDropTarget *self, IDataObject *data, DWORD keys, POINTL pt, DWORD *effect) {
  (void)keys;
  drop_target *t = (drop_target *)self;
  t->files = has_files(data);
  t->taken = t->files && t->x && dt_ask(t, RK_EVENT_DRAG_ENTER, pt, NULL, 0);
  *effect = t->taken ? DROPEFFECT_COPY : DROPEFFECT_NONE;
  return S_OK;
}
static HRESULT STDMETHODCALLTYPE dt_over(IDropTarget *self, DWORD keys, POINTL pt, DWORD *effect) {
  (void)keys;
  drop_target *t = (drop_target *)self;
  t->taken = t->files && t->x && dt_ask(t, RK_EVENT_DRAG_MOVE, pt, NULL, 0);
  *effect = t->taken ? DROPEFFECT_COPY : DROPEFFECT_NONE;
  return S_OK;
}
static HRESULT STDMETHODCALLTYPE dt_leave(IDropTarget *self) {
  drop_target *t = (drop_target *)self;
  POINTL pt = { 0, 0 };
  if (t->x) dt_ask(t, RK_EVENT_DRAG_LEAVE, pt, NULL, 0);
  t->taken = false;
  return S_OK;
}
static HRESULT STDMETHODCALLTYPE dt_drop(IDropTarget *self, IDataObject *data, DWORD keys, POINTL pt, DWORD *effect) {
  (void)keys;
  drop_target *t = (drop_target *)self;
  *effect = DROPEFFECT_NONE;
  if (!t->x || !t->files || !t->taken || !pDragQueryFileW || !pReleaseStgMedium) { if (t->x) dt_ask(t, RK_EVENT_DRAG_LEAVE, pt, NULL, 0); return S_OK; }
  FORMATETC f = { CF_HDROP, NULL, DVASPECT_CONTENT, -1, TYMED_HGLOBAL };
  STGMEDIUM m;
  if (data->lpVtbl->GetData(data, &f, &m) != S_OK) { dt_ask(t, RK_EVENT_DRAG_LEAVE, pt, NULL, 0); return S_OK; }
  HDROP h = (HDROP)GlobalLock(m.hGlobal);
  UINT n = h ? pDragQueryFileW(h, 0xFFFFFFFF, NULL, 0) : 0;
  char **paths = n ? rk__alloc(n * sizeof *paths) : NULL;
  for (UINT i = 0; i < n; i++) {
    UINT len = pDragQueryFileW(h, i, NULL, 0);
    wchar_t *ws = rk__alloc((len + 1) * sizeof *ws);
    pDragQueryFileW(h, i, ws, len + 1);
    int k = WideCharToMultiByte(CP_UTF8, 0, ws, -1, NULL, 0, NULL, NULL);
    paths[i] = rk__alloc(k > 0 ? (size_t)k : 1);
    if (k > 0) WideCharToMultiByte(CP_UTF8, 0, ws, -1, paths[i], k, NULL, NULL);
    free(ws);
  }
  if (h) GlobalUnlock(m.hGlobal);
  pReleaseStgMedium(&m);
  bool took = n && dt_ask(t, RK_EVENT_DROP, pt, (const char *const *)paths, (int)n);
  if (!n) dt_ask(t, RK_EVENT_DRAG_LEAVE, pt, NULL, 0);
  rk__free_paths(paths, (int)n);
  *effect = took ? DROPEFFECT_COPY : DROPEFFECT_NONE;
  t->taken = false;
  return S_OK;
}
static IDropTargetVtbl dt_vtbl = { dt_query, dt_addref, dt_release, dt_enter, dt_over, dt_leave, dt_drop };

static void drop_attach(wwin *x) {
  if (!ole_tried) {
    ole_tried = true;
    HMODULE ole = LoadLibraryW(L"ole32.dll"), shell = LoadLibraryW(L"shell32.dll");
    OleInitialize_t init = ole ? (OleInitialize_t)(void (*)(void))GetProcAddress(ole, "OleInitialize") : NULL;
    if (init && SUCCEEDED(init(NULL))) {
      pRegisterDragDrop = (RegisterDragDrop_t)(void (*)(void))GetProcAddress(ole, "RegisterDragDrop");
      pRevokeDragDrop = (RevokeDragDrop_t)(void (*)(void))GetProcAddress(ole, "RevokeDragDrop");
      pReleaseStgMedium = (ReleaseStgMedium_t)(void (*)(void))GetProcAddress(ole, "ReleaseStgMedium");
    }
    pDragQueryFileW = shell ? (DragQueryFileW_t)(void (*)(void))GetProcAddress(shell, "DragQueryFileW") : NULL;
  }
  if (!pRegisterDragDrop || !pRevokeDragDrop) return;
  drop_target *t = rk__alloc(sizeof *t);
  t->iface.lpVtbl = &dt_vtbl; t->refs = 1; t->x = x;
  if (pRegisterDragDrop(x->hwnd, &t->iface) == S_OK) x->drop = t; else free(t);
}

static void drop_detach(wwin *x) {
  if (!x->drop) return;
  pRevokeDragDrop(x->hwnd);
  x->drop->x = NULL;                                           /* OLE may still hold it a moment */
  x->drop->iface.lpVtbl->Release(&x->drop->iface);
  x->drop = NULL;
}

/* Notifications: an icon in the notification area that shows a balloon, which Windows 10 and later turn into a toast.
   The icon stays while the app runs, so each balloon has it to come from; it goes at shutdown. Its owner is a
   message-only window, as a notification needs no window of the app's to be open. shell32 is looked up at run time. */
#ifndef NIIF_RESPECT_QUIET_TIME
#define NIIF_RESPECT_QUIET_TIME 0x80
#endif
typedef BOOL(WINAPI *Shell_NotifyIconW_t)(DWORD, PNOTIFYICONDATAW);
static Shell_NotifyIconW_t pShell_NotifyIconW;
static HWND note_owner;
static bool note_shown;

static void note_remove(void) {
  if (!note_shown) return;
  NOTIFYICONDATAW d;
  memset(&d, 0, sizeof d);
  d.cbSize = sizeof d; d.hWnd = note_owner; d.uID = 1;
  pShell_NotifyIconW(NIM_DELETE, &d);
  note_shown = false;
  DestroyWindow(note_owner); note_owner = NULL;
}

static void wide_into(wchar_t *dst, int cap, const char *utf8) {
  if (!MultiByteToWideChar(CP_UTF8, 0, utf8, -1, dst, cap)) dst[0] = 0;   /* too long for the field: nothing */
  dst[cap - 1] = 0;
}

static bool w_notify(const rk_app_desc *app, const char *title, const char *body) {
  static bool tried;
  if (!tried) { tried = true; HMODULE shell = LoadLibraryW(L"shell32.dll"); pShell_NotifyIconW = shell ? (Shell_NotifyIconW_t)(void (*)(void))GetProcAddress(shell, "Shell_NotifyIconW") : NULL; }
  if (!pShell_NotifyIconW) return false;
  if (!note_owner) note_owner = CreateWindowExW(0, L"STATIC", L"", 0, 0, 0, 0, 0, HWND_MESSAGE, NULL, inst, NULL);   /* not ours: proc wants a window */
  if (!note_owner) return false;
  NOTIFYICONDATAW d;
  memset(&d, 0, sizeof d);
  d.cbSize = sizeof d; d.hWnd = note_owner; d.uID = 1;
  d.uFlags = NIF_INFO | NIF_ICON | NIF_TIP;
  d.hIcon = LoadIcon(inst, MAKEINTRESOURCE(1));
  if (!d.hIcon) d.hIcon = LoadIcon(NULL, IDI_APPLICATION);
  wide_into(d.szTip, (int)(sizeof d.szTip / sizeof *d.szTip), app->name ? app->name : "");
  wide_into(d.szInfoTitle, (int)(sizeof d.szInfoTitle / sizeof *d.szInfoTitle), title);
  wide_into(d.szInfo, (int)(sizeof d.szInfo / sizeof *d.szInfo), *body ? body : " ");   /* empty text hides a balloon */
  d.dwInfoFlags = NIIF_INFO | NIIF_RESPECT_QUIET_TIME;
  if (!note_shown) {
    if (!pShell_NotifyIconW(NIM_ADD, &d)) return false;
    note_shown = true;
    d.uVersion = NOTIFYICON_VERSION_4;
    pShell_NotifyIconW(NIM_SETVERSION, &d);
    return true;
  }
  return pShell_NotifyIconW(NIM_MODIFY, &d) != FALSE;
}

/* The file chooser: the system's open dialog (comdlg32, looked up at run time), over the window. It is modal, as it
   is for every Windows app; the answer still comes through the loop, a moment after it closes. */
typedef BOOL(WINAPI *GetOpenFileNameW_t)(LPOPENFILENAMEW);
typedef struct chosen_files { void (*done)(void *, const char *const *, int); void *ctx; char **files; int n; } chosen_files;
static void chooser_answer(void *user) {
  chosen_files *c = user;
  c->done(c->ctx, (const char *const *)c->files, c->n);
  rk__free_paths(c->files, c->n);
  free(c);
}
static char *utf8_of(const wchar_t *ws) {
  int k = WideCharToMultiByte(CP_UTF8, 0, ws, -1, NULL, 0, NULL, NULL);
  char *u = rk__alloc(k > 0 ? (size_t)k : 1);
  if (k > 0) WideCharToMultiByte(CP_UTF8, 0, ws, -1, u, k, NULL, NULL);
  return u;
}
static bool w_choose(void *n, const char *accept, bool multiple, void (*done)(void *, const char *const *, int), void *ctx) {
  static GetOpenFileNameW_t open_dialog;
  static bool tried;
  if (!tried) { tried = true; HMODULE dlg = LoadLibraryW(L"comdlg32.dll"); open_dialog = dlg ? (GetOpenFileNameW_t)(void (*)(void))GetProcAddress(dlg, "GetOpenFileNameW") : NULL; }
  if (!open_dialog) return false;
  wwin *x = n;
  /* the filter: "Accepted files\0*.png;*.jpg\0All files\0*.*\0\0" */
  char **globs = NULL;
  int ng = rk__accept_globs(accept, &globs);
  size_t len = 64;
  for (int i = 0; i < ng; i++) len += strlen(globs[i]) + 1;
  wchar_t *filter = rk__alloc(len * sizeof *filter), *f = filter;
  if (ng) {
    const wchar_t *name = L"Accepted files";
    wcscpy(f, name); f += wcslen(name) + 1;
    for (int i = 0; i < ng; i++) {
      for (const char *g = globs[i]; *g; g++) *f++ = (wchar_t)(unsigned char)*g;
      *f++ = i + 1 < ng ? L';' : 0;
    }
  }
  const wchar_t *all = L"All files\0*.*\0";
  memcpy(f, all, 15 * sizeof *f);                           /* "All files", "*.*" and the list's second 0 */
  rk__free_paths(globs, ng);
  DWORD cap = 32768;
  wchar_t *buf = rk__alloc(cap * sizeof *buf);
  OPENFILENAMEW o;
  memset(&o, 0, sizeof o);
  o.lStructSize = sizeof o; o.hwndOwner = x ? x->hwnd : NULL; o.lpstrFilter = filter; o.lpstrFile = buf; o.nMaxFile = cap;
  o.Flags = OFN_EXPLORER | OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR | (multiple ? OFN_ALLOWMULTISELECT : 0);
  chosen_files *c = rk__alloc(sizeof *c);
  c->done = done; c->ctx = ctx;
  if (open_dialog(&o)) {
    /* one file: its path; several: the folder, then each name, each ended by a 0, the list by two */
    const wchar_t *first = buf, *next = buf + wcslen(buf) + 1;
    if (!multiple || !*next) { c->files = rk__alloc(sizeof *c->files); c->files[0] = utf8_of(first); c->n = 1; }
    else for (; *next; next += wcslen(next) + 1) {
      size_t l = wcslen(first) + wcslen(next) + 2;
      wchar_t *full = rk__alloc(l * sizeof *full);
      wcscpy(full, first); wcscat(full, L"\\"); wcscat(full, next);
      c->files = realloc(c->files, (size_t)(c->n + 1) * sizeof *c->files);
      c->files[c->n++] = utf8_of(full);
      free(full);
    }
  }
  free(filter); free(buf);
  rk_app_after(0, chooser_answer, c);
  return true;
}

static void *w_open(rk_window *w, const rk_window_desc *d) {
  wwin *x = rk__alloc(sizeof *x);
  x->w = w; x->own_frame = !d->system_frame;
  float s = dpi_of(NULL);
  x->scale = s;
  RECT r = { 0, 0, (LONG)(d->width * s), (LONG)(d->height * s) };
  DWORD style = WS_OVERLAPPEDWINDOW;
  if (!x->own_frame) AdjustWindowRectEx(&r, style, FALSE, 0);
  x->minw = (int)(d->min_width * s); x->minh = (int)(d->min_height * s);
  wchar_t *title = wide(d->title);
  HWND h = CreateWindowExW(0, CLASS, title, style, CW_USEDEFAULT, CW_USEDEFAULT, r.right - r.left, r.bottom - r.top, NULL, NULL, inst, x);
  free(title);
  if (!h) { free(x); return NULL; }
  x->scale = dpi_of(h);
  if (x->own_frame && pDwmExtendFrame) { margins_t m = { 0, 0, 1, 0 }; pDwmExtendFrame(h, &m); }   /* keeps the shadow */
  dark_frame(x);
  SetWindowPos(h, NULL, 0, 0, 0, 0, SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER);
  sync_size(x);
  drop_attach(x);
  return x;
}

static void w_close(void *n) { wwin *x = n; if (x) { drop_detach(x); SetWindowLongPtrW(x->hwnd, GWLP_USERDATA, 0); DestroyWindow(x->hwnd); free(x); } }
static void w_show(void *n) { wwin *x = n; if (x) { ShowWindow(x->hwnd, SW_SHOW); UpdateWindow(x->hwnd); } }
static void w_title(void *n, const char *t) { wwin *x = n; if (x) { wchar_t *s = wide(t); SetWindowTextW(x->hwnd, s); free(s); } }
static void w_present(void *n, const rk_bitmap *fb, const rk_irect *changed, int nchanged) {
  wwin *x = n;
  if (!x) return;
  x->last = fb;
  HDC dc = GetDC(x->hwnd);
  for (int i = 0; i < nchanged; i++) blit_part(x, dc, changed[i]);
  ReleaseDC(x->hwnd, dc);
}
static void w_move(void *n) { wwin *x = n; if (x) { ReleaseCapture(); SendMessageW(x->hwnd, WM_NCLBUTTONDOWN, HTCAPTION, 0); } }
static void w_minimize(void *n) { wwin *x = n; if (x) ShowWindow(x->hwnd, SW_MINIMIZE); }
static void w_zoom(void *n) { wwin *x = n; if (x) ShowWindow(x->hwnd, IsZoomed(x->hwnd) ? SW_RESTORE : SW_MAXIMIZE); }
static bool w_maximized(void *n) { wwin *x = n; return x && IsZoomed(x->hwnd); }

static bool w_wait(double ms) {
  MSG m;
  if (!PeekMessageW(&m, NULL, 0, 0, PM_NOREMOVE))
    MsgWaitForMultipleObjectsEx(0, NULL, ms < 0 ? INFINITE : (DWORD)ceil(ms), QS_ALLINPUT, MWMO_INPUTAVAILABLE);
  while (PeekMessageW(&m, NULL, 0, 0, PM_REMOVE)) { TranslateMessage(&m); DispatchMessageW(&m); }
  return true;
}

static void w_wake(void) { PostThreadMessageW(main_thread, WM_NULL, 0, 0); }

static void w_settings(bool *dark, bool *reduced, bool *compact) {
  DWORD v = 1, size = sizeof v;
  *dark = RegGetValueW(HKEY_CURRENT_USER, L"Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize", L"AppsUseLightTheme",
                       RRF_RT_REG_DWORD, NULL, &v, &size) == ERROR_SUCCESS && v == 0;
  BOOL anim = TRUE;
  *reduced = SystemParametersInfoW(0x1042 /* SPI_GETCLIENTAREAANIMATION */, 0, &anim, 0) && !anim;
  *compact = true;                                             /* a fine pointer: compact, as the web's media query */
}

/* The clipboard: UTF-16 text, as Windows keeps it. */
static void w_clip_set(const char *utf8) {
  wchar_t *s = wide(utf8);
  size_t bytes = (wcslen(s) + 1) * sizeof(wchar_t);
  HGLOBAL h = GlobalAlloc(GMEM_MOVEABLE, bytes);
  if (h && OpenClipboard(NULL)) {
    memcpy(GlobalLock(h), s, bytes);
    GlobalUnlock(h);
    EmptyClipboard();
    if (SetClipboardData(CF_UNICODETEXT, h)) h = NULL;           /* the system owns it now */
    CloseClipboard();
  }
  if (h) GlobalFree(h);
  free(s);
}

static char *w_clip_get(void) {
  if (!OpenClipboard(NULL)) return NULL;
  char *out = NULL;
  HANDLE h = GetClipboardData(CF_UNICODETEXT);
  const wchar_t *s = h ? GlobalLock(h) : NULL;
  if (s) {
    int n = WideCharToMultiByte(CP_UTF8, 0, s, -1, NULL, 0, NULL, NULL);
    if (n > 0) { out = rk__alloc((size_t)n); WideCharToMultiByte(CP_UTF8, 0, s, -1, out, n, NULL, NULL); }
    GlobalUnlock(h);
  }
  CloseClipboard();
  return out;
}

/* The rate of the monitor that holds most of the window; 0 and 1 mean the hardware's default, which says nothing. */
static double w_refresh(void *n) {
  wwin *x = n;
  MONITORINFOEXW mi;
  memset(&mi, 0, sizeof mi);
  mi.cbSize = sizeof mi;
  if (!x || !GetMonitorInfoW(MonitorFromWindow(x->hwnd, MONITOR_DEFAULTTONEAREST), (MONITORINFO *)&mi)) return 0;
  DEVMODEW dm;
  memset(&dm, 0, sizeof dm);
  dm.dmSize = sizeof dm;
  return EnumDisplaySettingsW(mi.szDevice, ENUM_CURRENT_SETTINGS, &dm) && dm.dmDisplayFrequency > 1 ? (double)dm.dmDisplayFrequency : 0;
}

static void w_resize(void *n, float w, float h) {
  wwin *x = n;
  if (!x || IsZoomed(x->hwnd)) return;
  RECT r = { 0, 0, (LONG)lroundf(w * x->scale), (LONG)lroundf(h * x->scale) };
  if (!x->own_frame) AdjustWindowRectEx(&r, WS_OVERLAPPEDWINDOW, FALSE, 0);
  SetWindowPos(x->hwnd, NULL, 0, 0, r.right - r.left, r.bottom - r.top, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE);
}

const rk_platform rk__platform_native = {
  "win32", w_init, w_shutdown, w_open, w_close, w_show, w_title, w_present, w_move, w_minimize, w_zoom,
  w_wait, w_wake, w_now, w_settings, w_resize, NULL, w_refresh, NULL, w_clip_set, w_clip_get, w_text_input, w_cursor, w_choose, w_notify,
  w_maximized
};
