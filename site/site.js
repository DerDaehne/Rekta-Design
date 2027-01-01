/* Rekta Design, the showcase. Every part of the page is a live example of the system on rekta.js (window.Rekta);
   this file only feeds it data and wires the examples together. The data is the system itself where it can be: its
   tokens, its components, and what this page measures about itself. */
(() => {
  'use strict';
  const { prefs, tokens: tok } = Rekta, tx = window.siteText;
  const root = document.documentElement;
  // The whole example place, or one topic of it on a page of the reference (data-topic): the examples that page does not
  // show are wired all the same, outside the document (site-rest.js), so none of them needs to know where it stands.
  const TOPIC = root.dataset.topic || null, ROOT = document.currentScript.src.replace(/[^/]*$/, ''), PAGES = ROOT + (root.lang === 'de' ? 'de/' : '');
  const rest = document.createElement('template');
  rest.innerHTML = (TOPIC && window.siteRest) || '';
  const $ = (s, el = document) => el.querySelector(s) || (el === document ? rest.content.querySelector(s) : null);
  const $$ = (s, el = document) => { const all = [...el.querySelectorAll(s)]; return all.length || el !== document ? all : [...rest.content.querySelectorAll(s)]; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const store = {
    get: (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } },
    set: (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* per visit only */ } },
  };
  const TOKENS = JSON.parse($('#tokens-data').textContent);
  const WORD = { info: tx`active`, warning: tx`waiting`, error: tx`failed`, success: tx`done` }, IDLE = tx`idle`;
  const decimal = (v) => v.toLocaleString(root.lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), whole = (v) => v.toLocaleString(root.lang);

  const app = root.lang === 'de' ? Rekta.start({ locale: 'de', strings: RektaStrings.de }) : Rekta.start();
  const router = Rekta.places({ home: 'home', title: document.title });
  const home = Rekta.panorama($('#pan'), { pivot: $('#nav') });
  if (TOPIC) home.goTo = (id) => { if (id !== TOPIC) location.href = `${PAGES}reference/${id}/`; };
  const facets = Rekta.pivot($('#facet-strip'));
  const toasts = Rekta.toaster($('#toasts'));
  const hist = Rekta.undoStack({ toaster: toasts });

  /* ---------- start: the version and the browser, a block to copy into a bug report ---------- */
  $('#about-version').textContent = `Rekta Design ${Rekta.version}`;
  $('#about-browser').textContent = navigator.userAgent;
  for (const block of [$('#about-block'), $('#start-code'), $('#fold-code')]) Rekta.copyable(block, { toaster: toasts });

  /* ---------- the steps of a flow: the row, and each step stepping in as the next item ---------- */
  const FLOW = [[tx`origin`, tx`Where the runs come from.`], [tx`check`, tx`What the import found, before anything is written.`], [tx`release`, tx`Who may see the runs.`], [tx`finish`, tx`Everything is ready to go in.`], [tx`done`, tx`The runs are in.`]];
  const flow = Rekta.steps($('#flow-steps')), token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name);
  function paintFlow() {
    [$('#flow-title').textContent, $('#flow-text').textContent] = FLOW[flow.at];
    $('#flow-back').hidden = !flow.at; $('#flow-next').hidden = !FLOW[flow.at + 1];
  }
  function goFlow(dir) {
    if (!FLOW[flow.at + dir]) return;
    flow.go(flow.at + dir); paintFlow();
    $('#flow-title').focus({ preventScroll: true });
    const time = parseFloat(token('--rk-duration-part')) * (/\dms$/.test(token('--rk-duration-part').trim()) ? 1 : 1000) * 0.75;
    $('#flow-body').animate([{ transform: `translateX(${dir * parseFloat(token('--rk-slide-distance'))}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: time, easing: token('--rk-ease-landing') });
  }
  $('#flow-next').addEventListener('click', () => goFlow(1)); $('#flow-back').addEventListener('click', () => goFlow(-1));
  paintFlow();

  /* ---------- colour: contrast measured live, in the theme on screen ---------- */
  const probe = document.createElement('i');
  probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  $('#app').appendChild(probe);
  function rgb(name) {
    probe.style.color = `var(--rk-${name})`;
    const m = getComputedStyle(probe).color.match(/[\d.]+/g) || [0, 0, 0];
    return m.slice(0, 3).map(Number);
  }
  const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  function measure() {
    for (const b of $$('[data-ratio]')) {
      const [fg, bg] = b.dataset.ratio.split(' '), r = ratio(rgb(fg), rgb(bg));
      b.textContent = `${decimal(r)}:1`;
      if (b.dataset.min) b.closest('tr').querySelector('th').title = r >= +b.dataset.min ? tx`passes` : tx`fails`;
    }
  }

  /* ---------- the environment, read out live ---------- */
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const darkNow = () => root.dataset.theme === 'dark' || (root.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  const sideways = () => (TOPIC ? matchMedia('(min-width: 760px) and (min-height: 481px)').matches : getComputedStyle($('#pan')).display === 'flex');
  // A pref in the words of its choice in "look".
  const chosen = (name) => $(`input[name=${name}][value="${prefs.get(name)}"]`).parentElement.textContent;
  function env() {
    const h = Math.round(tok.px('--rk-control-height'));
    $('#env-density').textContent = tx`${chosen('density')} · ${h}px controls`;
    const dark = darkNow();
    $('#env-theme').textContent = `${chosen('theme')} · ${dark ? (prefs.get('ground') === 'black' ? tx`dark on black` : tx`dark`) : tx`light`}`;
    const m = prefs.get('motion');
    $('#env-motion').textContent = m === 'system' ? (reduced.matches ? tx`system · reduced` : tx`system · on`) : chosen('motion');
    $('#env-class').textContent = `${sideways() ? tx`sideways` : tx`compact`} · ${innerWidth} × ${innerHeight}`;
  }
  addEventListener('resize', env);

  /* ---------- look: theme, ground, density, motion, contrast, transparency (Rekta prefs) and the accent slot ---------- */
  const PREFS = ['theme', 'ground', 'density', 'motion', 'contrast', 'transparency', 'accent'];
  function paintPrefs() {
    for (const name of PREFS) { const r = $(`input[name=${name}][value="${prefs.get(name)}"]`); if (r) r.checked = true; }
    $('#accent-select').value = prefs.get('accent');
    $('#theme-word').textContent = chosen('theme');
    const m = prefs.get('motion');
    $('#motion-word').textContent = m === 'system' ? (reduced.matches ? tx`reduced` : tx`on`) : chosen('motion');
    $('#m-off').checked = m === 'off' || (m === 'system' && reduced.matches);
    measure(); env();
  }
  document.addEventListener('rk:prefs', paintPrefs);
  reduced.addEventListener('change', paintPrefs);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintPrefs);
  matchMedia('(prefers-contrast: more)').addEventListener('change', paintPrefs);
  // The accent is a pref too: a named accent of Rekta's, or "custom", the visitor's own, styled by site-head.js.
  for (const name of PREFS) $$(`[name=${name}]`).forEach((r) => r.addEventListener('change', () => prefs.set(name, r.value)));
  const THEMES = ['system', 'light', 'dark', 'dusk'];
  $('#ab-theme').addEventListener('click', () => prefs.set('theme', THEMES[(THEMES.indexOf(prefs.get('theme')) + 1) % THEMES.length]));
  $('#ab-motion').addEventListener('click', () => prefs.set('motion', prefs.get('motion') === 'off' ? 'system' : 'off'));
  $('#m-off').addEventListener('change', (e) => prefs.set('motion', e.target.checked ? 'off' : 'system'));

  /* ---------- the banner: lasting states, the most severe first ---------- */
  const STATES = {
    halted: { word: tx`halted`, status: 'error', alert: true, action: tx`release stop`, text: tx`Everything live has stopped: an emergency stop holds every update. Release the stop to go on.`, on: tx`Stopped everything`, off: tx`Stop released. Live data goes on.` },
    offline: { word: tx`offline`, status: 'warning', action: tx`retry now`, hideable: true, text: tx`This page lost its connection. Figures are frozen; it retries every 10 seconds.`, on: tx`Connection lost`, off: tx`Connected again. Figures are live.` },
    paused: { word: tx`paused`, status: 'warning', action: tx`resume`, text: tx`You paused the live data. Figures hold still until you resume.`, on: tx`Live data paused`, off: tx`Live data resumed.` },
    readonly: { word: tx`read-only`, since: tx`until`, until: '15:00', text: tx`Maintenance: everything stays visible; changes open again when it ends.`, on: tx`Maintenance started`, off: tx`Maintenance finished. Changes are open again.` },
  };
  const ORDER = ['halted', 'offline', 'paused', 'readonly'];
  const remedy = $('#remedy');
  let retrying = 0;
  const banner = Rekta.banner($('#banner'), {
    states: STATES, order: ORDER, appbar: $('#bar'), liveWord: $('#live'), toaster: toasts,
    onAction(name) {
      if (name === 'offline') { remedy.textContent = tx`retrying…`; remedy.setAttribute('aria-disabled', 'true'); retrying = setTimeout(() => setState('offline', false), 900); return; }
      setState(name, false, name === 'paused' ? $('#ab-pause') : null);
    },
  });
  const live = () => !(banner.is('halted') || banner.is('offline') || banner.is('paused'));
  function paintState() {
    $('#ab-pause span').textContent = banner.is('paused') ? tx`resume` : tx`pause`;
    ORDER.forEach((n) => { $(`#s-${n}`).checked = banner.is(n); });
    $('#state-now').textContent = banner.shown ? STATES[banner.shown].word : tx`none`;
    $('#data-now').textContent = live() ? tx`updating` : tx`frozen`;
  }
  function setState(name, on, from) { clearTimeout(retrying); banner.set(name, on, { from }); paintState(); }
  ORDER.forEach((n) => $(`#s-${n}`).addEventListener('change', (e) => setState(n, e.target.checked, e.target)));
  $('#banner').addEventListener('rk:bannerchange', paintState);   /* also when the person hides a state */
  $('#ab-pause').addEventListener('click', (e) => setState('paused', !banner.is('paused'), e.currentTarget));

  /* ---------- live tiles: what this page measures about itself ---------- */
  const series = { fps: [], moves: [] };
  let frames = 0, moves = 0, presses = 0, seconds = 0;
  (function count() { frames += 1; requestAnimationFrame(count); }());
  addEventListener('pointermove', () => { moves += 1; }, { passive: true });
  document.addEventListener('pointerdown', (e) => { if (e.target.closest && e.target.closest('a.rk-tile, button.rk-tile')) { presses += 1; $('#presses').textContent = presses; } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches && e.target.matches('a.rk-tile, button.rk-tile')) { presses += 1; $('#presses').textContent = presses; } });
  // A sparkline's points in its 200 x 28 box (docs/data.md): inset by half the 2px stroke, a pixel on the screen, on
  // every side; no values draw nothing, one value or a constant series lies flat along the bottom.
  function points(h, svg) {
    if (!h.length) return '';
    const k = 200 / (svg.getBoundingClientRect().width || 200), lo = Math.min(...h), span = Math.max(...h) - lo || 1;
    const at = (v, x) => `${x.toFixed(1)},${(28 - k - (v - lo) / span * (28 - 2 * k)).toFixed(1)}`;
    return h.length === 1 ? `${at(h[0], k)} ${at(h[0], 200 - k)}` : h.map((v, i) => at(v, k + i * (200 - 2 * k) / (h.length - 1))).join(' ');
  }
  function drawLive(key, value, label) {
    for (const tile of $$(`[data-live=${key}]`)) {
      $('[data-v]', tile).textContent = value;
      const svg = $('.rk-spark', tile), h = series[key];
      Rekta.sparkTo($('polyline', svg), points(h, svg));
      const trend = h.length > 1 ? (h[h.length - 1] > h[0] ? tx`rising` : h[h.length - 1] < h[0] ? tx`falling` : tx`flat`) : tx`flat`;
      svg.setAttribute('aria-label', tx`${label}: ${value}, ${trend} over the last ${h.length} seconds`);
    }
  }
  setInterval(() => {
    seconds += 1;
    $('#time-here').textContent = seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min`;
    if (live()) {
      for (const [k, v] of [['fps', frames], ['moves', moves]]) { series[k].push(v); if (series[k].length > 24) series[k].shift(); }
      drawLive('fps', frames, tx`frames a second`);
      drawLive('moves', moves, tx`pointer moves a second`);
    }
    frames = 0; moves = 0;
  }, 1000);
  // Sections seen: each section the panorama shows counts; all seen, the tile is done and holds still.
  const SECTIONS = $$('#pan > .rk-sec').map((s) => s.id), seen = new Set(['overview', ...(TOPIC ? [TOPIC, ...(store.get('rekta-site-seen') || [])] : [])]);
  if (TOPIC) store.set('rekta-site-seen', [...seen]);
  $('#seen-of').textContent = SECTIONS.length;
  $('#seen-progress').max = SECTIONS.length;
  function paintSeen() {
    const n = seen.size, tile = $('#tile-seen');
    $('#seen-n').textContent = n;
    $('#seen-progress').value = n;
    if (n >= SECTIONS.length) { tile.dataset.status = 'success'; $('.rk-tile-word', tile).textContent = WORD.success; $('#seen-msg').textContent = tx`You have seen every section. Stillness means done.`; }
    else { tile.dataset.status = 'info'; $('.rk-tile-word', tile).textContent = WORD.info; }
  }
  const seenWatch = () => {
    const c = home.current;
    if (!c || seen.has(c.id)) return;
    seen.add(c.id);
    Rekta.tileUpdate($('#tile-seen'), paintSeen, { kind: seen.size >= SECTIONS.length ? 'flip' : 'peek' });
  };
  $('#pan').addEventListener('scroll', seenWatch, { passive: true });
  addEventListener('scroll', seenWatch, { passive: true });
  $('#nav').addEventListener('click', () => setTimeout(seenWatch, 50));
  // Pin and unpin: a tile comes into the grid after the first one, the others make room; unpinned, they close up.
  const liveTiles = $('#live-tiles');
  let pins = 0;
  const paintPins = () => {
    const n = $$('[data-pinned]', liveTiles).length;
    $('#tile-unpin').setAttribute('aria-disabled', String(!n));
    $('#tile-unpin').dataset.rkTip = n ? tx`unpin the last pinned tile` : tx`nothing pinned yet`;
  };
  $('#tile-pin').addEventListener('click', () => {
    pins += 1;
    const t = document.createElement('div');
    t.className = 'rk-tile'; t.dataset.pinned = '';
    t.innerHTML = `<span class="rk-tile-word">${IDLE}</span><span class="rk-stat"><b>${pins}</b><span>${tx`pinned tile`}</span></span>`;
    Rekta.reflow(liveTiles, () => $('#tile-seen').after(t), { size: false });
    Rekta.enter(t);
    paintPins();
  });
  $('#tile-unpin').addEventListener('click', async () => {
    const t = $('[data-pinned]', liveTiles);
    if (!t) return;
    t.removeAttribute('data-pinned'); paintPins();
    const a = await Rekta.leave(t);
    Rekta.reflow(liveTiles, () => { t.remove(); if (a) a.cancel(); }, { size: false, items: () => [...liveTiles.children].filter((x) => x !== t) });
  });
  $('#token-count').textContent = TOKENS.length;
  $('#tile-presses').addEventListener('click', () => {
    $('#press-text').textContent = `${presses === 1 ? tx`You have pressed 1 tile on this page.` : tx`You have pressed ${presses} tiles on this page.`} ${tx`A button tile opens a sheet like this one; it never changes data itself.`}`;
    $('#press-sheet').showModal();
  });

  /* ---------- motion: reorder, sheet, toast, build-in ---------- */
  function flipMove(list, change) {
    const items = $$(':scope > li', list), before = new Map(items.map((li) => [li, li.getBoundingClientRect()]));
    change();
    const d = tok.ms('--rk-duration-part');
    if (!d) return;
    for (const li of items) {
      const a = before.get(li), b = li.getBoundingClientRect();
      if (a.top !== b.top) li.animate([{ transform: `translateY(${a.top - b.top}px)` }, { transform: 'none' }], { duration: d, easing: tok.value('--rk-ease-base') });
    }
  }
  $('#flip').addEventListener('change', (e) => {
    const li = e.target.closest('li'), list = $('#flip');
    flipMove(list, () => { if (e.target.checked) list.append(li); else list.prepend(li); });
  });
  // Sound (docs/sound.md): a figure built from the recipe on a press, never before.
  const SOUND = JSON.parse($('#sound-data').textContent);
  let audio = null, newestSound = 0;
  const soundsUntil = {};      // event → when its figure ends: it does not start over itself
  function playNote(at, frequency) {
    const { partials, peak, floor, attack, decay } = SOUND, envelope = audio.createGain(), end = at + decay / 1000;
    envelope.gain.setValueAtTime(floor, at);
    envelope.gain.exponentialRampToValueAtTime(peak, at + attack / 1000);
    envelope.gain.exponentialRampToValueAtTime(floor, end);
    envelope.connect(audio.destination);
    for (const [multiple, share] of partials) {
      const sine = audio.createOscillator(), part = audio.createGain();
      sine.frequency.value = frequency * multiple; part.gain.value = share;
      sine.connect(part).connect(envelope); sine.start(at); sine.stop(end);
    }
  }
  async function play(event) {
    const sound = ++newestSound;
    audio ??= new AudioContext();
    await audio.resume();
    // The output may come up late: only the newest press still sounds, never all of them at once.
    if (sound !== newestSound || audio.currentTime < soundsUntil[event]) return;
    const now = audio.currentTime + 0.02, { notes } = SOUND.figures[event];
    soundsUntil[event] = now + (notes.at(-1)[0] + SOUND.decay) / 1000;
    for (const [start, note] of notes) playNote(now + start / 1000, SOUND.base * note);
  }
  $('#sounds').addEventListener('click', (e) => {
    const event = e.target.closest('[data-sound]')?.dataset.sound;
    if (event) play(event);
  });
  // Work with progress: silent as it starts and as it ends well, a refusal if it fails.
  $('#copies').addEventListener('click', (e) => {
    const end = e.target.closest('[data-copy]')?.dataset.copy;
    if (!end) return;
    toasts.show(tx`Copying 3 photos.`, { key: 'photos' });
    setTimeout(() => {
      if (end === 'done') { toasts.show(tx`Copied 3 photos.`, { key: 'photos' }); return; }
      toasts.show(tx`3 photos were not copied: the disk is full.`, { key: 'photos', status: 'error' });
      play('refusal');
    }, 2000);
  });
  $('#m-sheet').addEventListener('click', () => $('#sheet').showModal());
  $('#people-all').addEventListener('click', () => $('#people-sheet').showModal());
  $('#m-toast').addEventListener('click', () => toasts.show(tx`Something happened, and this toast says so once.`, { key: 'motion' }));
  $('#m-replay').addEventListener('click', () => {
    const place = $('[data-rk-place=home]');
    place.removeAttribute('data-rk-arriving'); void place.offsetWidth;
    place.setAttribute('data-rk-arriving', '');
    setTimeout(() => place.removeAttribute('data-rk-arriving'), 3 * tok.ms('--rk-duration-greet') + 2 * tok.ms('--rk-duration-whole') + 50);
  });

  /* ---------- feedback ---------- */
  const EVENTS = [tx`Build 0.2.1 queued behind 2 runs`, tx`A comment arrived on the colour section`, tx`The tokens were checked: every pair passes`];
  let ev = 0;
  $('#f-event').addEventListener('click', () => { toasts.show(EVENTS[ev % EVENTS.length], { key: `event-${ev}` }); ev += 1; });
  $('#f-undo').addEventListener('click', (e) => toasts.show(tx`One thing archived`, { key: 'archive', from: e.currentTarget, undo: () => toasts.show(tx`It is back.`, { key: 'archive-back' }) }));
  $('#f-pending').addEventListener('click', (e) => Rekta.pending(e.currentTarget, wait(1500)).then(() => toasts.show(tx`Saved.`, { key: 'saved' })));

  /* ---------- lists & tables: the components, selected with a press ---------- */
  const NEXT = tx`next`;
  const COMPONENTS = [
    [tx`Tile`, tx`tiles`, 'success', '0.1'], [tx`Sparkline`, tx`tiles`, 'success', '0.1'], [tx`Tag`, tx`status`, 'success', '0.1'], [tx`Rows`, tx`content`, 'success', '0.1'],
    [tx`Button`, tx`actions`, 'success', '0.1'], [tx`Field`, tx`forms`, 'success', '0.1'], [tx`Pivot`, tx`navigation`, 'success', '0.1'], [tx`Panorama`, tx`layout`, 'success', '0.1'],
    [tx`App bar`, tx`navigation`, 'success', '0.1'], [tx`Sheet`, tx`overlays`, 'success', '0.1'], [tx`Toast`, tx`feedback`, 'success', '0.1'], [tx`Status banner`, tx`feedback`, 'success', '0.1'],
    [tx`Crumb`, tx`navigation`, 'success', '0.2'], [tx`Data states`, tx`feedback`, 'success', '0.2'], [tx`Menu`, tx`overlays`, 'success', '0.2'], [tx`Table`, tx`content`, 'success', '0.2'],
    [tx`Split`, tx`layout`, 'success', '0.2'], [tx`Palette`, tx`navigation`, 'success', '0.2'], [tx`Filters`, tx`forms`, 'success', '0.2'], [tx`Form summary`, tx`forms`, 'info', '0.2'],
    [tx`Combobox`, tx`forms`, 'success', '0.3'], [tx`Toggle switch`, tx`forms`, 'success', '0.3'], [tx`Stepper`, tx`forms`, 'success', '0.3'], [tx`Slider`, tx`forms`, 'success', '0.3'],
    [tx`Segments`, tx`forms`, 'success', '0.3'], [tx`Drop zone`, tx`forms`, 'success', '0.3'], [tx`Tooltip`, tx`overlays`, 'success', '0.3'], [tx`Context menu`, tx`overlays`, 'success', '0.3'],
    [tx`Tree`, tx`content`, 'success', '0.3'], [tx`Sortable`, tx`content`, 'success', '0.3'], [tx`Long list`, tx`content`, 'success', '0.3'], [tx`Undo history`, tx`feedback`, 'success', '0.3'],
    [tx`Live contract`, tx`feedback`, 'success', '0.3'], [tx`Chart`, tx`data`, 'success', '0.3'], [tx`Meter`, tx`data`, 'success', '0.3'], [tx`Progress dots`, tx`data`, 'success', '0.3'],
    [tx`Icons`, tx`assets`, 'success', '0.3'], [tx`Title bar`, tx`shell`, 'success', '0.3'], [tx`App shell`, tx`shell`, 'info', '0.3'],
    [tx`Share bar`, tx`data`, 'success', '0.4'], [tx`Icon button`, tx`actions`, 'success', '0.4'], [tx`Status region`, tx`layout`, 'success', '0.4'],
    [tx`Scroll state`, tx`navigation`, 'success', '0.5'],
    [tx`Toggle button`, tx`actions`, 'success', '0.6'], [tx`Side panel`, tx`overlays`, 'success', '0.6'], [tx`Notification centre`, tx`feedback`, 'success', '0.6'], [tx`Level indicator`, tx`feedback`, 'success', '0.6'],
    [tx`Launch tile`, tx`tiles`, 'success', '0.6'], [tx`Preview tile`, tx`tiles`, 'success', '0.6'], [tx`Recent stack`, tx`navigation`, 'success', '0.6'], [tx`Month`, tx`forms`, 'success', '0.6'],
    [tx`Session`, tx`shell`, 'success', '0.6'], [tx`Accent surface`, tx`layout`, 'success', '0.6'], [tx`Busy line, large`, tx`data`, 'success', '0.7'],
    [tx`Date range`, tx`forms`, 'warning', NEXT], [tx`Rich text`, tx`forms`, 'warning', NEXT], [tx`More grounds`, tx`colour`, 'warning', NEXT],
  ];
  const compHtml = COMPONENTS.map(([name, group, status, since]) => `<tr data-name="${name}" data-status-v="${status}"><td class="rk-check"></td><th scope="row">${name}</th><td data-rk-edit data-rk-tip="${tx`double-click or F2 to edit`}">${group}</td><td><span class="rk-tag" data-status="${status}">${WORD[status]}</span></td><td class="rk-num" data-sort="${since === NEXT ? 9 : since}">${since}</td></tr>`).join('');
  $('#comp-body').innerHTML = compHtml;
  const setGroup = (row, g) => { row.cells[2].textContent = g; const c = COMPONENTS.find((x) => x[0] === row.dataset.name); if (c) c[1] = g; };
  const compTable = Rekta.table($('#comp-table'), {
    appbar: $('#bar'),
    columns: { key: 'rekta-site-comp-cols' },
    edit: {
      onCommit: (row, td, value, old) => wait(500).then(() => {
        if (!value) throw new Error(tx`A component needs a group.`);
        if (value.length > 16) throw new Error(tx`Keep a group to 16 letters or fewer.`);
        const c = COMPONENTS.find((x) => x[0] === row.dataset.name); if (c) c[1] = value;
        hist.do({ label: tx`Moved ${row.dataset.name} to “${value}”`, run: () => {}, undo: () => setGroup(row, old), redo: () => setGroup(row, value) });
      }),
    },
    onShow(row) { const [n, g, s, v] = COMPONENTS.find((c) => c[0] === row.dataset.name); $('#comp-shown').textContent = tx`Shown: ${n} · ${g} · ${WORD[s]} · since ${v}`; },
    onSelect(rows, { mode }) { if (mode) $('#comp-shown').textContent = tx`${rows.length} selected · the app bar carries them`; else if (!rows.length) $('#comp-shown').textContent = tx`Nothing selected.`; },
  });
  function compFilter() {
    const q = $('#comp-q').value.trim().toLowerCase(), st = $$('#comp-status-menu [aria-checked="true"]').map((i) => i.dataset.v);
    const rows = $$('#comp-body tr'), keep = (tr) => !tr.hasAttribute('data-archived') && (!q || tr.textContent.toLowerCase().includes(q)) && (!st.length || st.includes(tr.dataset.statusV));
    const shown = rows.filter(keep).length;
    $('#comp-none').hidden = shown > 0;
    $('#comp-clear').hidden = !(q || st.length);
    const archived = $$('#comp-body tr[data-archived]').length;
    const waiting = COMPONENTS.filter((c) => c[2] === 'warning').length;
    $('#comp-facts').textContent = [tx`${COMPONENTS.length} components`, shown < COMPONENTS.length && tx`showing ${shown}`, archived && tx`${archived} archived`, tx`${waiting} waiting`].filter(Boolean).join(' · ');
    // The statuses shown stand as tags in a row: each fades in and out in place, as a control in a bar does.
    Rekta.presence($('#comp-tags'), { items: $$('#comp-tags > .rk-tag'), show: (t) => st.includes(t.dataset.v) });
    // Rows that go leave, the rest close up, rows that come back slide in (Rekta.presence).
    return Rekta.presence($('#comp-body'), { items: rows, show: keep }).then(() => compTable.refresh());
  }
  const compStatus = Rekta.menu($('#comp-status'), $('#comp-status-menu'), { summary: tx`status`, onSelect: compFilter });
  $('#comp-q').addEventListener('input', compFilter);
  const clearComp = () => { $('#comp-q').value = ''; compStatus.set(() => false); compFilter(); };
  $('#comp-clear').addEventListener('click', clearComp);
  Rekta.menu($('#comp-more'), $('#comp-menu'), {
    onSelect(item) {
      const region = $('#comp-region'), old = $('#comp-error');
      if (old) old.remove();
      Rekta.busy(region, async () => { await wait(1200); if (item.dataset.act === 'fail' || !live()) throw new Error('no'); })
        .then(() => toasts.show(tx`Components refreshed.`, { key: 'refresh' }), () => {
          const p = document.createElement('div');
          p.className = 'rk-empty'; p.id = 'comp-error'; p.dataset.status = 'error';
          p.innerHTML = `<p>${tx`Could not refresh the components: the server did not answer. What you see is from before.`}</p><p class="rk-actions"><button class="rk-btn" type="button" id="comp-retry">${tx`retry`}</button></p>`;
          region.prepend(p);
        });
    },
  });
  // Archive: rows leave the table; the history takes them back.
  function archive(rows) {
    rows = rows.filter((r) => !r.hasAttribute('data-archived'));
    if (!rows.length) return;
    hist.do({
      label: rows.length === 1 ? tx`Archived ${rows[0].dataset.name}` : tx`Archived ${rows.length} components`,
      run: () => { rows.forEach((r) => r.setAttribute('data-archived', '')); compTable.clear(); compFilter(); },
      undo: () => { rows.forEach((r) => r.removeAttribute('data-archived')); compFilter(); },
    });
  }
  $('#sel-archive').addEventListener('click', () => { if (compTable.mode) archive(compTable.selected()); else toasts.show(tx`Archive works on the components in “lists & tables”.`, { key: 'archive-where' }); });
  // Columns: a menu shows and hides them; their edges size them.
  const colMenu = Rekta.menu($('#comp-cols'), $('#comp-cols-menu'), { onSelect(item) { const i = +item.dataset.col; if (item.getAttribute('aria-checked') === 'true') compTable.show(i); else compTable.hide(i); } });
  colMenu.set((i) => !compTable.hidden().includes(+i.dataset.col));
  // A context menu on each row: the selection follows the row it opens on.
  Rekta.contextMenu($('#comp-body'), $('#comp-ctx'), {
    target: 'tr',
    onOpen(row) { if (row.getAttribute('aria-selected') !== 'true') compTable.only(row, { show: false }); },
    async onSelect(item, row) {
      const act = item.dataset.act;
      if (act === 'show') compTable.only(row);
      else if (act === 'edit') compTable.edit(row.querySelector('td[data-rk-edit]'));
      else if (act === 'copy') { let ok = true; try { await navigator.clipboard.writeText(row.dataset.name); } catch { ok = false; } toasts.show(ok ? tx`Copied “${row.dataset.name}”.` : tx`Copying needs clipboard access.`, { key: 'copy' }); }
      else if (act === 'archive') archive(compTable.mode ? compTable.selected() : [row]);
    },
  });

  // The same selection on plain rows.
  const pick = Rekta.select($('#pick-rows'), {
    appbar: $('#bar'),
    onShow(li) { $('#pick-shown').textContent = tx`Shown: ${li.dataset.name}.`; },
    onChange(items, { mode }) { if (mode) $('#pick-shown').textContent = tx`${items.length} selected`; else if (!items.length) $('#pick-shown').textContent = tx`Nothing selected.`; },
  });
  document.addEventListener('click', (e) => { if (e.target.closest('#comp-retry')) { $('#comp-error').remove(); Rekta.busy($('#comp-region'), wait(900)).then(() => toasts.show(tx`Components refreshed.`, { key: 'refresh' })); } });
  compFilter();

  /* ---------- the tokens place: a split, the current token in the address ---------- */
  const GROUPS = [...new Set(TOKENS.map((t) => t.group))];
  const GROUP_WORD = { colour: tx`colour`, type: tx`type`, space: tx`space`, radius: tx`radius`, size: tx`size`, density: tx`density`, motion: tx`motion`, timing: tx`timing`, layer: tx`layer`, window: tx`window`, breakpoint: tx`breakpoint` };
  const VARIANT_WORD = { dark: tx`dark`, compact: tx`compact` }, BASE_WORD = { dark: tx`light`, compact: tx`comfortable` };
  $('#tok-group-menu').innerHTML = GROUPS.map((g) => `<button class="rk-menu-item" role="menuitemcheckbox" aria-checked="false" type="button" data-v="${g}">${GROUP_WORD[g]}</button>`).join('');
  const isColour = (v) => /^#|^rgb|^var\(--rk-/.test(v || '');
  const short = (t) => (t.alt && t.alt !== t.value ? `${t.value} · ${t.alt}` : t.value);
  $('#tok-body').innerHTML = TOKENS.map((t) => `<tr data-name="${t.name}" data-group="${t.group}"><td class="rk-check"></td><th scope="row"><a href="#tokens/${t.name}">${t.name}</a></th><td>${GROUP_WORD[t.group]}</td><td>${short(t).replace(/</g, '&lt;')}</td></tr>`).join('');
  const tokSplit = Rekta.split($('#tokens-split'), { key: 'rekta-site-tokens-split' });
  const tokTable = Rekta.table($('#tok-table'), { appbar: $('#bar'), onShow: (row) => router.open(row.dataset.name) });
  function renderToken(name) {
    const t = TOKENS.find((x) => x.name === name);
    if (!t) { $('#token-detail').innerHTML = `<p class="rk-empty">${tx`Choose a token to see what it is for.`}</p>`; return; }
    const sw = t.group === 'colour' ? `<div class="token-swatches"><span style="background:${t.value.startsWith('var(') ? t.value : t.value}" title="${tx`light`}"></span><span style="background:${t.alt && t.alt.startsWith('var(') ? t.alt : t.alt}" title="${tx`dark`}"></span></div>` : '';
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
    $('#token-detail').innerHTML = `<div><p class="rk-kicker">${GROUP_WORD[t.group]}</p><h2 class="token-name" id="token-title" tabindex="-1">--rk-${t.name}</h2></div>${sw}`
      + `<p>${esc(t.description) || tx`A token of Rekta Design.`}</p><ul class="rk-rows">`
      + `<li>${BASE_WORD[t.altLabel] || tx`value`}<b>${esc(t.value)}</b></li>`
      + (t.alt ? `<li>${VARIANT_WORD[t.altLabel]}<b>${esc(t.alt)}</b></li>` : '')
      + `<li>${tx`path`}<code>${esc(t.path)}</code></li><li>${tx`on the web`}<code>var(--rk-${t.name})</code></li><li>${tx`native`}<code>${t.name.replace(/(^|-)(\w)/g, (m, a, c) => c.toUpperCase())}</code></li></ul>`;
  }
  function tokFilter({ write = true } = {}) {
    const q = $('#tok-q').value.trim().toLowerCase(), gs = $$('#tok-group-menu [aria-checked="true"]').map((i) => i.dataset.v);
    let shown = 0;
    for (const tr of $$('#tok-body tr')) { const keep = (!q || tr.textContent.toLowerCase().includes(q)) && (!gs.length || gs.includes(tr.dataset.group)); tr.hidden = !keep; if (keep) shown += 1; }
    $('#tok-none').hidden = shown > 0;
    $('#tok-clear').hidden = !(q || gs.length);
    $('#tokens-facts').textContent = [tx`${TOKENS.length} tokens`, shown < TOKENS.length && tx`showing ${shown}`, tx`the same names on every platform`].filter(Boolean).join(' · ');
    tokTable.refresh();
    if (write && router.current === 'tokens') {
      const p = new URLSearchParams();
      if (q) p.set('q', q);
      if (gs.length) p.set('group', gs.join(','));
      router.setParams(p);
    }
  }
  const tokGroup = Rekta.menu($('#tok-group'), $('#tok-group-menu'), { summary: tx`group`, onSelect: () => tokFilter() });
  let typing = 0;
  $('#tok-q').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(tokFilter, 150); });
  const clearTok = () => { $('#tok-q').value = ''; tokGroup.set(() => false); tokFilter(); $('#tok-q').focus(); };
  $('#tok-clear').addEventListener('click', clearTok);
  document.addEventListener('click', (e) => { const c = e.target.closest('[data-clear]'); if (c) (c.dataset.clear === 'tok' ? clearTok : clearComp)(); });
  let lastToken = null;
  router.onItem('tokens', (name, { initial, params }) => {
    const words = (k) => (params.get(k) || '').split(',').filter(Boolean);
    $('#tok-q').value = params.get('q') || '';
    tokGroup.set((i) => words('group').includes(i.dataset.v));
    tokFilter({ write: false });
    const row = name && $(`#tok-body tr[data-name="${CSS.escape(name)}"]`);
    if (row) { if (!tokTable.mode) tokTable.only(row, { show: false }); } else if (!name && !tokTable.mode) tokTable.clear();
    renderToken(name);
    if (name) {
      if (!initial) tokSplit.reveal();
      tokSplit.show('detail', { focus: $('#token-title'), animate: !initial });
      lastToken = name;
    } else {
      const link = lastToken && $(`#tok-body tr[data-name="${CSS.escape(lastToken)}"]`);
      tokSplit.show('list', { focus: link, animate: !initial });
    }
    return name ? `--rk-${name}` : null;
  }, { push: () => !tokSplit.sideways });
  // The app bar carries whichever list is in its selection mode.
  $('#sel-copy').addEventListener('click', async (e) => {
    const from = [tokTable, compTable, pick, logList].find((s) => s.mode) || compTable, rows = from.selected();
    const text = from === tokTable ? rows.map((r) => `var(--rk-${r.dataset.name})`).join('\n') : from === logList ? rows.map((k) => { const l = logLine(logMap[k]); return `${l.time} ${WORD[l.level]} ${l.msg}`; }).join('\n') : rows.map((r) => r.dataset.name).join(', ');
    let ok = true;
    try { await navigator.clipboard.writeText(text); } catch { ok = false; }
    toasts.show(!ok ? tx`Copying needs clipboard access; ${rows.length} selected.` : rows.length === 1 ? tx`Copied 1 name.` : tx`Copied ${rows.length} names.`, { key: 'copy', from: e.currentTarget });
  });

  /* ---------- navigation: go to, shortcuts, a radio menu ---------- */
  // From a topic's page, a place that is not on it opens in the example.
  function reachable(items) {
    if (!TOPIC) return items;
    const here = new Set([...document.querySelectorAll('[data-rk-place]')].map((p) => p.dataset.rkPlace));
    return items.map((it) => {
      if (!it.href || here.has(it.href.slice(1))) return it;
      const to = it.href === '#' ? PAGES : `${PAGES}example/${it.href}`;
      return { ...it, href: null, run: () => { location.href = to; } };
    });
  }
  const palette = Rekta.palette($('#palette'), {
    trigger: $('#ab-goto'), router,
    items: () => reachable([
      { group: tx`places`, label: 'Rekta Design', href: '#', keywords: tx`home overview` },
      { group: tx`places`, label: tx`Tokens`, href: '#tokens', keywords: tx`values table split` },
      { group: tx`places`, label: tx`Release notes`, href: '#notes', keywords: tx`new 0.2` },
      { group: tx`places`, label: tx`All apps`, href: '#apps', keywords: tx`start launcher programs` },
      ...$$('#nav a').map((a) => ({ group: tx`sections`, label: a.textContent, keywords: a.hash.slice(1), run: () => router.navigate('home').then(() => home.goTo(a.hash.slice(1))) })),
      ...TOKENS.map((t) => ({ group: tx`tokens`, label: `--rk-${t.name}`, keywords: `${GROUP_WORD[t.group]} ${t.name}`, href: `#tokens/${t.name}` })),
      { group: tx`commands`, label: banner.is('paused') ? tx`resume the live data` : tx`pause the live data`, run: () => $('#ab-pause').click() },
      { group: tx`commands`, label: tx`theme: next (now ${chosen('theme')})`, run: () => $('#ab-theme').click() },
      { group: tx`commands`, label: prefs.get('motion') === 'off' ? tx`turn motion on` : tx`turn motion off`, run: () => $('#ab-motion').click() },
      { group: tx`commands`, label: tx`keyboard shortcuts`, keys: '?', run: () => $('#keys-sheet').showModal() },
    ]),
  });
  Rekta.appbar($('#bar'));
  $('#n-goto').addEventListener('click', () => palette.open());
  $('#n-keys').addEventListener('click', () => $('#keys-sheet').showModal());
  Rekta.menu($('#n-sort'), $('#n-sort-menu'), { onSelect: (item) => { tokTable.sort(+item.dataset.sort, 'ascending'); toasts.show(tx`Tokens sorted by ${item.textContent.trim()}.`, { key: 'sort' }); } });
  Rekta.keys.on(5, (e) => {
    if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || Rekta.keys.isEditable(e.target) || document.querySelector('dialog[open]')) return false;
    $('#keys-sheet').showModal(); return true;
  });
  // Links to a section of this place move the panorama instead of the address.
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-goto]');
    if (!a || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    router.navigate('home').then(() => home.goTo(a.dataset.goto));
  });

  /* ---------- colour: content fills, one switch for the whole set ---------- */
  $('#launcher-fills').addEventListener('change', (e) => { $('#launcher').dataset.rkFills = e.target.checked ? 'content' : 'plain'; });

  /* ---------- forms: make an accent, checked late, guarded ---------- */
  // Checked as a product lets its users choose (docs/colour.md, Letting users choose): with rekta.color.js against
  // every theme's colours, and refused with the reason and a colour that would hold.
  let customAccent = store.get('rekta-site-accent-def');
  if (customAccent && !customAccent.pairs) customAccent = null;   /* one made before accents had a pair per contrast set */
  const HEX = /^#[0-9a-f]{6}$/i, C = window.RektaColor, { themes: THEMES_DATA, accents: RektaAccents } = JSON.parse($('#themes-data').textContent);
  // Where the words of a pair are the ground, its veil is the ink; on ink words it is the ground.
  function setVeils(a) {
    for (const [theme, pair] of Object.entries(a.pairs)) pair['accent-veil'] = pair['on-accent'] === THEMES_DATA[theme].bg ? 'hover' : 'hover-fill';
  }
  if (customAccent) { setVeils(customAccent); window.siteAccent(customAccent); }
  const onFor = (hex, t) => (C.contrast(hex, t.bg) >= C.contrast(hex, t['text-primary']) ? t.bg : t['text-primary']);
  function accentHint(v, theme) {
    const t = v.trim(), th = THEMES_DATA[theme];
    if (!HEX.test(t)) return tx`Write a hex colour with six digits, like #1a6680.`;
    const check = C.accentCheck(t, onFor(t, th), th, C.TEXT[theme]);
    if (check.ok) return null;
    const derived = C.deriveAccent(t, { [theme]: th }), better = derived.ok ? ` ${tx`Try ${derived.themes[theme].accent}: the nearest that holds.`}` : '';
    const r = C.contrast(t, th.bg);
    if (r < 3 && theme === 'light') return tx`${t} holds only ${decimal(r)}:1 on the light ground; an accent needs 3:1.` + (better || ` ${tx`Try a darker one.`}`);
    if (r < 3) return tx`${t} holds only ${decimal(r)}:1 on the dark ground; an accent needs 3:1.` + (better || ` ${tx`Try a lighter one.`}`);
    if (check.apart.problems.length) {
      const n = check.apart.hue.degrees < C.APART.hue && check.apart.chroma >= C.APART.grey ? check.apart.hue : check.apart.nearest.normal;
      return tx`${t} is too close to the status colour for “${WORD[n.status]}”: it would read as a status.` + (better || ` ${tx`Its hue is a status hue: try one between green and blue, or from blue through violet to rose.`}`);
    }
    return tx`No text reads on ${t} at ${whole(C.TEXT[theme])}:1.` + better;
  }
  const accentForm = Rekta.form($('#accent-form'), {
    validators: {
      'a-name': (v) => (!v.trim() ? tx`Give the accent a name.` : /^[a-z][a-z0-9-]*$/.test(v.trim()) ? null : tx`Use lowercase letters, digits and dashes, like "sea-green".`),
      'a-light': (v) => accentHint(v, 'light'),
      'a-dark': (v) => (v.trim() ? accentHint(v, 'dark') : null),
    },
    async onSubmit(values) {
      await wait(800);
      if (banner.is('readonly')) throw { message: tx`Could not apply: maintenance holds every change until 15:00. Your accent is still here.` };
      if (values['a-name'].trim() in RektaAccents) throw { fields: { 'a-name': tx`An accent called "${values['a-name'].trim()}" already exists. Choose another name.` } };
      // The light value as given; dark as given, or derived from the light one; under more contrast each derived.
      const light = values['a-light'].trim(), dark = values['a-dark'].trim();
      const from = (seed, theme) => (C.deriveAccent(seed, { [theme]: THEMES_DATA[theme] }).themes[theme] || RektaAccents.ink[theme]);
      const pairs = {
        light: { accent: light, 'on-accent': onFor(light, THEMES_DATA.light) },
        dark: dark ? { accent: dark, 'on-accent': onFor(dark, THEMES_DATA.dark) } : from(light, 'dark'),
        'light-contrast': from(light, 'light-contrast'),
      };
      pairs['dark-contrast'] = from(pairs.dark.accent, 'dark-contrast');
      customAccent = { name: values['a-name'].trim(), pairs };
      setVeils(customAccent);
      window.siteAccent(customAccent);
      store.set('rekta-site-accent-def', customAccent); prefs.set('accent', 'custom');
      accentGuard.clean();
      paintAccent();
      toasts.show(tx`Accent “${customAccent.name}” applied: the primary buttons and selected rows take it.`, { key: 'accent', from: $('#a-save') });
    },
  });
  const accentGuard = Rekta.guard($('#accent-form'), { router, what: tx`The accent` });
  $('#btn-wait').addEventListener('click', (e) => Rekta.pending(e.currentTarget, wait(1500)));
  Rekta.disable($('#btn-publish'), tx`A draft needs a title before it can be published.`);
  function paintAccent() {
    $('#accent-custom').disabled = !customAccent;
    Rekta.disable($('#a-remove'), customAccent ? null : tx`There is no accent of yours to remove yet.`);
    paintPrefs();
  }
  $('#a-remove').addEventListener('click', async () => {
    if (!(await Rekta.confirm({ kicker: tx`accent`, title: tx`Remove “${customAccent.name}”?`, text: tx`The primary buttons and selected rows go back to ink. You can make it again.`, ok: tx`remove accent`, cancel: tx`keep it`, safe: 'cancel' }))) return;
    customAccent = null; window.siteAccent(null); store.set('rekta-site-accent-def', null); prefs.set('accent', 'product'); paintAccent();
    toasts.show(tx`Accent removed.`, { key: 'accent' });
  });
  // A form in a sheet: a close request asks while the name has been typed in.
  const viewSheet = $('#view-sheet');
  Rekta.sheet(viewSheet, { dirty: () => $('#view-name').value.trim() !== '' });
  $('#view-open').addEventListener('click', () => { $('#view-name').value = ''; viewSheet.showModal(); });
  viewSheet.addEventListener('close', () => {
    if (viewSheet.returnValue === 'save' && $('#view-name').value.trim()) toasts.show(tx`View “${$('#view-name').value.trim()}” saved.`, { key: 'view', from: $('#view-open') });
  });
  if (customAccent) { $('#a-name').value = customAccent.name; $('#a-light').value = customAccent.pairs.light.accent; $('#a-dark').value = customAccent.pairs.dark.accent; accentGuard.clean(); }

  /* ---------- desktop: a tree, tooltips, context menus, a sortable list, ten thousand lines ---------- */
  const rowText = (li) => li.querySelector(':scope > .rk-tree-row').textContent.trim();
  const pathOf = (li) => { const p = []; for (let x = li; x; x = x.parentElement.closest('[role=treeitem]')) p.unshift(rowText(x)); return p; };
  const files = Rekta.tree($('#tree'), {
    onShow(li) {
      const p = pathOf(li), kids = li.querySelectorAll(':scope > ul > li').length;
      $('#file-path').textContent = p.length > 1 ? p.slice(0, -1).join(' / ') : 'Rekta Design';
      $('#file-name').textContent = p[p.length - 1];
      $('#file-about').textContent = li.dataset.about || (kids === 1 ? tx`A folder of one item. → opens it, ← closes it.` : tx`A folder of ${kids} items. → opens it, ← closes it.`);
    },
  });
  async function copyPath(li) {
    if (!li) { toasts.show(tx`Choose a file first.`, { key: 'copy' }); return; }
    const path = pathOf(li).join('/');
    let ok = true; try { await navigator.clipboard.writeText(path); } catch { ok = false; }
    toasts.show(ok ? tx`Copied ${path}.` : tx`Copying needs clipboard access: ${path}`, { key: 'copy' });
  }
  $('#tree-open').addEventListener('click', () => files.expandAll(true));
  $('#tree-close').addEventListener('click', () => files.expandAll(false));
  $('#tree-copy').addEventListener('click', () => copyPath(files.selected()));
  $('#tree').addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && e.target.matches('[role=treeitem]')) { e.preventDefault(); copyPath(e.target); } });
  Rekta.contextMenu($('#tree'), $('#tree-menu'), {
    target: '[role=treeitem]',
    onOpen(li) { files.select(li); },
    onSelect(item, li) {
      if (item.dataset.act === 'show') files.select(li);
      else if (item.dataset.act === 'copy') copyPath(li);
      else if (item.dataset.act === 'open') files.expandAll(true);
    },
  });
  let replaying = false;
  const steps = Rekta.sortable($('#steps'), {
    onMove(from, to, item) {
      if (replaying) return;
      const name = item.querySelector('b').textContent, again = (i) => { replaying = true; steps.move(item, i); replaying = false; };
      hist.do({ label: tx`Moved “${name}” to step ${to + 1}`, run: () => {}, undo: () => again(from), redo: () => again(to) });
    },
  });
  const STEP_ORDER = $$('#steps > li').map((li) => li.querySelector('b').textContent);
  // Ten thousand log lines, made up the same way every time.
  const LOG_N = 10000;
  const MSGS = [tx`build started`, tx`tests passed`, tx`cache warmed`, tx`schema check failed: column “due” is missing`, tx`retry scheduled in 30 s`, tx`deploy finished`, tx`token check passed`, tx`waiting for a free runner`, tx`artifact uploaded`, tx`smoke test passed`, tx`contrast check passed`, tx`review requested`];
  const rnd = (i) => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
  function logLine(i) {
    const r = rnd(i), s = i * 7, level = r < 0.03 ? 'error' : r < 0.13 ? 'warning' : r < 0.55 ? 'info' : 'success';
    const msg = level === 'error' ? MSGS[3] : level === 'warning' ? MSGS[i % 2 ? 4 : 7] : MSGS[[0, 1, 2, 5, 6, 8, 9, 10, 11][Math.floor(rnd(i + 1) * 9)]];
    return { n: i + 1, time: [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].map((v) => String(v).padStart(2, '0')).join(':'), level, msg };
  }
  let logMap = Array.from({ length: LOG_N }, (_, i) => i);
  const logList = Rekta.virtual($('#log'), {
    count: LOG_N, label: tx`log lines`, appbar: $('#bar'),
    text(k) { const l = logLine(logMap[k]); return `${WORD[l.level]} ${l.msg}`; },   // a letter jumps by the line's word
    render(k, row) {
      const l = logLine(logMap[k]);
      row.innerHTML = `<span class="rk-meta">#${String(l.n).padStart(5, '0')}</span><span class="rk-tag" data-status="${l.level}">${WORD[l.level]}</span><span></span><span class="rk-meta">${l.time}</span>`;
      row.children[2].textContent = l.msg;
    },
    onShow(k) { const l = logLine(logMap[k]); $('#log-shown').textContent = tx`Line ${l.n} · ${l.time} · ${WORD[l.level]} · ${l.msg}`; },
    onChange(list, { mode }) { if (mode) $('#log-shown').textContent = tx`${list.length} lines selected · the app bar carries them`; },
  });
  function logFilter() {
    const f = ($$('input[name=log-f]').find((r) => r.checked) || {}).value || 'all';
    logMap = f === 'all' ? Array.from({ length: LOG_N }, (_, i) => i) : Array.from({ length: LOG_N }, (_, i) => i).filter((i) => logLine(i).level === f);
    logList.clear(); logList.refresh(logMap.length); $('#log').scrollTop = 0;
    $('#log-facts').textContent = tx`${whole(logMap.length)} of ${whole(LOG_N)} lines · ${$$('#log .rk-virtual-row').length} in the page`;
  }
  $$('input[name=log-f]').forEach((r) => r.addEventListener('change', logFilter));
  logFilter();

  /* ---------- live and undo ---------- */
  const feed = Rekta.live($('#live-region'), { stale: 8000 });
  const EVENTS_LIVE = [[tx`Build #4190 finished`, 'success'], [tx`A runner joined the pool`, 'info'], [tx`Review waiting on Ada`, 'warning'], [tx`Nightly import retried`, 'info'], [tx`Deploy to staging finished`, 'success'], [tx`Disk at 81% on runner 3`, 'warning']];
  let rps = 118, queue = 14, doneToday = 312, tickN = 0;
  const rpsSeries = [];
  function pushEvent([text, status]) {
    const list = $('#lv-events'), li = document.createElement('li');
    li.innerHTML = `<span></span><span class="rk-tag" data-status="${status}">${WORD[status]}</span>`;
    li.firstChild.textContent = text;
    Rekta.reflow(list, () => { list.prepend(li); while (list.children.length > 4) list.lastChild.remove(); }, { size: false });
    Rekta.enter(li);
  }
  function liveTick() {
    if (!$('#lv-feed').checked || !$('#lv-online').checked || !live()) return;
    tickN += 1;
    rps = Math.max(40, Math.min(220, Math.round(rps + (rnd(tickN) - 0.5) * 30)));
    queue = Math.max(0, Math.min(40, queue + Math.round((rnd(tickN + 7) - 0.55) * 4)));
    doneToday += Math.round(rnd(tickN + 3) * 3);
    rpsSeries.push(rps); if (rpsSeries.length > 24) rpsSeries.shift();
    feed.update(() => { $('#lv-rps').textContent = rps; Rekta.sparkTo($('#live-region .rk-spark polyline'), points(rpsSeries, $('#live-region .rk-spark'))); }, 'rps');
    // A new count is news: it peeks in. Requests a second is a continuous reading: it changes in place.
    feed.update(() => Rekta.tileUpdate($('#lv-queue').closest('.rk-tile'), () => { $('#lv-queue').textContent = queue; }), 'queue');
    feed.update(() => Rekta.tileUpdate($('#lv-done').closest('.rk-tile'), () => { $('#lv-done').textContent = doneToday; }), 'done');
    if (tickN % 3 === 0) { const ev = EVENTS_LIVE[tickN % EVENTS_LIVE.length]; feed.update(() => pushEvent(ev)); }
  }
  setInterval(liveTick, 1500); liveTick();
  $('#lv-online').addEventListener('change', (e) => { feed.offline(!e.target.checked); toasts.show(e.target.checked ? tx`Connected again. Figures are live.` : tx`Connection lost. The figures stay, marked as offline.`, { key: 'lv-online' }); });
  $('#lv-feed').addEventListener('change', (e) => toasts.show(e.target.checked ? tx`Feed on.` : tx`Feed off: in 8 seconds the figures say they are stale.`, { key: 'lv-feed' }));
  let histSeen = 0;
  function paintHistory() {
    const list = $('#h-list'), entries = hist.entries().slice().reverse(), grew = entries.length > histSeen;
    histSeen = entries.length;
    for (const [btn, can, why] of [[$('#h-undo'), hist.canUndo, tx`nothing to undo yet`], [$('#h-redo'), hist.canRedo, tx`nothing undone to do again`]]) {
      btn.setAttribute('aria-disabled', String(!can));
      btn.dataset.rkTip = can ? (btn.id === 'h-undo' ? tx`undo the last action` : tx`do it again`) : why;
    }
    if (!entries.length) { list.innerHTML = `<li class="rk-empty">${tx`Nothing yet. Archive a component, edit a group, or order the release.`}</li>`; return; }
    list.replaceChildren(...entries.map((e) => {
      const li = document.createElement('li');
      li.innerHTML = '<b></b><span class="rk-meta"></span>';
      li.firstChild.textContent = e.label;
      li.lastChild.textContent = `${e.done ? new Date(e.at).toTimeString().slice(0, 8) : tx`undone`} · ${e.by || tx`you`}`;
      if (!e.done) li.setAttribute('data-undone', '');
      return li;
    }));
    if (grew) Rekta.enter(list.firstElementChild);
  }
  document.addEventListener('rk:historychange', paintHistory);
  $('#h-undo').addEventListener('click', () => { if (hist.canUndo) hist.undo(); });
  $('#h-redo').addEventListener('click', () => { if (hist.canRedo) hist.redo(); });
  paintHistory();

  /* ---------- a program at work: its steps as a log, who changed the note, its step in the one history ---------- */
  const AGENT = tx`Writing aid`, TIDY = tx`Team meeting: October figures`, NOTE = { title: tx`Meeting with the team`, by: tx`changed 13:58 · you` };
  function agentRow(text, stepRow = false) {
    const li = document.createElement('li');
    li.textContent = text;
    if (stepRow) li.className = 'rk-kicker';
    $('#ag-log').append(li);
    Rekta.enter(li);
  }
  function agentNote(title, by) { $('#ag-title').textContent = title; $('#ag-by').textContent = by; }
  function agentState(status, word, age) {
    const tag = $('#ag-state');
    if (status) tag.dataset.status = status; else delete tag.dataset.status;
    tag.textContent = word;
    $('#ag-age').textContent = age;
  }
  async function agentTidy(before) {
    await hist.do({
      label: tx`${AGENT} changed the title`, by: AGENT,
      run: () => { agentNote(TIDY, tx`changed ${hhmm(new Date())} · ${AGENT}`); agentRow(tx`${hhmm(new Date())} · changed the title · ${TIDY}`); },
      undo: () => { agentNote(before.title, before.by); agentRow(tx`undone by you · ${hhmm(new Date())}`, true); },
      redo: () => { agentNote(TIDY, tx`changed ${hhmm(new Date())} · ${AGENT}`); agentRow(tx`redone by you · ${hhmm(new Date())}`, true); },
    });
  }
  // While it runs, the task is a running thing in the app bar, after the live state; choosing it opens its steps.
  function agentTask() {
    const task = document.createElement('button');
    task.type = 'button'; task.className = 'rk-ab rk-ab-run'; task.id = 'ag-task';
    task.innerHTML = `<svg class="rk-icon" aria-hidden="true"><use href="#rk-i-edit"/></svg><span>${AGENT}</span>`;
    task.addEventListener('click', () => { home.goTo('live-undo', { focus: false }); $('#ag-log').focus({ preventScroll: true }); });
    $('#bar .rk-ab-status').after(task);
    Rekta.enter(task);
    return task;
  }
  async function agentRun() {
    const run = $('#ag-run');
    if (run.getAttribute('aria-disabled') === 'true') return;
    Rekta.disable(run, tx`The writing aid is at work: its steps follow below.`);
    const task = agentTask();
    $('#ag-log').replaceChildren();
    agentState('info', WORD.info, tx`updated just now`);
    await wait(900);
    const before = { title: $('#ag-title').textContent, by: $('#ag-by').textContent };
    agentRow(tx`${hhmm(new Date())} · read the note · ${before.title}`);
    await wait(900);
    if (before.title === TIDY) agentRow(tx`${hhmm(new Date())} · found nothing to change · ${before.title}`);
    else await agentTidy(before);
    agentState('success', WORD.success, tx`finished at ${hhmm(new Date())}`);
    task.remove();
    Rekta.disable(run, null);
  }
  $('#ag-run').addEventListener('click', agentRun);

  /* ---------- a conversation: a canned answer grows until it is done or stopped ---------- */
  const ANSWERS = [
    [tx`The ferry leaves at 8:10, 12:40 and 17:15.`,
      tx`On Sundays it does not run. The bus to the bridge takes half an hour longer, but it stops right at the harbour, so you save the walk.`,
      tx`Buy the ticket on board: the machine at the pier takes no cards.`].join('\n'),
    [tx`Two nights are enough for the island.`,
      tx`Walk the north side on the first day, it lies in the lee. Keep the lighthouse for the second morning: it opens at nine and is empty until the first ferry comes in.`,
      tx`For the evening there is one kitchen that cooks until late, right behind the church.`].join('\n'),
  ];
  let answerTimer = 0, answered = 0;
  const talk = Rekta.chat($('#talk'), {
    onSend() {
      const words = ANSWERS[answered++ % ANSWERS.length].split(/(?<=\s)/), answer = talk.begin({ by: tx`Assistant` });
      answerTimer = setInterval(() => { if (words.length) answer.write(words.shift()); else { clearInterval(answerTimer); answer.end(); } }, 70);
    },
    onStop() { clearInterval(answerTimer); },
  });

  /* ---------- a run's timeline: an element of the page's own, built by docs/own-elements.md ---------- */
  function runTimeline(strip) {
    const segs = [...strip.querySelectorAll('.run-seg')];
    const stop = (seg) => { for (const s of segs) s.tabIndex = s === seg ? 0 : -1; };
    const show = (seg) => {
      for (const s of [...segs, ...$('#run-log').children]) {
        if (s.dataset.step === seg.dataset.step) s.setAttribute('aria-current', 'step'); else s.removeAttribute('aria-current');
      }
      const said = $('#run-said');
      said.textContent = seg.dataset.said;
      if (seg.dataset.status) said.dataset.status = seg.dataset.status; else delete said.dataset.status;
      stop(seg);
    };
    strip.addEventListener('keydown', (e) => {
      const at = segs.indexOf(document.activeElement), to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: segs.length - 1 }[e.key];
      if (at < 0 || to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      const seg = segs[Math.max(0, Math.min(segs.length - 1, to))];
      stop(seg); seg.focus();
    });
    strip.addEventListener('click', (e) => { const seg = e.target.closest('.run-seg'); if (seg) show(seg); });
    show(segs[segs.length - 1]);
  }
  runTimeline($('#run-strip'));

  /* ---------- data: charts in ink and grey, meters, progress, the dots ---------- */
  const dateWord = (d, form) => d.toLocaleDateString(root.lang, form);
  const weekday = (day, form) => dateWord(new Date(2024, 0, day), { weekday: form }), monthWord = (month) => dateWord(new Date(2024, month, 1), { month: 'short' });      // January 2024 began on a Monday
  const dayLabels = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); return dateWord(d, { month: 'short', day: 'numeric' }); });
  const lineChart = Rekta.chart($('#chart-line'), {
    type: 'line', labels: dayLabels,
    series: [
      { label: tx`these two weeks`, values: dayLabels.map((_, i) => Math.round(26 + i * 1.2 + rnd(i + 40) * 12)) },
      { label: tx`the two before`, values: dayLabels.map((_, i) => Math.round(22 + i * 0.6 + rnd(i + 90) * 10)) },
    ],
    summary: tx`Deploys a day over the last two weeks, against the two weeks before. Both rise; these two weeks stay above.`,
  });
  // Same days, other figures: the lines move to the new values instead of being drawn again.
  const LINES = {
    deploys: { a: (i) => Math.round(26 + i * 1.2 + rnd(i + 40) * 12), b: (i) => Math.round(22 + i * 0.6 + rnd(i + 90) * 10), summary: tx`Deploys a day over the last two weeks, against the two weeks before. Both rise; these two weeks stay above.` },
    reviews: { a: (i) => Math.round(18 - i * 0.4 + rnd(i + 140) * 9), b: (i) => Math.round(14 + rnd(i + 190) * 8), summary: tx`Reviews a day over the last two weeks, against the two weeks before. Fewer each day now, still above the weeks before.` },
  };
  $$('input[name=line-what]').forEach((r) => r.addEventListener('change', () => {
    const d = LINES[r.value];
    lineChart.update({ series: [{ label: tx`these two weeks`, values: dayLabels.map((_, i) => d.a(i)) }, { label: tx`the two before`, values: dayLabels.map((_, i) => d.b(i)) }], summary: d.summary });
  }));
  const RANGES = {
    week: { labels: [1, 2, 3, 4, 5, 6, 7].map((day) => weekday(day, 'short')), values: [412, 468, 431, 502, 377, 64, 41] },
    weeks: { labels: Array.from({ length: 8 }, (_, i) => tx`wk ${33 + i}`), values: [2140, 2380, 2210, 2620, 2490, 2850, 2710, 2295] },
    months: { labels: [4, 5, 6, 7, 8, 9].map(monthWord), values: [9800, 10400, 8900, 11800, 12600, 7300] },
  };
  const barChart = Rekta.chart($('#chart-bars'), { type: 'bars', labels: RANGES.week.labels, series: [{ label: tx`build minutes`, values: RANGES.week.values }], unit: ' min', summary: tx`Build minutes by weekday: busiest on Thursday, quiet at the weekend.` });
  $$('input[name=bars-range]').forEach((r) => r.addEventListener('change', () => { const d = RANGES[r.value]; barChart.update({ labels: d.labels, series: [{ label: tx`build minutes`, values: d.values }], summary: tx`Build minutes ${r.parentElement.textContent.trim()}.` }); }));
  let cpu = 42;
  setInterval(() => {
    if (!live()) return;
    cpu = Math.max(8, Math.min(96, Math.round(cpu + (Math.random() - 0.5) * 18)));
    const m = $('#m-cpu'); m.style.setProperty('--rk-v', cpu / 100); m.setAttribute('aria-valuenow', cpu); $('#m-cpu-v').textContent = tx`${cpu}%`;
  }, 2000);
  let imp = 0;
  setInterval(() => { imp = imp >= 100 ? 0 : Math.min(100, imp + 3); $('#imp').value = imp; $('#imp-v').textContent = imp >= 100 ? WORD.success : tx`${imp}%`; }, 400);
  $('#signin').addEventListener('click', (e) => {
    const b = e.currentTarget;
    if (b.getAttribute('aria-disabled') === 'true') return;
    b.setAttribute('aria-disabled', 'true'); b.textContent = tx`signing in…`;
    $('#dots').hidden = false; $('#signin-msg').textContent = tx`Signing in. Nothing else can happen until it is done.`;
    setTimeout(() => { $('#dots').hidden = true; b.removeAttribute('aria-disabled'); b.textContent = tx`sign in`; $('#signin-msg').textContent = tx`Signed in, as no one in particular.`; toasts.show(tx`Signed in.`, { key: 'signin', from: b }); }, 2600);
  });

  /* ---------- the app shell: the title bar, installable, offline ---------- */
  Rekta.titlebar($('#titlebar'), { router });
  const tag = (el, on, yes, no, st) => { el.dataset.status = on ? st : ''; if (!on) delete el.dataset.status; el.textContent = on ? yes : no; };
  function paintPwa(s) {
    tag($('#pwa-offline'), s.offlineReady, tx`yes`, s.supported ? tx`not yet` : tx`not here`, 'success');
    tag($('#pwa-installed'), s.installed, tx`yes, in its own window`, tx`in a browser tab`, 'success');
    tag($('#pwa-online'), navigator.onLine, tx`online`, tx`offline`, 'success');
    if (!navigator.onLine) $('#pwa-online').dataset.status = 'warning';
    Rekta.disable($('#pwa-install'), s.installed ? tx`Already installed.` : s.canInstall ? null : (s.supported ? tx`Your browser offers installing from its own menu, or not at all.` : tx`Installing needs the site served over https.`));
  }
  const app2 = Rekta.pwa({ sw: `${ROOT}sw.js`, toaster: toasts, onChange: paintPwa });
  paintPwa(app2.state);
  $('#pwa-install').addEventListener('click', async () => { if ($('#pwa-install').getAttribute('aria-disabled') === 'true') return; await app2.install(); });
  $('#pwa-check').addEventListener('click', async () => {
    await Rekta.pending($('#pwa-check'), Promise.all([app2.check().catch(() => {}), wait(600)]), { label: tx`checking…` });
    if (!app2.state.updateReady) toasts.show(tx`This is the newest version.`, { key: 'rk-pwa-check' });
  });
  addEventListener('offline', () => { setState('offline', true); paintPwa(app2.state); });
  addEventListener('online', () => { setState('offline', false); paintPwa(app2.state); });

  /* ---------- inputs: build a tile, find a token, text size, a date, files ---------- */
  const built = $('#built');
  let builtWas = null;
  function build() {
    const st = $('#b-status').value, size = ($$('input[name=b-size]').find((r) => r.checked) || {}).value, value = $('#b-value').value;
    const was = builtWas;
    builtWas = { st, size, value };
    // A new size re-flows the grid around the tile; a new status peeks with all it says; a new number alone.
    if (!was || (size === was.size && st === was.st && value === was.value)) paintBuilt();
    else if (size !== was.size) Rekta.reflow(built.parentElement, paintBuilt);
    else if (st !== was.st) Rekta.tileUpdate(built, paintBuilt, { kind: 'flip' });
    else Rekta.tileUpdate(built, paintBuilt);
  }
  function paintBuilt() {
    const st = $('#b-status').value, size = ($$('input[name=b-size]').find((r) => r.checked) || {}).value;
    if (st) built.dataset.status = st; else delete built.dataset.status;
    built.className = `rk-tile${size === 'w2' ? ' rk-w2' : size === 'h2' ? ' rk-w2 rk-h2' : ''}`;
    $('.rk-tile-word', built).textContent = st ? WORD[st] : IDLE;
    $('.rk-stat b', built).textContent = $('#b-value').value || '0';
    $('.rk-stat span', built).textContent = $('#b-label').value.trim() || tx`no label`;
    let spark = $('.rk-spark', built);
    if ($('#b-spark').checked && !spark && st !== 'success') {
      built.insertAdjacentHTML('beforeend', `<svg class="rk-spark" viewBox="0 0 200 28" role="img" aria-label="${tx`rising over the last 8 hours`}"><polyline pathLength="1" points="1,24 30,20 60,22 90,14 120,16 150,9 180,11 199,4"/></svg>`);
    } else if ((!$('#b-spark').checked || st === 'success') && spark) spark.remove();
  }
  $('#builder').addEventListener('input', build);
  $('#builder').addEventListener('change', build);
  $('#builder').addEventListener('submit', (e) => e.preventDefault());
  build();
  const tokenFind = Rekta.combobox($('#find-token'), {
    options: () => TOKENS.map((t) => ({ label: `--rk-${t.name}`, value: t.name, hint: GROUP_WORD[t.group], group: GROUP_WORD[t.group], keywords: `${t.name} ${t.value || ''}` })),
    onSelect(o) {
      const t = o && TOKENS.find((x) => x.name === o.value);
      $('#find-hint').textContent = t ? `${t.value}${t.alt && t.alt !== t.value ? ` · ${VARIANT_WORD[t.altLabel]} ${t.alt}` : ''}: ${t.description || tx`a token of Rekta Design.`}` : tx`A combobox: it filters as you type and keeps only a choice from its list.`;
    },
  });
  // Toggle buttons: a press switches the state at once; the state word follows from data-on and data-off, or is set here.
  $('#quick').addEventListener('click', (e) => {
    const b = e.target.closest('[aria-pressed]');
    if (!b) return;
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on));
    if (b.id === 'quick-pin') b.querySelector('.rk-btn-state').textContent = on ? tx`3 tiles` : tx`none`;
  });
  $('#text-size').addEventListener('input', (e) => { root.style.fontSize = +e.target.value === 100 ? '' : `${e.target.value}%`; env(); });
  const later = new Date(); later.setDate(later.getDate() + 3);
  $('#when-d').value = `${later.getFullYear()}-${String(later.getMonth() + 1).padStart(2, '0')}-${String(later.getDate()).padStart(2, '0')}`;
  // Days are calendar days in the user's time zone, whatever the hour now.
  const midnight = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  function when() {
    const d = $('#when-d').value, t = $('#when-t').value || '09:00';
    if (!d) { $('#when-hint').textContent = tx`No date: nothing to remind you of.`; return; }
    const at = new Date(`${d}T${t}`), days = Math.round((midnight(at) - midnight(new Date())) / 864e5);
    $('#when-hint').textContent = at < Date.now() ? tx`That has passed: choose a later time.` : days === 0 ? tx`Today, at ${t}.` : days === 1 ? tx`Tomorrow, at ${t}.` : tx`In ${days} days, at ${t}.`;
  }
  $('#when-d').addEventListener('input', when); $('#when-t').addEventListener('input', when); when();
  const LIMIT = 4 * 1024 * 1024;
  const kb = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} kB` : `${decimal(n / 1024 / 1024)} MB`);
  Rekta.drop($('#drop'), {
    onFiles(files) {
      const list = $('#files'), added = [];
      list.hidden = false;
      for (const f of files) {
        const li = document.createElement('li');
        added.push(li);
        li.innerHTML = `<b></b><span class="rk-tag" data-status="warning">${WORD.warning}</span><span class="rk-meta"></span><progress class="rk-progress" max="100" value="0"></progress>`;
        $('b', li).textContent = f.name; $('.rk-meta', li).textContent = kb(f.size);
        if (f.size > LIMIT) { const tag = $('.rk-tag', li); tag.dataset.status = 'error'; tag.textContent = WORD.error; $('.rk-meta', li).textContent = tx`${kb(f.size)} · larger than ${kb(LIMIT)}`; $('progress', li).remove(); continue; }
        let v = 0;
        const tag = $('.rk-tag', li), bar = $('progress', li), step = Math.max(4, 40 - f.size / 50000);
        tag.dataset.status = 'info'; tag.textContent = WORD.info;
        const timer = setInterval(() => {
          v = Math.min(100, v + step); bar.value = v;
          if (v >= 100) { clearInterval(timer); tag.dataset.status = 'success'; tag.textContent = WORD.success; bar.remove(); }
        }, 120);
      }
      Rekta.reflow(list, () => added.forEach((li) => list.prepend(li)), { size: false });
      added.forEach(Rekta.enter);
      toasts.show(files.length === 1 ? tx`1 file added. Nothing leaves your device.` : tx`${files.length} files added. Nothing leaves your device.`, { key: 'files' });
    },
  });

  /* ---------- tiles: a status region, figures with their own controls ---------- */
  // A job's figures beside the controls that act on it are not a tile (a tile never changes data): no fill, no press,
  // its status a tag in the kicker. Its figures are a continuous reading, so they change in place.
  const JOB = { tests: 412, pace: 9 };
  const JOB_WORD = { running: ['info', WORD.info], paused: ['warning', WORD.warning], done: ['success', WORD.success], cancelled: ['', IDLE] };
  let job = { run: 0, state: 'running' };
  function paintJob() {
    const [st, word] = JOB_WORD[job.state], tag = $('#job-tag'), ended = job.state === 'done' || job.state === 'cancelled';
    if (st) tag.dataset.status = st; else delete tag.dataset.status;
    tag.textContent = word;
    $('#job-run').textContent = job.run;
    $('#job-failed').textContent = 0;
    $('#job-left').textContent = ended ? '–' : `${Math.ceil((JOB.tests - job.run) / JOB.pace)} s`;
    $('#job-pause').textContent = job.state === 'paused' ? tx`resume` : tx`pause`;
    $('#job-pause').hidden = ended; $('#job-cancel').hidden = ended;
    Rekta.disable($('#job-again'), ended ? null : tx`It is still running: cancel it first.`);
  }
  setInterval(() => {
    if (job.state !== 'running' || !live()) return;
    job.run = Math.min(JOB.tests, job.run + JOB.pace);
    if (job.run >= JOB.tests) job.state = 'done';
    paintJob();
  }, 1000);
  $('#job-pause').addEventListener('click', () => { job.state = job.state === 'paused' ? 'running' : 'paused'; paintJob(); });
  $('#job-cancel').addEventListener('click', async () => {
    if (!(await Rekta.confirm({ kicker: tx`nightly build`, title: tx`Cancel the build?`, text: tx`${JOB.tests - job.run} tests have not run yet. Its results so far stay.`, ok: tx`cancel the build`, cancel: tx`keep it running`, safe: 'cancel' }))) return;
    job.state = 'cancelled'; paintJob(); $('#job-again').focus();
    toasts.show(tx`The nightly build is cancelled.`, { key: 'job' });
  });
  $('#job-again').addEventListener('click', () => { job = { run: 0, state: 'running' }; paintJob(); $('#job-pause').focus(); });
  paintJob();

  /* ---------- inputs: a field that cannot change now, and says why ---------- */
  Rekta.disable($('#keep-days'), tx`Your organisation sets this: logs are kept 30 days.`);
  $('#keep-days').readOnly = true;

  /* ---------- data: the large busy line, for a long wait that holds the whole screen ---------- */
  $('#startup').addEventListener('click', (e) => {
    const b = e.currentTarget;
    if (b.getAttribute('aria-disabled') === 'true') return;
    b.setAttribute('aria-disabled', 'true'); b.textContent = tx`starting up…`;
    $('#busy-stage').hidden = false; $('#busy-start').hidden = false; $('#startup-msg').textContent = tx`Starting up. This takes a while; nothing else can happen meanwhile.`;
    setTimeout(() => { $('#busy-stage').hidden = true; $('#busy-start').hidden = true; b.removeAttribute('aria-disabled'); b.textContent = tx`start up`; $('#startup-msg').textContent = tx`Started.`; toasts.show(tx`Started up.`, { key: 'startup', from: b }); }, 4000);
  });

  /* ---------- a whole system: a desktop, its bar, notifications, quick settings, the session, the lock screen ---------- */
  // Picture icons stand for what Rekta did not draw: another program's icon, a sender's photo. Coloured and off the
  // grid, they keep their own colours, on a neutral ground only. Here they are drawn from the content colours, so the
  // page needs no image files; the letters are set in the ink of the theme the page opened in. A person's picture is a
  // small scene, never their initials (docs/collections.md, "A person").
  const PICS = { chat: ['content-teal', 'C'] };
  const SCENES = {
    ana: ['content-steel', '<path d="M0 48V35l13-16 11 12 8-8 16 17v8z"/><circle cx="36" cy="12" r="5"/>'],
    jon: ['content-rose', '<path d="M0 34h48v14H0z"/><path d="M10 31h28l-6 7H16zM24 8v20h11zM22 13v15h-9z"/>'],
  };
  function pictureOf(name) {
    if (SCENES[name]) {
      const [ground, shapes] = SCENES[name];
      return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="${tok.value(`--rk-${ground}`)}"/><g fill="${tok.value('--rk-text-primary')}" fill-opacity="0.6">${shapes}</g></svg>`)}`;
    }
    const [fill, letters] = PICS[name];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="12" fill="${tok.value(`--rk-${fill}`)}"/>`
      + `<text x="24" y="31" font-family="sans-serif" font-size="${letters.length > 1 ? 18 : 24}" font-weight="600" text-anchor="middle" fill="${tok.value('--rk-text-primary')}">${letters}</text></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }
  const pictures = (scope) => $$('img[data-pic]', scope).forEach((img) => { img.src = pictureOf(img.dataset.pic); });
  pictures(document);
  // A capture of a window on a desk, wider than high, so its crop to a square shows (a picture in a row, collections.md).
  // The copied picture whose file is gone gets a source that cannot be read: its square stays the surface.
  function captureOf() {
    const c = (n) => tok.value(`--rk-${n}`);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480"><rect width="640" height="480" fill="${c('content-steel')}"/>`
      + `<rect x="140" y="100" width="360" height="280" fill="${c('bg')}"/><rect x="140" y="100" width="360" height="44" fill="${c('surface')}"/>`
      + `<rect x="172" y="176" width="200" height="18" fill="${c('text-primary')}"/><rect x="172" y="216" width="290" height="14" fill="${c('text-faint')}"/>`
      + `<rect x="172" y="246" width="250" height="14" fill="${c('text-faint')}"/><rect x="172" y="300" width="96" height="40" fill="${c('text-primary')}"/></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }
  $$('img[data-capture]').forEach((img) => { img.src = captureOf(); });
  $('#copied-gone').src = 'data:image/png;base64,AAAA';
  const APPS = {
    chat: { name: tx`Chat`, pic: 'chat', title: 'Ana Ruiz', facts: tx`The build is green again. Shall we tag it after lunch?` },
    notes: { name: tx`Notes`, icon: 'edit', title: tx`Shopping`, facts: tx`coffee beans · oat milk · a new notebook` },
    files: { name: tx`Files`, icon: 'folder', title: tx`Shared album`, facts: tx`128 photos · 3 uploading` },
    music: { name: tx`Music`, icon: 'music', title: tx`Calm, side B`, facts: tx`track 2 of 6 · 3 min 12 s left` },
    terminal: { name: tx`Terminal`, icon: 'window', title: 'make test', facts: tx`412 passed · none failed · 38 s` },
    calendar: { name: tx`Calendar`, icon: 'calendar', title: tx`Review with Ana`, facts: tx`today, 15:00 to 15:30 · small room` },
  };
  const appIcon = (id) => { if (APPS[id].pic) { const i = document.createElement('img'); i.className = 'rk-picture'; i.alt = ''; i.src = pictureOf(APPS[id].pic); return i; } return Rekta.icon(APPS[id].icon); };
  const deskStart = () => ({ running: ['notes', 'chat'], used: ['notes', 'chat'], front: 'notes', min: [], max: false, active: true });
  let desk = deskStart();
  const bar = $('#screen-bar'), win = $('#win');
  const runOf = (id) => $(`.rk-ab-run[data-app="${id}"]`, bar);
  const markRuns = () => {
    const shown = desk.front && !desk.min.includes(desk.front) ? desk.front : null;
    for (const b of $$('.rk-ab-run', bar)) { if (b.dataset.app === shown && desk.active) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }
  };
  // A running thing names its program; its window's name is its tooltip and part of what is read.
  function runButton(id) {
    const a = APPS[id], b = document.createElement('button');
    b.type = 'button'; b.className = 'rk-ab rk-ab-run'; b.dataset.app = id;
    b.setAttribute('aria-label', `${a.name}, ${a.title}`); b.dataset.rkTip = a.title;
    b.append(appIcon(id), Object.assign(document.createElement('span'), { textContent: a.name }));
    return b;
  }
  for (const b of $$('.rk-ab-run', bar)) b.replaceWith(runButton(b.dataset.app));
  // The bar holds a few running things by last use (data-rk-runs="recent"): at most three, the one used last first.
  // Those that drop out leave first; then the rest glide to their new order while a newcomer waits unseen, then it
  // fades in.
  let barSync = Promise.resolve();
  const syncBar = () => (barSync = barSync.then(async () => {
    const want = desk.used.filter((id) => desk.running.includes(id)).slice(0, 3);
    const going = $$('.rk-ab-run', bar).filter((b) => !want.includes(b.dataset.app));
    await Promise.all(going.map(async (b) => { const a = await Rekta.leave(b); b.remove(); if (a) a.cancel(); }));
    const fresh = [], focused = document.activeElement;
    await Rekta.reflow(bar, () => {
      bar.prepend(...want.map((id) => {
        const b = runOf(id) || runButton(id);
        if (!b.isConnected) fresh.push(b);
        return b;
      }));
      if (focused.isConnected && bar.contains(focused) && document.activeElement !== focused) focused.focus({ preventScroll: true });
      fresh.forEach((b) => { b.style.opacity = '0'; });
      markRuns(); screenBar.layout();
    }, { size: false });
    fresh.forEach((b) => { b.style.opacity = ''; Rekta.enter(b); });
  }));
  // The window shows the program in front; the bar marks it; the desktop says so when nothing is open.
  function paintDesk() {
    const shown = desk.front && !desk.min.includes(desk.front) ? desk.front : null, a = shown && APPS[shown];
    win.hidden = !shown;
    $('#desk-empty').hidden = !!desk.running.length;
    markRuns();
    $('#win-bar').toggleAttribute('data-rk-inactive', !desk.active);
    if (a) {
      $('#win-name').replaceChildren(Object.assign(document.createElement('b'), { textContent: a.name })); $('#win-place').textContent = a.title;
      const [k, t, f] = $('#win-body').children; k.textContent = a.name.toLowerCase(); t.textContent = a.title; f.textContent = a.facts;
    }
    win.toggleAttribute('data-max', desk.max);
    const word = desk.max ? tx`restore` : tx`maximize`, mx = $('#win-max');
    mx.setAttribute('aria-label', word); mx.dataset.rkTip = word; $('use', mx).setAttribute('href', desk.max ? '#rk-i-restore' : '#rk-i-maximize');
    $('#apps-facts').textContent = tx`${Object.keys(APPS).length} programs · ${desk.running.length} running`;
    paintRunning($('#apps-running'), desk.running);
  }
  // A preview tile: what the program shows, small, with its icon and name at the foot.
  function previewTile(id) {
    const a = APPS[id], t = document.createElement('button');
    t.type = 'button'; t.className = 'rk-tile rk-tile--preview'; t.dataset.app = id;
    t.setAttribute('aria-label', `${a.name}, ${a.title}`);
    t.innerHTML = '<span class="rk-tile-preview"><span class="mock" aria-hidden="true"><span></span><span></span></span></span><span class="rk-tile-foot"><span></span></span>';
    const [title, facts] = $('.mock', t).children; title.textContent = a.title; facts.textContent = a.facts;
    const foot = $('.rk-tile-foot', t); foot.prepend(appIcon(id)); foot.lastChild.textContent = a.name;
    return t;
  }
  const grids = new Map();
  function paintRunning(el, ids) {
    el.replaceChildren(...ids.map(previewTile));
    if (!grids.has(el)) grids.set(el, Rekta.grid(el)); else grids.get(el).refresh();
  }
  function toFront(id) {
    if (!desk.running.includes(id)) desk.running.push(id);
    desk.min = desk.min.filter((x) => x !== id);
    desk.used = [id, ...desk.used.filter((x) => x !== id)];
    desk.front = id; desk.active = true;
    paintDesk(); syncBar();
  }
  const nextFront = () => desk.used.find((x) => desk.running.includes(x) && !desk.min.includes(x)) || null;
  // Choosing the program in front minimises it; choosing another brings it to the front.
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('.rk-ab-run');
    if (!b) return;
    if (b.getAttribute('aria-current') === 'true') $('#win-min').click(); else toFront(b.dataset.app);
  });
  $('#win-save').addEventListener('click', () => toasts.show(tx`${$('#win-name').textContent}: saved.`, { key: 'win-save' }));
  $('#win-min').addEventListener('click', () => { desk.min.push(desk.front); desk.front = nextFront(); desk.active = !!desk.front; paintDesk(); });
  // Maximising and restoring re-arrange: the window grows or shrinks and its content fades back in (resize, re-flow).
  $('#win-max').addEventListener('click', () => Rekta.reflow($('#desk'), () => { desk.max = !desk.max; desk.active = true; paintDesk(); }, { items: [win] }));
  $('#win-close').addEventListener('click', () => {
    const id = desk.front;
    desk.running = desk.running.filter((x) => x !== id); desk.used = desk.used.filter((x) => x !== id);
    desk.front = nextFront(); desk.active = !!desk.front;
    paintDesk(); syncBar();
  });
  // A press on the desktop makes the window inactive: its name steps back; a press on the window makes it active.
  $('#desk').addEventListener('pointerdown', (e) => {
    const on = !!e.target.closest('#win');
    if (on !== desk.active) { desk.active = on; paintDesk(); }
  });
  Rekta.disable($('#sb-cast'), tx`no screen to cast to nearby`);
  const screenBar = Rekta.appbar(bar);
  // The clock: the time over the date; it opens this month, to read.
  const DAYS = [1, 2, 3, 4, 5, 6, 7].map((day) => weekday(day, 'long'));
  const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  function paintClock() {
    const d = new Date(), day = dateWord(d, { weekday: 'long' }), month = dateWord(d, { month: 'long' }), number = root.lang === 'de' ? `${d.getDate()}.` : d.getDate();
    Rekta.roll($('#clock-time'), hhmm(d)); Rekta.roll($('#clock-date'), `${dateWord(d, { weekday: 'short' })} ${number} ${dateWord(d, { month: 'short' })}`);
    $('#clock').setAttribute('aria-label', tx`${hhmm(d)}, ${day} ${number} ${month}: this month`);
    Rekta.roll($('#lock-time'), hhmm(d)); Rekta.roll($('#lock-date'), `${day}, ${number} ${month}`);
    const first = (new Date(d.getFullYear(), d.getMonth(), 1).getDay() + 6) % 7, days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const cells = [...Array(first).fill('<td></td>'), ...Array.from({ length: days }, (_, i) => (i + 1 === d.getDate() ? `<td aria-current="date">${i + 1}</td>` : `<td>${i + 1}</td>`))];
    while (cells.length % 7) cells.push('<td></td>');
    const rows = Array.from({ length: cells.length / 7 }, (_, r) => `<tr>${cells.slice(r * 7, r * 7 + 7).join('')}</tr>`).join('');
    $('#month').innerHTML = `<caption>${month} ${d.getFullYear()}</caption><thead><tr>${DAYS.map((name) => `<th scope="col" abbr="${name}">${name.slice(0, 2)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody>`;
  }
  paintClock(); setInterval(paintClock, 15000);
  // A control holds its press tint while what it opened is open (aria-expanded); menu() writes it, the page does here.
  $('#clock-cal').addEventListener('toggle', (e) => { $('#clock').setAttribute('aria-expanded', String(e.newState === 'open')); if (e.newState === 'open') Rekta.place($('#clock-cal'), $('#clock')); });
  // The volume keys: the level in a toast, or for a moment in place of the clock (indicate()); one form at a time.
  let volume = 0.6, levelIn = 'toast';
  const level = document.createElement('span');
  level.className = 'level';
  level.innerHTML = '<span class="level-icon"></span><span class="rk-meter"></span><b></b>';
  function setVolume(v, { show = true } = {}) {
    volume = Math.round(Math.max(0, Math.min(1, v)) * 10) / 10;
    $('#qs-vol').value = volume * 100;
    $('#qs-vol').dispatchEvent(new Event('input', { bubbles: true }));
    if (!show) return;
    const pct = tx`${Math.round(volume * 100)}%`, glyph = volume ? 'speaker' : 'speaker-muted';
    if (levelIn === 'toast') { toasts.level('volume', volume, { icon: glyph }); return; }
    level.firstChild.replaceChildren(Rekta.icon(glyph));
    level.children[1].style.setProperty('--rk-v', volume);
    level.lastChild.textContent = pct;
    Rekta.indicate($('#clock'), level);
    $('#level-said').textContent = tx`volume ${pct}`;
  }
  $('#vol-down').addEventListener('click', () => setVolume(volume - 0.1));
  $('#vol-up').addEventListener('click', () => setVolume(volume + 0.1));
  $$('input[name=level-in]').forEach((r) => r.addEventListener('change', () => { levelIn = r.value; }));
  // The desktop's ground (docs/shell.md): plain, the picture "sky" (it brings its accent, rose or himmel: site.css), or one of yours. A picture is measured as Rekta
  // advises, as seen in the theme on screen (laid over its ground); one the advice speaks against gets a hint, said
  // politely too, and stays. Every choice counts, and a read or a measure that a later choice overtook gives up.
  let yourGround = null, choice = 0, measured = Promise.resolve();
  const groundHint = $('#ground-hint');
  const onScreen = (name) => { probe.style.color = `var(--rk-${name})`; return getComputedStyle(probe).color; };
  async function asSeen(url, bg) {
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0);
    return C.groundSamples(g.getImageData(0, 0, c.width, c.height));
  }
  function say(words) { groundHint.textContent = words; groundHint.hidden = !words; $('#ground-said').textContent = words; }
  async function setGround(kind) {
    const mine = ++choice, url = { sky: ROOT + 'sky.webp', yours: yourGround }[kind];
    $('#screen').style.setProperty('--screen-ground', url ? `url("${url}")` : 'none'); say('');
    const desk = $('#screen');
    $('#sky-accent').hidden = kind !== 'sky';
    if (kind === 'sky') desk.dataset.accent = $('input[name=sky-accent]:checked').value; else desk.removeAttribute('data-accent');
    if (!url) return;
    const theme = Object.fromEntries(['bg', 'glass', 'text-primary', 'text-quiet'].map((n) => [n, onScreen(n)]));
    let r = null;
    try { const s = await asSeen(url, theme.bg); r = C.groundCheck(s.bands, s.cells, theme); } catch { /* not a picture: said below */ }
    if (mine !== choice) return;
    if (!r) say(tx`This file is not a picture this page can show.`);
    else if (!r.ok) say(!r.calm && !r.grey ? tx`This picture is busy and tints the glass; glass and text stay readable.` : !r.calm ? tx`This picture is busy; glass and text stay readable.` : tx`This picture tints the glass; text stays readable.`);
  }
  $$('input[name=sky-accent]').forEach((r) => r.addEventListener('change', () => { $('#screen').dataset.accent = r.value; }));
  $$('input[name=desk-ground]').forEach((r) => r.addEventListener('change', () => { measured = setGround(r.value); }));
  $('#ground-choose').addEventListener('click', () => $('#ground-file').click());
  // Read as a data URL: the page's policy takes pictures from itself and data: only.
  $('#ground-file').addEventListener('change', (e) => {
    const file = e.target.files[0], reader = new FileReader();
    if (!file) return;
    const mine = ++choice;
    e.target.value = '';
    reader.onload = () => {
      if (mine !== choice) return;
      yourGround = reader.result; $('#ground-yours').disabled = false; $('#ground-yours').checked = true; measured = setGround('yours');
    };
    reader.readAsDataURL(file);
  });
  $('#qs-vol').addEventListener('input', (e) => { if (e.isTrusted) volume = +e.target.value / 100; });
  // In the background: one control for the programs without a window, each with its own menu as a second level.
  let playing = true;
  Rekta.menu($('#sb-bg'), $('#bg-menu'), {
    onSelect(item) {
      const act = item.dataset.act;
      if (act === 'pause') { playing = !playing; item.lastChild.textContent = playing ? tx`pause` : tx`play`; $('use', item).setAttribute('href', `#rk-i-${playing ? 'pause' : 'play'}`); $('#bg-menu .rk-menu-key').textContent = playing ? tx`playing` : tx`paused`; }
      const said = { previous: tx`Music: the track before.`, next: tx`Music: the next track.`, pause: playing ? tx`Music plays again.` : tx`Music paused.`, sync: tx`Sync: everything is up to date.`, folder: tx`Sync: the folder opens in Files.` }[act];
      if (said) toasts.show(said, { key: 'background' });
      if (act === 'folder') toFront('files');
    },
  });
  // The notification centre: newest on top, each removable by its button, Delete or a swipe, every removal undone.
  const centre = $('#centre'), CENTRE = centre.innerHTML;
  let upload = 20;
  function paintCentre() {
    const n = $$(':scope > li', centre).length;
    const all = $('#centre-all'), lost = !n && document.activeElement === all;
    $('#centre-none').hidden = n > 0; all.hidden = !n;
    if (lost) centreRemove.focusBefore();
    const count = $('#sb-count');
    if (count.textContent !== String(n)) Rekta.tileUpdate($('#sb-notes'), () => { count.textContent = n; });
  }
  function dismiss(items, left) {
    const where = items.map((li) => [li, li.nextElementSibling]);
    const label = items.length === 1 ? tx`Dismissed “${$('b', items[0]).textContent}”` : tx`Dismissed ${items.length} notifications`;
    let first = true;
    hist.do({
      label,
      run: async () => {
        const gone = first && left;
        first = false;
        const anims = gone ? [] : await Promise.all(items.map((li) => Rekta.leave(li)));
        Rekta.reflow(centre, () => { items.forEach((li) => li.remove()); anims.forEach((a) => a && a.cancel()); paintCentre(); }, { size: false, items: $$(':scope > li', centre).filter((li) => !items.includes(li)) });
      },
      undo: () => {
        Rekta.reflow(centre, () => {
          for (const [li, next] of where.slice().reverse()) { li.removeAttribute('style'); if (next && next.isConnected) next.before(li); else centre.append(li); }
          paintCentre();
        }, { size: false });
        items.forEach(Rekta.enter);
      },
    });
  }
  const centreRemove = Rekta.removable(centre, { onRemove: (li, { left }) => dismiss([li], left) });
  $('#centre-all').addEventListener('click', () => dismiss($$(':scope > li', centre), false));
  // A tap on a row, not on its button, hints at the swipe nobody can see: the row moves the way it would go.
  centre.addEventListener('click', (e) => {
    const li = e.target.closest('#centre > li');
    if (li && !e.target.closest('button, a')) Rekta.nudge(li, getComputedStyle(centre).direction === 'rtl' ? 'left' : 'right');
  });
  function arrive({ pic = '', icon: glyph = '', title, text }) {
    const li = document.createElement('li');
    const away = tx`dismiss`;
    li.innerHTML = `<span class="centre-text"><b></b><span></span></span><span class="rk-meta centre-time"></span><button class="rk-btn rk-btn--icon rk-btn--quiet" type="button" data-rk-remove aria-label="${away}" data-rk-tip="${away}"></button>`;
    li.prepend(pic ? Object.assign(document.createElement('img'), { className: 'rk-picture', alt: '', src: pictureOf(pic) }) : Rekta.icon(glyph));
    $('b', li).textContent = title; $('.centre-text > span', li).textContent = text; $('.centre-time', li).textContent = hhmm(new Date());
    $('[data-rk-remove]', li).append(Rekta.icon('close'));
    Rekta.reflow(centre, () => centre.prepend(li), { size: false });
    Rekta.enter(li);
    paintCentre();
    return li;
  }
  const MESSAGES = [tx`Are we still on for 3?`, tx`I moved the review to the small room.`, tx`Tagged. Thank you!`];
  let said = 0;
  $('#n-message').addEventListener('click', () => {
    const text = MESSAGES[said++ % MESSAGES.length];
    arrive({ pic: 'ana', title: 'Ana Ruiz', text });
    toasts.show(text, { key: `message-${said}`, edge: true, title: 'Ana Ruiz', picture: pictureOf('ana'), open: () => { toFront('chat'); home.goTo('system'); } });
  });
  $('#n-backup').addEventListener('click', () => {
    const li = arrive({ icon: 'download', title: tx`Backup`, text: tx`The backup is complete: 412 files saved.` });
    toasts.show(tx`The backup is complete: 412 files saved.`, { key: 'backup', edge: true, title: tx`Backup`, icon: 'download', open: () => $('[data-rk-remove]', li).focus() });
  });
  $('#sb-notes').addEventListener('click', () => { const b = $('#centre [data-rk-remove]'); if (b) b.focus(); else $('#centre-none').scrollIntoView({ block: 'nearest' }); });
  setInterval(() => {
    const bar2 = $('#upload-bar');
    if (!bar2 || !live() || upload >= 100) return;
    upload = Math.min(100, upload + 10); bar2.value = upload;
    if (upload >= 100) { const t = $('#upload-tag'); t.dataset.status = 'success'; t.textContent = WORD.success; bar2.remove(); }
  }, 1500);
  paintCentre();
  // Quick settings: a side panel from the trailing edge; a group gives its place to the list it opens.
  const quick = $('#quick-panel'), quickIn = Rekta.inPlace(quick);
  $('#qs-dark').addEventListener('change', (e) => prefs.set('theme', e.target.checked ? 'dark' : 'light'));
  $('#sb-quick').addEventListener('click', () => { $('#qs-dark').checked = darkNow(); quick.showModal(); $('#sb-quick').setAttribute('aria-expanded', 'true'); });
  quick.addEventListener('close', () => { quickIn.reset(); $('#sb-quick').setAttribute('aria-expanded', 'false'); });
  for (const [name, out] of [['qs-net', '#qs-net-v'], ['qs-out', '#qs-out-v']]) {
    $$(`[name=${name}]`).forEach((r) => r.addEventListener('change', () => { $(out).textContent = r.selectedOptions ? r.selectedOptions[0].textContent : r.parentElement.textContent; quickIn.back(); }));
  }
  // Opener tiles: the area is switched in its level, and the tile's state word follows.
  for (const [tile, input] of [['#qs-bt-tile', '#qs-bt'], ['#qs-mic-tile', '#qs-mic']]) {
    const t = $(tile), name = t.querySelector('.rk-opener-name').textContent;
    $(input).addEventListener('change', (e) => {
      const word = e.target.checked ? tx`on` : tx`off`;
      t.querySelector('.rk-opener-state').textContent = word;
      t.setAttribute('aria-label', `${name}, ${word}`);
    });
  }
  // The session: lock, switch, sign out, restart, power off; a choice, not a question.
  $('#session-open').addEventListener('click', () => $('#session').showModal());
  $('#session').addEventListener('close', () => {
    const v = $('#session').returnValue;
    if (v === 'lock' || v === 'switch' || v === 'out') lockScreen();
    else if (v === 'restart' || v === 'off') toasts.show(tx`Nothing restarts here: this desktop only shows how.`, { key: 'session' });
  });
  // Locking: the windows step back, then the lock screen comes from above, whole, as a sheet does.
  const behind = () => [$('#desk'), bar];
  const steppedBack = () => ({ transform: `scale(${tok.number('--rk-step-back-scale')})`, filter: `brightness(${tok.number('--rk-step-back-brightness')})` });
  async function lockScreen() {
    const d = tok.ms('--rk-duration-part'), to = steppedBack();
    const back = behind().map((el) => el.animate([{ transform: 'none', filter: 'none' }, to], { duration: d, easing: tok.value('--rk-ease-base'), fill: 'forwards' }));
    await Promise.all(back.map((a) => a.finished.catch(() => {})));
    behind().forEach((el) => { el.inert = true; });
    $('#lock').hidden = false;
    $('#lock').animate([{ opacity: 0, transform: `translateY(-16px)` }, { opacity: 1, transform: 'none' }], { duration: tok.ms('--rk-duration-part'), easing: tok.value('--rk-ease-landing') });
    back.forEach((a) => a.cancel());
    lockForm.clear(); $('#lock-pw').value = ''; $('#lock-pw').focus({ preventScroll: true });
  }
  const lockForm = Rekta.form($('#lock-form'), {
    validators: { 'lock-pw': (v) => (v ? null : tx`Type the password. Any will do here.`) },
    async onSubmit() {
      $('#lock-dots').hidden = false;
      await wait(1500);
      $('#lock-dots').hidden = true;
      // Signed in: the lock screen leaves as a sheet does, and the windows come forward when it is turn-overlap out.
      const d = tok.ms('--rk-duration-quick'), easing = tok.value('--rk-ease-out');
      const leaving = $('#lock').animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-16px)' }], { duration: d, easing, fill: 'forwards' });
      behind().forEach((el) => el.animate([steppedBack(), { transform: 'none', filter: 'none' }], { duration: tok.ms('--rk-duration-part'), delay: d * tok.number('--rk-turn-overlap'), easing: tok.value('--rk-ease-base'), fill: 'backwards' }));
      await leaving.finished.catch(() => {});
      $('#lock').hidden = true; leaving.cancel();
      behind().forEach((el) => { el.inert = false; });
      $('#session-open').focus({ preventScroll: true });
      toasts.show(tx`Welcome back, Ada.`, { key: 'session' });
    },
  });
  $('#lock-switch').addEventListener('click', () => toasts.show(tx`Ada is the only account on this desktop.`, { key: 'session' }));
  // A question of the system: it grows out of this page's own app bar.
  const isRight = async (secret) => { await wait(900); return secret === 'rekta' ? '' : tx`That password is not right.`; };
  const install = { who: 'Software', what: tx`Install apps`, text: tx`Affects 3 packages. The password here is “rekta”.`, check: isRight };
  const setClock = { who: tx`Date and time`, what: tx`Set the clock for everyone`, text: tx`The password here is “rekta”.`, secret: tx`password`, people: [{ value: 'ada', label: 'Ada' }, { value: 'grace', label: 'Grace' }], check: isRight };
  const sayAnswer = (allowed) => toasts.show(allowed ? tx`Allowed. Nothing was changed here.` : tx`Denied. Nothing was changed.`, { key: 'session' });
  $('#ask-one').addEventListener('click', async () => sayAnswer(await Rekta.question(install)));
  $('#ask-two').addEventListener('click', async () => { const answers = await Promise.all([install, setClock].map(Rekta.question)); sayAnswer(answers.some(Boolean)); });
  // The recent stack: the running programs, the last used first; the one before the current one has focus, so one
  // press switches back. A press or Enter brings it to the front; Escape closes and nothing changes.
  const recent = $('#recent');
  $('#recent-open').addEventListener('click', () => {
    if (!desk.used.length) { toasts.show(tx`Nothing is running.`, { key: 'recent' }); return; }
    paintRunning($('#recent-tiles'), desk.used);
    recent.showModal();
    const tiles = $$('#recent-tiles > .rk-tile');
    (tiles[1] || tiles[0]).focus();
  });
  recent.addEventListener('click', (e) => {
    const t = e.target.closest('.rk-tile');
    if (t) { recent.close(); toFront(t.dataset.app); } else if (e.target === recent) recent.close();
  });
  // All apps: a launch tile opens its program on the desktop; a preview tile brings it to the front.
  const openApp = (id) => { toFront(id); router.navigate('home').then(() => home.goTo('system')); };
  $('#apps-grid').addEventListener('click', (e) => { const t = e.target.closest('[data-app]'); if (t) openApp(t.dataset.app); });
  $('#apps-running').addEventListener('click', (e) => { const t = e.target.closest('[data-app]'); if (t) openApp(t.dataset.app); });
  $('#apps-fills').addEventListener('change', (e) => { $('#apps-grid').dataset.rkFills = e.target.checked ? 'content' : 'plain'; });
  paintDesk();
  function resetSystem() {
    for (const b of $$('.rk-ab-run', bar)) if (!['notes', 'chat'].includes(b.dataset.app)) b.remove();
    bar.prepend(...['notes', 'chat'].map((id) => runOf(id) || runButton(id)));
    desk = deskStart(); paintDesk();
    centre.innerHTML = CENTRE; pictures(centre); upload = 20; paintCentre();
    job = { run: 0, state: 'running' }; paintJob();
    $('#apps-fills').checked = true; $('#apps-grid').dataset.rkFills = 'content';
    if (!$('#lock').hidden) { $('#lock').hidden = true; behind().forEach((el) => { el.inert = false; }); }
    yourGround = null; $('#ground-yours').disabled = true; $('input[name=desk-ground][value=plain]').checked = true; $('input[name=sky-accent][value=rose]').checked = true; measured = setGround('plain');
  }

  /* ---------- sheet and reset ---------- */
  const sheet = $('#sheet');
  $('#reset').addEventListener('click', () => sheet.showModal());
  sheet.addEventListener('close', () => {
    if (sheet.returnValue !== 'reset') return;
    toasts.dismiss();
    ORDER.forEach((n) => banner.set(n, false)); paintState();
    compTable.clear(); $$('#comp-body tr[data-archived]').forEach((r) => r.removeAttribute('data-archived')); clearComp(); pick.clear(); logList.clear();
    const order = new Map(STEP_ORDER.map((n, i) => [n, i])); $$('#steps > li').sort((a, b) => order.get(a.querySelector('b').textContent) - order.get(b.querySelector('b').textContent)).forEach((li) => $('#steps').appendChild(li));
    hist.clear(); agentNote(NOTE.title, NOTE.by); $('#ag-log').replaceChildren(); agentState('', IDLE, tx`not started yet`);
    $('#lv-feed').checked = true; $('#lv-online').checked = true; feed.offline(false);
    tokTable.clear(); $('#tok-q').value = ''; tokGroup.set(() => false); tokFilter({ write: false });
    customAccent = null; window.siteAccent(null); store.set('rekta-site-accent-def', null); prefs.set('accent', 'product');
    $('#launcher-fills').checked = true; $('#launcher').dataset.rkFills = 'content';
    $('#a-name').value = ''; $('#a-light').value = ''; $('#a-dark').value = ''; accentForm.clear(); accentGuard.clean();
    presses = 0; $('#presses').textContent = '0'; seen.clear(); seen.add(home.current ? home.current.id : 'overview'); paintSeen(); $$('[data-pinned]', liveTiles).forEach((t) => t.remove()); pins = 0; paintPins();
    facets.select(0);
    $('#text-size').value = 100; $('#text-size').dispatchEvent(new Event('input', { bubbles: true }));
    $('#builder').reset(); build(); tokenFind.set(null); $('#files').replaceChildren(); $('#files').hidden = true;
    paintAccent(); resetSystem();
    toasts.show(tx`Demo reset. Everything is back at the start.`, { key: 'reset' });
  });

  paintState();
  paintAccent();
  paintSeen();
  requestAnimationFrame(() => { measure(); env(); });
  window.site = { app, router, home, facets, toasts, banner, hist, pwa: app2, lineChart, barChart, compTable, pick, files, steps, logList, feed, tokenFind, tokTable, tokSplit, palette, accentForm, accentGuard, screenBar, quickIn, centreRemove, lockForm, desk: () => desk, ground: () => measured };
})();
