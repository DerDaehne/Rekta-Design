#!/usr/bin/env node
// Clicks through the showcase (_site/) in Chromium and checks the behaviour contract: places, back and focus,
// going to a place, the panorama's keys and wheel, selection by a press, tables, filters, the split, menus, the palette, toasts,
// the banner, forms and their guard, prefs, sheets, a phone, and reduced motion.
// Needs Playwright, which the repository does not depend on:
//   PLAYWRIGHT=/path/to/playwright/index.mjs node test/smoke.mjs     (default: import 'playwright')
// Run node scripts/build-site.mjs first. Screenshots go to site-shots/. Exit 1 on any failed check or page error.
// The checks stand in named blocks, each on pages of its own, so any of them runs alone and in any order:
//   --only a,b   these blocks, in this order
//   --part 2/6   one of six parts of about equal time
//   --jobs 3     everything here, in three processes at once
//   --list       the workflow's parts and that they hold every block once, without a browser

import { fork } from 'node:child_process';
import { createReadStream, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, '_site'), shots = join(root, 'site-shots');
mkdirSync(shots, { recursive: true });

const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  try {
    let file = join(out, normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (file !== out && !file.startsWith(out + sep)) throw new Error('outside');
    if (statSync(file).isDirectory()) file = join(file, 'index.html');
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
    createReadStream(file).pipe(res);
  } catch { res.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.on('listening', r));
const site = `http://127.0.0.1:${server.address().port}/`, base = `${site}example/`;      // the whole showcase is the site's example place

let chromium, browser;
const errors = [], failures = [], blocks = [];
let passed = 0, running = '';
// A block needs nothing another one left behind; what it leaves open is closed after it. The seconds are what it took when
// measured: they only share the blocks out among the parts, so a new one may guess.
const block = (name, seconds, run) => blocks.push({ name, seconds, run });
function ok(cond, what, detail = '') { if (cond) passed += 1; else failures.push(`${running}: ${what}${detail !== '' ? ` (${detail})` : ''}`); }
// A run that breaks off still says what had failed before.
process.on('uncaughtException', (e) => { console.log(`BROKEN OFF in ${running} after ${passed} checks passed${failures.length ? `; FAILED:\n  ${failures.join('\n  ')}` : ''}`); console.error(e); process.exit(1); });
// A fixed wait ends only once the motion it was meant to outlast has ended, however late a busy machine runs it. Motion
// that stands still, never ends or is slowed on purpose (3 s and more) is not waited for, so mid-motion reads stay. Waiting
// for motion must not hide that it has become slow: one that says it takes longer than any of ours is an error, on any machine
// (from 3 s on it is not waited for, so the check that reads its end says so).
// In the page the same wait is outlast(ms), for a check that changes and reads there.
// And it ends early once nothing is due any more in the time it was given: no timer, no frame, no motion, no scrolling. What
// would only have been waited out is not. Time itself (a pause between two presses, a clock) is waited for with p.pass(ms).
const LONGEST_MOTION = 1200;
async function outlast(p) {
  p.on('console', (m) => { if (m.text().startsWith('overlong motion') && !errors.includes(m.text())) errors.push(m.text()); });
  await p.addInitScript((longest) => {
    const real = { set: window.setTimeout.bind(window), clear: window.clearTimeout.bind(window), every: window.setInterval.bind(window), frame: window.requestAnimationFrame.bind(window), unframe: window.cancelAnimationFrame.bind(window) };
    const after = (ms) => new Promise((r) => real.set(r, ms));
    const due = new Map(), frames = new Set();
    let scrolled = -Infinity;
    window.setTimeout = (fn, ms = 0, ...args) => {
      const run = () => { real.clear(id); if (due.delete(id)) fn(...args); }, id = real.set(run, ms);
      due.set(id, { at: performance.now() + (+ms || 0), run }); return id;
    };
    window.clearTimeout = (id) => { due.delete(id); real.clear(id); };
    window.setInterval = (fn, ms, ...args) => { const id = real.every((...x) => { due.get(id).at = performance.now() + ms; fn(...x); }, ms, ...args); due.set(id, { at: performance.now() + ms }); return id; };
    window.clearInterval = window.clearTimeout;
    window.requestAnimationFrame = (fn) => { const id = real.frame((t) => { frames.delete(id); fn(t); }); if (fn.name !== 'count') frames.add(id); return id; };      // the showcase counts its frames for ever
    window.cancelAnimationFrame = (id) => { frames.delete(id); real.unframe(id); };
    addEventListener('scroll', () => { scrolled = performance.now(); }, { capture: true, passive: true });
    const painted = () => Promise.race([new Promise((r) => real.frame(() => real.set(r))), after(1000)]);
    const moving = () => document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.getComputedTiming().endTime < 3000);
    window.quiet = async (ms) => {
      const end = performance.now() + ms;
      // four frames in a row, so that an observer's answer to the last change, and the motion it starts, are seen
      for (let still = 0; still < 4 && performance.now() < end; await painted()) {
        const busy = frames.size || performance.now() - scrolled < 100 || moving().length || [...due.values()].some((x) => x.at <= end);
        still = busy ? 0 : still + 1;
      }
    };
    // The arrival of a page no check looks at: its motions at their end and its timers of the next ms run at once.
    window.arrive = async (ms) => {
      const end = performance.now() + ms;
      for (let round = 0; round < 4; round += 1) {
        moving().forEach((a) => a.finish());
        [...due.values()].filter((x) => x.run && x.at <= end).sort((x, y) => x.at - y.at).forEach((x) => x.run());
        await painted();
      }
    };
    window.outlast = async (ms) => { await window.quiet(ms); await window.motionEnds(); };
    window.motionEnds = async () => {
      // three rounds: what one motion starts as it ends; not for ever, a live page is never wholly still
      for (let round = 0; round < 3; round += 1) {
        await painted();
        const ends = (a) => a.effect.getComputedTiming().endTime, moving = document.getAnimations().filter((a) => a.playState === 'running' && a.effect && ends(a) < 3000);
        if (!/--rk-duration-/.test(document.documentElement.style.cssText)) moving.filter((a) => ends(a) > longest).forEach((a) => console.warn(`overlong motion: ${a.animationName || a.transitionProperty || 'script'} on ${a.effect.target.className} takes ${ends(a)} ms`));
        if (!moving.length) return;
        await Promise.race([Promise.allSettled(moving.map((a) => a.finished)), after(3000)]);
      }
    };
  }, LONGEST_MOTION);
  const wait = p.waitForTimeout.bind(p);
  p.pass = async (ms) => { await wait(ms); await p.evaluate(() => window.motionEnds()).catch(() => {}); };
  p.waitForTimeout = async (ms) => {
    if (ms < 50) return wait(ms);      // the pace of a gesture
    await p.evaluate((t) => window.outlast(t), ms).catch(() => wait(ms));      // a page on its way elsewhere has nothing to look at
  };
  return p;
}
async function open(opts = {}, path = '') {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', reducedMotion: 'no-preference', ...opts });
  const p = await outlast(await ctx.newPage());
  if (process.env.SMOKE_CPU) {      // a busy runner, here: a press may take it longer than the 30s a browser is otherwise given
    await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: +process.env.SMOKE_CPU });
    p.setDefaultTimeout(180000);
  }
  const tag = `${opts.viewport ? opts.viewport.width : 1440}${opts.reducedMotion === 'reduce' ? '/reduced' : ''}`;
  p.on('pageerror', (e) => errors.push(`${tag}: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag} console: ${m.text()}`); });
  p.close = () => ctx.close();      // the page's own context goes with it, or every page opened stays in the browser's memory
  await p.goto(base + path);
  await p.evaluate(async () => { await document.fonts.ready; await window.arrive(1400); });
  await p.waitForTimeout(1400);
  return p;
}
const visible = (p, place) => p.evaluate((n) => !document.querySelector(`[data-rk-place="${n}"]`).hidden, place);
const focused = (p) => p.evaluate(() => { const a = document.activeElement; return a.id || a.dataset.name || a.className || a.tagName; });
const text = async (p, sel) => { const el = await p.$(sel); return el ? (await el.textContent()).trim() : '(none)'; };
const toast = (p) => text(p, '.rk-toast:not([data-rk-phase]) .rk-toast-msg');
// A toast whose action the test presses stands long enough for a busy machine to reach it; restore it once pressed.
const holdToasts = (p) => p.evaluate(() => document.documentElement.style.setProperty('--rk-duration-toast', '600000ms'));
const restoreToasts = (p) => p.evaluate(() => document.documentElement.style.removeProperty('--rk-duration-toast'));
const isOpen = (p, sel) => p.evaluate((s) => document.querySelector(s).matches(':popover-open'), sel);
// Waits until cond() holds (polling, up to ms) and says whether it did: a busy runner gets there, just later.
const until = async (p, cond, ms = 2000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) if (await cond()) return true;
  return !!(await cond());
};
// Something that stands for a second or two may have gone before a press on a busy machine returns. So the page itself looks
// for it at every change: watchFor(cond) before the press, cond running in the page, then cameUp() says whether it came.
const watchFor = (p, cond) => p.evaluate((src) => {
  const holds = (0, eval)(`(${src})`);
  window.cameUp = false;
  new MutationObserver((_, o) => { if (holds()) { window.cameUp = true; o.disconnect(); } }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
}, String(cond));
const cameUp = (p) => until(p, () => p.evaluate(() => window.cameUp));
// A place has arrived once it alone shows and nothing moves any more, however long a busy machine takes.
const arrived = (p, place) => until(p, () => p.evaluate((n) => { const shown = [...document.querySelectorAll('[data-rk-place]:not([hidden])')]; return shown.length === 1 && shown[0].dataset.rkPlace === n && !document.querySelector('[data-rk-turn]'); }, place), 15000);
// The checks hold and play the parts' CSS animations to read them at a set time. An animation a script has touched outlives
// its rule in older Chromium (seen in 141; 156 cancels it, as the standard asks) and would lie over the next motion.
// So here a turn is followed by cancelling what the element's rule no longer names: nothing, where the engine did it.
const heldTurns = (p) => p.evaluate(() => {
  const named = (a) => getComputedStyle(a.effect.target).animationName.split(', ').includes(a.animationName);
  const drop = () => document.getAnimations().filter((a) => a.animationName && !a.effect.pseudoElement && !named(a)).forEach((a) => a.cancel());
  const then = (change) => (...given) => { const done = change(...given); drop(); return done && done.then(drop); };
  window.heldTurn = { leave: then(Rekta.turn.leave), enter: then(Rekta.turn.enter), finish: then(Rekta.turn.finish) };
  // Runs a change with its motions held, reads at set shares of their way and after its whole length, however slow the frames are.
  window.turnHeld = async (place, way, options, read) => {
    const done = window.heldTurn[way](place, options);
    const runs = place.getAnimations({ subtree: true }).filter((a) => /^rk-(rise|leave)/.test(a.animationName));
    const readAt = (share) => {
      runs.forEach((a) => { const t = a.effect.getTiming(); a.pause(); a.currentTime = t.delay + t.duration * share; });
      read();
    };
    [0, 0.5, 0.9].forEach(readAt);
    // Real time passes too, up to just before the timer that ends a leaving change: a hold lifted early is seen.
    const whole = Math.max(0, ...runs.map((a) => a.effect.getComputedTiming().endTime));
    await new Promise((r) => setTimeout(r, whole - 20));
    [0, 0.9].forEach(readAt); // a part that comes is furthest out at the start, one that goes at the end
    runs.forEach((a) => a.finish());
    await done;
    return runs.length > 0;
  };
});
// A place called up (motion.md): drives Rekta.turn on places of its own and reads what each part is given and where it
// goes. The motions are read at a set time, not in the frames of a busy machine.
async function calledPlace(p) {
  await heldTurns(p);
  const run = (dir) => p.evaluate(async (dir) => {
    const tok = Rekta.tokens, ms = (n) => tok.ms(n), css = 'position:fixed;inset:0;overflow:hidden;background:var(--rk-bg);z-index:5';
    const make = (called, html) => { const m = document.createElement('main'); m.className = 'rk-place'; m.dataset.rkPlace = 't'; m.dir = dir; m.style.cssText = css; if (called) m.setAttribute('data-rk-called', ''); m.innerHTML = html; document.body.append(m); return m; };
    const tiles = (n) => `<div class="rk-tiles">${'<a class="rk-tile" href="#">t</a>'.repeat(n)}</div>`;
    const start = () => make(true, `<h1 class="rk-title">A place</h1><div class="rk-search"><input class="rk-input" type="search" aria-label="find"></div>${tiles(2)}<h2 class="rk-group">one</h2><p>a</p><section><h2 class="rk-group">two</h2><p>b</p></section><h2 class="rk-group">three</h2><p>c</p><h2 class="rk-group">four</h2><p>d</p>`);
    const plain = () => make(false, `<h1 class="rk-title">Before</h1>${tiles(2)}`);
    const num = (el, n) => parseFloat(el.style.getPropertyValue(n));
    const units = (m) => [...m.querySelectorAll('[data-rk-turn]')];
    // each part: its kind, delay, time, the names of its animations, and where it stands at the start and the end of them
    const read = (m) => units(m).map((el) => {
      const anims = el.getAnimations().filter((a) => /^rk-/.test(a.animationName)), at = (pick) => { anims.forEach((a) => { a.pause(); a.currentTime = pick(a.effect.getComputedTiming()); }); const s = getComputedStyle(el), x = new DOMMatrix(s.transform), move = s.translate === 'none' ? [0, 0] : s.translate.split(' ').map(parseFloat); return [x.m41 + move[0], x.m42 + (move[1] || 0), +s.opacity, x.m13].map((v) => +v.toFixed(2)); };
      const from = at(() => 0), to = at((c) => c.endTime - 0.001);
      anims.forEach((a) => { a.currentTime = 0; a.play(); });
      return { el: el.className.split(' ')[0] || el.localName, kind: el.dataset.rkTurn, at: num(el, '--_rk-turn-delay'), d: num(el, '--_rk-turn-duration'), fade: num(el, '--_rk-turn-fade'), ease: [...new Set(anims.map((a) => (a.effect.getKeyframes()[0].easing)))].join('|'), names: anims.map((a) => a.animationName).sort().join(), from, to };
    });
    const rec = { rtl: dir === 'rtl', want: { long: ms('--rk-duration-whole'), short: ms('--rk-duration-small'), quick: ms('--rk-duration-quick'), press: ms('--rk-duration-press'), greet: ms('--rk-duration-greet'), far: tok.px('--rk-arrive-distance'), nudge: tok.px('--rk-nudge-distance'), landing: tok.value('--rk-ease-landing'), out: tok.value('--rk-ease-out') } };
    // called: the place before it gives way, its pressed tile last; then the place called up comes
    let home = plain(), m = start(); m.hidden = true;
    let going = heldTurn.leave(home, { called: true, pressed: home.querySelector('.rk-tile') });
    rec.aside = read(home); await going; rec.asideHidden = home.hidden;
    let coming = heldTurn.enter(m, { called: true });
    rec.rise = read(m); rec.arriving = m.getAttribute('data-rk-arriving'); await coming;
    rec.rest = { left: units(m).length, props: [...m.querySelectorAll('*')].filter((e) => /--_rk-turn|translate/.test(e.style.cssText)).length };
    // left: all at once, downwards; the place before it comes back
    going = heldTurn.leave(m, { back: true, called: true }); rec.leave = read(m); await going;
    coming = heldTurn.enter(home, { back: true, called: true }); rec.returns = read(home); await coming;
    // two pages of a place called up, forward and back
    const page = async (from, to, back) => { from.hidden = false; to.hidden = true; const o = { back, called: true, page: true }; const a = heldTurn.leave(from, o), gone = read(from); await a; const b = heldTurn.enter(to, o), comes = read(to); await b; return { gone, comes }; };
    const other = start(); rec.fwd = await page(m, other, false); rec.back = await page(other, m, true); other.remove();
    // sent away on its way in, and called back on its way out: from where it stands, with no picture of it anywhere else
    const stand = (u) => u.map((el) => { const s = getComputedStyle(el), x = new DOMMatrix(s.transform); return [x.m42, +s.opacity].map((v) => +v.toFixed(2)); });
    m.hidden = true; heldTurn.enter(m); let parts = units(m);
    parts.forEach((el) => el.getAnimations().forEach((a) => { a.pause(); a.currentTime = 120; }));
    rec.midIn = stand(parts); going = heldTurn.leave(m); rec.sentAway = read(m);
    parts.forEach((el) => el.getAnimations().forEach((a) => { a.pause(); a.currentTime = 60; }));
    rec.midOut = parts.map((el) => +(+getComputedStyle(el).opacity).toFixed(2)); rec.midOutY = parts.map((el) => { const s = getComputedStyle(el); return +(new DOMMatrix(s.transform).m42 + (parseFloat(s.translate.split(' ')[1]) || 0)).toFixed(2); });
    coming = heldTurn.enter(m); rec.calledBack = read(m); await coming;
    // a router of its own that kept a title standing for it: the place comes with its own title all the same
    m.hidden = true; home.hidden = false; await heldTurn.leave(home, { carry: home.querySelector('.rk-title') });
    coming = heldTurn.enter(m, { carry: m.querySelector('.rk-title') });
    rec.carried = { copies: [...document.body.children].filter((x) => x.getAttribute('aria-hidden') === 'true' && x.style.position === 'fixed').length, title: m.querySelector('.rk-title').dataset.rkTurn }; await coming;
    m.remove(); home.remove();
    return rec;
  }, dir);
  // Stacked, the search field stands above the content and comes with the title; the strip of sections keeps its wave.
  const size = p.viewportSize();
  const field = async (width, height) => { await p.setViewportSize({ width: 1000, height }); return p.evaluate(async (width) => {
    const m = document.createElement('main'); m.className = 'rk-place'; m.setAttribute('data-rk-called', ''); m.style.cssText = `position:fixed;inset:0 auto 0 0;width:${width}px;background:var(--rk-bg);z-index:5`;
    m.innerHTML = '<h1 class="rk-title" style="font-size:20px">A place</h1><div class="rk-search"><input class="rk-input" type="search" aria-label="find"></div><div class="rk-pivot"><button>one</button></div><h2 class="rk-group">one</h2><p>a</p><h2 class="rk-group">two</h2><p>b</p>';
    document.body.append(m); m.hidden = true;
    const coming = heldTurn.enter(m, { called: true });
    const at = (sel) => { const el = m.querySelector(sel); return parseFloat((el.closest('[data-rk-turn]') || el.querySelector('[data-rk-turn]') || el).style.getPropertyValue('--_rk-turn-delay')) / Rekta.tokens.ms('--rk-duration-greet'); };
    const waves = ['.rk-title', '.rk-search', '.rk-pivot', '.rk-group', 'p:last-child'].map(at).join();
    await coming; m.remove(); return waves;
  }, width); };
  const sizes = [await field(760, 481), await field(759, 481), await field(760, 480)];
  await p.setViewportSize(size);
  ok(sizes.join(' ') === '0,2,2,0,1 0,0,2,0,1 0,0,2,0,1', 'the search field of a place called up comes with the third wave, in a stacked place (narrow or low) with the title', sizes.join(' '));
  const all = (list, f) => list.length > 0 && list.every(f), brief = (list) => JSON.stringify(list.map((u) => [u.el, u.kind, u.at, u.d, u.from, u.to]));
  for (const r of [await run('ltr'), await run('rtl')]) {
    const w = r.want, side = r.rtl ? -1 : 1, where = r.rtl ? 'right to left' : 'left to right';
    const rises = (u) => u.kind === 'rise' && u.names === 'rk-rise,rk-rise-fade' && u.d === w.long && u.fade === w.short && u.ease === w.landing && u.from[2] === 0 && u.from[3] === 0 && !u.to[0] && Math.abs(u.to[1]) < 0.1;
    const leaves = (u) => u.kind === 'leave' && u.names === 'rk-leave,rk-leave-fade' && u.d === w.quick && u.ease === w.out && u.from[2] === 1 && u.to[2] === 0 && u.to[3] === 0;
    const waves = (list) => { const k = list.map((u) => u.at / w.greet), of = (name) => list.map((u, i) => (u.el === name ? k[i] : null)).filter((x) => x !== null).join(); return [of('rk-title'), of('rk-tile'), of('rk-group'), of('p'), of(list.find((u) => /rk-search|rk-input/.test(u.el))?.el)].join(' '); };
    ok(all(r.rise, (u) => rises(u) && u.from[0] === 0 && u.from[1] === w.far) && r.arriving === 'turned', `${where}: each part of a place called up rises arrive-distance from below over duration-whole, whole after duration-small, on ease-landing`, brief(r.rise));
    ok(waves(r.rise) === '0 0,0 1,2,3,3 1,2,3,3 2', `${where}: the title with the first section at once, then section by section a duration-greet apart, the fifth with the fourth, the search field with the third`, waves(r.rise));
    ok(r.carried.copies === 0 && r.carried.title === 'rise', `${where}: no title is carried into it`, JSON.stringify(r.carried));
    ok(r.rest.left === 0 && r.rest.props === 0, `${where}: nothing of the motion stays on a part`, JSON.stringify(r.rest));
    ok(all(r.leave, (u) => leaves(u) && u.at === 0 && !u.to[0] && Math.abs(u.to[1] - w.nudge) < 0.1), `${where}: it leaves all at once over duration-quick on ease-out, fading and going nudge-distance down`, brief(r.leave));
    ok(all(r.aside, (u) => leaves(u) && !u.to[0] && !u.to[1]) && r.asideHidden && r.aside.filter((u) => u.at).length === 1 && r.aside.some((u) => u.el === 'rk-tile' && u.at >= w.greet && u.at <= w.press), `${where}: the place before it fades where it stands, the pressed tile last, once it has sunk in`, brief(r.aside));
    ok(all(r.returns, (u) => u.kind === 'rise' && u.at === 0 && u.d === w.short && !u.from[0] && !u.from[1] && u.from[2] === 0), `${where}: the place before it comes back where it stood, by the fade alone`, brief(r.returns));
    ok(all(r.fwd.gone, (u) => leaves(u) && u.at === 0 && Math.abs(u.to[0] + side * w.far) < 0.1 && !u.to[1]) && all(r.fwd.comes, (u) => rises(u) && u.from[0] === side * w.far && u.from[1] === 0) && waves(r.fwd.comes) === waves(r.rise), `${where}: between two pages of it, the one that goes slides towards the leading edge, the next comes from the trailing side in the same waves`, brief(r.fwd.gone) + brief(r.fwd.comes));
    ok(all(r.back.gone, (u) => leaves(u) && Math.abs(u.to[0] - side * w.far) < 0.1) && all(r.back.comes, (u) => rises(u) && u.from[0] === -side * w.far && u.from[1] === 0), `${where}: back, both the other way`, brief(r.back.gone) + brief(r.back.comes));
    ok(r.midIn[0][0] > 1 && r.midIn[0][1] < 1 && all(r.sentAway, (u, i) => Math.abs(u.from[1] - r.midIn[i][0]) < 0.1 && Math.abs(u.from[2] - r.midIn[i][1]) < 0.02 && Math.abs(u.to[1] - r.midIn[i][0] - w.nudge) < 0.1 && u.at === 0 && u.d >= w.press && u.d < w.quick), `${where}: sent away on its way in, each part goes from where it stands, in the share of the time`, JSON.stringify(r.midIn) + brief(r.sentAway));
    ok(all(r.calledBack, (u, i) => u.kind === 'rise' && u.at === 0 && Math.abs(u.from[1] - r.midOutY[i]) < 0.1 && Math.abs(u.from[2] - r.midOut[i]) < 0.02 && Math.abs(u.to[1]) < 0.1 && Math.abs(u.d - w.long * (1 - r.midOut[i])) < 6), `${where}: called back on its way out, every part turns round at once from where it stands, in the share of the time that is left of its way`, JSON.stringify([r.midOutY, r.midOut]) + brief(r.calledBack));
  }
}
// The parts of one place called up: which wave each comes with where a section is not a plain heading, and what a leaving
// part keeps (its press, its tint) and gives up (the pointer).
async function calledWaves(p) {
  await p.evaluate(() => {
    window.calledUp = (html) => { const m = document.createElement('main'); m.className = 'rk-place'; m.setAttribute('data-rk-called', ''); m.style.cssText = 'position:fixed;inset:0;overflow:hidden;background:var(--rk-bg);z-index:50;padding:20px'; m.innerHTML = html; document.body.append(m); return m; };
    window.wavesOf = async (html) => {
      const m = window.calledUp(html); m.hidden = true; const coming = Rekta.turn.enter(m), greet = Rekta.tokens.ms('--rk-duration-greet');
      const waves = [...m.querySelectorAll('[data-want]')].map((el) => { const u = el.closest('[data-rk-turn]') || el.querySelector('[data-rk-turn]'), at = parseFloat(u.style.getPropertyValue('--_rk-turn-delay')) / greet; return at === +el.dataset.want ? '' : `${el.localName}.${el.className} "${el.textContent.slice(0, 12)}" ${at}, not ${el.dataset.want}`; }).filter(Boolean);
      await coming; m.remove(); return waves.join('; ');
    };
  });
  const title = '<h1 class="rk-title" data-want="0">A place</h1>', rest = '<h2 class="rk-group" data-want="1">one</h2><p data-want="1">a</p><h2 class="rk-group" data-want="2">two</h2><p data-want="2">b</p>';
  const first = { 'value pairs': '<dl class="rk-pairs" data-want="0"><div><dt>size</dt><dd>7</dd></div></dl>', folds: '<div class="rk-folds" data-want="0"><details><summary>more</summary></details></div>', 'a block of code': '<div class="rk-code" data-want="0"><pre>x</pre></div>', tiles: '<div class="rk-tiles" data-want="0"><a class="rk-tile" href="#">t</a></div>' };
  for (const [name, html] of Object.entries(first)) { const off = await p.evaluate((h) => window.wavesOf(h), title + html + rest); ok(off === '', `a place called up that begins with ${name}: a section of its own, the next with the wave after it`, off); }
  const outer = await p.evaluate((h) => window.wavesOf(h), `${title}<section><h2 class="rk-group" data-want="0">one</h2><p data-want="0">a</p><h2 class="rk-group" data-want="0">still one</h2><p data-want="0">b</p></section><section><h2 data-want="1">two</h2><p data-want="1">c</p></section>`);
  ok(outer === '', 'a section with two headings comes with one wave', outer);
  const boxed = await p.evaluate((h) => window.wavesOf(h), `${title}<h2 class="rk-group" data-want="0">one</h2><div style="border:1px solid" data-want="0"><h2>in a box</h2></div><p data-want="0">a</p><h2 class="rk-group" data-want="1">two</h2>`);
  ok(boxed === '', 'a heading inside a part that comes whole starts no section', boxed);
  const strip = await p.evaluate((h) => window.wavesOf(h), `<div class="rk-pivot" data-want="0"><button>one</button></div>${rest.replace(/"1"/g, '"0"').replace(/"2"/g, '"1"')}`);
  ok(strip === '', 'without a title the strip stands for it and comes with the first section', strip);
  await p.evaluate(() => { const m = window.calledUp('<div class="rk-tiles"><a class="rk-tile" id="left-by" href="#">one</a><a class="rk-tile" href="#">two</a></div>'); m.id = 'leaving'; });
  await p.hover('#left-by');
  const kept = await p.evaluate(async () => {
    const m = document.querySelector('#leaving'), tile = m.querySelector('#left-by'), other = tile.nextElementSibling, going = Rekta.turn.leave(m, { pressed: tile });
    const own = tile.getAnimations(), leaves = own.find((a) => a.animationName === 'rk-leave'); leaves.pause(); leaves.currentTime = 0;
    own.filter((a) => a.transitionProperty).forEach((a) => a.finish());
    const pose = new DOMMatrix(getComputedStyle(tile).transform).m11, sunk = Rekta.tokens.num ? Rekta.tokens.num('--rk-tile-press-scale') : parseFloat(Rekta.tokens.value('--rk-tile-press-scale'));
    const r = { pose, sunk, tint: [tile, other].map((el) => el.style.getPropertyValue('--_rk-tint') !== '').join(), pointer: [tile, other].map((el) => getComputedStyle(el).pointerEvents).join() };
    leaves.play(); await going; m.remove(); return r;
  });
  ok(kept.sunk < 1 && Math.abs(kept.pose - kept.sunk) < 0.001, 'the pressed part leaves out of its press', JSON.stringify(kept));
  ok(kept.tint === 'true,false' && kept.pointer === 'none,none', 'a leaving part takes no pointer, and the one the pointer rests on keeps its tint', JSON.stringify(kept));
}
// A place called up that turns round: midway sideways, for its own place only and until the next frame only, and while its
// list still scrolls, where each row has a `translate` of its own (elastic()).
async function calledRound(p) {
  await heldTurns(p);
  const round = await p.evaluate(async () => {
    const html = '<h1 class="rk-title">A place</h1><h2 class="rk-group">one</h2><p>a</p>', m = window.calledUp(html), other = window.calledUp(html), title = m.querySelector('h1');
    const quick = Rekta.tokens.ms('--rk-duration-quick'), short = Rekta.tokens.ms('--rk-duration-small'), press = Rekta.tokens.ms('--rk-duration-press'), at = (time) => title.getAnimations().forEach((a) => { a.pause(); a.currentTime = time; });
    const seen = (el = title) => { const s = getComputedStyle(el), x = new DOMMatrix(s.transform); return { x: x.m41, y: x.m42, o: +s.opacity }; }, time = (el, n) => parseFloat(el.style.getPropertyValue(n));
    const midway = (o) => { m.hidden = true; const coming = heldTurn.enter(m, o); at(90); return coming; };
    const side = { page: true }, r = { quick, short, press };
    midway(side); r.page = seen(); let going = heldTurn.leave(m, { ...side, back: true }); r.pageGone = seen();
    at(110); r.goes = seen(); let coming = heldTurn.enter(m, side); r.pageBack = seen(); r.fade = time(title, '--_rk-turn-fade'); await coming; await going;
    midway(side); going = heldTurn.leave(m, { ...side, back: true }); at(20); r.barelyGone = seen().o; coming = heldTurn.enter(m, side); r.floor = time(title, '--_rk-turn-fade'); await coming; await going;
    midway(); r.mid = seen().o; going = heldTurn.leave(other); r.otherTime = time(other.querySelector('h1'), '--_rk-turn-duration'); await going;
    midway(); heldTurn.finish(); await new Promise((done) => setTimeout(done, 30)); going = heldTurn.leave(m); r.later = { ...seen(), d: time(title, '--_rk-turn-duration') }; await going;
    m.remove(); other.remove(); return r;
  });
  const same = (a, b) => Math.abs(a.x - b.x) < 0.1 && Math.abs(a.y - b.y) < 0.1 && Math.abs(a.o - b.o) < 0.02;
  ok(round.page.x > 1 && round.page.o < 1 && same(round.page, round.pageGone) && round.goes.x > round.page.x && round.goes.o > 0 && same(round.goes, round.pageBack), 'turned round midway between two pages, a part goes on from where it stands at its side, both ways', JSON.stringify(round));
  ok(round.short * (1 - round.goes.o) > round.press + 30 && Math.abs(round.fade - round.short * (1 - round.goes.o)) < 1, 'called back, a part comes up to whole in the share of the time that is left', JSON.stringify(round));
  ok(round.short * (1 - round.barelyGone) < round.press - 30 && round.floor === round.press, 'called back when it has barely gone, a part comes up in no less than a press takes', JSON.stringify(round));
  ok(round.mid < 1 && round.otherTime === round.quick, 'where one place was broken off means nothing to another', JSON.stringify(round));
  ok(round.later.o === 1 && round.later.y === 0 && round.later.d === round.quick, 'a place broken off and left later goes from its rest', JSON.stringify(round));

  // The change is held halfway until the list scrolls, and held again at the start of its way back: a busy machine's first
  // scroll comes long after a change left running has ended.
  for (const [how, dir] of [['sent away while it comes', 'ltr'], ['called back while it leaves', 'ltr'], ['a page sent back', 'ltr'], ['a page sent back', 'rtl']]) {
    await p.evaluate(([how, dir]) => {
      const st = document.documentElement.style, held = { 'duration-whole': '600000ms', 'duration-small': '600000ms', 'duration-quick': '600000ms', 'ease-landing': 'linear', 'ease-out': 'linear', 'scroll-speed': '0.01' };      // any scroll counts as fast
      const m = window.calledUp(`<h1 class="rk-title">A place</h1><div style="height:600px;overflow:auto"><ul class="rk-rows">${'<li class="rk-row">row</li>'.repeat(200)}</ul></div>`), page = /page/.test(how), leaves = /leaves/.test(how); m.dir = dir;
      const rows = [...m.querySelectorAll('li')].slice(0, 25), place = (el) => { const s = getComputedStyle(el), x = new DOMMatrix(s.transform); return { x: x.m41, y: x.m42, own: s.translate === 'none' ? 0 : parseFloat(s.translate.split(' ')[1]) || 0 }; };
      const holdAt = (share) => m.getAnimations({ subtree: true }).filter((a) => /^rk-(rise|leave)/.test(a.animationName)).forEach((a) => { const t = a.effect.getTiming(); a.pause(); a.currentTime = t.delay + t.duration * share; });
      let frame = 0;
      window.turnedRound = null;
      window.endRound = () => { cancelAnimationFrame(frame); heldTurn.finish(); m.remove(); Object.keys(held).forEach((k) => st.removeProperty(`--rk-${k}`)); };
      Object.entries(held).forEach(([k, v]) => st.setProperty(`--rk-${k}`, v));
      if (leaves) heldTurn.leave(m); else { m.hidden = true; heldTurn.enter(m, { page }); }
      holdAt(0.5);
      (function look() {
        const before = rows.map(place), n = before.findIndex((b) => Math.abs(b.own) > 1.5 && Math.hypot(b.x, b.y) > 2);
        if (n < 0) { frame = requestAnimationFrame(look); return; }
        if (leaves) heldTurn.enter(m); else heldTurn.leave(m, { page, back: true });
        const log = [place(rows[n])];
        holdAt(0);
        frame = requestAnimationFrame(function next() { log.push(place(rows[n])); if (log.length < 4) frame = requestAnimationFrame(next); else window.turnedRound = { before: before[n], log, way: rows[n].dataset.rkTurn }; });
      })();
    }, [how, dir]);
    await p.mouse.move(600, 200);
    await until(p, async () => { await p.mouse.wheel(0, 24); return p.evaluate(() => !!window.turnedRound); }, 30000);
    const r = await p.evaluate(() => { window.endRound(); return window.turnedRound; });
    ok(r && r.way === (/leaves/.test(how) ? 'rise' : 'leave') && r.log.every((s) => Math.hypot(s.x - r.before.x, s.y - r.before.y) < 0.1) && Math.abs(r.log[0].own - r.before.own) < 0.01, `${how}, ${dir}, while its list still scrolls: no row jumps, and what the scroll gives it counts once`, JSON.stringify(r));
  }
}

// Going from one place to another (motion.md, "Go"), with nothing called up and no option given: the old place slides
// away as a whole, the next comes in waves from the other side; no part turns in depth, nothing makes the page scroll
// sideways, and a change broken off goes on from where it is seen, a title on its way too.
async function goingPlaces(p) {
  await heldTurns(p);
  const run = (dir) => p.evaluate(async (dir) => {
    const tok = Rekta.tokens, greet = tok.ms('--rk-duration-greet');
    const make = (html) => { const m = document.createElement('main'); m.className = 'rk-place'; m.dir = dir; m.style.cssText = 'position:absolute;inset:0;z-index:50;background:var(--rk-bg);padding:0'; m.innerHTML = html; document.body.append(m); return m; };
    const home = make('<h1 class="rk-title">Home</h1><div class="rk-tiles"><a class="rk-tile" id="opener" href="#"><b data-rk-carry>Garden</b></a><a class="rk-tile" href="#">two</a></div><h2 class="rk-group">more</h2><p>a line</p>');
    const next = make('<h1 class="rk-title">Garden, all of it</h1><section><p style="text-align:end">one</p></section><section><p>two</p></section>'); next.hidden = true;
    const opener = home.querySelector('#opener'), title = next.querySelector('h1'), carried = home.querySelector('[data-rk-carry]');
    const parts = (m) => [...m.querySelectorAll('[data-rk-turn]')], num = (el, n) => parseFloat(el.style.getPropertyValue(n));
    const flat = (m) => parts(m).every((el) => el.getAnimations().every((a) => a.effect.getKeyframes().every((k) => !/3d|rotate|perspective/i.test(k.transform || ''))));
    const at = (m, time) => parts(m).forEach((el) => el.getAnimations().forEach((a) => { a.pause(); a.currentTime = time; }));
    const place = (el) => { const s = getComputedStyle(el), x = new DOMMatrix(s.transform); return [x.m41, x.m42, +s.opacity].map((v) => +v.toFixed(2)); };
    const read = (m) => parts(m).map((el) => ({ el: el.id || el.className || el.textContent, kind: el.dataset.rkTurn, way: el.style.getPropertyValue('--_rk-turn-way'), at: num(el, '--_rk-turn-delay') / greet, d: num(el, '--_rk-turn-duration') }));
    const wide = () => { const s = document.scrollingElement; return [s.scrollWidth, document.body.scrollWidth].join(); };
    const copies = () => [...document.body.children].filter((c) => c.getAttribute('aria-hidden') === 'true' && c.style.position === 'fixed');
    const rec = { rest: wide() };
    let going = heldTurn.leave(home); rec.leave = read(home); rec.flat = flat(home); at(home, 149); rec.wideOut = wide(); parts(home).forEach((el) => el.getAnimations().forEach((a) => a.play())); await going;
    let coming = heldTurn.enter(next); rec.enter = read(next); rec.flat = rec.flat && flat(next); rec.wideIn = wide(); await coming;
    going = heldTurn.leave(next, { back: true }); rec.backLeave = read(next); await going;
    coming = heldTurn.enter(home, { back: true }); rec.backEnter = read(home); await coming;
    rec.left = [home, next].flatMap((m) => [m, ...m.querySelectorAll('*')]).filter((el) => /--_rk-turn|overflow/.test(el.style.cssText)).length;
    // broken off on its way out, and on its way in: from what shows
    going = heldTurn.leave(home); at(home, 60); rec.out = parts(home).map(place); coming = heldTurn.enter(home); rec.turnedIn = parts(home).map(place); await coming;
    home.hidden = true; coming = heldTurn.enter(next); at(next, 90); rec.in = parts(next).map(place); going = heldTurn.leave(next, { back: true }); rec.turnedOut = parts(next).map(place); await going;
    // the title that travels: sent back midway it stands where it is seen, then goes home into the part it came from
    const seen = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.height].map((v) => +v.toFixed(1)); };
    home.hidden = false; next.hidden = true;
    const rests = seen(carried), font = (el) => parseFloat(getComputedStyle(el).fontSize);
    going = heldTurn.leave(home, { pressed: opener, carry: carried }); rec.pressedLast = read(home).filter((u) => u.at).map((u) => u.el).join(); await going;
    coming = heldTurn.enter(next, { carry: title }); rec.waits = Math.min(...read(next).map((u) => u.at * greet));
    copies().forEach((c) => c.getAnimations().forEach((a) => { a.pause(); a.currentTime = 200; }));
    const words = (list) => list.find((c) => c.textContent === title.textContent);
    rec.midway = seen(words(copies()));
    going = heldTurn.leave(next, { back: true, carry: title }); rec.stands = copies().map(seen); await going;
    coming = heldTurn.enter(home, { back: true, carry: carried }); copies().forEach((c) => c.getAnimations().forEach((a) => { a.pause(); a.currentTime = 0; }));
    rec.takesOff = seen(words(copies())); rec.shrinks = [seen(copies().find((c) => c.textContent === carried.textContent))[2] / rests[2], rec.midway[2] / title.getBoundingClientRect().height * font(title) / font(carried)]; rec.host = read(home).find((u) => u.el === 'opener').at; copies().forEach((c) => c.getAnimations().forEach((a) => { a.currentTime = 399.9; })); rec.lands = copies().map(seen); rec.rests = rests;
    copies().forEach((c) => c.getAnimations().forEach((a) => a.play())); await coming;
    // called back before the title has flown: it lands where it rests, however its tile was pressed, and is the part's own
    const until = async (f) => { while (!f()) await new Promise((r) => setTimeout(r, 5)); };
    going = heldTurn.leave(home, { pressed: opener, carry: carried }); await until(() => copies().length); coming = heldTurn.enter(home, { back: true, carry: carried }); copies().forEach((c) => c.getAnimations().forEach((a) => { a.pause(); a.currentTime = 399.9; })); rec.backAt = copies().map(seen); copies().forEach((c) => c.getAnimations().forEach((a) => a.play())); await coming;
    rec.home = { shows: getComputedStyle(carried).opacity, own: carried.style.opacity, copies: copies().length, title: title.style.opacity };
    home.remove(); next.remove(); return rec;
  }, dir);
  for (const [dir, side] of [['ltr', 1], ['rtl', -1]]) {
    const r = await run(dir), all = (list, f) => list.length > 1 && list.every(f), near = (a, b, by = 0.1) => a.length === b.length && a.length > 0 && a.every((x, i) => Math.abs(x - b[i]) < by), said = JSON.stringify(r);
    ok(all(r.leave, (u) => u.kind === 'leave' && u.way === `${-32 * side}px, 0px` && u.at === 0 && u.d === 150) && all(r.enter, (u) => u.kind === 'rise' && u.way === `${32 * side}px, 0px` && u.d === 600), `${dir}: to another place, the one before slides towards the leading edge all at once, the next comes from the trailing side`, said);
    ok(r.enter.map((u) => u.at).join() === '0,0,1' && r.backEnter.map((u) => u.at).join() === '0,0,0,1,1', `${dir}: the next place comes section by section, the title with the first`, said);
    ok(all(r.backLeave, (u) => u.way === `${32 * side}px, 0px`) && all(r.backEnter, (u) => u.way === `${-32 * side}px, 0px`), `${dir}: back, both the other way`, said);
    ok(r.flat, `${dir}: no part turns in depth`, said);
    ok(r.wideOut === r.rest && r.wideIn === r.rest, `${dir}: parts on their way past the side make nothing to scroll to`, said);
    ok(r.left === 0, `${dir}: at rest nothing of the motion is left`, said);
    ok(r.out[0][0] * side < -1 && r.out.every((x, i) => near(x, r.turnedIn[i])) && r.in[0][0] * side > 1 && r.in.every((x, i) => near(x, r.turnedOut[i])), `${dir}: broken off, each part goes on from where it is seen, out and in`, said);
    ok(r.pressedLast === 'opener', `${dir}: the pressed part goes last`, said);
    ok(r.waits === 200, `${dir}: with a title on its way the waves start from the middle of its travel`, said);
    ok(r.midway[2] > r.rests[2] + 1 && r.stands.length === 1 && near(r.stands[0], r.midway, 0.6) && near(r.takesOff, r.midway, 0.6) && Math.abs(r.shrinks[0] - r.shrinks[1]) < 0.05, `${dir}: sent back, a title on its way stands where it is seen and travels on from there`, said);
    ok(r.lands.length === 2 && r.lands.every((x) => near(x.slice(0, 2), r.rests.slice(0, 2), 0.3)) && r.host === 0, `${dir}: and lands in the part it came from, which comes at once`, said);
    ok(r.home.shows === '1' && r.home.own === '' && r.home.copies === 0 && r.home.title === '' && r.backAt.length === 2 && r.backAt.every((x) => near(x.slice(0, 2), r.rests.slice(0, 2), 0.3)), `${dir}: called back before it has flown, the title is its part's own again`, said);
  }
  // compact, the panes of a split go as places do; called back midway, the pane turns round and stays
  const split = await p.evaluate(async () => {
    const box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0 auto auto 0;width:500px;height:400px;background:var(--rk-bg);z-index:60';
    box.innerHTML = '<div class="rk-place"><div class="rk-split"><div class="rk-split-list"><p>list</p></div><div class="rk-split-detail" hidden><p>detail</p></div></div></div>'; document.body.append(box);
    const [list, detail] = box.querySelectorAll('.rk-split-list, .rk-split-detail'), api = Rekta.split(box.querySelector('.rk-split')), line = list.querySelector('p');
    const first = api.show('detail'); line.getAnimations().forEach((a) => { a.pause(); a.currentTime = 60; });
    const was = new DOMMatrix(getComputedStyle(line).transform).m41, back = api.show('list'), is = new DOMMatrix(getComputedStyle(line).transform).m41;
    await Promise.all([first, back]); await new Promise((r) => setTimeout(r, 50));
    const r = { was, is, list: !list.hidden, detail: !detail.hidden }; await api.show('detail'); r.then = [!list.hidden, !detail.hidden].join();
    // back at once while the pane still leaves: the list stands there
    await api.show('list'); const going = api.show('detail'); await api.show('list', { animate: false }); await going; r.atOnce = [!list.hidden, !detail.hidden].join();
    box.remove(); return r;
  });
  ok(split.was < -1 && Math.abs(split.was - split.is) < 0.1 && split.list && !split.detail && split.then === 'false,true' && split.atOnce === 'true,false', 'a pane called back on its way out goes on from where it stands, and stays, or stands at once when asked without motion', JSON.stringify(split));
}
// A place that scrolls itself, or a list in it: while its parts are on their way sideways, no box of it offers to scroll there.
async function noSidewaysScroll(p) {
  const r = await p.evaluate(async () => {
    const rows = `<ul class="rk-rows">${'<li class="rk-row">row</li>'.repeat(60)}</ul>`, out = {};
    for (const [name, css, html] of [['place', 'overflow-y:auto', rows], ['list', '', `<div style="height:400px;overflow:auto">${rows}</div>`]]) {
      const m = document.createElement('main'); m.className = 'rk-place'; m.style.cssText = `position:fixed;inset:0;z-index:50;background:var(--rk-bg);${css}`; m.innerHTML = `<h1 class="rk-title">T</h1>${html}`; m.hidden = true; document.body.append(m);
      const box = name === 'place' ? m : m.querySelector('div'), was = box.style.overflowX, said = new Set();
      let seen = 0;
      for (const [way, back] of [['enter', false], ['leave', false], ['enter', true], ['leave', true]]) {
        const moved = await window.turnHeld(m, way, { back }, () => {
          if (box.scrollWidth <= box.clientWidth) return;
          seen += 1;
          if (/auto|scroll/.test(getComputedStyle(box).overflowX)) said.add(`${way}${back ? ' back' : ''}`);
        });
        if (!moved) said.add(`${way}${back ? ' back' : ''} without motion`);
      }
      m.hidden = false;
      out[name] = { offered: [...said], seen, kept: box.style.overflowX === was };
      m.remove();
    }
    return out;
  });
  for (const [name, x] of Object.entries(r)) ok(x.seen > 0 && !x.offered.length && x.kept, `a ${name} that scrolls downwards offers no sideways scrolling at any moment of a change, and is as before after it`, JSON.stringify(x));
}
// A box in it that really scrolls sideways (a wide table) goes on doing so through the change.
async function widePartScrolls(p) {
  const r = await p.evaluate(async () => {
    const m = document.createElement('main'); m.className = 'rk-place'; m.style.cssText = 'position:fixed;inset:0;z-index:50;background:var(--rk-bg)';
    m.innerHTML = '<h1 class="rk-title">T</h1><div style="width:300px;overflow-x:auto"><ul class="rk-rows" style="width:900px"><li class="rk-row">row</li><li class="rk-row">row</li></ul></div>'; m.hidden = true; document.body.append(m);
    const box = m.querySelector('div'), said = new Set();
    for (const way of ['enter', 'leave']) {
      const moved = await window.turnHeld(m, way, {}, () => said.add(getComputedStyle(box).overflowX));
      if (!moved) said.add(`${way} without motion`);
    }
    m.remove(); return [...said].join();
  });
  ok(r === 'auto', 'a box that scrolls sideways in a place still does while the place changes', r);
}
// A title stands where it is seen for itself alone, and a place called up carries none.
async function titlesOfTheirOwn(p) {
  const r = await p.evaluate(async () => {
    const make = (html) => { const m = document.createElement('main'); m.className = 'rk-place'; m.style.cssText = 'position:absolute;inset:0;z-index:50;background:var(--rk-bg);padding:0'; m.innerHTML = html; document.body.append(m); return m; };
    const home = make('<p><b>Garden</b></p>'), next = make('<h1 class="rk-title">Garden</h1><p style="margin-top:200px">Shed</p>'); next.hidden = true;
    const carried = home.querySelector('b'), title = next.querySelector('h1'), other = next.querySelector('p');
    const copies = () => [...document.body.children].filter((c) => c.getAttribute('aria-hidden') === 'true' && c.style.position === 'fixed');
    const top = (el) => Math.round(el.getBoundingClientRect().top);
    await Rekta.turn.leave(home, { carry: carried });
    const coming = Rekta.turn.enter(next, { carry: title });
    copies().forEach((c) => c.getAnimations().forEach((a) => { a.pause(); a.currentTime = 200; }));
    const rests = top(other), going = Rekta.turn.leave(next, { back: true, carry: other }), stands = copies().map(top);
    await Promise.all([coming, going]);
    home.hidden = false;
    const called = Rekta.turn.leave(home, { called: true, carry: carried });
    await called;
    const lifted = [copies().length, carried.style.opacity].join();
    home.remove(); next.remove();
    return { rests, stands, lifted };
  });
  ok(r.stands.length === 1 && Math.abs(r.stands[0] - r.rests) <= 1, 'another title than the one on its way stands where it rests itself', JSON.stringify(r));
  ok(r.lifted === '0,', 'towards a place called up no title is lifted out of the one that goes', JSON.stringify(r));
}
const sheetTitle = (p) => p.evaluate(() => { const d = [...document.querySelectorAll('dialog')].find((x) => x.open); return d ? d.querySelector('h2').textContent : null; });
const go = async (p, id) => { await p.click(`#nav a[href="#${id}"]`); await p.waitForTimeout(900); };
const TURN = 1300;
const WHEEL_LATCH = 1500;

// The names and accents that left lead on for one release, the veil of hover and press follows the fill it lies on, and
// the curves are the same numbers in the stylesheet and in the script (docs/colour.md, docs/motion.md).
block('own-values', 6, async () => {
  const LEFT = { 'text-contrast-high': 'text-quiet', 'text-contrast-medium': 'text-faint', 'text-contrast-low': 'line', shading: 'behind', 'duration-short': 'duration-small', 'duration-moderate': 'duration-part', 'duration-long': 'duration-whole', 'ease-in': 'ease-base', 'ease-in-out': 'ease-base' };
  const pairsApart = (p) => p.evaluate((left) => {
    const host = document.createElement('div'); host.className = 'rk'; document.body.append(host);
    host.innerHTML = '<ul class="rk-rows" data-rk-select><li aria-selected="true">a</li></ul>';
    const at = [document.documentElement, host.querySelector('li')].map((el) => getComputedStyle(el)), out = [];
    for (const [i, s] of at.entries()) for (const [old, now] of Object.entries(left)) {
      const a = s.getPropertyValue(`--rk-${old}`).trim(), b = s.getPropertyValue(`--rk-${now}`).trim();
      if (!b || a !== b) out.push(`${i ? 'selected row' : 'root'}: ${old} ${a}, ${now} ${b}`);
    }
    host.remove(); return out;
  }, LEFT);
  const p = await open({ colorScheme: 'light' });
  for (const [theme, contrast] of [['light', 'normal'], ['dark', 'normal'], ['dusk', 'normal'], ['dark', 'more'], ['dusk', 'more']]) {
    await p.evaluate(([t, c]) => { Rekta.prefs.set('theme', t, { remember: false }); Rekta.prefs.set('contrast', c, { remember: false }); }, [theme, contrast]);
    const apart = await pairsApart(p);
    ok(!apart.length, `${theme}, contrast ${contrast}: every name that left reads as its new one, on the page and in a selected row`, apart.join(' | '));
  }
  await p.evaluate(() => { Rekta.prefs.set('theme', 'light', { remember: false }); Rekta.prefs.set('contrast', 'normal', { remember: false }); });

  const ACCENTS = { mauve: ['violet', '#8455be'], pink: ['rose', '#d6539a'], magenta: ['rose', '#d6539a'] };
  const accentOf = () => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--rk-accent').trim());
  for (const [left, [now, colour]] of Object.entries(ACCENTS)) {
    await p.evaluate((n) => { document.documentElement.dataset.accent = n; }, left);
    ok((await accentOf()) === colour && (await p.evaluate(() => Rekta.prefs.get('accent'))) === now, `markup that still says ${left} shows ${now} and reads as ${now}`, await accentOf());
    await p.evaluate((n) => { delete document.documentElement.dataset.accent; localStorage.setItem('rekta-prefs', JSON.stringify({ accent: n })); Rekta.prefs.restore(); }, left);
    ok((await accentOf()) === colour && (await p.evaluate(() => document.documentElement.dataset.accent)) === now, `a stored ${left} comes back as ${now}`, await accentOf());
  }
  await p.evaluate(() => { Rekta.prefs.set('accent', 'pink'); });
  await until(p, () => p.evaluate(() => document.documentElement.dataset.accent === 'rose'), 5000);
  ok((await p.evaluate(() => JSON.parse(localStorage.getItem('rekta-prefs')).accent)) === 'rose', 'picked by its old name, the new one is stored');
  await p.evaluate(() => { localStorage.removeItem('rekta-prefs'); Rekta.prefs.set('accent', 'product', { remember: false }); });

  const veils = await p.evaluate(() => {
    const host = document.createElement('div'); host.className = 'rk'; document.body.append(host);
    host.innerHTML = '<a class="rk-tile" href="#">a</a><a class="rk-tile" href="#" data-status="error">b</a><div class="rk-tiles" data-rk-fills="content"><a class="rk-tile" href="#" data-rk-fill="teal">c</a></div><button class="rk-btn">d</button>'
      + '<button class="rk-btn rk-btn--primary">e</button><button class="rk-btn" aria-pressed="true">f</button><div class="rk-toast"><button class="rk-toast-act">g</button></div><div class="rk-toast"><div class="rk-float"><button class="rk-menu-item">h</button></div></div>'
      + '<ul class="rk-rows" data-rk-select><li aria-selected="true">i</li><li>j</li></ul>';
    const root = getComputedStyle(document.documentElement), ground = root.getPropertyValue('--rk-hover').trim(), fill = root.getPropertyValue('--rk-hover-fill').trim();
    const got = Object.fromEntries([...host.querySelectorAll('a, button, li')].map((el) => { const v = getComputedStyle(el).getPropertyValue('--_rk-veil').trim(); return [el.textContent, v === ground ? 'ground' : v === fill ? 'fill' : v]; }));
    host.remove(); return { got, ground, fill };
  });
  ok(veils.ground === 'rgba(31, 26, 20, 0.1)' && veils.fill === 'rgba(250, 248, 244, 0.1)', 'the veil is 10% of the ink on a ground and 10% of the ground on a fill', JSON.stringify(veils));
  ok(JSON.stringify(veils.got) === JSON.stringify({ a: 'ground', b: 'fill', c: 'fill', d: 'ground', e: 'fill', f: 'fill', g: 'fill', h: 'ground', i: 'fill', j: 'ground' }), 'tiles with a status or a content fill, primary and pressed buttons, toasts and selected rows take the veil for a fill; a neutral part and a menu opened from a fill take the one for a ground', JSON.stringify(veils.got));

  const more = await p.evaluate(() => {
    const host = document.createElement('div'); host.className = 'rk'; document.body.append(host);
    host.innerHTML = '<div class="rk-banner" data-status="error"><button class="rk-btn">banner</button></div><header class="rk-accent-surface"><button class="rk-btn">surface</button><button class="rk-btn rk-btn--primary">reverse</button></header><button class="rk-btn rk-btn--primary">primary</button><ul class="rk-rows" data-rk-select><li aria-selected="true">row</li></ul>';
    const veils = () => Object.fromEntries([...host.querySelectorAll('button, li')].map((el) => {
      const root = getComputedStyle(document.documentElement), v = getComputedStyle(el).getPropertyValue('--_rk-veil').trim();
      return [el.textContent, v === root.getPropertyValue('--rk-hover').trim() ? 'ground' : v === root.getPropertyValue('--rk-hover-fill').trim() ? 'fill' : v.startsWith('color-mix') ? 'accent' : v];
    }));
    const got = {};
    for (const accent of ['ink', 'teal', 'steel']) { document.documentElement.dataset.accent = accent; got[accent] = veils(); }
    delete document.documentElement.dataset.accent; host.remove(); return got;
  });
  const onFills = (veil) => ({ banner: 'fill', surface: veil, reverse: 'accent', primary: veil, row: veil });
  ok(JSON.stringify(more) === JSON.stringify({ ink: onFills('fill'), teal: onFills('fill'), steel: onFills('ground') }), 'on an accent fill the veil is the neutral the words are not; a banner with a status takes the one for a fill', JSON.stringify(more));

  // Words on an accent under their veil: the turned-over button under the pointer and pressed, and the showcase's own
  // accents (the pictures' and one made here), each against what its words read at rest.
  const ratios = () => p.evaluate(() => {
    const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgb = (...layers) => { paint.clearRect(0, 0, 1, 1); for (const c of layers) { paint.fillStyle = c; paint.fillRect(0, 0, 1, 1); } return paint.getImageData(0, 0, 1, 1).data; };
    const lum = (d) => [0, 1, 2].map((i) => d[i] / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const el = document.querySelector('#probe-accent button'), s = getComputedStyle(el), tint = s.backgroundImage.match(/(rgba?|color)\([^()]*\)/);
    const layers = [s.backgroundColor, ...(tint ? [tint[0]] : [])];
    const [a, b] = [lum(rgb(...layers, s.color)), lum(rgb(...layers))].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });
  const probe = (html) => p.evaluate((h) => { document.getElementById('probe-accent')?.remove(); const host = document.createElement('div'); host.id = 'probe-accent'; host.className = 'rk'; host.style.cssText = 'position:fixed;top:40%;left:40%;z-index:99999'; host.innerHTML = h; document.body.append(host); }, html);
  const read = async () => {
    const button = p.locator('#probe-accent button'), out = {};
    await p.mouse.move(2, 2); await p.waitForTimeout(400); out.rest = await ratios(); const rested = await ground();
    await button.hover(); await p.waitForTimeout(400); out.hover = await ratios();
    await p.mouse.down(); await p.waitForTimeout(400); out.pressed = await ratios();
    await p.mouse.up(); await p.mouse.move(2, 2);
    // Pressed without a pointer over it, as under a finger: :active alone.
    await button.focus(); await p.keyboard.down(' '); await p.waitForTimeout(400); out.held = await ratios(); const held = await ground(); await p.keyboard.up(' ');
    return { ...out, turned: held === rested };
  };
  const ground = () => p.evaluate(() => getComputedStyle(document.querySelector('#probe-accent button')).backgroundColor);
  const holds = (r, least) => Math.min(r.hover, r.pressed, r.held) >= least(r);
  const said = (r) => Object.entries(r).map(([k, v]) => `${k} ${Number(v).toFixed(2)}`).join(', ');
  for (const [theme, contrast] of [['light', 'normal'], ['dark', 'normal'], ['light', 'more']]) {
    await p.evaluate(([t, c]) => { Rekta.prefs.set('theme', t, { remember: false }); Rekta.prefs.set('contrast', c, { remember: false }); }, [theme, contrast]);
    const at = `${theme}, contrast ${contrast}`;
    for (const accent of ['ink', 'plum', 'violet', 'teal']) {
      await p.evaluate((n) => { document.documentElement.dataset.accent = n; }, accent);
      await probe('<header class="rk-accent-surface"><button class="rk-btn rk-btn--primary">reverse</button></header>');
      const r = await read();
      ok(r.turned && Math.min(r.rest, r.hover, r.pressed, r.held) >= 4.5, `${at}, ${accent}: the button on the accent surface keeps its words at rest, under the pointer and pressed`, said(r));
    }
    await p.evaluate(() => { delete document.documentElement.dataset.accent; });
    for (const accent of ['rose', 'himmel']) {
      await probe(`<div class="screen" data-accent="${accent}" style="width:20rem;height:6rem"><button class="rk-btn rk-btn--primary">sky</button></div>`);
      const r = await read();
      ok(holds(r, (x) => x.rest - 0.05), `${at}: the words on the picture's ${accent} never read worse than at rest`, said(r));
    }
    await p.evaluate(() => {
      const pair = { accent: '#5d7587', 'on-accent': '#faf8f4', 'accent-veil': 'hover' }, dark = { accent: '#6d8598', 'on-accent': '#1b1916', 'accent-veil': 'hover' };
      window.siteAccent({ pairs: { light: pair, dark, 'light-contrast': { ...pair, accent: '#405768' }, 'dark-contrast': { ...dark, accent: '#8fa8bc' } } });
      document.documentElement.dataset.accent = 'custom';
    });
    await probe('<button class="rk-btn rk-btn--primary">own</button>');
    const r = await read();
    ok(holds(r, (x) => x.rest - 0.05), `${at}: the words on an accent made in the showcase never read worse than at rest`, said(r));
    await p.evaluate(() => { delete document.documentElement.dataset.accent; window.siteAccent(null); });
  }
  // A page that follows the system carries no attribute: the @media rules alone bring the accent and its veil.
  for (const [colorScheme, contrast] of [['light', 'more'], ['dark', 'no-preference'], ['dark', 'more']]) {
    await p.emulateMedia({ colorScheme, contrast });
    await p.evaluate(() => { delete document.documentElement.dataset.theme; delete document.documentElement.dataset.contrast; });
    for (const accent of ['rose', 'himmel']) {
      await probe(`<div class="screen" data-accent="${accent}" style="width:20rem;height:6rem"><button class="rk-btn rk-btn--primary">sky</button></div>`);
      const r = await read();
      ok(holds(r, (x) => x.rest - 0.05), `system ${colorScheme}, contrast ${contrast}: the words on the picture's ${accent} never read worse than at rest`, said(r));
    }
  }
  await p.emulateMedia({ colorScheme: 'light', contrast: 'no-preference' });
  // A stored accent made before it named its veil gets one.
  await p.evaluate(() => {
    const pair = { accent: '#5d7587', 'on-accent': '#faf8f4' };
    localStorage.setItem('rekta-site-accent-def', JSON.stringify({ name: 'old', pairs: { light: pair, dark: { accent: '#6d8598', 'on-accent': '#1b1916' }, 'light-contrast': pair, 'dark-contrast': pair } }));
  });
  await p.reload(); await p.waitForTimeout(600);
  const stored = await p.evaluate(() => document.getElementById('site-accent')?.textContent.split('\n')[0]);
  ok(/--rk-accent-veil: var\(--rk-hover\)/.test(stored), 'an accent stored without a veil gets the ink veil for words that are the ground', stored);
  await p.evaluate(() => { localStorage.removeItem('rekta-site-accent-def'); window.siteAccent(null); Rekta.prefs.set('theme', 'light', { remember: false }); Rekta.prefs.set('contrast', 'normal', { remember: false }); });

  const arrivals = await p.evaluate(async () => {
    const host = document.createElement('div'); host.className = 'rk'; document.body.append(host);
    host.innerHTML = '<div class="rk-place" style="width:400px"><div class="rk-pivot" role="tablist"><button role="tab" aria-controls="ov-a" aria-selected="true">a</button><button role="tab" aria-controls="ov-b">b</button></div><div id="ov-a">a</div><div id="ov-b" hidden>b</div></div>'
      + '<div class="rk-place" style="width:1100px"><div class="rk-split"><div class="rk-split-list">list</div><div class="rk-split-detail">detail</div></div></div>'
      + '<ul role="tree" class="rk-tree"><li role="treeitem" aria-expanded="false"><div class="rk-tree-row">a</div><ul role="group" hidden><li role="treeitem"><div class="rk-tree-row">b</div></li></ul></li></ul>'
      + '<dialog class="rk-sheet"><form method="dialog"><button class="rk-btn" value="cancel">close</button></form></dialog>';
    const easing = (el) => { const a = el.getAnimations({ subtree: true }).filter((x) => !x.animationName && !x.transitionProperty).at(-1); return a ? a.effect.getTiming().easing : 'none'; };
    const out = {};
    Rekta.pivot(host.querySelector('.rk-pivot')); host.querySelectorAll('[role=tab]')[1].click(); out.facet = easing(host.querySelector('#ov-b'));
    Rekta.split(host.querySelector('.rk-split')).reveal(1); out.detail = easing(host.querySelector('.rk-split-detail'));
    const tree = Rekta.tree(host.querySelector('.rk-tree')), li = host.querySelector('[role=tree] > li'), sub = li.querySelector('ul');
    tree.expand(li, true); out.open = easing(sub); sub.getAnimations().forEach((a) => a.finish());
    tree.expand(li, false); out.close = easing(sub);
    const dialog = host.querySelector('dialog'); Rekta.sheet(dialog, { dirty: () => true }); dialog.showModal(); dialog.getAnimations().forEach((a) => a.finish());
    dialog.requestClose(); out.next = [...dialog.children].map(easing).find((e) => e !== 'none') || 'none';
    const root = getComputedStyle(document.documentElement), name = (e) => ['landing', 'base', 'out'].find((n) => root.getPropertyValue(`--rk-ease-${n}`).trim() === e) || e;
    dialog.close(); host.remove();
    return Object.fromEntries(Object.entries(out).map(([k, e]) => [k, name(e)]));
  });
  ok(JSON.stringify(arrivals) === JSON.stringify({ facet: 'landing', detail: 'landing', open: 'landing', close: 'base', next: 'landing' }), 'what arrives sideways runs on the curve of arriving, and a closing branch lets the rows below come to rest', JSON.stringify(arrivals));

  const curves = await p.evaluate(() => ['landing', 'base', 'out', 'pivot-glide'].map((n) => getComputedStyle(document.documentElement).getPropertyValue(`--rk-ease-${n}`).trim()));
  ok(curves.join(' ') === 'cubic-bezier(0.15, 0.98, 0.29, 1) cubic-bezier(0.24, 0.21, 0.15, 1) cubic-bezier(0.3333, 0, 0.6667, 0.3333) cubic-bezier(0.65, 0, 0.35, 1)', 'arrive, move and leave run on Rekta\'s curves; the pivot\'s glide stays', curves.join(' '));
  await p.context().close();
});

// Rest looks: no horizontal page overflow in either theme, on a desktop, a phone and a short window.
block('rest-looks', 3, async () => {
for (const [w, h, scheme] of [[1440, 900, 'light'], [1440, 900, 'dark'], [390, 844, 'light'], [390, 844, 'dark'], [844, 390, 'light']]) {
  const p = await open({ viewport: { width: w, height: h }, colorScheme: scheme, hasTouch: w < 760 || h < 481 });
  ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `${w}x${h} ${scheme}: no horizontal overflow`);
  if (w === 1440) {
    // Secondary text composed into a status fill (a meta, facts, an age, a stale value) keeps AA: --check sees token
    // pairs only, so the selectors that combine them are measured here.
    const worst = await p.evaluate(() => {
      const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
      let low = { r: 99, what: '' };
      for (const st of ['info', 'success', 'warning', 'error']) {
        const host = document.createElement('div');
        host.innerHTML = `<div class="rk-tile" data-status="${st}"><span class="rk-meta">m</span><span class="rk-facts">f</span><span class="rk-age">a</span><span data-rk-live="stale"><b data-rk-value>v</b></span></div>`
          + `<div class="rk-banner" data-status="${st}"><span class="rk-meta">m</span><span class="rk-facts">f</span></div>`;
        document.body.append(host);
        for (const fill of host.children) for (const el of fill.querySelectorAll('*')) {
          const r = ratio(getComputedStyle(el).color, getComputedStyle(fill).backgroundColor);
          if (r < low.r) low = { r, what: `${el.className || el.tagName} on ${fill.className} ${st}` };
        }
        host.remove();
      }
      return low;
    });
    ok(worst.r >= 4.5, `${scheme}: secondary text on every status fill clears AA`, `${worst.what} ${worst.r.toFixed(2)}:1`);
    // A tag in the plain (ink) toast: its word reads on the ink, its neutral square holds 3:1, every square has an edge (#139).
    const inToast = await p.evaluate(() => {
      const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
      const t = document.createElement('div'); t.className = 'rk-toast';
      t.innerHTML = '<p class="rk-toast-msg">Build 4182 <span class="rk-tag">idle</span> <span class="rk-tag" data-status="warning">waiting</span> <span class="rk-tag" data-status="success">done</span></p>';
      document.querySelector('.rk').append(t);
      const ink = getComputedStyle(t).backgroundColor, tags = [...t.querySelectorAll('.rk-tag')];
      const out = {
        word: Math.min(...tags.map((x) => ratio(getComputedStyle(x).color, ink))),
        square: ratio(getComputedStyle(tags[0], '::before').backgroundColor, ink),
        edges: tags.every((x) => getComputedStyle(x, '::before').boxShadow.startsWith(getComputedStyle(t).color)),
      };
      t.remove();
      return out;
    });
    ok(inToast.word >= 4.5 && inToast.square >= 3 && inToast.edges, `${scheme}: a tag in an ink toast: its word reads, its square shows`, JSON.stringify(inToast));
  }
  await p.screenshot({ path: join(shots, `rest-${w}x${h}-${scheme}.png`) });
  await p.close();
}
});

// More contrast and less transparency (#156): from the system (emulated) and from the prefs. Every text pair measured
// at 7:1, each status tile framed in its full colour, glass opaque and nothing blurred; text on glass (#130) over
// white and black.
block('more-contrast', 38, async () => {
  const measure = (p) => p.evaluate(() => {
    const rgba = (c) => c.match(/[\d.]+/g).map(Number);
    const lum = (c) => { const [r, g, b] = rgba(c).slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    const over = (top, under) => { const t = rgba(top), u = rgba(under), a = t[3] ?? 1; return `rgb(${[0, 1, 2].map((i) => t[i] * a + u[i] * (1 - a)).join(',')})`; };
    const host = document.createElement('div');
    host.className = 'rk';
    host.innerHTML = ['bg', 'surface'].map((g) => `<div style="background:var(--rk-${g})"><span class="rk-meta">m</span><span class="rk-facts">f</span><span class="rk-hint">h</span><span style="color:var(--rk-text-faint)">p</span><span class="rk-tag">t</span></div>`).join('')
      + ['info', 'success', 'warning', 'error'].map((st) => `<div class="rk-tile" data-status="${st}"><span class="rk-tile-word">w</span><span class="rk-meta">m</span></div>`).join('')
      + '<p>the import <span class="rk-tag" data-status="error">failed</span></p><button class="rk-btn rk-btn--primary">ok</button><button class="rk-btn" data-status="error">delete</button>';
    document.body.append(host);
    let low = { r: 99, what: '' };
    for (const el of host.querySelectorAll('span, .rk-btn')) {
      let fill = el; while (fill && rgba(getComputedStyle(fill).backgroundColor)[3] === 0) fill = fill.parentElement;
      const bgc = fill ? getComputedStyle(fill).backgroundColor : 'rgb(255,255,255)', r = ratio(getComputedStyle(el).color, bgc);
      if (r < low.r) low = { r, what: `${el.className || el.textContent} on ${fill ? fill.className || fill.getAttribute('style') : 'body'}` };
    }
    const tiles = [...host.querySelectorAll('.rk-tile')].map((t) => getComputedStyle(t).boxShadow);
    host.remove();
    const bar = document.querySelector('#bar'), cs = getComputedStyle(bar), glass = cs.backgroundColor;
    const onGlass = [...bar.querySelectorAll('.rk-ab-status, .rk-ab')].filter((e) => e.getClientRects().length).flatMap((e) => ['rgb(255,255,255)', 'rgb(0,0,0)'].map((b) => ratio(getComputedStyle(e).color, over(glass, b))));
    return { low, framed: tiles.every((s) => /2px/.test(s) && s.includes('inset')), tiles, opaque: (rgba(glass)[3] ?? 1) === 1, blur: cs.backdropFilter, glassLow: Math.min(...onGlass) };
  });
  for (const scheme of ['light', 'dark']) {
    const c = await open({ colorScheme: scheme, contrast: 'more' });
    const m = await measure(c);
    ok(m.low.r >= 7, `${scheme}, the system asks for more contrast: every text pair holds 7:1`, `${m.low.what} ${m.low.r.toFixed(2)}:1`);
    ok(m.framed, `${scheme}, more contrast: every status tile has a 2px frame`, m.tiles.join(' | '));
    ok(m.opaque && m.glassLow >= 7, `${scheme}, more contrast: glass is opaque, its text at 7:1`, `${m.opaque} ${m.glassLow.toFixed(2)}`);
    await c.evaluate(() => Rekta.prefs.set('contrast', 'normal', { remember: false })); await c.waitForTimeout(100);
    const n = await measure(c);
    ok(n.low.r < 7 && !n.framed && !n.opaque && n.glassLow >= 4.5, `${scheme}: contrast "normal" keeps the design's colours against the system's setting; text on glass over white and black holds 4.5:1`, `${n.low.r.toFixed(2)} ${n.framed} ${n.opaque} ${n.glassLow.toFixed(2)}`);
    await c.close();
  }
  // The black ground: a pref, only under the dark theme; glass is the ground and the bar does not blur.
  {
    const d = await open({ colorScheme: 'dark' }), ground = () => d.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--rk-bg').trim());
    await d.evaluate(() => Rekta.prefs.set('ground', 'black', { remember: false })); await d.waitForTimeout(400);
    const b = await measure(d);
    ok(await ground() === '#000000' && b.opaque && /^(none)?$/.test(b.blur) && b.low.r >= 4.5 && b.glassLow >= 4.5, 'dark, ground "black": a black ground, glass opaque and the bar unblurred, every text pair at 4.5:1', `${await ground()} ${b.opaque} ${b.blur} ${b.low.what} ${b.low.r.toFixed(2)}`);
    await d.evaluate(() => Rekta.prefs.set('contrast', 'more', { remember: false })); await d.waitForTimeout(400);
    const bm = await measure(d);
    ok(await ground() === '#000000' && bm.low.r >= 7 && bm.framed, 'black with more contrast: still black, every text pair at 7:1, the frames', `${await ground()} ${bm.low.what} ${bm.low.r.toFixed(2)}`);
    await d.evaluate(() => { Rekta.prefs.set('contrast', 'system', { remember: false }); Rekta.prefs.set('theme', 'light', { remember: false }); }); await d.waitForTimeout(400);
    ok(await ground() !== '#000000' && /blur/.test((await measure(d)).blur), 'the light theme keeps its own ground and glass under "black"', await ground());
    await d.close();
  }
  // Dusk (colour.md): a theme the person picks; the system's light or dark setting picks its variant, live. Every colour
  // on screen is the resolved theme of rekta.tokens.json, under more contrast and on the black ground too, and each named
  // accent shows the pair of the theme below.
  {
    const shows = (page, theme) => page.evaluate((want) => {
      const { themes, accents } = JSON.parse(document.querySelector('#themes-data').textContent), root = document.documentElement;
      const css = (hex) => { const [r, g, b, a = 255] = hex.slice(1).match(/../g).map((x) => parseInt(x, 16)); return a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${+(a / 255).toFixed(2)})`; };
      const probe = document.createElement('i'); document.body.append(probe);
      const read = (n) => { probe.style.color = `var(--rk-${n})`; return getComputedStyle(probe).color; };
      const off = Object.entries(themes[want]).filter(([n, v]) => read(n) !== css(v)).map(([n, v]) => `${n} ${read(n)} not ${css(v)}`);
      const was = root.dataset.accent;
      for (const [name, a] of Object.entries(accents)) {
        Rekta.prefs.set('accent', name, { remember: false });
        if (read('accent') !== css(a[want].accent) || read('on-accent') !== css(a[want]['on-accent'])) off.push(`accent ${name}: ${read('accent')} ${read('on-accent')}`);
      }
      Rekta.prefs.set('accent', was || 'product', { remember: false });
      probe.remove();
      return off;
    }, theme);
    const u = await open();
    await go(u, 'look');
    await u.check('input[name=theme][value=dusk]'); await u.waitForTimeout(400);
    let off = await shows(u, 'dusk-light');
    ok(await u.evaluate(() => document.documentElement.dataset.theme) === 'dusk' && !off.length, 'dusk picked in the look, the system light: the page shows themes.dusk-light, each named accent its light pair', off.join(', '));
    await u.emulateMedia({ colorScheme: 'dark' }); await u.waitForTimeout(400);
    off = await shows(u, 'dusk-dark');
    ok(!off.length && await text(u, '#env-theme') === 'dusk · dark', 'the system turns dark: dusk follows it to themes.dusk-dark, each named accent its dark pair', `${off.join(', ')} ${await text(u, '#env-theme')}`);
    const m = await measure(u);
    ok(m.low.r >= 4.5 && m.glassLow >= 4.5 && !m.framed && !m.opaque && /blur/.test(m.blur), 'dusk dark: every text pair on screen at 4.5:1, glass with its blur', `${m.low.what} ${m.low.r.toFixed(2)} ${m.glassLow.toFixed(2)}`);
    await u.emulateMedia({ colorScheme: 'light' }); await u.waitForTimeout(400);
    ok(!(await shows(u, 'dusk-light')).length && await text(u, '#env-theme') === 'dusk · light', 'and back to light: dusk follows to themes.dusk-light', await text(u, '#env-theme'));
    await u.reload(); await u.waitForTimeout(1400);
    ok(await u.evaluate(() => document.documentElement.dataset.theme) === 'dusk' && !(await shows(u, 'dusk-light')).length, 'dusk is remembered: after a reload the page is dusk again');
    await u.evaluate(() => Rekta.prefs.set('ground', 'black', { remember: false })); await u.waitForTimeout(400);
    ok(!(await shows(u, 'dusk-light')).length, 'dusk light under "black": the light variant keeps its own ground');
    await u.evaluate(() => Rekta.prefs.set('contrast', 'more', { remember: false })); await u.waitForTimeout(400);
    off = await shows(u, 'dusk-light-contrast');
    const ml = await measure(u);
    ok(!off.length && ml.low.r >= 7 && ml.framed && ml.opaque, 'dusk light, more contrast from the prefs: themes.dusk-light-contrast, every text pair at 7:1, the frames, opaque glass', `${off.join(', ')} ${ml.low.what} ${ml.low.r.toFixed(2)}`);
    await u.emulateMedia({ colorScheme: 'dark' }); await u.waitForTimeout(400);
    off = await shows(u, 'dusk-black-contrast');
    ok(!off.length && (await measure(u)).low.r >= 7, 'the system turns dark under "black" and more contrast: themes.dusk-black-contrast, every text pair at 7:1', off.join(', '));
    await u.evaluate(() => Rekta.prefs.set('contrast', 'system', { remember: false })); await u.waitForTimeout(400);
    off = await shows(u, 'dusk-black');
    const b = await measure(u);
    ok(!off.length && b.opaque && /^(none)?$/.test(b.blur), 'dusk dark, ground "black": themes.dusk-black, glass opaque and the bar unblurred', `${off.join(', ')} ${b.blur}`);
    await u.evaluate(() => { Rekta.prefs.set('ground', 'normal', { remember: false }); Rekta.prefs.set('theme', 'dark', { remember: false }); }); await u.waitForTimeout(400);
    const cycle = [];
    for (let i = 0; i < 2; i += 1) { await u.click('#ab-theme'); await u.waitForTimeout(400); cycle.push(await text(u, '#theme-word')); }
    ok(cycle.join(' ') === 'dusk system', 'the app bar\'s theme button goes from dark to dusk, then to system', cycle.join(' '));
    await u.close();
    for (const scheme of ['light', 'dark']) {
      const s = await open({ colorScheme: scheme, contrast: 'more' }), black = scheme === 'dark' ? 'dusk-black-contrast' : 'dusk-light-contrast';
      await s.evaluate(() => Rekta.prefs.set('theme', 'dusk', { remember: false })); await s.waitForTimeout(400);
      off = await shows(s, `dusk-${scheme}-contrast`);
      ok(!off.length, `dusk under a ${scheme} system that asks for more contrast: themes.dusk-${scheme}-contrast`, off.join(', '));
      await s.evaluate(() => Rekta.prefs.set('ground', 'black', { remember: false })); await s.waitForTimeout(400);
      off = await shows(s, black);
      ok(!off.length, `and with the ground "black": themes.${black}`, off.join(', '));
      await s.evaluate(() => { Rekta.prefs.set('ground', 'normal', { remember: false }); Rekta.prefs.set('contrast', 'normal', { remember: false }); }); await s.waitForTimeout(400);
      off = await shows(s, `dusk-${scheme}`);
      ok(!off.length, `dusk ${scheme}, contrast "normal" against the system's setting: themes.dusk-${scheme}`, off.join(', '));
      await s.close();
    }
  }
  const c = await open();
  const shading = (page) => page.evaluate(() => { const d = document.createElement('dialog'); d.className = 'rk-recent'; document.body.append(d); d.showModal(); const b = getComputedStyle(d, '::backdrop').backdropFilter; d.remove(); return b; });
  const plain = await measure(c);
  ok(!plain.framed && !plain.opaque && /blur/.test(plain.blur), 'in the normal case nothing changes: no frame, glass with its blur', JSON.stringify(plain));
  ok(/blur/.test(await shading(c)), 'in the normal case the recent stack\'s shading blurs');
  await c.evaluate(() => { Rekta.prefs.set('contrast', 'more', { remember: false }); Rekta.prefs.set('transparency', 'reduce', { remember: false }); });
  await c.waitForTimeout(400);
  const more = await measure(c);
  ok(more.low.r >= 7 && more.framed, 'contrast "more" from the prefs: 7:1 and the frames', `${more.low.what} ${more.low.r.toFixed(2)}`);
  ok(more.opaque && /^(none)?$/.test(more.blur) && await c.evaluate(() => { const s = document.createElement('div'); s.className = 'rk-scrim'; document.body.append(s); const b = getComputedStyle(s).backdropFilter; s.remove(); return b === 'none'; }),
    'transparency "reduce": glass is opaque, the bar and the scrim do not blur', more.blur);
  ok(await shading(c) === 'none', 'transparency "reduce": the shading behind the recent stack does not blur either');
  await c.evaluate(() => { Rekta.prefs.set('contrast', 'system', { remember: false }); Rekta.prefs.set('transparency', 'system', { remember: false }); });
  await c.close();
});

// The fixture of the next two blocks: two sections of tile units, the first with tiles or words to overflow.
const growSetup = () => {
  document.querySelector('#pan').scrollTo({ left: 0, behavior: 'instant' });
  for (const id of ['grow-a', 'grow-b']) {
    const sec = document.createElement('section'); sec.className = 'rk-sec'; sec.id = id; sec.setAttribute('aria-label', id);
    sec.style.setProperty('--rk-sec-w', 'calc(4 * var(--rk-tile-unit) + 4 * var(--rk-space-s))');
    sec.innerHTML = '<div class="rk-tiles" id="' + id + '-tiles"></div>';
    document.querySelector('#pan').prepend(sec);
  }
  document.querySelector('#grow-a').after(document.querySelector('#grow-b'));
  window.tiles = (n) => { document.querySelector('#grow-a-tiles').innerHTML = '<a class="rk-tile" href="#x"></a>'.repeat(n); };
  window.state = () => {
    const a = document.querySelector('#grow-a'), b = document.querySelector('#grow-b'), g = document.querySelector('#grow-a-tiles');
    return { overflow: a.scrollHeight > a.clientHeight, width: a.offsetWidth, content: g.getBoundingClientRect().width, columns: getComputedStyle(g).gridTemplateColumns.split(' ').length,
      gutter: a.offsetWidth - a.clientWidth, next: b.getBoundingClientRect().left - a.getBoundingClientRect().left - parseFloat(getComputedStyle(a.parentElement).columnGap), prop: a.style.getPropertyValue('--_rk-sec-gutter') };
  };
};

// A section that scrolls grows by its scrollbar's gutter (layout.md, the thin scrollbar): its tile columns and its
// content's width stay, the sections after it move on by exactly the gutter, and the section is as it was when the
// overflow ends. Classic scrollbars again, since the default browser hides them (the measured gutter is then 0).
block('section-gutter', 39, async () => {
  const sb = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
  const n = await outlast(await sb.newPage({ viewport: { width: 1440, height: 900 } }));
  n.on('pageerror', (e) => errors.push(`grow/scrollbars: ${e.message}`));
  await n.goto(base); await n.waitForTimeout(1200);
  await n.evaluate(growSetup);
  const settle = () => n.waitForTimeout(150);   // time, not frames: a page that never settles must fail a check, not hang the run
  await n.evaluate(() => window.tiles(4)); await settle();
  const flat = await n.evaluate(() => window.state());
  await n.evaluate(() => window.tiles(60)); await settle();
  const over = await n.evaluate(() => window.state());
  const gut = over.gutter;
  ok(!flat.overflow && flat.prop === '' && over.overflow && gut > 0, 'a tile-unit section overflows with a gutter only while it overflows', JSON.stringify({ flat, over }));
  ok(over.columns === flat.columns && Math.abs(over.content - flat.content) < 0.01, 'a section that overflows keeps its tile columns and its content width', JSON.stringify({ flat, over }));
  ok(Math.abs(over.width - flat.width - gut) < 0.01 && Math.abs(over.next - flat.next - gut) < 0.01, 'the section grows by exactly the gutter, so its neighbour moves on by it, the gap aside', JSON.stringify({ flat, over, gut }));
  await n.evaluate(() => window.tiles(4)); await settle();
  const back = await n.evaluate(() => window.state());
  ok(back.width === flat.width && back.prop === '' && back.next === flat.next, 'a section whose overflow ends is as wide as before', JSON.stringify({ flat, back }));

  // Under page zoom the gutter is a fraction of a pixel: still the same columns, and the content never narrower.
  // and once it has settled nothing more is written to the sections.
  const written = () => n.evaluate(() => new Promise((done) => {
    let k = 0; const mo = new MutationObserver((r) => { k += r.length; });
    document.querySelectorAll('#grow-a, #grow-b').forEach((f) => mo.observe(f, { attributes: true, attributeFilter: ['style'] }));
    setTimeout(() => { mo.disconnect(); done(k); }, 1000);
  }));
  for (const z of [0.75, 0.9, 1.1, 1.25, 1.5]) {
    await n.evaluate((x) => { document.documentElement.style.zoom = x; window.tiles(4); }, z); await settle();
    const zf = await n.evaluate(() => window.state());
    await n.evaluate(() => window.tiles(60)); await settle();
    const zo = await n.evaluate(() => window.state());
    ok(zo.overflow && zo.columns === zf.columns && zo.content >= zf.content - 0.01, `at zoom ${z} an overflowing section keeps its columns and its content width`, JSON.stringify({ zf, zo }));
    const still = await written();
    ok(still === 0, `at zoom ${z} the section's gutter settles: a second later nothing is written`, String(still));
  }
  await n.evaluate(() => { document.documentElement.style.zoom = ''; window.tiles(4); }); await settle();

  // The last section: the panorama still ends with it flush left, grown or not.
  const atEnd = (k) => n.evaluate(async (count) => {
    window.tiles(count);
    for (let i = 0; i < 4; i += 1) await new Promise((r) => requestAnimationFrame(r));
    const pan = document.querySelector('#pan'); pan.style.scrollBehavior = 'auto'; pan.scrollLeft = pan.scrollWidth;
    return document.querySelector('#grow-a').getBoundingClientRect().left - pan.getBoundingClientRect().left;
  }, k);
  await n.evaluate(() => {
    const a = document.querySelector('#grow-a'), pan = document.querySelector('#pan');
    a.style.removeProperty('--rk-sec-w'); pan.querySelector('.rk-panorama-end').before(a);
  });
  await settle();
  const endFlat = await atEnd(4), endOver = await atEnd(60);
  ok(Math.abs(endFlat - endOver) < 0.5, 'the last section still ends the panorama in the same place while it overflows', JSON.stringify({ endFlat, endOver }));

  // No loop: text whose height crosses the section's at either width settles after every step, within a frame or two.
  await n.evaluate(() => {
    const g = document.querySelector('#grow-a-tiles'); g.outerHTML = '<p id="grow-a-tiles" class="rk-copy"></p>';
    const a = document.querySelector('#grow-a'); a.style.height = '300px'; a.style.maxHeight = '300px';
    window.words = (k) => { document.querySelector('#grow-a-tiles').textContent = Array.from({ length: k }, (_, i) => 'word' + (i % 7)).join(' '); };
  });
  let first = 0;
  for (let k = 1; k < 400 && !first; k += 1) { await n.evaluate((x) => window.words(x), k); if (await n.evaluate(() => document.querySelector('#grow-a').scrollHeight > document.querySelector('#grow-a').clientHeight + 0)) first = k; }
  const seen = [];
  for (let k = Math.max(1, first - 12); k <= first + 12; k += 1) {
    await n.evaluate((x) => window.words(x), k); await settle();
    const samples = await n.evaluate(async () => {      // frame after frame: a loop writes in every one
      const seenHere = [];
      for (let i = 0; i < 12; i += 1) { const s = window.state(); seenHere.push([s.width, s.prop]); await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); }
      return seenHere;
    });
    const steady = samples.every((x) => x[0] === samples[0][0] && x[1] === samples[0][1]);
    const fin = await n.evaluate(() => window.state());
    seen.push({ k, steady, grown: fin.prop !== '', overflow: fin.overflow });
    ok(steady && (fin.prop !== '') === fin.overflow, `text of ${k} words: the section settles, grown only while it overflows`, JSON.stringify({ samples, fin }));
  }
  ok(first > 1 && seen.some((x) => x.grown) && seen.some((x) => !x.grown), 'the text sweep crosses the overflow edge', JSON.stringify({ first }));
  await n.close(); await sb.close();
});

// With an overlay scrollbar (the default browser here) the bar takes no room: an overflowing section stays as it is, with no
// gutter, in both directions of writing.
block('section-overlay-bar', 5, async () => {
for (const dir of ['ltr', 'rtl']) {
  const n = await open();
  await n.evaluate((d) => { document.documentElement.dir = d; }, dir);
  await n.evaluate(growSetup);
  const settle = () => n.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
  await n.evaluate(() => window.tiles(4)); await settle();
  const flat = await n.evaluate(() => window.state());
  await n.evaluate(() => window.tiles(60)); await settle();
  await n.setViewportSize({ width: 1439, height: 900 }); await settle();   // a resize makes the panorama measure again
  const over = await n.evaluate(() => window.state());
  ok(over.overflow && over.prop === '' && over.width === flat.width && over.columns === flat.columns && over.gutter === 0, `an overlay scrollbar (${dir}): an overflowing section keeps its width and columns and gets no gutter`, JSON.stringify({ flat, over }));
  await n.close();
}
});

// The facets pivot() shows side by side grow by the gutter too, measured by the same function, in both directions of
// writing: the content and tile columns stay while a facet overflows. A forced re-fit (the row's width changes by a
// pixel) shows a gutter that is a fixed number instead of a measurement.
const facetSetup = () => {
  const box = document.createElement('div'); box.id = 'fx'; box.className = 'rk'; box.style.cssText = 'position:fixed;left:0;top:0;width:1500px;z-index:-1';
  box.innerHTML = '<div class="rk-pivot" role="tablist" aria-label="g" style="--rk-pivot-wide: 900px">'
    + [0, 1].map((i) => `<button role="tab" id="gt${i}" aria-controls="gf${i}" aria-selected="${i === 0}">facet ${i}</button>`).join('') + '</div>'
    + '<div id="gfs">' + [0, 1].map((i) => `<div role="tabpanel" id="gf${i}" style="--rk-sec-w: calc(4 * var(--rk-tile-unit) + 4 * var(--rk-space-s))"><div class="rk-tiles" id="gf${i}-tiles"></div></div>`).join('') + '</div>';
  document.body.append(box);
  window.fpv = Rekta.pivot(box.firstChild);
  window.tiles = (n) => { document.querySelector('#gf0-tiles').innerHTML = '<a class="rk-tile" href="#x"></a>'.repeat(n); };
  window.state = () => {
    const a = document.querySelector('#gf0'), b = document.querySelector('#gf1'), g = document.querySelector('#gf0-tiles');
    return { wide: window.fpv.wide, overflow: a.scrollHeight > a.clientHeight, width: a.offsetWidth, content: g.getBoundingClientRect().width, columns: getComputedStyle(g).gridTemplateColumns.split(' ').length,
      gutter: a.offsetWidth - a.clientWidth, next: Math.abs(b.getBoundingClientRect()[document.documentElement.dir === 'rtl' ? 'right' : 'left'] - a.getBoundingClientRect()[document.documentElement.dir === 'rtl' ? 'right' : 'left']), prop: a.style.getPropertyValue('--_rk-sec-gutter') };
  };
  window.refit = () => { const x = document.querySelector('#fx'); x.style.width = x.style.width === '1500px' ? '1499px' : '1500px'; window.fpv.layout(); };
};
const frames = (n) => n.waitForTimeout(150);   // time, not frames: a page that never settles must fail a check, not hang the run
// How many times a facet's style is written in a second: a gutter that settles writes nothing more.
const writes = (n) => n.evaluate(() => new Promise((done) => {
  let k = 0; const mo = new MutationObserver((r) => { k += r.length; });
  document.querySelectorAll('#gf0, #gf1').forEach((f) => mo.observe(f, { attributes: true, attributeFilter: ['style'] }));
  setTimeout(() => { mo.disconnect(); done(k); }, 1000);
}));
block('facet-gutter', 27, async () => {
for (const dir of ['ltr', 'rtl']) {
  const sb = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
  const n = await outlast(await sb.newPage({ viewport: { width: 1600, height: 900 } }));
  n.on('pageerror', (e) => errors.push(`facet grow/${dir}: ${e.message}`));
  await n.goto(base); await n.waitForTimeout(1200);
  await n.evaluate((d) => { document.documentElement.dir = d; }, dir);
  await n.evaluate(facetSetup); await n.evaluate(() => window.tiles(4)); await frames(n);
  const flat = await n.evaluate(() => window.state());
  await n.evaluate(() => window.tiles(60)); await frames(n);
  const over = await n.evaluate(() => window.state());
  ok(flat.wide && !flat.overflow && flat.prop === '' && over.overflow && over.gutter > 0 && over.prop !== '', `a facet (${dir}, classic bar) has a gutter only while it overflows`, JSON.stringify({ flat, over }));
  ok(over.columns === flat.columns && Math.abs(over.content - flat.content) < 0.01, `an overflowing facet (${dir}) keeps its tile columns and content width`, JSON.stringify({ flat, over }));
  ok(Math.abs(over.width - flat.width - over.gutter) < 0.01 && Math.abs(over.next - flat.next - over.gutter) < 0.01, `a facet (${dir}) grows by exactly the gutter, its neighbour moves on by it`, JSON.stringify({ flat, over }));
  await n.evaluate(() => window.refit()); await frames(n);
  const refit = await n.evaluate(() => window.state());
  ok(refit.prop === over.prop && refit.columns === flat.columns, `a facet (${dir}) measures again on a re-fit`, JSON.stringify({ over, refit }));
  await n.evaluate(() => window.tiles(4)); await frames(n);
  const back = await n.evaluate(() => window.state());
  ok(back.width === flat.width && back.prop === '', `a facet (${dir}) whose overflow ends is as wide as before`, JSON.stringify({ flat, back }));
  if (dir === 'ltr') for (const z of [0.75, 0.9, 1.1, 1.25, 1.5]) {
    await n.evaluate((x) => { document.documentElement.style.zoom = x; window.tiles(4); window.refit(); }, z); await frames(n);
    const zf = await n.evaluate(() => window.state());
    await n.evaluate(() => window.tiles(60)); await frames(n);
    const zo = await n.evaluate(() => window.state());
    const still = await writes(n);
    ok(zo.overflow && zo.columns === zf.columns && zo.content >= zf.content - 0.01, `at zoom ${z} an overflowing facet keeps its columns and content width`, JSON.stringify({ zf, zo }));
    ok(still === 0, `at zoom ${z} the gutter settles: a second later nothing is written`, String(still));
  }
  if (dir === 'ltr') {
    await n.evaluate(() => { document.documentElement.style.zoom = ''; window.tiles(60); window.refit(); }); await frames(n);
    const props = () => n.evaluate(() => ['#gf0', '#gf1'].map((id) => document.querySelector(id).style.getPropertyValue('--_rk-sec-gutter')));
    await n.evaluate(() => { window.tiles(60); document.querySelector('#gf1-tiles').innerHTML = '<a class="rk-tile" href="#x"></a>'.repeat(60); window.refit(); }); await frames(n);
    const wideProps = await props();
    await n.evaluate(() => { document.querySelector('#fx').style.width = '500px'; window.fpv.layout(); }); await frames(n);
    const narrowProps = await props();
    await n.evaluate(() => { document.querySelector('#fx').style.width = '1500px'; window.fpv.layout(); }); await frames(n);
    const againProps = await props();
    ok(wideProps.every(Boolean) && narrowProps.every((x) => x === '') && againProps.join() === wideProps.join(), 'narrow, every facet loses its gutter; wide again, it is measured again', JSON.stringify({ wideProps, narrowProps, againProps }));
    await n.evaluate(() => { window.fpv.destroy(); window.tiles(4); document.querySelector('#gf1-tiles').innerHTML = ''; }); await frames(n);
    ok((await props()).every(Boolean), 'after destroy() a facet whose content changes is left as it was', JSON.stringify(await props()));
  }
  await n.close(); await sb.close();
}
});

block('facet-overlay-bar', 5, async () => {
for (const dir of ['ltr', 'rtl']) {
  const n = await open();
  await n.evaluate((d) => { document.documentElement.dir = d; }, dir);
  await n.evaluate(facetSetup); await n.evaluate(() => window.tiles(4)); await frames(n);
  const flat = await n.evaluate(() => window.state());
  await n.evaluate(() => window.tiles(60)); await frames(n);
  await n.evaluate(() => window.refit()); await frames(n);
  const over = await n.evaluate(() => window.state());
  ok(flat.wide && over.overflow && over.prop === '' && over.width === flat.width && over.columns === flat.columns && over.gutter === 0, `an overlay scrollbar (${dir}): an overflowing facet keeps its width and columns and gets no gutter, also after a re-fit`, JSON.stringify({ flat, over }));
  await n.close();
}
});

block('sections', 22, async () => {
const p = await open();
ok(await p.evaluate(() => getComputedStyle(document.querySelector('#pan')).display === 'flex'), 'desktop panorama is sideways');
// The times written out, once: every other check takes them from the tokens and would follow one that has changed.
const times = await p.evaluate(() => ['press', 'quick', 'short', 'moderate', 'long'].map((n) => Rekta.tokens.ms(`--rk-duration-${n}`)).join());
ok(times === '100,150,250,400,600', 'press, quick, short, moderate and long take the times of motion.md', times);

// A section clips what runs past its sides, so the focus ring of a child flush with its edge stays whole (accessibility.md).
{
  const probe = () => {
    const sec = document.createElement('section'); sec.className = 'rk-sec'; sec.id = 't-ring';
    sec.innerHTML = '<button class="rk-btn" type="button">a</button><input class="rk-input" aria-label="b"><a class="rk-tile" href="#x" style="display:block;height:80px">c</a>'
      + '<a href="#y" class="rk-link">d</a><div class="rk-copy" tabindex="0">e</div><div class="rk-errors" tabindex="0">f</div>'
      + '<svg class="rk-chart-svg" tabindex="0" width="100" height="40"></svg>';
    document.querySelector('#pan').prepend(sec);
    const clip = sec.getBoundingClientRect(), kinds = [];
    for (const el of sec.children) {
      el.focus({ focusVisible: true });
      const s = getComputedStyle(el), reach = (parseFloat(s.outlineOffset) || 0) + (parseFloat(s.outlineWidth) || 0), r = el.getBoundingClientRect();
      kinds.push({ kind: el.getAttribute('class') || el.tagName, ring: s.outlineStyle === 'none' ? null : Math.round((r.left - Math.max(reach, 0)) * 100) / 100, clip: clip.left, display: getComputedStyle(sec).overflowX });
    }
    sec.remove();
    return kinds;
  };
  for (const [name, opts] of [['light', {}], ['dark', { colorScheme: 'dark' }], ['forced colours', { forcedColors: 'active' }], ['phone', { viewport: { width: 390, height: 800 } }]]) {
    const c = await open(opts);
    await c.keyboard.press('Tab');
    for (const k of await c.evaluate(probe)) ok(k.display === 'visible' || k.ring === null || k.ring >= k.clip - 0.01, `${name}: the focus ring of a flush ${k.kind} is not clipped by its section`, JSON.stringify(k));
    await c.close();
  }
}
// A jump puts a section's content where the first section's stands, in line with the strip.
{
  const c = await open();
  const off = await c.evaluate(async () => {
    const pan = document.querySelector('#pan'), sec = document.querySelector('#roots');
    window.site.home.goTo('roots', { focus: false, instant: true });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return sec.getBoundingClientRect().left + parseFloat(getComputedStyle(sec).paddingLeft) - pan.getBoundingClientRect().left - parseFloat(getComputedStyle(pan).paddingLeft);
  });
  ok(Math.abs(off) <= 0.5, 'a jump puts a section\'s content in line with the strip', off);
  await c.close();
}
// Focus scrolled into a section brings its ring along: Tab and Shift+Tab to the scrolling edges leave no ring cut at the
// top or bottom of the section's visible box, once the section has glided there, however fast the presses came.
{
  const c = await open();
  await c.evaluate(() => {
    const sec = document.createElement('section'); sec.className = 'rk-sec'; sec.id = 't-scroll';
    sec.innerHTML = Array.from({ length: 30 }, (_, i) => (i % 2 ? '<div class="rk-errors" tabindex="0">e</div>' : '<button class="rk-btn" type="button">b</button>')).join('');
    document.querySelector('#pan').prepend(sec);
    sec.firstChild.focus({ focusVisible: true });
  });
  const cut = () => c.evaluate(() => {
    const el = document.activeElement, s = getComputedStyle(el), r = el.getBoundingClientRect(), box = document.querySelector('#t-scroll').getBoundingClientRect(), pan = document.querySelector('#pan').getBoundingClientRect();
    const reach = Math.max(parseFloat(s.outlineOffset) || 0, 0) + (parseFloat(s.outlineWidth) || 0);
    return { id: el.className, top: r.top - reach - Math.max(box.top, pan.top), bottom: Math.min(box.bottom, pan.bottom) - (r.bottom + reach) };
  });
  const settled = () => c.evaluate(async () => { const n = document.querySelector('#t-scroll'); for (let last = NaN, same = 0; same < 4; same = n.scrollTop === last ? same + 1 : 0) { last = n.scrollTop; await new Promise((r) => requestAnimationFrame(r)); } });
  const bad = [];
  for (const presses of [1, 4]) for (const key of ['Tab', 'Shift+Tab']) {
    for (let i = 0; i < Math.floor(29 / presses); i += 1) { for (let k = 0; k < presses; k += 1) await c.keyboard.press(key); await settled(); const m = await cut(); if (m.id && (m.top < -0.5 || m.bottom < -0.5)) bad.push(`${key} ${i} ${JSON.stringify(m)}`); }
  }
  ok(!bad.length, 'a focus scrolled into a section keeps its whole ring at the top and the bottom', bad.slice(0, 3).join('; '));
  await c.close();
}
// A section's space (layout.md): space-xl above and below its content, space-l from its title to what follows, space-m
// between two other blocks; rows and the tile gap keep space-s.
{
  const space = await p.evaluate(() => {
    const sec = document.querySelector('#colour'), [title, text, tiles] = sec.children, cs = getComputedStyle(sec), r = (e) => e.getBoundingClientRect();
    const px = (n) => Rekta.tokens.px(`--rk-space-${n}`), row = getComputedStyle(document.querySelector('.rk-sec .rk-rows > li'));
    return {
      padding: parseFloat(cs.paddingTop) === px('xl') && parseFloat(cs.paddingBottom) === px('xl'),
      title: title.classList.contains('rk-group') && Math.abs(r(text).top - r(title).bottom - px('l')) < 0.5,
      blocks: Math.abs(r(tiles).top - r(text).bottom - px('m')) < 0.5,
      rows: parseFloat(row.paddingTop) === px('s'), tiles: parseFloat(getComputedStyle(tiles).rowGap) === px('s'),
      gaps: [r(text).top - r(title).bottom, r(tiles).top - r(text).bottom].map((x) => +x.toFixed(1)),
    };
  });
  ok(space.padding && space.title && space.blocks && space.rows && space.tiles, 'a section: space-xl above and below, space-l after its title, space-m between other blocks, rows and tiles at space-s', JSON.stringify(space));
}
ok(await p.evaluate(() => document.querySelector('#back').hidden), 'app bar back hidden at home');
ok(await p.evaluate(() => { const n = document.querySelector('#nav'); return n.scrollHeight <= n.clientHeight + 1; }), 'the section strip is not cut');

// Generated from the tokens, measured live.
const count = await p.evaluate(() => JSON.parse(document.querySelector('#tokens-data').textContent).length);
ok((await text(p, '#token-count')) === String(count), 'the tokens tile counts the tokens');
ok(await p.evaluate(() => [...document.querySelectorAll('[data-ratio]')].every((b) => /^\d+\.\d:1$/.test(b.textContent))), 'contrast is measured live');
ok(!(await p.evaluate(() => /\{\{|<!--@/.test(document.body.innerHTML))), 'every placeholder was filled at build time');
// The pivot's size change takes ease-base and the live pulse the in-out curve from their tokens, not CSS keywords.
{
  const c = await p.evaluate(() => ({ pivot: getComputedStyle(document.querySelector('.rk-pivot > a')).transitionTimingFunction.split(', cubic')[0], pulse: getComputedStyle(document.querySelector('.rk-pulse')).animationTimingFunction }));
  ok(c.pivot === 'cubic-bezier(0.24, 0.21, 0.15, 1)' && c.pulse === 'cubic-bezier(0.24, 0.21, 0.15, 1)', 'the pivot size change uses ease-base and so does the pulse, from its token', JSON.stringify(c));
}
ok((await p.evaluate(() => { const seen = new Set(), twice = []; document.querySelectorAll('[id]').forEach((e) => { if (seen.has(e.id)) twice.push(e.id); seen.add(e.id); }); return twice.join(); })) === '', 'every id is unique');
});

// Tile → place: the motion, the address, the title, focus; the crumb back. The motion is read in the moment the parts
// start to leave, by an observer set before the click: a look after the click returns could come too late.
block('place-change', 8, async () => {
const p = await open();
await p.evaluate(() => {
  window.tGoing = null;
  const mo = new MutationObserver(() => {
    const parts = [...document.querySelectorAll('[data-rk-turn="leave"]')];
    if (!parts.length || window.tGoing) return;
    window.tGoing = { n: parts.length, names: [...new Set(parts.map((u) => getComputedStyle(u).animationName))].join('; '), ways: [...new Set(parts.map((u) => u.style.getPropertyValue('--_rk-turn-way')))].join('; ') };
    mo.disconnect();
  });
  mo.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['data-rk-turn'] });
});
await p.click('#tile-notes');
{
  await until(p, () => p.evaluate(() => !!window.tGoing), 2000);
  const t = await p.evaluate(() => window.tGoing || { n: 0 });
  ok(t.n > 3 && t.names === 'rk-leave, rk-leave-fade' && t.ways === '-32px, 0px', 'a press on a tile: every part of the place slides away, forward', JSON.stringify(t));
}
await p.screenshot({ path: join(shots, 'go-mid.png') });
await p.waitForTimeout(TURN);
ok(await visible(p, 'notes') && !(await visible(p, 'home')), 'the release notes show, home hides');
ok((await p.evaluate(() => location.hash)) === '#notes' && (await p.title()) === 'Rekta 0.2 · Rekta Design', 'address and title name the place', await p.title());
ok((await focused(p)) === 'notes-title', 'focus on the place title', await focused(p));
await p.click('[data-rk-place=notes] .rk-crumb'); await p.waitForTimeout(TURN);
ok(await visible(p, 'home') && (await p.evaluate(() => location.hash)) === '', 'the crumb goes back home');
ok((await focused(p)) === 'tile-notes', 'focus back on the opening tile', await focused(p));
// The tapped part carries its title into the place it opens (#145): the title stands while the rest leaves, then
// travels on ease-pivot-glide over duration-part to the new place's title and lands on its pixels; the new place's
// parts arrive from the middle of the travel on. Back runs it the other way. Nothing is left behind, and focus lands.
{
  const copies = () => p.evaluate(() => [...document.body.children].filter((c) => c.getAttribute('aria-hidden') === 'true' && c.style.position === 'fixed').map((c) => c.textContent.trim()));
  // The page itself looks, from before the press on: all of it is over in half a second.
  await p.evaluate(() => {
    const seen = window.tCarry = {}, title = document.querySelector('#notes-title'), source = document.querySelector('#tile-notes [data-rk-carry]');
    const copies = () => [...document.body.children].filter((c) => c.getAttribute('aria-hidden') === 'true' && c.style.position === 'fixed');
    new MutationObserver((_, mo) => {
      const now = copies(), copy = now.find((c) => c.textContent.trim() === 'Rekta 0.2');
      if (now.length && !seen.standing) Object.assign(seen, { standing: now.map((c) => c.textContent.trim()), source: getComputedStyle(source).opacity, set: getComputedStyle(now[0]).fontFeatureSettings });
      const parts = [...document.querySelectorAll('[data-rk-place=notes] [data-rk-turn]')];
      if (!copy || !parts.length) return;
      const a = copy.getAnimations()[0], r = title.getBoundingClientRect();
      seen.flight = { at: [Math.round(parseFloat(copy.style.left) - r.left), Math.round(parseFloat(copy.style.top) - r.top)].join(), lands: a.effect.getKeyframes().at(-1).transform, d: a.effect.getTiming().duration, ease: a.effect.getTiming().easing, title: getComputedStyle(title).opacity, first: Math.min(...parts.map((u) => parseFloat(u.style.getPropertyValue('--_rk-turn-delay')))) };
      mo.disconnect();
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-rk-turn'] });
  });
  await p.click('#tile-notes');
  await until(p, () => p.evaluate(() => !!window.tCarry.flight), 2000);
  const { flight, ...leaving } = await p.evaluate(() => window.tCarry);
  const settled = () => p.evaluate(() => ({ title: getComputedStyle(document.querySelector('#notes-title')).opacity, source: document.querySelector('#tile-notes [data-rk-carry]').style.opacity, left: [...document.body.children].filter((c) => c.style.position === 'fixed' && c.getAttribute('aria-hidden') === 'true').length }));
  let after = null;
  await until(p, async () => (after = await settled()) && after.title === '1' && !after.left, 3000);
  ok(leaving.source === '0' && leaving.standing.includes('0.2'), 'leaving, the tapped tile\'s title stands while its tile leaves', JSON.stringify(leaving));
  ok(leaving.set === '"ss02"', 'the carried title keeps the disambiguation set of the title it copies', String(leaving.set));
  ok(flight && flight.at === '0,0' && flight.lands === 'none' && flight.d === 400 && flight.ease === 'cubic-bezier(0.65, 0, 0.35, 1)' && flight.title === '0' && flight.first >= 200, 'the title travels to the new place\'s title on ease-pivot-glide and lands on its pixels; the rest arrive from the middle', JSON.stringify(flight));
  ok(after.title === '1' && after.source === '' && !after.left && (await focused(p)) === 'notes-title', 'once landed the title is the place\'s own and has focus; nothing is left behind', JSON.stringify(after));
  await p.waitForTimeout(TURN);
  await p.click('[data-rk-place=notes] .rk-crumb');
  let back = [];
  await until(p, async () => (back = await copies()).includes('Rekta 0.2'), 1500);
  let home = null;
  await until(p, async () => (home = await p.evaluate(() => ({ tile: getComputedStyle(document.querySelector('#tile-notes [data-rk-carry]')).opacity, title: document.querySelector('#notes-title').style.opacity, left: [...document.body.children].filter((c) => c.style.position === 'fixed' && c.getAttribute('aria-hidden') === 'true').length }))) && home.tile === '1' && !home.left, 3000);
  ok(back.includes('Rekta 0.2') && home.tile === '1' && home.title === '' && !home.left && (await visible(p, 'home')) && (await focused(p)) === 'tile-notes', 'back, the place\'s title travels into the tile that opened it, and focus returns to the tile', JSON.stringify({ back, home }));
  await p.waitForTimeout(TURN);
}

// Browser back and forward; Escape; a navigation during a change.
await p.click('#tile-tokens');
ok(await arrived(p, 'tokens'), 'the tokens place shows');
await p.screenshot({ path: join(shots, 'tokens.png') });
await p.goBack();
ok(await arrived(p, 'home'), 'browser back shows home');
await p.goForward();
ok(await arrived(p, 'tokens'), 'browser forward shows the tokens');
await p.keyboard.press('Escape');
ok(await arrived(p, 'home') && (await focused(p)) === 'tile-tokens', 'Escape goes back, focus on the tile', await focused(p));
await p.click('#tile-notes'); await p.waitForTimeout(80);
await p.goBack(); await p.waitForTimeout(TURN + 300);   /* home shows alone before the change begins, too */
ok(await arrived(p, 'home'), 'back during a change lands home, one place shows');
});

// Panorama: keys, the pivot, the wheel; the sections-seen tile.
block('panorama', 8, async () => {
const p = await open();
await p.focus('#pan');
await p.keyboard.press('End'); await p.waitForTimeout(900);
ok((await p.getAttribute('#nav a[href="#start"]', 'aria-current')) === 'location', 'End jumps to the last section');
await p.keyboard.press('Home'); await p.waitForTimeout(900);
ok((await p.getAttribute('#nav a[href="#overview"]', 'aria-current')) === 'location', 'Home jumps to the first section');
await go(p, 'lists');
ok((await focused(p)) === 'lists-title' && (await p.evaluate(() => location.hash)) === '', 'a pivot jump focuses the heading, changes no address', await focused(p));
ok(+(await text(p, '#seen-n')) >= 2, 'sections seen counts', await text(p, '#seen-n'));
const strip = () => p.evaluate(() => { const n = document.querySelector('#nav'), a = n.querySelector('[aria-current]'), b = a.previousElementSibling, w = n.getBoundingClientRect(); return { active: a.getBoundingClientRect().left >= w.left && a.getBoundingClientRect().right <= w.right, before: b.getBoundingClientRect().left >= w.left, left: Math.round(a.getBoundingClientRect().left) }; });
const s1 = await strip();
ok(s1.active && s1.before && s1.left > 200, 'the strip glides by place: the active title whole, the one before it in reach', JSON.stringify(s1));
await go(p, 'overview');
const x0 = await p.evaluate(() => document.querySelector('#pan').scrollLeft);
await p.mouse.move(700, 500); await p.mouse.wheel(0, 300); await p.waitForTimeout(300);
ok((await p.evaluate(() => document.querySelector('#pan').scrollLeft)) > x0, 'a vertical wheel moves the panorama sideways');
ok(+(await text(p, '[data-live=fps] [data-v]')) > 0, 'the live tile measures frames', await text(p, '[data-live=fps] [data-v]'));
{
  // A gesture that runs a section into its end stays there, and nothing cancels it: the platform answers at the end.
  const xWas = await p.evaluate(() => {
    const pan = document.querySelector('#pan'), sec = document.querySelector('#overview'), was = pan.scrollLeft;
    pan.scrollTo({ left: 0, behavior: 'instant' }); sec.scrollTop = sec.scrollHeight - sec.clientHeight - 40;
    window.tCancelled = 0; addEventListener('wheel', (e) => { if (e.defaultPrevented) window.tCancelled += 1; });
    return was;
  });
  // The events of one gesture must lie closer than the latch, and the one before it further: the latch is raised over any
  // gap a busy runner makes, the pause that starts a new gesture is longer than it, and the end waits on the release.
  await p.mouse.move(300, 500);
  await p.evaluate((ms) => document.documentElement.style.setProperty('--rk-duration-wheel-latch', `${ms}ms`), WHEEL_LATCH);
  await p.pass(WHEEL_LATCH + 100);
  for (let i = 0; i < 6; i += 1) await p.mouse.wheel(0, 100);
  const during = await p.evaluate(() => getComputedStyle(document.querySelector('#overview')).overscrollBehaviorY);
  await until(p, () => p.evaluate(() => getComputedStyle(document.querySelector('#overview')).overscrollBehaviorY === 'auto'), WHEEL_LATCH + 3000);
  const end = await p.evaluate(() => { const sec = document.querySelector('#overview'); return { atEnd: sec.scrollTop >= sec.scrollHeight - sec.clientHeight - 1, pan: document.querySelector('#pan').scrollLeft, page: scrollY, cancelled: window.tCancelled, after: getComputedStyle(sec).overscrollBehaviorY }; });
  ok(end.atEnd && end.pan === 0 && end.page === 0 && end.cancelled === 0 && during === 'contain' && end.after === 'auto',
    'a wheel gesture that runs a section into its end stays there, uncancelled: the section holds its scroll chain while the gesture lasts', JSON.stringify({ during, ...end }));
  await p.evaluate((x) => document.querySelector('#pan').scrollTo({ left: x, behavior: 'instant' }), xWas);

  // A product that turned the platform's answer off keeps it off: the gesture holds nothing the stylesheet said `none` to.
  const tag = await p.addStyleTag({ content: '#overview { overscroll-behavior-y: none; }' });
  await p.evaluate(() => {
    const sec = document.querySelector('#overview'); sec.scrollTop = sec.scrollHeight - sec.clientHeight - 40;
    window.tSeen = []; window.tWatch = new MutationObserver(() => window.tSeen.push(sec.style.overscrollBehaviorY));
    window.tWatch.observe(sec, { attributes: true, attributeFilter: ['style'] });
  });
  await p.pass(WHEEL_LATCH + 100);
  for (let i = 0; i < 6; i += 1) await p.mouse.wheel(0, 100);
  const kept = await p.evaluate(() => { const sec = document.querySelector('#overview'); window.tWatch.disconnect(); return { during: getComputedStyle(sec).overscrollBehaviorY, inline: sec.style.overscrollBehaviorY, seen: window.tSeen }; });
  ok(kept.during === 'none' && kept.inline === '' && !kept.seen.includes('contain'), 'a section the stylesheet gave overscroll-behavior none stays none during a wheel gesture', JSON.stringify(kept));
  await tag.evaluate((n) => n.remove());
  await p.evaluate(() => document.documentElement.style.removeProperty('--rk-duration-wheel-latch'));
}
});

// The section being read stays when the window's class changes, both ways; whoever stood at the very top stays there, with
// what is above the panorama (layout.md, "Window-size classes").
block('panorama-reading-place', 4, async () => {
  const lines = [1, 12, 40, 25, 18], NARROW = { width: 466, height: 678 }, WIDE = { width: 900, height: 800 };
  const page = `<style>@container rk (min-width: 760px) { .rk-panorama { height: 560px } } .rk-place { min-height: 0 }</style><div id="room"><main class="rk-place"><header style="height:136px">shelf</header><nav class="rk-pivot" id="nav">${lines.map((_, i) => `<a href="#s${i}">section ${i}</a>`).join('')}</nav>`
    + `<div class="rk-panorama" id="pan" aria-label="sections">${lines.map((n, i) => `<section class="rk-sec" id="s${i}"><h2 class="rk-group">section ${i}</h2>${'<p>line</p>'.repeat(n)}</section>`).join('')}<div class="rk-panorama-end"></div></div></main></div>`;
  const at = (p) => p.evaluate(() => { const el = document.getElementById('pan'), side = getComputedStyle(el).display === 'flex', r = document.getElementById(window.pan.current.id).getBoundingClientRect(); return { current: window.pan.current.id, side, y: Math.round(scrollY), x: Math.round(el.scrollLeft), edge: Math.round(side ? r.left : r.top) }; });
  const read = (p, i) => p.evaluate((n) => { const el = document.getElementById('pan'), r = document.getElementById(`s${n}`).getBoundingClientRect(); if (getComputedStyle(el).display === 'flex') el.scrollTo({ left: el.scrollLeft + r.left - 32, behavior: 'instant' }); else scrollTo({ top: scrollY + r.top - 50, behavior: 'instant' }); }, i);
  const start = async (size) => { const p = await bare(page, { viewport: size }); await p.evaluate(() => { window.pan = Rekta.panorama(document.getElementById('pan'), { pivot: document.getElementById('nav') }); }); await p.waitForTimeout(200); return p; };
  const seen = [];
  for (const [from, to] of [[NARROW, WIDE], [WIDE, NARROW]]) for (const i of [1, 2, 4]) {
    const p = await start(from); await read(p, i); await p.waitForTimeout(200); const was = await at(p);
    await p.setViewportSize(to); await p.waitForTimeout(300); const is = await at(p);
    seen.push({ i, was: was.current, ...is }); await p.close();
  }
  ok(seen.every((s) => s.was === `s${s.i}` && s.current === s.was && s.edge >= 0 && s.edge < 60), 'beginning, middle and end, both ways: the section read stays, at its edge', JSON.stringify(seen));
  {
    const p = await start(WIDE); await p.setViewportSize(NARROW); await p.waitForTimeout(300); const stacked = await at(p);
    // Less above it, and the second section reaches the first third of the window too.
    await p.evaluate(() => { document.querySelector('header').style.height = '20px'; scrollTo({ top: 900, behavior: 'instant' }); }); await p.waitForTimeout(200); await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await p.waitForTimeout(200);
    const back = await at(p); await p.setViewportSize(WIDE); await p.waitForTimeout(300); const wide = await at(p);
    ok(stacked.y === 0 && stacked.current === 's0', 'at the very top nothing scrolls away when the sections stack', JSON.stringify(stacked));
    ok(back.current === 's0' && wide.current === 's0' && wide.x === 0, 'at the very top it is the first section, however short, and side by side it stands at the start', JSON.stringify({ back, wide }));
    await p.close();
  }
  {
    // The browser moves a page that has become shorter by itself, and its scroll event comes before the panorama has been measured.
    const p = await start({ width: 1000, height: 678 });
    await p.evaluate(() => { document.getElementById('room').style.width = '466px'; }); await p.waitForTimeout(200); await read(p, 3); await p.waitForTimeout(200); const was = await at(p);
    await p.evaluate(() => { document.getElementById('room').style.width = ''; void document.getElementById('pan').getBoundingClientRect(); }); await p.waitForTimeout(300); const is = await at(p);
    ok(was.current === 's3' && !was.side && is.side && is.current === 's3' && is.x > 0, 'a page that becomes shorter does not lose the section before the panorama goes to it', JSON.stringify({ was, is }));
    await p.close();
  }
});

// Tile grids (#129): one tab stop; the arrows by position, the shared row or column first, a tie to the better-aligned
// one, on into the next grid of the panorama, no wrap; Home End; letters jump (#134). A fixture with a known layout.
block('tile-grids', 3, async () => {
const p = await open();
{
  const at = () => p.evaluate(() => document.activeElement.textContent);
  ok(await p.evaluate(() => { const g = document.querySelector('#tile-tokens').closest('.rk-tiles'); return g.hasAttribute('data-rk-grid') && [...g.querySelectorAll('a.rk-tile')].filter((t) => t.tabIndex === 0).length === 1; }),
    'start(): the overview\'s grid of tiles that open is one tab stop');
  await p.evaluate(() => {
    const pan = document.createElement('div'); pan.className = 'rk-panorama'; pan.id = 't-pan';
    pan.style.cssText = 'display:block;position:fixed;inset:0 auto auto 0;width:800px;height:400px;padding:0;overflow:visible;z-index:999;background:var(--rk-bg)';
    const grid = (left, top, names) => `<div class="rk-tiles" style="position:absolute;left:${left}px;top:${top}px;display:grid;grid-template-columns:repeat(3,100px);grid-auto-rows:100px;gap:8px">${names.map((n, i) => `<a class="rk-tile${n === 'alpha' ? ' rk-w2' : ''}" href="#" id="t-${n}">${n}</a>`).join('')}</div>`;
    pan.innerHTML = grid(0, 0, ['alpha', 'beta', 'bravo', 'charlie', 'delta']) + grid(400, 50, ['echo', 'foxtrot']);
    pan.addEventListener('click', (e) => e.preventDefault());
    document.querySelector('.rk').append(pan);
    window.tGrids = [...pan.querySelectorAll('.rk-tiles')].map((g) => Rekta.grid(g));
  });
  ok(await p.evaluate(() => [...document.querySelectorAll('#t-pan .rk-tiles')].every((g) => [...g.children].filter((t) => t.tabIndex === 0).length === 1)), 'grid(): each grid one tab stop');
  await p.focus('#t-alpha');
  const keys = async (...k) => { for (const x of k) await p.keyboard.press(x); };
  await keys('ArrowRight'); const r1 = await at();
  await keys('ArrowDown'); const d1 = await at();
  await keys('ArrowLeft', 'ArrowLeft'); const l2 = await at();
  await keys('ArrowLeft'); const edge = await at();
  await keys('ArrowUp'); const up = await at();
  ok(r1 === 'beta' && d1 === 'delta' && l2 === 'bravo' && edge === 'bravo' && up === 'alpha', 'the arrows: → beta, ↓ delta, ← ← bravo, ← at the edge stays, ↑ alpha (a wide tile above)', [r1, d1, l2, edge, up].join(' '));
  await keys('ArrowRight', 'ArrowRight'); const across = await at();
  const stops = await p.evaluate(() => [...document.querySelectorAll('#t-pan a')].filter((t) => t.tabIndex === 0).map((t) => t.textContent).join());
  ok(across === 'echo' && stops === 'beta,echo', '→ at a grid\'s end goes on into the next grid of the panorama; each keeps its tab stop', `${across} / ${stops}`);
  await keys('ArrowDown'); const below = await at();
  await keys('ArrowLeft'); const tie = await at();
  ok(below === 'echo' && tie === 'beta', '↓ with nothing below stays; ← on a tie takes the better-aligned tile', `${below} ${tie}`);
  await keys('End'); const end = await at(); await keys('Home'); const home = await at();
  ok(end === 'delta' && home === 'alpha', 'Home and End: the grid\'s first and last tile', `${end} ${home}`);
  await keys('b'); const b1 = await at(); await keys('r'); const br = await at();
  await p.pass(1100); await keys('e'); const e1 = await at();
  ok(b1 === 'beta' && br === 'bravo' && e1 === 'echo', 'letters jump: b to beta, b r to bravo, after a pause e to echo in the next grid', `${b1} ${br} ${e1}`);
  await p.focus('#t-alpha'); await keys('Tab');
  ok(await p.evaluate(() => !document.activeElement.closest('#t-pan .rk-tiles:first-child')), 'Tab leaves the grid', await p.evaluate(() => document.activeElement.id || document.activeElement.tagName));
  await p.evaluate(() => { window.tGrids.forEach((g) => g.destroy()); document.querySelector('#t-pan').remove(); });
}
});

// From a wide tile to two below it that share as much of it to within a fraction of a pixel: the first in reading order.
block('tile-grid-tie', 1, async () => {
  const at = (id, left, top, width) => `<a class="rk-tile" href="#" id="${id}" style="position:absolute;left:${left}px;top:${top}px;width:${width}px;height:100px">${id}</a>`;
  const p = await bare(`<div class="rk-tiles" id="grid" style="display:block;position:relative;height:320px">${at('wide', 0, 0, 208)}${at('first', 0, 108, 100)}${at('second', 107.6, 108, 100.4)}${at('foot', 0, 216, 208)}</div>`);
  await p.evaluate(() => Rekta.grid(document.getElementById('grid')));
  const from = async (id, key) => { await p.focus(`#${id}`); await p.keyboard.press(key); return focused(p); };
  const seen = [await from('wide', 'ArrowDown'), await from('foot', 'ArrowUp'), await from('second', 'ArrowUp')];
  ok(seen.join() === 'first,first,wide', 'between two tiles equally near, the arrow takes the first in reading order', seen.join());
  await p.close();
});

// Tiles: a button tile opens a sheet.
block('facets', 9, async () => {
const p = await open();
await go(p, 'tiles');
await p.click('#tile-presses'); await p.waitForTimeout(300);
ok((await sheetTitle(p)) === 'A button tile opens a sheet.' && (await text(p, '#presses')) !== '0', 'a button tile opens a sheet; presses count');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);

// Panorama section: a pivot with facets.
await go(p, 'panorama');
await p.click('#tab-2'); await p.waitForTimeout(500);
ok(await p.evaluate(() => !document.querySelector('#facet-2').hidden && document.querySelector('#facet-0').hidden), 'a facet shows its panel');
ok(/sideways · 1440/.test(await text(p, '#env-class')), 'the environment reads out', await text(p, '#env-class'));
// A pivot whose facets' container is wider than size.pivot-wide shows them side by side, its strip a jump list.
const wide = await p.evaluate(async () => {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:0;top:0;width:1300px;z-index:-1';
  box.innerHTML = '<div class="rk-pivot" role="tablist" aria-label="w" style="--rk-pivot-wide: 900px">'
    + [0, 1, 2, 3].map((i) => `<button role="tab" id="wt${i}" aria-controls="wf${i}" aria-selected="${i === 0}">facet ${i}</button>`).join('') + '</div>'
    + '<div id="wfs">' + [0, 1, 2, 3].map((i) => `<div role="tabpanel" id="wf${i}" ${i ? 'hidden' : ''}><p>${'text '.repeat(40)}</p></div>`).join('') + '</div>';
  document.body.append(box);
  // As a framework would: it binds hidden to the facet it holds, set from onSelect (#36).
  let held = 0;
  const pv = Rekta.pivot(box.firstChild, { onSelect: (i) => { held = i; [...box.querySelectorAll('[role=tabpanel]')].forEach((x, k) => { x.hidden = k !== held; }); } });
  const wfs = box.querySelector('#wfs'), wait = window.outlast;
  const shown = () => [...wfs.children].filter((x) => getComputedStyle(x).display !== 'none').length;
  const out = { wide: pv.wide, shown: shown(), flex: getComputedStyle(wfs).display };
  const until = async (cond, ms = 3000) => { for (const end = Date.now() + ms; Date.now() < end && !cond(); await wait(50)); };   /* a busy runner gets there, just later */
  box.querySelector('#wt2').click();
  for (let last = -1, end = Date.now() + 4000; Date.now() < end && !(wfs.scrollLeft > 0 && wfs.scrollLeft === last); await wait(100)) last = wfs.scrollLeft;   /* the jump has ended */
  out.jumped = wfs.scrollLeft > 0 && box.querySelector('#wt2').getAttribute('aria-selected') === 'true';
  box.querySelector('#wt2').focus(); box.querySelector('#wt2').dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
  out.tabbed = document.activeElement && document.activeElement.id === 'wf2';
  wfs.scrollTo({ left: 0, behavior: 'instant' }); await until(() => box.querySelector('#wt0').getAttribute('aria-selected') === 'true');
  out.followed = box.querySelector('#wt0').getAttribute('aria-selected') === 'true';
  out.bound = shown() === 4;                            /* the framework hid the others; wide still shows them all */
  const before = held;
  pv.select(3, { silent: true }); await wait(50);
  out.silent = held === before && box.querySelector('#wt3').getAttribute('aria-selected') === 'true';   /* #37 */
  // The page stands still in the middle of the strip's glide, longer than the glide takes: it is still no scroll to follow.
  pv.select(0, { silent: true }); await until(() => wfs.scrollLeft === 0); await wait(600); held = 'none';
  pv.select(3, { silent: true }); await new Promise((r) => { const go = () => (wfs.scrollLeft > 0 ? r() : requestAnimationFrame(go)); requestAnimationFrame(go); });
  out.midway = wfs.scrollLeft < wfs.scrollWidth - wfs.clientWidth - 1;
  for (const end = performance.now() + 900; performance.now() < end;);
  await until(() => wfs.scrollLeft >= wfs.scrollWidth - wfs.clientWidth - 1); await wait(100);
  out.stalled = String(held);
  // A glide called off by the next choice before its first frame: the strip still follows a scroll by hand.
  pv.select(0, { silent: true }); await until(() => wfs.scrollLeft === 0); await wait(600); held = 'none';
  pv.select(3, { silent: true }); pv.select(0, { silent: true }); await new Promise((r) => setTimeout(r, 600));      /* longer than the guard against following a glide, which is a clock and not a timer */
  wfs.scrollTo({ left: wfs.scrollWidth, behavior: 'instant' }); await until(() => held !== 'none', 15000);
  out.byHand = String(held);
  box.style.width = '700px'; await wait(200);
  out.narrow = !pv.wide && shown() === 1;
  // #38: an override in calc() reads as the length it is.
  box.firstChild.style.setProperty('--rk-pivot-wide', 'calc(var(--rk-tile-unit) * 4)'); box.style.width = '650px'; pv.layout(); await wait(100);
  out.calc = pv.wide;
  box.style.width = '500px'; await wait(150);
  // #39: a title's count changes: measured again, so the gap stays even.
  const t1 = box.querySelector('#wt1'); t1.textContent = 'facet 1 · 128 new things'; await wait(150);
  const r = [...box.querySelectorAll('[role=tab]')].map((e) => e.getBoundingClientRect());
  out.gaps = r.slice(1).map((x, i) => Math.round(x.left - r[i].right)).join(',');
  pv.destroy(); box.remove();
  return out;
});
ok(wide.wide && wide.shown === 4 && wide.flex === 'flex', 'a pivot above size.pivot-wide shows every facet side by side', JSON.stringify(wide));
ok(wide.jumped && wide.followed, 'its strip jumps to a facet and follows the scroll', JSON.stringify(wide));
ok(wide.tabbed, 'Tab from the strip goes into the facet chosen', JSON.stringify(wide));
ok(wide.narrow, 'below it, one facet at a time again', JSON.stringify(wide));
ok(wide.bound, 'wide, panels show even with hidden bound by a framework (data-rk-reveal)', JSON.stringify(wide));
ok(wide.silent, 'select(i, { silent }) calls no onSelect', JSON.stringify(wide));
ok(wide.midway && wide.stalled === 'none', 'a page that stands still in the middle of the glide does not choose the facet on the way', JSON.stringify(wide));
ok(wide.byHand === '3', 'a glide called off by the next choice leaves the strip following a scroll by hand', JSON.stringify(wide));
ok(wide.calc, 'a --rk-pivot-wide written in calc() is read as its length', JSON.stringify(wide));
ok(new Set(wide.gaps.split(',')).size === 1, 'a title whose words change is measured again: even gaps', wide.gaps);
// strip(): a strip of links a router marks (#41); arrive() is exported (#42).
// Facets that come and go, by name; scroll offsets kept and put back; a wide row below a title block.
const facets = await p.evaluate(async () => {
  const wait = (t) => new Promise((r) => setTimeout(r, t)), frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:600px;z-index:-1';
  box.innerHTML = '<div class="rk-pivot" role="tablist" aria-label="f">' + ['all', 'questions', 'drafts'].map((n, i) => `<button role="tab" id="ft-${n}" data-facet="${n}" aria-controls="fp-${n}" aria-selected="${i === 0}">${n}</button>`).join('') + '</div>'
    + '<div>' + ['all', 'questions', 'drafts'].map((n, i) => `<div role="tabpanel" id="fp-${n}" ${i ? 'hidden' : ''}>${n}</div>`).join('') + '</div>';
  document.body.append(box);
  const told = [];
  const pv = Rekta.pivot(box.firstChild, { onSelect: (i, t) => told.push(t.dataset.facet) });
  pv.select('questions', { silent: true }); await wait(50);
  const out = { byName: pv.chosen === 'questions' && !box.querySelector('#fp-questions').hidden };
  box.querySelector('#ft-questions').remove(); box.querySelector('#fp-questions').remove(); await frames();
  const tabs = () => [...box.querySelectorAll('[role=tab]')];
  out.gone = { selected: tabs().filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.dataset.facet).join(), stops: tabs().filter((t) => t.tabIndex === 0).length, told: told.join(), shown: !box.querySelector('#fp-drafts').hidden };
  const t = document.createElement('button'); t.setAttribute('role', 'tab'); t.id = 'ft-errors'; t.dataset.facet = 'errors'; t.setAttribute('aria-controls', 'fp-errors'); t.textContent = 'errors';
  const pnl = document.createElement('div'); pnl.setAttribute('role', 'tabpanel'); pnl.id = 'fp-errors'; pnl.textContent = 'errors';
  box.querySelector('#fp-all').parentElement.append(pnl); box.firstChild.append(t); await frames();
  out.added = t.tabIndex === -1 && t.getAttribute('aria-selected') === 'false' && pnl.hidden && tabs().filter((x) => x.tabIndex === 0).length === 1;
  pv.destroy(); box.remove();
  // scrollState: every box and the window, back where they were.
  const place = document.createElement('div'); place.style.cssText = 'position:fixed;left:0;top:0;width:300px;height:200px;overflow:auto;z-index:-1';
  place.innerHTML = '<div data-rk-scroll="a" style="height:100px;overflow:auto"><div style="height:600px"></div></div><div style="height:900px"></div>';
  document.body.append(place);
  place.scrollTop = 120; place.querySelector('[data-rk-scroll]').scrollTop = 250;
  const st = Rekta.scrollState(place).capture(); place.scrollTop = 0; place.querySelector('[data-rk-scroll]').scrollTop = 0;
  Rekta.scrollState(place).restore(JSON.parse(JSON.stringify(st)));
  out.scroll = place.scrollTop === 120 && place.querySelector('[data-rk-scroll]').scrollTop === 250 && st.at['@a'][1] === 250;
  place.remove();
  return out;
});
ok(facets.byName, 'a facet chosen by name', JSON.stringify(facets));
ok(facets.gone.selected === 'drafts' && facets.gone.stops === 1 && facets.gone.told === 'drafts' && facets.gone.shown, 'the chosen facet goes: its neighbour is chosen, one tab stop stays', JSON.stringify(facets.gone));
ok(facets.added, 'a facet that comes takes no tab stop, its panel hidden', JSON.stringify(facets));
ok(facets.scroll, 'scrollState captures every scrolled box and puts it back', JSON.stringify(facets));
// The first paint of facets that may go wide: .rk-facets is a container, so before the script the row is laid out from
// the same width pivot() measures. In a 900px pane of a 1440px window (a media query would say wide) both say narrow.
const fp = await p.evaluate(async () => {
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const out = {};
  for (const w of [900, 1400]) {
    const host = document.createElement('div'); host.style.cssText = `position:absolute;left:0;top:0;width:${w}px;z-index:-1`;
    host.innerHTML = '<div class="rk-pivot" role="tablist" aria-label="fp">' + [0, 1, 2].map((i) => `<button role="tab" id="fpt${w}-${i}" aria-controls="fpp${w}-${i}" aria-selected="${i === 0}">facet ${i}</button>`).join('') + '</div>'
      + '<div class="rk-facets"><div>' + [0, 1, 2].map((i) => `<section role="tabpanel" id="fpp${w}-${i}"${i ? ' hidden data-rk-reveal' : ''}><p>${'text '.repeat(60)}</p></section>`).join('') + '</div></div>';
    document.querySelector('.rk').append(host); await frames();
    const shown = () => [...host.querySelectorAll('[role=tabpanel]')].filter((x) => x.getClientRects().length).map((x) => Math.round(x.getBoundingClientRect().left)).join();
    const before = shown(), pv = Rekta.pivot(host.querySelector('.rk-pivot')); await frames();
    out[w] = { before, after: shown(), wide: pv.wide };
    pv.destroy(); host.remove();
  }
  return out;
});
ok(fp[900].before.split(',').length === 1 && !fp[900].wide && fp[900].after === fp[900].before, 'in a narrow container the first paint and pivot() both show one facet', JSON.stringify(fp[900]));
ok(fp[1400].before.split(',').length === 3 && fp[1400].wide && fp[1400].after === fp[1400].before, 'in a wide container the first paint lays the facets out where pivot() does', JSON.stringify(fp[1400]));
});

// Geometry the docs fix: inactive pivot titles stand on the active one's baseline, drawn at the active size × the pivot
// scale (typography.scale.pivot); a sparkline's line is 2px at any
// tile width; a status region spaces its kicker, figures and actions.
block('measured-geometry', 2, async () => {
const p = await open();
const geo = await p.evaluate(async () => {
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const host = document.createElement('div'); host.style.cssText = 'position:absolute;left:0;top:0;width:900px;z-index:-1';
  host.innerHTML = '<div class="rk-pivot" role="tablist" aria-label="g">' + ['all', 'questions', 'drafts'].map((n, i) => `<button role="tab" id="gt-${n}" aria-controls="gp-${n}" aria-selected="${i === 1}">${n}</button>`).join('') + '</div>'
    + '<div>' + ['all', 'questions', 'drafts'].map((n) => `<div role="tabpanel" id="gp-${n}">${n}</div>`).join('') + '</div>'
    + '<div class="rk-tiles" style="width:600px">' + ['', 'rk-w2'].map((w) => `<div class="rk-tile ${w}"><span class="rk-stat"><b>1</b><span>x</span></span><svg class="rk-spark rk-spark--static" viewBox="0 0 200 28"><polyline points="1,14 199,14"/></svg></div>`).join('') + '</div>'
    + '<section class="rk-region rk-status-region" aria-label="job"><p class="rk-kicker">nightly build</p><div class="rk-figures"><span class="rk-stat"><b>412</b><span>tests run</span></span></div><p class="rk-actions"><button class="rk-btn">pause</button></p></section>';
  document.querySelector('.rk').append(host);
  const pv = Rekta.pivot(host.querySelector('.rk-pivot')); await frames(); await Promise.all(host.getAnimations({ subtree: true }).map((a) => a.finished));
  const feet = [...host.querySelectorAll('[role=tab]')].map((t) => { const m = document.createElement('span'); m.style.cssText = 'display:inline-block;width:0;height:0'; t.append(m); const b = m.getBoundingClientRect().bottom; m.remove(); return b; });
  const strokes = [...host.querySelectorAll('.rk-spark')].map((svg) => {
    const l = svg.querySelector('polyline'), k = svg.getScreenCTM().a, pt = svg.createSVGPoint(); pt.x = 100; let half = 0;
    for (let d = 0; d < 4; d += 0.05) { pt.y = 14 + d / k; if (l.isPointInStroke(pt)) half = d; }
    return { width: Math.round(svg.getBoundingClientRect().width), stroke: +(2 * half).toFixed(2) };
  });
  const region = host.querySelector('.rk-status-region'), mt = (s) => parseFloat(getComputedStyle(region.querySelector(s)).marginTop);
  const h = (id) => host.querySelector(id).getBoundingClientRect().height;
  const out = { feet, ratio: h('#gt-all') / h('#gt-questions'), scale: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rk-pivot-scale')), strokes,
    region: { figures: mt('.rk-figures'), actions: mt('.rk-actions'), s: Rekta.tokens.px('--rk-space-s'), m: Rekta.tokens.px('--rk-space-m') } };
  pv.destroy(); host.remove();
  return out;
});
ok(Math.max(...geo.feet) - Math.min(...geo.feet) <= 0.5, 'inactive pivot titles scale about the baseline: one baseline for all', JSON.stringify(geo.feet));
ok(geo.scale > 0 && geo.scale < 1 && Math.abs(geo.ratio - geo.scale) < 0.01, 'an inactive pivot title is drawn at the active one\'s size × typography.scale.pivot', JSON.stringify(geo));
ok(geo.strokes[1].width > geo.strokes[0].width * 1.8 && geo.strokes.every((s) => Math.abs(s.stroke - 2) <= 0.2), 'a sparkline\'s line is 2px on a 1 × 1 and a 2 × 1 tile', JSON.stringify(geo.strokes));
ok(geo.region.figures === geo.region.s && geo.region.actions === geo.region.m, 'a status region: space-s from kicker to figures, space-m to the actions', JSON.stringify(geo.region));
});

// Data that renders after the navigation: restore() waits for the boxes to appear and grow; a user scroll first wins.
block('late-data', 3, async () => {
const p = await open();
const late = await p.evaluate(async () => {
  const wait = (t) => new Promise((r) => setTimeout(r, t));
  const content = '<div data-rk-scroll="late" style="height:100px;overflow:auto"><div style="height:800px"></div></div><div style="height:900px"></div>';
  const mk = () => { const el = document.createElement('div'); el.style.cssText = 'position:fixed;left:0;top:0;width:300px;height:200px;overflow:auto;z-index:-1'; document.body.append(el); return el; };
  const st = { y: scrollY, at: { root: [0, 300], '@late': [0, 400] } };
  const a = mk(), run = Rekta.scrollState(a).restore(st), waited = run.pending;
  setTimeout(() => { a.innerHTML = content; }, 300); await wait(800);
  const out = { waited, root: a.scrollTop, late: a.querySelector('[data-rk-scroll]').scrollTop, done: !run.pending };
  a.remove();
  const b = mk(), run2 = Rekta.scrollState(b).restore(st);
  b.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 40 }));
  setTimeout(() => { b.innerHTML = content; }, 300); await wait(800);
  out.user = { pending: run2.pending, root: b.scrollTop, late: b.querySelector('[data-rk-scroll]').scrollTop };
  b.remove();
  return out;
});
ok(late.waited && late.root === 300 && late.late === 400 && late.done, 'restore() waits for sections that render 300ms later and puts them at their offsets', JSON.stringify(late));
ok(!late.user.pending && late.user.root === 0 && late.user.late === 0, 'a user scroll before they render keeps the user\'s position', JSON.stringify(late.user));
const stage = await p.evaluate(async () => {
  const wait = (t) => new Promise((r) => setTimeout(r, t));
  const rec = document.createElement('section'); rec.id = 'rec';
  rec.innerHTML = '<div style="height:700px">title block</div><div class="rk-pivot" role="tablist" aria-label="s" style="--rk-pivot-wide: 900px">'
    + [0, 1, 2, 3].map((i) => `<button role="tab" id="st${i}" aria-controls="sf${i}" aria-selected="${i === 0}">facet ${i}</button>`).join('') + '</div>'
    + '<div id="sfs" style="width:1300px">' + [0, 1, 2, 3].map((i) => `<div role="tabpanel" id="sf${i}" ${i ? 'hidden' : ''}><p>${'text '.repeat(900)}</p></div>`).join('') + '</div><div style="height:400px"></div>';
  document.body.append(rec);
  const pv = Rekta.pivot(rec.querySelector('.rk-pivot')); await wait(300);
  const row = rec.querySelector('#sfs');
  scrollTo({ top: rec.getBoundingClientRect().top + scrollY, behavior: 'instant' }); await wait(100);
  const y0 = scrollY, top0 = row.getBoundingClientRect().top;
  row.querySelector('#sf0').dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true })); await wait(50);
  const out = { wide: pv.wide, fits: row.getBoundingClientRect().height <= innerHeight, panelScrolls: getComputedStyle(row.querySelector('#sf0')).overflowY === 'auto', moved: Math.round(scrollY - y0), top0: Math.round(top0) };
  for (let i = 0; i < 20; i += 1) row.querySelector('#sf0').dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }));
  await wait(50);
  out.stopped = Math.round(row.getBoundingClientRect().top);
  const e = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }); row.querySelector('#sf0').dispatchEvent(e);
  out.innerNow = !e.defaultPrevented;
  pv.destroy(); rec.remove(); scrollTo({ top: 0, behavior: 'instant' });
  return out;
});
ok(stage.wide && stage.fits && stage.panelScrolls, 'a wide row below a title block fits the window; each facet scrolls within itself', JSON.stringify(stage));
ok(stage.moved === 120 && stage.stopped <= 2 && stage.stopped >= -2 && stage.innerNow, 'the wheel scrolls the window until the row is whole in view, then the facets take it', JSON.stringify(stage));

const stripped = await p.evaluate(async () => {
  const wait = window.outlast;
  const n = document.createElement('nav'); n.className = 'rk-pivot rk-pivot--nav'; n.style.cssText = 'position:fixed;left:0;top:0;width:900px;z-index:-1';
  n.innerHTML = '<a href="#x1" aria-current="page">home</a><a href="#x2">history and more</a><a href="#x3">files</a>';
  document.body.append(n);
  const s = Rekta.strip(n); await wait(100);
  const gaps = () => { const r = [...n.children].map((e) => e.getBoundingClientRect()); return r.slice(1).map((x, i) => Math.round(x.left - r[i].right)).join(','); };
  const out = { measured: n.hasAttribute('data-rk-measured'), before: gaps() };
  n.children[0].removeAttribute('aria-current'); n.children[1].setAttribute('aria-current', 'page'); await wait(400);
  out.after = gaps(); out.scaled = getComputedStyle(n.children[0]).transform !== 'none';
  s.destroy(); n.remove();
  const place = document.createElement('div'); document.body.append(place); Rekta.arrive(place);
  out.arrive = place.hasAttribute('data-rk-arriving'); place.remove();
  return out;
});
ok(stripped.measured && new Set(stripped.before.split(',')).size === 1 && new Set(stripped.after.split(',')).size === 1 && stripped.scaled, 'strip() measures a link strip and follows the mark', JSON.stringify(stripped));
ok(stripped.arrive, 'arrive() is exported for framework routers', JSON.stringify(stripped));
});

// Live tile news: the peek travels peek-travel of the content's height; a new status does so with all the tile says.
block('tile-news', 4, async () => {
const p = await open();
const news = await p.evaluate(async () => {
  const grid = document.createElement('div'); grid.className = 'rk-tiles'; grid.style.cssText = 'position:fixed;left:0;top:0;width:640px;z-index:-1';
  grid.innerHTML = '<div class="rk-tile"><span class="rk-stat">12</span></div><div class="rk-tile"><span class="rk-tile-status">fine</span><span class="rk-stat">ok</span></div><div class="rk-tile">bare</div>';
  document.body.append(grid);
  const [a, b, c] = grid.children, out = {};
  const peek = Rekta.tileUpdate(a, () => { a.firstChild.textContent = '13'; });
  const ghost = a.querySelector('.rk-stat[aria-hidden]');
  out.leaves = ghost && ghost.getAnimations()[0].effect.getKeyframes().at(-1).transform;
  out.rises = a.querySelector('.rk-stat:not([aria-hidden])').getAnimations()[0].effect.getKeyframes()[0].transform;
  const flip = Rekta.tileUpdate(b, () => { b.firstChild.textContent = 'failed'; b.lastChild.textContent = 'down'; }, { kind: 'flip' });
  const moves = (el, k) => el.getAnimations({ subtree: true }).map((x) => x.effect.getKeyframes().at(k).transform);
  const old = b.querySelector(':scope > [aria-hidden]'), way = Math.round(b.clientHeight * 0.4);
  out.status = { old: old && old.textContent, inert: !!old && old.inert, goes: old && moves(old, -1).join() === 'translateY(-40%)', comes: [...b.children].filter((x) => x !== old).every((x) => moves(x, 0).join() === `translateY(${way}px)`), still: b.getAnimations().length };
  const bare = Rekta.tileUpdate(c, () => { c.textContent = 'new'; }, { kind: 'flip' });
  await Promise.all([peek, flip, bare]);
  out.after = [b.children.length, b.textContent, c.textContent].join(); grid.remove();
  return out;
});
ok(news.leaves === 'translateY(-40%)' && news.rises === 'translateY(40%)' && news.status.old === 'fineok' && news.status.inert && news.status.goes && news.status.comes && news.status.still === 0 && news.after === '2,faileddown,new', 'tile news peeks by peek-travel, a new status with all the tile says; the tile itself stands', JSON.stringify(news));
const chosen = await p.evaluate(async () => {
  const grid = document.createElement('div'); grid.className = 'rk-tiles'; grid.style.cssText = 'position:fixed;left:0;top:0;width:640px;z-index:-1';
  grid.innerHTML = '<div class="rk-tile"><span class="rk-tile-status">fine</span><label><input type="radio" name="speed" checked>slow</label><label><input type="radio" name="speed" id="speed-fast">fast</label></div>';
  document.body.append(grid);
  const tile = grid.firstChild, [slow, fast] = tile.querySelectorAll('input'), state = () => [slow.checked, fast.checked, document.getElementById('speed-fast') === fast, document.activeElement === slow].join();
  slow.focus();
  const flip = Rekta.tileUpdate(tile, () => { tile.firstChild.textContent = 'failed'; }, { kind: 'flip' });
  const during = state(), copied = tile.querySelectorAll(':scope > [aria-hidden] input').length;
  // a second status while the first still moves: its copy takes no copy along
  const again = Rekta.tileUpdate(tile, () => { tile.firstChild.textContent = 'fine'; }, { kind: 'flip' });
  const nested = tile.querySelectorAll(':scope > [aria-hidden] [aria-hidden]').length;
  await Promise.all([flip, again]);
  const after = state(); grid.remove();
  return { during, after, copied, nested };
});
ok(chosen.copied === 2 && chosen.nested === 0 && chosen.during === 'true,false,true,true' && chosen.after === chosen.during, 'a new status leaves a tile\'s choice, ids and focus as they were, while it moves and after', JSON.stringify(chosen));
// News on several tiles at once comes one after another in reading order, duration-greet apart, four steps at most.
// The showcase's live feed has news every 1.5s too, which would join the batch: it is off while this is measured, and
// the check waits until any news it had is past duration-part.
const greeted = await p.evaluate(async () => {
  const feed = document.querySelector('#lv-feed'), was = feed && feed.checked;
  if (feed) feed.checked = false;
  await new Promise((r) => setTimeout(r, 2 * parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rk-duration-part'))));
  const grid = document.createElement('div'); grid.className = 'rk-tiles'; grid.style.cssText = 'position:fixed;left:0;top:0;width:900px;z-index:-1';
  grid.innerHTML = '<div class="rk-tile"><span class="rk-stat">1</span></div>'.repeat(6);
  document.body.append(grid);
  const tiles = [...grid.children], runs = [...tiles].reverse().map((t) => Rekta.tileUpdate(t, () => { t.firstChild.textContent = '2'; }));
  await null;
  const d = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rk-duration-part'));
  const waits = tiles.map((t) => Math.round(t.querySelector('.rk-stat:not([aria-hidden])').getAnimations()[0].effect.getTiming().delay - 0.2 * d));
  await Promise.all(runs); grid.remove();
  if (feed) feed.checked = was;
  return waits.join();
});
ok(greeted === '0,75,150,225,225,225', 'news on several tiles goes in reading order, duration-greet apart, four steps', greeted);
// A control in a one-line bar has no path: it fades in once its neighbours have made room, and fades out.
const inline = await p.evaluate(async () => {
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const bar = document.createElement('div'); bar.className = 'rk-actions'; bar.style.cssText = 'position:fixed;left:0;top:0;width:600px;z-index:-1';
  bar.innerHTML = '<button class="rk-btn">one</button><button class="rk-btn" hidden>two</button><button class="rk-btn">three</button>';
  document.querySelector('.rk').append(bar);
  const [, b, c] = bar.children, path = (el) => el.getAnimations().some((x) => x.effect.getKeyframes().some((k) => k.transform && k.transform !== 'none'));
  const run = Rekta.presence(bar, { show: () => true });
  await frame();
  const out = { waits: getComputedStyle(b).opacity, glides: c.getAnimations().length > 0, path: path(b) };
  await run;
  out.after = getComputedStyle(b).opacity;
  const l = await Rekta.leave(c); out.leavePath = l.effect.getKeyframes().some((k) => k.transform); l.cancel();
  bar.remove();
  return out;
});
ok(inline.waits === '0' && inline.glides && !inline.path && inline.after === '1' && !inline.leavePath, 'a bar control fades in after its neighbours make room, and leaves by a fade, without a path', JSON.stringify(inline));
// A part that leaves while it still arrives starts from where it stands: the opacity never rises, the path does not jump.
const leaveMid = await p.evaluate(async () => {
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  const out = {};
  for (const kind of ['row', 'tile', 'inline']) {
    const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:400px;z-index:-1';
    if (kind === 'inline') box.className = 'rk-actions';
    const el = document.createElement(kind === 'inline' ? 'button' : 'div'); el.textContent = 'x';
    el.className = kind === 'tile' ? 'rk-tile' : kind === 'inline' ? 'rk-btn' : 'rk-row';
    box.append(el); document.querySelector('.rk').append(box);
    Rekta.enter(el);
    const arrival = el.getAnimations()[0]; arrival.pause(); arrival.currentTime = arrival.effect.getComputedTiming().activeDuration / 10;   /* the landing curve is past nine tenths of its way at half its time */
    const was = getComputedStyle(el), start = parseFloat(was.opacity), path = was.transform, samples = [];
    const a = Rekta.leave(el);
    const first = getComputedStyle(el).transform;
    for (let i = 0; i < 12; i++) { samples.push(parseFloat(getComputedStyle(el).opacity)); await frame(); }
    const end = getComputedStyle(el).transform;
    (await a).cancel(); box.remove();
    out[kind] = { start, max: Math.max(...samples), last: samples[samples.length - 1], path, first, end };
  }
  return out;
});
const midPath = (m) => m.path !== 'none' && m.first === m.path;
ok(Object.values(leaveMid).every((m) => m.start > 0.05 && m.start < 0.95 && m.max <= m.start + 0.01 && m.last < m.start), 'a part that leaves while it still arrives fades out from where it stands, never up first', JSON.stringify(leaveMid));
ok(midPath(leaveMid.row) && midPath(leaveMid.tile), 'a row or tile that leaves while it still arrives starts its path where the arrival has brought it', JSON.stringify(leaveMid));
ok(leaveMid.inline.end === 'none', 'a bar control that leaves while it still arrives only fades, with no path', JSON.stringify(leaveMid.inline));
// Tiles building in (#144): each rises arrive-distance over duration-whole on ease-landing and is whole after
// duration-small on the same curve; they follow one another duration-greet apart, four steps at most.
const built = await p.evaluate(() => {
  const place = document.createElement('div'); place.style.cssText = 'position:fixed;left:0;top:0;width:1000px;z-index:-1';
  place.innerHTML = `<div class="rk-tiles">${[0, 1, 2, 3, 4, 5].map((i) => `<div class="rk-tile" style="--rk-i:${i}"><span class="rk-stat">${i}</span></div>`).join('')}</div>`;
  document.querySelector('.rk').append(place);
  Rekta.arrive(place);
  const tiles = [...place.querySelectorAll('.rk-tile')], anim = (t, name) => t.getAnimations().find((a) => a.animationName === name);
  const rise = anim(tiles[0], 'rk-build-in'), fade = anim(tiles[0], 'rk-build-in-fade');
  const out = { rise: Math.round(rise.effect.getTiming().duration), fade: Math.round(fade.effect.getTiming().duration), ease: [rise, fade].map((a) => a.effect.getKeyframes()[0].easing).join(' '), delays: tiles.map((t) => Math.round(anim(t, 'rk-build-in').effect.getTiming().delay)).join() };
  rise.pause(); fade.pause(); rise.currentTime = 0; fade.currentTime = 0;
  out.from = getComputedStyle(tiles[0]).transform; out.hidden = getComputedStyle(tiles[0]).opacity;
  rise.currentTime = fade.currentTime = out.fade;
  out.wholeAt = getComputedStyle(tiles[0]).opacity; out.still = new DOMMatrix(getComputedStyle(tiles[0]).transform).f;
  place.remove();
  return out;
});
ok(built.rise === 600 && built.fade === 250 && built.ease === 'cubic-bezier(0.15, 0.98, 0.29, 1) cubic-bezier(0.15, 0.98, 0.29, 1)' && built.delays === '0,75,150,225,225,225', 'tiles build in over duration-whole on ease-landing, whole after duration-small, duration-greet apart, four steps', JSON.stringify(built));
ok(built.from === 'matrix(1, 0, 0, 1, 0, 32)' && built.hidden === '0' && built.wholeAt === '1' && built.still > 0 && built.still < 3, 'a tile rises arrive-distance; it is whole while it still settles', JSON.stringify(built));
});

// A panorama never ends flush on a section edge (#147): at every width the window's edge falls inside a section,
// space-xl from either of its ends, the gaps even and never below space-m; when everything fits, nothing scrolls.
block('panorama-edges', 6, async () => {
const p = await open();
const edges = await p.evaluate(async () => {
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const place = document.createElement('div'); place.className = 'rk-place'; place.style.cssText = 'position:fixed;left:0;top:0;height:400px;z-index:-1';
  place.innerHTML = `<div class="rk-panorama" aria-label="edges" style="--rk-sec-w:500px;height:300px">${'<section class="rk-sec"><p>a</p></section>'.repeat(4)}<div class="rk-panorama-end"></div></div>`;
  document.querySelector('.rk').append(place);
  const pan = place.firstChild, api = Rekta.panorama(pan), out = { bad: [], changed: 0, fits: 0, worst: 0 };
  for (let w = 800; w <= 2400; w += 10) {
    place.style.width = `${w}px`; await frame();
    // A section's leading padding holds its focus ring's reach; its content starts after it.
    const r = [...pan.querySelectorAll('.rk-sec')].map((s) => { const b = s.getBoundingClientRect(); return { left: b.left + parseFloat(getComputedStyle(s).paddingLeft), right: b.right }; }), edge = pan.getBoundingClientRect().left + pan.clientWidth;
    const gaps = r.slice(1).map((s, i) => Math.round(s.left - r[i].right)), gap = gaps[0];
    const even = gaps.every((g) => g === gap), inside = r.some((s) => s.left + 48 <= edge + 0.5 && edge - 0.5 <= s.right - 48);
    if (pan.hasAttribute('data-rk-fit')) { out.fits += 1; if (r[3].right > edge + 1 || gap < 16 || gap > 48 || !even) out.bad.push(`${w}: fit, gap ${gap}`); continue; }
    if (!inside || gap < 16 || !even) out.bad.push(`${w}: edge ${Math.round(edge - r[0].left)}, gaps ${gaps}`);
    if (gap !== 48) { out.changed += 1; out.worst = Math.max(out.worst, Math.abs(gap - 48)); }
  }
  api.destroy(); place.remove();
  return out;
});
ok(!edges.bad.length && edges.changed > 0 && edges.fits > 0 && edges.worst <= 96, 'a panorama never ends flush on a section edge: a piece of the next section shows, the gaps even and at least space-m', JSON.stringify(edges));
// The pivot's mark while it follows (#164, #165): with sections narrower than a third of the width, the start marks
// the first; a jump by key keeps its target marked for the whole glide, as a click on a title does.
const follows = await p.evaluate(async () => {
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const place = document.createElement('div'); place.className = 'rk-place'; place.style.cssText = 'position:fixed;left:0;top:0;width:1400px;height:400px;z-index:-1';
  const ids = [...'abcdefghij'];
  place.innerHTML = `<nav class="t-strip">${ids.map((i) => `<a href="#t-sec-${i}">${i}</a>`).join('')}</nav>`
    + `<div class="rk-panorama" aria-label="letters" style="--rk-sec-w:150px;height:300px">${ids.map((i) => `<section class="rk-sec" id="t-sec-${i}"><p>${i}</p></section>`).join('')}<div class="rk-panorama-end"></div></div>`;
  document.querySelector('.rk').append(place);
  const strip = place.firstChild, pan = place.lastChild, api = Rekta.panorama(pan, { pivot: strip });
  const marked = () => { const a = strip.querySelector('[aria-current]'); return a ? a.textContent : ''; };
  const out = {};
  await frame(); await frame();                                                // its gaps are measured: it rests
  pan.scrollTo({ left: 600, behavior: 'instant' }); await frame(); await frame();
  out.mid = marked();
  pan.scrollTo({ left: 0, behavior: 'instant' }); await frame(); await frame();
  out.start = marked();
  pan.focus();
  const seen = new Set();
  pan.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
  const end = performance.now() + Rekta.tokens.ms('--rk-duration-part') + 300;
  while (performance.now() < end) { await new Promise((r) => requestAnimationFrame(r)); seen.add(marked()); }
  out.during = [...seen].join();
  api.destroy(); place.remove();
  return out;
});
ok(follows.mid !== 'a' && follows.start === 'a', 'at its start the panorama marks its first section, however narrow the sections', JSON.stringify(follows));
ok(follows.during === 'b', 'a jump by key keeps its target marked for the whole glide', JSON.stringify(follows));
// A clock's digit rolls: only what changed moves, and the text is the new one from the first frame.
const rolled = await p.evaluate(async () => {
  const el = document.createElement('p'); el.className = 'rk-display'; el.textContent = '22:59'; document.querySelector('.rk').append(el);
  const run = Rekta.roll(el, '22:50'), one = [...el.querySelectorAll('.rk-digit')], out = { text: el.textContent, moving: one.length, end: Math.max(...one[0].getAnimations({ subtree: true }).map((a) => a.effect.getComputedTiming().endTime)) };
  await run; out.rest = el.innerHTML;
  const more = Rekta.roll(el, '23:00'); out.three = el.querySelectorAll('.rk-digit').length; await more;
  Rekta.roll(el, '9:00'); out.shorter = `${el.textContent} ${el.querySelectorAll('.rk-digit').length}`;
  el.remove();
  return out;
});
ok(rolled.text === '22:50' && rolled.moving === 1 && rolled.end === 400 && rolled.rest === '22:50' && rolled.three === 2 && rolled.shorter === '9:00 1', 'only the digits that changed roll, over 400ms, and the text is the new one at once', JSON.stringify(rolled));
});

// The focus ring travels inside a group, jumps between groups and while a key is held; focus is there at once.
block('travelling-ring', 8, async () => {
const p = await open();
await p.evaluate(() => {
  const host = document.createElement('div'); host.className = 'rk'; host.id = 'rg'; host.style.cssText = 'position:fixed;left:40px;top:40px;z-index:99;background:var(--rk-bg)';
  host.innerHTML = '<p class="rk-actions"><button class="rk-btn" type="button" id="rg-a">one</button><button class="rk-btn" type="button" id="rg-b">two</button></p><p class="rk-actions"><button class="rk-btn" type="button" id="rg-c">three</button></p>';
  document.body.append(host); document.documentElement.style.setProperty('--rk-duration-press', '20000ms');   /* so slow that the ring is still on its way however long a busy machine takes to look */
});
await p.keyboard.press('Shift');                                              // the last input was a key: an older Chromium knows no `focusVisible` and goes by that
await p.evaluate(() => document.getElementById('rg-a').focus({ focusVisible: true }));
const ringNow = () => p.evaluate(() => { const r = document.querySelector('.rk-ring'), f = document.activeElement; return { ring: !!r, focus: f.id, own: getComputedStyle(f).outlineColor !== 'rgba(0, 0, 0, 0)', visible: f.matches(':focus-visible'), time: r ? r.getAnimations()[0].effect.getTiming().duration : 0, page: [document.scrollingElement.scrollTop, document.scrollingElement.scrollHeight, innerHeight], hasFocus: document.hasFocus() }; });
await p.keyboard.press('Tab'); const inGroup = await ringNow();
await p.keyboard.press('Tab'); const across = await ringNow();
await p.keyboard.press('Shift+Tab'); await p.keyboard.down('Shift');
await p.keyboard.down('Tab'); await p.evaluate(() => document.getAnimations().forEach((a) => a.effect.target && a.effect.target.className === 'rk-ring' && a.finish())); await p.waitForTimeout(50);
const landed = await ringNow();
await p.keyboard.up('Tab'); await p.keyboard.up('Shift');
await p.evaluate(() => document.getElementById('rg-b').focus());
await p.keyboard.down('Shift'); await p.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', repeat: true })));
await p.evaluate(() => document.getElementById('rg-a').focus()); const heldKey = await ringNow(); await p.keyboard.up('Shift');
// The page moves for another reason just as Tab goes down, before any event has told of it: the ring still travels and the page stays.
await p.evaluate(() => {
  const tall = document.createElement('div'); tall.id = 'rg-tall'; tall.style.height = '3000px'; document.body.append(tall);
  document.getElementById('rg-a').focus({ focusVisible: true });
  window.addEventListener('keydown', () => { document.scrollingElement.scrollTop = 300; }, { once: true, capture: true });
});
await p.keyboard.press('Tab'); const shifted = await ringNow(); await p.waitForTimeout(400);
shifted.later = await p.evaluate(() => { const y = document.scrollingElement.scrollTop; document.getElementById('rg-tall').remove(); return y; });
await p.evaluate(() => { document.getElementById('rg').remove(); document.documentElement.style.removeProperty('--rk-duration-press'); });
ok(inGroup.ring && inGroup.focus === 'rg-b' && !inGroup.own && inGroup.time === 20000, 'the focus ring travels to the next control of a group, which has focus at once', JSON.stringify(inGroup));
ok(shifted.ring && shifted.page[0] === 300 && shifted.later === 300, 'a page that moves for another reason as Tab goes down does not stop the ring, nor is it pulled back', JSON.stringify(shifted));
ok(!across.ring && across.focus === 'rg-c' && across.own && !landed.ring && landed.own && !heldKey.ring && heldKey.visible, 'it jumps between groups and while a key is held, and the control wears its own ring once it has landed', JSON.stringify({ across, landed, heldKey }));
// A control that Tab brings in from outside the view: focus at once, the scroller glides there and takes the ring along.
await p.evaluate(() => {
  const box = document.createElement('div'); box.id = 'tg'; box.className = 'rk'; box.style.cssText = 'position:fixed;left:40px;top:40px;width:300px;height:200px;overflow-y:auto;z-index:99;background:var(--rk-bg)';
  box.innerHTML = '<button class="rk-btn" type="button" id="tg-a">one</button><div style="height:600px"></div><button class="rk-btn" type="button" id="tg-b">two</button>';
  document.body.append(box); window.tgSeen = []; document.documentElement.style.setProperty('--rk-duration-small', '4000ms');   /* so slow that a busy machine still draws frames on the way */
  const look = () => { if (document.activeElement.id === 'tg-b') window.tgSeen.push(Math.round(box.scrollTop)); window.tgRaf = requestAnimationFrame(() => setTimeout(look)); }; look();   /* after each frame, so as painted */
  document.getElementById('tg-a').focus();
});
await p.keyboard.press('Tab');
// the browser scrolls with the focus at once and the glide takes it back: arrived only after a painted position short of it
await until(p, () => p.evaluate(() => { const box = document.getElementById('tg'); return document.getElementById('tg-b').getBoundingClientRect().bottom <= box.getBoundingClientRect().bottom + 1 && window.tgSeen.some((y) => y < box.scrollTop - 5); }), 15000);
// On its way the glide gives way to a held key, which jumps, and to the wheel.
const glideAgain = async (then) => {
  await p.evaluate(() => { window.tgFirst ??= [...window.tgSeen]; document.getElementById('tg-a').focus({ focusVisible: true }); document.getElementById('tg').scrollTop = 0; }); await p.waitForTimeout(100);
  await p.keyboard.press('Tab');
  await until(p, () => p.evaluate(() => { const y = document.getElementById('tg').scrollTop; return y > 5 && y < 460; }), 15000);
  const [at, stopped] = await p.evaluate(`(() => { const box = document.getElementById('tg'), at = box.scrollTop; (${then})(); return [at, box.scrollTop]; })()`);
  // A glide still under way would have moved the box on by then: some frames and a while, not its end.
  const end = await p.evaluate(async () => { const t0 = performance.now(); for (let i = 0; i < 3 || performance.now() - t0 < 500; i += 1) await new Promise((r) => requestAnimationFrame(r)); return document.getElementById('tg').scrollTop; });
  return { at, stopped, end };
};
const heldOn = await glideAgain(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', repeat: true })); document.getElementById('tg-a').focus(); });
const wheeled = await glideAgain(() => { document.getElementById('tg').dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 0 })); });
await p.evaluate(() => { document.getElementById('tg-b').focus({ focusVisible: true }); document.getElementById('tg').scrollTop = 1e4; });
ok(heldOn.at > 5 && heldOn.at < 460 && heldOn.end < 5 && wheeled.at > 5 && wheeled.stopped < 460 && Math.abs(wheeled.end - wheeled.stopped) < 1, 'a glide on its way gives way to a held key and to the wheel', JSON.stringify({ heldOn, wheeled }));
const glided = await p.evaluate(() => { document.documentElement.style.removeProperty('--rk-duration-small'); cancelAnimationFrame(window.tgRaf); const box = document.getElementById('tg'), b = document.getElementById('tg-b').getBoundingClientRect(), r = box.getBoundingClientRect(); const out = { seen: window.tgFirst, end: box.scrollTop, inside: b.bottom <= r.bottom + 1 }; box.remove(); return out; });
ok(glided.inside && glided.end > 300 && glided.seen.filter((y) => y > 5 && y < glided.end - 5).length > 3 && glided.seen.every((y, i) => !i || y >= glided.seen[i - 1]), 'a control that Tab brings in from outside the view glides in', JSON.stringify(glided));
// A browser that scrolls only after it has told of the focus (WebKit), with a glide to the last control still under way: the box ends at the new one.
const lateScroll = await p.evaluate(async () => {
  const box = document.createElement('div'); box.className = 'rk'; box.style.cssText = 'position:fixed;left:40px;top:40px;width:300px;height:200px;overflow-y:auto;z-index:99';
  box.innerHTML = '<button type="button">one</button><div style="height:600px"></div><button type="button">two</button><div style="height:900px"></div><button type="button">three</button>';
  document.body.append(box); document.documentElement.style.setProperty('--rk-duration-small', '4000ms');
  const [one, two, three] = box.querySelectorAll('button'), arrives = async (there) => { for (const end = performance.now() + 15000; !there() && performance.now() < end;) await new Promise((r) => requestAnimationFrame(r)); };
  const tab = (el, y) => { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })); el.focus({ preventScroll: true }); box.scrollTop = y; document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Tab' })); };
  one.focus({ preventScroll: true }); tab(two, 450); await arrives(() => box.scrollTop > 5 && box.scrollTop < 445); const mid = box.scrollTop;
  tab(three, 1e4); for (let i = 0; i < 2; i += 1) await new Promise((r) => requestAnimationFrame(r));      // the glide has taken that scroll back
  await arrives(() => Math.abs(box.scrollTop - (box.scrollHeight - box.clientHeight)) < 2);
  const out = { mid, end: box.scrollTop, most: box.scrollHeight - box.clientHeight };
  box.remove(); document.documentElement.style.removeProperty('--rk-duration-small'); return out;
});
ok(lateScroll.mid > 5 && lateScroll.mid < 445 && Math.abs(lateScroll.end - lateScroll.most) < 2, 'a second Tab on the way takes the glide to the new control, also where the browser scrolls after the focus', JSON.stringify(lateScroll));
});

// Scrolled fast, the gaps stretch and the end gives; at rest nothing is left.
block('stretching-gaps', 3, async () => {
const p = await open();
const stretched = async (q) => {
  await q.evaluate(() => {
    const box = document.createElement('div'); box.id = 'el'; box.className = 'rk'; box.style.cssText = 'position:fixed;left:40px;top:40px;width:300px;height:400px;overflow-y:auto;z-index:99;background:var(--rk-bg)';
    box.innerHTML = `<ul class="rk-rows">${Array.from({ length: 120 }, (_, i) => `<li style="height:40px;box-sizing:border-box">${i}</li>`).join('')}</ul>`;
    document.body.append(box);
    window.elSeen = { most: 0, order: true, give: 0 };
    const shift = (li) => parseFloat((li.style.translate || '0 0').split(' ')[1]) || 0;
    window.elWatch = setInterval(() => {
      const b = box.getBoundingClientRect(), inView = [...box.querySelectorAll('li')].filter((li) => { const t = li.offsetTop - box.scrollTop; return t > 0 && t < 360; }), by = inView.map(shift);
      const gaps = by.slice(1).map((v, i) => v - by[i]); window.elSeen.most = Math.max(window.elSeen.most, ...gaps);
      if (gaps.some((g) => g < -0.05)) window.elSeen.order = false;
      if (box.scrollTop >= box.scrollHeight - box.clientHeight - 1 && by.length) window.elSeen.give = Math.min(window.elSeen.give, (by[0] + by.at(-1)) / 2);
    }, 8);
  });
  await q.mouse.move(150, 200);
  for (let i = 0; i < 12; i += 1) await q.mouse.wheel(0, 300);
  await q.waitForTimeout(400);
  await q.evaluate(() => { const b = document.getElementById('el'); b.scrollTo({ top: b.scrollHeight, behavior: 'instant' }); }); await q.waitForTimeout(200);
  const quiet = await q.evaluate(() => { const m = window.elSeen.most; window.elSeen.most = 0; return m; });
  for (let i = 0; i < 6; i += 1) await q.mouse.wheel(0, 200);
  await q.waitForTimeout(900);
  return q.evaluate((most) => { clearInterval(window.elWatch); const b = document.getElementById('el'), left = [...b.querySelectorAll('li')].filter((li) => li.style.translate).length; b.remove(); return { ...window.elSeen, most, left }; }, quiet);
};
const elastic = await stretched(p);
ok(elastic.most > 0.5 && elastic.most <= 10.05 && elastic.order, 'scrolled fast, the gaps between items stretch by up to 10px and never close', JSON.stringify(elastic));
ok(elastic.give < -1 && elastic.give >= -16.05 && elastic.left === 0, 'the end gives by up to 16px and comes back; at rest nothing is moved', JSON.stringify(elastic));
// Given back, it hears nothing any more.
{
  const left = await p.evaluate(() => {
    const heard = [], { addEventListener: add, removeEventListener: remove } = document;
    document.addEventListener = function (type, listener, how) { heard.push([type, listener]); return add.call(this, type, listener, how); };
    document.removeEventListener = function (type, listener, how) { const i = heard.findIndex(([t, l]) => t === type && l === listener); if (i >= 0) heard.splice(i, 1); return remove.call(this, type, listener, how); };
    const own = Rekta.elastic(document), listens = heard.length; own.destroy(); delete document.addEventListener; delete document.removeEventListener;
    return { listens, left: heard.map(([type]) => type).join() };
  });
  ok(left.listens > 0 && !left.left, 'after destroy() the stretching gaps hear nothing on the document any more', JSON.stringify(left));
}
});

// The gaps stretch behind the hand alone, down a list, across a panorama and where the rows are made anew. The page gets a
// clock of the test's own, 16ms a frame unless it says otherwise, so the speed is what the test says however busy the
// machine is; nothing waits for a real frame until the clock is given back.
block('stretch-behind-the-hand', 2, async () => {
const p = await open();
{
  const trail = await p.evaluate(async () => {
    const stage = document.createElement('div'); stage.className = 'rk'; stage.style.cssText = 'position:fixed;left:40px;top:40px;z-index:99;background:var(--rk-bg)'; document.body.append(stage);
    let clock = performance.now(), queue = []; const real = { raf: window.requestAnimationFrame, off: window.cancelAnimationFrame };
    performance.now = () => clock;
    window.requestAnimationFrame = (f) => { const one = { f }; queue.push(one); one.id = -queue.length - clock; return one.id; };
    window.cancelAnimationFrame = (id) => { queue = queue.filter((one) => one.id !== id); if (id > 0) real.off.call(window, id); };
    const next = async (ms = 16) => { clock += ms; const now = queue; queue = []; now.forEach((one) => one.f(clock)); await 0; }, out = {};
    const make = (html, css) => { stage.innerHTML = `<div style="width:300px;height:400px;${css}">${html}</div>`; return stage.firstChild; };
    const list = (style = () => 'height:40px', n = 200) => make(`<ul class="rk-rows">${Array.from({ length: n }, (_, i) => `<li style="box-sizing:border-box;${style(i)}">${i}</li>`).join('')}</ul>`, 'overflow-y:auto');
    const across = (dir) => make(Array.from({ length: 40 }, (_, i) => `<section style="flex:none;width:${i % 3 ? 90 : 140}px;height:200px">${i}</section>`).join(''), `display:flex;overflow-x:auto;direction:${dir}`);
    const anew = () => { const el = make('<div class="rk-virtual" style="height:400px"></div>', '').firstChild; Rekta.virtual(el, { count: 400, render: (i, row) => { row.textContent = i; }, label: 'x' }); return el; };
    // One look at the box: what shows, where it lies and how far it is moved, in the order it lies.
    const look = (box, x) => {
      const b = box.getBoundingClientRect(), [from, to, side] = x ? ['left', 'right', 0] : ['top', 'bottom', 1];
      return [...box.querySelectorAll('li, section, .rk-virtual-row')].map((el) => { const r = el.getBoundingClientRect(); return { n: el.textContent, from: r[from] - b[from], to: r[to] - b[from], by: parseFloat((el.style.translate || '0 0').split(' ')[side]) || 0 }; }).filter((r) => r.to > 0 && r.from < b[to] - b[from]).sort((a, b) => a.from - b.from);
    };
    // A hand on the box: a finger the content goes with, or a wheel at a point of it; every frame is looked at. A finger's
    // events go to the row it came down on, wherever that row is by then.
    const hand = (box, x) => {
      const b = box.getBoundingClientRect(), at = (v) => ({ clientX: b.left + (x ? v : 90), clientY: b.top + (x ? 90 : v) });
      const go = (by) => { box.scrollBy({ [x ? 'left' : 'top']: by, behavior: 'instant' }); box.dispatchEvent(new Event('scroll')); };
      const seen = []; let y = 0, on = box;
      const point = () => new Touch({ identifier: Number(box.dataset.finger || 1), target: on, ...at(y) }), lifts = (type) => /end|cancel/.test(type);
      const touch = (type, others = []) => { on.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: lifts(type) ? others : [...others, point()], changedTouches: [point()] })); };
      const turn = (v, by) => { y = v; box.dispatchEvent(new WheelEvent('wheel', { bubbles: true, [x ? 'deltaX' : 'deltaY']: by, ...at(v) })); go(by); };
      const frame = async () => { await next(); seen.push({ y, rows: look(box, x) }); };
      return { seen, frame, go, turn, touch, point,
        down(v, others) { y = v; const c = at(v); on = [...box.querySelectorAll('li, section, .rk-virtual-row')].find((el) => { const r = el.getBoundingClientRect(); return x ? r.left <= c.clientX && r.right > c.clientX : r.top <= c.clientY && r.bottom > c.clientY; }) || box; touch('touchstart', others); return on; },
        up() { touch('touchend'); },
        async drag(by, frames) { for (let i = 0; i < frames; i += 1) { y += by; touch('touchmove'); go(-by); await frame(); } },
        async run(by, frames) { for (let i = 0; i < frames; i += 1) { go(by); await frame(); } },
        async wheel(v, by, frames) { for (let i = 0; i < frames; i += 1) { turn(v, by); await frame(); } } };
    };
    // Of all frames: the farthest an item ahead of the hand or under it is moved, the widest gap behind, the narrowest anywhere.
    const sum = (seen, ahead) => {
      const all = { ahead: 0, behind: 0, least: 0, most: 0 };
      for (const { y, rows } of seen) rows.forEach((r, i) => {
        const gap = i ? r.by - rows[i - 1].by : 0; all.least = Math.min(all.least, gap); all.most = Math.max(all.most, gap);
        if (ahead < 0 ? r.from - r.by <= y : r.to - r.by >= y) all.ahead = Math.max(all.ahead, Math.abs(r.by)); else all.behind = Math.max(all.behind, gap);
      });
      return all;
    };
    const apart = (one, other) => Math.max(...one.map((r) => { const q = other.find((a) => a.n === r.n); return q ? Math.abs(q.from - r.from) : 0; }));
    const under = (rows, y) => rows.find((r) => r.from <= y && r.to > y), still = async (h) => { for (let i = 0; i < 70; i += 1) await h.frame(); };
    const near = 1 - Math.exp(-16 / 70), rounded = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));
    let box = list(), h = hand(box);
    // Up with the finger: above it a pack, below it the stragglers. The finger keeps its row.
    box.scrollTop = 3000; h.down(300); const mine = under(look(box), 300).n;
    await h.drag(-14, 14); out.up = sum(h.seen, -1); out.keeps = h.seen.every(({ y, rows }) => { const r = rows.find((q) => q.n === mine); return r && r.from <= y + 1 && r.to >= y - 1; });
    // Turned round: the side changes, and no frame moves a row by more than the gaps can open or close in it.
    const turnAt = h.seen.length - 1; await h.drag(14, 18);
    const turned = h.seen.slice(turnAt); out.down = sum(h.seen.slice(-6), 1);
    out.jump = Math.max(...turned.slice(1).map((s, i) => Math.max(...s.rows.map((r) => { const was = turned[i].rows.find((q) => q.n === r.n); return was ? Math.abs(r.by - was.by) - (400 / 40) * 10 * near : 0; }))));
    // Lifted, it runs on; caught again farther down, nothing jumps and the row under the finger is held from there on.
    const caught = async () => { box.scrollTop = 3000; h.down(300); await h.drag(-14, 14); h.up(); await h.run(20, 6); const before = look(box); h.down(370); h.seen.length = 0; return before; };
    await still(h); const before = await caught(), after = look(box), held = under(after, 370);
    out.caught = { stretched: Math.max(...before.map((r) => Math.abs(r.by))), jump: apart(before, after) };
    await h.drag(-14, 12); out.caught.slips = Math.max(...h.seen.map(({ y, rows }) => Math.abs(rows.find((r) => r.n === held.n).from - held.from - (y - 370))));
    out.caught.least = sum(h.seen, -1).least; out.caught.most = sum(h.seen, -1).most; h.up();
    // The finger that only holds: its row stays, the others close up to it, slower from frame to frame, until none is moved.
    await still(h); await caught(); const holds = look(box), row = under(holds, 370); await still(h);
    out.hold = { stretched: Math.max(...holds.map((r) => Math.abs(r.by))), slips: Math.max(...h.seen.map(({ rows }) => Math.abs(rows.find((r) => r.n === row.n).from - row.from))), step: Math.max(...h.seen.map((s, i) => apart(i ? h.seen[i - 1].rows : holds, s.rows))), left: box.querySelectorAll('li[style*=translate]').length }; h.up();
    // A finger beside the box is no hand on it.
    box.scrollTop = 3000; h.down(300); await h.drag(-14, 14); h.up(); await h.run(20, 6); const alone = look(box), place = box.scrollTop, aside = document.createElement('div'); stage.append(aside);
    const t = new Touch({ identifier: 2, target: aside, clientX: box.getBoundingClientRect().left + 90, clientY: box.getBoundingClientRect().top + 370 });
    for (const type of ['touchstart', 'touchend']) aside.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: type === 'touchend' ? [] : [t], changedTouches: [t] })); out.beside = Math.abs(box.scrollTop - place) + apart(alone, look(box));
    // A finger drawn out of the box: what follows does so from the edge, not from the finger beyond it.
    await still(h); box.scrollTop = 3000; h.down(60); await h.drag(-14, 20); out.beyond = h.seen.at(-1).rows[1].by;
    h.up(); await still(h);
    // The wheel holds what is under the pointer; another place of the pointer is no jump either.
    box = list((i) => `height:${i % 7 ? 40 : 110}px`); h = hand(box); await h.wheel(200, 40, 14); out.wheel = sum(h.seen, -1);
    const wheeled = look(box); h.turn(60, 0); out.wheel.jump = apart(wheeled, look(box)); await h.frame(); out.wheel.after = apart(wheeled, h.seen.at(-1).rows);
    // Arriving at the end, the last row stands where it rests and the box scrolls no farther than at rest; so at the start.
    const end = box.scrollHeight - box.clientHeight; box.scrollTop = end - 700; await h.frame(); let far = 0, late = 0;
    for (let i = 0; i < 24; i += 1) { await h.wheel(20, 60, 1); far = Math.max(far, box.scrollTop - end); if (box.scrollTop >= end - 1) late = Math.max(late, ...h.seen.at(-1).rows.map((r) => r.by)); } out.end = [far, late];
    // Turned back from the end, it still gives when a finger comes down: the row that shows under it is the one it holds.
    h.seen.length = 0; await h.wheel(380, -60, 3); const gives = look(box), edge = gives.find((r) => r.from > 150), pick = edge.from + 2, given = gives.at(-1).by; h.down(pick); const first = under(look(box), pick); await still(h);
    out.giving = { given, first: first.n === edge.n, slips: Math.abs(h.seen.at(-1).rows.find((r) => r.n === edge.n).from - edge.from - -given) }; h.up();
    // Where the platform lets a list run past its end and brings it back itself, that is no scroll the other way.
    box.scrollTop = end; await still(h); await h.wheel(20, 60, 30); let past = 90; Object.defineProperty(box, 'scrollTop', { configurable: true, get: () => end + past }); h.seen.length = 0;
    for (; past > 0; past -= 10) await h.frame(); delete box.scrollTop; out.bounce = Math.max(...h.seen.map((s) => sum([s]).most));
    await still(h); box.scrollTop = 500; h.seen.length = 0; await h.wheel(380, -40, 13); out.start = { stretched: Math.max(...h.seen.flatMap((s) => s.rows.map((r) => Math.abs(r.by)))), at: box.scrollTop, first: Math.min(...h.seen.at(-1).rows.map((r) => r.by - h.seen.at(-1).rows.at(-1).by)) };
    // Frames of any length, also uneven ones, take the gaps the same way: on their way and in full.
    out.pace = [];
    for (const lengths of [[17], [4], [34], [8, 40, 4, 16]]) {
      box = list(); box.scrollTop = 2000; h = hand(box); const wide = [];
      for (let ms = 0, i = 0; ms < 544; i += 1) { const d = lengths[i % lengths.length]; h.turn(40, d); await next(d); ms += d; if (ms === 68 || ms === 544) wide.push(sum([{ y: 40, rows: look(box) }], -1).most); }
      out.pace.push(wide); await still(h);
    }
    // Two fingers: a tap of the second on another list takes nothing from the first, and the first lifted, the second draws its own.
    {
      stage.innerHTML = ['380', '200'].map((height, k) => `<div data-finger="${k + 1}" style="width:300px;height:${height}px;overflow-y:auto"><ul class="rk-rows">${'<li style="height:40px;box-sizing:border-box">x</li>'.repeat(200)}</ul></div>`).join('');
      const [one, two] = [...stage.children], a = hand(one), b = hand(two), shifts = (el) => Math.max(...[...el.querySelectorAll('li')].map((li) => Math.abs(parseFloat((li.style.translate || '0 0').split(' ')[1]) || 0)));
      one.scrollTop = 3000; const heard = new Set(); a.down(330); await a.drag(-14, 10); const wide = sum(a.seen.slice(-1), -1).most;
      const count = (el) => { for (const [name, by] of [['addEventListener', 'add'], ['removeEventListener', 'delete']]) { const own = el[name]; el[name] = function (...args) { heard[by](args[1]); return own.apply(this, args); }; } };
      const other = two.querySelector('li'); count(other);
      b.down(20, [a.point()]); b.touch('touchend', [a.point()]); a.seen.length = 0; await a.drag(-14, 8);
      out.fingers = { first: sum(a.seen, -1), before: wide, least: Math.min(...a.seen.map((s) => sum([s]).most)), other: shifts(two) };
      a.seen.length = 0; await still(a); await a.drag(14, 8); out.fingers.again = sum(a.seen.slice(-1), 1).most; a.up(); await still(a);
      one.scrollTop = 3000; a.down(60); b.down(20, [a.point()]); b.touch('touchend', [a.point()]); await a.drag(14, 10); out.fingers.early = [sum(a.seen.slice(-1), 1).most, shifts(two)];
      // The content goes on with the finger before its moves are told: the item it holds is still where the gaps begin.
      b.down(20, [a.point()]); b.touch('touchend', [a.point()]); a.seen.length = 0; await a.run(-14, 5); { const { y, rows } = a.seen.at(-1); out.fingers.holds = Math.min(...rows.filter((r) => r.by > -0.05).map((r) => r.from)) - (y + 70); } await still(a);
      b.down(190, [a.point()]); a.touch('touchmove'); a.touch('touchend', [b.point()]); await still(a); b.seen.length = 0; await b.drag(-6, 1); out.fingers.gives = shifts(two); await b.drag(-6, 10); out.fingers.second = sum(b.seen, -1).most; b.up(); out.fingers.heard = heard.size;
      await still(b); one.scrollTop = 3000; a.down(300); await a.drag(-14, 14); a.touch('touchcancel'); a.seen.length = 0; await a.run(20, 14); out.fingers.cancelled = sum(a.seen, -1); await still(a);
    }
    // Content that grows while it scrolls: the old end is none any more, for the wheel and for what runs on by itself.
    out.grown = [];
    for (const alone of [false, true]) {
      box = list(undefined, 30); h = hand(box); await h.wheel(200, 30, 14); box.querySelector('li:last-child').style.height = '4000px'; h.seen.length = 0;
      if (alone) await h.run(30, 24); else await h.wheel(200, 30, 24);
      out.grown.push({ least: Math.min(...h.seen.flatMap((s) => s.rows.map((r) => r.by))), over: box.scrollTop - 800 });
      box.querySelector('li:last-child').style.height = '40px'; for (let i = 0; i < 40; i += 1) box.querySelector('ul').append(Object.assign(document.createElement('li'), { style: 'height:40px' }));
      await still(h);
    }
    box = list(undefined, 30); h = hand(box); h.down(300); await h.drag(-14, 14); h.up(); box.insertAdjacentHTML('beforeend', Array.from({ length: 60 }, (_, i) => `<section style="height:40px">more ${i}</section>`).join('')); h.seen.length = 0; await h.run(40, 30);
    out.runsOn = Math.max(...h.seen.slice(-6).map((s) => sum([s]).most));
    // So does a panorama that grows, in both reading directions.
    out.grownAcross = [];
    for (const dir of ['ltr', 'rtl']) {
      const on = dir === 'rtl' ? -1 : 1; box = across(dir); h = hand(box, true); const end = box.scrollWidth - box.clientWidth; box.scrollLeft = on * (end - 300);
      await h.wheel(150, on * 30, 6); box.lastChild.style.width = '4000px'; h.seen.length = 0; await h.wheel(150, on * 30, 24);
      out.grownAcross.push({ gives: Math.max(...h.seen.flatMap((s) => s.rows.map((r) => -on * r.by))), over: on * box.scrollLeft - end }); await still(h);
    }
    // At the old end everything stands close; from there it stretches as from any other place, in no jump.
    box = list(undefined, 50); h = hand(box); box.scrollTop = 1100; h.seen.length = 0;
    await h.wheel(20, 30, 8); box.insertAdjacentHTML('beforeend', Array.from({ length: 100 }, (_, i) => `<section style="height:40px">more ${i}</section>`).join('')); await h.wheel(20, 30, 7); h.seen.length = 0; await h.wheel(20, 30, 26);
    out.onward = { step: Math.max(...h.seen.slice(1).flatMap((s, i) => s.rows.map((r) => { const was = h.seen[i].rows.find((q) => q.n === r.n); return was ? Math.abs(r.by - was.by) : 0; }))), limit: (400 / 40) * 10 * near, most: sum(h.seen.slice(-6)).most };
    // Sideways, both reading directions, and rows made anew while they scroll: the lift is heard though its row is gone.
    for (const dir of ['ltr', 'rtl']) { box = across(dir); h = hand(box, true); box.scrollLeft = dir === 'rtl' ? -1500 : 1500; h.down(250); await h.drag(-14, 12); out[dir] = sum(h.seen, -1); await h.drag(14, 20); out[`${dir}Back`] = sum(h.seen.slice(-6), 1); h.up(); await still(h); }
    box = anew(); h = hand(box); h.down(380); await h.drag(-20, 10); out.anew = sum(h.seen, -1); h.up(); h.seen.length = 0; await h.run(40, 24); out.lifted = sum(h.seen, -1);
    // Caught there, the rows made in the next frames go on from where the ones before them stood.
    const wide = () => { const rows = look(box); return rows.at(-1).by - rows[0].by; }; h.down(370); const spread = wide(); h.go(90); await h.frame(); await h.frame();
    out.anew.kept = wide() / (spread * (1 - near) ** 2); h.up(); await still(h);
    // The work of a frame: the box's place is read as often for many rows as for few, and rows that come while a caught list
    // closes are placed in one walk along those before them.
    const abs = Math.abs; out.reads = []; out.steps = [];
    for (const n of [200, 800]) {
      box = list(undefined, n); h = hand(box); let reads = 0, steps = 0; const get = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
      await h.wheel(300, 30, 8); Object.defineProperty(box, 'scrollTop', { configurable: true, get() { reads += 1; return get.get.call(box); }, set(v) { get.set.call(box, v); } });
      h.turn(200, 30); await next(); out.reads.push(reads); delete box.scrollTop;
      h.turn(100, 30); Math.abs = (v) => { steps += 1; return abs(v); }; box.querySelector('ul').append(Object.assign(document.createElement('li'), { textContent: 'new' })); await 0; await 0; Math.abs = abs; out.steps.push(steps / n);
      await still(h);
    }
    delete performance.now; window.requestAnimationFrame = real.raf; window.cancelAnimationFrame = real.off; queue.forEach((one) => requestAnimationFrame(one.f));
    stage.remove(); return rounded(out);
  });
  const oneSided = (s) => s.ahead < 0.05 && s.behind > 2 && s.most <= 10.05 && s.least > -0.05;
  ok(oneSided(trail.up) && trail.keeps, 'scrolled fast by a finger, its row stays under it, what it pushes stays close and only what follows stretches, by up to 10px', JSON.stringify(trail.up));
  ok(oneSided(trail.down) && trail.jump <= 0, 'turned round, the other side stretches, and no row jumps on the way', JSON.stringify([trail.down, trail.jump]));
  ok(trail.caught.stretched > 5 && trail.caught.jump < 1 && trail.caught.slips < 1.5 && trail.caught.least > -0.05 && trail.caught.most <= 10.05, 'a finger that comes down elsewhere on a running list moves nothing and keeps the row it finds', JSON.stringify(trail.caught));
  ok(trail.hold.stretched > 5 && trail.hold.slips < 1 && trail.hold.step < trail.hold.stretched * 0.25 && trail.hold.left === 0, 'a finger that only holds a running list keeps its row while the others close up to it, none in a jump', JSON.stringify(trail.hold));
  ok(trail.beside === 0, 'a finger beside a running list moves nothing in it', trail.beside);
  ok(trail.beyond < 10, 'a finger drawn out of the box leaves what follows to stretch from the edge', trail.beyond);
  ok(oneSided(trail.wheel) && trail.wheel.jump < 1 && trail.wheel.after < 12, 'the wheel holds what is under the pointer, however unequal the rows, and a pointer elsewhere is no jump', JSON.stringify(trail.wheel));
  ok(trail.end[0] <= 1 && trail.end[1] < 0.05, 'a list scrolled fast to its end stops where its last row rests', trail.end);
  ok(trail.start.stretched > 2 && trail.start.at === 0 && trail.start.first > -0.05, 'a list scrolled fast to its start arrives with its first row where it rests', JSON.stringify(trail.start));
  ok(trail.giving.given < -1 && trail.giving.first && trail.giving.slips < 0.6, 'a finger on a list that still gives holds the row that shows under it', JSON.stringify(trail.giving));
  ok(trail.bounce < 0.05, 'a list that the platform brings back from past its end stretches nothing', trail.bounce);
  ok(trail.grown.every((g) => g.least > -0.05 && g.over > 200) && trail.runsOn > 2, 'content that grows while it scrolls does not give at its old end and stretches on past it', JSON.stringify([trail.grown, trail.runsOn]));
  ok(trail.grownAcross.every((g) => g.gives < 0.05 && g.over > 200), 'a panorama that grows while it scrolls does not give at its old end, in both reading directions', JSON.stringify(trail.grownAcross));
  ok(trail.onward.step <= trail.onward.limit && trail.onward.most > 5, 'past its old end, content that grew stretches from close on, in no jump', JSON.stringify(trail.onward));
  ok(trail.pace.every((w) => w.length === 2 && w[0] > 2 && w[1] > 5 && w.every((v, i) => Math.abs(v - trail.pace[0][i]) < 0.1)), 'frames of 4 to 40ms, also uneven ones, stretch the gaps alike, on their way and in full', JSON.stringify(trail.pace));
  ok(oneSided(trail.fingers.first) && trail.fingers.least >= trail.fingers.before && trail.fingers.other === 0 && Math.abs(trail.fingers.holds) <= 40 && trail.fingers.again > 2 && trail.fingers.early[0] > 2 && trail.fingers.early[1] === 0, 'a second finger that taps another list takes nothing from the first and moves nothing in the other', JSON.stringify(trail.fingers));
  ok(trail.fingers.gives === 0 && trail.fingers.second > 1, 'the first finger lifted, the second draws the list it is on, from where it is', JSON.stringify(trail.fingers));
  ok(trail.fingers.heard === 0, 'no row keeps a listener once the last finger is lifted', trail.fingers.heard);
  ok(oneSided(trail.fingers.cancelled), 'a touch the platform takes over leaves the list to run on from where the finger was', JSON.stringify(trail.fingers.cancelled));
  ok(trail.anew.kept > 0.8, 'rows made anew while a caught list closes go on from where the ones before stood', trail.anew.kept);
  ok([trail.ltr, trail.ltrBack, trail.rtl, trail.rtlBack, trail.anew].every(oneSided), 'the same across a panorama, in both reading directions, and where rows are made anew', JSON.stringify([trail.ltr, trail.ltrBack, trail.rtl, trail.rtlBack, trail.anew]));
  ok(oneSided(trail.lifted), 'where rows are made anew, a list runs on from where the finger lifted, though its row is gone', JSON.stringify(trail.lifted));
  ok(trail.reads[0] === trail.reads[1] && trail.steps[1] < trail.steps[0] * 1.5, 'a frame reads the place of the box as often for many rows as for few, and rows that come are placed in one walk', JSON.stringify([trail.reads, trail.steps]));
}
});

// The busy line goes as a state change once the work is done; work that ends before it shows leaves no line behind.
block('busy-line-and-stepping', 3, async () => {
const p = await open();
const lineLeft = await p.evaluate(async () => {
  const el = document.createElement('div'); el.className = 'rk-region'; el.style.height = '40px'; document.querySelector('.rk').append(el);
  const line = () => el.getAnimations({ subtree: true }).filter((a) => a.effect.pseudoElement === '::before').map((a) => `${a.animationName} ${a.effect.getTiming().duration}`);
  const wait = (t) => new Promise((r) => setTimeout(r, t));
  await Rekta.busy(el, () => wait(20)); const quick = line();
  const drawn = async () => { for (let i = 0; i < 1000 && getComputedStyle(el, '::before').visibility !== 'visible'; i += 1) await wait(10); };   /* a busy machine draws the line late */
  await Rekta.busy(el, drawn); const going = line();
  for (let i = 0; i < 500 && line().length; i += 1) await wait(10);
  const gone = line();
  el.remove();
  return { quick, going, gone };
});
ok(lineLeft.going.includes('rk-line-out 250') && !lineLeft.quick.length && !lineLeft.gone.length, 'the busy line fades out over 250ms after the work, and one that never showed does not', JSON.stringify(lineLeft));
// The question that takes a form's place steps in sideways, and the form steps back in from the other side.
const asks = await p.evaluate(async () => {
  const dlg = document.createElement('dialog'); dlg.className = 'rk-sheet'; dlg.innerHTML = '<h2 class="rk-group">edit</h2><p id="ask-form">form</p>'; document.querySelector('.rk').append(dlg);
  const handle = Rekta.sheet(dlg, { dirty: () => true }); dlg.showModal();
  const step = (el) => el.getAnimations().map((a) => `${a.effect.getKeyframes()[0].transform} ${a.effect.getTiming().duration}`).find((s) => s.includes('24px'));
  dlg.dispatchEvent(new Event('cancel', { cancelable: true })); const inn = step(dlg.querySelector('.rk-sheet-ask'));
  dlg.querySelector('.rk-sheet-ask .rk-btn--primary').click(); const back = step(dlg.querySelector('#ask-form'));
  if (handle && handle.destroy) handle.destroy(); dlg.close(); dlg.remove();
  return { inn, back };
});
ok(asks.inn === 'translateX(24px) 300' && asks.back === 'translateX(-24px) 300', 'a question that takes a form\'s place steps in over 300ms, and the form back from the other side', JSON.stringify(asks));
// Reduced motion takes away what moves by itself, not what the hand moves: the entry follows, and stands at its end once let go.
const still = await open({ reducedMotion: 'reduce' });
const byHand = await still.evaluate(() => {
  const ul = document.createElement('ul'); ul.className = 'rk-rows'; ul.style.cssText = 'position:fixed;left:200px;top:200px;width:400px;margin:0'; document.body.append(ul);
  const handle = Rekta.removable(ul, { onRemove: (li) => li.remove() });
  const drag = (to) => {
    const li = document.createElement('li'); li.textContent = 'entry'; ul.replaceChildren(li);
    const send = (name, x) => li.dispatchEvent(new PointerEvent(name, { bubbles: true, button: 0, pointerId: 7, pointerType: 'mouse', clientX: 300 + x, clientY: 205 }));
    send('pointerdown', 0); send('pointermove', 20); send('pointermove', to); const during = getComputedStyle(li).transform; send('pointerup', to);
    return { during, after: li.isConnected ? getComputedStyle(li).transform : 'removed', moving: li.getAnimations().length };
  };
  const out = { half: drag(80), past: drag(300) };
  handle.destroy(); ul.remove();
  return out;
});
await still.close();
ok(byHand.half.during === 'matrix(1, 0, 0, 1, 80, 0)' && byHand.half.after === 'none' && !byHand.half.moving && byHand.past.during === 'matrix(1, 0, 0, 1, 300, 0)' && byHand.past.after === 'removed', 'under reduced motion an entry follows the hand and stands at its end once let go', JSON.stringify(byHand));
});

// The section strip shows only while a section reaches out of the window, for a panorama and for facets side by side;
// the keys go from section to section without it, and the strip that is a place's title stays.
block('strip-when-needed', 2, async () => {
const p = await open();
const strips = await p.evaluate(async () => {
  const frames = async (n = 4) => { for (let i = 0; i < n; i += 1) await new Promise((r) => requestAnimationFrame(r)); };
  const host = document.createElement('div'); host.className = 'rk'; host.style.cssText = 'position:fixed;inset:0 auto auto 0;width:1400px;z-index:9;background:var(--rk-bg)'; document.body.append(host);
  const seen = (e) => e.getClientRects().length > 0, out = {};
  const secs = (id, n) => Array.from({ length: n }, (_, i) => `<section class="rk-sec" id="${id}${i}" style="--rk-sec-w:300px"><h2>s${i}</h2></section>`).join('');
  const links = (id, n) => Array.from({ length: n }, (_, i) => `<a href="#${id}${i}">s${i}</a>`).join('');
  for (const [name, n, nav] of [['few', 2, ''], ['many', 9, ''], ['title', 2, ' rk-pivot--nav']]) {
    host.innerHTML = `<main class="rk-place" style="height:600px"><nav class="rk-pivot${nav}" aria-label="s">${links(name, n)}</nav><div class="rk-panorama" aria-label="p">${secs(name, n)}</div></main>`;
    const el = host.querySelector('.rk-panorama'), strip = host.querySelector('nav'), pan = Rekta.panorama(el, { pivot: strip });
    await frames();
    out[name] = seen(strip);
    if (name === 'few') { el.focus(); el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); out.key = pan.current.id; }
    pan.destroy();
  }
  for (const [name, w] of [['facetsFit', 200], ['facetsReach', 900]]) {
    host.innerHTML = `<div class="rk-pivot" role="tablist" aria-label="facets" style="--rk-pivot-wide:900px">${[0, 1, 2].map((i) => `<button role="tab" id="as${i}" aria-controls="ap${i}" aria-selected="${!i}">f${i}</button>`).join('')}</div><div>${[0, 1, 2].map((i) => `<div role="tabpanel" id="ap${i}" style="--rk-sec-w:${w}px"><h2>f${i}</h2></div>`).join('')}</div>`;
    const strip = host.querySelector('.rk-pivot'), row = strip.nextElementSibling, pv = Rekta.pivot(strip);
    await frames();
    out[name] = seen(strip);
    if (name === 'facetsFit') { row.focus(); row.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); out.facetKey = `${pv.chosen} ${document.activeElement.id}`; }
    pv.destroy();
  }
  host.remove();
  return out;
});
ok(!strips.few && strips.many && strips.title, 'the section strip shows only while a section reaches out of the window; a place title strip stays', JSON.stringify(strips));
ok(strips.key === 'few1', 'without the strip the arrow keys still go from section to section', JSON.stringify(strips));
ok(!strips.facetsFit && strips.facetsReach && strips.facetKey === 'as1 ap1', 'facets side by side do the same, the row taking the keys', JSON.stringify(strips));
});

// The ring's picture lies on the controls it goes between in every kind of box they can stand in, not only on the page.
block('ring-in-boxes', 13, async () => {
const p = await open();
const narrowPage = await open({ viewport: { width: 390, height: 800 } }), kinds = [['a wide window', p], ['a narrow window', narrowPage]];
for (const [where, q] of kinds) for (const kind of ['page', 'sheet', 'side panel', 'question in a sheet', 'floating surface']) {
  await q.evaluate((kind) => {
    const d = document.createElement(/page|floating/.test(kind) ? 'div' : 'dialog'); d.id = 't-ring';
    d.className = { page: '', 'side panel': 'rk-sheet rk-sheet--side', 'floating surface': 'rk-float' }[kind] ?? 'rk-sheet';
    d.innerHTML = '<h2 class="rk-group">ring</h2><div class="rk-actions"><button class="rk-btn" type="button">one</button><button class="rk-btn" type="button">two</button></div>';
    document.querySelector('.rk').prepend(d);
    if (kind === 'floating surface') { d.popover = 'manual'; d.showPopover(); }
    if (d.showModal) { Rekta.sheet(d, { dirty: () => kind.startsWith('question') }); d.showModal(); }
    if (kind.startsWith('question')) d.dispatchEvent(new Event('cancel', { cancelable: true }));
    d.getAnimations({ subtree: true }).forEach((a) => a.finish());
    document.documentElement.style.setProperty('--rk-duration-press', '20000ms');   /* so slow that the ring is still on its way however long a busy machine takes to look */
    window.ringPair = [...(d.querySelector('.rk-sheet-ask') || d).querySelectorAll('.rk-actions .rk-btn')];
  }, kind);
  await q.keyboard.press('Shift'); await q.evaluate(() => { document.activeElement.blur(); window.ringPair[0].focus(); });
  await q.keyboard.press('Tab');
  const off = await q.evaluate(() => {
    const ring = document.querySelector('.rk-ring'); if (!ring) return null;
    const a = ring.getAnimations()[0], [one, two] = window.ringPair, away = (el) => { const r = ring.getBoundingClientRect(), b = el.getBoundingClientRect(); return Math.max(...['left', 'top', 'width', 'height'].map((k) => Math.abs(r[k] - b[k]))); };
    a.pause(); a.currentTime = 0; const start = away(one); a.currentTime = 19999.9; return { start, end: away(two) };
  });
  await q.evaluate(() => { document.documentElement.style.removeProperty('--rk-duration-press'); document.querySelector('.rk-ring')?.getAnimations()[0].finish(); const d = document.getElementById('t-ring'); if (d.showModal) { d.close(); d.close(); } d.remove(); });
  ok(off && off.start < 1 && off.end < 1, `${where}, ${kind}: the travelling ring starts and ends on the controls`, JSON.stringify(off));
}
// Unequal items: no gap grows by more than scroll.gap and none closes, whatever stands between the items and whichever box
// scrolls. A virtual list, whose rows are made anew as it scrolls, stretches as well, in every frame that shows new rows.
const uneven = async (q, fill) => {
  const at = await q.evaluate((fill) => {
    const rows = (n) => `<ul class="rk-rows">${Array.from({ length: n }, (_, i) => `<li style="box-sizing:border-box;height:${i % 3 ? 32 : 180}px">${i}</li>`).join('')}</ul>`;
    const box = document.createElement(fill === 'side panel' ? 'dialog' : 'div'); box.id = 'un';
    if (fill !== 'side panel') box.style.cssText = 'position:fixed;left:20px;top:40px;width:340px;height:400px;overflow-y:auto;z-index:99;background:var(--rk-bg)';
    document.querySelector('.rk').append(box);
    if (fill === 'virtual') Rekta.virtual(box, { count: 5000, render: (i, row) => { row.textContent = `row ${i}`; } });
    else if (fill === 'sections') { box.className = 'rk-panorama'; box.style.cssText += ';display:flex;gap:48px;overflow:auto hidden'; box.innerHTML = Array.from({ length: 30 }, (_, i) => `<section style="flex:none;width:${i % 3 ? 120 : 700}px"><h2>${i}</h2><div class="rk-tiles"><button class="rk-tile">x</button></div></section>`).join(''); }
    else if (fill === 'tiles') box.innerHTML = `<div class="rk-tiles" style="display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:60px;grid-auto-flow:dense;gap:8px">${Array.from({ length: 200 }, (_, i) => `<div class="rk-tile" style="min-height:0;height:auto;aspect-ratio:auto;grid-column:auto;grid-row:span ${i % 5 ? 1 : 3}">${i}</div>`).join('')}</div>`;
    else if (fill === 'side panel') { box.className = 'rk-sheet rk-sheet--side'; box.innerHTML = [1, 2, 3, 4, 5, 6].map((n) => `<h2 class="rk-group">${n}</h2>${rows(9)}`).join(''); Rekta.sheet(box); box.showModal(); box.getAnimations({ subtree: true }).forEach((a) => a.finish()); }
    else box.innerHTML = rows(90);
    const x = fill === 'sections', edge = x ? ['left', 'right'] : ['top', 'bottom'];
    window.unSeen = { most: 0, least: 0, frames: 0, still: 0 };
    const read = () => {
      if (!box.isConnected) return;
      const b = box.getBoundingClientRect(), fast = Math.abs((x ? box.scrollLeft : box.scrollTop) - (box.was ?? 0)) > 20; box.was = x ? box.scrollLeft : box.scrollTop;
      const seen = [...box.querySelectorAll(x ? ':scope > section' : 'li, h2, .rk-tile, .rk-virtual-row')].map((el) => ({ r: el.getBoundingClientRect(), by: parseFloat((el.style.translate || '0 0').split(' ')[x ? 0 : 1]) || 0 })).filter(({ r }) => r[edge[1]] > b[edge[0]] && r[edge[0]] < b[edge[1]]);
      // Neighbours: each item and those that start next after its end.
      let grew = 0, pairs = 0;
      for (const a of seen) {
        const after = seen.filter((o) => o.r[edge[0]] - o.by >= a.r[edge[1]] - a.by - 1), next = Math.min(...after.map((o) => o.r[edge[0]] - o.by));
        for (const o of after.filter((o) => o.r[edge[0]] - o.by < next + 1)) { const g = o.by - a.by; pairs += 1; grew = Math.max(grew, g); window.unSeen.most = Math.max(window.unSeen.most, g); window.unSeen.least = Math.min(window.unSeen.least, g); }
      }
      if (fast && pairs) { window.unSeen.frames += 1; if (!grew) window.unSeen.still += 1; }
    };
    // Read after the frame is laid out: the answer to a scroll is written in the same frame.
    const look = () => { if (!box.isConnected) return; const c = new MessageChannel(); c.port1.onmessage = read; c.port2.postMessage(0); requestAnimationFrame(look); };
    requestAnimationFrame(look);
    const b = box.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2];
  }, fill);
  await q.mouse.move(...at);
  for (let i = 0; i < 12; i += 1) { await q.mouse.wheel(fill === 'sections' ? 200 : 0, fill === 'sections' ? 0 : 200); await q.waitForTimeout(16); }
  await until(q, () => q.evaluate(() => ![...document.querySelectorAll('#un *')].some((el) => el.style.translate)), 15000);      // the stretch takes time to die away
  return q.evaluate(() => { const d = document.getElementById('un'), left = [...d.querySelectorAll('*')].filter((el) => el.style.translate).length; if (d.showModal) { d.close(); d.close(); } d.remove(); return { ...window.unSeen, left }; });
};
for (const [where, q] of kinds) for (const fill of ['rows', 'tiles', 'sections', 'side panel', 'virtual']) {
  const s = await uneven(q, fill);
  ok(s.most > 0.5 && s.most <= 10.05 && s.least >= -0.05 && s.left === 0, `${where}, ${fill}: unequal items stretch by up to 10px and never close, and rest as they were`, JSON.stringify(s));
  ok(s.frames > 2 && s.still <= 1, `${where}, ${fill}: every frame of a fast scroll shows its gaps open`, JSON.stringify(s));
}
// Stacked, what stands above the panorama counts: a section it pushes out of the window keeps the strip.
{
  const c = await open({ viewport: { width: 390, height: 800 } });
  const strip = await c.evaluate(async () => {
    const out = {};
    for (const [name, intro] of [['fits', 20], ['pushed', 500]]) {
      const place = document.createElement('main'); place.className = 'rk-place';
      place.innerHTML = `<h1 class="rk-title">a title</h1><p style="height:${intro}px">intro</p><nav class="rk-pivot" aria-label="sections"><a href="#ts1">one</a><a href="#ts2">two</a></nav><div class="rk-panorama" tabindex="0">${[1, 2].map((n) => `<section class="rk-sec" id="ts${n}"><h2 class="rk-group">${n}</h2><div style="height:100px"></div></section>`).join('')}</div>`;
      document.querySelectorAll('[data-rk-place]').forEach((x) => { x.hidden = true; }); document.querySelector('.rk').prepend(place);
      const api = Rekta.panorama(place.querySelector('.rk-panorama'), { pivot: place.querySelector('.rk-pivot') });
      await window.outlast(300); scrollTo(0, 0);
      out[name] = place.querySelector('.rk-pivot').getClientRects().length > 0; 
      if (name === 'fits') {
        const shows = async () => { await window.outlast(200); return place.querySelector('.rk-pivot').getClientRects().length > 0; };
        const p = place.querySelector('p'); p.style.height = '500px'; out.grown = await shows();
        scrollTo(0, 400); dispatchEvent(new Event('resize')); out.scrolled = await shows();
        p.style.height = '20px'; out.shrunk = await shows();
      }
      api.destroy(); place.remove();
    }
    return out;
  });
  ok(!strip.fits && strip.pushed, 'stacked, the strip shows when what stands above the sections pushes one out of the window', JSON.stringify(strip));
  ok(strip.grown && strip.scrolled && !strip.shrunk, 'the strip comes and goes as what stands above the sections grows and shrinks, wherever the page is scrolled to', JSON.stringify(strip));
  await c.context().close();
}
// Called back while it leaves, a sheet and a side panel turn round and stay.
for (const [where, q] of kinds) {
  const calledBack = await q.evaluate(async () => {
  const frame = () => new Promise((r) => requestAnimationFrame(r)), out = {};
  for (const side of [false, true]) {
    const d = document.createElement('dialog'); d.className = `rk-sheet${side ? ' rk-sheet--side' : ''}`; d.innerHTML = '<button>x</button>'; document.querySelector('.rk').append(d);
    let closed = 0; d.addEventListener('close', () => { closed += 1; });
    const s = Rekta.sheet(d); d.showModal(); d.getAnimations({ subtree: true }).forEach((a) => a.finish());
    d.close('gone'); d.getAnimations().filter((a) => a.playState === 'running').forEach((a) => { a.pause(); a.currentTime = 60; });
    const at = getComputedStyle(d).transform; d.showModal(); const from = getComputedStyle(d).transform; await frame();
    const times = d.getAnimations().filter((a) => a.playState === 'running' && a.id !== 'rk-rise').map((a) => a.effect.getTiming().duration);
    await window.outlast(800);
    out[side ? 'panel' : 'sheet'] = d.open && !closed && from === at && !d.hasAttribute('data-rk-phase') && times.every((t) => t >= 100 && t < (side ? 600 : 400)) && getComputedStyle(d).opacity === '1' && ['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(getComputedStyle(d).transform);
    if (d.open) { d.close(); d.close(); } s.destroy(); d.remove();
  }
  return out;
});
  ok(calledBack.sheet && calledBack.panel, `${where}: a sheet and a side panel called back while they leave turn round where they stand and stay open`, JSON.stringify(calledBack));
}
await narrowPage.context().close();
});

// The row that stands in for the strip keeps what the page gave it.
block('strip-row', 2, async () => {
const p = await open();
const ownRow = await p.evaluate(async () => {
  const w = document.createElement('div'); w.style.cssText = 'position:fixed;inset:0;width:1400px;z-index:99;background:var(--rk-bg)';
  w.innerHTML = `<div class="rk-pivot" role="tablist" aria-label="facets">${[0, 1].map((i) => `<button role="tab" id="ot${i}" aria-controls="op${i}" aria-selected="${!i}">t${i}</button>`).join('')}</div><section role="region" aria-label="mail" tabindex="-1">${[0, 1].map((i) => `<div role="tabpanel" id="op${i}" aria-labelledby="ot${i}"><h2>t${i}</h2></div>`).join('')}</section>`;
  document.querySelector('.rk').append(w);
  const row = w.querySelector('section'), said = () => ['role', 'aria-label', 'tabindex'].map((a) => row.getAttribute(a)).join(), pivot = Rekta.pivot(w.querySelector('.rk-pivot')), wait = () => window.outlast(200);
  await wait(); const out = { aside: said() }; w.style.width = '500px'; await wait(); out.back = said(); pivot.destroy(); w.remove();
  return out;
});
ok(ownRow.aside === 'region,mail,0' && ownRow.back === 'region,mail,-1', 'the row that takes the strip\'s keys keeps its own role and name, and gets its tab stop back', JSON.stringify(ownRow));
// A sentence under a field that says something new while someone types changes in place: it arrived once.
const counting = await p.evaluate(() => {
  const f = document.createElement('form'); f.innerHTML = '<p class="rk-field"><label for="t-cn">name</label><input class="rk-input" id="t-cn"></p>'; document.querySelector('.rk').append(f);
  const form = Rekta.form(f, { validators: { 't-cn': (v) => (v.length < 6 ? `${6 - v.length} more letters.` : null) } }), hint = () => f.querySelector('.rk-hint').getAnimations();
  form.check(); const first = hint().length; hint().forEach((a) => a.finish());
  const c = f.querySelector('input'); c.value = 'ab'; c.dispatchEvent(new Event('input', { bubbles: true }));
  const out = { first, again: hint().filter((a) => a.playState === 'running').length, says: f.querySelector('.rk-hint').textContent }; form.destroy(); f.remove(); return out;
});
ok(counting.first === 1 && counting.again === 0 && counting.says === '4 more letters.', 'a refusal that changes its words while someone types does not arrive again', JSON.stringify(counting));
// An entry of a floating list sinks as a menu's item does.
const optionSinks = await p.evaluate(() => {
  const sel = [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules]; } catch { return []; } }).filter((r) => r.selectorText && r.selectorText.includes(':active') && r.style.transform.includes('row-press-scale')).map((r) => r.selectorText.replaceAll(':active', ''));
  const h = document.createElement('div'); h.innerHTML = '<div class="rk-combo-list"><div role="option">a</div></div><div class="rk-palette"><div role="option">b</div></div>'; document.querySelector('.rk').append(h);
  const out = [...h.querySelectorAll('[role=option]')].map((o) => sel.some((s) => o.matches(s))); h.remove(); return out;
});
ok(optionSinks.every(Boolean), 'an entry of a combobox list and of the palette sinks when pressed', JSON.stringify(optionSinks));
});

// A re-flow called again amid its glide (motion.md, "Turning round"): places are read right before and right after the
// call, and the glide is held at a given time where the test needs one, so no frame has to come on time.
block('reflow-again', 7, async () => {
const p = await open();
{
  const p = await open();
  const again = await p.evaluate(async () => {
    const out = {}, host = document.querySelector('.rk'), frame = () => new Promise((r) => requestAnimationFrame(r));
    const block = (ms) => { const t = performance.now(); while (performance.now() - t < ms); };
    const near = (a, b) => Math.abs(a - b) < 1;
    const make = (html, css) => { const d = document.createElement('div'); d.style.cssText = `position:absolute;left:0;top:0;${css}`; d.innerHTML = html; host.append(d); return d; };
    const goOn = (el) => el.getAnimations().forEach((a) => a.play());
    const x = (el) => el.getBoundingClientRect().left - el.parentElement.getBoundingClientRect().left;
    const hold = (el, at) => el.getAnimations().forEach((a) => { a.pause(); a.currentTime = at; });
    const row = make('<i style="flex:none;width:0"></i><b style="flex:none;width:80px">x</b>', 'display:flex;width:900px'), [gap, b] = row.children;
    const to = (w) => Rekta.reflow(row, () => { gap.style.width = `${w}px`; }, { items: [b] });
    const callAt = (time, w) => { hold(b, time); const from = x(b); to(w); const jump = x(b) - from; goOn(b); return { from, jump }; };
    to(300); out.on = callAt(150, 600); await window.outlast(400); out.onEnd = x(b);
    to(300); out.back = callAt(150, 600); await window.outlast(400); out.backEnd = x(b);
    // Turned round before it has left: it stays, and the way it gave up does not take it along.
    to(0); out.atOnce = callAt(0, 600); await frame(); block(120); await frame(); out.atOnceStays = near(x(b), 600); await window.outlast(400);
    // A third call amid the second glide.
    to(0); callAt(150, 600); out.third = callAt(150, 300); await window.outlast(400); out.thirdEnd = x(b);
    // Frames of uneven length: after the turn it only ever nears its place.
    to(600); b.getAnimations().forEach((a) => { a.currentTime = 150; }); let last = x(b); out.uneven = last > 301 && last < 599; const turned = to(300); out.onlyBack = near(x(b), last);
    for (const late of [0, 90, 10, 60, 0, 120]) { block(late); await frame(); out.onlyBack &&= x(b) <= last + 0.5 && x(b) >= 299.5; last = x(b); }
    await turned; out.settled = near(x(b), 300) && !b.getAnimations().length; row.remove();
    // One item's place changes, its neighbour's stays: that one's glide goes on as it was.
    const list = make('<p>a</p><p>b</p><p>c</p>', 'width:200px'), kids = [...list.children]; kids.forEach((k) => { k.style.cssText = 'position:absolute;margin:0;left:0;width:40px'; });
    Rekta.reflow(list, () => kids.forEach((k) => { k.style.left = '100px'; })); kids.forEach((k) => hold(k, 150));
    const [own] = kids[0].getAnimations(), stood = kids.map(x); Rekta.reflow(list, () => { kids[2].style.left = '0px'; });
    out.undisturbed = kids[0].getAnimations().length === 1 && kids[0].getAnimations()[0] === own && own.currentTime === 150 && kids.every((k, i) => near(x(k), stood[i])); list.remove();
    // A tile resized again while it still grows.
    const grid = make('<div style="width:100px;height:50px"><span>t</span></div>', 'width:400px'), tile = grid.firstChild, size = () => tile.getBoundingClientRect().width;
    const resize = (w) => Rekta.reflow(grid, () => { tile.style.width = `${w}px`; });
    resize(300); hold(tile, 150); const grown = size(); resize(100); out.resized = [grown, size()]; goOn(tile); await window.outlast(400); out.resizedEnd = size(); grid.remove();
    // A list filtered, and the filter cleared while its rows still close up.
    const rows = make(Array.from({ length: 6 }, () => '<div style="height:40px">r</div>').join(''), 'width:200px'), end = rows.lastElementChild, y = () => end.getBoundingClientRect().top - rows.getBoundingClientRect().top;
    let gone = [...rows.children].slice(0, 3); const show = (el) => !gone.includes(el);
    Rekta.presence(rows, { show }); for (let i = 0; i < 300 && !end.getAnimations().length; i += 1) await frame();
    hold(end, 150); const wasAt = y(); gone = []; Rekta.presence(rows, { show }); await Promise.resolve(); await Promise.resolve();
    out.list = [wasAt, y()]; goOn(end); await window.outlast(400); out.listEnd = y(); rows.remove();
    return out;
  });
  const smooth = (c, lo, hi) => c.from > lo + 1 && c.from < hi - 1 && Math.abs(c.jump) < 1, said = JSON.stringify(again);
  ok(smooth(again.on, 0, 300) && again.onEnd === 600 && smooth(again.back, 300, 600) && again.backEnd === 600 && smooth(again.third, 0, 600) && again.thirdEnd === 300, 'a re-flow called again amid its glide goes on from where the item is seen, onward and back', said);
  ok(Math.abs(again.atOnce.jump) < 1 && again.atOnceStays, 'an item called back before it has left stays where it is', said);
  ok(again.uneven && again.onlyBack && again.settled, 'after a turn it only nears its place, however uneven the frames, and ends at rest', said);
  ok(again.undisturbed, 'an item whose place a second re-flow leaves alone keeps its running glide', said);
  ok(again.resized[0] > 101 && again.resized[0] < 299 && Math.abs(again.resized[1] - again.resized[0]) < 1 && again.resizedEnd === 100, 'a tile resized again while it grows goes on from the size it is seen at', said);
  ok(again.list[0] > 81 && again.list[0] < 199 && Math.abs(again.list[1] - again.list[0]) < 1 && again.listEnd === 200, 'a list whose filter is cleared while its rows close up turns round where they are', said);
  // What a turn leaves behind is read at held clocks: every animation is paused and then moved on by the same time.
  const shorter = await p.evaluate(async () => {
    const host = document.querySelector('.rk'), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), frame = () => new Promise((r) => requestAnimationFrame(r));
    const make = (html, css) => { const d = document.createElement('div'); d.style.cssText = `position:absolute;left:0;top:0;${css}`; d.innerHTML = html; host.append(d); return d; };
    const all = (el) => el.getAnimations({ subtree: true });
    const hold = (el, at) => all(el).forEach((a) => { a.pause(); a.currentTime = at; });
    const passes = (el, ms) => all(el).forEach((a) => { a.pause(); a.currentTime += ms; });
    const timeOf = (el) => el.getAnimations().filter((a) => a.id === 'rk-reflow').at(-1).effect.getTiming().duration;
    const out = {};
    const row = make('<i style="flex:none;width:0"></i><b style="flex:none;width:80px">x</b>', 'display:flex;width:900px'), [gap, b] = row.children;
    const x = () => b.getBoundingClientRect().left - row.getBoundingClientRect().left;
    const to = (w) => Rekta.reflow(row, () => { gap.style.width = `${w}px`; }, { items: [b] });
    out.turns = [40, 250].map((at) => {
      to(0); hold(row, 400); to(300); hold(row, at); const seen = x(); to(0); hold(row, 0); const time = timeOf(b);
      passes(row, time + 1); const rests = x(); b.getAnimations().forEach((a) => a.cancel()); return { seen, time, rests };
    });
    // Turned twice: the third run is measured by the whole way, not by the short one it breaks off.
    to(300); hold(row, 150); to(0); hold(row, 50); const seen = x(); to(300); hold(row, 0); const time = timeOf(b);
    passes(row, time + 1); out.third = { seen, time, rests: x() }; row.remove();
    const grid = make('<div style="width:100px;height:50px"><span style="display:block">t</span></div>', 'width:400px'), tile = grid.firstChild;
    const resize = (w) => Rekta.reflow(grid, () => { tile.style.width = `${w}px`; });
    resize(300); hold(grid, 40); resize(100); hold(grid, 0); const short = timeOf(tile);
    passes(grid, short + 1); out.text = { short, width: tile.getBoundingClientRect().width, opacity: +getComputedStyle(tile.firstChild).opacity }; grid.remove();
    // A second re-flow that changes nothing is answered when the glide it keeps has ended.
    const kept = make('<b style="display:block;width:80px">x</b>', 'width:900px'), k = kept.firstChild;
    Rekta.reflow(kept, () => { k.style.marginLeft = '300px'; }); hold(kept, 150);
    let answered = false; Rekta.reflow(kept, () => {}).then(() => { answered = true; }); await sleep(50); out.early = answered;
    all(kept).forEach((a) => a.finish()); await sleep(50); out.late = answered; kept.remove();
    // A tag that comes while the others still close up.
    const tags = make(['a', 'b', 'c', 'd'].map((t) => `<span data-rk-motion="inline" style="flex:none;width:60px">${t}</span>`).join(''), 'display:flex;width:900px'), [a, m, , d] = tags.children;
    d.hidden = true; const show = (el) => el !== a;
    Rekta.presence(tags, { show: (el) => show(el) && el !== d });
    for (let i = 0; i < 300 && !m.getAnimations().some((g) => g.id === 'rk-reflow'); i += 1) await frame();
    hold(m.parentElement, 100); Rekta.presence(tags, { show }); await sleep(50);
    out.tag = { gliding: m.getAnimations().length, waits: d.getAnimations().map((g) => g.playState).join() }; tags.remove();
    // Left gliding for reduced motion to be switched on.
    const still = make('<i style="flex:none;width:0"></i><div style="flex:none;width:80px"><span style="display:block">t</span></div>', 'display:flex;width:900px');
    const list = make(Array.from({ length: 4 }, () => '<div style="height:40px">r</div>').join(''), 'width:200px;top:200px');
    Rekta.reflow(still, () => { still.firstChild.style.width = '300px'; still.lastChild.style.width = '200px'; });
    Rekta.reflow(list, () => list.firstChild.remove(), { items: () => [...list.children] });
    hold(still, 150); hold(list, 150); window.gliding = { still, list };
    return out;
  });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  const atOnce = await p.evaluate(async () => {
    const { still, list } = window.gliding, b = still.lastChild, end = list.lastChild;
    const left = () => b.getBoundingClientRect().left - still.getBoundingClientRect().left, top = () => end.getBoundingClientRect().top - list.getBoundingClientRect().top;
    Rekta.reflow(still, () => { still.firstChild.style.width = '600px'; });
    const out = { left: left(), words: b.getAnimations({ subtree: true }).length };
    Rekta.presence(list, { show: (el) => el !== list.firstChild });
    Object.assign(out, { top: top(), rows: end.getAnimations().length }); still.remove(); list.remove();
    return out;
  });
  const turned = JSON.stringify(shorter), share = (way, time) => Math.abs(time - Math.max(100, 400 * way / 300)) < 1;
  ok(atOnce.left === 600 && atOnce.words === 0 && atOnce.top === 40 && atOnce.rows === 0, 'reduced motion switched on amid a glide puts everything at its place at once', JSON.stringify(atOnce));
  ok(shorter.turns.every((t) => share(t.seen, t.time) && t.rests === 0) && shorter.turns[0].time < shorter.turns[1].time && share(300 - shorter.third.seen, shorter.third.time) && shorter.third.rests === 300 && shorter.text.short < 400 && shorter.text.width === 100 && shorter.text.opacity === 1,
    'a turn takes only the share of the time that is left of the whole way, and nothing of the run it replaces shows again', turned);
  ok(!shorter.early && shorter.late, 'a re-flow resolves only once the glides it keeps have ended', turned);
  ok(shorter.tag.gliding === 1 && shorter.tag.waits === 'paused', 'a tag that comes while the others close up waits unseen until they stand', turned);
  await p.close();
}
});

// Turning round in the parts a finger or a click calls back: each takes the share of the time that is left of its way.
block('turning-round-parts', 7, async () => {
const p = await open();
const turnsBack = await p.evaluate(async () => {
  const out = {}, host = document.querySelector('.rk'), near = (a, b) => Math.abs(a - b) < 2;
  const ul = document.createElement('ul'); ul.setAttribute('role', 'tree'); ul.className = 'rk-tree'; ul.innerHTML = '<li role="treeitem" aria-expanded="false"><div class="rk-tree-row">a</div><ul role="group" hidden><li role="treeitem"><div class="rk-tree-row">b</div></li></ul></li>'; host.append(ul);
  const t = Rekta.tree(ul), li = ul.firstElementChild, sub = li.querySelector('ul');
  t.expand(li, true); let a = sub.getAnimations()[0]; a.pause(); a.currentTime = 40; const o1 = +getComputedStyle(sub).opacity;
  t.expand(li, false); a = sub.getAnimations()[0]; out.close = near(a.effect.getTiming().duration, Math.max(100, 150 * o1));
  a.pause(); a.currentTime = 50; const o2 = +getComputedStyle(sub).opacity;
  t.expand(li, true); a = sub.getAnimations()[0]; out.open = near(a.effect.getTiming().duration, Math.max(100, 400 * (1 - o2))) && a.effect.getTiming().duration < 399;
  t.destroy && t.destroy(); ul.remove();
  // A toast sent away midway in, and a banner whose state returns midway out.
  const tr = document.createElement('div'); tr.className = 'rk-toasts'; host.append(tr);
  const tt = Rekta.toaster(tr); tt.show('saved'); const te = tr.querySelector('.rk-toast'), ta = te.getAnimations().find((x) => x.animationName); ta.pause(); ta.currentTime = 30; const o3 = +getComputedStyle(te).opacity;
  ta.play(); tt.dismiss(); out.toast = o3 < 0.9 && near(parseFloat(te.style.getPropertyValue('--_rk-at-time')), Math.max(100, 150 * o3)); tr.remove();
  const be = document.createElement('div'); be.className = 'rk-banner'; be.innerHTML = '<div role="alert"></div><div role="status"></div><p class="rk-actions"><button class="rk-btn">x</button></p>'; host.append(be);
  const b = Rekta.banner(be, { states: { s: { word: 's', text: 'a state' } } }); b.set('s', true); be.getAnimations().forEach((x) => x.finish()); b.set('s', false);
  a = be.getAnimations().find((x) => x.animationName === 'rk-banner-out'); a.pause(); a.currentTime = 30; const o4 = +getComputedStyle(be).opacity;
  b.set('s', true); out.banner = o4 > 0 && o4 < 1 && near(parseFloat(be.style.getPropertyValue('--_rk-at-time')), Math.max(100, 400 * (1 - o4))); b.destroy(); be.remove();
  // A level called back midway into its tile's place.
  const pl = document.createElement('div'); pl.className = 'rk-levels'; pl.innerHTML = '<div data-rk-group><button class="rk-tile" data-rk-in="tl" data-rk-in-name="t" style="width:120px;height:80px">t</button></div><div id="tl" hidden style="width:300px;height:200px"><button class="rk-btn">x</button></div>'; host.append(pl);
  const ip = Rekta.inPlace(pl), grown = () => pl.getAnimations({ subtree: true }).filter((x) => x.playState === 'running' && x.effect.getKeyframes()[0].zIndex === '2'); pl.querySelector('.rk-tile').click();
  a = grown()[0]; a.pause(); a.currentTime = 120; const pr = a.effect.getComputedTiming().progress; a.play(); ip.back(); out.level = near(grown().at(-1).effect.getTiming().duration, Math.max(100, 400 * pr)); ip.destroy(); pl.remove();
  return out;
});
ok(turnsBack.close && turnsBack.open && turnsBack.toast && turnsBack.banner && turnsBack.level, 'a tree branch, a toast, a banner and a level turned round midway take the share of the time that is left', JSON.stringify(turnsBack));
// Fields a server refused wave as those a check refused, towards the trailing edge.
const serverSaid = await p.evaluate(() => {
  const go = (dir) => {
    const f = document.createElement('form'); f.dir = dir; f.innerHTML = '<p class="rk-field"><label for="t-sv">name</label><input class="rk-input" id="t-sv"></p>'; document.querySelector('.rk').append(f);
    const form = Rekta.form(f, {}); form.setErrors({ 't-sv': 'Taken. Choose another.' });
    const w = f.querySelector('input').getAnimations().filter((a) => a.id === 'rk-refuse'), to = w[0] && w[0].effect.getKeyframes()[1].transform; form.destroy(); f.remove(); return `${w.length} ${to}`;
  };
  return { ltr: go('ltr'), rtl: go('rtl') };
});
ok(serverSaid.ltr === '1 translateX(16px)' && serverSaid.rtl === '1 translateX(-16px)', 'fields a server refused wave once, towards their trailing edge', JSON.stringify(serverSaid));
// Reduced motion stretches nothing.
await p.evaluate(() => {
  document.documentElement.dataset.motion = 'off';
  const box = document.createElement('div'); box.id = 'qb'; box.style.cssText = 'position:fixed;left:40px;top:40px;width:300px;height:400px;overflow-y:auto;z-index:99'; box.innerHTML = `<ul class="rk-rows">${'<li style="height:40px">x</li>'.repeat(90)}</ul>`; document.querySelector('.rk').append(box);
  window.qMoved = 0; new MutationObserver((l) => { window.qMoved += l.length; }).observe(box, { subtree: true, attributes: true, attributeFilter: ['style'] });
});
await p.mouse.move(150, 200); for (let i = 0; i < 6; i += 1) { await p.mouse.wheel(0, 200); await p.waitForTimeout(16); }
const quietMoved = await p.evaluate(() => { document.getElementById('qb').remove(); delete document.documentElement.dataset.motion; return window.qMoved; });
ok(quietMoved === 0, 'under reduced motion scrolling stretches nothing', quietMoved);
// A window that only changes its height measures the strip anew: stacked, and where a low window stacks a wide one.
{
  const c = await open({ viewport: { width: 390, height: 800 } }), seen = {};
  await c.evaluate(() => {
    const place = document.createElement('main'); place.className = 'rk-place'; place.id = 't-h';
    place.innerHTML = `<h1 class="rk-title">a title</h1><nav class="rk-pivot" aria-label="sections"><a href="#th1">one</a><a href="#th2">two</a></nav><div class="rk-panorama" tabindex="0">${[1, 2].map((n) => `<section class="rk-sec" id="th${n}"><h2 class="rk-group">${n}</h2><div style="height:100px"></div></section>`).join('')}</div>`;
    document.querySelectorAll('[data-rk-place]').forEach((x) => { x.hidden = true; }); document.querySelector('.rk').prepend(place);
    Rekta.panorama(place.querySelector('.rk-panorama'), { pivot: place.querySelector('.rk-pivot') });
  });
  for (const [name, width, height] of [['tall', 390, 800], ['low', 390, 380], ['tallAgain', 390, 800], ['wide', 1200, 800], ['wideLow', 1200, 380], ['wideAgain', 1200, 800]]) {
    await c.setViewportSize({ width, height }); await c.waitForTimeout(250);
    seen[name] = await c.evaluate(() => document.querySelector('#t-h .rk-pivot').getClientRects().length > 0);
  }
  ok(!seen.tall && seen.low && !seen.tallAgain && !seen.wide && seen.wideLow && !seen.wideAgain, 'the strip comes and goes as the window alone gets lower and higher', JSON.stringify(seen));
  await c.context().close();
}
// What sticks in a scrolling list stays where it sticks while the rows stretch.
const stuck = await p.evaluate(() => {
  const box = document.createElement('div'); box.id = 'st'; box.style.cssText = 'position:fixed;left:40px;top:40px;width:300px;height:400px;overflow-y:auto;z-index:99;background:var(--rk-bg)';
  box.innerHTML = `<h2 style="position:sticky;top:0;margin:0">head</h2><ul class="rk-rows">${'<li style="height:40px">x</li>'.repeat(90)}</ul>`; document.querySelector('.rk').append(box);
  window.stSeen = { head: 0, rows: 0 };
  new MutationObserver((l) => l.forEach((m) => { if (m.target.style.translate) window.stSeen[m.target.localName === 'h2' ? 'head' : 'rows'] += 1; })).observe(box, { subtree: true, attributes: true, attributeFilter: ['style'] });
});
await p.mouse.move(150, 200); for (let i = 0; i < 6; i += 1) { await p.mouse.wheel(0, 200); await p.waitForTimeout(16); }
const stick = await p.evaluate(() => { document.getElementById('st').remove(); return window.stSeen; });
ok(stick.rows > 0 && stick.head === 0, 'what sticks in a list stays while its rows stretch', JSON.stringify(stick));
// Equal rows with wide gaps between them: the gap counts in the pitch, so it grows by no more than scroll.gap.
await p.evaluate(() => {
  const box = document.createElement('div'); box.id = 'wg'; box.style.cssText = 'position:fixed;left:40px;top:40px;width:300px;height:400px;overflow-y:auto;z-index:99;background:var(--rk-bg)';
  box.innerHTML = `<ul class="rk-rows" style="display:grid;gap:40px">${'<li style="box-sizing:border-box;height:40px">x</li>'.repeat(90)}</ul>`; document.querySelector('.rk').append(box);
  window.wgMost = 0; const rows = [...box.querySelectorAll('li')], by = (li) => parseFloat((li.style.translate || '0 0').split(' ')[1]) || 0;
  new MutationObserver(() => { const b = box.getBoundingClientRect(), seen = rows.filter((li) => { const r = li.getBoundingClientRect(); return r.bottom > b.top && r.top < b.bottom; }); seen.slice(1).forEach((li, i) => { window.wgMost = Math.max(window.wgMost, by(li) - by(seen[i])); }); }).observe(box, { subtree: true, attributes: true, attributeFilter: ['style'] });
});
await p.mouse.move(150, 200); for (let i = 0; i < 80; i += 1) await p.mouse.wheel(0, 60);
const wideGap = await p.evaluate(() => { document.getElementById('wg').remove(); return window.wgMost; });
ok(wideGap > 0.5 && wideGap <= 10.05, 'wide gaps between rows grow by up to 10px as well', wideGap);
// Sent away while it still comes and called back at once, a sheet and a side panel come on without a jump at the end.
const twice = await p.evaluate(async () => {
  const out = {};
  for (const side of [false, true]) {
    const d = document.createElement('dialog'); d.className = `rk-sheet${side ? ' rk-sheet--side' : ''}`; d.innerHTML = '<button>x</button>'; document.querySelector('.rk').append(d);
    const s = Rekta.sheet(d), of = (name) => d.getAnimations().filter((a) => a.playState === 'running' && !!a.animationName === name); d.showModal(); d.getAnimations().forEach((a) => { a.pause(); a.currentTime = 40; a.play(); });
    d.close(); d.showModal();
    out[side ? 'panel' : 'sheet'] = [d.open, of(true).length, of(false).length > 0].join(); d.close(); d.close(); s.destroy(); d.remove();
  }
  return out;
});
ok(twice.sheet === 'true,0,true' && twice.panel === 'true,0,true', 'called back after it was sent away on its way in, a sheet ends its first arrival and comes on by one movement', JSON.stringify(twice));
});

// The gesture hint (#149): nudge-distance the gesture's way and back, duration-small each way on ease-landing, added
// to the part's own transform; it rests where it was.
block('gesture-hint', 2, async () => {
const p = await open();
const nudged = await p.evaluate(async () => {
  const t = document.createElement('div'); t.className = 'rk-tile'; t.style.cssText = 'position:fixed;left:200px;top:200px;width:150px;height:150px;z-index:-1';
  document.querySelector('.rk').append(t);
  const run = Rekta.nudge(t, 'left'), a = t.getAnimations()[0], k = a.effect.getKeyframes();
  const out = { to: k[1].transform, at: k[1].computedOffset, ease: k[0].easing, back: k[1].easing, composite: a.effect.composite, d: a.effect.getTiming().duration };
  await run;
  out.after = t.getAnimations().length; out.rest = getComputedStyle(t).transform;
  try { Rekta.nudge(t, 'sideways'); out.unknown = 'accepted'; } catch { out.unknown = 'refused'; }
  t.remove();
  return out;
});
ok(nudged.to === 'translate(-16px, 0px)' && nudged.at === 0.5 && nudged.ease === 'cubic-bezier(0.15, 0.98, 0.29, 1)' && nudged.back === nudged.ease && nudged.composite === 'add' && nudged.d === 500, 'a gesture hint moves nudge-distance the gesture\'s way and back on ease-landing, added to the part\'s own transform', JSON.stringify(nudged));
ok(nudged.after === 0 && nudged.rest === 'none' && nudged.unknown === 'refused', 'a gesture hint rests where the part was; an unknown direction is refused', JSON.stringify(nudged));

// A domain colour code: a tag's square and a chart series take --rk-series-N; their text stays ink.
const codes = await p.evaluate(() => {
  const want = getComputedStyle(document.documentElement).getPropertyValue('--rk-series-2').trim();
  const rgb = (c) => { const e = document.createElement('i'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
  const tag = document.querySelector('.rk-tag[data-rk-code="2"]');
  const box = document.createElement('div'); box.style.width = '400px'; document.body.append(box);
  const ch = Rekta.chart(box, { type: 'line', labels: ['a', 'b', 'c'], series: [{ label: 'heart rate', values: [120, 140, 135], code: 2 }], table: false });
  const line = box.querySelector('.rk-line[data-rk-code="2"]'), out = { want: rgb(want), tag: getComputedStyle(tag, '::before').backgroundColor, tagText: getComputedStyle(tag).color, line: line ? getComputedStyle(line).stroke : null, ink: rgb('var(--rk-text-primary)') };
  ch.destroy(); box.remove();
  return out;
});
ok(codes.tag === codes.want && codes.line === codes.want && codes.tagText === codes.ink, 'a domain colour code marks the tag and the chart line, never the text', JSON.stringify(codes));
const shares = await p.evaluate(() => {
  const rgb = (c) => { const e = document.createElement('i'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
  const parts = [...document.querySelectorAll('#zones > span')], w = parts.map((x) => x.getBoundingClientRect().width);
  const meter = document.querySelector('#zone-meter');
  meter.setAttribute('data-status', 'warning'); const withStatus = getComputedStyle(meter, '::before').backgroundColor; meter.removeAttribute('data-status');
  return {
    colours: parts.every((x, i) => getComputedStyle(x).backgroundColor === rgb(`var(--rk-series-${i + 1})`)),
    ratio: Math.abs(w[1] / w[0] - 31 / 12) < 0.15, gap: Math.round(parts[1].getBoundingClientRect().left - parts[0].getBoundingClientRect().right),
    meter: getComputedStyle(meter, '::before').backgroundColor === rgb('var(--rk-series-2)'), status: withStatus === rgb('var(--rk-status-warning-full)'),
  };
});
ok(shares.colours && shares.ratio && shares.gap === 2, 'a share bar: each share in its code, as wide as its share, 2px apart', JSON.stringify(shares));
ok(shares.meter && shares.status, 'a meter fills in its code; a status wins', JSON.stringify(shares));
// A pivot's titles, buttons or links, are written as the strip says: case and spacing set by CSS reach them (#100).
const cased = await p.evaluate(() => {
  const n = document.createElement('div'); n.className = 'rk-pivot'; n.style.cssText = 'text-transform:uppercase;letter-spacing:3px';
  n.innerHTML = '<button type="button" aria-selected="true">jobs</button><button type="button">runs</button><a href="#">logs</a>';
  document.querySelector('.rk').append(n);
  const out = [...n.children].map((x) => `${getComputedStyle(x).textTransform} ${getComputedStyle(x).letterSpacing}`);
  n.remove();
  return out;
});
ok(cased.every((x) => x === 'uppercase 3px'), 'a pivot\'s tabs take the strip\'s text-transform and letter-spacing', JSON.stringify(cased));
});

// The facts of one thing (data.md), wide and in a narrow box: every value on one edge, or under its word; nothing cut.
block('facts', 4, async () => {
const p = await open();
{
  const p = await open();
  const facts = (width) => p.evaluate((w) => {
    const dl = document.querySelector('#backup-facts'); dl.style.width = w;
    const box = (e) => e.getBoundingClientRect(), left = box(dl).left;
    const rows = [...dl.children].map((r) => { const [dt, dd] = r.children; return { at: Math.round(box(dd).left - left), under: box(dd).top >= box(dt).bottom - 1 }; });
    const px = (n) => Rekta.tokens.px(n);
    return { rows, column: px('--rk-tile-unit') + px('--rk-space-m'), cut: dl.scrollWidth > dl.clientWidth, line: getComputedStyle(dl.children[1]).borderTopWidth };
  }, width);
  const wide = await facts('450px'), narrow = await facts('440px'), tiny = await facts('120px');
  ok(wide.rows.every((r) => r.at === wide.column && !r.under), 'the values of one thing\'s facts all start a tile unit and space-m in', JSON.stringify(wide));
  ok(narrow.rows.every((r) => r.at === 0 && r.under), 'where fewer than three tile units fit, each value stands under its word', JSON.stringify(narrow));
  ok(!wide.cut && !narrow.cut && !tiny.cut && wide.line === '0px', 'a long value wraps in every width, and no line parts the pairs', JSON.stringify([wide.cut, narrow.cut, tiny.cut, wide.line]));
  const set = await p.evaluate(() => {
    const [dt, dd] = document.querySelector('#backup-facts > div').children, at = (e) => getComputedStyle(e), hint = document.createElement('p');
    hint.style.cssText = 'font-size:var(--rk-font-size-small);color:var(--rk-text-quiet)'; document.querySelector('.rk').append(hint);
    const small = at(hint).fontSize, grey = at(hint).color; hint.remove();
    return { word: at(dt).fontSize === small && at(dt).color === grey, value: at(dd).fontSize !== small && at(dd).color !== grey, figures: at(dd).fontVariantNumeric };
  });
  ok(set.word && set.value && set.figures === 'tabular-nums', 'the word is small and grey, the value full size in ink with figures of one width', JSON.stringify(set));
  const read = await p.locator('#backup-facts').ariaSnapshot();
  ok(/term: duration\n\s*- definition: 4 min 12 s/.test(read), 'a reader hears each value with its word', read);
  await p.close();
}
});

// Opening in place (collections.md): the whole row by pointer and keys, several at once, closed parts out of reach.
block('opening-in-place', 10, async () => {
const p = await open();
{
  const p = await open();
  const row = (n) => p.locator(`[aria-controls=fold-${n}]`);
  const isOpen = (n) => until(p, () => p.evaluate((i) => { const h = document.querySelector(`[aria-controls=fold-${i}]`), b = document.getElementById(`fold-${i}`); return h.getAttribute('aria-expanded') === 'true' && !b.hidden && b.offsetHeight > 0; }, n));
  const isShut = (n) => until(p, () => p.evaluate((i) => document.querySelector(`[aria-controls=fold-${i}]`).getAttribute('aria-expanded') === 'false' && document.getElementById(`fold-${i}`).hidden, n));
  const look = await p.evaluate(() => {
    const h = document.querySelector('[aria-controls=fold-1]'), r = h.firstElementChild, box = (e) => e.getBoundingClientRect();
    return { whole: Math.abs(box(h).width - box(h.closest('ol')).width) < 1, height: box(h).height === Rekta.tokens.px('--rk-control-height'), front: r.firstElementChild.matches('.rk-tree-twisty') && getComputedStyle(r.firstElementChild, '::before').content !== 'none' };
  });
  ok(look.whole && look.height && look.front, 'what opens in place is a whole row at the density\'s height, its chevron in front', JSON.stringify(look));
  await row(1).scrollIntoViewIfNeeded(); await p.waitForTimeout(600);
  const b1 = await row(1).boundingBox();
  await p.mouse.click(b1.x + b1.width - 4, b1.y + b1.height / 2);
  ok(await isOpen(1), 'a press at the row\'s far end opens it');
  await row(2).focus();
  await p.keyboard.press('ArrowRight');
  ok(await isOpen(2) && await isOpen(1), '→ opens a row, and the one that was open stays open');
  await p.keyboard.press('ArrowRight');
  const kept = await p.evaluate(() => document.activeElement.getAttribute('aria-controls'));
  await p.waitForTimeout(500);
  const place = await p.evaluate(() => {
    const words = document.querySelector('[aria-controls=fold-2] .rk-meta').getBoundingClientRect(), body = document.querySelector('#fold-2 > p').getBoundingClientRect();
    return { under: Math.abs(words.left - body.left), below: body.top - document.querySelector('[aria-controls=fold-2]').getBoundingClientRect().bottom, xs: Rekta.tokens.px('--rk-space-xs') };
  });
  ok(kept === 'fold-2' && place.under < 1 && Math.abs(place.below - place.xs) < 1, 'focus stays on the row, and what it opens starts under its words', JSON.stringify([kept, place]));
  await p.keyboard.press('Tab');
  ok(await p.evaluate(() => !!document.activeElement.closest('#fold-2')), 'Tab goes on into what the row opened');
  await row(2).focus(); await p.keyboard.press('ArrowLeft');
  ok(await isShut(2), '← closes it');
  await p.keyboard.press('Enter'); const byEnter = await isOpen(2);
  await p.keyboard.press('Space'); const bySpace = await isShut(2);
  ok(byEnter && bySpace, 'Enter and Space open and close it', `${byEnter} ${bySpace}`);
  await p.keyboard.press('Tab');
  ok(await p.evaluate(() => document.activeElement.getAttribute('aria-controls')) === 'fold-adv', 'Tab passes over what is closed');
  const head = await p.locator('#lists h3:has(> .rk-fold)').ariaSnapshot();
  ok(/heading "advanced" \[level=3\]/.test(head) && /button "advanced"/.test(head) && !/\[expanded\]/.test(head), 'a section\'s heading holds the button and says it is closed', head);
  await p.keyboard.press('Enter');
  ok(/button "advanced" \[expanded\]/.test(await p.locator('#lists h3:has(> .rk-fold)').ariaSnapshot()), 'open, it says so');

  // Whoever else answers keys still gets those that are not the row's: with a modifier held, or with nothing to change.
  const passed = await p.evaluate(() => {
    const h = document.querySelector('[aria-controls=fold-1]'), state = () => h.getAttribute('aria-expanded');
    const press = (key, more = {}) => h.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more }));
    if (state() === 'false') h.click();
    const out = { nothing: press('ArrowRight'), held: ['altKey', 'ctrlKey', 'metaKey', 'shiftKey'].every((k) => press('ArrowLeft', { [k]: true }) && state() === 'true') };
    out.own = !press('ArrowLeft') && state() === 'false';
    return out;
  });
  ok(passed.nothing && passed.held && passed.own, 'an arrow with a modifier, or with nothing to change, goes on to whoever else wants it', JSON.stringify(passed));
  await p.evaluate(() => document.querySelector('[aria-controls=fold-adv]').setAttribute('aria-disabled', 'true'));
  const shutStill = () => p.evaluate(() => document.querySelector('[aria-controls=fold-adv]').getAttribute('aria-expanded'));
  const wasOpen = await shutStill(); await p.focus('[aria-controls=fold-adv]');
  for (const k of ['Enter', 'Space', 'ArrowLeft']) await p.keyboard.press(k);
  await p.evaluate(() => document.querySelector('[aria-controls=fold-adv]').click());
  const stillOpen = await shutStill();
  await p.evaluate(() => { const h = document.querySelector('[aria-controls=fold-adv]'); h.removeAttribute('aria-disabled'); h.click(); h.setAttribute('aria-disabled', 'true'); });
  for (const k of ['Enter', 'Space', 'Space', 'ArrowRight']) await p.keyboard.press(k);
  const stillShut = await shutStill();
  await p.evaluate(() => document.querySelector('[aria-controls=fold-adv]').removeAttribute('aria-disabled'));
  ok(wasOpen === 'true' && stillOpen === 'true' && stillShut === 'false', 'a disabled row answers no press, no Enter, no Space and no arrow, open or closed', [wasOpen, stillOpen, stillShut].join());
  const twice = await p.evaluate(() => { const more = Rekta.folds(), h = document.querySelector('[aria-controls=fold-adv]'); h.click(); const a = h.getAttribute('aria-expanded'); h.click(); more.destroy(); return `${a},${h.getAttribute('aria-expanded')}`; });
  ok(twice === 'true,false', 'with folds() called beside start(), one press still opens and the next closes', twice);
  const below = await p.evaluate(async () => {
    const folds = Rekta.folds(document.createElement('div')), out = [];
    for (const n of [1, 2]) { folds.set(document.querySelector(`[aria-controls=fold-${n}]`), true); await window.outlast(500); }
    const box = (e) => e.getBoundingClientRect(), gap = (last, part) => Math.round(box(document.querySelector(part)).bottom - box(document.querySelector(last)).bottom);
    out.push(gap('#fold-1 > p', '#fold-1'), gap('#fold-code', '#fold-2'), Rekta.tokens.px('--rk-space-m'));
    return out;
  });
  ok(below[0] === below[2] && below[1] === below[2], 'space-m stands below what is open, a block of code at its end too', below.join());
  await p.evaluate(() => { for (const n of [1, 2]) document.querySelector(`[aria-controls=fold-${n}]`).click(); });
  await isShut(1); await isShut(2);
  await row(1).focus(); await p.evaluate(() => document.documentElement.style.setProperty('--rk-duration-press', '20000ms')); await p.keyboard.press('Tab');
  ok(await p.evaluate(() => !!document.querySelector('.rk-ring')), 'the focus ring glides from one row to the next');
  await p.evaluate(() => { document.documentElement.style.removeProperty('--rk-duration-press'); document.querySelector('.rk-ring')?.getAnimations()[0].finish(); });

  // The motion: opening runs moderate on landing, closing quick on out, both from where it stands.
  const runs = await p.evaluate(async () => {
    const folds = Rekta.folds(document.createElement('div')), h = document.querySelector('[aria-controls=fold-2]'), b = document.getElementById('fold-2');
    const run = () => { const a = b.getAnimations()[0], t = a && a.effect.getTiming(); return a && { d: t.duration, ease: t.easing, from: parseFloat(a.effect.getKeyframes()[0].height), a }; };
    folds.set(h, true); const up = run(), full = b.offsetHeight; up.a.finish(); b.querySelector('a').focus();
    folds.set(h, false); const down = run(), focus = document.activeElement === h; down.a.pause(); down.a.currentTime = 149.99; const shut = b.getBoundingClientRect().height < 1; down.a.currentTime = 60; const mid = b.getBoundingClientRect().height;
    folds.set(h, true); const back = run(); back.a.finish(); folds.set(h, false); b.getAnimations()[0].finish();
    const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim().replace(/\s+/g, '');
    return { up: up.d === 400 && up.from === 0 && up.ease.replace(/\s+/g, '') === css('--rk-ease-landing'), down: down.d === 150 && shut, focus, turned: Math.abs(back.from - mid) < 1 && back.d < 400, full };
  });
  ok(runs.up && runs.down && runs.turned, 'opening takes moderate, closing quick and all the way to nothing, and turned round it goes on from where it stands', JSON.stringify(runs));
  ok(runs.focus, 'closing what holds the focus hands it to the row');

  // An open row is no open layer, and ← closes it before it leaves a level chosen in place.
  const nested = await p.evaluate(() => {
    const d = document.createElement('div');
    d.innerHTML = '<div data-rk-group><button data-rk-in="fl" data-rk-in-name="x">x</button></div><div id="fl" hidden><button class="rk-fold" aria-expanded="true" aria-controls="fb"><span class="rk-tree-row"><span class="rk-tree-twisty"></span><span>row</span></span></button><div class="rk-fold-body" id="fb">text</div><div class="rk-code"><pre tabindex="0"><code>a line</code></pre></div></div>';
    document.querySelector('.rk').append(d);
    const ip = Rekta.inPlace(d), h = d.querySelector('.rk-fold'); d.querySelector('[data-rk-in]').click(); h.focus();
    const press = () => h.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    d.querySelector('pre').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })); const code = !d.querySelector('#fl').hidden;
    press(); const first = [h.getAttribute('aria-expanded'), d.querySelector('#fl').hidden];
    press(); const second = d.querySelector('#fl').hidden;
    const free = Rekta.keys.escapeIsFree({ target: document.querySelector('[aria-controls=fold-adv]') });
    ip.destroy(); d.remove();
    return { code, first: String(first), second, free };
  });
  ok(nested.first === 'false,false' && nested.second, '← closes the row first, and only then leaves the level it stands in', JSON.stringify(nested));
  ok(nested.code, '← in a block of code scrolls it and does not leave the level', JSON.stringify(nested));
  ok(nested.free, 'an open row keeps Escape free to go back');
  await p.close();

  const still = await open({ reducedMotion: 'reduce', colorScheme: 'dark' });
  const now = await still.evaluate(() => { const h = document.querySelector('[aria-controls=fold-1]'), b = document.getElementById('fold-1'); h.click(); const a = [b.hidden, b.getAnimations().length]; h.click(); return `${a},${b.hidden}`; });
  ok(now === 'false,0,true', 'under reduced motion a row opens and closes at once', now);
  await still.close();
}
});

// The steps of a flow (navigation.md): words in one row, or two lines where they do not fit; light, dark, German.
block('steps', 16, async () => {
const p = await open();
{
  for (const colorScheme of ['light', 'dark']) {
    const p = await open({ colorScheme });
    // Pressed and read in one go: a busy machine may end the motion before a second call reads it.
    ok(await p.evaluate(() => { document.querySelector('#flow-next').click(); return document.querySelector('#flow-body').getAnimations()[0].effect.getTiming().easing === getComputedStyle(document.documentElement).getPropertyValue('--rk-ease-landing').trim(); }), 'the next step of the showcase flow arrives on the curve of arriving');
    await p.waitForTimeout(700);
    const row = await p.evaluate(() => {
      const probe = document.createElement('i'); document.querySelector('.rk').append(probe);
      const tone = (n) => { probe.style.color = `var(--rk-${n})`; return getComputedStyle(probe).color; };
      const li = [...document.querySelectorAll('#flow-steps li')], ink = tone('text-primary'), grey = tone('text-quiet'); probe.remove();
      return { tones: li.map((l) => (getComputedStyle(l).color === ink ? 'ink' : getComputedStyle(l).color === grey ? 'grey' : '?')).join(), bold: li.map((l) => getComputedStyle(l).fontWeight).join(), ticks: li.map((l) => l.querySelectorAll('.rk-steps-tick').length).join(''), focus: document.activeElement.id, one: new Set(li.map((l) => l.offsetTop)).size };
    });
    ok(row.tones === 'grey,ink,grey,grey' && row.bold === '400,600,400,400' && row.ticks === '1000' && row.one === 1, `${colorScheme}: a check behind, the step at hand in semibold ink, the rest grey, in one row`, JSON.stringify(row));
    ok(row.focus === 'flow-title', 'the next step takes the focus', row.focus);
    await p.close();
  }
  const p = await open();
  // Every painted frame can be stopped at: where the words stand and how much of the check shows.
  await p.evaluate(() => {
    window.words = () => [...document.querySelectorAll('#flow-steps li')].map((l) => { const r = document.createRange(), w = document.createTreeWalker(l, 4).nextNode(); r.selectNode(w); return r.getBoundingClientRect().left; });
    window.wordRuns = () => document.querySelector('#flow-steps ol').getAnimations({ subtree: true }).filter((a) => a.effect.getKeyframes().some((k) => k.transform !== undefined));
    window.tick = (n) => document.querySelectorAll('#flow-steps li')[n].querySelector('.rk-steps-tick');
    window.near = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 0.6);
  });
  const moved = await p.evaluate(async () => {
    const before = window.words(); document.querySelector('#flow-next').click();
    const runs = window.wordRuns(); runs.forEach((a) => { a.pause(); a.currentTime = 0; });
    const start = window.near(window.words(), before), seen = +getComputedStyle(window.tick(0)).opacity, waits = window.tick(0).getAnimations().every((a) => a.playState === 'paused');
    const whole = runs.every((a) => a.effect.getKeyframes().every((k) => k.transform === 'none' || /scale\(1(, 1)?\)|^translate\([^)]*\)$/.test(k.transform)));
    runs.forEach((a) => { a.currentTime = 200; }); const half = +getComputedStyle(window.tick(0)).opacity;
    runs.forEach((a) => a.finish()); const end = window.words();
    await new Promise((r) => setTimeout(r)); const fade = window.tick(0).getAnimations().find((a) => a.playState === 'running');
    return { start, seen, half, waits, whole, all: end.every((x, i) => x > before[i] + 5), fades: !!fade };
  });
  ok(moved.start && moved.all && moved.whole, 'on to the next step every word glides from where it stood, the finished one too, and none is stretched', JSON.stringify(moved));
  ok(moved.seen === 0 && moved.half === 0 && moved.waits && moved.fades, 'the check fades in only once they have made room', JSON.stringify(moved));
  const returned = await p.evaluate(async () => {
    await window.outlast(400); const before = window.words(); document.querySelector('#flow-back').click();
    const t = window.tick(0), fade = t.getAnimations().at(-1), first = window.near(window.words(), before) && window.wordRuns().length === 0;
    fade.finish(); await new Promise((r) => setTimeout(r));
    const runs = window.wordRuns(); runs.forEach((a) => { a.pause(); a.currentTime = 0; });
    const start = window.near(window.words(), before), gone = !window.tick(0); runs.forEach((a) => a.finish());
    return { first, start, gone, closed: window.words()[0] < before[0] - 5 };
  });
  ok(returned.first && returned.start && returned.gone && returned.closed, 'back a step the check fades first, then the words close the gap from where they stood', JSON.stringify(returned));
  const turned = await p.evaluate(async () => {
    document.querySelector('#flow-next').click(); window.wordRuns().forEach((a) => { a.pause(); a.currentTime = 150; });
    const amid = window.words(); document.querySelector('#flow-next').click();
    const on = window.near(window.words(), amid);
    window.wordRuns().forEach((a) => a.finish()); await window.outlast(500); const both = [0, 1].map((n) => +getComputedStyle(window.tick(n)).opacity).join();
    document.querySelector('#flow-back').click(); const t = window.tick(1), a = t.getAnimations().at(-1); a.pause(); a.currentTime = 60; const o = +getComputedStyle(t).opacity;
    document.querySelector('#flow-next').click(); const back = t.getAnimations().find((x) => x.playState === 'running'); back.pause(); const from = +getComputedStyle(t).opacity; back.play();
    await window.outlast(500); const end = [!!window.tick(1), +getComputedStyle(t).opacity].join();
    document.querySelector('#flow-back').click(); await window.outlast(700);
    return { on, both, held: o > 0 && o < 1 && Math.abs(from - o) < 0.05, end };
  });
  ok(turned.on && turned.both === '1,1' && turned.held && turned.end === 'true,1', 'pressed again amid a step, words and check go on from where they stand', JSON.stringify(turned));
  await p.waitForTimeout(600);
  const wide = await p.locator('#flow-steps').ariaSnapshot();
  ok(/list "steps of the import"/.test(wide) && /img "done"/.test(wide) && !/step 2 of 4/.test(wide), 'a reader hears the list, and "done" at a step behind', wide);
  ok(await p.evaluate(() => [...document.querySelectorAll('#flow-steps [aria-current]')].map((l) => l.textContent).join()) === 'check', 'only the step at hand is marked as the current one');
  const width = (w) => p.evaluate((x) => { document.querySelector('#flow-steps').style.width = x; }, w);
  // Back and on again before the check has left: it must not stay unseen, whether it stood or still waited for its room.
  const again = await p.evaluate(async () => {
    const d = document.createElement('div'), out = {}; d.className = 'rk-steps'; d.innerHTML = '<ol><li>source</li><li>check</li><li>release</li><li>finish</li></ol>';
    document.querySelector('#flow-steps').after(d);
    const s = Rekta.steps(d), ticks = () => [...d.querySelectorAll('.rk-steps-tick')].map((t) => getComputedStyle(t).opacity).join();
    const words = () => d.firstChild.getAnimations({ subtree: true }).filter((a) => a.effect.getKeyframes().some((k) => k.transform !== undefined));
    const paused = (n) => d.querySelectorAll('.rk-steps-tick')[n].getAnimations().every((a) => a.playState === 'paused');
    s.go(1); s.go(0); s.go(1); await window.outlast(600); out.waited = ticks();
    s.go(0); s.go(1); await window.outlast(600); out.stood = ticks();
    s.go(2); s.go(3); const still = paused(1); words().forEach((a) => a.pause()); await window.outlast(0); await new Promise((r) => setTimeout(r));
    out.second = ticks() === '1,0,0' && still && paused(2); words().forEach((a) => a.finish()); await window.outlast(400); out.both = ticks();
    s.go(2); s.go(4); words().forEach((a) => a.pause()); await new Promise((r) => setTimeout(r));
    out.overtaken = getComputedStyle(d.querySelectorAll('.rk-steps-tick')[3]).opacity === '0' && paused(3); words().forEach((a) => a.finish()); await window.outlast(400); out.end = ticks();
    s.destroy(); d.remove(); return out;
  });
  ok(again.waited === '1' && again.stood === '1', 'back and on again at once, the check still comes', JSON.stringify(again));
  ok(again.second && again.both === '1,1,1', 'after a second press amid the glide both checks wait until the words of the second stand', JSON.stringify(again));
  ok(again.overtaken && again.end === '1,1,1,1', 'a step back that is overtaken no longer brings the next check in early', JSON.stringify(again));
  const loops = await p.evaluate(async () => {
    const el = document.querySelector('#flow-steps'), out = { errors: 0, forms: '' }, hear = (e) => { if (/ResizeObserver/.test(e.message)) out.errors += 1; };
    addEventListener('error', hear);
    for (const w of ['180px', '', '90px', '']) { el.style.width = w; await window.outlast(150); out.forms += el.hasAttribute('data-rk-short') ? 's' : 'r'; }
    removeEventListener('error', hear);
    return out;
  });
  ok(loops.errors === 0 && loops.forms === 'srsr', 'changing between the row and the two lines raises no error', JSON.stringify(loops));
  await width('180px');
  const short = () => p.locator('#flow-steps').ariaSnapshot();
  ok(await until(p, async () => /step 2 of 4/.test(await short())), 'too narrow for its words, the row says "step 2 of 4"', await short());
  const lines = await p.evaluate(() => { const el = document.querySelector('#flow-steps'); return { next: el.querySelector('.rk-meta').textContent, over: el.scrollWidth > el.clientWidth, high: el.offsetHeight, ol: getComputedStyle(el.firstElementChild).visibility }; });
  ok(lines.next === 'next: release' && !/listitem/.test(await short()) && !lines.over && lines.ol === 'hidden', 'and the next one\'s name, in place of the row', JSON.stringify(lines));
  await p.click('#flow-next'); await p.click('#flow-next');
  const last = await text(p, '#flow-steps .rk-meta'); await p.click('#flow-next'); const all = await text(p, '#flow-steps .rk-steps-short');
  ok(last === 'the last step' && all === 'step 4 of 4done', 'the last step says so, and once all are done that too', `${last} | ${all}`);
  const spill = await p.evaluate(async () => {
    const box = document.createElement('div'); box.style.cssText = 'overflow:auto;width:120px';
    box.innerHTML = '<div class="rk-steps"><ol><li>choose</li><li><b>check</b> it</li><li>release</li><li>finish</li><li>more</li><li>again</li></ol></div>';
    document.querySelector('#flow-steps').after(box);
    const plain = box.innerHTML, s = Rekta.steps(box.firstChild, { at: 1 }); await window.outlast(150);
    const out = { short: box.firstChild.hasAttribute('data-rk-short'), scrolls: box.scrollHeight - box.clientHeight };
    s.go(99); out.end = s.at; s.go(-5); out.start = s.at; await window.outlast(500);
    s.go(1); await window.outlast(700); s.destroy(); out.plain = box.innerHTML.replace(' aria-current="step"', '') === plain;
    box.style.width = '60px'; await window.outlast(150); out.still = !box.firstChild.hasAttribute('data-rk-short'); box.remove();
    return out;
  });
  ok(spill.short && spill.scrolls === 0, 'in the two lines nothing unseen is left to scroll to', JSON.stringify(spill));
  ok(spill.end === 6 && spill.start === 0, 'go() stops at both ends', JSON.stringify(spill));
  ok(spill.plain && spill.still, 'destroy() leaves the plain list and draws nothing any more', JSON.stringify(spill));
  await p.click('#flow-back');
  await width('');
  ok(await until(p, () => p.evaluate(() => !document.querySelector('#flow-steps').hasAttribute('data-rk-short') && document.querySelectorAll('#flow-steps .rk-steps-tick').length === 3)), 'back a step its check goes, and with room again the row stands again');
  await p.close();
  const de = await open({ reducedMotion: 'reduce' }, '../de/example/');
  await de.evaluate(() => { document.querySelector('#flow-steps').style.width = '180px'; document.querySelector('#flow-next').click(); });
  ok(await until(de, async () => (await text(de, '#flow-steps .rk-steps-short')) === 'schritt 2 von 4danach: freigabe'), 'in German: "schritt 2 von 4", "danach: …"', await text(de, '#flow-steps .rk-steps-short'));
  ok(await de.evaluate(() => document.querySelector('#start-code .rk-code-copy').innerText.trim()) === 'kopieren', 'and the button says "kopieren"');
  await de.close();
}
});

// A block of code (typography.md): its lines as written, its button, its key, a refusal, on a phone and with more contrast.
block('code-block', 5, async () => {
const p = await open();
{
  const p = await open({ permissions: ['clipboard-read', 'clipboard-write'] });
  await p.evaluate(() => { document.documentElement.style.setProperty('--rk-duration-level', '700ms'); const pre = document.querySelector('#start-code > pre'); pre.append('\n'); document.querySelector('#start-code').scrollIntoView(); window.said = []; const l = document.querySelector('#start-code + [role=status]'); new MutationObserver(() => { if (l.textContent) window.said.push(l.textContent); }).observe(l, { childList: true, characterData: true, subtree: true }); });
  await p.waitForTimeout(600);
  const word = () => p.evaluate(() => { const b = document.querySelector('#start-code .rk-code-copy'); return [b.innerText.trim(), b.offsetWidth].join(); });
  const clip = () => p.evaluate(() => navigator.clipboard.readText());
  const code = await p.evaluate(() => document.querySelector('#start-code > pre').textContent.replace(/\n$/, ''));
  const before = await word();
  await p.click('#start-code .rk-code-copy');
  ok(await until(p, async () => /^copied/.test(await word())), 'pressed, the button says "copied"', await word());
  const after = await word();
  ok(before.startsWith('copy,') && before.split(',')[1] === after.split(',')[1], 'and keeps its width', `${before} ${after}`);
  ok(await clip() === code && code.split('\n').length > 5 && code.includes('\n  import'), 'the block is copied as it was written, without its last line end', JSON.stringify(await clip()));
  ok(await until(p, async () => /^copy,/.test(await word())), 'then it says "copy" again', await word());
  ok(await p.evaluate(() => window.said.join() === 'copied' && !document.querySelector('.rk-toast')), 'a reader hears it once, and no toast comes as well', await p.evaluate(() => window.said.join()));
  await p.evaluate(() => navigator.clipboard.writeText('')); await p.focus('#start-code > pre'); await p.keyboard.press('Control+c');
  ok(await until(p, async () => (await clip()) === code) && await until(p, () => p.evaluate(() => [...document.querySelectorAll('.rk-toast')].some((t) => /copied/.test(t.textContent)))) && /^copy,/.test(await word()), 'Ctrl+C on the focused block copies it whole, answered by the toast', await word());
  const read = await p.locator('#start-code').ariaSnapshot();
  ok(/group "the page"/.test(read) && /button "copy the page"/.test(read), 'a reader hears the block and its button by the block\'s name', read);
  const high = () => p.evaluate(() => [document.querySelector('#start-code').offsetHeight, document.querySelector('#start-code > .rk-hint').textContent, document.querySelector('#start-code > .rk-hint').dataset.status || ''].join());
  const quiet = await high();
  await p.evaluate(() => Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: () => Promise.reject(new Error('refused')) }));
  await p.click('#start-code .rk-code-copy');
  ok(await until(p, async () => (await high()) === `${quiet.split(',')[0]},not copied,error`) && quiet.endsWith(',,') && /^copy,/.test(await word()), 'a refusal is said under the block, in the line kept for it', `${quiet} | ${await high()}`);
  const bare = await p.evaluate(async () => {
    const box = document.createElement('div'), pass = (t) => { window.wrote = t; return Promise.resolve(); };
    box.innerHTML = '<div class="rk-code"><p class="rk-kicker">run</p><pre><code></code></pre></div>'; box.querySelector('code').textContent = '  first\n\tsecond  \n\n';
    document.querySelector('#start-code').after(box);
    const code = box.firstChild, c = Rekta.copyable(code), button = code.querySelector('button'), copied = () => button.hasAttribute('data-rk-copied'), hint = code.querySelector('.rk-hint');
    const write = (value) => Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value });
    const key = () => code.querySelector('pre').dispatchEvent(new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true, cancelable: true }));
    const out = {}; document.documentElement.style.setProperty('--rk-duration-level', '60000ms');
    write(pass); key(); await window.outlast(0); out.wrote = window.wrote === '  first\n\tsecond  \n'; out.word = copied();
    write(() => Promise.reject(new Error('refused'))); button.click(); await window.outlast(0); out.refused = !copied() && hint.textContent === 'not copied';
    c.destroy(); out.gone = !code.querySelector('button, .rk-hint'); box.remove(); document.documentElement.style.removeProperty('--rk-duration-level');
    return out;
  });
  ok(bare.wrote, 'spaces at the start and the end and an empty last line are copied as they stand', JSON.stringify(bare));
  ok(bare.word, 'without a toaster the button\'s word answers Ctrl+C', JSON.stringify(bare));
  ok(bare.refused, 'refused right after a copy, the button no longer says "copied"', JSON.stringify(bare));
  ok(bare.gone, 'destroy() takes the button and the hint away', JSON.stringify(bare));
  const frame = () => p.evaluate(() => { const s = getComputedStyle(document.querySelector('#start-code .rk-code-copy')); return s.borderTopColor === s.color; });
  const plain = await frame(); await p.evaluate(() => { document.documentElement.dataset.contrast = 'more'; });
  ok(!plain && await until(p, frame), 'under more contrast the button shows its frame');
  await p.close();

  const phone = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: 'dark' });
  const roll = await phone.evaluate(async () => {
    document.documentElement.dataset.density = 'compact';
    const pre = document.querySelector('#start-code > pre'), b = document.querySelector('#start-code .rk-code-copy'), lines = pre.textContent.split('\n').length, s = getComputedStyle(pre);
    pre.scrollLeft = 40;
    return { rolls: pre.scrollLeft === 40, page: document.documentElement.scrollWidth <= innerWidth, lines: Math.abs(pre.clientHeight - 2 * Rekta.tokens.px('--rk-space-s') - lines * parseFloat(s.lineHeight)) < 2, mono: s.fontFamily === getComputedStyle(document.documentElement).getPropertyValue('--rk-font-mono').trim(), button: b.getBoundingClientRect().height >= Rekta.tokens.px('--rk-touch-target') && b.getBoundingClientRect().right <= innerWidth, fold: document.querySelector('[aria-controls=fold-1]').offsetHeight >= Rekta.tokens.px('--rk-touch-target') };
  });
  ok(roll.rolls && roll.page && roll.lines && roll.mono, 'on a phone a long line scrolls in its own box: no line breaks, the page stays put', JSON.stringify(roll));
  ok(roll.button && roll.fold, 'under a finger the button and a row that opens are touch targets', JSON.stringify(roll));
  await phone.close();
}
});

// rekta.js in German (the German example): its words from the catalogue, its numbers in the locale; none of its English shows.
block('german', 4, async () => {
const p = await open();
{
  const de = await open({}, '../de/example/');
  await de.waitForTimeout(800);
  const seen = await de.evaluate(() => {
    // What rekta.js itself writes: live ages, a table's column handles, a chart's table of numbers, sortable grips.
    const own = [...document.querySelectorAll('.rk-age, .rk-chart-table > summary, .rk-live-more')].map((e) => e.textContent)
      .concat([...document.querySelectorAll('th > [role=separator][aria-label], [data-rk-grip][aria-label], .rk-grip[aria-label]')].map((e) => e.getAttribute('aria-label')))
      .filter(Boolean);
    const english = own.filter((x) => /\b(updated|ago|just now|show the numbers|width of|move|position|waiting)\b/.test(x));
    return { english, count: own.length, sample: own.slice(0, 4), number: Rekta.number(1234.5), locale: Rekta.locale() };
  });
  ok(seen.count > 2 && seen.english.length === 0, 'in German, what rekta.js writes is German', JSON.stringify(seen));
  ok(seen.locale === 'de' && seen.number === '1234,5', 'and its numbers follow the locale', JSON.stringify(seen));
  ok((await text(de, '#about-block > .rk-hint')) === 'Ctrl+C kopiert', 'a block to copy says its key in German', await text(de, '#about-block > .rk-hint'));
  await de.close();
}
});

// A block to copy (typography.md): one focus stop named by its own text, a hint with the platform's key; each line one
// line, a cut one shown whole by the overflow tip; Ctrl+C with nothing selected copies the lines and the toast says so;
// a selection in it is the browser's; a refused clipboard is said in the hint; a product's own lines.
block('copy-block', 7, async () => {
const p = await open();
{
  const c = await open({ permissions: ['clipboard-read', 'clipboard-write'] });
  await go(c, 'start');
  const shape = await c.evaluate(() => {
    const b = document.querySelector('#about-block'), ua = document.querySelector('#about-browser');
    return { tab: b.tabIndex, role: b.getAttribute('role'), hint: `${b.lastElementChild.className}: ${b.lastElementChild.textContent}`,
      line: getComputedStyle(ua).whiteSpace, cut: ua.scrollWidth > ua.clientWidth, high: Math.round(ua.getBoundingClientRect().height) <= Math.ceil(parseFloat(getComputedStyle(ua).lineHeight)) };
  });
  ok(shape.tab === 0 && shape.role === 'group' && shape.hint === 'rk-hint: Ctrl+C copies', 'a block to copy: one focus stop, its hint ends it with the key', JSON.stringify(shape));
  ok(shape.line === 'nowrap' && shape.cut && shape.high, 'a value too long for its column stays one line, cut', JSON.stringify(shape));
  const named = await c.getByRole('group', { name: /^version Rekta Design \d+\.\d+\.\d+ Mozilla\/\S.* Ctrl\+C copies$/ }).count();
  ok(named === 1, 'it is named by its own text, read as it stands', String(named));
  await c.hover('#about-browser');
  const tipped = await until(c, () => c.evaluate(() => { const t = document.querySelector('.rk-tip'); return !!t && t.matches(':popover-open') && t.textContent === navigator.userAgent; }), 3000);
  ok(tipped, 'the overflow tip shows the cut value whole');
  await c.mouse.move(5, 5);
  await c.evaluate(() => navigator.clipboard.writeText('before'));
  await c.focus('#about-block');
  await c.evaluate(() => getSelection().selectAllChildren(document.querySelector('#about-version')));
  await c.keyboard.press('Control+c'); await c.waitForTimeout(400);
  const left = await c.evaluate(async () => ({ toast: !!document.querySelector('.rk-toast'), clip: await navigator.clipboard.readText() }));
  ok(!left.toast && !left.clip.includes('\n'), 'a selection in the block is the browser\'s to copy: no whole block, no toast', JSON.stringify(left));
  await c.evaluate(() => getSelection().removeAllRanges());
  await c.evaluate(() => navigator.clipboard.writeText('before'));
  await c.focus('#about-block'); await c.keyboard.press('Control+a');
  const all = await c.evaluate(() => { const s = getSelection(), b = document.querySelector('#about-block'); return document.activeElement === b && s.containsNode(b, true) && !b.contains(s.anchorNode); });
  await c.keyboard.press('Control+c');
  const page = await until(c, () => c.evaluate(async () => (await navigator.clipboard.readText()).includes('Code, tokens, CSS and script')));
  ok(all && page && !(await c.$('.rk-toast')), 'Ctrl+A in the block selects past it: Ctrl+C copies what is selected, and no toast', `${all} ${page}`);
  await c.evaluate(() => getSelection().removeAllRanges());
  await c.keyboard.press('Control+c');
  ok(await until(c, async () => (await toast(c)) === 'copied'), 'Ctrl+C on it: the toast says "copied"', await toast(c));
  const copied = await c.evaluate(async () => (await navigator.clipboard.readText()) === `version\nRekta Design ${Rekta.version}\n${navigator.userAgent}`);
  ok(copied, 'it copies its lines, the hint left out');
  await c.evaluate(() => navigator.clipboard.writeText('before'));
  const elsewhere = await c.evaluate(() => { const b = document.querySelector('#about-block'); getSelection().selectAllChildren(b.previousElementSibling); b.focus(); return !getSelection().isCollapsed; });
  await c.keyboard.press('Control+c');
  const whole = await until(c, () => c.evaluate(async () => (await navigator.clipboard.readText()) === `version\nRekta Design ${Rekta.version}\n${navigator.userAgent}`));
  ok(elsewhere && whole, 'a selection elsewhere on the page: Ctrl+C on the block still copies it whole', `${elsewhere} ${whole}`);
  await c.evaluate(() => getSelection().removeAllRanges());
  await c.evaluate(() => navigator.clipboard.writeText('before'));
  await c.click('#about-version');
  const caret = await c.evaluate(() => { const s = getSelection(), b = document.querySelector('#about-block'); return document.activeElement === b && s.rangeCount > 0 && s.isCollapsed && b.contains(s.anchorNode); });
  await c.keyboard.press('Control+c');
  const pressed = await until(c, () => c.evaluate(async () => (await navigator.clipboard.readText()) === `version\nRekta Design ${Rekta.version}\n${navigator.userAgent}`));
  await c.evaluate(() => getSelection().removeAllRanges());
  ok(caret && pressed, 'a press in the block leaves a caret there: Ctrl+C still copies the block whole', `${caret} ${pressed}`);
  // A refusal is said at the block (states.md): the hint turns into it in a field error's tone, a live region says it,
  // no toast; a copy after it brings the hint back at once. It stands for timing.toast: measured in the page with the
  // token shortened, so a level's or a written-out time would miss it, then the hint comes back quiet. Each change is
  // logged as it happens, so a slow runner cannot look too late.
  const refuse = () => c.evaluate(() => Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: () => Promise.reject(new Error('refused')) }));
  const hintNow = () => text(c, '#about-block > .rk-hint');
  await c.evaluate(() => {
    const h = document.querySelector('#about-block > .rk-hint'), live = document.querySelector('#about-block + .rk-sr[role=status]');
    const probe = document.createElement('i'); document.querySelector('.rk').append(probe);
    probe.style.color = 'var(--rk-text-primary)'; const primary = getComputedStyle(probe).color;
    probe.style.color = 'var(--rk-status-error-full)'; const mark = getComputedStyle(probe).color; probe.remove();
    window.hintLog = []; window.liveLog = [];
    new MutationObserver(() => {
      const sq = getComputedStyle(h, '::before');
      window.hintLog.push({ at: performance.now(), text: h.textContent, status: h.dataset.status || '', tone: getComputedStyle(h).color === primary, square: sq.content !== 'none' && sq.backgroundColor === mark });
    }).observe(h, { childList: true, attributes: true, characterData: true, subtree: true });
    if (live) new MutationObserver(() => { if (live.textContent) window.liveLog.push(live.textContent); }).observe(live, { childList: true, characterData: true, subtree: true });
  });
  await refuse();
  await c.keyboard.press('Control+c');
  ok(await until(c, () => c.evaluate(() => window.hintLog.some((x) => x.text === 'not copied'))), 'a refused clipboard: the hint says "not copied"', await hintNow());
  await until(c, () => c.evaluate(() => window.liveLog.length > 0));
  const said = await c.evaluate(() => {
    const r = window.hintLog.find((x) => x.text === 'not copied') || {};
    return { status: r.status, tone: r.tone, square: r.square, live: window.liveLog.join('|'),
      toast: [...document.querySelectorAll('.rk-toast')].some((t) => t.dataset.status || /not copied/.test(t.textContent)) };
  });
  ok(said.status === 'error' && said.tone && said.square, 'in a field error\'s tone: primary words after the error square', JSON.stringify(said));
  ok(said.live === 'not copied' && !said.toast, 'said once in a live region, and no toast', JSON.stringify(said));
  await c.evaluate(() => { delete navigator.clipboard.writeText; window.prevToast = document.querySelector('.rk-toast:not([data-rk-phase])'); });
  await c.keyboard.press('Control+c');
  const again = await until(c, async () => (await hintNow()) === 'Ctrl+C copies', 1000);
  const fresh = await until(c, () => c.evaluate(() => { const t = document.querySelector('.rk-toast:not([data-rk-phase])'); return !!t && t !== window.prevToast && t.textContent === 'copied'; }));
  ok(again && fresh, 'a copy after a refusal: the hint comes back at once, and a toast says "copied"', `${again} ${fresh}`);
  await c.evaluate(() => { document.documentElement.style.setProperty('--rk-duration-toast', '300ms'); window.hintLog = []; window.liveLog = []; });
  await refuse();
  await c.keyboard.press('Control+c');
  ok(await until(c, () => c.evaluate(() => window.hintLog.some((x) => x.text === 'Ctrl+C copies')), 3000), 'then the hint comes back');
  const stood = await c.evaluate(() => {
    const t = window.hintLog, from = t.find((x) => x.text === 'not copied'), to = t.find((x) => x.text === 'Ctrl+C copies' && from && x.at > from.at);
    return { ms: from && to ? Math.round(to.at - from.at) : -1, status: to ? to.status : '?', live: document.querySelector('#about-block + .rk-sr').textContent };
  });
  ok(stood.ms >= 290 && stood.ms < 1200 && !stood.status && stood.live === '', 'it stood for timing.toast, and the hint is quiet again', JSON.stringify(stood));
  await c.evaluate(() => { document.documentElement.style.removeProperty('--rk-duration-toast'); delete navigator.clipboard.writeText; });
  await c.evaluate(() => {
    const b = document.createElement('div'); b.className = 'rk-statement'; b.id = 'copy-own'; b.innerHTML = '<p class="rk-kicker">versions</p><p>2.3.0</p>';
    document.querySelector('#about-block').after(b);
    window.copyOwn = Rekta.copyable(b, { text: () => 'app 2.3.0\nengine 4.1' });
    b.focus();
  });
  await c.keyboard.press('Control+c');
  const ownCopied = await until(c, () => c.evaluate(async () => (await navigator.clipboard.readText()) === 'app 2.3.0\nengine 4.1'));
  const gone = await c.evaluate(() => {
    const b = document.querySelector('#copy-own');
    window.copyOwn.destroy();
    const out = !b.querySelector('.rk-hint') && !b.hasAttribute('data-rk-copyable') && !b.querySelector('[data-rk-tip]');
    b.remove();
    return out;
  });
  ok(ownCopied && gone, 'a product\'s own lines are copied; destroy() takes hint, tips and attribute away', `${ownCopied} ${gone}`);
  const lives = await c.evaluate(() => document.querySelectorAll('.rk-sr[role=status]').length);
  await c.evaluate(async () => {
    const b = document.createElement('div'); b.className = 'rk-statement'; b.id = 'copy-gone'; b.innerHTML = '<p>2.3.0</p>';
    document.querySelector('#about-block').after(b);
    Rekta.copyable(b).destroy(); b.focus(); await navigator.clipboard.writeText('before');
  });
  await c.keyboard.press('Control+c'); await c.waitForTimeout(300);
  const after = await c.evaluate(async () => { document.querySelector('#copy-gone').remove(); return { clip: await navigator.clipboard.readText(), lives: document.querySelectorAll('.rk-sr[role=status]').length }; });
  ok(after.clip === 'before' && after.lives === lives, 'after destroy() Ctrl+C on the block copies nothing of its own, and its live region is gone', JSON.stringify(after));
  await c.close();
}
});

// Motion: reorder, toast, reduce motion.
block('reorder-and-sound', 9, async () => {
const p = await open();
await go(p, 'motion');
await p.click('#flip li:first-child input'); await p.waitForTimeout(500);
ok((await p.evaluate(() => document.querySelector('#flip li:last-child span').textContent)) === 'write the release notes', 'a finished row moves to the end');
await p.click('#m-toast');
ok(await until(p, async () => (await toast(p)).startsWith('Something happened'), 15000), 'a toast');
await p.check('#m-off'); await p.waitForTimeout(200);
ok((await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--rk-duration-small').trim())) === '0s', 'reduce motion zeroes durations');
await p.uncheck('#m-off'); await p.waitForTimeout(200);

// Sound: silent until a press, then the figure of the recipe (tokens/rekta.sound.json): each note's three sines.
{
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } }), s = await outlast(await c.newPage()), { base: tone, partials, figures } = JSON.parse(readFileSync(join(root, 'tokens/rekta.sound.json'), 'utf8')).sound;
  await s.addInitScript(() => {
    window.heard = []; window.audios = 0;
    window.AudioContext = class extends AudioContext { constructor() { super(); window.audios++; } async resume() { await window.outputUp; await super.resume(); window.resumed = (window.resumed || 0) + 1; } get currentTime() { return window.audioClock ?? super.currentTime; } };
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (at) { window.heard.push([at, this.frequency.value]); return start.call(this, at); };
  });
  s.on('pageerror', (e) => errors.push(`sound: ${e.message}`));
  await s.goto(base); await s.waitForTimeout(1400); await go(s, 'sound');
  ok((await s.evaluate(() => window.audios + window.heard.length)) === 0, 'the page makes no sound by itself');
  for (const [event, { notes }] of Object.entries(figures)) {
    await s.evaluate(() => { window.heard = []; });
    await s.click(`[data-sound="${event}"]`);
    const want = notes.flatMap(([at, note]) => partials.map(([multiple]) => [at, Math.round(tone * note * multiple)]));
    await s.waitForFunction((n) => window.heard.length >= n, want.length);
    const heard = await s.evaluate(() => window.heard.map(([at, hz]) => [Math.round((at - window.heard[0][0]) * 1000), Math.round(hz)]));
    ok(JSON.stringify(heard) === JSON.stringify(want), `${event} plays its figure`, JSON.stringify(heard));
  }
  await s.evaluate(() => { window.heard = []; window.audioClock = 1000; window.outputUp = new Promise((up) => { window.bringUp = up; }); });      // long after every figure so far
  for (const event of ['critical', 'notification', 'volume']) await s.click(`[data-sound="${event}"]`);
  await s.evaluate(() => window.bringUp()); await s.waitForTimeout(300);
  const late = await s.evaluate(() => window.heard.map(([, hz]) => Math.round(hz)));
  ok(JSON.stringify(late) === JSON.stringify(partials.map(([multiple]) => tone * multiple)), 'when the audio output comes up late, only the newest press sounds', JSON.stringify(late));
  // Pressed at a time of the audio clock that the page sets.
  const pressed = async (clock, event) => {
    await s.evaluate((t) => { window.heard = []; window.audioClock = t; window.resumed = 0; }, clock);
    await s.click(`[data-sound="${event}"]`); await s.waitForFunction(() => window.resumed === 1);      // the press has been answered, or kept silent
    return s.evaluate(() => window.heard.length / 3);
  };
  const again = { start: await pressed(2000, 'refusal'), same: await pressed(2000.4, 'refusal'), other: await pressed(2000.4, 'volume'), over: await pressed(2000.6, 'refusal') };
  ok(again.start === 2 && again.same === 0 && again.over === 2, 'a figure pressed again while it sounds does not start over, and does once it has ended', JSON.stringify(again));
  ok(again.other === 1, 'another figure sounds meanwhile', JSON.stringify(again));
  await c.close();
}
});

// Lists: selection by a press. A click selects and shows; Ctrl+click starts the mode; then clicks add and remove.
block('lists', 16, async () => {
const p = await open();
await go(p, 'lists');
const row = (n) => `#comp-body tr:nth-child(${n})`;
const sel = () => p.evaluate(() => [...document.querySelectorAll('#comp-body tr[aria-selected="true"]')].map((r) => r.dataset.name));
const mode = () => p.evaluate(() => document.querySelector('#bar').hasAttribute('data-rk-selecting'));
const box = await p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width * 0.8, y: r.top + r.height / 2 }; }, row(2));
await p.mouse.move(box.x, box.y); await p.mouse.down(); await p.waitForTimeout(60);
ok(await p.evaluate((s) => document.querySelector(s).hasAttribute('data-rk-pressed'), row(2)), 'a row nudges where it is pressed');
await p.mouse.up();
// The checkmark runs now: read the running animation, not what is left of it afterwards.
const checkRun = await p.evaluate((s) => {
  const a = document.getAnimations().find((x) => x.animationName === 'rk-check' && x.effect.target === document.querySelector(`${s} .rk-check`));
  if (!a) return null;
  const t = a.effect.getTiming(), probe = document.createElement('i');
  probe.style.cssText = 'transition-duration: var(--rk-duration-small); transition-timing-function: var(--rk-ease-base)';
  document.body.appendChild(probe); const c = getComputedStyle(probe);
  const want = { duration: parseFloat(c.transitionDuration) * 1000, easing: c.transitionTimingFunction }; probe.remove();
  const kf = a.effect.getKeyframes(), op = kf.map((f) => +f.opacity);
  return { durationOk: t.duration === want.duration, easingOk: kf[0].easing === want.easing, delay: t.delay, op };
}, row(2));
await p.waitForTimeout(350);
ok(JSON.stringify(await sel()) === '["Sparkline"]' && (await text(p, '#comp-shown')).startsWith('Shown: Sparkline'), 'a click selects one row and shows it', `${await sel()} / ${await text(p, '#comp-shown')}`);
ok(await p.evaluate((s) => {
  const r = document.querySelector(s), probe = document.createElement('i');
  probe.style.color = 'var(--rk-accent)'; document.body.appendChild(probe);
  const c = getComputedStyle(probe).color; probe.remove();
  return getComputedStyle(r).backgroundColor === c;
}, row(2)), 'a selected row takes the accent');
ok(await p.evaluate((s) => getComputedStyle(document.querySelector(`${s} .rk-check`), '::before').content !== 'none', row(2)), 'a selected row shows its checkmark');
ok(checkRun && checkRun.durationOk && checkRun.easingOk && checkRun.delay === 0 && checkRun.op[0] === 0 && (checkRun.op.length === 1 || checkRun.op.at(-1) === 1), 'the checkmark fades in with the fill: the state change duration and easing, no delay, opacity from 0', JSON.stringify(checkRun));
await p.screenshot({ path: join(shots, 'selected.png') });
ok(!(await mode()), 'one selection is not the selection mode');
await p.click(row(4), { modifiers: ['Control'] }); await p.waitForTimeout(200);
ok((await sel()).length === 2 && await mode() && (await text(p, '.rk-ab-count')) === '2 selected', 'Ctrl+click adds and starts the mode; the app bar carries it', `${await sel()} / ${await text(p, '.rk-ab-count')}`);
await p.click(row(5)); await p.waitForTimeout(150);
ok((await sel()).length === 3, 'in the mode a plain click adds');
await p.screenshot({ path: join(shots, 'selecting.png') });
await p.click(row(5)); await p.waitForTimeout(150);
ok((await sel()).length === 2, 'and removes');
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
ok((await sel()).length === 0 && !(await mode()) && await visible(p, 'home'), 'Escape ends the mode, not the place');
await p.click(row(1)); await p.click(row(3), { modifiers: ['Shift'] }); await p.waitForTimeout(150);
ok((await sel()).length === 3, 'Shift+click selects a range', await sel());
await p.keyboard.press('Escape');
await p.focus(row(1)); await p.keyboard.press('ArrowDown'); await p.keyboard.press(' '); await p.waitForTimeout(150);
ok(JSON.stringify(await sel()) === '["Sparkline"]', '↓ moves, Space selects', await sel());
await p.keyboard.press('Escape');
// Letters jump (#134): the next row whose name starts with them; the same letter again moves on; typed together they
// are a prefix. Focus moves, the selection stays.
{
  await p.focus(row(1)); await p.pass(1100);
  const at = () => p.evaluate(() => document.activeElement.dataset.name);
  await p.keyboard.press('s'); const s1 = await at(); await p.keyboard.press('s'); const s2 = await at();
  await p.pass(1100); await p.keyboard.press('p'); await p.keyboard.press('a'); await p.keyboard.press('n'); const pan = await at();
  const stop = await p.evaluate(() => [...document.querySelectorAll('#comp-body tr')].filter((r) => r.tabIndex === 0).map((r) => r.dataset.name).join());
  ok(s1 === 'Sparkline' && s2 === 'Sheet' && pan === 'Panorama' && stop === 'Panorama' && JSON.stringify(await sel()) === '["Sparkline"]', 'letters jump in a table: s, s again, then "pan"; the tab stop follows, the selection stays', `${s1} ${s2} ${pan} / ${stop} / ${await sel()}`);
}
await p.click('#comp-table thead th:nth-child(2) .rk-sort'); await p.waitForTimeout(500);
ok((await p.evaluate(() => document.querySelector('#comp-body tr').dataset.name)) === 'Accent surface', 'sort by component');
await p.click('#comp-status'); await p.waitForTimeout(200); await p.click('#comp-status-menu [data-v=warning]'); await p.waitForTimeout(200);
ok((await text(p, '#comp-status')) === 'status: waiting' && (await p.evaluate(() => [...document.querySelectorAll('#comp-body tr')].filter((r) => !r.hidden).length)) === 3, 'a filter keeps the waiting components', await text(p, '#comp-status'));
await p.keyboard.press('Escape'); await p.click('#comp-clear'); await p.waitForTimeout(200);
await p.click('#comp-more'); await p.waitForTimeout(200);
const line = () => p.evaluate(() => getComputedStyle(document.querySelector('#comp-region'), '::before').visibility);
// the choice and the look in one step: a slow runner's round trips must not eat the busy delay
const busyAtOnce = await p.evaluate(() => {
  document.querySelector('#comp-menu [data-act=refresh]').click();
  const r = document.querySelector('#comp-region');
  return r.getAttribute('aria-busy') === 'true' && getComputedStyle(r, '::before').visibility === 'hidden';
});
ok(busyAtOnce, 'loading: no line before the delay');
// the line comes once the delay is over, while the 1.2s load still runs: wait for it rather than guess when a busy runner gets there
const lineCame = await p.waitForFunction(() => getComputedStyle(document.querySelector('#comp-region'), '::before').visibility === 'visible', null, { timeout: 15000, polling: 50 }).then(() => true, () => false);
ok(lineCame, 'loading: the line after the delay', await line());
const toastCame = await p.waitForFunction(() => document.querySelector('.rk-toast:not([data-rk-phase]) .rk-toast-msg')?.textContent.trim() === 'Components refreshed.', null, { timeout: 15000, polling: 50 }).then(() => true, () => false);
ok(toastCame, 'refresh ends with a toast', await toast(p));
await p.click('#comp-more'); await p.waitForTimeout(200); await p.click('#comp-menu [data-act=fail]'); await p.waitForTimeout(1900);
ok((await p.getAttribute('#comp-error', 'data-status')) === 'error', 'a failed refresh says so in the region');
await p.click('#comp-retry'); await p.waitForTimeout(1600);
ok(!(await p.$('#comp-error')), 'retry loads again');
const picks = () => p.evaluate(() => [...document.querySelectorAll('#pick-rows [aria-selected="true"]')].map((r) => r.dataset.name));
await p.click('#pick-rows li:nth-child(1)'); await p.waitForTimeout(300);
ok(JSON.stringify(await picks()) === '["Nightly import"]' && (await text(p, '#pick-shown')) === 'Shown: Nightly import.', 'rows: a click selects and shows');
ok(await p.evaluate(() => getComputedStyle(document.querySelector('#pick-rows li:nth-child(1)'), '::before').content !== 'none'), 'rows: a checkmark without a box');
await p.click('#pick-rows li:nth-child(3)', { modifiers: ['Control'] }); await p.waitForTimeout(200);
ok((await picks()).length === 2 && (await text(p, '.rk-ab-count')) === '2 selected' && await mode(), 'rows: Ctrl+click starts the mode');
await p.screenshot({ path: join(shots, 'rows-selected.png') });
await p.click('#sel-copy');
ok(await until(p, async () => /^(Copied 2 names\.|Copying needs clipboard access; 2 selected\.)$/.test(await toast(p))), 'the app bar acts on the selection', await toast(p));
await p.click('#pick-rows li:nth-child(1)'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
ok((await picks()).length === 0 && !(await mode()), 'rows: Escape ends the mode');
});

// Lists, the desktop way: columns, editing, a context menu, archive with undo.
block('desktop-lists', 9, async () => {
const p = await open();
const colW = () => p.evaluate(() => Math.round(document.querySelector('#comp-table thead th:nth-child(2)').getBoundingClientRect().width));
const w1 = await colW();
await p.focus('#comp-table thead th:nth-child(2) .rk-col-handle'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(100);
ok((await colW()) - w1 === 16, 'a column handle sizes its column with the keys', `${w1} → ${await colW()}`);
await p.click('#comp-cols'); await p.waitForTimeout(200); await p.click('#comp-cols-menu [data-col="4"]'); await p.keyboard.press('Escape'); await p.waitForTimeout(150);
ok(await p.evaluate(() => document.querySelector('#comp-table thead th:nth-child(5)').hidden && document.querySelector('#comp-body tr td:nth-child(5)').hidden), 'the columns menu hides a column');
await p.click('#comp-cols'); await p.waitForTimeout(200); await p.click('#comp-cols-menu [data-col="4"]'); await p.keyboard.press('Escape'); await p.waitForTimeout(150);
const tileRow = '#comp-body tr[data-name="Tile"]';
await p.dblclick(`${tileRow} td:nth-child(3)`); await p.waitForTimeout(150);
ok(!!(await p.$(`${tileRow} .rk-cell-input`)), 'a double click edits a cell in place');
await p.fill(`${tileRow} .rk-cell-input`, ''); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
ok((await text(p, `${tileRow} .rk-cell-error`)) === 'A component needs a group.' && !!(await p.$(`${tileRow} .rk-cell-input`)), 'a refusal says why below the cell and keeps it open');
await p.fill(`${tileRow} .rk-cell-input`, 'surfaces'); await p.keyboard.press('Enter');
ok(await until(p, async () => (await text(p, `${tileRow} td:nth-child(3)`)) === 'surfaces' && (await toast(p)).startsWith('Moved Tile to'), 15000), 'Enter keeps the value; the history remembers it', await toast(p));
await p.focus(tileRow); await p.keyboard.press('F2'); await p.waitForTimeout(100); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
ok((await text(p, `${tileRow} td:nth-child(3)`)) === 'surfaces' && await visible(p, 'home'), 'F2 edits, Escape puts the old value back, not the place');
const tagHidden = () => p.evaluate(() => document.querySelector('#comp-body tr[data-name="Tag"]').hidden);
await p.click('#comp-body tr[data-name="Tag"]', { button: 'right' });
const ctxState = () => p.evaluate(() => {
  const at = document.querySelector('#comp-body tr[data-name="Tag"]').getBoundingClientRect(), hit = document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2);
  return `open ${document.querySelector('#comp-ctx').matches(':popover-open')}, selected ${document.querySelector('#comp-body tr[data-name="Tag"]').getAttribute('aria-selected')}, focus ${document.activeElement.dataset.act || document.activeElement.tagName}, under the pointer ${hit ? hit.className || hit.tagName : '-'}, toast ${document.querySelector('.rk-toast:not([data-rk-phase])') ? 'yes' : 'no'}`;
});
ok(await until(p, async () => await isOpen(p, '#comp-ctx') && (await p.getAttribute('#comp-body tr[data-name="Tag"]', 'aria-selected')) === 'true' && (await p.evaluate(() => document.activeElement.dataset.act)) === 'show'), 'a right click opens the row’s menu, selects the row, focuses the first item', await ctxState());
await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
ok(await until(p, async () => await tagHidden() && (await toast(p)).startsWith('Archived Tag')), 'the menu archives the row', await toast(p));
await p.keyboard.press('Control+z');
ok(await until(p, async () => !(await tagHidden()) && (await toast(p)).startsWith('Undone: archived Tag')), 'Ctrl+Z brings it back', await toast(p));
await p.keyboard.press('Control+Shift+z');
ok(await until(p, tagHidden), 'Ctrl+Shift+Z archives it again');
await p.keyboard.press('Control+z'); await until(p, async () => !(await tagHidden()));
await p.focus('#comp-body tr[data-name="Rows"]'); await p.keyboard.press('Shift+F10');
ok(await until(p, () => isOpen(p, '#comp-ctx')), 'Shift+F10 opens the menu from the keyboard');
await p.keyboard.press('Escape');
ok(await until(p, async () => !(await isOpen(p, '#comp-ctx')) && (await focused(p)) === 'Rows') && await visible(p, 'home'), 'Escape closes it and focus returns to the row', await focused(p));
await p.focus('#comp-body tr[data-name="Rows"]'); await p.keyboard.press('Shift+F10'); await until(p, () => isOpen(p, '#comp-ctx'));
await p.evaluate(() => document.querySelector('#nav').dispatchEvent(new Event('scroll')));
ok(await isOpen(p, '#comp-ctx'), 'a scroll elsewhere leaves the menu open');
await p.evaluate(() => { document.querySelector('#comp-table').style.transform = 'translateY(40px)'; document.querySelector('#nav').dispatchEvent(new Event('scroll')); });
ok(!(await isOpen(p, '#comp-ctx')), 'a scroll that moves its row closes it');
await p.evaluate(() => { document.querySelector('#comp-table').style.transform = ''; });

// Desktop: tooltips, the tree, a sortable list, ten thousand lines.
await go(p, 'desktop');
// Half the delay is timed in the page by a timer set as the pointer arrives: it runs before the tip's own timer however
// late a busy runner is, where a wait from here would be a wall-clock guess.
await p.evaluate(() => {
  const tip = () => document.querySelector('.rk-tip'), half = Rekta.tokens.ms('--rk-duration-tip-delay') / 2;
  const early = (sel) => { window.tEarly = null; document.querySelector(sel).addEventListener('pointerover', () => setTimeout(() => { window.tEarly = tip().matches(':popover-open') && tip().textContent; }, half), { once: true }); };
  window.tEarlyOn = early;
  early('#tree-open');
});
await p.hover('#tree-open');
const tipText = () => p.evaluate(() => document.querySelector('.rk-tip').matches(':popover-open') && document.querySelector('.rk-tip').textContent);
await until(p, async () => (await p.evaluate(() => window.tEarly)) !== null && (await tipText()) !== false, 5000);
ok((await p.evaluate(() => window.tEarly)) === false, 'no tooltip before the pointer rests');
ok((await tipText()) === 'open every folder *', 'a tooltip after a rest, with its key', String(await tipText()));
await p.evaluate(() => window.tEarlyOn('#tree-close'));
await p.hover('#tree-close');
await until(p, async () => (await p.evaluate(() => window.tEarly)) !== null, 5000);
ok((await p.evaluate(() => window.tEarly)) === 'close every folder', 'the next tooltip comes at once');
await p.keyboard.press('Escape');
ok(await until(p, async () => (await tipText()) === false) && await visible(p, 'home'), 'Escape hides the tooltip, nothing more');
// A key combination is written one way: Ctrl, Alt, Shift, Meta, then the key, joined by "+"; Meta outside Apple is the
// catalogue's keyMeta, "Super" here on Linux (#141).
await p.evaluate(() => {
  const box = document.createElement('p'); box.id = 'keys-fixture'; box.style.cssText = 'position:fixed;left:200px;top:200px;z-index:9999;display:flex;gap:40px';
  box.innerHTML = '<button class="rk-btn" type="button" data-rk-tip="redo" aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z">a</button>'
    + '<button class="rk-btn" type="button" data-rk-tip="launcher" aria-keyshortcuts="Meta+Shift+Z">b</button>'
    + '<button class="rk-btn" type="button" data-rk-tip="find" aria-keyshortcuts="Shift+Alt+Control+f">c</button>';
  document.querySelector('.rk').append(box);
});
const keyOf = async (n) => { await p.hover(`#keys-fixture > :nth-child(${n})`); await until(p, async () => (await tipText()) !== false, 5000); const k = await text(p, '.rk-tip .rk-key'); await p.mouse.move(5, 5); await until(p, async () => (await tipText()) === false); return k; };
const written = { both: await keyOf(1), meta: await keyOf(2), order: await keyOf(3) };
await p.evaluate(() => Rekta.setStrings({ keyMeta: (os) => (os === 'windows' ? 'Win' : 'Meta') }));
written.word = await keyOf(2);
await p.evaluate(() => { Rekta.setStrings(null); document.querySelector('#keys-fixture').remove(); });
ok(written.both === 'Ctrl+Shift+Z' && written.order === 'Ctrl+Alt+Shift+F', 'a key combination: modifiers in order, joined by +', JSON.stringify(written));
ok(written.meta === 'Shift+Super+Z' && written.word === 'Shift+Meta+Z', 'the Meta key outside Apple is the catalogue\'s keyMeta', JSON.stringify(written));
});

// A disabled app-bar control (#126): glyph and word in disabled, no tint, still focusable; its reason is its tooltip,
// linked with aria-describedby, after a rest and at once on keyboard focus; in "more" the item names it.
block('app-bar-disabled', 3, async () => {
const p = await open();
{
  const icon = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/></svg>';
  const d = await p.evaluate((icon) => {
    const el = document.createElement('div'); el.className = 'rk-appbar'; el.id = 't-bar'; el.style.cssText = 'width:700px;left:0;right:auto;bottom:120px';
    el.innerHTML = `<span class="rk-ab-status"><i class="rk-pulse"></i><span class="rk-ab-k">live</span></span><button class="rk-ab" id="t-first" type="button">${icon}<span>first</span></button>`
      + `<button class="rk-ab" id="t-print" type="button" data-rk-tip="print it">${icon}<span>print</span></button><button class="rk-ab rk-ab-more" type="button" hidden>${icon}<span>more</span></button>`;
    document.querySelector('.rk').append(el);
    window.tBar = Rekta.appbar(el);
    const b = el.querySelector('#t-print');
    window.tPrinted = 0; b.addEventListener('click', () => { window.tPrinted += 1; });
    Rekta.disable(b, 'needs a printer');
    const probe = document.createElement('i'); probe.style.color = 'var(--rk-disabled)'; el.append(probe);
    const grey = getComputedStyle(probe).color; probe.remove();
    const why = document.getElementById(b.getAttribute('aria-describedby'));
    return { grey: getComputedStyle(b).color === grey && getComputedStyle(b.querySelector('svg')).stroke === grey, tip: b.dataset.rkTip, why: why && why.hidden ? why.textContent : '(none)', focusable: b.tabIndex === 0 && !b.disabled, hint: !!el.querySelector('.rk-hint') };
  }, icon);
  ok(d.grey && d.focusable && d.tip === 'needs a printer' && d.why === 'needs a printer' && !d.hint, 'disable() in the app bar: disabled colour, focusable, the reason in its tooltip and a hidden description, no hint beside it', JSON.stringify(d));
  // The tip comes after a rest: wait until it is open (a busy runner gets there later), then look once.
  await p.hover('#t-print'); await until(p, () => p.evaluate(() => document.querySelector('.rk-tip')?.matches(':popover-open')), 3000);
  const rest = await p.evaluate(() => ({ tip: document.querySelector('.rk-tip')?.matches(':popover-open') && document.querySelector('.rk-tip').textContent, tint: getComputedStyle(document.querySelector('#t-print')).backgroundColor, said: document.querySelector('#t-print').getAttribute('aria-describedby') }));
  ok(rest.tip === 'needs a printer' && /rgba\(0, 0, 0, 0\)|transparent/.test(rest.tint) && !/rk-tip/.test(rest.said), 'under a resting pointer the reason shows, no hover tint, described once', JSON.stringify(rest));
  await p.click('#t-print', { force: true }); await p.waitForTimeout(100);
  ok((await p.evaluate(() => window.tPrinted)) === 0, 'a click does nothing');
  await p.mouse.move(5, 5); await p.waitForTimeout(100);
  await p.focus('#t-first'); await p.keyboard.press('Tab'); await p.waitForTimeout(100);
  ok((await focused(p)) === 't-print' && (await p.evaluate(() => document.querySelector('.rk-tip')?.matches(':popover-open') && document.querySelector('.rk-tip').textContent)) === 'needs a printer', 'Tab reaches it and its reason shows at once', await focused(p));
  await p.keyboard.press('Escape');
  const more = await p.evaluate(async () => {
    const el = document.querySelector('#t-bar'); el.style.width = '150px'; window.tBar.layout();
    const item = [...el.querySelectorAll('.rk-ab-menu .rk-menu-item')].find((x) => x._rkFor && x._rkFor.id === 't-print');
    return { moved: el.querySelector('#t-print').hasAttribute('data-rk-overflow'), label: item ? item.textContent : '(none)', off: item ? item.getAttribute('aria-disabled') : '' };
  });
  ok(more.moved && more.label === 'print (needs a printer)' && more.off === 'true', 'moved into "more", the reason goes with it: a disabled item that names it', JSON.stringify(more));
  const back = await p.evaluate(() => { const b = document.querySelector('#t-print'); Rekta.disable(b, null); return { tip: b.dataset.rkTip, off: b.getAttribute('aria-disabled'), desc: b.getAttribute('aria-describedby'), why: !!document.querySelector('#t-bar .rk-why') }; });
  ok(back.tip === 'print it' && back.off === null && back.desc === null && !back.why, 'enabled again: its own tooltip comes back', JSON.stringify(back));
  await p.evaluate(() => { window.tBar.destroy(); document.querySelector('#t-bar').remove(); });
}
// In a compact bar a place's own colours are for one that can act: a disabled place, current or not, keeps the disabled
// colour (#137, reported by jay23606).
{
  const places = await p.evaluate(() => {
    const bar = document.createElement('div'); bar.className = 'rk-appbar'; bar.style.cssText = 'width:400px;left:0;right:auto;bottom:200px';
    bar.innerHTML = '<nav class="rk-ab-places"><a class="rk-ab" href="#" aria-current="page" aria-disabled="true"><span>here</span></a>'
      + '<a class="rk-ab" href="#" aria-disabled="true"><span>off</span></a><a class="rk-ab" href="#"><span>on</span></a><a class="rk-ab" href="#" aria-current="page"><span>now</span></a></nav>';
    document.querySelector('.rk').append(bar);
    const probe = (v) => { const i = document.createElement('i'); i.style.color = `var(${v})`; bar.append(i); const c = getComputedStyle(i).color; i.remove(); return c; };
    const [cur, off, on, now] = [...bar.querySelectorAll('.rk-ab')].map((a) => getComputedStyle(a).color);
    const r = { cur, off, on, now, disabled: probe('--rk-disabled'), high: probe('--rk-text-quiet'), ink: probe('--rk-text-primary') };
    bar.remove();
    return r;
  });
  ok(places.cur === places.disabled && places.off === places.disabled && places.on === places.high && places.now === places.ink, 'a disabled place in a compact bar keeps the disabled colour, current or not', JSON.stringify(places));
}
});

// Shell patterns (#120 #121 #128 #133 #142): an app bar with a centred control, a short indicator, a count that peeks,
// giving way to full screen; a notification from another program; a menu's second level and icons; a called place;
// the display step.
block('app-bar-patterns', 43, async () => {
const p = await open();
const mode = () => p.evaluate(() => document.querySelector('#bar').hasAttribute('data-rk-selecting'));
{
  const icon = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/></svg>';
  const two = await p.evaluate(async (icon) => {
    const wait = (t) => new Promise((r) => setTimeout(r, t));
    const el = document.createElement('div'); el.className = 'rk-appbar'; el.id = 't-two'; el.style.cssText = 'width:900px;left:0;right:auto;bottom:200px';
    el.innerHTML = `<span class="rk-ab-status"><i class="rk-pulse"></i><span class="rk-ab-k">live</span></span><span class="rk-ab-mid" id="t2-mid">a mode that says a little more</span>`
      + `<button class="rk-ab" id="t2-a" type="button">${icon}<span>alpha</span></button><button class="rk-ab" id="t2-b" type="button" data-rk-priority="2">${icon}<span>beta</span></button>`
      + `<button class="rk-ab" id="t2-clock" type="button" data-rk-align="center"><span>12:45<br>1 November</span></button>`
      + `<button class="rk-ab" id="t2-c" type="button">${icon}<span>gamma</span></button><button class="rk-ab" id="t2-d" type="button" data-rk-priority="3"><span data-rk-peek>3</span><span>notifications</span></button>`
      + `<button class="rk-ab rk-ab-more" type="button" hidden>${icon}<span>more</span></button>`;
    document.querySelector('.rk').append(el);
    const bar = Rekta.appbar(el); await wait(100);
    const centre = (id) => { const r = el.querySelector(id).getBoundingClientRect(); return r.left + r.width / 2; };
    const b = el.getBoundingClientRect(), c = el.querySelector('#t2-clock').getBoundingClientRect();
    const r = { wide: Math.abs(centre('#t2-clock') - (b.left + b.width / 2)), moved: el.querySelectorAll('[data-rk-overflow]').length, mid: el.querySelector('#t2-mid').getBoundingClientRect().right <= c.left + 0.5 };
    el.style.width = '470px'; bar.layout(); await wait(50);
    const c2 = el.querySelector('#t2-clock').getBoundingClientRect(), b2 = el.getBoundingClientRect();
    const lead = [...el.querySelectorAll('#t2-a, #t2-b, .rk-ab-status')].filter((x) => x.getClientRects().length).every((x) => x.getBoundingClientRect().right <= c2.left + 0.5);
    const trail = [...el.querySelectorAll('#t2-c, #t2-d, .rk-ab-more')].filter((x) => x.getClientRects().length).every((x) => x.getBoundingClientRect().left >= c2.right - 0.5);
    r.narrow = { centre: Math.abs(c2.left + c2.width / 2 - (b2.left + b2.width / 2)), lead, trail, full: el.getAttribute('data-rk-full'), clock: el.querySelector('#t2-clock').hasAttribute('data-rk-overflow'),
      more: !el.querySelector('.rk-ab-more').hidden, lastIsMore: [...el.children].filter((x) => x.getClientRects().length && !x.matches('.rk-ab-menu')).pop().matches('.rk-ab-more'),
      midShown: getComputedStyle(el.querySelector('#t2-mid')).display !== 'none', midBefore: el.querySelector('#t2-mid').getBoundingClientRect().right <= c2.left + 0.5 };
    // A count peeks; an indicator stands in place of the clock and goes again; the bar gives way to full screen.
    const d = el.querySelector('#t2-d'); d.removeAttribute('data-rk-overflow');
    const peek = Rekta.tileUpdate(d, () => { d.querySelector('[data-rk-peek]').textContent = '4'; });
    r.peeks = d.querySelector('[data-rk-peek]').getAnimations().length > 0 || !!d.querySelector('[aria-hidden="true"][data-rk-peek]'); await peek;
    const meter = document.createElement('span'); meter.className = 'rk-meter'; meter.style.setProperty('--rk-v', 0.4);
    const clock = el.querySelector('#t2-clock');
    Rekta.indicate(clock, meter);
    r.news = clock.getAnimations({ subtree: true }).length > 0; await wait(430);      /* its own time ends 1.5s after the call, in the same clock: a late wait still ends before it */
    r.stands = clock.hasAttribute('data-rk-indicating') && clock.contains(meter) && clock.querySelector(':scope > span').hidden && meter.getBoundingClientRect().width > 100;
    await wait(Rekta.tokens.ms('--rk-duration-level') + 700);
    r.back = !clock.hasAttribute('data-rk-indicating') && !clock.contains(meter) && !clock.querySelector(':scope > span').hidden;
    // Read once its glide out has ended (getAnimations() includes the transitions), not after a fixed wait.
    el.setAttribute('data-rk-away', ''); await Promise.all(el.getAnimations().map((x) => x.finished.catch(() => {}))); await wait(50);
    r.away = el.getBoundingClientRect().top >= b2.bottom - 1 && getComputedStyle(el).visibility === 'hidden';
    bar.destroy(); el.remove();
    return r;
  }, icon);
  ok(two.wide < 1 && two.moved === 0 && two.mid, 'a centred control stands at the bar\'s centre; the middle line ends before it', JSON.stringify(two));
  ok(two.narrow.centre < 1 && two.narrow.lead && two.narrow.trail && !two.narrow.clock, 'narrower: each side keeps to its half, the centred control stays', JSON.stringify(two.narrow));
  ok(two.narrow.more && two.narrow.lastIsMore && /start|end/.test(two.narrow.full || ''), 'a side that does not fit gives its own controls away; more ends the trailing side', JSON.stringify(two.narrow));
  ok(two.narrow.full === 'end' ? two.narrow.midShown && two.narrow.midBefore : !two.narrow.midShown, 'the middle line goes only when the leading side is full, and cuts before the centred control', JSON.stringify(two.narrow));
  ok(two.peeks, 'a count in a control (data-rk-peek) peeks');
  ok(two.news && two.stands && two.back, 'indicate(): the indicator peeks in, stands in place, and goes again after timing.level', JSON.stringify(two));
  ok(two.away, 'data-rk-away: the bar glides out over its edge and takes no focus');

  // A notification from another program: from the edge, title over two lines at most, a picture, a pressable text.
  const note = await p.evaluate(async () => {
    const wait = (t) => new Promise((r) => setTimeout(r, t));
    const region = document.createElement('div'); region.className = 'rk-toasts'; region.setAttribute('role', 'status'); region.id = 't-toasts';
    document.querySelector('.rk').append(region);
    const t = Rekta.toaster(region); let opened = 0, ended = '';
    const pic = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="#c33"/></svg>');
    const long = 'Are we still on for three? I booked the room by the window, and the projector is there too. Bring the drafts and the numbers from last week, please.';
    const n = t.show(long, { edge: true, title: 'Ana Ruiz', picture: pic, open: () => { opened += 1; }, onEnd: (why) => { ended = why; } });
    await wait(20);
    const el = n.el, msg = el.querySelector('.rk-toast-msg'), text = el.querySelector('.rk-toast-text'), img = el.querySelector('.rk-toast-pic img');
    const anim = el.getAnimations()[0], kf = anim && anim.effect.getKeyframes();
    const r = { from: el.dataset.rkFrom, button: msg.tagName, opacity: kf ? kf.every((k) => k.opacity === undefined) : false, edge: kf ? kf[0].transform : '',
      title: getComputedStyle(el.querySelector('.rk-toast-title')).fontWeight, lines: Math.round(text.getBoundingClientRect().height / parseFloat(getComputedStyle(text).lineHeight)), whole: msg.textContent.includes('last week'),
      pic: img ? [img.getBoundingClientRect().width, img.getBoundingClientRect().height, getComputedStyle(img).objectFit] : null };
    await Promise.all(el.getAnimations().map((a) => a.finished.catch(() => {})));
    r.inPlace = Math.abs(el.getBoundingClientRect().top - region.getBoundingClientRect().top) < 1;
    msg.click(); await wait(10);
    r.opened = opened === 1 && ended === 'opened' && el.dataset.rkPhase === 'leaving';
    const anim2 = el.getAnimations()[0]; r.out = anim2 ? anim2.animationName : '';
    await wait(300);
    const plain = t.show('A plain one.'); r.plain = plain.el.querySelector('.rk-toast-msg').tagName === 'P' && !plain.el.hasAttribute('data-rk-from');
    const quiet = t.show('No default action', { edge: true, icon: 'bell', onEnd: (why) => { ended = why; } }); await wait(300);
    r.icon = !!quiet.el.querySelector('.rk-toast-pic svg.rk-icon'); quiet.el.querySelector('.rk-toast-msg').click(); await wait(10);
    r.closes = ended === 'dismissed';
    t.destroy(); await wait(300); region.remove();
    return r;
  });
  ok(note.from === 'edge' && note.opacity && /translateY\(calc\(-100%/.test(note.edge) && note.inPlace, 'a notification enters whole from the edge, without a fade, to where toasts stand', JSON.stringify(note));
  ok(note.title === '600' && note.lines === 2 && note.whole, 'its title is semibold, its text cut after two lines and still all there', JSON.stringify(note));
  ok(note.pic && Math.abs(note.pic[0] - 20) < 0.01 && Math.abs(note.pic[1] - 20) < 0.01 && note.pic[2] === 'cover' && note.icon, 'the sender\'s icon or its own picture in the 20px field, cropped square', JSON.stringify(note));
  ok(note.button === 'BUTTON' && note.opened && note.out === 'rk-toast-edge-out' && note.closes && note.plain, 'pressing the text runs the default action (opened), else closes; it leaves the way it came; a plain toast is unchanged', JSON.stringify(note));

  // A picture icon counts for the shared edge like Rekta's icon, and so does the square of a choice.
  const edges = await p.evaluate(async () => {
    const pic = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"/>');
    const word = (b) => { const r = document.createRange(); r.selectNodeContents(b.lastChild); return Math.round(r.getBoundingClientRect().left); };
    const run = (items) => {
      const m = document.createElement('div'); m.className = 'rk-menu-level'; m.setAttribute('role', 'menu'); m.style.cssText = 'position:fixed;left:0;top:0;width:300px';
      m.innerHTML = items.map(([role, picture, text]) => `<button class="rk-menu-item" role="${role}" aria-checked="false">${picture ? `<img class="rk-picture" src="${pic}" alt="">` : ''}${text}</button>`).join('');
      document.querySelector('.rk').append(m); const out = [...m.children].map(word); m.remove(); return out.join();
    };
    return {
      pictureAmongPlain: run([['menuitem', true, 'one'], ['menuitem', false, 'two']]),
      squareWithoutIcon: run([['menuitem', true, 'one'], ['menuitemcheckbox', false, 'two'], ['menuitem', false, 'three']]),
      squareWithIcon: run([['menuitemcheckbox', true, 'one'], ['menuitemcheckbox', false, 'two'], ['menuitem', true, 'three'], ['menuitem', false, 'four']]),
    };
  });
  ok(Object.values(edges).every((e) => new Set(e.split(",")).size === 1), 'a picture icon and a choice\'s square keep every row\'s words at one edge', JSON.stringify(edges));

  // A menu's second level in place; an icon per item.
  await p.evaluate((icon) => {
    const wrap = document.createElement('div'); wrap.id = 't-menu'; wrap.style.cssText = 'position:fixed;left:40px;top:120px';
    wrap.innerHTML = `<button class="rk-btn" id="t-menu-btn" type="button">tray</button><div id="t-tray"><button class="rk-menu-item" role="menuitem" id="t-m-net" aria-haspopup="menu" aria-controls="t-lvl">${icon.replace('<svg', '<svg class="rk-icon"')}network</button>`
      + `<button class="rk-menu-item" role="menuitem" id="t-m-sound">sound</button><div class="rk-menu-level" id="t-lvl" role="menu" aria-label="network" hidden>`
      + '<button class="rk-menu-item" role="menuitemradio" aria-checked="true" id="t-m-home">Home</button><button class="rk-menu-item" role="menuitemradio" aria-checked="false" id="t-m-office">Office 5G</button></div></div>';
    document.querySelector('.rk').append(wrap);
    window.tMenuChosen = ''; window.tMenu = Rekta.menu(wrap.querySelector('#t-menu-btn'), wrap.querySelector('#t-tray'), { onSelect: (i) => { window.tMenuChosen = i.id; } });
  }, icon);
  await p.focus('#t-menu-btn'); await p.keyboard.press('Enter'); await p.waitForTimeout(250);
  const lv0 = await p.evaluate(() => {
    const m = document.querySelector('#t-tray'), net = m.querySelector('#t-m-net'), snd = m.querySelector('#t-m-sound'), words = (b) => { const t = document.createRange(); t.selectNodeContents(b.lastChild); return t.getBoundingClientRect().left; };
    return { focus: document.activeElement.id, chevron: getComputedStyle(net, '::after').content !== 'none', aligned: Math.abs(words(net) - words(snd)) < 1, w: m.getBoundingClientRect().width, l: m.getBoundingClientRect().left, t: m.getBoundingClientRect().top };
  });
  // What steps, noted as the key has been answered: a step is over before a busy machine looks.
  const steps = (id) => p.evaluate((id) => { window.addEventListener('keydown', () => { window.stepped = document.querySelector(id).getAnimations().map((a) => `${a.effect.getKeyframes()[0].transform} ${a.effect.getTiming().duration}`).join(); }, { once: true }); }, id);
  await steps('#t-lvl'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(100);
  const lv1 = await p.evaluate(() => {
    const m = document.querySelector('#t-tray'), back = m.querySelector('.rk-menu-back'), shown = (id) => m.querySelector(id).getClientRects().length > 0;
    return { focus: document.activeElement.id, back: back ? [back.textContent, back.getAttribute('aria-label'), shown('.rk-menu-back')] : null, list: shown('#t-m-net') || shown('#t-m-sound'), expanded: m.querySelector('#t-m-net').getAttribute('aria-expanded'),
      w: m.getBoundingClientRect().width, l: m.getBoundingClientRect().left, t: m.getBoundingClientRect().top, own: m.getAnimations().filter((a) => a.playState === 'running').length, step: window.stepped, bar: m.scrollWidth > m.clientWidth && getComputedStyle(m).overflowX !== 'hidden' };
  });
  ok(lv0.focus === 't-m-net' && lv0.chevron && lv0.aligned, 'an item with a level ends in a chevron; once one item has an icon, every row\'s words start at one edge', JSON.stringify(lv0));
  ok(lv1.focus === 't-m-home' && lv1.back && lv1.back[0] === 'network' && lv1.back[1] === 'back: network' && lv1.back[2] && !lv1.list && lv1.expanded === 'true', '→ opens the level in place, under a back row with its name', JSON.stringify(lv1));
  ok(Math.abs(lv1.w - lv0.w) < 1 && Math.abs(lv1.l - lv0.l) < 1 && Math.abs(lv1.t - lv0.t) < 1 && lv1.own === 0 && lv1.step === 'translateX(24px) 300' && !lv1.bar, 'the surface keeps its width and place; the level steps in sideways in it', JSON.stringify([lv0, lv1]));
  await steps('#t-m-net'); await p.keyboard.press('Escape'); await p.waitForTimeout(50);
  const lv2 = await p.evaluate(() => ({ back: window.stepped, focus: document.activeElement.id, open: document.querySelector('#t-tray').matches(':popover-open'), level: document.querySelector('#t-lvl').hidden }));
  ok(lv2.focus === 't-m-net' && lv2.open && lv2.level && lv2.back.includes('translateX(-24px) '), 'Escape goes back one level, to the item that opened it, the list stepping back in', JSON.stringify(lv2));
  await p.keyboard.press('Enter'); await p.waitForTimeout(50); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(50);
  const lv3 = await p.evaluate(() => ({ chosen: window.tMenuChosen, open: document.querySelector('#t-tray').matches(':popover-open'), level: document.querySelector('#t-lvl').hidden, focus: document.activeElement.id }));
  ok(lv3.chosen === 't-m-office' && !lv3.open && lv3.level && lv3.focus === 't-menu-btn', 'a choice in the level closes every level, focus back to the control', JSON.stringify(lv3));
  await p.evaluate(() => { window.tMenu.destroy(); document.querySelector('#t-menu').remove(); });

  // The display step is twice nav, light, tabular.
  const display = await p.evaluate(() => {
    const d = document.createElement('p'); d.className = 'rk-display'; d.textContent = '12:45'; document.querySelector('.rk-place:not([hidden])').append(d);
    const s = getComputedStyle(d), r = { size: parseFloat(s.fontSize), weight: s.fontWeight, nums: s.fontVariantNumeric, nav: 2 * Rekta.tokens.px('--rk-font-size-nav') };
    d.remove();
    return r;
  });
  await calledPlace(p);
  await calledWaves(p);
  await calledRound(p);
  await goingPlaces(p);
  await noSidewaysScroll(p);
  await widePartScrolls(p);
  await titlesOfTheirOwn(p);
  ok(Math.abs(display.size - display.nav) < 1 && display.weight === '300' && display.nums === 'tabular-nums', '.rk-display: twice nav, light, tabular figures', JSON.stringify(display));
  // A month to look at (#127): day-cell squares, seven wide, today framed 2px inside its cell.
  const month = await p.evaluate(() => {
    const t = document.createElement('table'); t.className = 'rk-month';
    t.innerHTML = '<caption>October 2026</caption><thead><tr>' + ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => `<th scope="col">${d}</th>`).join('') + '</tr></thead>'
      + '<tbody><tr><td></td><td></td><td></td><td>1</td><td>2</td><td>3</td><td aria-current="date">4</td></tr></tbody>';
    document.querySelector('.rk-place:not([hidden])').append(t);
    const cell = t.querySelector('td').getBoundingClientRect(), today = getComputedStyle(t.querySelector('[aria-current]'));
    const r = { cell: [cell.width, cell.height], width: t.getBoundingClientRect().width, unit: Rekta.tokens.px('--rk-day-cell'), frame: [today.outlineWidth, today.outlineOffset, today.outlineStyle] };
    t.remove();
    return r;
  });
  // A preview tile (#123): two units wide, the app's picture fills the top, the title one line and cut at the foot.
  const prev = await p.evaluate(() => {
    const g = document.createElement('div'); g.className = 'rk-tiles'; g.style.cssText = 'width:800px';
    const pic = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#36c"/></svg>');
    g.innerHTML = `<button class="rk-tile rk-tile--preview" type="button"><span class="rk-tile-preview"><img src="${pic}" alt=""></span><span class="rk-tile-foot"><svg class="rk-icon" aria-hidden="true"><use href="#rk-i-file"/></svg><span>A very long title of an open document that does not fit on one line at all.odt</span></span></button>`;
    document.querySelector('.rk-place:not([hidden])').append(g);
    const t = g.firstChild, tr = t.getBoundingClientRect(), pr = t.querySelector('.rk-tile-preview').getBoundingClientRect(), title = t.querySelector('.rk-tile-foot > span');
    const unit = Rekta.tokens.px('--rk-tile-unit'), gap = Rekta.tokens.px('--rk-space-s');
    const r = { w: tr.width, want: 2 * unit + gap, top: pr.top - tr.top, fills: Math.abs(pr.width - tr.width) < 1 && pr.height > tr.height / 2, cut: title.scrollWidth > title.clientWidth && getComputedStyle(title).textOverflow === 'ellipsis' && title.getBoundingClientRect().height < 30 };
    g.remove();
    return r;
  });
  ok(Math.abs(prev.w - prev.want) < 1 && prev.top < 1 && prev.fills && prev.cut, 'a preview tile: two units wide, the preview fills its top, the title one line and cut', JSON.stringify(prev));
  // The session's actions (#132): a sheet across the full width at the top, on surface, in the banner's geometry.
  const sess = await p.evaluate(async () => {
    const d = document.createElement('dialog'); d.className = 'rk-sheet rk-session'; d.setAttribute('aria-labelledby', 't-s-word');
    d.innerHTML = '<form method="dialog"><span class="rk-banner-head"><span class="rk-banner-word" id="t-s-word">session</span></span><p class="rk-actions"><button class="rk-btn rk-btn--primary" value="lock">lock</button><button class="rk-btn rk-btn--quiet" value="off">power off</button></p>'
      + '<button class="rk-btn rk-btn--icon rk-btn--quiet rk-sheet-close" value="cancel" aria-label="close">×</button></form>';
    document.querySelector('.rk').append(d);
    const s = Rekta.sheet(d); d.showModal(); await window.outlast(400);
    const r = d.getBoundingClientRect(), word = d.querySelector('.rk-banner-word').getBoundingClientRect(), acts = d.querySelector('.rk-actions').getBoundingClientRect();
    const probe = document.createElement('i'); probe.style.color = 'var(--rk-surface)'; document.body.append(probe); const surface = getComputedStyle(probe).color; probe.remove();
    const out = { top: r.top, width: Math.abs(r.width - document.documentElement.clientWidth), bg: getComputedStyle(d).backgroundColor === surface, row: acts.left > word.right && Math.abs(acts.top - word.top) < 40, anim: d.getAnimations().map((a) => a.animationName) };
    d.close(); await window.outlast(400); s.destroy(); d.remove();
    return out;
  });
  ok(sess.top < 1 && sess.width < 2 && sess.bg && sess.row && sess.anim.includes('rk-banner-in'), 'the session bar: full width at the top, on surface, the word then the actions, in as the banner comes', JSON.stringify(sess));
  ok(month.unit === 36 && Math.abs(month.cell[0] - 36) < 0.5 && Math.abs(month.cell[1] - 36) < 0.5 && Math.abs(month.width - 7 * 36) < 0.5 && month.frame.join() === '1px,-3px,solid', '.rk-month: day-cell squares, seven wide, today framed inside its cell', JSON.stringify(month));
}
await p.mouse.move(5, 5);
await p.click('#tree > li:nth-child(1) > .rk-tree-row'); await p.waitForTimeout(100);
await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(100);
ok((await p.evaluate(() => document.activeElement.querySelector(':scope > .rk-tree-row').textContent.trim())) === 'src', '↓ moves through the tree');
await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150);
ok((await p.evaluate(() => document.activeElement.getAttribute('aria-expanded'))) === 'true', '→ opens a folder');
await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
ok((await text(p, '#file-name')) === 'rekta.css' && (await text(p, '#file-path')) === 'src / css', '→ goes in, Enter shows the file', `${await text(p, '#file-path')} ${await text(p, '#file-name')}`);
await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(150);
ok((await p.evaluate(() => document.activeElement.getAttribute('aria-expanded'))) === 'false', '← goes up, then closes');
await p.pass(1100); await p.keyboard.press('s'); await p.keyboard.press('i'); await p.waitForTimeout(100);
ok((await p.evaluate(() => document.activeElement.querySelector(':scope > .rk-tree-row').textContent.trim())) === 'site', 'letters typed together jump in the tree: "si" finds site');
await p.click('#tree > li:nth-child(1) li > .rk-tree-row', { button: 'right' }); await p.waitForTimeout(200);
ok(await isOpen(p, '#tree-menu') && (await text(p, '#file-name')) === 'rekta.tokens.json', 'a right click on a file selects it and opens its menu');
await p.keyboard.press('Escape'); await p.waitForTimeout(150);
const order = () => p.evaluate(() => [...document.querySelectorAll('#steps b')].map((b) => b.textContent));
await p.focus('#steps li:nth-child(1) .rk-grip'); await p.keyboard.press(' '); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press(' '); await p.waitForTimeout(400);
ok((await order())[2] === 'write the release notes' && (await p.evaluate(() => document.activeElement.classList.contains('rk-grip'))), 'Space picks up, ↓ moves, Space puts down; focus stays on the grip');
const g = await p.$('#steps li:nth-child(5) .rk-grip');
await g.scrollIntoViewIfNeeded(); await p.waitForTimeout(100);   /* the section's space may put the last step below its edge */
const gb = await g.boundingBox(), topBox = await (await p.$('#steps li:nth-child(1)')).boundingBox();
await p.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await p.mouse.down();
await p.mouse.move(gb.x + gb.width / 2, gb.y - 20, { steps: 4 }); await p.mouse.move(gb.x + gb.width / 2, topBox.y + 4, { steps: 8 }); await p.waitForTimeout(150);
ok(await p.evaluate(() => document.querySelector('#steps [data-rk-dragging]') !== null), 'a dragged item lifts');
await p.mouse.up();
ok(await until(p, async () => (await order())[0] === 'publish the tokens' && (await toast(p)).startsWith('Moved “publish the tokens” to step 1'), 15000), 'dropped at the top', JSON.stringify(await order()));
await p.keyboard.press('Control+z'); await p.waitForTimeout(400);
ok((await order())[4] === 'publish the tokens', 'and undone');
ok((await p.evaluate(() => document.querySelectorAll('#log .rk-virtual-row').length)) < 40 && (await text(p, '#log-facts')).startsWith('10,000 of 10,000'), 'ten thousand lines, only a few in the page');
await p.click('#log .rk-virtual-row:nth-child(3)'); await p.waitForTimeout(150);
ok((await text(p, '#log-shown')).startsWith('Line 3 · 00:00:14'), 'a click on a line selects and shows it', await text(p, '#log-shown'));
await p.keyboard.press('End'); await p.waitForTimeout(300);
ok((await p.evaluate(() => document.querySelector('#log [data-rk-active]') && document.querySelector('#log [data-rk-active]').getAttribute('aria-posinset'))) === '10000', 'End reaches line 10 000; it exists once it is in view');
const logAt = () => p.evaluate(() => { const r = document.querySelector('#log [data-rk-active]'); return r ? `${r.getAttribute('aria-posinset')} ${r.querySelector('.rk-tag').dataset.status}` : '(none)'; });
await p.pass(1100); await p.keyboard.press('f'); await p.waitForTimeout(150); const f1 = await logAt();
await p.keyboard.press('f'); await p.waitForTimeout(150); const f2 = await logAt();
ok(/ error$/.test(f1) && / error$/.test(f2) && +f2.split(' ')[0] > +f1.split(' ')[0], 'letters jump in the long list: f to the first failed line, f again to the next', `${f1} / ${f2}`);
await p.click('.rk-filters input[value=error]', { force: true }); await p.waitForTimeout(200);
ok(/^\d+ of 10,000/.test(await text(p, '#log-facts')) && (await p.evaluate(() => [...document.querySelectorAll('#log .rk-tag')].every((t) => t.dataset.status === 'error'))), 'segments filter the long list', await text(p, '#log-facts'));
await p.click('#log .rk-virtual-row:nth-child(1)'); await p.click('#log .rk-virtual-row:nth-child(4)', { modifiers: ['Control'] }); await p.waitForTimeout(150);
ok((await text(p, '.rk-ab-count')) === '2 selected' && await mode(), 'selection by a press in the long list');
await p.keyboard.press('Escape'); await p.waitForTimeout(150);
ok(!(await mode()), 'Escape ends it');
});

// Live and undo: fresh, held, stale, offline; the history.
block('live-and-undo', 14, async () => {
const p = await open();
// Something done, for the history to list.
await go(p, 'lists'); await p.dblclick('#comp-body tr[data-name="Tile"] td:nth-child(3)');
await p.fill('#comp-body tr[data-name="Tile"] .rk-cell-input', 'surfaces'); await p.keyboard.press('Enter'); await until(p, async () => (await toast(p)).startsWith('Moved Tile to'), 15000);
await go(p, 'live-undo');
ok((await p.getAttribute('#live-region', 'data-rk-live')) === 'fresh' && (await text(p, '#live-region .rk-age')).startsWith('updated'), 'a live region says how fresh it is');
await p.hover('#lv-rps'); await until(p, async () => /updates? waiting/.test(await text(p, '.rk-live-more')), 10000);
ok((await p.evaluate(() => document.querySelector('#live-region').hasAttribute('data-rk-held'))) && /updates? waiting/.test(await text(p, '.rk-live-more')), 'pointing holds it still; updates wait behind a button', await text(p, '.rk-live-more'));
const heldValue = await text(p, '#lv-rps');
await p.waitForTimeout(1600);
ok((await text(p, '#lv-rps')) === heldValue, 'held values do not change');
await p.mouse.move(5, 5); await until(p, () => p.evaluate(() => !document.querySelector('#live-region').hasAttribute('data-rk-held')));
ok(!(await p.evaluate(() => document.querySelector('#live-region').hasAttribute('data-rk-held'))) && (await p.evaluate(() => document.querySelector('.rk-live-more').hidden)), 'let go, the waiting updates apply');
await p.click('label.rk-toggle:has(#lv-online)'); await until(p, async () => (await p.getAttribute('#live-region', 'data-rk-live')) === 'offline');
ok((await p.getAttribute('#live-region', 'data-rk-live')) === 'offline' && (await text(p, '#live-region .rk-age')).startsWith('offline'), 'offline says so');
await p.click('label.rk-toggle:has(#lv-online)'); await p.click('label.rk-toggle:has(#lv-feed)'); await until(p, async () => (await p.getAttribute('#live-region', 'data-rk-live')) === 'stale', 20000);
ok((await p.getAttribute('#live-region', 'data-rk-live')) === 'stale' && (await text(p, '#live-region .rk-age')).startsWith('stale · no update for'), 'no update for a while: stale, and it says so', await text(p, '#live-region .rk-age'));
await p.click('label.rk-toggle:has(#lv-feed)'); await until(p, async () => (await p.getAttribute('#live-region', 'data-rk-live')) === 'fresh', 5000);
ok((await p.getAttribute('#live-region', 'data-rk-live')) === 'fresh', 'fresh again with the next update');
ok((await p.evaluate(() => [...document.querySelectorAll('#h-list li')].map((l) => l.firstChild.textContent))).includes('Moved Tile to “surfaces”'), 'the history lists what you did');
await p.click('#h-undo'); await until(p, () => p.evaluate(() => !!document.querySelector('#h-list li[data-undone]')));
ok((await p.evaluate(() => !!document.querySelector('#h-list li[data-undone]'))) && (await p.getAttribute('#h-redo', 'aria-disabled')) === 'false', 'undo from the history; redo can act');

// A program at work: its steps as a log, the note says who changed it, its step joins the one history, and Ctrl+Z
// takes back the newest step whoever took it, the toast (as read out) naming the program.
const agent = () => p.evaluate(() => ({
  role: document.querySelector('#ag-log').getAttribute('role'),
  steps: [...document.querySelectorAll('#ag-log > li')].map((l) => `${l.className}|${l.textContent}`),
  state: `${document.querySelector('#ag-state').dataset.status || ''}|${document.querySelector('#ag-state').textContent}`,
  age: document.querySelector('#ag-age').textContent,
  note: document.querySelector('#ag-by').closest('li').textContent,
  newest: [...document.querySelector('#h-list li').children].map((c) => c.textContent).join('|'),
}));
// the program's first step is held back until its task has been looked at and chosen, however long that takes
await p.evaluate(() => { const set = window.setTimeout; window.setTimeout = (f, ms, ...a) => (ms === 900 ? (window.goOn = () => { window.setTimeout = set; f(); }, 0) : set(f, ms, ...a)); });
await p.click('#ag-run');
const task = await p.evaluate(() => { const t = document.querySelector('#bar .rk-ab-run'); return t && `${t.previousElementSibling.className}|${t.textContent}`; });
ok(task === 'rk-ab-status|Writing aid', 'while it works, its task is a running thing in the app bar, after the live state', task);
await p.click('#bar .rk-ab-run');
ok(await until(p, () => p.evaluate(() => document.activeElement.id === 'ag-log')), 'choosing the task opens its steps', await focused(p));
await p.evaluate(() => window.goOn());
ok(await until(p, async () => (await agent()).state === 'success|done', 15000), 'the program finishes its task', (await agent()).state);
ok(!(await p.$('#bar .rk-ab-run')), 'its task leaves the app bar when it ends');
const ran = await agent();
ok(ran.role === 'log' && ran.steps.length === 2 && /^\|\d\d:\d\d · read the note · Meeting with the team$/.test(ran.steps[0])
  && /^\|\d\d:\d\d · changed the title · Team meeting: October figures$/.test(ran.steps[1]), 'its steps are a log, oldest first: time · what it did · on what', ran.steps.join(' / '));
ok(/^finished at \d\d:\d\d$/.test(ran.age), 'the head says when it finished', ran.age);
ok(/^Team meeting: October figureschanged \d\d:\d\d · Writing aid$/.test(ran.note), 'the note says who changed it last, in the words read with it', ran.note);
ok(/^Writing aid changed the title\|\d\d:\d\d:\d\d · Writing aid$/.test(ran.newest), 'the one history names who took the newest step', ran.newest);
ok(await until(p, async () => (await toast(p)).startsWith('Writing aid changed the title,'), 3000), 'the step\'s toast names the program as its subject', await toast(p));
await p.click('#live-title'); await p.keyboard.press('Control+z');
ok(await until(p, async () => (await toast(p)).startsWith('Undone: Writing aid changed the title,')), 'Ctrl+Z takes back the program\'s step, and the toast keeps its name as written', await toast(p));
const undone = await agent();
ok(undone.note === 'Meeting with the teamchanged 13:58 · you' && /^rk-kicker\|undone by you · \d\d:\d\d$/.test(undone.steps[2]), 'undo puts the note back with who changed it before; the log says the person stepped in', `${undone.note} / ${undone.steps[2]}`);
});

// No engine here can be told that it is installed, so the test drops that one condition from the rules in the page's own
// sheets; the pointer stays the device's. The safe area is the engine's own, set through its protocol.
const install = (p) => p.evaluate(() => {
  const mode = '(display-mode: standalone)', rules = [...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r) => r.media && r.media.mediaText.startsWith(mode));
  rules.forEach((r) => { r.media.mediaText = r.media.mediaText.replace(mode, '').replace(' and ', '') || 'all'; });
  return rules.map((r) => r.media.mediaText).join();
});
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, TABLET = { viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true };
const installed = async (opts, top) => {
  const p = await open(opts);
  if (top) await (await p.context().newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top, bottom: 34 } });
  await install(p); await p.waitForTimeout(200);
  return p;
};
const topEdge = (p) => p.evaluate(() => {
  const edge = document.querySelector('.rk > .rk-topedge'), at = document.elementFromPoint(innerWidth / 2, 5), css = getComputedStyle(edge), root = getComputedStyle(document.documentElement);
  return { shown: css.display !== 'none', on: at === edge, height: edge.getBoundingClientRect().height, width: edge.getBoundingClientRect().width === document.documentElement.clientWidth, fill: css.backgroundColor, ground: getComputedStyle(document.body).backgroundColor, padding: parseFloat(getComputedStyle(edge.parentElement).paddingTop), scroll: parseFloat(root.scrollPaddingTop), strip: parseFloat(root.getPropertyValue('--rk-pivot-h')) || 0, told: root.getPropertyValue('--rk-topedge-h') };
});

// Every way a table can stand in an application, by what scrolls it. For each: how far its head stands from the top of
// the box that scrolls it, once scrolled (null: the page scrolls it, or narrow its rows stack), and how many px of the first row it covers at rest.
const TABLE_HEADS = async (attribute = '') => {
  const table = `<table class="rk-table"${attribute}><thead><tr><th>name</th></tr></thead><tbody>${'<tr><td>a row</td></tr>'.repeat(60)}</tbody></table>`;
  const box = 'height:300px;overflow-y:auto', place = (inner) => `<div class="rk-place">${inner}</div>`;
  const layouts = {
    page: place(table), section: place(`<section class="rk-sec">${table}</section>`), facet: place(`<div class="rk-facets"><div data-rk-narrow><div role="tabpanel">${table}</div></div></div>`),
    wrap: place(`<div class="rk-table-wrap">${table}</div>`), 'own box': place(`<div style="${box}">${table}</div>`),
    'application shell': `<div style="${box}">${place(table)}</div>`, 'place that scrolls': `<div class="rk-place" style="${box}">${table}</div>`,
    'split pane': place(`<div class="rk-split" style="height:300px"><div class="rk-split-list">list</div><div class="rk-split-handle"></div><div class="rk-split-detail rk-place">${table}</div></div>`),
    'scroll box': place(`<div data-rk-scroll="box" style="${box}">${table}</div>`),
    'wide facets': `<div class="rk-place" data-rk-wide style="max-height:300px"><div role="tabpanel">${table}</div></div>`,
  };
  const scroller = (e) => { for (let b = e.parentElement; b !== document.body; b = b.parentElement) if (/auto|scroll/.test(getComputedStyle(b).overflowY) && b.scrollHeight > b.clientHeight + 1) return b; return null; };
  const out = {};
  for (const [name, html] of Object.entries(layouts)) {
    const d = document.createElement('div'); d.innerHTML = html; document.querySelector('.rk').append(d);
    const head = d.querySelector('thead th'), row = d.querySelector('tbody tr'), own = getComputedStyle(head).position === 'sticky' ? scroller(head) : null;
    scrollTo({ top: scrollY + d.getBoundingClientRect().top - 200, behavior: 'instant' }); await window.outlast(100);
    const covered = Math.max(0, Math.round(head.getBoundingClientRect().bottom - row.getBoundingClientRect().top) - 1);
    if (own) { own.scrollTop = 200; await window.outlast(100); }
    out[name] = { covered, stuck: own && Math.round(head.getBoundingClientRect().top - own.getBoundingClientRect().top) };
    d.remove();
  }
  scrollTo({ top: 0, behavior: 'instant' });
  return out;
};

block('top-edge', 12, async () => {
  for (const [what, opts] of [['upright light', PHONE], ['upright dark', { ...PHONE, colorScheme: 'dark' }], ['landscape', { ...PHONE, viewport: { width: 844, height: 390 } }]]) {
    const p = await open(opts);
    const tab = await topEdge(p);
    ok(!tab.shown && tab.padding === 0 && tab.told === '0px', `${what}: in a browser tab there is no top edge`, JSON.stringify(tab));
    ok(await install(p) === 'all,(pointer: coarse)', `${what}: the strip is for an installed app, its least height for a phone or tablet`);
    await p.evaluate(() => scrollTo(0, 600)); await p.waitForTimeout(200);
    const app = await topEdge(p);
    ok(app.on && app.width && app.height === 12 && app.padding === 12, `${what}: installed, an element of 12px holds the top edge over scrolled content`, JSON.stringify(app));
    ok(app.fill === app.ground && !/rgba|transparent/.test(app.fill), `${what}: it is opaque, in the ground's colour`, `${app.fill} ${app.ground}`);
    ok(app.scroll === 12 + (what === 'landscape' ? 0 : app.strip), `${what}: focus scrolls clear of it and of the strip`, JSON.stringify(app));
    await p.screenshot({ path: join(shots, `top-edge-${what.replace(' ', '-')}.png`) });
    await p.close();
  }
  const desk = await installed({});
  const none = await topEdge(desk);
  ok(none.height === 0 && !none.on && none.padding === 0 && none.told === '0px', 'installed on a desktop there is no top edge', JSON.stringify(none));
  await desk.close();
  const mouse = await installed({ viewport: TABLET.viewport }, 24);
  await mouse.evaluate(() => scrollTo(0, 600)); await mouse.waitForTimeout(200);
  const held = await topEdge(mouse);
  ok(await mouse.evaluate(() => matchMedia('(pointer: fine)').matches) && held.on && held.height === 24 && held.padding === 24 && held.told === '24px', 'installed with a mouse, a reserved area is held as tall as the system says', JSON.stringify(held));
  await mouse.close();
});

block('top-edge-safe-area', 12, async () => {
  const p = await installed({ ...PHONE, colorScheme: 'dark' }, 59);
  await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; document.documentElement.dataset.ground = 'black'; scrollTo(0, 600); }); await p.waitForTimeout(300);
  const black = await topEdge(p);
  ok(black.on && black.height === 59 && black.padding === 59 && black.told === '59px', 'the top edge is as tall as the area the system reserves, and says so in px', JSON.stringify(black));
  ok(black.fill === 'rgb(0, 0, 0)', 'on the black ground it is black', black.fill);
  await p.screenshot({ path: join(shots, 'top-edge-black.png') });
  const strip = await p.evaluate(() => document.querySelector('#nav').getBoundingClientRect().top);
  ok(strip === 59, 'the section strip sticks below the top edge', strip);
  const marked = await p.evaluate(async () => {
    const strip = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rk-pivot-h')), s = document.querySelector('#roots');
    // 20px inside the first third under all three, so 39px outside it once the top edge is not counted.
    scrollTo({ top: scrollY + s.getBoundingClientRect().top - (59 + strip + innerHeight / 3 - 20), behavior: 'instant' });
    window.dispatchEvent(new WheelEvent('wheel')); await window.outlast(400);
    return document.querySelector('#nav [aria-current]').getAttribute('href');
  });
  ok(marked === '#roots', 'the strip marks the section that reaches the first third below the top edge', marked);
  // The control before the focused one stands in the window, yet under the strip.
  const hidden = await p.evaluate(async () => {
    const add = document.createElement('p'); add.innerHTML = '<button id="t-over">over</button><br style="line-height:300px"><button id="t-under">under</button>';
    document.querySelector('#roots').after(add);
    const over = document.querySelector('#t-over'), strip = document.querySelector('#nav').getBoundingClientRect();
    scrollTo({ top: scrollY + over.getBoundingClientRect().bottom - strip.bottom + 10, behavior: 'instant' }); await window.outlast(200);
    document.querySelector('#t-under').focus({ preventScroll: true });
    return over.getBoundingClientRect().bottom < strip.bottom && over.getBoundingClientRect().top > 59;
  });
  await p.keyboard.press('Shift+Tab'); await p.waitForTimeout(500);
  const shown = await p.evaluate(() => { const e = document.activeElement; return { id: e.id, clear: e.getBoundingClientRect().top - document.querySelector('#nav').getBoundingClientRect().bottom }; });
  ok(hidden && shown.id === 't-over' && shown.clear >= 0, 'focus moved up by key comes clear of the top edge and the strip', JSON.stringify({ hidden, ...shown }));
  const page = await p.evaluate(() => {
    const app = document.querySelector('.rk'), edge = app.querySelector(':scope > .rk-topedge');
    app.style.setProperty('--rk-topedge-fill', 'rgb(1, 2, 3)'); app.style.height = '900px';
    return { fill: getComputedStyle(edge).backgroundColor, height: app.getBoundingClientRect().height };
  });
  ok(page.fill === 'rgb(1, 2, 3)', 'a page names the colour of a stage that begins below', page.fill);
  ok(page.height === 900, 'the room for it lies within the height the page gives itself', page.height);
  await p.close();

  const b = await installed(PHONE, 59);
  await go(b, 'feedback'); await b.check('#s-halted'); await b.waitForTimeout(600);
  await b.evaluate(() => scrollTo(0, 600)); await b.waitForTimeout(300);
  const top = await b.evaluate(() => Math.round(document.querySelector('#banner').getBoundingClientRect().top));
  ok(top === 59, 'a standing banner sticks below the top edge', top);
  await b.screenshot({ path: join(shots, 'top-edge-banner.png') });
  await b.close();

  const framed = await installed(PHONE, 59);
  await framed.evaluate((src) => new Promise((r) => { const f = document.createElement('iframe'); f.src = src; f.style.cssText = 'position:fixed;inset:0;width:390px;height:844px;z-index:999'; f.onload = r; document.body.append(f); }), base);
  const inner = framed.frames().find((f) => f.parentFrame());
  await inner.waitForSelector('.rk > .rk-topedge', { state: 'attached' }); await install(inner);
  const embedded = await topEdge(inner);
  ok(!embedded.shown && embedded.padding === 0 && embedded.told === '0px', 'a page embedded in another keeps no top edge', JSON.stringify(embedded));
  const own = await inner.evaluate(() => {
    document.querySelectorAll('.rk-topedge').forEach((e) => e.remove());
    const edge = Object.assign(document.createElement('div'), { className: 'rk-topedge' });
    document.querySelector('.rk').prepend(edge);
    const started = Rekta.start({ restore: false });
    const hidden = edge.hidden;
    started.destroy();
    return hidden;
  });
  ok(own, "an embedded page's own element is hidden too");
  await framed.close();
});

// A page that says a table rolls with it (data-rk-rolls="page") sees its columns' names below all that holds the top.
block('table-rolls-with-the-page', 17, async () => {
  const ROLLS = ' data-rk-rolls="page"', stuck = (p, attribute, wrap = false) => p.evaluate(async ([a, wrapped]) => {
    const d = document.createElement('div'); d.className = 'rk-place'; d.style.background = 'var(--rk-bg)';
    d.innerHTML = `<div${wrapped ? ' class="rk-table-wrap"' : ''}><table class="rk-table"${a}><thead><tr><th>name</th></tr></thead><tbody>${'<tr><td>a row</td></tr>'.repeat(90)}</tbody></table></div>`;
    document.querySelector('.rk').append(d); const head = d.querySelector('th'), top = (el) => Math.round(el.getBoundingClientRect().top);
    scrollTo({ top: scrollY + top(d) - 200, behavior: 'instant' }); await window.outlast(100);
    const row = d.querySelector('tbody tr'), rest = Math.round(head.getBoundingClientRect().bottom) - top(row);
    scrollTo({ top: scrollY + 700, behavior: 'instant' }); await window.outlast(200);
    const root = getComputedStyle(document.documentElement), at = head.getBoundingClientRect(), seen = { top: top(head), holds: ['--rk-topedge-h', '--rk-banner-h', '--rk-pivot-h'].reduce((n, k) => n + (parseFloat(root.getPropertyValue(k)) || 0), 0), rest, shows: document.elementFromPoint(at.left + 5, at.bottom - 4) === head };
    d.remove(); scrollTo({ top: 0, behavior: 'instant' }); return seen;
  }, [attribute, wrap]);
  for (const [what, viewport] of [['a tablet', { width: 1180, height: 820 }], ['an upright tablet', { width: 820, height: 1180 }], ['a phone held sideways', { width: 844, height: 390 }]]) {
    const p = await installed({ ...TABLET, viewport }, 59), plain = await stuck(p, ''), told = await stuck(p, ' data-rk-rolls="page"');
    ok(plain.top === 0 && !plain.shows, `${what}, installed: a table that says nothing keeps its head at the top`, JSON.stringify(plain));
    ok(told.top === 59 && told.shows && told.rest <= 1, `${what}, installed: the head of a table that rolls with the page sticks below the top edge, and covers no row at rest`, JSON.stringify(told));
    const wrapped = await stuck(p, ROLLS, true);
    if (viewport.height > 480) ok(wrapped.top === 59 && wrapped.shows && wrapped.rest <= 1, `${what}, installed: so does one in a wrapper that scrolls nothing there`, JSON.stringify(wrapped));
    else {
      ok(wrapped.top < 0 && wrapped.rest <= 1, `${what}, installed: in a wrapper that scrolls it the head covers no row`, JSON.stringify(wrapped));
      await p.evaluate(() => document.documentElement.style.setProperty('--rk-banner-h', '40px')); const low = await stuck(p, ROLLS);
      ok(low.top === 59 && low.shows, `${what}, installed: a banner that rolls away there leaves no gap above the head`, JSON.stringify(low));
    }
    if (viewport.width === 1180) {
      const heads = await p.evaluate(TABLE_HEADS), same = await p.evaluate(TABLE_HEADS, ' data-rk-rolls="page"'), ours = ['section', 'facet', 'wrap', 'split pane', 'wide facets', 'scroll box'];
      ok(ours.every((k) => JSON.stringify(heads[k]) === JSON.stringify(same[k])) && ours.some((k) => same[k].stuck !== null) && same['scroll box'].stuck === 0, 'in a box of Rekta that scrolls it the head stands where it did, over no row', JSON.stringify({ heads, same }));
      await p.evaluate(() => document.documentElement.style.setProperty('--rk-banner-h', '40px'));
      const below = await stuck(p, ' data-rk-rolls="page"');
      ok(below.top === 99, 'and below a banner that holds the top', JSON.stringify(below));
      await p.setViewportSize({ width: 2000, height: 1000 }); const wide = (await p.evaluate(TABLE_HEADS, ROLLS))['split pane'];
      ok(wide.stuck === 0 && wide.covered === 0, 'in a pane wide enough for its columns the head sticks to the pane', JSON.stringify(wide));
    }
    await p.close();
  }
  const tab = await open({ ...TABLET }), none = await stuck(tab, ' data-rk-rolls="page"');
  ok(none.top === none.holds, 'in a browser tab nothing is left above it', JSON.stringify(none));
  await tab.close();
});

block('top-edge-surfaces', 12, async () => {
  const p = await installed(TABLET, 59);
  await go(p, 'feedback'); await holdToasts(p); await p.click('#f-undo'); await p.waitForTimeout(600);
  await p.evaluate(() => { document.querySelector('#banner').style.anchorName = 'none'; });      // a page without a banner: nothing to hang from
  const raised = await p.evaluate(() => ({ top: document.querySelector('.rk-toasts').getBoundingClientRect().top, first: document.querySelector('.rk-toasts > *').getBoundingClientRect().top, space: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rk-space-m')) }));
  ok(raised.top === 59 + raised.space && raised.first >= 59, 'a toast from the top stands below the top edge', JSON.stringify(raised));
  const way = await p.evaluate(() => getComputedStyle(document.querySelector('.rk-toasts')).getPropertyValue('--_rk-edge'));
  ok(way.includes('59px'), "a toast's way in from the window's edge counts the top edge", way);
  await p.screenshot({ path: join(shots, 'top-edge-toast.png') });
  for (const [what, className] of [['a sheet at the top', 'rk-sheet'], ['a side panel', 'rk-sheet rk-sheet--side'], ["the session's actions", 'rk-sheet rk-session']]) {
    const seen = await p.evaluate(async (name) => {
      const d = document.querySelector('.rk').appendChild(document.createElement('dialog'));
      d.className = name; d.id = 't-edge-sheet'; d.innerHTML = `<form method="dialog"><button class="rk-btn rk-btn--icon rk-btn--quiet rk-sheet-close" value="cancel" aria-label="close">x</button>${'<p>a row of words</p>'.repeat(80)}</form>`;
      if (name.includes('session')) d.style.maxHeight = '200px';
      d.showModal(); await window.outlast(800);
      const box = d.getBoundingClientRect(), close = d.querySelector('.rk-sheet-close').getBoundingClientRect().top;
      return { top: box.top, close, left: box.left, width: d.clientWidth, ground: getComputedStyle(d).backgroundColor };
    }, className);
    // Read as painted: an engine may name the clipped content where only the sheet's border shows.
    const strips = async () => { const at = (y) => p.screenshot({ clip: { x: seen.left, y, width: seen.width, height: 58 } }); return [await at(0), await at(60)]; };
    const before = await strips();
    // Not by whole rows, or the same words could stand in the same places.
    const scrolled = await p.evaluate(async () => { const d = document.querySelector('#t-edge-sheet'); d.scrollTop = 111; await window.outlast(200); return d.scrollTop; });
    const after = await strips();
    ok(seen.top === 0 && scrolled === 111 && !/rgba|transparent/.test(seen.ground) && before[0].equals(after[0]) && !before[1].equals(after[1]), `${what}: its content scrolls below the status bar, behind which its own opaque ground stays`, JSON.stringify({ ...seen, scrolled, still: before[0].equals(after[0]) }));
    ok(seen.close >= 59, `${what}: its close button begins below the status bar`, seen.close);
    await p.screenshot({ path: join(shots, `top-edge-${className.split(/-+/).at(-1)}.png`) });
    await p.evaluate(() => { const d = document.querySelector('#t-edge-sheet'); d.close(); d.remove(); });
  }
  const low = await installed({ ...PHONE, viewport: { width: 844, height: 390 } }, 59), desk = await installed({ viewport: { width: 1500, height: 900 } }, 59);
  for (const [what, page] of [['tablet', p], ['landscape', low], ['wide window', desk]]) {
    const heads = await page.evaluate(TABLE_HEADS), boxed = Object.values(heads).filter((h) => h.stuck !== null);
    ok(Object.values(heads).every((h) => h.covered === 0), `${what}: under a reserved area no table's head covers its first row, whatever scrolls it`, JSON.stringify(heads));
    ok(boxed.length >= 3 && boxed.every((h) => h.stuck === 0), `${what}: in a box that scrolls, a table's head sticks to the box`, JSON.stringify(heads));
  }
  await low.close(); await desk.close();
  const stage = await p.evaluate(async () => {
    const rec = document.createElement('section'), ids = [0, 1, 2];
    rec.innerHTML = `<div style="height:700px">title block</div><div class="rk-pivot" role="tablist" aria-label="s" style="--rk-pivot-wide: 900px">${ids.map((i) => `<button role="tab" id="te${i}" aria-controls="tf${i}" aria-selected="${i === 0}">facet ${i}</button>`).join('')}</div>`
      + `<div id="tfs" style="width:1100px">${ids.map((i) => `<div role="tabpanel" id="tf${i}" ${i ? 'hidden' : ''}><p style="min-height:2000px">${'text '.repeat(900)}</p></div>`).join('')}</div><div style="height:900px"></div>`;
    document.querySelector('.rk').append(rec);
    const pv = Rekta.pivot(rec.querySelector('.rk-pivot')); await window.outlast(300);
    const row = rec.querySelector('#tfs');
    scrollTo({ top: rec.getBoundingClientRect().top + scrollY, behavior: 'instant' }); await window.outlast(100);
    for (let i = 0; i < 20; i += 1) row.querySelector('#tf0').dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }));
    await window.outlast(100);
    const out = { wide: pv.wide, stopped: Math.round(row.getBoundingClientRect().top) };
    const root = document.documentElement, foot = () => innerHeight - parseFloat(getComputedStyle(root).getPropertyValue('--rk-appbar-height')) * parseFloat(getComputedStyle(root).fontSize) - 34;
    out.under = Math.round(row.getBoundingClientRect().bottom - foot());
    const room = foot() - 59;
    pv.destroy(); rec.innerHTML = `<div class="rk-facets" style="--rk-sec-w:300px;width:1400px"><div id="server"><div role="tabpanel"><p style="height:2000px">facet</p></div></div></div>`;
    document.querySelector('.rk').append(rec);
    const server = rec.querySelector('#server'); await window.outlast(100);
    out.server = Math.round(server.getBoundingClientRect().height - room);
    rec.remove();
    return out;
  });
  ok(stage.wide && Math.abs(stage.stopped - 59) <= 2, 'the wheel stops a wide facet row below the top edge', JSON.stringify(stage));
  ok(Math.abs(stage.under) <= 2 && Math.abs(stage.server) <= 2, 'a wide facet row, before and after the script, ends above the app bar', JSON.stringify(stage));
  const starts = await p.evaluate(async () => {
    // A second copy of the script, so that the showcase's own start() does not hold the top edge.
    const { start } = await import(new URL('../rekta.js?alone', location.href).href);
    const all = () => document.querySelectorAll('.rk-topedge'), out = {};
    all().forEach((e) => e.remove());
    const second = document.querySelector('.rk').appendChild(document.createElement('div')); second.className = 'rk';
    const one = start({ restore: false }), two = start({ restore: false, root: second });
    out.both = all().length; out.hidden = all()[0]?.getAttribute('aria-hidden'); out.first = all()[0]?.parentElement === document.querySelector('.rk');
    one.destroy(); one.destroy(); out.afterOne = all().length;
    two.destroy(); out.afterBoth = all().length;
    return out;
  });
  ok(starts.both === 1 && starts.first && starts.hidden === 'true' && starts.afterOne === 1, 'started twice the page has one top edge, silent and in its first .rk, and one that is destroyed leaves it to the other', JSON.stringify(starts));
  ok(starts.afterBoth === 0, 'the last one destroyed takes the top edge with it', JSON.stringify(starts));
  await p.close();

  const bottom = await installed(PHONE, 59);
  const foot = await bottom.evaluate(async () => {
    const d = document.querySelector('.rk').appendChild(document.createElement('dialog'));
    d.className = 'rk-sheet'; d.style.setProperty('--rk-space-xl', '0px'); d.innerHTML = '<div style="height:2000px"></div>'; d.showModal(); await window.outlast(800);
    return { top: Math.round(d.getBoundingClientRect().top), border: d.clientTop };
  });
  ok(foot.top === 59 && foot.border === 0, 'a sheet from the bottom ends below the status bar and keeps no room for it', JSON.stringify(foot));
  await bottom.close();

  const forced = await installed({ ...TABLET, forcedColors: 'active' }, 59);
  const edge = await forced.evaluate(() => { const d = document.querySelector('.rk').appendChild(document.createElement('dialog')); d.className = 'rk-sheet rk-sheet--side'; d.showModal(); const c = getComputedStyle(d); return [c.borderTopWidth, c.borderTopColor, c.backgroundColor]; });
  ok(edge[0] === '59px' && edge[1] === edge[2], "under forced colours a sheet's room behind the status bar is its ground, not a bar", JSON.stringify(edge));
  await forced.close();
});

// Feedback: toasts with undo, pending, the banner.
block('toasts-and-banner', 19, async () => {
const p = await open();
await go(p, 'feedback');
await holdToasts(p); await p.click('#f-undo'); await p.waitForTimeout(300);
await p.click('#feedback-title'); await restoreToasts(p); await p.keyboard.press('Control+z');
ok(await until(p, async () => (await toast(p)) === 'It is back.', 15000), 'Ctrl+Z undoes', await toast(p));
await watchFor(p, () => document.querySelector('#f-pending').textContent.trim() === 'saving…'); await p.click('#f-pending');
ok(await cameUp(p), 'pending: the button says what it does', await text(p, '#f-pending'));
ok(await until(p, async () => (await toast(p)) === 'Saved.' && (await text(p, '#f-pending')) === 'save', 15000), 'pending ends, label back');
await p.check('#s-halted'); await until(p, async () => (await text(p, '.rk-banner-word')) === 'halted');
ok((await text(p, '.rk-banner-word')) === 'halted' && await p.evaluate(() => !!document.querySelector('#banner [role=alert] .rk-banner-word')) && (await p.getAttribute('#bar', 'data-rk-state')) === 'halted', 'halted: an alert, the app bar follows');
await p.click('#ab-pause');
ok(await until(p, async () => (await toast(p)).startsWith('Live data paused') && (await text(p, '.rk-banner-word')) === 'halted', 15000), 'pause under halt: the banner holds, a toast says so', await toast(p));
await p.screenshot({ path: join(shots, 'halted.png') });
await p.click('#remedy'); await until(p, async () => (await text(p, '.rk-banner-word')) === 'paused');
ok((await text(p, '.rk-banner-word')) === 'paused', 'release steps down to paused');
await p.click('#remedy'); await until(p, async () => (await p.getAttribute('#banner', 'data-rk-phase')) === 'clear', 3000);
ok((await p.getAttribute('#banner', 'data-rk-phase')) === 'clear', 'resume clears the banner');
await p.check('#s-offline'); await until(p, async () => (await text(p, '#data-now')) === 'frozen');
ok((await text(p, '#data-now')) === 'frozen', 'offline freezes the figures');
await p.click('#remedy'); await until(p, async () => (await p.getAttribute('#banner', 'data-rk-phase')) === 'clear', 5000);
ok((await p.getAttribute('#banner', 'data-rk-phase')) === 'clear', 'retry reconnects');

// A state the person knows may be hidden: its quiet × folds it into the app bar's word until it ends.
const bannerRoom = () => p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rk-banner-h')) || 0);
const hider = () => p.evaluate(() => { const b = document.querySelector('#banner .rk-banner-hide'); return !!b && b.checkVisibility(); });
await p.check('#s-offline'); await until(p, async () => (await text(p, '.rk-banner-word')) === 'offline' && (await bannerRoom()) > 0);
const hx = await p.evaluate(() => { const b = document.querySelector('#banner .rk-banner-hide'); return { quiet: b.matches('.rk-btn.rk-btn--icon.rk-btn--quiet') && b.parentElement === document.querySelector('#remedy').parentElement && !b.nextElementSibling, label: b.getAttribute('aria-label'), tip: b.dataset.rkTip }; });
ok(await hider() && hx.quiet && hx.label === 'hide' && hx.tip === 'hide', 'a hideable state has a quiet × named "hide" after its action', JSON.stringify(hx));
await p.focus('#banner .rk-banner-hide'); await p.keyboard.press('Enter');
await until(p, async () => (await p.getAttribute('#banner', 'data-rk-phase')) === 'clear' && (await bannerRoom()) === 0, 3000);
const hid = await p.evaluate(() => ({ phase: document.querySelector('#banner').dataset.rkPhase, hidden: site.banner.hidden('offline'), on: site.banner.is('offline'), word: document.querySelector('#live').textContent, state: document.querySelector('#bar').getAttribute('data-rk-state'), said: document.querySelector('#banner [role=status]').textContent, focus: document.activeElement.id }));
ok(hid.phase === 'clear' && hid.hidden && hid.on, 'the × hides the banner; the state stays on', JSON.stringify(hid));
ok((await bannerRoom()) === 0, 'a hidden state frees the banner\'s room (--rk-banner-h)', await bannerRoom());
ok(hid.word === 'offline' && hid.state === 'paused', 'a hidden state keeps its word in the app bar', `${hid.word} ${hid.state}`);
ok(hid.said === 'offline hidden. The app bar keeps showing it until it ends.', 'hiding is said in the polite region', hid.said);
ok(hid.focus === 's-offline', 'hidden with focus on its ×, focus goes back to the control that raised the state', hid.focus);
ok((await text(p, '#data-now')) === 'frozen', 'a hidden offline state still stops live drawing', await text(p, '#data-now'));
// The switch follows is(): a script that let a hidden state read as off would leave it unchanged, and Playwright would
// throw; the assertions below say what went wrong instead.
const flip = (sel, want) => (want ? p.check(sel) : p.uncheck(sel)).catch(() => {});
await p.check('#s-halted'); await until(p, async () => (await text(p, '.rk-banner-word')) === 'halted');
ok((await text(p, '.rk-banner-word')) === 'halted' && (await text(p, '#live')) === 'halted' && !(await hider()), 'a more severe state shows over a hidden one; a halt has no ×');
await p.uncheck('#s-halted'); await until(p, async () => (await p.getAttribute('#banner', 'data-rk-phase')) === 'clear', 3000);
ok((await p.getAttribute('#banner', 'data-rk-phase')) === 'clear' && (await text(p, '#live')) === 'offline', 'when it ends, the hidden state stays hidden in the app bar\'s word');
await p.check('#s-paused'); await until(p, async () => (await text(p, '.rk-banner-word')) === 'paused');
ok((await text(p, '.rk-banner-word')) === 'paused' && (await text(p, '#live')) === 'offline' && !(await hider()), 'a lesser state that starts takes the banner, the app bar keeps the most severe, and no × stands under the hidden state\'s word');
await p.uncheck('#s-paused'); await until(p, async () => (await p.getAttribute('#banner', 'data-rk-phase')) === 'clear', 3000);
await flip('#s-offline', false);
ok(await until(p, async () => (await toast(p)) === 'Connected again. Figures are live.' && (await text(p, '#live')) === 'live', 15000), 'a hidden state that ends is reported as a toast', await toast(p));
await flip('#s-offline', true); await until(p, async () => (await text(p, '.rk-banner-word')) === 'offline');
ok((await text(p, '.rk-banner-word')) === 'offline' && await hider() && !(await p.evaluate(() => site.banner.hidden('offline'))), 'a new start of a hidden state shows the banner again');
const hiddenLine = () => text(p, '#banner [role=status]');
if (await hider()) await p.click('#banner .rk-banner-hide');
await until(p, async () => (await hiddenLine()).startsWith('offline hidden'), 3000);
const lineBefore = await hiddenLine();
await flip('#s-offline', false); await until(p, async () => (await hiddenLine()) === '', 3000);
ok(lineBefore.startsWith('offline hidden') && (await hiddenLine()) === '' && (await text(p, '#live')) === 'live', 'once a hidden state ends, its hidden line goes', `${lineBefore} / ${await hiddenLine()}`);
const urgent = await p.evaluate(() => {
  const h = document.documentElement.style.getPropertyValue('--rk-banner-h'), word = document.createElement('span');
  const mount = () => { const el = document.createElement('div'); el.className = 'rk-banner'; el.innerHTML = '<div class="rk-banner-live"><p role="alert"></p><p role="status"></p></div>'; document.querySelector('.rk').prepend(el); return el; };
  const storage = { word: 'storage', status: 'warning', hideable: true, text: 'The disk is nearly full.' };
  const r = {};
  let el = mount(), b = Rekta.banner(el, { liveWord: word, states: { critical: { word: 'battery critical', status: 'error', alert: true, hideable: true, text: 'Plug in now.' } } });
  b.set('critical', true); r.alert = !el.querySelector('.rk-banner-hide'); b.destroy(); el.remove();
  el = mount(); b = Rekta.banner(el, { states: { storage } });
  b.set('storage', true); r.noWord = !el.querySelector('.rk-banner-hide'); b.destroy(); el.remove();
  el = mount(); b = Rekta.banner(el, { liveWord: word, states: { storage } });
  b.set('storage', true); const x = el.querySelector('.rk-actions > .rk-banner-hide');
  r.made = !!x && x.checkVisibility(); b.destroy(); r.gone = !el.querySelector('.rk-actions'); el.remove();
  document.documentElement.style.setProperty('--rk-banner-h', h);
  return r;
});
ok(urgent.alert, 'an alert cannot be hidden, even marked hideable');
ok(urgent.noWord, 'without the app bar\'s word to keep it, no state can be hidden');
ok(urgent.made && urgent.gone, 'a banner without an actions row gets one for its ×; destroy takes both away', JSON.stringify(urgent));
await flip('#s-paused', true); await until(p, async () => (await text(p, '.rk-banner-word')) === 'paused');
ok((await text(p, '#live')) === 'paused' && !(await hider()), 'a state not marked hideable has no ×, even while the app bar says its word');
await flip('#s-offline', true); await until(p, async () => (await text(p, '.rk-banner-word')) === 'offline');
if (await hider()) { await p.focus('#banner .rk-banner-hide'); await p.keyboard.press('Enter'); }
await until(p, async () => (await text(p, '.rk-banner-word')) === 'paused', 3000);
const keptFocus = await p.evaluate(() => { const a = document.activeElement; return a !== document.body && a.checkVisibility() ? a.id || a.className : 'lost'; });
ok(keptFocus === 's-offline', 'hiding a state while a lesser one takes the banner sends focus back to the control that raised it', keptFocus);
await flip('#s-offline', false); await flip('#s-paused', false); await until(p, async () => (await p.getAttribute('#banner', 'data-rk-phase')) === 'clear', 3000);
const twoHidden = await p.evaluate(async () => {
  const w = window.outlast, h = document.documentElement.style.getPropertyValue('--rk-banner-h');
  const word = document.createElement('span'), el = document.createElement('div');
  el.className = 'rk-banner'; el.innerHTML = '<div class="rk-banner-live"><p role="alert"></p><p role="status"></p></div>'; document.querySelector('.rk').prepend(el);
  const b = Rekta.banner(el, { liveWord: word, states: {
    offline: { word: 'offline', status: 'warning', hideable: true, text: 'No connection.' },
    storage: { word: 'storage', status: 'warning', hideable: true, text: 'The disk is nearly full.' } } });
  b.set('offline', true); b.set('storage', true); await w(400);
  const offered = () => { const x = el.querySelector('.rk-banner-hide'); return !!x && x.checkVisibility(); };
  const hide = async () => { if (offered()) { el.querySelector('.rk-banner-hide').click(); await w(600); } };
  await hide();
  const r = { shown: b.shown, offeredUnder: offered() };
  await hide();
  Object.assign(r, { word: word.textContent, said: el.querySelector('[role=status]').textContent, storageHidden: b.hidden('storage') });
  b.set('offline', false); await w(100);
  Object.assign(r, { offeredOnTop: offered(), wordAfter: word.textContent });
  b.destroy(); el.remove(); document.documentElement.style.setProperty('--rk-banner-h', h);
  return r;
});
ok(twoHidden.shown === 'storage' && !twoHidden.offeredUnder && !twoHidden.storageHidden && twoHidden.word === 'offline', 'a state is hidden only into the word the app bar shows: no × under a hidden state\'s word', JSON.stringify(twoHidden));
ok(twoHidden.offeredOnTop && twoHidden.wordAfter === 'storage', 'once its word is the app bar\'s, the state in the banner offers its ×', JSON.stringify(twoHidden));
await flip('#s-readonly', true); await until(p, async () => (await text(p, '.rk-banner-word')) === 'read-only');
await flip('#s-offline', true); await until(p, async () => (await text(p, '.rk-banner-word')) === 'offline');
await p.focus('#remedy'); await p.keyboard.press('Enter');
await until(p, async () => (await text(p, '.rk-banner-word')) === 'read-only', 3000);
const afterRemedy = await p.evaluate(() => { const a = document.activeElement; return a !== document.body && a.checkVisibility() ? a.id || a.className : 'lost'; });
ok(afterRemedy === 's-offline', 'a remedy that goes while the banner stays sends focus back to the control that raised the state', afterRemedy);
await flip('#s-readonly', false); await until(p, async () => (await p.getAttribute('#banner', 'data-rk-phase')) === 'clear', 3000);
});

// The toaster for server-side undo and failures; the focus fallback; the banner's real start and a remedy that links.
block('toaster-and-start', 7, async () => {
const p = await open();
const tst = await p.evaluate(async () => {
  const wait = (t) => new Promise((r) => setTimeout(r, t));
  const region = document.createElement('div'); region.className = 'rk-toasts'; region.setAttribute('role', 'status');
  document.querySelector('.rk').append(region);
  const t = Rekta.toaster(region), ends = [], holds = [];
  region.addEventListener('rk:toasthold', (e) => holds.push(e.detail.held));
  const plain = t.show('Plain.'); await wait(50);
  const plainBg = getComputedStyle(plain.el).backgroundColor;
  const err = t.show('Could not save the draft.', { status: 'error', onEnd: (w) => ends.push(w) }); await wait(50);
  const status = err.el.dataset.status === 'error' && err.el.getAttribute('role') === 'alert' && getComputedStyle(err.el).backgroundColor !== plainBg;
  let undone = 0;
  const u = t.show('3 deleted', { undo: () => { undone += 1; }, windowMs: 3000, onEnd: (w) => ends.push(w) }); await wait(400);
  const count = () => u.el.querySelector('.rk-toast-count').textContent;
  const first = count();
  u.setRemaining(1500); const set = count();
  u.el.dispatchEvent(new PointerEvent('pointerenter')); const r0 = u.remaining; await wait(600);
  const held = u.held && u.el.hasAttribute('data-rk-held') && Math.abs(u.remaining - r0) < 5;
  u.setRemaining(0); await wait(50);
  const t2 = t.show('2 archived', { undo: () => { undone += 1; }, onEnd: (w) => ends.push(w) }); await wait(50); t2.undo(); await wait(400);
  // Focus comes back to the fallback when the control that raised the toast is gone.
  const fb = document.createElement('p'); fb.textContent = 'fallback'; fb.setAttribute('data-rk-focus-fallback', '');
  document.querySelector('#feedback').append(fb);
  const gone = document.createElement('button');
  const t3 = t.show('Sent.', { undo: () => {}, from: gone }); await wait(500);   /* in once the one before has gone */
  t3.el.querySelector('button').focus(); t.dismiss(); await wait(50);
  const fellBack = document.activeElement === fb;
  fb.remove(); t.destroy(); await wait(300); region.remove();
  return { status, first, set, held, holds: holds.join(), ends: ends.join(), undone, fellBack };
});
ok(tst.status, 'an error toast takes the error fill and is an alert');
ok(tst.first === '3' && tst.set === '2', 'an undo window from windowMs, set by setRemaining', `${tst.first} ${tst.set}`);
ok(tst.held && tst.holds.startsWith('true'), 'a held toast says so and its remaining time stands still', tst.holds);
ok(tst.ends === 'replaced,expired,undone' && tst.undone === 1, 'onEnd says why a toast went; setRemaining(0) ends it while held', `${tst.ends} ${tst.undone}`);
ok(tst.fellBack, 'focus goes to data-rk-focus-fallback when the toast\'s control is gone');
const tst2 = await p.evaluate(async () => {
  const wait = (t) => new Promise((r) => setTimeout(r, t));
  const region = document.createElement('div'); region.className = 'rk-toasts'; region.setAttribute('role', 'status');
  document.querySelector('.rk').append(region);
  const t = Rekta.toaster(region), out = {};
  // A busy page does not stretch the window: it ends on the clock.
  const t0 = Date.now(); let endedAt = 0;
  t.show('1 deleted', { undo: () => {}, windowMs: 3000, onEnd: () => { endedAt = Date.now() - t0; } });
  await wait(300); const block = Date.now(); while (Date.now() - block < 2500) { /* busy */ }
  const resumed = Date.now() - t0;
  for (let i = 0; i < 40 && !endedAt; i += 1) await wait(50);
  out.deadline = endedAt; out.resumed = resumed; await wait(400);
  // The same key: the first onEnd hears 'merged', the second the end.
  const ends = [];
  t.show('1 archived', { key: 'arch', undo: () => {}, onEnd: (w) => ends.push(`a1:${w}`) });
  t.show('2 archived', { key: 'arch', undo: () => {}, onEnd: (w) => ends.push(`a2:${w}`) });
  t.dismiss(); out.merged = ends.join(); await wait(400);
  // The same key without an onEnd of its own: the first onEnd stands for both and hears the end, once.
  const kept = [];
  t.show('1 moved', { key: 'mv', undo: () => {}, onEnd: (w) => kept.push(`m1:${w}`) });
  t.show('2 moved', { key: 'mv', undo: () => {} });
  await wait(100); t.dismiss(); await wait(400); out.kept = kept.join();
  // release(): held, then counting although the pointer stays; setText leaves the window alone.
  const r = t.show('3 sent', { undo: () => {}, windowMs: 5000 }); await wait(400);
  r.el.dispatchEvent(new PointerEvent('pointerenter')); await wait(300);
  const heldBefore = r.held, a = r.remaining; await wait(400); const b = r.remaining;
  r.release(); await wait(500); const c = r.remaining;
  r.setText('3 sent. Holding no longer extends.'); const live = r.el.getAttribute('aria-live'); const d = r.remaining;
  out.release = { heldBefore, stood: Math.abs(a - b) < 20, runs: c < b - 300, held: r.held, attr: r.el.hasAttribute('data-rk-held'), live, kept: d <= c && d > c - 200, text: r.el.querySelector('.rk-toast-msg').firstChild.nodeValue };
  t.destroy(); region.remove();
  return out;
});
// Stretched by the 2500 ms blocked it would end 2700 after the page came back; a busy runner only runs the timer late.
ok(tst2.deadline > 2700 && tst2.deadline < Math.max(3000, tst2.resumed) + 1500, 'a busy page does not stretch a toast\'s window', tst2.deadline);
ok(tst2.merged === 'a1:merged,a2:dismissed', 'a same-key toast tells the first onEnd it merged', tst2.merged);
ok(tst2.kept === 'm1:dismissed', 'a same-key toast without its own onEnd keeps the first one, called once with the end', tst2.kept);
ok(tst2.release.heldBefore && tst2.release.stood && tst2.release.runs && !tst2.release.held && !tst2.release.attr, 'release() lets a held toast run out', JSON.stringify(tst2.release));
ok(tst2.release.live === 'off' && tst2.release.kept && tst2.release.text === '3 sent. Holding no longer extends.', 'setText changes the words quietly and leaves the window alone', JSON.stringify(tst2.release));
const ban = await p.evaluate(async () => {
  const wait = (t) => new Promise((r) => setTimeout(r, t));
  const h = document.documentElement.style.getPropertyValue('--rk-banner-h');
  const el = document.createElement('div'); el.className = 'rk-banner';
  el.innerHTML = '<div class="rk-banner-live"><p role="alert"></p><p role="status"></p></div><p class="rk-actions"><button class="rk-btn" type="button">x</button></p>';
  document.querySelector('.rk').prepend(el);
  const b = Rekta.banner(el, { order: ['halted', 'signedout'], states: { signedout: { word: 'signed out', status: 'warning', text: 'Sign in again.', action: { label: 'sign in', href: '/login' } }, halted: { word: 'halted', status: 'error', text: 'Stopped.', action: 'release' } } });
  b.set('signedout', true, { since: false }); await wait(50);
  const link = el.querySelector('a.rk-btn');
  const r = { noTime: !el.querySelector('.rk-banner-time'), link: !!link && !link.hidden && link.getAttribute('href') === '/login' && link.textContent === 'sign in' && el.querySelector('button.rk-btn').hidden };
  b.set('halted', true, { since: new Date(2026, 0, 2, 9, 5) }); await wait(50);
  const time = el.querySelector('.rk-banner-time');
  r.since = time ? time.textContent : '(none)'; r.dt = time ? time.dateTime : '';
  r.button = !el.querySelector('button.rk-btn').hidden && el.querySelector('a.rk-btn').hidden && el.querySelector('button.rk-btn').textContent === 'release';
  const timeNode = el.querySelector('.rk-banner-time');
  b.set('halted', true, { text: 'Stopped: 3 runs.' }); const m = el.querySelector('.rk-banner-msg');
  r.update = m.textContent === 'Stopped: 3 runs.' && m.getAttribute('aria-live') === 'off' && el.querySelector('.rk-banner-time') === timeNode;
  b.destroy(); el.remove(); document.documentElement.style.setProperty('--rk-banner-h', h);
  return r;
});
ok(ban.noTime, 'a banner state whose start is unknown has no time line');
ok(ban.update, 'a state that is on takes a new sentence in place, quietly, its start kept');
ok(ban.link, 'a remedy with an href is a link');
ok(/since .*2.*09:05|since .*09:05.*2/.test(ban.since) && ban.dt === new Date(2026, 0, 2, 9, 5).toISOString() && ban.button, 'a banner state gives its real start, with the day', `${ban.since} ${ban.dt}`);
});

// Navigation: the palette, the shortcut sheet, a radio menu.
block('palette', 6, async () => {
const p = await open();
await p.keyboard.press('Control+k'); await p.waitForTimeout(300);
ok(await isOpen(p, '#palette') && await p.evaluate(() => document.activeElement === document.querySelector('#palette input')), 'Ctrl+K opens the palette');
const pb = await p.evaluate(() => ({ pal: document.querySelector('#palette').getBoundingClientRect().bottom, bar: document.querySelector('#bar').getBoundingClientRect().top }));
ok(pb.pal <= pb.bar + 1, 'the palette rises from the app bar', JSON.stringify(pb));
await p.keyboard.type('release'); await p.waitForTimeout(150);
const activeOpt = () => p.evaluate(() => { const id = document.activeElement.getAttribute('aria-activedescendant'); return id ? document.getElementById(id).textContent : null; });
ok((await activeOpt()) === 'Release notes', 'typing filters', await activeOpt());
// One thing looks focused: the active option while there is one, else the field, its ring inside its own edge.
const paletteRings = () => p.evaluate(() => {
  const pal = document.querySelector('#palette'), field = pal.querySelector('input');
  const ringed = (el) => { const cs = getComputedStyle(el); return cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 && cs.outlineColor !== 'rgba(0, 0, 0, 0)'; };
  const f = field.getBoundingClientRect(), box = pal.getBoundingClientRect(), cs = getComputedStyle(field);
  return { rings: [field, ...pal.querySelectorAll('[role=option]')].filter(ringed).map((el) => (el === field ? 'field' : 'option')),
    inside: parseFloat(cs.outlineOffset) <= -parseFloat(cs.outlineWidth) && f.left >= box.left && f.right <= box.right && f.top >= box.top };
});
const withOption = await paletteRings();
ok(withOption.rings.join() === 'option', 'with an option active only the option looks focused, not the field', JSON.stringify(withOption));
await p.keyboard.press('Escape'); await p.keyboard.type('qqzzxxnothing'); await p.waitForTimeout(150);
const noMatch = await paletteRings();
ok(noMatch.rings.join() === 'field' && noMatch.inside, 'with no match the field shows its ring, inside its edge within the palette', JSON.stringify(noMatch));
await p.keyboard.press('Escape');
ok((await p.inputValue('#palette input')) === '' && await isOpen(p, '#palette'), 'Escape clears first');
await p.keyboard.type('--rk-accent'); await p.waitForTimeout(150);
ok((await activeOpt()) === '--rk-accent', 'a token in the palette', await activeOpt());
await p.keyboard.press('Enter');
ok(await arrived(p, 'tokens') && (await p.evaluate(() => location.hash)) === '#tokens/accent', 'the palette goes to a token', await p.evaluate(() => location.hash));
await p.keyboard.press('Escape');
ok(await arrived(p, 'home'), 'and back');
await p.locator('#navigation-title').focus(); await p.keyboard.press('?'); await p.waitForTimeout(300);
ok((await sheetTitle(p)) === 'Keyboard shortcuts', '? opens the shortcuts');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
await go(p, 'navigation');
await p.click('#n-sort'); await p.waitForTimeout(200); await p.click('#n-sort-menu [data-sort="2"]'); await p.waitForTimeout(500);
ok((await p.evaluate(() => document.querySelector('#tok-body tr td:nth-child(3)').textContent)) === 'breakpoint', 'a radio menu sorts the tokens by group');
await p.click('#n-sort'); await p.waitForTimeout(200); await p.click('#n-sort-menu [data-sort="1"]'); await p.waitForTimeout(300);
});

// Floating surfaces by one rule (states.md): space-xs from the control, space-m from the window; one that fits on
// neither side takes the side with more room and stays inside the window; a centred control centres its surface.
block('floating-surfaces', 2, async () => {
const p = await open();
const flo = await p.evaluate(async () => {
  const wait = window.outlast;
  const px = (n) => Rekta.tokens.px(n), edge = px('--rk-space-m'), gap = px('--rk-space-xs'), vh = innerHeight, vw = document.documentElement.clientWidth;
  const rows = (n) => '<p style="height:44px;margin:0">row</p>'.repeat(n);
  const host = document.createElement('div'); host.innerHTML = '<style>#fx-float { max-height: 500px } #fx-tall { max-height: none }</style>'
    + '<button id="fx-ctl" class="rk-btn" style="position:fixed;left:40%;top:400px;height:40px">ctl</button>'
    + `<div id="fx-float" class="rk-float" popover="manual">${rows(20)}</div><div id="fx-small" class="rk-float" popover="manual">${rows(2)}</div>`
    + `<div id="fx-tall" class="rk-float" popover="manual">${rows(30)}</div>`;
  document.querySelector('.rk').append(host);
  const ctl = host.querySelector('#fx-ctl'), f = host.querySelector('#fx-float'), small = host.querySelector('#fx-small'), tall = host.querySelector('#fx-tall'), out = {};
  // Where place() put a surface, without the 4px shift of its entry.
  const box = (el) => { const l = parseFloat(el.style.left), t = parseFloat(el.style.top); return { left: l, top: t, width: el.offsetWidth, right: l + el.offsetWidth, bottom: t + el.offsetHeight }; }, c = ctl.getBoundingClientRect();
  // 500px under a control at 400-440 in a 900px window: 440 below, 380 above, so neither; below has more room.
  f.showPopover(); Rekta.place(f, ctl);
  out.nowhere = { side: f.dataset.rkSide, top: box(f).top, bottom: box(f).bottom, inside: box(f).top >= edge - 0.5 && box(f).bottom <= vh - edge + 0.5 };
  f.hidePopover();
  small.showPopover(); Rekta.place(small, ctl);
  out.below = { side: small.dataset.rkSide, gap: box(small).top - c.bottom, left: box(small).left - c.left };
  small.hidePopover();
  tall.showPopover(); Rekta.place(tall, ctl);
  out.tall = { top: box(tall).top, bottom: box(tall).bottom, inside: box(tall).top >= edge - 0.5 && box(tall).bottom <= vh - edge + 0.5, scrolls: tall.scrollHeight > tall.clientHeight };
  tall.hidePopover();
  // A control in the middle of its bar: menu() places by the trigger's data-rk-align.
  ctl.setAttribute('data-rk-align', 'center');
  const m = document.createElement('div'); m.innerHTML = '<button class="rk-menu-item" role="menuitem">one</button><button class="rk-menu-item" role="menuitem">two</button>';
  host.append(m);
  const mm = Rekta.menu(ctl, m); mm.open(); await wait(250);
  const mc = box(m);
  out.centre = { menu: mc.left + mc.width / 2, ctl: c.left + c.width / 2, side: m.dataset.rkSide };
  mm.close(); ctl.style.left = `${vw - 30}px`; mm.open(); await wait(250);
  out.atEdge = { right: box(m).right, limit: vw - edge };
  mm.close(); mm.destroy(); host.remove();
  return { ...out, gap, vh };
});
ok(flo.nowhere.side === 'below' && flo.nowhere.inside, 'a surface that fits on neither side takes the side with more room and stays in the window', JSON.stringify(flo.nowhere));
ok(flo.below.side === 'below' && Math.abs(flo.below.gap - flo.gap) < 1 && Math.abs(flo.below.left) < 1, 'below its control by space-xs, at its leading edge', JSON.stringify(flo.below));
ok(flo.tall.inside && flo.tall.scrolls, 'a surface taller than the window keeps to it and scrolls', JSON.stringify(flo.tall));
ok(Math.abs(flo.centre.menu - flo.centre.ctl) <= 1, 'a menu under a control marked data-rk-align="center" is centred on it', JSON.stringify(flo.centre));
ok(flo.atEdge.right <= flo.atEdge.limit + 0.5, 'centred near the window\'s edge, it stays inside', JSON.stringify(flo.atEdge));
});

// Forms: make an accent. Late checks, the summary, real contrast, server refusals, the guard, confirm, disable.
block('forms', 9, async () => {
const p = await open();
await go(p, 'forms');
ok((await p.getAttribute('#a-remove', 'aria-disabled')) === 'true', 'remove says why it cannot act yet');
await p.click('#a-save'); await p.waitForTimeout(300);
ok((await text(p, '.rk-errors > p')) === '2 fields need attention' && await p.evaluate(() => document.activeElement.classList.contains('rk-errors')), 'sending empty: a summary takes focus', await text(p, '.rk-errors > p'));
ok(await p.evaluate(() => { const b = document.querySelector('.rk-errors'), h = b && document.getElementById(b.getAttribute('aria-labelledby'));
  return b === b.parentElement.firstElementChild && b.getAttribute('role') === 'group' && b.getAttribute('tabindex') === '-1' && h && h.tagName === 'P' && [...b.querySelectorAll('ul > li > a')].every((a) => /^#a-/.test(a.getAttribute('href'))); }), 'the summary has the markup forms.md gives');
await p.click('.rk-errors a[href="#a-light"]');
ok((await focused(p)) === 'a-light', 'a summary link focuses its field');
await p.fill('#a-light', '#f5c83c'); await p.waitForTimeout(100);
const hint = (id) => p.evaluate((i) => document.querySelector(`#${i}`).closest('.rk-field').querySelector('.rk-hint').textContent, id);
ok((await hint('a-light')).includes(':1 on the light ground'), 'the contrast is checked for real', await hint('a-light'));
// A colour that reads as a status is refused with the status and a colour that holds (docs/colour.md, #97 #152).
await p.fill('#a-light', '#1d6b80'); await p.waitForTimeout(100);
ok(/too close to the status colour for “done”.*Try #[0-9a-f]{6}/.test(await hint('a-light')), 'a colour too close to a status is refused, with the status and a derived one', await hint('a-light'));
await p.fill('#a-light', '#2060e8'); await p.waitForTimeout(100);
ok((await hint('a-light')).includes('“active”') && (await hint('a-light')).includes('Its hue is a status hue'), 'a status hue cannot be derived away', await hint('a-light'));
await p.fill('#a-light', '#1a6680'); await p.waitForTimeout(100);
ok(!(await p.evaluate(() => document.querySelector('#a-light').closest('.rk-field').dataset.status)), 'corrected as you type');
await p.fill('#a-name', 'teal'); await p.click('#a-save'); await p.waitForTimeout(1200);
ok((await hint('a-name')).includes('already exists'), 'the server says no at the field', await hint('a-name'));
await p.fill('#a-name', 'sea'); await p.click('#a-save');
ok(await until(p, async () => (await toast(p)).startsWith('Accent “sea” applied') && (await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--rk-accent').trim())) === '#1a6680', 15000), 'the accent applies', `${await toast(p)} / ${await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--rk-accent').trim() + ' ' + document.documentElement.dataset.accent + ' ' + localStorage.getItem('rekta-prefs'))}`);
ok(!(await p.getAttribute('#a-remove', 'aria-disabled')), 'remove can act now');
await p.click('#a-remove'); await p.waitForTimeout(400);
ok((await sheetTitle(p)) === 'Remove “sea”?' && (await p.evaluate(() => document.activeElement.textContent)) === 'keep it', 'confirm: the safe answer first');
const okLook = await p.evaluate(() => {
  const rgb = (c) => { const e = document.createElement('i'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
  const b = document.querySelector('dialog[open] button[value=ok]'), s = getComputedStyle(b), sq = getComputedStyle(b, '::before');
  return { status: b.dataset.status, square: sq.backgroundColor === rgb('var(--rk-status-error-full)'), words: s.color === rgb('var(--rk-text-primary)'), frame: s.borderTopColor !== 'rgba(0, 0, 0, 0)', filled: s.backgroundColor !== 'rgba(0, 0, 0, 0)', primary: b.classList.contains('rk-btn--primary') };
});
ok(okLook.status === 'error' && okLook.square && okLook.words && !okLook.frame && !okLook.filled && !okLook.primary, 'confirm({ safe: \'cancel\' }): ok is the destructive button, its word in ink behind the error square (#101)', JSON.stringify(okLook));
await p.click('dialog[open] button[value=ok]');
await until(p, () => p.evaluate(() => !document.querySelector('dialog[open]')), 3000);   /* the sheet leaves first; its answer counts once it has gone */
ok((await p.evaluate(() => document.documentElement.dataset.accent)) === undefined && (await p.getAttribute('#a-remove', 'aria-disabled')) === 'true', 'removed, ink again', await p.evaluate(() => `accent ${document.documentElement.dataset.accent} remove ${document.querySelector('#a-remove').getAttribute('aria-disabled')} open ${!!document.querySelector('dialog[open]')} phase ${document.querySelector('dialog[open]')?.getAttribute('data-rk-phase')}`));

// Buttons: a running one keeps its colours, a destructive one carries the error square, an icon button is square.
const btns = await p.evaluate(async () => {
  const rgb = (c) => { const e = document.createElement('i'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
  const row = document.createElement('p'); row.className = 'rk-actions';
  row.innerHTML = '<button class="rk-btn rk-btn--primary" type="button">save</button><button class="rk-btn" type="button" data-status="error">delete</button><button class="rk-btn rk-btn--quiet" type="button">resend</button>';
  document.querySelector('#forms').append(row);
  const [save, del, quiet] = row.children, before = getComputedStyle(save).backgroundColor, quietBefore = [getComputedStyle(quiet).borderTopColor, getComputedStyle(quiet).color];
  let release; const run = Rekta.pending(save, new Promise((r) => { release = r; }));
  let release2; const run2 = Rekta.pending(quiet, new Promise((r) => { release2 = r; }));
  await new Promise((r) => setTimeout(r, 50));
  const out = { before, during: getComputedStyle(save).backgroundColor, disabled: rgb('var(--rk-disabled)'), ad: save.getAttribute('aria-disabled'),
    pendingKeeps: save.getAttribute('aria-disabled') === 'true' && getComputedStyle(save).backgroundColor === before && getComputedStyle(save).color !== rgb('var(--rk-disabled)'),
    danger: getComputedStyle(del).color === rgb('var(--rk-text-primary)') && getComputedStyle(del, '::before').backgroundColor === rgb('var(--rk-status-error-full)') && getComputedStyle(del).borderTopColor === 'rgba(0, 0, 0, 0)' && getComputedStyle(del).backgroundColor === 'rgba(0, 0, 0, 0)',
    quiet: quiet.getAttribute('aria-disabled') === 'true' && getComputedStyle(quiet).borderTopColor === quietBefore[0] && getComputedStyle(quiet).color === quietBefore[1] };
  release(); release2(); await run; await run2; row.remove();
  return out;
});
ok(btns.pendingKeeps, 'a running button keeps its colours (it is not disabled)', JSON.stringify(btns));
ok(btns.danger, 'a destructive button: its word in ink behind the error square, no frame, not filled', JSON.stringify(btns));
ok(btns.quiet, 'a quiet button keeps its look while it runs (no frame appears)', JSON.stringify(btns));
// A running button's line comes after busy-delay and starts to go with the label, no busy-min holding it: it fades out over duration-small.
const lineGoes = await p.evaluate(async () => {
  const b = document.createElement('button'); b.className = 'rk-btn'; b.type = 'button'; b.textContent = 'save';
  document.querySelector('#forms').append(b);
  const line = () => { const a = getComputedStyle(b, '::after'); return a.content !== 'none' && a.visibility === 'visible'; };
  let release; const t0 = performance.now(), anim0 = document.timeline.currentTime; const run = Rekta.pending(b, new Promise((r) => { release = r; }));
  const early = line();
  // The line is shown by a CSS animation whose delay counts on the document timeline, which lags the clock after a busy thread: measure on the timeline.
  while (!line() && performance.now() - t0 < 5000) await new Promise((r) => requestAnimationFrame(r));
  const delay = Rekta.tokens.ms('--rk-duration-busy-delay'), shown = line() && document.timeline.currentTime - anim0 >= delay - 20, during = b.textContent;
  release(); await run;
  const out = { early, shown, during, going: b.getAnimations({ subtree: true }).filter((a) => a.animationName === 'rk-line-out').map((a) => a.effect.getTiming().duration).join(), label: b.textContent };
  await window.outlast(400); out.after = line();
  b.remove();
  return out;
});
ok(!lineGoes.early && lineGoes.shown && lineGoes.during === 'save…', 'a running button: the line only after busy-delay', JSON.stringify(lineGoes));
ok(lineGoes.going === '250' && !lineGoes.after && lineGoes.label === 'save', 'and it starts to go with the label, fading out over 250ms', JSON.stringify(lineGoes));
// The line is told to go by what is drawn, not by the clock: a frame can show it just before the clock passes busy-delay.
const lineEarly = await p.evaluate(async () => {
  const host = document.querySelector('.rk'), real = performance.now.bind(performance), delay = Rekta.tokens.ms('--rk-duration-busy-delay'), out = {};
  const b = document.createElement('button'); b.className = 'rk-btn'; b.type = 'button'; b.textContent = 'save';
  const r = document.createElement('div'); r.className = 'rk-region'; r.style.height = '40px'; host.append(b, r);
  for (const [name, el, part, start] of [['button', b, '::after', Rekta.pending], ['region', r, '::before', Rekta.busy]]) {
    let release; const t0 = real(); performance.now = () => Math.min(real(), t0 + delay - 5);
    const run = start(el, new Promise((done) => { release = done; }));
    while (getComputedStyle(el, part).visibility !== 'visible' && real() - t0 < 5000) await new Promise((next) => requestAnimationFrame(next));
    release(); await run; performance.now = real;
    out[name] = el.getAnimations({ subtree: true }).filter((a) => a.animationName === 'rk-line-out').length;
  }
  b.remove(); r.remove();
  return out;
});
ok(lineEarly.button === 1 && lineEarly.region === 1, 'a busy line that is drawn fades out even when the clock has not passed busy-delay', JSON.stringify(lineEarly));
// Work whose line never showed is not held up: a hidden region, two loads of one region at once, of which the first ends
// the line for both, and a box that draws no line. The delay is out of reach and the hold long, so no machine is too slow.
const heldUp = await p.evaluate(async () => {
  const root = document.documentElement.style, host = document.querySelector('.rk'), wait = (n) => new Promise((r) => { setTimeout(r, n); });
  root.setProperty('--rk-duration-busy-delay', '60s'); root.setProperty('--rk-duration-busy-min', '8s');
  const box = (cls, hidden = false) => { const el = document.createElement('div'); el.className = cls; el.style.height = '40px'; el.hidden = hidden; host.append(el); return el; };
  const held = async (el, n) => { let ended = 0; await Rekta.busy(el, wait(n).then(() => { ended = performance.now(); })); return performance.now() - ended > 4000; };
  const r = box('rk-region'), plain = box(''), away = box('rk-region', true);
  const [first, second, noLine, hidden] = await Promise.all([held(r, 10), held(r, 60), held(plain, 10), held(away, 10)]);
  for (const el of [r, plain, away]) el.remove();
  root.removeProperty('--rk-duration-busy-delay'); root.removeProperty('--rk-duration-busy-min');
  return { first, second, noLine, hidden };
});
ok(!Object.values(heldUp).some(Boolean), 'work whose busy line never showed is not held up: hidden, two loads of one region at once, a box that draws no line', JSON.stringify(heldUp));
// Every input disabled with a reason (aria-disabled) looks disabled, as a natively disabled one does (#108).
const dis = await p.evaluate(async () => {
  const rgb = (c) => { const e = document.createElement('i'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
  const grey = rgb('var(--rk-disabled)'), cs = (el, pe) => getComputedStyle(el, pe);
  const box = document.createElement('div'); box.className = 'rk-actions'; box.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;background:var(--rk-bg);padding:8px';
  box.innerHTML = '<label class="rk-switch"><input type="checkbox" checked aria-disabled="true"> sent</label>'
    + '<label class="rk-toggle"><span class="rk-toggle-label">feed</span><input type="checkbox" role="switch" checked aria-disabled="true"><span class="rk-toggle-track"></span><span class="rk-toggle-word" data-on="on" data-off="off"></span></label>'
    + '<input class="rk-input" aria-disabled="true" value="text" style="width:8em">'
    + '<select class="rk-input" aria-disabled="true" style="width:8em"><option>one</option></select>'
    + '<div class="rk-combo" style="width:10em"><input class="rk-input" aria-disabled="true"><button class="rk-combo-btn" type="button" tabindex="-1" aria-label="open"></button></div>'
    + '<div class="rk-stepper"><button type="button" data-rk-step="-1">−</button><input class="rk-input" type="number" value="3" aria-disabled="true"><button type="button" data-rk-step="1">+</button></div>'
    + '<div class="rk-slider" style="width:12em"><input class="rk-range" type="range" aria-disabled="true" value="50"><output>50</output></div>'
    + '<fieldset class="rk-segments"><label><input type="radio" name="dz" checked aria-disabled="true">one</label><label><input type="radio" name="dz" aria-disabled="true">two</label></fieldset>'
    + '<label class="rk-drop" style="width:10em"><input type="file" aria-disabled="true"><b>drop</b> files</label>';
  document.querySelector('.rk').append(box);
  const q = (s) => box.querySelector(s), st = q('.rk-stepper');
  // The slider's thumb has no computed style to read: its rule is looked up instead.
  const rules = [...document.styleSheets].flatMap((sh) => { try { return [...sh.cssRules]; } catch { return []; } });
  const stepped = Rekta.stepper(st); st.querySelector('[data-rk-step="1"]').click();
  const files = []; const zone = Rekta.drop(q('.rk-drop'), { onFiles: (f) => files.push(...f) });
  const dt = new DataTransfer(); dt.items.add(new File(['x'], 'a.txt', { type: 'text/plain' }));
  q('.rk-drop').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  const out = {
    switch: cs(q('.rk-switch')).color === grey && cs(q('.rk-switch input')).borderTopColor === grey && cs(q('.rk-switch input')).backgroundColor === grey,
    toggle: cs(q('.rk-toggle-track')).borderTopColor === grey && cs(q('.rk-toggle-track'), '::after').backgroundColor === grey && cs(q('.rk-toggle-label')).color === grey && cs(q('.rk-toggle-word')).color === grey && cs(q('.rk-toggle-track')).backgroundImage.includes(grey),
    field: cs(q('input.rk-input')).color === grey && cs(q('input.rk-input')).borderTopColor === grey,
    select: cs(q('select.rk-input')).color === grey && cs(q('select.rk-input')).borderTopColor === grey,
    combo: cs(q('.rk-combo-btn')).color === grey,
    stepper: [...st.querySelectorAll('[data-rk-step]')].every((b) => cs(b).color === grey && cs(b).borderTopColor === grey) && st.querySelector('input').value === '3',
    slider: cs(q('.rk-slider output')).color === grey && cs(q('.rk-range')).cursor === 'not-allowed'
      && rules.some((r) => /aria-disabled/.test(r.selectorText) && /slider-thumb/.test(r.selectorText) && /--rk-disabled/.test(r.style.background)),
    segments: [...box.querySelectorAll('.rk-segments > label')].every((l) => cs(l).borderTopColor === grey) && cs(q('.rk-segments > label')).backgroundColor === grey && cs(q('.rk-segments > label + label')).color === grey,
    drop: cs(q('.rk-drop')).borderTopColor === grey && cs(q('.rk-drop b')).color === grey && files.length === 0,
  };
  stepped.destroy(); zone.destroy(); box.remove();
  return out;
});
for (const [k, v] of Object.entries(dis)) ok(v, `${k} with aria-disabled looks disabled${k === 'stepper' || k === 'drop' ? ' and does not act' : ''}`, JSON.stringify(dis));
// The chosen segment lies above its neighbours: its accent frame shows at both joints (#109).
const joints = await p.evaluate(() => {
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;background:var(--rk-bg);padding:16px';
  box.innerHTML = '<fieldset class="rk-segments"><label><input type="radio" name="jz">one</label><label><input type="radio" name="jz" checked>two</label><label><input type="radio" name="jz">three</label></fieldset>';
  document.querySelector('.rk').append(box);
  const [a, b] = box.querySelectorAll('label'), r = b.getBoundingClientRect(), y = r.top + r.height / 2;
  const at = (x) => { const e = document.elementFromPoint(x, y); return e && e.closest('label'); };
  const out = { left: at(r.left + 1) === b, right: at(r.right - 1) === b, overlap: Math.round(a.getBoundingClientRect().right - r.left) };
  box.remove();
  return out;
});
ok(joints.left && joints.right && joints.overlap === 2, 'the chosen segment\'s frame lies on top at both joints', JSON.stringify(joints));
// A select's chevron is the combobox's, stroked in the text colour (#135); the caret and selected text (#136).
const writing = await p.evaluate(() => {
  const rgb = (c) => { const e = document.createElement('i'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
  const box = document.createElement('div');
  box.innerHTML = '<p>words</p><select class="rk-input"><option>daily</option></select><div class="rk-combo"><input class="rk-input" value="Berlin"><button class="rk-combo-btn" type="button" aria-label="open"></button></div>'
    + '<ul class="rk-rows" data-rk-select><li aria-selected="true"><span>picked</span></li></ul>';
  document.querySelector('.rk').append(box);
  const sel = box.querySelector('select'), input = box.querySelector('input'), ink = rgb('var(--rk-text-primary)');
  const chevron = getComputedStyle(sel).backgroundImage, text = getComputedStyle(box.querySelector('p'), '::selection'), row = getComputedStyle(box.querySelector('li span'), '::selection');
  const out = {
    stroked: (chevron.match(/linear-gradient/g) || []).length === 2 && chevron.split(ink).length === 5 && getComputedStyle(sel).backgroundSize === '4px 6px, 4px 6px',
    same: chevron === getComputedStyle(box.querySelector('.rk-combo-btn'), '::before').backgroundImage,
    selection: text.backgroundColor === rgb('var(--rk-accent)') && text.color === rgb('var(--rk-on-accent)'),
    onAccent: row.backgroundColor === rgb('var(--rk-on-accent)') && row.color === rgb('var(--rk-accent)'),
    caret: getComputedStyle(input).caretColor === getComputedStyle(input).color,
  };
  box.remove();
  return out;
});
ok(writing.stroked && writing.same, 'a select\'s chevron is the combobox\'s: two strokes in the text colour', JSON.stringify(writing));
ok(writing.selection && writing.onAccent, 'selected text takes the accent with on-accent text, turned over on an accent fill', JSON.stringify(writing));
ok(writing.caret, 'the caret is the text colour', JSON.stringify(writing));
});

// A form in a sheet: a close request asks while there is input; Escape while asking keeps editing; an untouched one closes.
block('form-in-a-sheet', 13, async () => {
const p = await open();
// An accent saved once: what the form goes back to.
await go(p, 'forms'); await p.fill('#a-name', 'sea'); await p.fill('#a-light', '#1a6680'); await p.click('#a-save'); await until(p, async () => (await toast(p)).startsWith('Accent “sea” applied'), 15000);
await p.click('#view-open'); await p.waitForTimeout(400);
const closeBtn = await p.evaluate(() => { const r = document.querySelector('#view-sheet .rk-sheet-close').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), label: document.querySelector('#view-sheet .rk-sheet-close').getAttribute('aria-label') }; });
ok(closeBtn.w === closeBtn.h && closeBtn.w >= 32 && closeBtn.label === 'close', 'the sheet has a visible way out: a square icon button with a name', JSON.stringify(closeBtn));
await p.keyboard.press('Escape');
ok(await until(p, () => p.evaluate(() => !document.querySelector('#view-sheet').open), 3000), 'an untouched form in a sheet just closes');
await p.click('#view-open'); await p.waitForTimeout(400);
await p.fill('#view-name', 'release review'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
const asked = await p.evaluate(() => { const d = document.querySelector('#view-sheet'), f = document.activeElement; return { open: d.open, asking: d.hasAttribute('data-rk-asking'), focus: f.textContent, field: document.querySelector('#view-name').getClientRects().length }; });
ok(asked.open && asked.asking && asked.focus === 'keep editing' && asked.field === 0, 'with input, Escape asks in the sheet, "keep editing" first', JSON.stringify(asked));
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
ok(await p.evaluate(() => { const d = document.querySelector('#view-sheet'); return d.open && !d.hasAttribute('data-rk-asking') && document.activeElement.id === 'view-name' && document.activeElement.value === 'release review'; }), 'Escape while it asks keeps editing, focus back in the field');
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
const third = await p.evaluate(() => { const d = document.querySelector('#view-sheet'); return { open: d.open, asking: d.hasAttribute('data-rk-asking'), value: document.querySelector('#view-name').value }; });
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
ok(third.open && third.asking && third.value === 'release review' && await p.evaluate(() => document.querySelector('#view-sheet').open), 'a third and fourth Escape ask and keep editing; the sheet never closes without asking', JSON.stringify(third));
await p.click('#view-sheet .rk-sheet-close'); await p.waitForTimeout(200);
ok((await p.getAttribute('#view-sheet .rk-sheet-ask .rk-btn:not(.rk-btn--primary)', 'data-status')) === 'error', '"discard changes" is the destructive button');
await p.click('#view-sheet .rk-sheet-ask .rk-btn:not(.rk-btn--primary)');
ok(await until(p, () => p.evaluate(() => !document.querySelector('#view-sheet').open), 3000), 'the close button asks too, and discarding closes');
await p.fill('#a-name', 'sea-2');
await go(p, 'overview');
await p.click('#tile-notes'); await p.waitForTimeout(400);
ok((await sheetTitle(p)) === 'Leave without saving?', 'leaving with changes asks', await sheetTitle(p));
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
ok(await visible(p, 'home') && (await p.inputValue('#a-name')) === 'sea-2', 'Escape keeps editing');
await p.click('#tile-notes'); await p.waitForTimeout(400); await p.click('dialog[open] button[value=ok]');
ok(await arrived(p, 'notes') && (await p.inputValue('#a-name')) === 'sea', 'discard leaves and puts the form back', await p.inputValue('#a-name'));
await p.keyboard.press('Escape'); await p.waitForTimeout(TURN);
await go(p, 'feedback');
await p.check('#s-readonly'); await p.waitForTimeout(300);
await go(p, 'forms');
await p.click('#a-save'); await p.waitForTimeout(1200);
ok((await text(p, '.rk-errors > p')).startsWith('Could not apply: maintenance'), 'the server says no to the whole form', await text(p, '.rk-errors > p'));
await go(p, 'feedback'); await p.uncheck('#s-readonly'); await p.waitForTimeout(600);
});

// Inputs: build a tile with a select, a stepper, segments and a toggle; a combobox; the text size; a date; files.
block('inputs', 11, async () => {
const p = await open();
await go(p, 'inputs');
await p.selectOption('#b-status', 'error'); await p.waitForTimeout(100);
ok((await p.getAttribute('#built', 'data-status')) === 'error' && (await text(p, '#built .rk-tile-word')) === 'failed', 'a select sets the tile');
await p.click('.rk-stepper [data-rk-step="1"]'); await p.waitForTimeout(100);
ok((await p.inputValue('#b-value')) === '13' && (await text(p, '#built .rk-stat b')) === '13', 'the stepper steps');
await p.fill('#b-value', '999'); await p.dispatchEvent('#b-value', 'input');
ok((await p.getAttribute('.rk-stepper [data-rk-step="1"]', 'aria-disabled')) === 'true', 'the stepper says when its limit is reached');
await p.click('#builder .rk-segments label:nth-child(3)'); await p.waitForTimeout(100);
ok(await p.evaluate(() => document.querySelector('#built').matches('.rk-w2.rk-h2')), 'segments choose the size');
// Toggle buttons: pressed in ink like a chosen segment, not pressed a quiet button; icon beside the word, the
// state word below; a press switches at once (#140).
const quick = () => p.evaluate(() => {
  const rgb = (c) => { const e = document.createElement('i'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
  const [on, off] = document.querySelectorAll('#quick .rk-btn'), word = on.querySelector('span'), state = on.querySelector('.rk-btn-state');
  const icon = on.querySelector('svg').getBoundingClientRect(), w = word.getBoundingClientRect(), st = state.getBoundingClientRect();
  return {
    pressed: on.getAttribute('aria-pressed'), state: getComputedStyle(state, '::before').content,
    on: getComputedStyle(on).backgroundColor === rgb('var(--rk-text-primary)') && getComputedStyle(on).color === rgb('var(--rk-bg)') && getComputedStyle(on).borderTopColor === rgb('var(--rk-text-primary)'),
    off: getComputedStyle(off).borderTopColor === 'rgba(0, 0, 0, 0)' && getComputedStyle(off).color === rgb('var(--rk-text-quiet)') && getComputedStyle(off).backgroundColor === 'rgba(0, 0, 0, 0)',
    beside: icon.right <= w.left, below: st.top >= w.top + 8 && st.left === w.left,
  };
});
const q0 = await quick();
ok(q0.on && q0.off, 'a toggle button: pressed stands in ink, not pressed is quiet', JSON.stringify(q0));
ok(q0.beside && q0.below && q0.state === '"on"', 'its icon beside the word, the state word below', JSON.stringify(q0));
await p.click('#quick .rk-btn'); await p.waitForTimeout(100);
const q1 = await quick();
ok(q1.pressed === 'false' && q1.state === '"off"', 'a press switches it at once; the state word follows', JSON.stringify(q1));
await p.click('#quick .rk-btn'); await p.waitForTimeout(100);
// The accent only on the primary button and the focus ring: checked controls stand in ink with the ground on them,
// with a named accent too.
{
  const sparse = await p.evaluate(() => {
    Rekta.prefs.set('accent', 'teal', { remember: false });
    const rgb = (c) => { const e = document.createElement('i'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
    const host = document.createElement('div');
    host.className = 'rk';
    host.innerHTML = '<label class="rk-switch"><input type="checkbox" checked> a</label><div class="rk-segments"><label><input type="radio" name="sparse" checked>a</label><label><input type="radio" name="sparse">b</label></div>'
      + '<button class="rk-btn rk-btn--primary" type="button">go</button><button class="rk-btn" type="button" aria-pressed="true">on</button>';
    document.body.append(host);
    const box = host.querySelector('.rk-switch input'), seg = host.querySelector('.rk-segments > label'), [primary, pressed] = host.querySelectorAll('.rk-btn');
    const ink = rgb('var(--rk-text-primary)'), ground = rgb('var(--rk-bg)'), accent = rgb('var(--rk-accent)');
    const out = {
      teal: accent !== ink, box: getComputedStyle(box).backgroundColor === ink,
      segment: getComputedStyle(seg).backgroundColor === ink && getComputedStyle(seg).color === ground,
      pressed: getComputedStyle(pressed).backgroundColor === ink && getComputedStyle(pressed).color === ground,
      primary: getComputedStyle(primary).backgroundColor === accent, focus: rgb('var(--rk-focus)') === accent,
    };
    host.remove(); Rekta.prefs.set('accent', 'product', { remember: false });
    return out;
  });
  ok(Object.values(sparse).every(Boolean), 'a named accent fills only the primary button and draws the focus ring; a checked box, a chosen segment and a pressed toggle button stand in ink', JSON.stringify(sparse));
}
await p.click('#builder .rk-toggle'); await p.waitForTimeout(100);
ok((await p.getAttribute('#b-spark', 'role')) === 'switch' && !!(await p.$('#built .rk-spark')), 'a toggle is a switch; it adds a sparkline at once');
await p.selectOption('#b-status', 'success'); await p.waitForTimeout(100);
ok(!(await p.$('#built .rk-spark')), 'a done tile drops its sparkline: stillness means done');
await p.selectOption('#b-status', 'info'); await p.waitForTimeout(100);
ok((await p.evaluate(() => getComputedStyle(document.querySelector('#builder .rk-toggle-word'), '::before').content)) === '"on"', 'the toggle says its state in a word');
await p.click('#find-token'); await p.keyboard.type('focus'); await p.waitForTimeout(150);
ok((await p.getAttribute('#find-token', 'aria-expanded')) === 'true' && (await p.evaluate(() => document.querySelector(`#${document.querySelector('#find-token').getAttribute('aria-activedescendant')}`).textContent)).startsWith('--rk-focus'), 'the combobox filters as you type');
await p.keyboard.press('Enter'); await p.waitForTimeout(100);
ok((await p.inputValue('#find-token')) === '--rk-focus' && (await text(p, '#find-hint')).startsWith('var(--rk-accent)'), 'Enter chooses; the hint shows the value', await text(p, '#find-hint'));
await p.fill('#find-token', 'nonsense'); await p.keyboard.press('Tab'); await p.waitForTimeout(100);
ok((await p.inputValue('#find-token')) === '--rk-focus', 'leaving with other text puts the choice back');
await p.focus('#find-token'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
ok((await p.inputValue('#find-token')) === '' && await visible(p, 'home'), 'Escape closes, then clears, and never goes back');
await p.focus('#text-size'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(100);
ok((await p.evaluate(() => document.documentElement.style.fontSize)) === '112.5%' && (await text(p, '.rk-slider output')) === '112.5%', 'the slider sets the text size');
await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(100);
ok(/^In 3 days, at 09:00\.$/.test(await text(p, '#when-hint')), 'a date in the browser’s own picker', await text(p, '#when-hint'));
await p.setInputFiles('#drop input', [{ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }, { name: 'huge.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(5 * 1024 * 1024) }]);
await p.waitForTimeout(400);
ok((await p.evaluate(() => [...document.querySelectorAll('#files li .rk-tag')].map((t) => t.textContent).sort().join())) === 'active,failed' || (await p.evaluate(() => [...document.querySelectorAll('#files li .rk-tag')].map((t) => t.textContent).sort().join())) === 'done,failed', 'files: one uploads, one is too large');
await p.waitForTimeout(1500);
ok((await p.evaluate(() => [...document.querySelectorAll('#files li .rk-tag')].map((t) => t.textContent).sort().join())) === 'done,failed', 'and the upload finishes');
await p.screenshot({ path: join(shots, 'inputs.png') });
});

const startLayout = (pg) => pg.evaluate(async () => {
  const out = {};
  for (const dir of ['ltr', 'rtl']) for (const mark of ['drawn', 'none']) {
    const box = document.createElement('div'); box.dir = dir; box.style.cssText = 'position:fixed;left:0;top:0;width:500px;height:600px;z-index:-1';
    box.innerHTML = '<div class="rk-busy-large rk-busy-large--start" role="progressbar" aria-labelledby="t-bs-w"><span class="rk-busy-large-mark" aria-hidden="true" style="height:200px">' + (mark === 'drawn' ? '<i style="display:block;width:40px;height:40px;margin:100px auto 0;background:currentColor"></i>' : '') + '</span><span class="rk-busy-large-word" id="t-bs-w">starting up</span></div>';
    document.body.append(box);
    const line = box.firstElementChild, area = line.firstElementChild, word = line.lastElementChild, pseudo = getComputedStyle(line, '::before');
    const anim = line.getAnimations({ subtree: true }).find((a) => a.animationName === 'rk-busy'); anim.pause();
    const at = (n) => { anim.currentTime = n; return parseFloat(getComputedStyle(line, '::before').backgroundPositionX); };
    const br = box.getBoundingClientRect(), ar = area.getBoundingClientRect(), wr = word.getBoundingClientRect(), rng = document.createRange();
    rng.selectNodeContents(word); const tr = rng.getBoundingClientRect();
    const rows = getComputedStyle(line).gridTemplateRows.split(' ').map(parseFloat);
    out[dir + ' ' + mark] = { pad: Math.round(br.bottom - wr.bottom), wordCentred: Math.abs(tr.left + tr.width / 2 - (br.left + br.width / 2)) <= 1,
      areaTop: Math.round(ar.top - br.top), areaHeight: Math.round(ar.height), areaWide: Math.round(ar.width),
      rowAboveLine: rows[0], rowOfLine: Math.round(rows[1]), freeBetween: Math.round(wr.top - ar.bottom), centred: pseudo.alignSelf === 'center' && pseudo.gridRowStart === '2' && pseudo.position === 'static',
      height: pseudo.height, track: pseudo.width, left: Math.round(parseFloat(pseudo.marginLeft)), size: pseudo.backgroundSize.split(' ')[0], dirOk: at(100) < at(1000), curve: anim.effect.getTiming().easing, role: line.getAttribute('role') };
    box.remove();
  }
  return out;
});
const startOk = (s, pad) => Object.values(s).length === 4 && Object.values(s).every((x) => x.pad === pad && x.wordCentred && x.areaTop === 0 && x.areaHeight === 200 && x.areaWide === 500 && x.rowAboveLine === 200 && x.rowOfLine === x.freeBetween && x.centred
  && x.height === '8px' && x.track === '400px' && x.left === 50 && x.size === '30%' && x.dirOk && x.curve === 'linear' && x.role === 'progressbar')
  && ['ltr', 'rtl'].every((d) => JSON.stringify({ ...s[d + ' drawn'] }) === JSON.stringify({ ...s[d + ' none'] }));
// Data: charts in ink and grey, a tooltip at each point, a table; meters; progress; the dots.
block('data', 6, async () => {
const p = await open();
await go(p, 'data');
ok(await p.evaluate(() => document.querySelectorAll('#chart-line .rk-line').length === 2 && document.querySelectorAll('#chart-bars .rk-bar').length === 7), 'a line chart with two series, a bar chart with seven bars');
ok(await p.evaluate(() => { const s = getComputedStyle(document.querySelector('#chart-line .rk-line.rk-s0')).stroke, probe = document.createElement('i'); probe.style.color = 'var(--rk-text-primary)'; document.body.appendChild(probe); const c = getComputedStyle(probe).color; probe.remove(); return s === c; }), 'the first series is ink');
ok(!(await p.evaluate(() => document.querySelector('#chart-line .rk-legend').hidden)) && (await p.evaluate(() => document.querySelector('#chart-bars .rk-legend').hidden)), 'two series get a legend, one does not');
const lb = await (await p.$('#chart-line svg')).boundingBox();
await p.mouse.move(lb.x + lb.width * 0.5, lb.y + lb.height * 0.5); await p.waitForTimeout(200);
ok(!!(await p.$('#chart-line .rk-chart-cross')) && (await p.evaluate(() => document.querySelector('.rk-tip').matches(':popover-open') && / · these two weeks \d+ · the two before \d+$/.test(document.querySelector('.rk-tip').textContent))), 'the pointer shows a crosshair and every value at that point', await p.evaluate(() => document.querySelector('.rk-tip').textContent));
await p.mouse.move(5, 5); await p.waitForTimeout(100);
await p.focus('#chart-bars svg'); await p.keyboard.press('Home'); await p.waitForTimeout(150);
ok((await p.evaluate(() => document.querySelector('#chart-bars .rk-sr').textContent)) === 'Mon · 412 min' && (await p.evaluate(() => document.querySelectorAll('#chart-bars [data-rk-hot]').length)) === 1, 'Home on a focused chart reads the first value, to screen readers too', await p.evaluate(() => document.querySelector('#chart-bars .rk-sr').textContent));
await p.keyboard.press('ArrowRight'); await p.waitForTimeout(100);
ok((await p.evaluate(() => document.querySelector('#chart-bars .rk-sr').textContent)) === 'Tue · 468 min', '→ reads the next');
await p.click('.chart-head .rk-segments label:nth-child(3)'); await p.waitForTimeout(300);
ok((await p.evaluate(() => document.querySelectorAll('#chart-bars .rk-bar').length)) === 6 && (await p.evaluate(() => document.querySelector('#chart-bars .rk-chart-value').textContent)) === '12.6K min', 'segments redraw the bars; the peak is labelled, compactly');
await p.click('#chart-line .rk-chart-table summary'); await p.waitForTimeout(100);
ok((await p.evaluate(() => document.querySelectorAll('#chart-line .rk-chart-table tbody tr').length)) === 14, 'every chart shows its numbers as a table');
ok((await p.evaluate(() => getComputedStyle(document.querySelector('.rk-meter[data-status=error]'), '::before').width)) === (await p.evaluate(() => getComputedStyle(document.querySelector('.rk-meter[data-status=error]')).width)), 'a full meter is full');
ok(await p.evaluate(() => { const m = document.querySelector('.rk-meter[data-status=warning]'), f = getComputedStyle(m, '::before').backgroundColor, probe = document.createElement('i'); probe.style.color = 'var(--rk-status-warning-full)'; document.body.appendChild(probe); const c = getComputedStyle(probe).color; probe.remove(); return f === c; }), 'a meter takes a status colour only when its value means one');
await watchFor(p, () => !document.querySelector('#dots').hidden && getComputedStyle(document.querySelector('#dots i')).animationName === 'rk-dots');
await p.click('#signin');
ok(await cameUp(p), 'the dots fly while a sign-in blocks');
ok(await until(p, async () => (await p.evaluate(() => document.querySelector('#dots').hidden)) && (await toast(p)) === 'Signed in.', 15000), 'and stop when it is done');
// The busy line, the dots and the (deprecated) beads move by their tokens (motion.busy, motion.dots, motion.beads).
const waits = await p.evaluate(() => {
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:500px;z-index:-1';
  box.innerHTML = '<progress class="rk-progress"></progress><div class="rk-dots"><i></i><i></i><i></i><i></i><i></i></div><div class="rk-dots rk-dots--beads"><i></i><i></i><i></i></div>';
  document.body.append(box);
  const [bar, dots, beads] = box.children, s = getComputedStyle(bar), d = getComputedStyle(dots.children[1]), b = getComputedStyle(beads.children[2]);
  const out = { size: s.backgroundSize.split(',')[0], from: bar.getAnimations()[0] && bar.getAnimations()[0].effect.getKeyframes()[0].backgroundPosition, dots: `${d.animationDelay} ${d.animationTimingFunction}`, beads: `${b.animationName} ${b.animationDelay} ${b.animationTimingFunction} ${b.width}`, count: beads.children.length };
  box.remove();
  return out;
});
ok(/^calc\(30%\)$|^30%/.test(waits.size) && waits.dots === '0.168s cubic-bezier(0.24, 0.21, 0.15, 1)' && waits.beads === 'rk-beads 0.96s cubic-bezier(0.24, 0.21, 0.15, 1) 6px', 'the busy segment, the dots and the deprecated beads take their tokens', JSON.stringify(waits));

// The large busy line at the start of a device (data.md "Progress"): the mark's area stays where the host put it, drawn or
// not; the word stands centred at the bottom edge, the page padding above it; the line runs between the area's lower edge
// and the word's upper edge, centred in the space between, left to right in both directions. A pseudo-element has no box
// to measure: its row's resolved size and its centring in that row place it. `pad` is the viewport's page padding.

// The large busy line (data.md "Progress"): a line busy-large-track of the width, space-s thick, the word space-l above it
// in the size of a navigation title, the busy line's segment passing from the left to the right, also in a right-to-left host.
const large = await p.evaluate(async () => {
  const out = {};
  for (const dir of ['ltr', 'rtl']) {
    const box = document.createElement('div'); box.dir = dir; box.style.cssText = 'position:fixed;left:0;top:200px;width:500px;z-index:-1';
    box.innerHTML = '<div class="rk-busy-large" role="progressbar" aria-labelledby="t-bl-w"><span class="rk-busy-large-word" id="t-bl-w">starting up</span></div>';
    document.body.append(box);
    const line = box.firstElementChild, word = line.firstElementChild, pseudo = getComputedStyle(line, '::before');
    const anim = line.getAnimations({ subtree: true }).find((a) => a.animationName === 'rk-busy'); anim.pause();
    const at = (t) => { anim.currentTime = t; return parseFloat(getComputedStyle(line, '::before').backgroundPositionX); };
    const probe = document.createElement('span'); probe.style.fontSize = 'var(--rk-font-size-nav)'; box.append(probe);
    const wr = word.getBoundingClientRect(), lr = line.getBoundingClientRect(), rng = document.createRange(); rng.selectNodeContents(word);
    const tr = rng.getBoundingClientRect(), flat = (el, pe) => ['transform', 'scale', 'rotate', 'translate'].every((k) => getComputedStyle(el, pe)[k] === 'none');
    out[dir] = { height: getComputedStyle(line).height, track: pseudo.width, size: pseudo.backgroundSize.split(' ')[0], gap: Math.round(lr.top - wr.bottom), centred: Math.abs(tr.left + tr.width / 2 - (lr.left + lr.width / 2)) <= 1, role: line.getAttribute('role'), name: document.getElementById(line.getAttribute('aria-labelledby')).textContent, flat: flat(line) && flat(line, '::before') && flat(word), nav: getComputedStyle(word).fontSize === getComputedStyle(probe).fontSize, light: getComputedStyle(word).fontWeight, from: at(100), to: at(1000), curve: anim.effect.getTiming().easing, duration: anim.effect.getTiming().duration };
    box.remove();
  }
  return out;
});
ok(['ltr', 'rtl'].every((d) => large[d].height === '8px' && large[d].track === '400px' && large[d].size === '30%' && large[d].gap === 32 && large[d].centred && large[d].flat && large[d].role === 'progressbar' && large[d].name === 'starting up' && large[d].nav && large[d].light === '300' && large[d].to > large[d].from && large[d].curve === 'linear' && large[d].duration === 1200),
  'the large busy line is a progressbar named by its word, 8px thick over 0.8 of the width, the word 32px above, its text centred, in nav size, and the line runs left to right without any mirroring in both directions', JSON.stringify(large));

const startSound = await startLayout(p);
ok(startOk(startSound, 48), 'the large busy line at the start of a device: the mark\'s area keeps its place and height drawn or empty, the word stands centred with space-xl above the bottom edge, the line is centred between the area and the word, 8px thick over 0.8 of the width, running left to right in both directions, and nothing differs without a mark', JSON.stringify(startSound));

// The documented example, copied from data.md as it stands, in a box of fixed height: the mark's area has the height it states.
const startDoc = readFileSync(join(root, 'docs/data.md'), 'utf8').match(/```html\n(<div class="rk-busy-large rk-busy-large--start"[\s\S]*?)\n```/);
const startDocArea = startDoc && await p.evaluate((html) => {
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:500px;height:600px;z-index:-1'; box.innerHTML = html; document.body.append(box);
  const area = box.querySelector('.rk-busy-large-mark'), out = { stated: area.style.height, height: area.getBoundingClientRect().height, rem: parseFloat(getComputedStyle(document.documentElement).fontSize) };
  box.remove();
  return out;
}, startDoc[1]);
ok(startDocArea && startDocArea.stated !== '' && !startDocArea.stated.endsWith('%') && startDocArea.height === parseFloat(startDocArea.stated) * (startDocArea.stated.endsWith('rem') ? startDocArea.rem : 1) && startDocArea.height > 0, 'the large busy line at the start of a device: the example in data.md gives the mark\'s area the height it states', JSON.stringify(startDocArea));

// What fell stays for one release: a radio in a .rk-switch is still a ring, and a checked one still has its dot.
ok(await p.evaluate(() => {
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;z-index:-1';
  box.innerHTML = '<label class="rk-switch"><input type="radio" name="t-dep" checked> a</label>'; document.body.append(box);
  const c = getComputedStyle(box.querySelector('input'));
  const out = c.borderRadius === '50%' && /radial-gradient/.test(c.backgroundImage);
  box.remove();
  return out;
}), 'the deprecated radio of .rk-switch still draws its ring and dot');
});

// Look: prefs, density, motion, the accent slot.
block('look', 11, async () => {
const p = await open();
await go(p, 'look');
await p.check('input[name=theme][value=dark]'); await p.selectOption('#accent-select', 'teal');
await p.waitForFunction(() => document.documentElement.dataset.theme === 'dark' && getComputedStyle(document.documentElement).getPropertyValue('--rk-accent').trim() === '#0b9695', null, { timeout: 5000 }).catch(() => {});
ok((await p.evaluate(() => document.documentElement.dataset.theme)) === 'dark' && (await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--rk-accent').trim())) === '#0b9695', 'theme dark, the named accent teal in dark', await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--rk-accent').trim()));
await p.screenshot({ path: join(shots, 'dark-teal.png') });
// Named accents (#151): each pair as tokens/rekta.accents.json has it, in each theme and contrast set, over a
// product's own accent; product goes back to it.
const named = await p.evaluate(async () => {
  const root = document.documentElement, { accents } = JSON.parse(document.querySelector('#themes-data').textContent), out = { bad: [] };
  const was = { theme: root.dataset.theme, contrast: root.dataset.contrast, accent: root.dataset.accent };
  const own = document.createElement('style'); own.textContent = ':root { --rk-accent: #7a2a8c; --rk-on-accent: #ffffff; }'; document.head.append(own);
  const read = (n) => getComputedStyle(root).getPropertyValue(`--rk-${n}`).trim();
  for (const [name, a] of Object.entries(accents)) for (const theme of ['light', 'dark', 'light-contrast', 'dark-contrast']) {
    root.dataset.theme = theme.startsWith('dark') ? 'dark' : 'light';
    if (theme.endsWith('contrast')) root.dataset.contrast = 'more'; else delete root.dataset.contrast;
    Rekta.prefs.set('accent', name, { remember: false });
    if (read('accent') !== a[theme].accent || read('on-accent') !== a[theme]['on-accent']) out.bad.push(`${name} ${theme}: ${read('accent')} ${read('on-accent')}`);
  }
  root.dataset.theme = 'light'; delete root.dataset.contrast;
  Rekta.prefs.set('accent', 'product', { remember: false });
  out.product = read('accent'); out.attr = root.hasAttribute('data-accent');
  own.remove();
  Object.entries(was).forEach(([k, v]) => { if (v === undefined) delete root.dataset[k]; else root.dataset[k] = v; });
  return out;
});
ok(!named.bad.length && named.product === '#7a2a8c' && !named.attr, 'a named accent sets its pair in every theme and contrast set, over the product\'s own; product goes back to it', JSON.stringify(named));
// Content fills (#157): an opted-in set without a status takes them, ink and secondary text at AA on each; a status
// tile in the set, the switch off, or more contrast make the whole set plain.
const fills = await p.evaluate(() => {
  const root = document.documentElement, was = root.dataset.contrast;
  const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const rgb = (c) => { const e = document.createElement('i'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
  const names = ['teal', 'steel', 'violet', 'plum', 'rose'];
  const set = document.createElement('div'); set.className = 'rk-tiles'; set.dataset.rkFills = 'content';
  set.innerHTML = names.map((n) => `<div class="rk-tile" data-rk-fill="${n}"><span class="rk-stat"><b>1</b><span>app</span></span><span class="rk-meta">m</span></div>`).join('') + '<div class="rk-tile"><b>plain</b></div>';
  document.querySelector('#colour').append(set);
  const tiles = [...set.children], bg = (t) => getComputedStyle(t).backgroundColor, surface = rgb('var(--rk-surface)');
  tiles.forEach((t) => { t.style.transition = 'none'; });   /* the fill as it is, not on its way */
  const out = {
    on: names.every((n, i) => bg(tiles[i]) === rgb(`var(--rk-content-${n})`) && bg(tiles[i]) !== surface) && bg(tiles[5]) === surface,
    low: Math.min(...tiles.slice(0, 5).flatMap((t) => [...t.querySelectorAll('b, .rk-stat span, .rk-meta')].map((e) => ratio(getComputedStyle(e).color, bg(t))))),
  };
  set.dataset.rkFills = 'plain'; out.plain = tiles.every((t) => bg(t) === surface);
  set.dataset.rkFills = 'content'; tiles[5].dataset.status = 'error';
  out.withStatus = tiles.slice(0, 5).every((t) => bg(t) === surface) && bg(tiles[5]) === rgb('var(--rk-status-error-tile)');
  delete tiles[5].dataset.status; root.dataset.contrast = 'more';
  out.contrast = tiles.slice(0, 5).every((t) => bg(t) === rgb('var(--rk-surface)'));
  if (was === undefined) delete root.dataset.contrast; else root.dataset.contrast = was;
  set.remove();
  return out;
});
ok(fills.on && fills.low >= 4.5, 'content fills: an opted-in set without a status takes them, every text on them at AA', JSON.stringify(fills));
ok(fills.plain && fills.withStatus && fills.contrast, 'one switch, a status tile in the set, or more contrast: the whole set is plain', JSON.stringify(fills));
ok(await p.evaluate(() => { const s = document.querySelector('#launcher'); return s.dataset.rkFills === 'content' && getComputedStyle(s.firstElementChild).backgroundColor !== getComputedStyle(s.lastElementChild).backgroundColor; }), 'the showcase\'s launcher shows content fills');
// An accent surface (#154): the accent with on-accent words; secondary text, a primary button turned over and a
// focus ring all read on it, in light and under more contrast with a named accent.
const surf = await p.evaluate(() => {
  const root = document.documentElement, was = { contrast: root.dataset.contrast, accent: root.dataset.accent };
  const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const rgb = (c) => { const e = document.createElement('i'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
  const s = document.createElement('header'); s.className = 'rk-accent-surface';
  s.innerHTML = '<h2 class="rk-title">welcome</h2><p class="rk-meta">since 9:00</p><p class="rk-facts">3 new</p><button class="rk-btn rk-btn--primary" type="button">start</button><button class="rk-btn" type="button">later</button>';
  document.querySelector('#colour').append(s);
  s.querySelectorAll('.rk-btn').forEach((b) => { b.style.transition = 'none'; });
  const measure = () => {
    const fill = getComputedStyle(s).backgroundColor, [, meta, facts, primary, plain] = s.children, ps = getComputedStyle(primary);
    return {
      fill: fill === rgb('var(--rk-accent)'), words: getComputedStyle(s).color === rgb('var(--rk-on-accent)'),
      low: Math.min(...[s.firstElementChild, meta, facts, plain].map((e) => ratio(getComputedStyle(e).color, fill))),
      turned: ps.backgroundColor === rgb('var(--rk-on-accent)') && ps.color === rgb('var(--rk-accent)'),
    };
  };
  const out = { now: measure() };
  root.dataset.accent = 'rose'; root.dataset.contrast = 'more'; out.more = measure();
  Object.entries(was).forEach(([k, v]) => { if (v === undefined) delete root.dataset[k]; else root.dataset[k] = v; });
  s.remove();
  return out;
});
ok(surf.now.fill && surf.now.words && surf.now.turned && surf.now.low >= 4.5 && surf.more.turned && surf.more.low >= 7, 'an accent surface: on-accent words at 4.5:1 (7:1 under more contrast), a primary button turned over', JSON.stringify(surf));
const btnH = () => p.evaluate(() => Math.round(document.querySelector('#reset').getBoundingClientRect().height));
ok((await btnH()) === 32, 'fine pointer: compact controls', await btnH());
await p.check('input[name=density][value=comfortable]'); await p.waitForTimeout(200);
ok((await btnH()) === 44, 'comfortable: 44px controls', await btnH());
const fade = await p.evaluate(async () => {           /* Rekta's view-transition timing only while its own runs */
  const root = document.documentElement, done = Rekta.crossfade(() => {}), during = root.hasAttribute('data-rk-crossfade');
  await done;
  return { during, after: root.hasAttribute('data-rk-crossfade'), vt: typeof document.startViewTransition === 'function' };
});
ok(!fade.vt || (fade.during && !fade.after), 'the root carries data-rk-crossfade only while Rekta cross-fades', JSON.stringify(fade));
await p.check('input[name=density][value=auto]'); await p.check('input[name=theme][value=system]'); await p.selectOption('#accent-select', 'product');
ok((await p.evaluate(() => JSON.parse(localStorage.getItem('rekta-prefs')).theme)) === 'system', 'prefs remembered');
});

// Sheet: the shading cancels; reset.
block('sheet-answers', 5, async () => {
const p = await open();
await p.click('#reset'); await p.waitForTimeout(300);
ok((await p.evaluate(() => getComputedStyle(document.documentElement).overflow)) === 'hidden', 'the page behind a sheet does not scroll');
await p.mouse.click(700, 850);
ok(await until(p, () => p.evaluate(() => !document.querySelector('#sheet').open), 3000), 'a tap on the shading cancels');
await p.click('#reset'); await p.waitForTimeout(300); await p.click('#sheet button[value=reset]');
ok(await until(p, async () => (await toast(p)).startsWith('Demo reset') && (await text(p, '#presses')) === '0', 15000), 'reset restores the demo');
// The answer is given as a sheet starts to leave: a tap on the shading while it leaves changes no answer, asks nothing,
// and only ends the leaving at once; focus comes back once it has gone. A long duration-quick keeps it leaving while
// the pointer gets there, on a busy runner too.
await p.evaluate(() => {
  document.documentElement.style.setProperty('--rk-duration-quick', '6000ms');
  const b = document.createElement('button'); b.id = 'fx-opener'; b.textContent = 'opener'; document.querySelector('.rk').append(b); b.focus();
  window.fxAnswer = 'none'; Rekta.confirm({ title: 'Archive 3 builds?' }).then((v) => { window.fxAnswer = v; });
  window.fxShadeIn = document.getAnimations().some((a) => a.effect && a.effect.pseudoElement === '::backdrop' && a.animationName === 'rk-shade-in');
});
await p.waitForTimeout(1700);
await p.click('dialog[open] button[value="ok"]');
const leavingNow = await p.evaluate(() => { const d = [...document.querySelectorAll('dialog')].find((x) => x.open); return { leaving: !!d && d.getAttribute('data-rk-phase') === 'leaving', focusIn: !!d && d.contains(document.activeElement) }; });
await p.mouse.click(700, 850); await p.waitForTimeout(100);
const shut = await p.evaluate(() => ({ answer: window.fxAnswer, open: [...document.querySelectorAll('dialog')].some((x) => x.open), focus: document.activeElement.id, shadeIn: window.fxShadeIn }));
ok(shut.shadeIn, 'the shading fades in with the sheet');
ok(leavingNow.leaving && leavingNow.focusIn && shut.answer === true && !shut.open, 'ok, then a tap on the shading while it leaves: still ok, gone at once', JSON.stringify({ ...leavingNow, ...shut }));
ok(shut.focus === 'fx-opener', 'focus comes back once the sheet has gone', shut.focus);
// With input to lose: a close request while it leaves asks nothing and keeps the first answer.
const dirtyLeave = await p.evaluate(async () => {
  const wait = (t) => new Promise((r) => setTimeout(r, t));
  const d = document.createElement('dialog'); d.className = 'rk-sheet';
  d.innerHTML = '<form method="dialog"><h2 class="rk-group">Edit</h2><input value="changed"><p class="rk-actions"><button class="rk-btn" value="cancel">cancel</button><button class="rk-btn" value="save">save</button></p></form>';
  document.querySelector('.rk').append(d);
  const s = Rekta.sheet(d, { dirty: () => true });
  d.showModal(); await wait(1700);
  d.querySelector('button[value="save"]').click(); await wait(50);
  const leaving = d.getAttribute('data-rk-phase') === 'leaving';
  d.querySelector('button[value="cancel"]').click(); await wait(50);
  const out = { leaving, asked: !!d.querySelector('.rk-sheet-ask'), open: d.open, value: d.returnValue };
  s.destroy(); d.remove(); document.getElementById('fx-opener').remove();
  document.documentElement.style.removeProperty('--rk-duration-quick');
  return out;
});
ok(dirtyLeave.leaving && !dirtyLeave.asked && !dirtyLeave.open && dirtyLeave.value === 'save', 'a close request while a dirty sheet leaves asks nothing and keeps its answer', JSON.stringify(dirtyLeave));
});

// What leaves is decided (states.md, "Layers"): from the first moment a sheet takes no key and no press, the page behind
// takes presses, and all that waits for its end (its close event, the focus) still does.
block('sheet-leaving', 9, async () => {
  const page = '<button class="rk-btn" id="opener">open</button><button class="rk-btn" id="behind" style="position:absolute;left:40px;top:600px">behind</button><div style="height:2000px"></div>'
    + '<dialog class="rk-sheet" id="s" aria-labelledby="t"><form method="dialog"><h2 class="rk-group" id="t">Delete 12 runs?</h2><div id="long" style="height:60px;overflow:auto"><p style="height:400px">long</p></div><p class="rk-actions"><button class="rk-btn rk-btn--primary" value="cancel" id="no">keep</button><button class="rk-btn" value="ok" id="yes">delete</button></p></form></dialog>';
  for (const [name, viewport, side] of [['a sheet', { width: 1280, height: 800 }, false], ['a side panel', { width: 1280, height: 800 }, true], ['a sheet at the bottom edge', { width: 390, height: 844 }, false]]) {
    let p;
    const ready = async () => { p = await bare(page, { viewport }); await p.evaluate((side) => {
      const d = document.getElementById('s'); d.classList.toggle('rk-sheet--side', side); Rekta.sheet(d);
      window.log = []; const note = (what) => window.log.push(what);
      d.addEventListener('close', () => note(`close ${d.returnValue}`)); d.addEventListener('click', (e) => { if (e.target.id === 'yes') note('yes'); });
      document.getElementById('behind').addEventListener('click', () => note('behind')); document.addEventListener('focusin', (e) => note(`focus ${e.target.id}`));
      document.getElementById('opener').addEventListener('click', () => d.showModal());
    }, side); };
    await ready();
    const slow = (on) => p.evaluate((v) => ['quick', 'small'].forEach((n) => (v ? document.documentElement.style.setProperty(`--rk-duration-${n}`, '30000ms') : document.documentElement.style.removeProperty(`--rk-duration-${n}`))), on);
    const comes = async () => { await p.focus('#opener'); await p.keyboard.press('Enter'); await p.waitForTimeout(900); await p.focus('#yes'); await slow(true); await p.evaluate(() => { document.getElementById('long').scrollTop = 90; window.log = []; }); };
    const see = () => p.evaluate(() => { const d = document.getElementById('s'), r = d.getBoundingClientRect(), o = getComputedStyle(d); return { open: d.open, modal: d.matches(':modal'), popover: d.hasAttribute('popover'), phase: d.dataset.rkPhase || '', focus: document.activeElement.id, log: window.log.join(), answer: d.returnValue, scrolled: document.getElementById('long').scrollTop, box: [r.width, r.height].map(Math.round).join('x'), display: d.style.display }; });
    await comes(); const stood = await see();
    await p.keyboard.press('Escape'); await p.waitForTimeout(100); const leaving = await see();
    ok(leaving.open && leaving.phase === 'leaving' && !leaving.modal && leaving.focus === 'yes' && leaving.log === '' && leaving.scrolled === 90 && leaving.box === stood.box && leaving.display === '', `${name} that starts to leave stands as it stood, says nothing yet and blocks the page no longer`, JSON.stringify({ stood, leaving }));
    await p.keyboard.press('Enter'); await p.keyboard.press('Space'); await p.waitForTimeout(100); const keyed = await see();
    ok(keyed.log === '' && keyed.phase === 'leaving' && keyed.answer === leaving.answer, `${name}: a key while it leaves presses no button of it`, JSON.stringify(keyed));
    await p.keyboard.press('Escape'); await p.waitForTimeout(100); const ended = await see();
    ok(!ended.open && !ended.popover && ended.log === 'focus opener,close cancel' && ended.focus === 'opener', `${name}: Escape while it leaves ends that at once; it closes once, and the focus goes back`, JSON.stringify(ended));
    await p.close(); await ready(); await comes(); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    const at = await (await p.$('#behind')).boundingBox(); await p.mouse.click(at.x + 5, at.y + 5); await p.waitForTimeout(100); const pressed = await see();
    ok(!pressed.open && pressed.focus === 'behind' && pressed.log.includes('behind') && pressed.log.includes('close cancel') && !pressed.log.includes('yes'), `${name}: a press on the page while it leaves reaches the page and keeps the focus there`, JSON.stringify(pressed));
    await p.close(); await ready(); await comes(); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    await slow(false); await p.evaluate(() => document.getElementById('s').showModal()); await p.waitForTimeout(900); const back = await see();
    await p.keyboard.press('Escape'); await until(p, async () => !(await see()).open); await p.waitForTimeout(100); const gone = await see();
    ok(back.open && back.modal && !back.popover && back.focus === 'yes' && back.scrolled === 90 && back.log === '' && gone.focus === 'opener' && gone.log === 'focus opener,close cancel', `${name} called back while it leaves is modal again, keeps its focus, and gives it back in the end`, JSON.stringify({ back, gone }));
    await p.close();
  }
  {
    const p = await bare('<button class="rk-btn" id="opener">open</button><dialog class="rk-sheet" id="s" aria-labelledby="t"><form method="dialog"><h2 class="rk-group" id="t">Edit</h2><input class="rk-input" id="field" aria-label="name" value="changed"></form></dialog>', { viewport: { width: 390, height: 844 } });
    await p.evaluate(() => { Rekta.sheet(document.getElementById('s'), { dirty: () => true }); document.getElementById('s').showModal(); }); await p.waitForTimeout(700);
    await p.focus('#field'); await p.mouse.click(200, 60); await p.waitForTimeout(700);
    const ask = await p.evaluate(() => { const parts = [...document.querySelectorAll('.rk-sheet-ask > *')].map((el) => el.getBoundingClientRect()); return parts.slice(1).map((r, i) => Math.round(r.top - parts[i].bottom)).join(); });
    const space = await p.evaluate(() => ['--rk-space-xs', '--rk-space-m'].map((n) => Rekta.tokens.px(n)).join());
    ok(ask === space, 'the question about unsaved input is spaced as any sheet: its kicker, its title, its buttons', `${ask} / ${space}`);
    await p.click('.rk-sheet-ask .rk-btn--primary'); await p.waitForTimeout(300);
    ok((await focused(p)) === 'field', '"keep editing" after a press on the shading leads back into the field', await focused(p));
    await p.close();
  }
});

// A sheet over a page that is one button, and that page with the sheet attached; what is pressed is noted in window.log.
const SHEETS = [['a sheet', { width: 1280, height: 800 }, false], ['a side panel', { width: 1280, height: 800 }, true], ['a sheet at the bottom edge', { width: 390, height: 844 }, false]];
const OVER_PAGE = '<style>#beneath { position: fixed; inset: 0; width: 100%; height: 100% } @keyframes long { to { opacity: 0.5 } } #busy { animation: long 100s linear }</style><button id="beneath">beneath</button><button class="rk-btn" id="opener" style="position:relative;margin-left:80px">open</button>'
  + `<dialog class="rk-sheet" id="s" closedby="closerequest" aria-labelledby="t"><form method="dialog"><h2 class="rk-group" id="t">Read</h2><input class="rk-input" id="field" aria-label="name"><p class="rk-actions"><button class="rk-btn" value="ok" id="yes">ok</button></p><p id="busy">busy</p>${'<p>a line of words</p>'.repeat(80)}</form></dialog>`;
const slow = (p, on) => p.evaluate((v) => ['quick', 'small'].forEach((n) => (v ? document.documentElement.style.setProperty(`--rk-duration-${n}`, '30000ms') : document.documentElement.style.removeProperty(`--rk-duration-${n}`))), on);
async function overPage(viewport, side, opts = {}) {
  const p = await bare(OVER_PAGE, { viewport, ...opts });
  await p.evaluate((aside) => {
    const d = document.getElementById('s'), note = (what) => () => window.log.push(what);
    d.classList.toggle('rk-sheet--side', aside); Rekta.sheet(d); window.log = [];
    document.getElementById('beneath').addEventListener('click', note('beneath')); document.getElementById('opener').addEventListener('click', () => d.showModal());
  }, side);
  return p;
}

// A press in the box of a leaving sheet does nothing at all, one beside it is the page's; called back, the sheet stands
// where it was read.
block('sheet-leaving-place', 12, async () => {
  for (const [name, viewport, side] of SHEETS) {
    const p = await overPage(viewport, side);
    const comes = async () => { await slow(p, false); await p.focus('#opener'); await p.keyboard.press('Enter'); await p.waitForTimeout(900); await p.focus('#field'); await slow(p, true); };
    const see = () => p.evaluate(() => { const d = document.getElementById('s'); return { at: d.scrollTop, open: d.open, phase: d.dataset.rkPhase || '', focus: document.activeElement.id, log: window.log.join(), busy: Math.round(document.getElementById('busy').getAnimations()[0]?.currentTime / 100), inert: d.inert }; });
    await comes(); await p.evaluate(() => { document.getElementById('s').scrollTop = 700; document.getElementById('busy').getAnimations()[0].currentTime = 50000; });
    await p.keyboard.press('Escape'); await p.waitForTimeout(100); const leaving = await see();
    await slow(p, false); await p.evaluate(() => document.getElementById('s').showModal()); await p.waitForTimeout(900); const back = await see();
    ok(leaving.phase === 'leaving' && back.open && !back.phase && [leaving, back].every((s) => s.at === 700 && s.focus === 'field' && s.busy >= 500 && !s.inert), `${name} scrolled down stands where it is read as it leaves, and when it is called back`, JSON.stringify({ leaving, back }));
    await p.evaluate(() => { document.getElementById('s').scrollTop = 0; }); await slow(p, true);
    const yes = await (await p.$('#yes')).boundingBox(); await p.mouse.dblclick(yes.x + 10, yes.y + 10); await p.waitForTimeout(100); const twice = { ...await see(), under: await p.evaluate(([x, y]) => document.elementFromPoint(x, y).id, [yes.x + 10, yes.y + 10]) };
    ok(twice.log === '' && twice.under === 's' && twice.phase === 'leaving' && twice.open, `${name}: a double click on its button presses nothing beneath it nor in it, and the sheet goes on leaving`, JSON.stringify(twice));
    await p.mouse.click(10, 10); await p.waitForTimeout(100); const beside = await see();
    ok(beside.log === 'beneath' && !beside.open && beside.focus === 'beneath', `${name}: a press beside it reaches the page and ends the leaving`, JSON.stringify(beside));
    await comes(); await p.evaluate(() => { document.activeElement.blur(); document.getElementById('s').close(); }); await p.waitForTimeout(100); const nowhere = await see();
    await p.evaluate(() => { document.getElementById('beneath').focus(); document.getElementById('s').close(); }); await p.waitForTimeout(100); const app = await see();
    ok(nowhere.phase === 'leaving' && nowhere.focus === '' && !app.open && app.focus === 'beneath', `${name}: the focus does not go back before it has gone, nor from where the app put it meanwhile`, JSON.stringify({ nowhere, app }));
    await p.close();
  }
});

// With the real durations: the second press of a double click on a sheet's button comes while the sheet moves away under
// the pointer. Where it stood, that press does nothing until the sheet is gone; beside, the page has it at once.
block('sheet-second-press', 14, async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const comes = async (p) => { await p.focus('#opener'); await p.keyboard.press('Enter'); await p.waitForTimeout(900); await p.evaluate(() => { window.log = []; window.downs = []; }); };
  const watch = (p) => p.evaluate(() => addEventListener('pointerdown', (e) => {
    const d = document.getElementById('s'), r = d.getBoundingClientRect();
    window.downs.push({ leaving: d.dataset.rkPhase === 'leaving', off: e.clientX < r.left || e.clientY < r.top });
  }, true));
  // Tries again where a busy machine let the second press come only once the sheet was gone. held: how long it is held.
  const twice = async (p, { held = 0, gap = 150, touch = false, second = null } = {}) => {
    let seen;
    for (let i = 0; i < 12 && !seen?.leaving; i += 1) {
      await comes(p);
      const r = await (await p.$('#yes')).boundingBox(), at = [r.x + 10, r.y + 10], then = second || at;
      if (touch) { await p.touchscreen.tap(...at); await wait(gap); await p.touchscreen.tap(...then); } else {
        await p.mouse.click(...at); await wait(gap); await p.mouse.move(...then); await p.mouse.down(); await wait(held); await p.mouse.up();
      }
      await wait(450);
      seen = await p.evaluate(() => ({ ...window.downs[1], log: window.log.join(), focus: document.activeElement.id, open: document.getElementById('s').open }));
    }
    return seen;
  };
  for (const [name, viewport, side] of SHEETS) {
    const p = await overPage(viewport, side), whole = side || viewport.width < 760, gap = whole ? 150 : 70; await watch(p);
    const quick = await twice(p, { gap }), held = await twice(p, { gap, held: 400 });
    ok([quick, held].every((s) => s.leaving && s.off === whole && s.log === '' && s.focus === 'opener' && !s.open), `${name}: the second press of a double click where it stood presses nothing beneath, let go at once or once the sheet is gone`, JSON.stringify({ quick, held }));
    const beside = await twice(p, { gap, second: [10, 10] });
    ok(beside.leaving && beside.log === 'beneath' && beside.focus === 'beneath', `${name}: a second press beside it is the page's`, JSON.stringify(beside));
    await p.close();
    const f = await overPage(viewport, side, { hasTouch: true }); await watch(f);
    const finger = await twice(f, { gap, touch: true }), away = await twice(f, { gap, touch: true, second: [10, 10] });
    ok(finger.leaving && finger.log === '' && finger.focus === 'opener' && away.leaving && away.log === 'beneath', `${name}: so it is for a finger`, JSON.stringify({ finger, away }));
    await f.close();
  }
  const p = await overPage(...SHEETS[1].slice(1)), log = () => p.evaluate(() => window.log.splice(0).join());
  const leave = async () => { await slow(p, false); await comes(p); await slow(p, true); const r = await (await p.$('#yes')).boundingBox(); await p.evaluate(() => { document.getElementById('s').close(); document.getElementById('beneath').focus(); }); await p.mouse.move(r.x + 10, r.y + 10); };
  await leave(); await p.keyboard.press('Enter'); const keyed = await log();
  await p.mouse.down(); await p.keyboard.press('Enter'); const between = await log(); await p.mouse.up(); const pressed = await log();
  ok(keyed === 'beneath' && between === 'beneath' && pressed === '', 'a button of the page pressed by key works while the sheet leaves, also while a press there does nothing', JSON.stringify({ keyed, between, pressed }));
  await p.mouse.down(); await p.evaluate(() => { const b = document.getElementById('beneath'); b.remove(); document.getElementById('s').close(); document.body.prepend(b); }); await p.mouse.up(); await p.waitForTimeout(100); const none = await log();
  await p.mouse.down(); await p.mouse.up(); const later = await log();
  ok(none === '' && later === 'beneath', 'the next press after one that ended in no click is the page\'s', JSON.stringify({ none, later }));
  await leave(); await p.mouse.down(); await p.mouse.up(); await slow(p, false); await p.evaluate(() => document.getElementById('s').showModal()); await p.waitForTimeout(900);
  await p.mouse.down(); await p.mouse.up(); await until(p, () => p.evaluate(() => !document.getElementById('s').open));
  const back = await p.evaluate(() => ({ open: document.getElementById('s').open, answer: document.getElementById('s').returnValue, log: window.log.join() }));
  ok(!back.open && back.answer === 'ok' && back.log === '', 'called back, the sheet takes a press on its button again', JSON.stringify(back));
  await leave(); await p.evaluate(() => document.getElementById('s').remove()); await p.mouse.down(); await p.mouse.up(); const without = await log();
  ok(without === 'beneath', 'where the app has taken the leaving sheet away, a press is the page\'s', without);
  await p.close();
  const q = await overPage(...SHEETS[0].slice(1));
  await slow(q, true); await q.evaluate(() => { const d = document.getElementById('s'); d.inert = true; d.showModal(); d.close(); }); await q.waitForTimeout(100);
  const own = await q.evaluate(() => { const d = document.getElementById('s'), away = d.inert; d.showModal(); return { phase: d.dataset.rkPhase || '', away, back: d.inert }; });
  ok(own.phase === '' && own.away && own.back, 'a sheet the app made inert stays so as it leaves and when it is called back', JSON.stringify(own));
  await q.close();
});

// An app may take the dialog out of the page while it leaves: the sheet put back and opened again is as good as new.
block('sheet-taken-out', 2, async () => {
  const p = await overPage(...SHEETS[0].slice(1)), closes = () => p.evaluate(() => window.log.filter((x) => x === 'close').length);
  await p.evaluate(() => { window.taken = document.getElementById('s'); window.taken.addEventListener('close', () => window.log.push('close')); });
  const again = async () => {
    await slow(p, false); await p.evaluate(() => { document.body.append(window.taken); window.log = []; }); await p.focus('#opener'); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
    const open = await p.evaluate(() => { const d = window.taken, c = getComputedStyle(d); return { inert: d.inert, focus: document.activeElement.id, modal: d.matches(':modal'), shows: c.opacity === '1' && c.display !== 'none' && d.getBoundingClientRect().top >= -1, phase: d.dataset.rkPhase || '', popover: d.hasAttribute('popover'), display: d.style.display }; });
    await p.keyboard.press('Escape'); await until(p, async () => (await closes()) > 0); await p.waitForTimeout(100);
    return { ...open, closes: await closes(), after: await p.evaluate(() => document.activeElement.id) };
  };
  const good = (s) => !s.inert && s.focus === 'field' && s.modal && s.shows && !s.phase && !s.popover && s.display === '' && s.closes === 1 && s.after === 'opener';
  await p.focus('#opener'); await p.keyboard.press('Enter'); await p.waitForTimeout(900); await slow(p, true);
  const thrown = await p.evaluate(() => { const d = window.taken; d.close(); d.remove(); try { d.showModal(); return ''; } catch (e) { return e.name; } });
  ok(thrown === 'InvalidStateError', 'called back while it is out of the page, a sheet says so as any dialog does', thrown);
  const called = await again();
  ok(good(called), 'and put back, it opens, takes input and closes as before', JSON.stringify(called));
  await p.focus('#opener'); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
  const heard = await p.evaluate(() => { const d = window.taken; window.log = []; d.addEventListener('beforetoggle', () => d.remove(), { once: true }); try { d.close('done'); return ''; } catch (e) { return e.name; } });
  await until(p, async () => (await closes()) > 0); await p.waitForTimeout(300);
  const gone = await p.evaluate(() => ({ closes: window.log.filter((x) => x === 'close').length, answer: window.taken.returnValue }));
  ok(heard === '' && gone.closes === 1 && gone.answer === 'done', 'a sheet the app takes out as it starts to leave has gone: it closes once, with its answer', JSON.stringify({ heard, ...gone }));
  const listened = await again();
  ok(good(listened), 'and put back, it too opens, takes input and closes as before', JSON.stringify(listened));
  await p.close();
});

block('confirm-pressed-elsewhere', 1, async () => {
  const p = await bare('<button class="rk-btn" id="opener">open</button><button class="rk-btn" id="other" style="position:absolute;left:40px;top:600px">other</button>');
  await p.evaluate(() => document.getElementById('opener').addEventListener('click', async () => { window.answer = await Rekta.confirm({ title: 'Delete it?', ok: 'delete', cancel: 'keep' }); }));
  await p.focus('#opener'); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
  await p.evaluate(() => document.documentElement.style.setProperty('--rk-duration-quick', '30000ms')); await p.click('dialog[open] button[value="ok"]'); await p.waitForTimeout(100);
  await p.click('#other'); await until(p, () => p.evaluate(() => window.answer !== undefined)); const seen = await p.evaluate(() => ({ answer: window.answer, focus: document.activeElement.id }));
  ok(seen.answer === true && seen.focus === 'other', 'a press on the page while a question leaves keeps the answer, and the focus where it was pressed', JSON.stringify(seen));
  await p.close();
});

// A question of the system: out of the middle of the app bar, with the keyboard, its refusals and the ones that wait.
block('system-question', 20, async () => {
  const page = '<button class="rk-btn" id="opener">open</button><div class="rk-appbar" id="bar"><span class="rk-ab-status"><i class="rk-pulse"></i>live</span><button class="rk-ab rk-ab-run" id="run">Notes</button><button class="rk-ab" id="clock" data-rk-align="center">14:32</button><button class="rk-ab" id="tune">settings</button></div>';
  const ready = async (opts) => {
    const p = await bare(page, opts);
    await p.evaluate(() => {
      window.heard = []; ['keydown', 'keyup'].forEach((t) => document.addEventListener(t, (e) => window.heard.push(e.key)));
      window.answers = []; window.tried = []; window.moved = [];
      const { animate } = Element.prototype; Element.prototype.animate = function (frames, t) { window.moved.push(t.id); return animate.call(this, frames, t); };
      window.put = (more) => Rekta.question({ who: 'Software', what: 'Install apps', text: 'Affects 3 packages.', check: async (secret, person) => { window.tried.push(person ? `${person}:${secret}` : secret); await window.held; return secret === 'right' ? '' : 'That password is not right.'; }, ...more }).then((a) => window.answers.push(a));
      document.getElementById('opener').focus();
    });
    return p;
  };
  const see = (p) => p.evaluate(() => {
    const box = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : {}; }, d = box('.rk-question'), row = box('.rk-question-row'), at = document.activeElement, q = document.querySelector('.rk-question'), look = (s) => getComputedStyle(document.querySelector(s));
    return { open: !!q && q.open, who: q ? q.querySelector('h2').textContent : '', count: q ? q.querySelector('.rk-question-count').textContent : '', hint: q && q.querySelector('.rk-hint') ? q.querySelector('.rk-hint').textContent : '', focus: at.id.replace(/^rk-question-.*-secret$/, 'field') || at.textContent, selected: at.value && at.selectionEnd - at.selectionStart === at.value.length, left: d.left, width: d.width, height: d.height, foot: innerHeight - d.bottom, row: row.height, rowFoot: innerHeight - row.bottom, clock: look('#clock').opacity, tune: [look('#tune').opacity, look('#tune').color === look('#probe').color].join(), answers: window.answers.join(), tried: window.tried.join(), heard: window.heard.join(), invalid: at.getAttribute('aria-invalid') };
  });
  const probe = (p) => p.evaluate(() => { const i = document.createElement('i'); i.id = 'probe'; i.style.color = 'var(--rk-disabled)'; document.body.append(i); });
  let p = await ready(); await probe(p);
  await p.evaluate(() => { window.put(); }); await p.waitForTimeout(900);
  const first = await see(p);
  ok(first.focus === 'field' && first.count === '' && Math.abs(first.foot) < 1 && first.row === 56 && Math.abs(first.rowFoot) < 1, 'a question of the system stands on the bottom edge, its last row in the bar\'s height, the field with the keyboard', JSON.stringify(first));
  ok(Math.abs(first.left + first.width / 2 - 640) <= 1 && first.width >= 372 && first.width < 512, 'it is as wide as its words, in the middle', JSON.stringify(first));
  ok(first.clock === '0' && first.tune === '1,true', 'the middle of the bar gives way and the words beside it turn pale', JSON.stringify(first));
  ok((await p.evaluate(() => document.elementFromPoint(1200, 780).closest('.rk-appbar') === null)), 'nothing in the bar takes a press');
  for (const [x, y] of [[100, 100], [1200, 780], [640, 590]]) await p.mouse.click(x, y);
  await p.waitForTimeout(100); const pressed = await see(p);
  ok(pressed.open && pressed.focus === 'field', 'a press on the shading, the bar or the words leaves the question standing and the keyboard in the field', JSON.stringify(pressed));
  await p.keyboard.press('Tab'); const tab1 = (await see(p)).focus; await p.keyboard.press('Tab'); const tab2 = (await see(p)).focus;
  ok(tab1 === 'allow' && tab2 === 'deny', 'Tab goes from the field to the buttons', `${tab1} ${tab2}`);
  await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Shift+Tab');
  await p.keyboard.type('wrong'); await p.keyboard.press('Enter');
  await until(p, async () => (await see(p)).hint !== ''); await p.waitForTimeout(600); const waved = await p.evaluate(() => window.moved.includes('rk-refuse'));
  const refused = await see(p);
  ok(waved && refused.open && refused.hint === 'That password is not right.' && refused.focus === 'field' && refused.selected && refused.invalid === 'true' && refused.height === first.height && refused.width === first.width, 'a wrong secret: the field waves, the sentence stands, what was typed is selected, and the box keeps its size', JSON.stringify({ waved, refused }));
  await p.keyboard.type('r'); const again = await see(p);
  ok(again.hint === '' && again.invalid === 'false', 'typing again takes the sentence away', JSON.stringify(again));
  await p.keyboard.type('ight'); await p.keyboard.press('Enter'); await until(p, async () => (await see(p)).answers !== ''); await p.waitForTimeout(600); const allowed = await see(p);
  ok(allowed.answers === 'true' && allowed.tried === 'wrong,right' && allowed.focus === 'opener' && !allowed.open && allowed.clock === '1' && allowed.tune === '1,false', 'Enter allows: the focus goes back and the bar is as it was', JSON.stringify(allowed));
  ok(allowed.heard === '', 'the page hears no key while the question stands', allowed.heard);

  await p.evaluate(() => { window.answers = []; window.put(); window.put({ what: 'Set the clock for everyone in the house', people: [{ value: 'ada', label: 'Ada' }, { value: 'grace', label: 'Grace' }] }); }); await p.waitForTimeout(900);
  const one = await see(p); await p.evaluate(() => { document.querySelector('.rk-question').id = 'ground'; }); await p.keyboard.press('Escape'); await p.waitForTimeout(700); const two = { ...(await see(p)), stands: await p.evaluate(() => !!document.querySelector('#ground[open]')) };
  ok(one.count === '1 of 2' && one.who === 'Install apps' && two.count === '2 of 2' && two.who.startsWith('Set the clock') && two.open && two.answers === 'false' && two.stands && two.focus === 'field' && two.height > one.height, 'Escape denies the one in sight alone; the next takes its place with the keyboard', JSON.stringify({ one, two }));
  await p.keyboard.type('x'); await p.selectOption('.rk-question select', 'grace'); const chosen = await see(p);
  ok((await p.inputValue('.rk-question input')) === '', 'another person: the field is empty', JSON.stringify(chosen));
  await p.focus('.rk-question input');
  await p.evaluate(() => { window.held = new Promise((r) => { window.letGo = r; }); }); await p.keyboard.type('right'); await p.keyboard.press('Enter'); await p.waitForTimeout(100); await p.keyboard.type('zz'); await p.keyboard.press('Enter');
  const chosenStands = await p.evaluate(() => document.querySelector('.rk-question select').disabled), checking = await see(p), kept = await p.inputValue('.rk-question input');
  ok(checking.tried.endsWith('grace:right') && kept === 'right' && checking.open && chosenStands, 'while it is checked the field and who answers stay as they are, and the answer names the person', JSON.stringify({ kept, checking }));
  await p.evaluate(() => { window.put({ what: 'Remove apps' }); }); await p.keyboard.press('Escape'); await p.waitForTimeout(500); await p.evaluate(() => window.letGo()); await p.waitForTimeout(500); const late = await see(p);
  ok(late.answers === 'false,false' && late.open && late.who === 'Remove apps' && late.focus === 'field', 'denied while it was checked, the late answer never allows the next question', JSON.stringify(late));
  await p.keyboard.press('Escape'); await until(p, async () => !(await see(p)).open); await p.waitForTimeout(300);

  await p.evaluate(() => { window.answers = []; document.getElementById('tune').style.position = 'absolute'; document.getElementById('tune').style.left = '800px'; window.put({ check: () => 'That is not the password of this computer. '.repeat(3) }); }); await p.waitForTimeout(900);
  const short = await see(p); await p.keyboard.press('Enter'); await p.waitForTimeout(900); const grown = await see(p);
  ok(grown.width === short.width && grown.height > short.height && Math.abs(grown.foot) < 1, 'a long refusal breaks: the question grows upwards and no wider', JSON.stringify({ short, grown }));
  ok(short.tune.startsWith('0,'), 'a word of the bar that the question would cut gives way too', short.tune);
  const slow = (v) => p.evaluate((ms) => document.documentElement.style.setProperty('--rk-duration-small', ms), v);
  await slow('30000ms'); await p.keyboard.press('Escape'); await p.evaluate(() => { document.body.append(document.createElement('i')); }); await p.waitForTimeout(100); const going = await see(p);
  ok(going.open && +going.clock < 0.9, 'the question leaves in its own time whatever the page changes, and the middle of the bar fades back in', JSON.stringify(going));
  await slow(''); await p.keyboard.press('Escape'); await until(p, async () => !(await see(p)).open); await p.waitForTimeout(400);
  await p.evaluate(() => { window.answers = []; window.put({ check: undefined }); }); await p.waitForTimeout(900); const bareAsk = await see(p); await p.keyboard.press('Enter'); await until(p, async () => (await see(p)).answers !== '');
  ok(bareAsk.focus === 'deny' && (await see(p)).answers === 'false', 'with nothing to type, the safe answer has the keyboard', JSON.stringify(bareAsk));
  await p.evaluate(() => { document.getElementById('bar').setAttribute('data-rk-away', ''); window.put({ what: 'Let this program change every setting of the system for everyone who uses it, today and later' }); }); await p.waitForTimeout(900);
  const barAt = () => p.evaluate(() => { const b = document.getElementById('bar'); return Math.round(innerHeight - b.getBoundingClientRect().top) + getComputedStyle(b).visibility; });
  const long = await see(p), came = await barAt(); await p.keyboard.press('Escape'); await until(p, async () => !(await see(p)).open); await p.waitForTimeout(400); const went = await barAt();
  ok(long.width === 512 && long.row === 56, 'a long matter breaks at a sheet\'s width', JSON.stringify(long));
  ok(came === '56visible' && went === '0hidden', 'over a full screen the bar comes with the question and goes with it', `${came} ${went}`);
  await p.close();

  p = await ready({ viewport: { width: 360, height: 640 } }); await probe(p);
  await p.evaluate(() => { window.put({ allow: 'erlauben', deny: 'ablehnen' }); }); await p.waitForTimeout(900); const narrow = await see(p);
  const rows = await p.evaluate(() => { const top = (s) => document.querySelector(s).getBoundingClientRect().top; return { wide: document.querySelector('.rk-question').scrollWidth <= 360, field: document.querySelector('.rk-question input').offsetWidth, buttonsBelow: top('.rk-question-row [type=button]') > top('.rk-question input') }; });
  ok(narrow.left === 0 && narrow.width === 360 && Math.abs(narrow.foot) < 1 && rows.wide && rows.field >= 150, 'in a narrow window it takes the whole width, and the field stays a tile unit wide at least', JSON.stringify({ narrow, rows }));
  await p.close();
  p = await ready({ viewport: { width: 320, height: 300 } }); await probe(p);
  await p.evaluate(() => { window.put({ text: 'Affects 3 packages. '.repeat(30), allow: 'erlauben', deny: 'ablehnen' }); }); await p.waitForTimeout(900); const tall = { ...(await see(p)), from: await p.evaluate(() => document.querySelector('.rk-question').scrollTop), oneRow: await p.evaluate(() => { const [a, d] = document.querySelectorAll('.rk-question .rk-btn'); return a.offsetTop === d.offsetTop; }) };
  ok(tall.from === 0 && tall.oneRow && tall.height < 300 && Math.abs(tall.rowFoot) < 1 && tall.row > 100, 'longer than the window its words scroll, and the field and the buttons stay, one above the other', JSON.stringify(tall));
  await p.close();
});

// What counts as an answer to it, whose words it says, and what it leaves behind.
block('system-question-answers', 20, async () => {
  const ready = async (opts) => {
    const p = await bare('<button class="rk-btn" id="opener">open</button><div class="rk-appbar" id="bar"><span class="rk-ab-status"><i class="rk-pulse"></i>live</span><button class="rk-ab" id="clock" data-rk-align="center">14:32</button><button class="rk-ab" id="tune">settings</button></div>', opts);
    await p.evaluate(() => {
      window.heard = []; ['keydown', 'keyup'].forEach((t) => document.addEventListener(t, (e) => window.heard.push(e.key)));
      window.leaked = []; ['beforeinput', 'input', 'change', 'click', 'submit'].forEach((t) => document.addEventListener(t, () => window.leaked.push(t)));
      window.answers = []; window.tried = [];
      window.ask = (what, more) => Rekta.question({ who: 'Software', what, ...more }).then((a) => window.answers.push(a));
      window.askSecret = (what, more) => window.ask(what, { check: (secret) => { window.tried.push(secret); return secret === 'right' ? '' : 'That password is not right.'; }, ...more });
      // The next question is never wholly here until arrive(), however fast or slow the machine is.
      window.hold = (on) => document.documentElement.style.setProperty('--rk-duration-second-press', on ? '3600000ms' : '');
      window.nowHere = async () => { const a = document.querySelector('.rk-question').getAnimations().find((x) => x.id === 'rk-here'); if (a) { a.finish(); await a.finished; } await new Promise((done) => setTimeout(done)); };
      document.getElementById('opener').focus();
    });
    return p;
  };
  const see = (p) => p.evaluate(() => { const q = document.querySelector('.rk-question[open]'), at = document.activeElement; return { what: q ? q.querySelector('h2').textContent : '', count: q ? q.querySelector('.rk-question-count').textContent : '', hint: q && q.querySelector('.rk-hint') ? q.querySelector('.rk-hint').textContent : '', value: q && q.querySelector('input') ? q.querySelector('input').value : '', answers: window.answers.join(), tried: window.tried.join(), heard: window.heard.join(), focus: at.id || at.textContent }; });
  const middle = (p, word) => p.evaluate((w) => { const r = [...document.querySelectorAll('.rk-question button')].find((b) => b.textContent === w).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, word);
  const start = async (p, fn) => { await p.evaluate(fn); await p.waitForTimeout(600); };
  const arrive = (p) => p.evaluate(() => window.nowHere());
  const gone = async (p) => { await until(p, async () => (await see(p)).what === ''); await p.waitForTimeout(400); };

  for (const reducedMotion of ['no-preference', 'reduce']) {
    const p = await ready({ reducedMotion }), how = reducedMotion === 'reduce' ? ' (reduced motion)' : '';
    await start(p, () => { window.hold(true); window.ask('first'); window.ask('second'); window.ask('third'); });
    await p.mouse.dblclick(...await middle(p, 'allow')); await p.mouse.click(...await middle(p, 'deny')); await p.keyboard.press('Enter'); await p.keyboard.press('Space'); await p.keyboard.press('Escape');
    const early = await see(p);
    ok(early.what === 'first' && early.answers === '', 'no press and no key answers a question before it is wholly here' + how, JSON.stringify(early));
    await p.mouse.move(...await middle(p, 'allow')); await p.mouse.down(); await arrive(p); await p.mouse.up(); const across = await see(p);
    ok(across.what === 'first' && across.answers === '', 'a press that began before it was here does not answer as it ends' + how, JSON.stringify(across));
    await p.mouse.dblclick(...await middle(p, 'allow')); const second = await see(p);
    ok(second.what === 'second' && second.answers === 'true', 'a double click on allow answers one question, the next one stands' + how, JSON.stringify(second));
    await arrive(p); await p.mouse.dblclick(...await middle(p, 'deny')); const third = await see(p);
    ok(third.what === 'third' && third.answers === 'true,false', 'a double click on deny answers one question, the next one stands' + how, JSON.stringify(third));
    await p.keyboard.down('Space'); await arrive(p); await p.keyboard.up('Space'); const spaced = await see(p);
    ok(spaced.what === 'third', 'a key that went down before it was here does not answer as it comes up' + how, JSON.stringify(spaced));
    await p.evaluate(() => [...document.querySelectorAll('.rk-question button')].find((b) => b.textContent === 'allow').click()); await gone(p);
    ok((await see(p)).answers === 'true,false,true', 'a click no pointer and no key began, as assistive technology gives it, answers' + how, (await see(p)).answers);

    await start(p, () => { window.answers = []; window.askSecret('first'); window.askSecret('second'); window.askSecret('third'); });
    await p.keyboard.type('wrong'); await p.keyboard.press('Enter'); const typed = await see(p);
    ok(typed.value === 'wrong' && typed.tried === '', 'what is typed counts from the first moment, its Enter does not yet' + how, JSON.stringify(typed));
    await arrive(p); await p.keyboard.down('Enter'); await until(p, async () => (await see(p)).hint !== ''); for (let n = 0; n < 4; n += 1) await p.keyboard.down('Enter'); await p.keyboard.up('Enter'); const held = await see(p);
    ok(held.tried === 'wrong' && held.what === 'first', 'Enter held down is one try' + how, JSON.stringify(held));
    await p.keyboard.type('right'); await p.keyboard.down('Enter'); await until(p, async () => (await see(p)).what === 'second'); await arrive(p); for (let n = 0; n < 3; n += 1) await p.keyboard.down('Enter'); await p.keyboard.up('Enter'); const on = await see(p);
    ok(on.tried === 'wrong,right' && on.what === 'second' && on.hint === '', 'held on, it does not try the next question' + how, JSON.stringify(on));
    await p.keyboard.down('Escape'); await until(p, async () => (await see(p)).what === 'third'); await arrive(p); for (let n = 0; n < 3; n += 1) await p.keyboard.down('Escape'); await p.keyboard.up('Escape'); const denied = await see(p);
    ok(denied.what === 'third' && denied.answers === 'true,false', 'Escape held down denies one question' + how, JSON.stringify(denied));
    await p.keyboard.press('Escape'); await gone(p); await p.evaluate(() => { window.hold(false); });

    // Denied, another asked and the check done, all before the page hears that the dialog closed.
    await start(p, () => { window.answers = []; window.held = new Promise((r) => { window.letGo = r; }); window.ask('denied', { check: () => window.held }); });
    await p.keyboard.press('Enter');
    await p.evaluate(async () => { document.querySelector('.rk-question [type=button]').click(); window.ask('later'); window.letGo(''); await window.held; });
    await until(p, async () => (await see(p)).what === 'later'); await p.waitForTimeout(600); const late = await see(p);
    ok(late.answers === 'false' && late.what === 'later', 'a question denied while it was checked is never allowed by the check' + how, JSON.stringify(late));
    await p.close();
  }

  let p = await ready();
  await start(p, () => { window.askSecret('first'); window.ask('second'); }); await p.keyboard.type('secret');
  await p.evaluate(() => { window.field = document.querySelector('.rk-question input'); document.querySelector('.rk-question').remove(); }); await until(p, async () => (await see(p)).what === 'second'); await p.waitForTimeout(600);
  const taken = { ...(await see(p)), left: await p.evaluate(() => window.field.value) };
  ok(taken.answers === 'false' && taken.what === 'second' && taken.left === '', 'a dialog the page takes away is denied, and the next question comes', JSON.stringify(taken));
  await p.evaluate(() => { document.querySelector('.rk-question').remove(); }); await until(p, async () => (await see(p)).answers === 'false,false'); await p.waitForTimeout(400);
  const before = await see(p); await p.keyboard.press('x'); const freed = await see(p); await p.evaluate(() => document.activeElement.blur()); await p.click('#opener'); const pressed = await see(p);
  await p.setViewportSize({ width: 1282, height: 800 }); await p.waitForTimeout(100);      // whatever still listened would throw: a page error
  const bar = await p.evaluate(() => ({ covered: document.querySelectorAll('[data-rk-covered]').length, clock: getComputedStyle(document.getElementById('clock')).opacity }));
  ok(before.heard === '' && before.focus === 'opener' && freed.heard === 'x,x' && pressed.focus === 'opener' && bar.covered === 0 && bar.clock === '1', 'after it the page has its keys, its presses, its focus and its bar again', JSON.stringify({ before, freed, pressed, bar }));

  await start(p, () => { window.heard = []; window.leaked = []; window.answers = []; window.askSecret('first'); window.askSecret('second', { people: [{ value: 'a', label: 'Ada' }, { value: 'b', label: 'Barbara' }, { value: 'e', label: 'Edsger' }, { value: 'g', label: 'Grace' }] }); window.field = document.querySelector('.rk-question input'); });
  ok((await see(p)).count === '1 of 2', 'a new run of questions counts from one', (await see(p)).count);
  await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press('x'); await p.focus('.rk-question input');
  await p.keyboard.type('right'); await p.keyboard.press('Enter'); await until(p, async () => (await see(p)).what === 'second'); await p.waitForTimeout(600);
  const nextLeft = await p.evaluate(() => window.field.value); await p.keyboard.type('x'); await p.focus('.rk-question select'); for (let n = 0; n < 3; n += 1) await p.keyboard.press('ArrowDown');
  const who = await p.evaluate(() => ({ person: document.querySelector('.rk-question select').value, label: document.querySelector('.rk-question [for$=secret]').textContent, field: document.querySelector('.rk-question input').value, at: document.activeElement.tagName }));
  ok(who.person === 'g' && /^Grace.+password$/.test(who.label) && who.field === '' && who.at === 'SELECT', 'the arrow keys go through the people, the label says whose secret it is, and the field is empty', JSON.stringify(who));
  await p.focus('.rk-question input'); await p.keyboard.type('right'); await p.evaluate(() => { window.field = document.querySelector('.rk-question input'); }); await p.keyboard.press('Enter'); await gone(p);
  const allowedLeft = await p.evaluate(() => window.field.value); await start(p, () => { window.askSecret('again'); window.field = document.querySelector('.rk-question input'); }); await p.keyboard.type('secret'); await p.keyboard.press('Escape'); await gone(p); const deniedLeft = await p.evaluate(() => window.field.value);
  ok(nextLeft === '' && allowedLeft === '' && deniedLeft === '', 'the secret is out of the field at every end', JSON.stringify({ nextLeft, allowedLeft, deniedLeft }));
  const out = await p.evaluate(() => [window.heard.join(), window.leaked.join()]);
  ok(out.join('') === '', 'no key, text, click or submit in a question goes on to the page', out.join(' | '));

  await start(p, () => { window.answers = []; window.ask('<b>Install</b>', { who: '<i>Software</i>', text: '<u>3</u> packages', picture: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', check: () => { throw new Error('no'); } }); });
  const said = await p.evaluate(() => { const q = document.querySelector('.rk-question'), g = q.querySelector('[role=group]'), f = q.querySelector('input'), words = (el, a) => (el.getAttribute(a) || '').split(' ').map((id) => (document.getElementById(id) || {}).textContent).join('|'), img = q.querySelector('.rk-question-who img.rk-picture'); return { role: q.getAttribute('role'), name: words(q, 'aria-labelledby'), group: words(g, 'aria-labelledby'), about: words(g, 'aria-describedby'), inside: g.contains(document.activeElement), type: f.type, field: f.labels[0].textContent, hint: q.querySelector('.rk-hint').getAttribute('role'), told: f.getAttribute('aria-describedby') === q.querySelector('.rk-hint').id, picture: !!img && img.alt === '' && img.src.startsWith('data:'), shade: getComputedStyle(q, '::backdrop').bottom }; });
  ok(said.role === 'alertdialog' && said.name === '<i>Software</i>' && said.group === '<i>Software</i>|<b>Install</b>' && said.about === '|<u>3</u> packages' && said.inside && said.hint === 'alert' && said.told && said.field === 'your password', 'a screen reader has its name, the matter, what it touches, the field and the refusal, all of it plain text', JSON.stringify(said));
  ok(said.type === 'password' && said.picture, 'the secret is hidden as it is typed, and the picture of who asks stands before the name', JSON.stringify(said));
  ok(said.shade === '56px', 'the shading ends at the bar', said.shade);
  await p.keyboard.press('Enter'); await until(p, async () => (await see(p)).hint !== ''); const failed = await see(p);
  ok(failed.hint === 'That could not be checked. Try again.' && failed.answers === '', 'a check that fails allows nothing', JSON.stringify(failed));
  await p.keyboard.press('Escape'); await gone(p);

  await start(p, () => { window.ask('first'); window.ask('Let this program change every setting of the system for everyone who uses it, today and later'); });
  const moves = await p.evaluate(() => {
    const q = document.querySelector('.rk-question'); [...q.querySelectorAll('button')].find((b) => b.textContent === 'deny').click();
    const group = q.firstElementChild, all = [q, group].flatMap((el) => el.getAnimations()), grow = all.filter((a) => a.id === 'rk-grow'), step = group.getAnimations().find((a) => a.effect.getKeyframes()[0].transform);
    const from = step ? step.effect.getKeyframes()[0].transform : '', at = (t) => { grow.forEach((a) => { a.pause(); a.currentTime = t; }); const h = q.querySelector('h2').getBoundingClientRect(); return { box: [q.offsetWidth, q.offsetHeight], words: [h.left, h.width, h.height].map(Math.round).join() }; };
    if (step) step.finish();
    const states = [0, 200, 399].map(at); grow.forEach((a) => a.finish()); const h = q.querySelector('h2').getBoundingClientRect();
    return { from, states, end: { box: [q.offsetWidth, q.offsetHeight], words: [h.left, h.width, h.height].map(Math.round).join() } };
  });
  ok(/translateX\([1-9]/.test(moves.from), 'the next question steps in from the trailing edge', moves.from);
  ok(moves.states[0].box[0] < moves.states[1].box[0] && moves.states[1].box[0] < moves.end.box[0] && moves.states[0].box[1] < moves.end.box[1] && moves.states.every((x) => x.words === moves.end.words), 'its ground grows, and its words have their lines and their place at once', JSON.stringify(moves));
  await start(p, () => { window.hold(true); window.ask('third'); document.querySelector('.rk-question').id = 'ground'; window.back = () => document.getElementById('ground').dispatchEvent(new Event('cancel', { cancelable: true })); });
  await p.evaluate(() => window.nowHere()); const asked = (await see(p)).what; await p.evaluate(() => { window.back(); window.back(); }); const backed = { ...(await see(p)), same: await p.evaluate(() => document.querySelector('#ground[open]') !== null) };
  ok(asked.startsWith('Let') && backed.what === 'third' && backed.same, 'the system\'s own way back denies the one in sight alone, once it is here', JSON.stringify(backed));
  const cut = async () => p.evaluate(() => { const t = document.getElementById('tune').getBoundingClientRect(), q = document.querySelector('.rk-question').getBoundingClientRect(); return { under: t.left < q.right && t.right > q.left, covered: document.getElementById('tune').hasAttribute('data-rk-covered') }; });
  await p.evaluate(() => document.getElementById('ground').getAnimations().filter((a) => a.id === 'rk-grow').forEach((a) => a.pause()));
  await p.setViewportSize({ width: 560, height: 800 }); await p.waitForTimeout(600); const wide = await cut(); await p.setViewportSize({ width: 520, height: 800 }); await p.waitForTimeout(400); const small = await cut();
  ok(!wide.under && !wide.covered && small.under && small.covered, 'a word the question comes to cover as the window gets smaller gives way too', JSON.stringify({ wide, small }));
  await p.close();

  p = await ready({ viewport: { width: 360, height: 640 } });
  await start(p, () => { window.askSecret('Install apps', { allow: 'allow this change for everyone', deny: 'leave everything as it is now' }); });
  const edges = await p.evaluate(() => [...document.querySelectorAll('.rk-question button')].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), b.scrollWidth <= b.clientWidth]; }));
  ok(edges.every(([l, r, whole]) => l >= 0 && r <= 360 && whole), 'buttons with long words stay in a narrow window', JSON.stringify(edges));
  await p.close();
  p = await ready({ forcedColors: 'active' });
  await start(p, () => { window.askSecret('Install apps'); });
  const forced = await p.evaluate(() => { const i = document.body.appendChild(document.createElement('i')); i.style.color = 'GrayText'; const grey = getComputedStyle(i).color; return [getComputedStyle(document.getElementById('tune')).color, getComputedStyle(document.querySelector('.rk-ab-status')).color, getComputedStyle(document.querySelector('.rk-pulse')).backgroundColor].map((c) => c === grey); });
  ok(forced.every(Boolean), 'under forced colours the words and the mark beside it are grey', forced.join());
  await p.close();
  p = await ready({ hasTouch: true, viewport: { width: 360, height: 640 } });
  await start(p, () => { window.hold(true); window.askSecret('Install apps'); });
  const cdp = await p.context().newCDPSession(p), finger = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: 180, y }] });
  const draw = async () => { const from = await p.evaluate(() => document.querySelector('.rk-question h2').getBoundingClientRect().top + 5); await finger('touchStart', from); for (let y = from; y < 635; y += 20) await finger('touchMove', y); await finger('touchMove', 636); await finger('touchEnd'); };
  await draw(); await p.waitForTimeout(600); const drawn = await see(p); await arrive(p); await draw(); await gone(p); const away = await see(p);
  ok(drawn.what === 'Install apps' && drawn.answers === '' && away.answers === 'false', 'a finger draws it away only once it is here, which denies', JSON.stringify({ drawn, away }));
  await p.close();
});

// Tokens: a table in a split; the current token in the address; selection; filters in the address; the divider.
// (Places in the app bar, as a phone app has them: the router marks the place you are at.)
block('token-table', 4, async () => {
const p = await open();
const count = await p.evaluate(() => JSON.parse(document.querySelector('#tokens-data').textContent).length);
await p.evaluate(() => { const n = document.createElement('nav'); n.className = 'rk-ab-places'; n.id = 'probe-places'; n.innerHTML = `<a class="rk-ab" href="${location.pathname}" aria-current="page">home</a><a class="rk-ab" href="#tokens">tokens</a>`; document.querySelector('#bar').append(n); });
await p.evaluate(() => window.site.router.navigate('tokens')); await p.waitForTimeout(TURN);
ok(await p.evaluate(() => { const [h, t] = document.querySelectorAll('#probe-places a'); const r = t.getAttribute('aria-current') === 'page' && !h.hasAttribute('aria-current'); document.querySelector('#probe-places').remove(); return r; }), 'places in the app bar: the router marks the one you are at');
ok((await p.evaluate(() => document.querySelectorAll('#tok-body tr').length)) === count, 'every token has a row');
const hist = await p.evaluate(() => history.length);
await p.click('#tok-body tr[data-name="focus"] th a'); await p.waitForTimeout(500);
ok((await p.evaluate(() => location.hash)) === '#tokens/focus' && (await p.evaluate(() => history.length)) === hist, 'a click selects, shows and replaces the address', await p.evaluate(() => location.hash));
ok((await text(p, '#token-title')) === '--rk-focus' && (await p.getAttribute('#tok-body tr[data-name="focus"]', 'aria-selected')) === 'true', 'the detail shows beside the list');
ok((await p.title()).startsWith('--rk-focus · '), 'the title names the token', await p.title());
await p.screenshot({ path: join(shots, 'token.png') });
await p.click('#tok-body tr[data-name="bg"]', { modifiers: ['Control'] }); await p.waitForTimeout(200);
ok((await text(p, '.rk-ab-count')) === '2 selected', 'Ctrl+click in the tokens');
// Plural forms follow the locale's rules (Intl.PluralRules): Polish says 3 and 5 differently.
await p.evaluate(() => { Rekta.setLocale('pl'); Rekta.setStrings({ selected: { one: '1 zaznaczony', few: (n) => `${n} zaznaczone`, many: (n) => `${n} zaznaczonych`, other: (n) => `${n} zaznaczonego` } }); });
await p.click('#tok-body tr[data-name="surface"]', { modifiers: ['Control'] }); await p.waitForTimeout(100);
const pl3 = await text(p, '.rk-ab-count');
await p.click('#tok-body tr[data-name="accent"]', { modifiers: ['Control'] }); await p.click('#tok-body tr[data-name="text-primary"]', { modifiers: ['Control'] }); await p.waitForTimeout(100);
const pl5 = await text(p, '.rk-ab-count');
await p.evaluate(() => { Rekta.setStrings(null); Rekta.setLocale(''); });
ok(pl3 === '3 zaznaczone' && pl5 === '5 zaznaczonych', 'a count picks its plural form by the locale', `${pl3} / ${pl5}`);
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
ok(await visible(p, 'tokens'), 'Escape ends the selection before it goes back');
await p.click('#tok-group'); await p.waitForTimeout(200); await p.click('#tok-group-menu [data-v=motion]'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
ok((await p.evaluate(() => location.hash)).includes('group=motion') && (await p.evaluate(() => [...document.querySelectorAll('#tok-body tr')].every((r) => r.hidden || r.dataset.group === 'motion'))), 'filters keep motion tokens, in the address', await p.evaluate(() => location.hash));
await p.click('#tok-clear'); await p.waitForTimeout(200);
await p.mouse.move(0, 0);
const restDivider = await p.evaluate(() => getComputedStyle(document.querySelector('#tokens-split .rk-split-handle'), '::after').backgroundColor);
ok(restDivider === 'rgba(0, 0, 0, 0)', 'at rest the divider draws nothing: the panes part by space', restDivider);
const w0 = await p.evaluate(() => document.querySelector('#tokens-list').getBoundingClientRect().width);
await p.focus('#tokens-split .rk-split-handle'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(100);
ok(Math.round((await p.evaluate(() => document.querySelector('#tokens-list').getBoundingClientRect().width)) - w0) === 16, 'the divider moves with the keyboard');
});

// Deep links: the place, its list and the token underneath; filters in the address.
block('deep-links', 1, async () => {
const d = await open({}, '#tokens/space-m');
ok((await text(d, '#token-title')) === '--rk-space-m' && (await d.evaluate(() => history.state.rk.index)) === 2, 'a deep link to a token puts home and the list underneath', await d.evaluate(() => JSON.stringify(history.state)));
await d.keyboard.press('Escape'); await d.waitForTimeout(600);
ok((await d.evaluate(() => location.hash)) === '#tokens', 'back from it shows the list', await d.evaluate(() => location.hash));
await d.close();
const d2 = await open({}, '#tokens?group=radius');
ok(await d2.evaluate(() => [...document.querySelectorAll('#tok-body tr')].filter((r) => !r.hidden).every((r) => r.dataset.group === 'radius')) && (await text(d2, '#tok-group')) === 'group: radius', 'a filtered address opens filtered', await text(d2, '#tok-group'));
await d2.close();
});

// Icons and the app shell: the sprite, the gallery, the title bar, installable, offline.
block('icons-and-shell', 4, async () => {
const sh = await open();
ok((await sh.evaluate(() => document.querySelectorAll('symbol[id^="rk-i-"]').length)) === 63 && (await sh.evaluate(() => document.querySelectorAll('.icon-gallery li').length)) === 63, 'sixty-three icons in the sprite and the gallery');
ok(await sh.evaluate(() => { const u = document.querySelector('.icon-gallery use'); const b = u.closest('svg').getBBox(); return b.width > 4 && b.height > 4; }), 'an icon draws from the sprite');
ok((await sh.evaluate(() => getComputedStyle(document.querySelector('#titlebar')).display)) === 'none', 'the title bar hides in a browser tab');
await sh.evaluate(() => document.documentElement.setAttribute('data-rk-titlebar', '')); await sh.waitForTimeout(100);
ok((await sh.evaluate(() => getComputedStyle(document.querySelector('#titlebar')).display)) === 'flex' && (await sh.evaluate(() => getComputedStyle(document.querySelector('#titlebar')).getPropertyValue('-webkit-app-region') || getComputedStyle(document.querySelector('#titlebar')).getPropertyValue('app-region'))) === 'drag', 'a native shell shows it: the window’s drag area');
await sh.evaluate(() => window.site.router.navigate('tokens')); await sh.waitForTimeout(TURN);
ok((await text(sh, '#titlebar .rk-titlebar-place')) === 'Every value, a token.' && !(await sh.evaluate(() => document.querySelector('#titlebar [data-rk-back]').hidden)), 'the title bar names the place and offers back');
await sh.evaluate(() => document.documentElement.removeAttribute('data-rk-titlebar'));
const man = await (await fetch(base + (await sh.getAttribute('link[rel=manifest]', 'href')))).json();
ok(man.name === 'Rekta Design' && man.display_override[0] === 'window-controls-overlay' && man.icons.some((i) => i.purpose === 'maskable'), 'a web app manifest with a window-controls overlay and a maskable icon');
ok(await sh.evaluate(() => navigator.serviceWorker.ready.then((r) => !!r.active)), 'the service worker is active');
await sh.waitForTimeout(500);
ok((await text(sh, '#pwa-offline')) === 'yes', 'the page says it works offline');
await sh.context().setOffline(true);
await sh.reload(); await sh.waitForTimeout(1500);
ok((await sh.title()).includes('Rekta Design') && (await sh.evaluate(() => document.querySelectorAll('#tok-body tr').length)) > 100, 'offline, a reload still opens the whole page');
await sh.evaluate(() => window.dispatchEvent(new Event('offline'))); await sh.waitForTimeout(500);
ok((await text(sh, '.rk-banner-word')) === 'offline', 'offline, the banner says so');
await sh.context().setOffline(false);
await sh.close();
});

// Phone: stacked panorama, sticky strip, toasts from the app bar, overflow, the split one pane at a time.
block('phone', 8, async () => {
const m = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
ok((await m.evaluate(() => getComputedStyle(document.querySelector('#pan')).display)) !== 'flex', 'phone: the panorama stacks');
const startPhone = await startLayout(m);
ok(startOk(startPhone, 16), 'phone: the large busy line at the start of a device has the word space-m above the bottom edge, the rest as on a sideways screen', JSON.stringify(startPhone));
await m.evaluate(() => scrollTo(0, 2400)); await m.waitForTimeout(300);
ok((await m.evaluate(() => Math.round(document.querySelector('#nav').getBoundingClientRect().top))) === 0, 'phone: the section strip sticks');
await m.tap('#nav a[href="#feedback"]'); await m.waitForTimeout(900);
ok((await m.evaluate(() => document.querySelector('#feedback').getBoundingClientRect().top)) >= (await m.evaluate(() => document.querySelector('#nav').getBoundingClientRect().bottom)) - 2, 'phone: a jump lands below the strip');
await m.tap('#f-event'); let tb = null;
ok(await until(m, async () => { tb = await m.evaluate(() => { const t = document.querySelector('.rk-toast:not([data-rk-phase])'); return t && !t.getAnimations().some((a) => a.playState === 'running') && { toast: t.getBoundingClientRect().bottom, bar: document.querySelector('#bar').getBoundingClientRect().top }; }); return !!tb && tb.toast <= tb.bar + 1; }, 15000), 'phone: a toast rises from the app bar', JSON.stringify(tb));
ok(await m.evaluate(() => { const b = document.querySelector('#bar'); return b.scrollWidth <= b.clientWidth; }), 'phone: the app bar fits');
await m.setViewportSize({ width: 300, height: 844 }); await m.waitForTimeout(300);
ok(await m.evaluate(() => document.querySelector('#ab-motion').hasAttribute('data-rk-overflow') && !document.querySelector('#ab-more').hidden), 'narrower: what does not fit moves into more');
await m.tap('#ab-more'); await m.waitForTimeout(300);
ok((await m.evaluate(() => [...document.querySelectorAll('.rk-ab-menu .rk-menu-item')].map((b) => b.textContent))).some((t) => t.includes('motion')), 'narrower: more repeats the moved controls');
await m.keyboard.press('Escape');
await m.setViewportSize({ width: 390, height: 844 }); await m.waitForTimeout(300);
// An app bar of its own at 320px: a pinned control stays, the menu keeps a key hint apart, the places step the strip aside.
const bar = await m.evaluate(async () => {
  const wait = window.outlast;
  const icon = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/></svg>';
  const el = document.createElement('div'); el.className = 'rk-appbar'; el.style.cssText = 'width:320px;left:0;right:auto';
  el.innerHTML = `<button class="rk-ab rk-ab-back" type="button">${icon}<span>back</span></button><span class="rk-ab-status"><i class="rk-pulse"></i><span class="rk-ab-k">live</span></span>`
    + `<button class="rk-ab" id="t-search" type="button" data-rk-priority="pinned">${icon}<span>search</span></button>`
    + `<button class="rk-ab" id="t-goto" type="button" aria-keyshortcuts="Control+K Meta+K">${icon}<span>go to</span><span class="rk-key rk-ab-k" aria-hidden="true">Ctrl+K</span></button>`
    + `<button class="rk-ab" type="button" data-rk-priority="5">${icon}<span>other</span></button><button class="rk-ab rk-ab-more" type="button" hidden>${icon}<span>more</span></button>`;
  // The place name as navigation.md gives it: a direct child of the place, right after the strip.
  const name = document.createElement('h1'); name.className = 'rk-place-name'; name.textContent = 'overview';
  const strip = document.querySelector('#nav'); strip.after(name);
  const titleLeft = strip.getBoundingClientRect().left + parseFloat(getComputedStyle(strip).paddingLeft);
  document.querySelector('.rk').append(el);
  const a = Rekta.appbar(el); await wait(100);
  const item = [...el.querySelectorAll('.rk-ab-menu .rk-menu-item')].find((b) => b._rkFor && b._rkFor.id === 't-goto');
  const r = {
    pinned: !el.querySelector('#t-search').hasAttribute('data-rk-overflow') && el.querySelector('#t-goto').hasAttribute('data-rk-overflow') && el.scrollWidth <= el.clientWidth + 1,
    words: item ? item.firstChild.textContent : '(none)', key: item ? (item.querySelector('.rk-menu-key') || {}).textContent : '', ks: item ? item.getAttribute('aria-keyshortcuts') : '',
    nameHidden: name.getBoundingClientRect().height <= 1,
  };
  const pl = document.createElement('nav'); pl.className = 'rk-ab-places';
  pl.innerHTML = `<a class="rk-ab" href="#" aria-current="page">${icon}<span>today</span></a><a class="rk-ab" href="#">${icon}<span>plan</span></a>`;
  el.querySelector('.rk-ab-status').after(pl); await wait(100);
  r.places = el.hasAttribute('data-rk-places') && document.documentElement.hasAttribute('data-rk-places') && getComputedStyle(document.querySelector('#nav')).display === 'none'
    && el.querySelector('#t-search').hasAttribute('data-rk-overflow');
  r.nameShown = name.getBoundingClientRect().height > 20;
  { const t = document.createRange(); t.selectNodeContents(name); r.flush = Math.abs(t.getBoundingClientRect().left - titleLeft); }
  a.destroy(); el.remove(); await wait(50);
  r.after = !document.documentElement.hasAttribute('data-rk-places') && getComputedStyle(document.querySelector('#nav')).display !== 'none';
  name.remove();
  return r;
});
ok(bar.pinned, 'a pinned control stays in the bar; one without a priority moves first');
ok(bar.words === 'go to' && bar.key === 'Ctrl+K' && bar.ks === 'Control+K Meta+K', 'a moved control\'s menu item keeps its key hint apart', JSON.stringify(bar));
ok(bar.places && bar.after, 'places in the bar: data-rk-places on the bar and the root, the strip steps aside, back when it goes');
ok(bar.nameHidden && bar.nameShown, '.rk-place-name shows only while the places are in the bar');
ok(bar.flush < 1, 'right after the strip, the place name stands where the strip\'s title stood', bar.flush);
ok(await m.evaluate(() => { const n = document.querySelectorAll('.rk-place-name'), s = n[0] && getComputedStyle(n[0]);
  return n.length === 1 && n[0].closest('.phone') && n[0].getBoundingClientRect().height > 20 && Math.abs(parseFloat(s.fontSize) - Rekta.tokens.px('--rk-font-size-title')) < 0.5; }), 'the showcase\'s phone shows a place without a title of its own, named by .rk-place-name');
const grow = await m.evaluate(async () => {
  const wait = window.outlast;
  const icon = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/></svg>';
  const el = document.createElement('div'); el.className = 'rk-appbar'; el.style.cssText = 'width:390px;left:0;right:auto';
  el.innerHTML = `<span class="rk-ab-status"><i class="rk-pulse"></i><span class="rk-ab-k" id="t-live">live</span></span><span class="rk-ab-mid" id="t-mid"><span>go to</span><kbd class="rk-key">g</kbd><span>then a place</span></span>`
    + `<button class="rk-ab" type="button">${icon}<span>pause</span></button><button class="rk-ab" type="button">${icon}<span>theme</span></button><button class="rk-ab" type="button">${icon}<span>motion</span></button><button class="rk-ab rk-ab-more" type="button" hidden>${icon}<span>more</span></button>`;
  document.querySelector('.rk').append(el);
  const a = Rekta.appbar(el); await wait(150);
  const r = { fitsFirst: el.scrollWidth <= el.clientWidth + 1 && el.querySelector('.rk-ab-more').hidden, row: getComputedStyle(el.querySelector('#t-mid')).display };
  el.querySelector('#t-live').textContent = 'offline · reconnecting since 14:02'; await wait(200);
  r.grown = !el.querySelector('.rk-ab-more').hidden && !!el.querySelector('[data-rk-overflow]') && el.scrollWidth <= el.clientWidth + 1;
  r.midGone = getComputedStyle(el.querySelector('#t-mid')).display === 'none';
  el.querySelector('#t-live').textContent = 'offline'; el.querySelector('#t-mid').setAttribute('data-rk-priority', 'pinned'); await wait(250);
  r.midPinned = !el.querySelector('.rk-ab-more').hidden && getComputedStyle(el.querySelector('#t-mid')).display !== 'none' && el.querySelector('#t-mid').getBoundingClientRect().width >= el.querySelector('#t-mid').scrollWidth - 1 && el.scrollWidth <= el.clientWidth + 1;
  a.destroy(); el.remove();
  return r;
});
ok(grow.fitsFirst && /flex/.test(grow.row), 'the middle lays its parts out in a row', JSON.stringify(grow));
ok(grow.grown && grow.midGone, 'a live word that grows moves a control into more, by itself', JSON.stringify(grow));
ok(grow.midPinned, 'a pinned middle (a key waiting for its second) stays while more shows', JSON.stringify(grow));
// On touch a tap on a disabled app-bar control shows its reason (#126); a tap on one that can act shows nothing.
await m.evaluate(() => {
  const el = document.createElement('div'); el.className = 'rk-appbar'; el.id = 't-bar'; el.style.cssText = 'width:390px;left:0;right:auto;bottom:120px';
  el.innerHTML = '<button class="rk-ab" id="t-print" type="button"><span>print</span></button><button class="rk-ab" id="t-ok" type="button" data-rk-tip="share it"><span>share</span></button>';
  document.querySelector('.rk').append(el);
  Rekta.disable(el.querySelector('#t-print'), 'needs a printer');
});
const tipNow = () => m.evaluate(() => { const t = document.querySelector('.rk-tip'); return t && t.matches(':popover-open') ? t.textContent : ''; });
await m.tap('#t-ok'); await m.waitForTimeout(150); const okTip = await tipNow();
await m.tap('#t-print', { force: true }); await m.waitForTimeout(150); const why = await tipNow();
ok(okTip === '' && why === 'needs a printer', 'touch: a tap shows a disabled control\'s reason, and no other tip', `${okTip} / ${why}`);
await m.evaluate(() => document.querySelector('#t-bar').remove());
await m.evaluate(() => scrollTo(0, 0)); await m.waitForTimeout(200);
await m.tap('#tile-notes'); await m.waitForTimeout(TURN);
ok(await visible(m, 'notes') && !(await m.evaluate(() => document.querySelector('#back').hidden)), 'phone: a tile opens the place, back shows');
await m.tap('#back'); await m.waitForTimeout(TURN);
ok(await visible(m, 'home'), 'phone: the app bar back returns');
ok((await m.evaluate(() => Math.round(document.querySelector('#reset').getBoundingClientRect().height))) === 44, 'touch: 44px controls');
await m.evaluate(() => window.site.router.navigate('tokens')); await m.waitForTimeout(TURN);
ok((await m.evaluate(() => getComputedStyle(document.querySelector('#tok-body tr')).display)) === 'flex', 'phone: table rows stack', await m.evaluate(() => getComputedStyle(document.querySelector('#tok-body tr')).display));
await m.tap('#tok-body tr[data-name="bg"] th a'); await m.waitForTimeout(TURN);
ok(await m.evaluate(() => document.querySelector('#tokens-list').hidden && !document.querySelector('#tokens-detail').hidden) && (await m.evaluate(() => document.activeElement.id)) === 'token-title', 'phone: the token replaces the list, focus on it', await focused(m));
await m.screenshot({ path: join(shots, 'phone-token.png') });
await m.goBack(); await m.waitForTimeout(TURN);
ok(await m.evaluate(() => !document.querySelector('#tokens-list').hidden), 'phone: back returns to the list', await focused(m));
await m.close();
});

// A sheet with classic scrollbars (Playwright hides them by default, so this browser shows them): it spans a phone,
// sits in the middle of a wide window, and nothing behind it shifts.
block('sheet-classic-scrollbars', 5, async () => {
  const sb = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
  for (const w of [375, 1000]) {
    const n = await outlast(await sb.newPage({ viewport: { width: w, height: 700 } }));
    n.on('pageerror', (e) => errors.push(`${w}/scrollbars: ${e.message}`));
    await n.goto(base); await n.waitForTimeout(1200);
    await n.evaluate(() => { const d = document.createElement('div'); d.style.height = '3000px'; document.body.append(d); });
    const before = await n.evaluate(() => ({ gutter: innerWidth - document.documentElement.clientWidth, title: document.querySelector('#overview-title').getBoundingClientRect().right }));
    await n.evaluate(() => document.querySelector('#sheet').showModal()); await n.waitForTimeout(500);
    const r = await n.evaluate(() => { const b = document.querySelector('#sheet').getBoundingClientRect(); return { x: Math.round(b.x), w: Math.round(b.width), centre: Math.round(b.x + b.width / 2), vw: innerWidth, title: document.querySelector('#overview-title').getBoundingClientRect().right }; });
    const placed = w < 600 ? r.x === 0 && r.w === r.vw : Math.abs(r.centre - r.vw / 2) <= 1;
    ok(before.gutter > 0 && placed && Math.abs(r.title - before.title) < 1, `a sheet at ${w}px with classic scrollbars: ${w < 600 ? 'the whole width' : 'centred'}, nothing behind shifts`, JSON.stringify({ ...before, ...r }));
    await n.close();
  }
  await sb.close();
});

// The thin scrollbar: its two sizes are tokens, every scroller asks for the native thin bar in line (the
// strip and the recent stack hide theirs), and the name --rk-scrollbar stays the sheet's hook.
block('thin-scrollbar', 2, async () => {
  const n = await open();
  const r = await n.evaluate(() => {
    const px = (v) => Rekta.tokens.px(v), root = getComputedStyle(document.documentElement);
    const probe = document.createElement('i'); probe.style.color = 'var(--rk-line)'; document.body.append(probe);
    const low = getComputedStyle(probe).color;
    const fixtures = {   // a selector's element, made where the showcase has none yet
      root: null, panorama: '#pan', section: '.rk-panorama .rk-sec', virtual: '.rk-virtual', tableWrap: '.rk-table-wrap', float: '.rk-float', sheet: '.rk-sheet',
      facet: "[data-rk-wide]:not(.rk-pivot) > [role='tabpanel']", sideSheet: '.rk-sheet.rk-sheet--side', session: '.rk-sheet.rk-session', palette: '.rk-palette > ul', splitList: '.rk-split > .rk-split-list', splitDetail: '.rk-split > .rk-split-detail',
      pivot: '.rk-pivot', recent: '.rk-recent > .rk-tiles',
    };
    const made = { facet: '<div data-rk-wide><div role="tabpanel"></div></div>', virtual: '<div class="rk-virtual"></div>', tableWrap: '<div class="rk-table-wrap"></div>', float: '<div class="rk-float"></div>', palette: '<div class="rk-palette"><ul></ul></div>',
      splitList: '<div class="rk-split"><div class="rk-split-list"></div><div class="rk-split-detail"></div></div>', recent: '<div class="rk-recent"><div class="rk-tiles"></div></div>' };
    const host = document.createElement('div'); document.body.append(host);
    const seen = {};
    for (const [k, sel] of Object.entries(fixtures)) {
      let el = sel === null ? document.documentElement : document.querySelector(sel);
      if (!el && made[k]) { host.insertAdjacentHTML('beforeend', made[k]); el = host.querySelector(sel); }
      if (!el && k === 'sheet') { host.insertAdjacentHTML('beforeend', '<dialog class="rk-sheet"></dialog>'); el = host.querySelector('.rk-sheet'); }
      if (!el && k === 'sideSheet') { host.insertAdjacentHTML('beforeend', '<dialog class="rk-sheet rk-sheet--side"></dialog>'); el = host.querySelector('.rk-sheet--side'); }
      if (!el && k === 'session') { host.insertAdjacentHTML('beforeend', '<dialog class="rk-sheet rk-session"></dialog>'); el = host.querySelector('.rk-session'); }
      if (!el && k === 'pivot') { host.insertAdjacentHTML('beforeend', '<nav class="rk-pivot"></nav>'); el = host.querySelector('.rk-pivot'); }
      const s = el && getComputedStyle(el);
      seen[k] = s ? [s.scrollbarWidth, s.scrollbarColor.startsWith(low)] : null;
    }
    return { thickness: px('--rk-scrollbar-thickness'), grip: px('--rk-scrollbar-grip-min'), hook: root.getPropertyValue('--rk-scrollbar').trim(), seen };
  });
  const hidden = ['pivot', 'recent'], thin = Object.keys(r.seen).filter((k) => !hidden.includes(k));
  ok(r.thickness === 6 && r.grip === 11 && r.hook === '', 'the thin scrollbar: 6px across, a grip of at least 11px, --rk-scrollbar left to the sheet', JSON.stringify(r));
  ok(thin.every((k) => r.seen[k] && r.seen[k][0] === 'thin' && r.seen[k][1]), 'the thin scrollbar: every scroller asks for thin in line', JSON.stringify(r.seen));
  ok(hidden.every((k) => r.seen[k] && r.seen[k][0] === 'none'), 'the thin scrollbar: the section strip and the recent stack hide theirs', JSON.stringify(r.seen));
  await n.close();
});

const setSize = (pg, v) => pg.evaluate((x) => { const r = document.querySelector(`input[name=b-size][value="${x}"]`); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }, v);
const filterComp = (pg, v) => pg.evaluate((x) => { const i = document.querySelector('#comp-q'); i.value = x; i.dispatchEvent(new Event('input', { bubbles: true })); }, v);
// Motion that follows a change of content: tiles re-flow, flip and peek; rows come and go; a sheet leaves.
block('content-motion', 6, async () => {
const q = await open();
const anims = (sel) => q.evaluate((s) => [...document.querySelectorAll(s)].reduce((n, el) => n + el.getAnimations().length, 0), sel);
// the change and the look in one step, so a slow runner cannot miss the 250ms slide
const resized = await q.evaluate(() => {
  const r = document.querySelector('input[name=b-size][value="h2"]'); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true }));
  const n = (s) => [...document.querySelectorAll(s)].reduce((k, el) => k + el.getAnimations().length, 0);
  return { tile: n('#built'), next: n('#built ~ .rk-tile'), slide: !!document.querySelector('#builder .rk-segments-slide') };
});
ok(resized.tile > 0 && resized.next > 0, 'a resized tile scales to its size and its neighbours glide', JSON.stringify(resized));
ok(resized.slide, 'the segments accent slides to the new choice');
await q.waitForTimeout(500);
ok(await anims('#built, #built ~ .rk-tile') === 0 && await q.evaluate(() => document.querySelector('#built').classList.contains('rk-h2') && !document.querySelector('.rk-segments-slide')), 'the re-flow settles');
await q.evaluate(() => { const v = document.querySelector('#b-value'); v.value = '13'; v.dispatchEvent(new Event('input', { bubbles: true })); });
ok(await q.evaluate(() => document.querySelectorAll('#built > .rk-stat').length === 2 && document.querySelector('#built > .rk-stat[aria-hidden] b').textContent === '12'), 'a new number peeks in: the old one leaves upwards');
const settled = () => q.evaluate(() => document.querySelectorAll('#built > .rk-stat').length === 1 && document.querySelector('#built .rk-stat b').textContent === '13');
ok(await until(q, settled, 4000), 'the peek settles on the new number');
ok(await q.evaluate(() => { const v = document.querySelector('#b-status'); v.value = 'error'; v.dispatchEvent(new Event('change', { bubbles: true })); const t = document.querySelector('#built'); return t.dataset.status === 'error' && t.getAnimations().every((a) => a instanceof CSSTransition) && t.getAnimations({ subtree: true }).length > 0 && [...t.children].some((c) => c.getAttribute('aria-hidden') === 'true'); }), 'a new status peeks in: the tile stands and changes its colour, its words move');
ok(await until(q, () => q.evaluate(() => { const t = document.querySelector('#built'); return t.dataset.status === 'error' && t.getAnimations({ subtree: true }).length === 0 && document.querySelectorAll('#built .rk-stat').length === 1; }), 4000), 'and it settles with the new status');
ok(await q.evaluate(() => { document.querySelector('#tile-pin').click(); const t = document.querySelector('#live-tiles [data-pinned]'); return !!t && t.previousElementSibling.id === 'tile-seen' && t.getAnimations().length > 0; }), 'a pinned tile builds in after the first one');
await until(q, () => q.evaluate(() => document.querySelector('#live-tiles [data-pinned]').getAnimations().length === 0), 4000);
await q.evaluate(() => document.querySelector('#tile-unpin').click());
ok(await until(q, () => q.evaluate(() => !document.querySelector('#live-tiles [data-pinned]') && document.querySelector('#tile-seen').nextElementSibling.dataset.live === 'moves'), 4000), 'unpinned, it leaves and the tiles close up');
ok(await q.evaluate(() => { const i = document.querySelector('#comp-q'); i.value = 'spark'; i.dispatchEvent(new Event('input', { bubbles: true })); const rows = [...document.querySelectorAll('#comp-body tr')]; return rows.every((r) => !r.hidden) && rows.some((r) => r.getAnimations().length); }), 'filtered rows leave before they hide');
await until(q, async () => (await q.evaluate(() => document.querySelectorAll('#comp-body tr:not([hidden])').length)) === 1, 4000);
ok((await q.evaluate(() => document.querySelectorAll('#comp-body tr:not([hidden])').length)) === 1, 'then only the matching row stays', await q.evaluate(() => document.querySelectorAll('#comp-body tr:not([hidden])').length));
ok(await q.evaluate(async () => {
  const i = document.querySelector('#comp-q'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true }));
  for (let n = 0; n < 120; n += 1) {   // frame by frame: the rows are back while some still slide, however late the first frame
    if (document.querySelectorAll('#comp-body tr:not([hidden])').length > 1 && [...document.querySelectorAll('#comp-body tr')].some((r) => r.getAnimations().length)) return true;
    await new Promise((r) => requestAnimationFrame(r));
  }
  return false;
}), 'cleared, the rows come back and slide in');
await q.waitForTimeout(600);
await q.evaluate(() => document.querySelector('#press-sheet').showModal()); await q.waitForTimeout(300);
ok(await q.evaluate(() => { const d = document.querySelector('#press-sheet'); d.close(); return d.open && d.dataset.rkPhase === 'leaving'; }), 'a closing sheet leaves before it closes');
ok(await until(q, async () => !(await q.evaluate(() => document.querySelector('#press-sheet').open))), 'then it is closed');
await q.evaluate(() => {      // every shape the line takes on its way, so slow that a busy machine draws some of them
  document.documentElement.style.setProperty('--rk-duration-whole', '4000ms');
  const line = document.querySelector('#chart-line path.rk-line'); window.bends = [line.getAttribute('d')];
  new MutationObserver(() => window.bends.push(document.querySelector('#chart-line path.rk-line').getAttribute('d'))).observe(document.querySelector('#chart-line'), { subtree: true, childList: true, attributes: true, attributeFilter: ['d'] });
  const r = document.querySelector('input[name=line-what][value=reviews]'); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); });
await until(q, () => q.evaluate(() => new Set(window.bends).size > 2), 15000); const bends = await q.evaluate(() => { document.documentElement.style.removeProperty('--rk-duration-whole'); return new Set(window.bends).size; });
ok(bends > 2 && (await q.evaluate(() => document.querySelectorAll('#chart-line path.rk-line:not([data-rk-draw])').length)) === 2, 'new figures on the same days: the lines bend to them, not drawn again', bends);
await q.evaluate(() => window.site.files.expandAll(false)); await q.waitForTimeout(600);
ok(await q.evaluate(() => { window.site.files.expandAll(true); return [...document.querySelectorAll('#tree [role=group]')].some((u) => u.getAnimations().length); }), 'a tree branch opens to its height');
await q.close();
});

// Shell patterns (#89 to #98): a side panel from the trailing edge with a list chosen in place, a level indicator,
// entries removed by Delete, a button or a drag, a launch tile, the title bar's window buttons and inactive name, and
// running things in an app bar without a live state.
block('side-panel-and-level', 7, async () => {
const sp = await open();
// The face's disambiguation set (typography.md): the I has serifs and the l a tail, so they are wider than the plain strokes,
// in running text and beside tabular figures, which still make every digit one width.
const faceSet = await sp.evaluate(async () => {
  await document.fonts.load('16px Figtree', 'Il10'); await document.fonts.ready;
  const host = document.querySelector('.rk');
  const width = (css, text) => { const s = document.createElement('span'); s.style.cssText = `position:fixed;left:0;top:0;white-space:pre;visibility:hidden;${css}`; s.textContent = text; host.append(s); const w = s.getBoundingClientRect().width; s.remove(); return w; };
  const word = 'IlIlIl', tabular = 'font-variant-numeric:tabular-nums';
  return { plain: width('font-feature-settings:normal', word), inherited: width('', word), named: width('font-feature-settings:"ss02"', word), beside: width(tabular, word),
    digitsTabular: [width(tabular, '1111'), width(tabular, '0000')], digitsPlain: [width('', '1111'), width('', '0000')] };
});
ok(faceSet.inherited > faceSet.plain * 1.2 && faceSet.inherited === faceSet.named, 'the disambiguation set is on in the page: I and l are the wider, marked letters', JSON.stringify(faceSet));
ok(faceSet.beside === faceSet.inherited && faceSet.digitsTabular[0] === faceSet.digitsTabular[1] && faceSet.digitsPlain[0] !== faceSet.digitsPlain[1], 'tabular figures keep the set, and still make every digit one width', JSON.stringify(faceSet));
const panel = await sp.evaluate(async () => {
  const wait = (t) => new Promise((res) => setTimeout(res, t));
  const d = document.createElement('dialog'); d.className = 'rk-sheet rk-sheet--side'; d.id = 't-panel';
  d.innerHTML = '<form method="dialog"><button class="rk-btn rk-btn--icon rk-btn--quiet rk-sheet-close" value="cancel" aria-label="close">×</button>'
    + '<section class="rk-region" data-rk-group id="t-group"><p class="rk-kicker">network</p><button class="rk-btn" type="button" id="t-wifi" data-rk-in="t-nets" data-rk-in-name="wi-fi">wi-fi · home</button></section>'
    + '<section class="rk-region" id="t-nets" aria-label="wi-fi" hidden><button class="rk-btn" type="button" id="t-net1">home</button><button class="rk-btn" type="button">office</button></section></form>';
  document.querySelector('.rk').append(d);
  Rekta.sheet(d); window.tIn = Rekta.inPlace(d);
  d.showModal();
  const moving = d.getAnimations().length > 0;
  // Measured once its slide in has ended, not after a fixed wait a busy runner may not have reached.
  await Promise.all(d.getAnimations().map((x) => x.finished.catch(() => {})));
  const r = d.getBoundingClientRect();
  return { moving, right: r.right, vw: innerWidth, h: r.height, vh: innerHeight, w: Math.round(r.width), want: Math.round(2 * Rekta.tokens.px('--rk-tile-unit') + Rekta.tokens.px('--rk-space-s') + 2 * Rekta.tokens.px('--rk-space-m')) };
});
ok(panel.moving && Math.abs(panel.right - panel.vw) < 1 && Math.abs(panel.h - panel.vh) < 1 && panel.w === panel.want, 'a side panel slides in at the trailing edge, full height, two tile units wide with its padding', JSON.stringify(panel));
await sp.click('#t-wifi'); await sp.waitForTimeout(400);
const chose = await sp.evaluate(() => ({ group: document.querySelector('#t-group').hidden, list: !document.querySelector('#t-nets').hidden, back: (document.querySelector('#t-nets > .rk-in-back') || {}).textContent, focus: document.activeElement.id, depth: window.tIn.depth }));
ok(chose.group && chose.list && chose.back === 'back · wi-fi' && chose.focus === 't-net1' && chose.depth === 1, 'choosing in place: the list takes the group\'s place under "back · name", focus in it', JSON.stringify(chose));
await sp.keyboard.press('Escape'); await sp.waitForTimeout(400);
const back1 = await sp.evaluate(() => ({ open: document.querySelector('#t-panel').open, group: !document.querySelector('#t-group').hidden, list: document.querySelector('#t-nets').hidden, focus: document.activeElement.id }));
ok(back1.open && back1.group && back1.list && back1.focus === 't-wifi', 'Escape goes back to the group first; the panel stays open', JSON.stringify(back1));
await sp.click('#t-wifi'); await sp.waitForTimeout(400); await sp.keyboard.press('ArrowLeft'); await sp.waitForTimeout(300);
ok(await sp.evaluate(() => !document.querySelector('#t-group').hidden && document.activeElement.id === 't-wifi'), '← goes back too');
const leaving = await sp.evaluate(async () => {
  const d = document.querySelector('#t-panel'); d.close();
  // What it does is read from its own leaving animation, not sampled at a moment a busy runner may not have reached.
  const own = d.getAnimations().find((a) => !(a instanceof CSSAnimation) && !a.effect.pseudoElement), frames = own ? own.effect.getKeyframes() : [];
  return { phase: d.dataset.rkPhase, to: frames.length ? frames.at(-1).transform : '', fades: frames.some((f) => 'opacity' in f), d: own ? own.effect.getTiming().duration : 0 };
});
ok(leaving.phase === 'leaving' && leaving.to === 'translateX(100%)' && !leaving.fades && leaving.d > 0, 'it leaves whole towards its trailing edge', JSON.stringify(leaving));
ok(await until(sp, async () => !(await sp.evaluate(() => document.querySelector('#t-panel').open))), 'then it is closed');
await sp.evaluate(() => document.querySelector('#t-panel').remove());
// The level indicator: one toast, again with the same word it stays and its value changes; it goes timing.level after.
const lv1 = await sp.evaluate(() => {      // read in the turn that calls it up: it stands for 1.5s only
  const reg = document.createElement('div'); reg.className = 'rk-toasts'; reg.setAttribute('role', 'status'); reg.id = 't-toasts';
  document.querySelector('.rk').append(reg); window.tToasts = Rekta.toaster(reg);
  window.tToasts.level('volume', 0.4, { icon: 'theme' });
  const t = document.querySelector('#t-toasts .rk-toast');
  return { level: t.classList.contains('rk-toast--level'), word: t.querySelector('.rk-toast-msg').textContent, fig: t.querySelector('.rk-toast-level').textContent, v: t.querySelector('.rk-meter').style.getPropertyValue('--rk-v'), icon: !!t.querySelector('svg.rk-icon'), act: !!t.querySelector('button') };
});
ok(lv1.level && lv1.word === 'volume' && lv1.fig === '40%' && lv1.v === '0.4' && lv1.icon && !lv1.act, 'a level indicator: icon, word, meter and figure, no action', JSON.stringify(lv1));
await until(sp, async () => (await sp.evaluate(() => document.querySelectorAll('#t-toasts .rk-toast').length)) === 0, 15000);   // the first one has gone
// Pressed again 0.7s in, and looked at 1s after that: past timing.level from the first press, so it stands only if its
// time started again. Timed in the page, so round trips to a busy runner do not move the presses.
const lv2 = await sp.evaluate(async () => {
  const wait = (t) => new Promise((r) => setTimeout(r, t));
  window.tToasts.level('volume', 0.5); window.tLevelEl = document.querySelector('#t-toasts .rk-toast:not([data-rk-phase])');
  await wait(700);
  window.tToasts.level('volume', 0.6);
  await wait(1000);
  const all = document.querySelectorAll('#t-toasts .rk-toast');
  return { n: all.length, same: all[0] === window.tLevelEl, fig: all[0].querySelector('.rk-toast-level').textContent, leaving: all[0].hasAttribute('data-rk-phase') };
});
ok(lv2.n === 1 && lv2.same && lv2.fig === '60%' && !lv2.leaving, 'pressed again, it stays and only its value changes; its time starts again', JSON.stringify(lv2));
ok(await until(sp, async () => (await sp.evaluate(() => document.querySelectorAll('#t-toasts .rk-toast').length)) === 0, 3500), 'it goes timing.level after the last change');
await sp.evaluate(() => { window.tToasts.destroy(); document.querySelector('#t-toasts').remove(); });
});

// Removing entries: Delete moves focus on, a button, a drag past half; a short drag glides back and clicks nothing.
block('removing-entries', 4, async () => {
const sp = await open();
await sp.evaluate(() => {
  const ul = document.createElement('ul'); ul.className = 'rk-rows'; ul.id = 't-rem'; ul.style.cssText = 'position:fixed;left:200px;top:200px;width:300px;background:var(--rk-bg);z-index:5;margin:0';
  ul.innerHTML = ['a', 'b', 'c', 'd'].map((x) => `<li id="t-r-${x}" tabindex="0"><span>${x}</span><button class="rk-btn rk-btn--icon rk-btn--quiet" type="button" data-rk-remove aria-label="dismiss">×</button></li>`).join('');
  document.body.append(ul);
  window.tRemoved = []; window.tClicks = 0;
  ul.addEventListener('click', () => { window.tClicks += 1; });
  Rekta.removable(ul, { onRemove: (li, { left }) => { window.tRemoved.push(`${li.id.slice(4)}:${left}`); li.remove(); } });
  document.querySelector('#t-r-b').focus();
});
await sp.keyboard.press('Delete');
const del = await sp.evaluate(() => ({ removed: window.tRemoved.join(), focus: document.activeElement.id, attr: document.querySelector('#t-rem').hasAttribute('data-rk-removable'), ta: getComputedStyle(document.querySelector('#t-r-a')).touchAction }));
ok(del.removed === 'b:false' && del.focus === 't-r-c' && del.attr && del.ta === 'pan-y', 'Delete removes the focused entry, focus moves to the next', JSON.stringify(del));
await sp.click('#t-r-a [data-rk-remove]');
ok((await sp.evaluate(() => window.tRemoved.join())) === 'b:false,a:false', 'its remove button removes it');
const dragRow = async (sel, dx) => {
  const b = await sp.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height / 2 }; }, sel);
  await sp.mouse.move(b.x, b.y); await sp.mouse.down();
  for (let i = 1; i <= 8; i += 1) { await sp.mouse.move(b.x + (dx * i) / 8, b.y); await sp.waitForTimeout(16); }
  const mid = await sp.evaluate((s) => new DOMMatrixReadOnly(getComputedStyle(document.querySelector(s)).transform).m41, sel);
  await sp.mouse.up();
  return mid;
};
const followed = await dragRow('#t-r-c', 60);
await until(sp, async () => (await sp.evaluate(() => new DOMMatrixReadOnly(getComputedStyle(document.querySelector('#t-r-c')).transform).m41)) === 0, 3000);
const short = await sp.evaluate(() => ({ removed: window.tRemoved.length, there: !!document.querySelector('#t-r-c'), x: new DOMMatrixReadOnly(getComputedStyle(document.querySelector('#t-r-c')).transform).m41, clicks: window.tClicks }));
ok(Math.round(followed) === 60 && short.removed === 2 && short.there && short.x === 0 && short.clicks === 1, 'dragged a little, the entry follows and glides back; the drag clicks nothing', JSON.stringify({ followed, ...short }));
await dragRow('#t-r-d', 200);
ok(await until(sp, async () => (await sp.evaluate(() => window.tRemoved.join())) === 'b:false,a:false,d:true'), 'dragged past half its width, it leaves that way and is removed', await sp.evaluate(() => window.tRemoved.join()));
await sp.evaluate(() => document.querySelector('#t-rem').remove());
// A refused send: the sentence arrives under the field, the field waves once and takes input at once. A check while
// someone fills the form shows its sentence only.
const refusedSend = await sp.evaluate(() => {
  const f = document.createElement('form'); f.innerHTML = '<p class="rk-field"><label for="t-pw">password</label><input class="rk-input" id="t-pw"></p><button type="submit">sign in</button>';
  document.querySelector('.rk').append(f);
  const form = Rekta.form(f, { validators: { 't-pw': (v) => (v === 'right' ? null : 'That is not the password. Type it again.') } }), input = f.querySelector('input');
  const waves = () => input.getAnimations().filter((a) => a.id === 'rk-refuse');
  const out = {};
  form.check(); out.checked = waves().length;
  form.clear(); f.requestSubmit();
  const w = waves()[0], k = w.effect.getKeyframes(), h = f.querySelector('.rk-hint').getAnimations()[0], g = h.effect.getKeyframes();
  out.waves = waves().length; out.to = k[1].transform; out.first = Math.round(k[1].computedOffset * w.effect.getTiming().duration); out.all = w.effect.getTiming().duration;
  out.sentence = [g[0].transform, g[0].opacity, h.effect.getTiming().duration, h.effect.getTiming().easing].join(' '); out.input = !input.disabled && !input.readOnly && !input.inert;
  form.destroy(); f.remove();
  return out;
});
ok(refusedSend.checked === 0 && refusedSend.waves === 1 && refusedSend.to === 'translateX(16px)' && refusedSend.first === 100 && refusedSend.all === 350 && refusedSend.input, 'a refused send waves its field once, 16px aside in 100ms and back in 250ms, and the field takes input', JSON.stringify(refusedSend));
ok(refusedSend.sentence === 'translateY(-8px) 0 400 cubic-bezier(0.15, 0.98, 0.29, 1)', 'its sentence arrives from 8px above over 400ms', JSON.stringify(refusedSend));
// A side panel's parts rise in four waves at most, the title and the way out beside it first.
const panelWaves = await sp.evaluate(() => {
  const d = document.createElement('dialog'); d.className = 'rk-sheet rk-sheet--side';
  d.innerHTML = '<form method="dialog"><p class="rk-kicker">k</p><h2 class="rk-group">title</h2><button class="rk-sheet-close" value="cancel">x</button><div class="rk-levels"><div data-rk-group><p>a</p><p>b</p><p>c</p><p>d</p></div><div id="t-l" hidden>level</div></div></form>';
  document.querySelector('.rk').append(d);
  const s = Rekta.sheet(d); d.showModal();
  const rises = [...d.querySelectorAll('*')].map((el) => [el, el.getAnimations().find((a) => a.id === 'rk-rise')]).filter(([, a]) => a);
  const out = { order: rises.map(([el, a]) => `${el.textContent}${a.effect.getTiming().delay}`).join(), from: rises[1][1].effect.getKeyframes()[0].transform, time: rises[1][1].effect.getTiming().duration };
  d.close(); d.close(); s.destroy(); d.remove();
  return out;
});
ok(panelWaves.order === 'k0,title0,x0,a75,b150,c225,d225' && panelWaves.from === 'translateY(32px)' && panelWaves.time === 600, 'the parts of a side panel rise in waves 75ms apart, the title first, the rest with the fourth', JSON.stringify(panelWaves));
// A finger's momentum decides before half the way too, in its direction; slow or resting, and for a mouse, half the way
// decides. What is left of the way takes its share of the time, 100ms at least. The events carry times of their own.
const throws = await sp.evaluate(async () => {
  const ul = document.createElement('ul'); ul.className = 'rk-rows'; ul.style.cssText = 'position:fixed;left:200px;top:200px;width:400px;margin:0';
  document.body.append(ul);
  const handle = Rekta.removable(ul, { onRemove: (li) => li.remove() });
  const go = (type, path) => {
    const li = document.createElement('li'); li.textContent = 'entry'; ul.replaceChildren(li);
    const send = (name, x, t) => { const e = new PointerEvent(name, { bubbles: true, button: 0, pointerId: 7, pointerType: type, clientX: 300 + x, clientY: li.getBoundingClientRect().top + 5 }); Object.defineProperty(e, 'timeStamp', { value: t }); li.dispatchEvent(e); };
    send('pointerdown', 0, 0);
    for (const [x, t] of path) send('pointermove', x, t);
    const [x, t] = path.at(-1); send('pointerup', x, path.rest ? t + path.rest : t + 5);
    const a = li.getAnimations().at(-1), k = a.effect.getKeyframes().at(-1), time = a.effect.getTiming().duration;
    a.cancel();
    return `${'opacity' in k && k.opacity === '0' ? 'gone' : 'back'} ${Math.round(time)}`;
  };
  const resting = Object.assign([[20, 20], [100, 60]], { rest: 400 });
  const out = {
    flick: go('touch', [[20, 20], [60, 40], [100, 60]]), slow: go('touch', [[20, 20], [60, 500], [70, 560], [80, 620]]), resting: go('touch', resting), paused: go('touch', Object.assign([[20, 20], [90, 60]], { rest: 60 })),
    thrownBack: go('touch', [[200, 200], [300, 300], [280, 420], [240, 440]]), mouse: go('mouse', [[20, 20], [60, 40], [100, 60]]), pastHalf: go('touch', [[200, 900], [240, 1500], [300, 3000]]),
  };
  handle.destroy(); ul.remove();
  return out;
});
ok(throws.flick === 'gone 113' && throws.thrownBack === 'back 150', 'a finger that throws an entry decides by its direction, before half the way and past it', JSON.stringify(throws));
ok(throws.slow === 'back 100' && throws.resting === 'back 100' && throws.paused === 'back 100' && throws.mouse === 'back 100' && throws.pastHalf === 'gone 100', 'slow, at rest or with a mouse half the way decides; the rest takes its share of the time, 100ms at least', JSON.stringify(throws));
// Turning round: closed while they still come, a sheet and a side panel start back from where they stand and take the
// share of the leaving time that is left of the way; an entry that leaves while it arrives does the same.
const turned = await sp.evaluate(async () => {
  const frame = () => new Promise((r) => requestAnimationFrame(r)), out = {};
  for (const side of [false, true]) {
    const d = document.createElement('dialog'); d.className = `rk-sheet${side ? ' rk-sheet--side' : ''}`; d.innerHTML = '<button>x</button>'; document.querySelector('.rk').append(d);
    const s = Rekta.sheet(d); d.showModal(); await frame();
    const coming = d.getAnimations().find((a) => a.animationName); coming.pause(); coming.currentTime = side ? 90 : 60;
    const at = getComputedStyle(d), way = side ? 1 - Math.abs(new DOMMatrix(at.transform).m41) / d.offsetWidth : +at.opacity, from = at.transform;
    d.close();
    const back = d.getAnimations().find((a) => !a.animationName && !a.effect.pseudoElement), full = side ? 250 : 150;
    out[side ? 'panel' : 'sheet'] = { way: way > 0.2 && way < 0.95, from: back.effect.getKeyframes()[0].transform === from, time: Math.abs(back.effect.getTiming().duration - Math.max(100, full * way)) < 1 };
    d.close(); s.destroy(); d.remove();
  }
  return out;
});
ok(Object.values(turned).every((x) => x.way && x.from && x.time), 'a sheet and a side panel closed on their way in turn round where they stand, in the share of the time', JSON.stringify(turned));
// When no entry is left, focus goes to the control before the list, else to the focus fallback: Delete, the row's
// button, a swipe, and a "dismiss all" that hides itself with the list.
const lastGone = async (how) => {
  await sp.evaluate(() => {
    const box = document.createElement('div'); box.id = 't-last'; box.style.cssText = 'position:fixed;left:200px;top:200px;width:300px;background:var(--rk-bg);z-index:5';
    box.innerHTML = '<button id="t-l-pre" class="rk-btn" type="button">before</button><ul class="rk-rows" id="t-l-list" style="margin:0"><li id="t-l-a" tabindex="0"><span>a</span><button class="rk-btn rk-btn--icon rk-btn--quiet" type="button" data-rk-remove aria-label="dismiss">×</button></li></ul><button id="t-l-all" class="rk-btn" type="button">dismiss all</button><button id="t-l-post" class="rk-btn" type="button">after</button>';
    document.body.append(box);
    const handle = Rekta.removable(box.querySelector('ul'), { onRemove: (li) => li.remove() });
    box.querySelector('#t-l-all').addEventListener('click', (e) => { const had = document.activeElement === e.currentTarget; box.querySelector('li').remove(); e.currentTarget.hidden = true; if (had) handle.focusBefore(); });
  });
  if (how === 'delete') { await sp.focus('#t-l-a'); await sp.keyboard.press('Delete'); }
  if (how === 'button') { await sp.focus('#t-l-a [data-rk-remove]'); await sp.keyboard.press('Enter'); }
  if (how === 'swipe') await dragRow('#t-l-a', 280);
  if (how === 'all') { await sp.focus('#t-l-all'); await sp.keyboard.press('Enter'); }
  // The swipe's leave animation ends, then the entry goes and the focus moves in one step: wait for the entry, not a time.
  await until(sp, () => sp.evaluate(() => !document.querySelector('#t-l-a')), 5000);
  const at = await sp.evaluate(() => document.activeElement.id);
  await sp.evaluate(() => document.querySelector('#t-last').remove());
  return at;
};
for (const how of ['delete', 'button', 'swipe', 'all']) {
  const at = await lastGone(how);
  ok(at === 't-l-pre', `the last entry gone by ${how === 'all' ? '"dismiss all" by keyboard' : how}: focus goes to the control before the list`, at);
}
const fallback = await sp.evaluate(async () => {
  const keep = [...document.body.children];
  const hidden = keep.map((e) => [e, e.hidden]); keep.forEach((e) => { e.hidden = true; });
  const ul = document.createElement('ul'); ul.className = 'rk-rows'; ul.id = 't-f-list';
  ul.innerHTML = '<li id="t-f-a" tabindex="0"><span>a</span></li>';
  const fb = document.createElement('h2'); fb.id = 't-f-fb'; fb.textContent = 'fallback'; fb.setAttribute('data-rk-focus-fallback', '');
  document.body.prepend(ul); document.body.append(fb);
  Rekta.removable(ul, { onRemove: (li) => li.remove() });
  document.querySelector('#t-f-a').focus();
  const was = document.activeElement.id;
  document.querySelector('#t-f-a').dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
  const now = document.activeElement.id;
  ul.remove(); fb.remove(); hidden.forEach(([e, h]) => { e.hidden = h; });
  return { was, now };
});
ok(fallback.was === 't-f-a' && fallback.now === 't-f-fb', 'with nothing focusable before the list, focus goes to the place\'s focus fallback', JSON.stringify(fallback));
// The control before the list is the tab stop Shift+Tab would reach: a pivot's chosen tab, a group's checked radio,
// one that can take focus; in a modal sheet, one in the sheet. With entries left, focus stays among them.
const stopBefore = await sp.evaluate(() => {
  const run = (html, setup) => {
    const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:200px;top:200px;width:300px;z-index:5';
    box.innerHTML = html; document.body.append(box); if (setup) setup(box);
    Rekta.removable(box.querySelector('.t-s-list'), { onRemove: (li) => li.remove() });
    const li = box.querySelector('.t-s-list > li'); li.focus();
    li.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
    const at = document.activeElement.id || document.activeElement.tagName; box.remove(); return at;
  };
  const LIST = '<ul class="rk-rows t-s-list"><li tabindex="0">a</li></ul>';
  return {
    pivot: run(`<div class="rk-pivot" role="tablist"><button role="tab" id="t-s-a" aria-selected="true" aria-controls="t-s-pa">a</button><button role="tab" id="t-s-b" aria-selected="false" aria-controls="t-s-pb">b</button></div><div id="t-s-pa" role="tabpanel">${LIST}</div><div id="t-s-pb" role="tabpanel" hidden></div>`, (b) => Rekta.pivot(b.querySelector('[role=tablist]'))),
    radios: run(`<div class="rk-segments" role="radiogroup" aria-label="show"><label><input type="radio" name="t-s-r" id="t-s-r1" checked>all</label><label><input type="radio" name="t-s-r" id="t-s-r2">unread</label></div>${LIST}`),
    unfocusable: run(`<button id="t-s-pre">pre</button><button disabled tabindex="0">x</button><button style="visibility:hidden">y</button><div hidden><button>h</button></div><div inert><button>i</button></div>${LIST}`),
  };
});
ok(stopBefore.pivot === 't-s-a', 'the last entry gone below a pivot: focus goes to the chosen tab, the pivot\'s tab stop', stopBefore.pivot);
ok(stopBefore.radios === 't-s-r1', 'the last entry gone below a radio group: focus goes to its checked radio', stopBefore.radios);
ok(stopBefore.unfocusable === 't-s-pre', 'the last entry gone: a control that cannot take focus is passed over', stopBefore.unfocusable);
const inSheet = await sp.evaluate(() => {
  const d = document.createElement('dialog'); d.className = 'rk-sheet';
  d.innerHTML = '<h2>remove</h2><ul class="rk-rows"><li tabindex="0">a</li></ul><p class="rk-actions"><button type="button">close</button></p>';
  document.body.append(d); d.showModal();
  Rekta.removable(d.querySelector('ul'), { onRemove: (li) => li.remove() });
  const li = d.querySelector('li'); li.focus();
  li.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
  const kept = d.contains(document.activeElement); d.close(); d.remove(); return kept;
});
ok(inSheet, 'the last entry gone with nothing before it in a sheet: focus stays in the sheet');
const rendered = await sp.evaluate(() => {
  const ul = document.createElement('ul'); ul.className = 'rk-rows'; document.body.append(ul);
  let model = ['t-rr-1', 't-rr-2'];
  const render = () => { ul.innerHTML = model.map((id) => `<li id="${id}" tabindex="0">${id}</li>`).join(''); };
  render();
  Rekta.removable(ul, { onRemove: (li) => { model = model.filter((id) => id !== li.id); render(); } });
  ul.firstElementChild.focus();
  ul.firstElementChild.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
  const at = document.activeElement.id; ul.remove(); return at;
});
ok(rendered === 't-rr-2', 'onRemove renders the list again with an entry left: focus goes to the entry now in its place', rendered);
const staysPut = await sp.evaluate(() => {
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:200px;top:200px;width:300px;z-index:5';
  box.innerHTML = '<button id="t-k-pre">pre</button><input id="t-k-field" aria-label="search"><ul class="rk-rows"><li tabindex="0">a</li><li tabindex="0">b</li></ul>';
  document.body.append(box);
  const handle = Rekta.removable(box.querySelector('ul'), { onRemove: (li) => li.remove() });
  box.querySelector('#t-k-field').focus();
  const at = [];
  for (let i = 0; i < 2; i += 1) { handle.remove(box.querySelector('li')); at.push(document.activeElement.id); }
  box.remove(); return at.join();
});
ok(staysPut === 't-k-field,t-k-field', 'entries removed while focus is outside the list, the last one too: focus stays where it is', staysPut);
const nested = await sp.evaluate(() => {
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:200px;top:200px;width:300px;z-index:5';
  box.innerHTML = '<ul class="rk-rows" id="t-n-outer"><li tabindex="0" id="t-n-g1"><button id="t-n-x1" type="button">x1</button></li><li tabindex="0" id="t-n-g2"><ul class="rk-rows" id="t-n-inner"><li tabindex="0">a</li></ul></li></ul>';
  document.body.append(box);
  Rekta.removable(box.querySelector('#t-n-inner'), { onRemove: (li) => li.remove() });
  const li = box.querySelector('#t-n-inner > li'); li.focus();
  li.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
  const at = document.activeElement.id; box.remove(); return at;
});
ok(nested === 't-n-g2', 'the last entry of a list nested in a list gone: focus goes to the surrounding entry, where Shift+Tab goes', nested);
});

// A launch tile: icon at the top leading corner, the count at the trailing one, the name at the foot; peek only when wide.
block('title-bar-and-running', 2, async () => {
const sp = await open();
const launch = await sp.evaluate(() => {
  const g = document.createElement('div'); g.className = 'rk-tiles'; g.style.cssText = 'width:700px';
  const pic = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="%23c33"/></svg>');
  const tile = (cls, id) => `<a class="rk-tile rk-launch ${cls}" id="${id}" href="#"><img class="rk-picture" src="${pic}" alt=""><span class="rk-launch-count">12</span><span class="rk-launch-peek">Ana: the build is green again</span><span class="rk-launch-name">Mail</span></a>`;
  g.innerHTML = tile('rk-w2', 't-l2') + tile('', 't-l1') + tile('rk-w4', 't-l4') + tile('rk-h2', 't-lh');
  document.querySelector('[data-rk-place="home"] .rk-sec').append(g);
  const box = (s) => document.querySelector(s).getBoundingClientRect();
  const t = box('#t-l2'), i = box('#t-l2 .rk-picture'), c = box('#t-l2 .rk-launch-count'), n = box('#t-l2 .rk-launch-name'), ih = box('#t-lh .rk-picture');
  const r = {
    icon: [Math.round(i.width), Math.round(i.left - t.left), Math.round(i.top - t.top)], count: Math.round(t.right - c.right), name: Math.round(t.bottom - n.bottom),
    peekWide: box('#t-l2 .rk-launch-peek').height > 0, peekSmall: getComputedStyle(document.querySelector('#t-l1 .rk-launch-peek')).display,
    w4: Math.round(box('#t-l4').width), unit: Rekta.tokens.px('--rk-tile-unit'), gap: Rekta.tokens.px('--rk-space-s'), large: Math.round(ih.width),
  };
  g.remove();
  return r;
});
ok(launch.icon.join() === '48,12,12' && launch.count === 12 && launch.name === 12 && launch.peekWide && launch.peekSmall === 'none' && launch.large === 96, 'a launch tile: its icon at the tile icon size, the count and the name at its corners, peek only when wide', JSON.stringify(launch));
ok(launch.w4 === Math.round(4 * launch.unit + 3 * launch.gap), 'a tile four units wide spans four units sideways', JSON.stringify(launch));
// The title bar: window buttons touch-target wide, close quiet like the others; another window active, the name steps back.
const tbar = await sp.evaluate(async () => {
  const wait = (t) => new Promise((res) => setTimeout(res, t));
  const bar = document.createElement('div'); bar.className = 'rk-titlebar rk-titlebar--inline'; bar.style.cssText = 'position:fixed;left:0;top:300px;width:600px;z-index:5';
  bar.innerHTML = '<span class="rk-titlebar-name"><b>Rekta</b> Design</span><span class="rk-titlebar-place">today</span><span class="rk-titlebar-win">'
    + ['minus', 'maximize', 'close'].map((n) => `<button class="rk-btn rk-btn--icon rk-btn--quiet" type="button" aria-label="${n}">${Rekta.icon(n).outerHTML}</button>`).join('') + '</span>';
  document.body.append(bar);
  const t = Rekta.titlebar(bar); await wait(50);
  const btns = [...bar.querySelectorAll('.rk-titlebar-win > button')];
  const r = { widths: btns.map((b) => Math.round(b.getBoundingClientRect().width)), end: Math.round(bar.getBoundingClientRect().right - btns[2].getBoundingClientRect().right), quiet: getComputedStyle(btns[2]).color === getComputedStyle(btns[0]).color, active: !bar.hasAttribute('data-rk-inactive') };
  const name = bar.querySelector('.rk-titlebar-name'), place = bar.querySelector('.rk-titlebar-place'), had = document.hasFocus;
  r.nameBefore = getComputedStyle(name).color;
  document.hasFocus = () => false; dispatchEvent(new Event('blur')); await wait(50);
  r.inactive = bar.hasAttribute('data-rk-inactive'); r.nameAfter = getComputedStyle(name).color; r.place = getComputedStyle(place).color;
  document.hasFocus = had; dispatchEvent(new Event('focus')); await wait(50);
  r.back = !bar.hasAttribute('data-rk-inactive');
  t.destroy(); bar.remove();
  return r;
});
ok(tbar.widths.join() === '44,44,44' && tbar.end === 0 && tbar.quiet, 'window buttons: touch-target wide at the bar\'s end, close as quiet as the others', JSON.stringify(tbar));
ok(tbar.active && tbar.inactive && tbar.nameAfter === tbar.place && tbar.nameAfter !== tbar.nameBefore && tbar.back, 'another window active: the name steps back to the place\'s colour, and comes back', JSON.stringify(tbar));
// Running things in an app bar without a live state: in order of start, the one in front marked, the commands at the
// end; when the bar is full they move into "more" before any command, the one in front last.
const run = await sp.evaluate(async () => {
  const wait = window.outlast;
  const icon = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/></svg>';
  const el = document.createElement('div'); el.className = 'rk-appbar'; el.style.cssText = 'width:700px;left:0;right:auto;bottom:200px';
  el.innerHTML = `<button class="rk-ab rk-ab-run" id="t-w1" type="button">${icon}<span>notes</span></button><button class="rk-ab rk-ab-run" id="t-w2" type="button" aria-current="true">${icon}<span>terminal</span></button>`
    + `<button class="rk-ab rk-ab-run" id="t-w3" type="button">${icon}<span>files</span></button><button class="rk-ab" id="t-cmd" type="button">${icon}<span>search</span></button>`
    + `<button class="rk-ab rk-ab-more" type="button" hidden>${icon}<span>more</span></button>`;
  document.querySelector('.rk').append(el);
  const a = Rekta.appbar(el); await wait(100);
  const col = (s) => getComputedStyle(el.querySelector(s)).color, root = getComputedStyle(document.documentElement);
  const toRgb = (v) => { const p = document.createElement('i'); p.style.color = v; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; };
  const r = {
    front: col('#t-w2') === toRgb(root.getPropertyValue('--rk-text-primary')), back: col('#t-w1') === toRgb(root.getPropertyValue('--rk-text-quiet')),
    end: Math.round(el.getBoundingClientRect().right - el.querySelector('#t-cmd').getBoundingClientRect().right - parseFloat(getComputedStyle(el).paddingRight)),
  };
  el.style.width = '330px'; a.layout(); await wait(100);
  r.moved = ['#t-w1', '#t-w2', '#t-w3', '#t-cmd'].map((s) => (el.querySelector(s).hasAttribute('data-rk-overflow') ? 1 : 0)).join('');
  a.destroy(); el.remove();
  return r;
});
ok(run.front && run.back && run.end === 0, 'running things: the one in front in the primary colour, the others stepped back; with no live state the commands still stand at the end', JSON.stringify(run));
ok(run.moved === '1011' || run.moved === '1010' || run.moved === '0010', 'a full bar moves running things into "more" first, the latest started first, the one in front last', JSON.stringify(run));
// A few running things by last use next to a clock: one group against the clock's leading edge, the state words at the
// bar's edge, the group and the clock one unit in the middle. A trailing side that does not fit gives its own command
// away and the unit stays whole in the middle; one that leaves less room than "more" makes the one used longest ago
// go first, and the middle line is gone with it; a clock that may step aside moves the unit towards the trailing side
// instead, overlapping nothing, and comes back to the centre when there is room.
const recent = await sp.evaluate(async () => {
  const wait = window.outlast;
  const icon = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/></svg>';
  const ab = (id, word, more = '') => `<button class="rk-ab${more}" id="${id}" type="button">${icon}<span>${word}</span></button>`;
  const el = document.createElement('div'); el.className = 'rk-appbar'; el.dataset.rkRuns = 'recent'; el.style.cssText = 'width:1000px;left:0;right:auto;bottom:200px';
  el.innerHTML = '<span class="rk-ab-status" id="r-st"><span>offline</span></span><span class="rk-ab-mid" id="r-mid"><span>go to</span></span>' + ab('r-1', 'terminal', ' rk-ab-run') + ab('r-2', 'notes', ' rk-ab-run') + ab('r-3', 'files', ' rk-ab-run')
    + '<button class="rk-ab" id="r-clock" type="button" data-rk-align="center"><span>12:45</span></button>' + ab('r-cmd', 'notifications') + ab('r-more', 'more', ' rk-ab-more');
  el.querySelector('#r-1').setAttribute('aria-current', 'true'); el.querySelector('#r-more').hidden = true;
  document.querySelector('.rk').append(el);
  const a = Rekta.appbar(el); await wait(100);
  const q = (s) => el.querySelector(s).getBoundingClientRect(), gap = parseFloat(getComputedStyle(el).columnGap), pad = parseFloat(getComputedStyle(el).paddingLeft);
  const shape = () => {
    const b = el.getBoundingClientRect(), c = q('#r-clock'), shown = [...el.querySelectorAll('.rk-ab-run')].filter((x) => x.getClientRects().length);
    const first = shown[0].getBoundingClientRect(), last = shown[shown.length - 1].getBoundingClientRect();
    return { off: Math.round((first.left + c.right) / 2 - (b.left + b.width / 2)), flush: Math.round(c.left - last.right - gap), clear: Math.round(q('#r-cmd').left - c.right),
      edge: Math.round(q('#r-st').left - b.left - pad), mid: el.querySelector('#r-mid').getClientRects().length > 0, cmd: el.querySelector('#r-cmd').hasAttribute('data-rk-overflow'),
      moved: ['#r-1', '#r-2', '#r-3'].map((s) => (el.querySelector(s).hasAttribute('data-rk-overflow') ? 1 : 0)).join('') };
  };
  const r = { wide: shape() };
  const unitWidth = q('#r-3').right - q('#r-1').left + gap + q('#r-clock').width, trailWidth = q('#r-cmd').width;
  // The trailing command no longer fits beside the unit: it goes into "more", the running things stay.
  el.style.width = `${Math.round(unitWidth + 2 * (trailWidth + gap) + 2 * pad - 20)}px`; a.layout(); await wait(50);
  r.command = shape();
  // Not even "more" fits beside the unit: the one used longest ago goes first.
  el.querySelector('#r-more').hidden = false; const moreWidth = q('#r-more').width; el.querySelector('#r-more').hidden = true;
  el.style.width = `${Math.round(unitWidth + 2 * (moreWidth + gap) + 2 * pad - 20)}px`; a.layout(); await wait(50);
  r.narrow = shape();
  // The state words are long: the leading side needs more than its half, and the trailing side leaves room.
  el.style.width = '1000px'; el.querySelector('#r-st').textContent = 'offline, 3 conflicts wait for you to decide'; a.layout(); await wait(50);
  const stWidth = q('#r-st').width;
  el.style.width = `${Math.round(stWidth + gap + unitWidth + gap + trailWidth + gap + moreWidth + 2 * pad + 20)}px`; a.layout(); await wait(50);
  r.cut = shape();
  el.querySelector('#r-clock').dataset.rkGive = 'aside'; a.layout(); await wait(50);
  r.aside = shape();
  el.style.width = '1000px'; a.layout(); await wait(50);
  r.back = shape();
  a.destroy(); el.remove();
  return r;
});
ok(Math.abs(recent.wide.off) <= 1 && Math.abs(recent.wide.flush) <= 1 && recent.wide.edge === 0 && recent.wide.moved === '000' && recent.wide.mid, 'a few running things by last use stand against the centred clock\'s leading edge, the state words at the bar\'s edge, the unit in the middle', JSON.stringify(recent.wide));
ok(recent.command.cmd && recent.command.moved === '000' && Math.abs(recent.command.off) <= 1, 'a trailing command that no longer fits beside the unit goes into "more"; the running things stay and the unit stays in the middle', JSON.stringify(recent.command));
ok(/^0[01]1$/.test(recent.narrow.moved) && Math.abs(recent.narrow.off) <= 1 && !recent.narrow.mid, 'no room for "more" beside the unit: the one used longest ago goes first, the one in front last, the middle line goes with them, the unit stays in the middle', JSON.stringify(recent.narrow));
ok(recent.cut.moved !== '000' && Math.abs(recent.cut.off) <= 1, 'a leading side that needs more than its half gives a running thing away before the unit leaves the middle', JSON.stringify(recent.cut));
ok(recent.aside.moved === '000' && recent.aside.off > 1 && Math.abs(recent.aside.flush) <= 1 && recent.aside.clear >= 0, 'a clock marked data-rk-give="aside" moves the unit towards the trailing side instead, overlapping nothing', JSON.stringify(recent.aside));
ok(Math.abs(recent.back.off) <= 1 && recent.back.moved === '000', 'with room again the unit is back in the middle', JSON.stringify(recent.back));
});

// The running things and the clock are one unit, and the unit stands in the middle of the bar: the clock alone with
// none, the unit's centre (±1 px) with one, two and three, in both writing directions; the clock glides with the
// running things' own motion when the first arrives and when the last leaves, from where it stood and never with a
// jump (the animation is read at its start and stepped through); under reduced motion it moves at once; and the bar
// does not lay itself out again while it is idle.
block('running-and-clock', 19, async () => {
const sp = await open();
const unitScenario = (page, dir) => page.evaluate(async (dir) => {
  const wait = (t) => new Promise((res) => setTimeout(res, t));
  const frames = (n) => new Promise((res) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : res()); f(); });
  const icon = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/></svg>';
  const ab = (id, word, more = '') => `<button class="rk-ab${more}" id="${id}" type="button">${icon}<span>${word}</span></button>`;
  const el = document.createElement('div'); el.className = 'rk-appbar'; el.dir = dir; el.style.cssText = 'width:1000px;left:0;right:auto;bottom:200px';
  el.innerHTML = '<span class="rk-ab-status" id="u-st"><span>offline</span></span>'
    + '<button class="rk-ab" id="u-clock" type="button" data-rk-align="center"><span>12:45</span></button>' + ab('u-cmd', 'notifications') + ab('u-more', 'more', ' rk-ab-more');
  el.querySelector('#u-more').hidden = true;
  document.querySelector('.rk').append(el);
  const a = Rekta.appbar(el), clock = el.querySelector('#u-clock'), toEnd = dir === 'rtl' ? -1 : 1, gap = parseFloat(getComputedStyle(el).columnGap);
  let layouts = 0;
  const count = new MutationObserver((l) => { layouts += l.length; }); count.observe(el.querySelector('#u-more'), { attributes: true, attributeFilter: ['hidden'] });
  const gliding = () => el.getAnimations({ subtree: true }).filter((x) => x.id === 'rk-unit');
  const settled = async () => { for (let i = 0; i < 100 && gliding().length; i++) await frames(1); await frames(2); };
  const runs = () => [...el.querySelectorAll('.rk-ab-run')];
  const offCentre = () => {
    const box = [...runs(), clock].map((k) => k.getBoundingClientRect()), b = el.getBoundingClientRect();
    return (Math.min(...box.map((r) => r.left)) + Math.max(...box.map((r) => r.right))) / 2 - (b.left + b.width / 2);
  };
  const clockAt = () => clock.getBoundingClientRect().left;
  const add = (n) => clock.insertAdjacentHTML('beforebegin', ab(`u-${n}`, `Run ${n}`, ' rk-ab-run'));
  // Adds or removes a part and steps through the glide it starts: where it starts, where it ends, every step between.
  const glide = async (change, old = null) => {
    const before = clockAt();
    change();
    let anim = null;
    for (let i = 0; i < 8 && !anim; i++) { await frames(1); anim = gliding().find((x) => x.effect.target === clock && x !== old); }
    if (!anim) return { before, after: clockAt(), none: true };
    const t = anim.effect.getTiming(), at = anim.effect.getComputedTiming().progress, state = anim.playState;
    anim.pause();
    const path = [];
    for (let i = 0; i <= 20; i++) { anim.currentTime = (t.duration * i) / 20; path.push(clockAt()); }
    anim.finish(); await settled();
    return { before, after: clockAt(), path, duration: t.duration, easing: t.easing, progressWhenRead: at, state };
  };
  const norm = (v) => { const p = document.createElement('i'); p.style.transitionTimingFunction = v; return p.style.transitionTimingFunction; };
  const root = getComputedStyle(document.documentElement);
  const r = { gap, order: [], centred: [], towards: [], flush: [], expectDuration: parseFloat(root.getPropertyValue('--rk-duration-part')), expectEasing: norm(root.getPropertyValue('--rk-ease-base').trim()) };
  await settled();
  r.centred.push(Math.round(offCentre() * 10) / 10);
  const centreOfClock = () => { const c = clock.getBoundingClientRect(), b = el.getBoundingClientRect(); return (c.left + c.width / 2 - (b.left + b.width / 2)) * toEnd; };
  r.towards.push(Math.round(centreOfClock()));
  const widths = [];
  for (let n = 1; n <= 3; n++) {
    const g = await glide(() => add(n));
    if (n === 1) r.first = g;
    r.centred.push(Math.round(offCentre() * 10) / 10);
    r.towards.push(Math.round(centreOfClock()));
    widths.push(Math.round(el.querySelector(`#u-${n}`).getBoundingClientRect().width));
    const last = el.querySelector(`#u-${n}`).getBoundingClientRect(), c = clock.getBoundingClientRect();
    r.flush.push(Math.round(Math.abs(dir === 'rtl' ? last.left - c.right : c.left - last.right) - gap));
  }
  r.order = [...el.querySelectorAll('button, .rk-ab-status')].map((k) => k.id).join();
  r.widths = widths;
  // Another arrival while the glide runs starts where the clock is seen, not where it was going.
  el.querySelector('#u-3').remove(); await settled(); el.querySelector('#u-2').remove(); await settled();
  clock.insertAdjacentHTML('beforebegin', ab('u-2', 'Run 2', ' rk-ab-run')); await frames(2);
  const first = gliding().find((x) => x.effect.target === clock);
  if (first) { first.pause(); first.currentTime = 140; }
  r.interrupted = await glide(() => add(3), first);
  await settled();
  // Leaving: the last one goes, the next to last, down to the clock alone.
  for (let n = 3; n >= 1; n--) {
    const g = await glide(() => el.querySelector(`#u-${n}`).remove());
    if (n === 1) r.last = g;
    r.centred.push(Math.round(offCentre() * 10) / 10);
  }
  r.alone = Math.round(centreOfClock());
  // The bar's own width changes: the unit follows the middle at once, as a window being resized does.
  add(1); await settled(); el.style.width = '800px'; await frames(3);
  r.resizeGlides = gliding().length; r.resizedOff = Math.round(offCentre() * 10) / 10;
  el.style.width = '1000px'; await frames(3); el.querySelector('#u-1').remove(); await settled();
  // Idle: nothing lays out again by itself.
  await settled(); layouts = 0; await wait(600); r.idleLayouts = layouts;
  a.layout(); await frames(2); r.countsLayouts = layouts > 0;
  count.disconnect(); a.destroy(); el.remove();
  return r;
}, dir);
const unitSteps = (g) => g.path.slice(1).map((x, i) => x - g.path[i]);
const unitGlides = (g, sign, what) => {
  if (g.none) { ok(false, `${what}: the clock glides`, JSON.stringify(g)); return; }
  const moved = Math.abs(g.after - g.before), steps = unitSteps(g);
  ok(Math.abs(g.path[0] - g.before) <= 1.5 && Math.abs(g.path[20] - g.after) <= 1.5 && moved > 20, `${what}: it starts where the clock stood and ends where the unit stands`, JSON.stringify(g));
  ok(steps.every((s) => s * sign >= -0.5) && Math.max(...steps.map(Math.abs)) <= 0.3 * moved, `${what}: no jump, no step back and no frame carrying more than a third of the way`, JSON.stringify(steps.map(Math.round)));
};
for (const dir of ['ltr', 'rtl']) {
  const sign = dir === 'rtl' ? -1 : 1, u = await unitScenario(sp, dir);
  ok(Math.abs(u.centred[0]) <= 1 && Math.abs(u.towards[0]) <= 1, `a bar with no running thing: the clock stands alone in the middle (${dir})`, JSON.stringify(u));
  ok(u.centred.slice(0, 4).every((x) => Math.abs(x) <= 1), `with one, two and three running things the unit of group and clock is in the middle of the bar, ±1 px (${dir})`, JSON.stringify(u.centred));
  ok(u.towards.slice(1, 4).every((x, i) => Math.abs(x - (u.widths.slice(0, i + 1).reduce((s, w) => s + w, 0) + (i + 1) * u.gap) / 2) <= 1.5) && u.flush.every((x) => Math.abs(x) <= 1),
    `the clock moves half the group's width and its gap towards the trailing side, and the group stays against it (${dir})`, JSON.stringify({ towards: u.towards, widths: u.widths, flush: u.flush }));
  ok(u.order === 'u-st,u-1,u-2,u-3,u-clock,u-cmd,u-more', `tab and reading order stay the order of the markup: state words, running things, clock, command (${dir})`, u.order);
  unitGlides(u.first, sign, `the first running thing arrives (${dir}): the clock glides`);
  ok(Math.abs(u.first.duration - u.expectDuration) < 0.5 && u.first.easing === u.expectEasing && u.first.progressWhenRead < 0.5 && u.first.state === 'running',
    `the clock's glide has the duration and curve of the running things' re-flow, read from the running animation at its start (${dir})`, JSON.stringify({ d: u.first.duration, e: u.first.easing, want: [u.expectDuration, u.expectEasing], p: u.first.progressWhenRead }));
  unitGlides(u.interrupted, sign, `another arrival while it glides (${dir}): the clock goes on from where it is seen`);
  unitGlides(u.last, -sign, `the last running thing leaves (${dir}): the clock glides back to the middle`);
  ok(Math.abs(u.last.duration - u.expectDuration) < 0.5 && u.last.easing === u.expectEasing && Math.abs(u.alone) <= 1, `the way back has the same duration and curve and ends in the middle (${dir})`, JSON.stringify({ d: u.last.duration, e: u.last.easing, alone: u.alone }));
  ok(u.resizeGlides === 0 && Math.abs(u.resizedOff) <= 1, `a change of the bar's own width moves the unit with the middle at once, no glide (${dir})`, JSON.stringify({ glides: u.resizeGlides, off: u.resizedOff }));
  ok(u.idleLayouts === 0 && u.countsLayouts, `an idle bar lays itself out no more, and a layout() is counted (${dir})`, JSON.stringify({ idle: u.idleLayouts, counts: u.countsLayouts }));
}
{
  const reduced = await open({ reducedMotion: 'reduce' });
  const u = await unitScenario(reduced, 'ltr');
  ok(u.first.none && Math.abs(u.first.after - u.first.before) > 20 && u.last.none && u.centred.slice(0, 4).every((x) => Math.abs(x) <= 1), 'reduced motion: the clock moves to the unit\'s place at once, no glide, the unit in the middle', JSON.stringify({ first: u.first, last: u.last }));
  await reduced.close();
}
// The same bar with a clock that may step aside (the unit of group and clock leaves the middle), one short command after it, both writing directions, without a middle
// line, with one and with a pinned one (before the group), from wide to narrow: nothing leaves the bar or overlaps.
// Down to 305 px: "more" with its word is 77 px wide there and must fit the half the clock leaves; below, the clock overlaps it.
const aside = await sp.evaluate(() => {
  const icon = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/></svg>';
  const ab = (id, word, more = '') => `<button class="rk-ab${more}" id="${id}" type="button">${icon}<span>${word}</span></button>`;
  const res = {};
  for (const dir of ['ltr', 'rtl']) for (const mid of ['none', 'plain', 'pinned']) for (const word of ['short', 'long']) {
    const el = document.createElement('div'); el.className = 'rk-appbar'; el.dataset.rkRuns = 'recent'; el.dir = dir; el.style.cssText = 'width:1200px;left:0;right:auto;bottom:200px';
    el.innerHTML = '<span class="rk-ab-status" id="s-st"><span>' + (word === 'long' ? 'offline, 3 conflicts wait for you' : 'offline') + '</span></span>'
      + (mid === 'none' ? '' : `<span class="rk-ab-mid" id="s-mid"${mid === 'pinned' ? ' data-rk-priority="pinned"' : ''}><span>go to</span><kbd class="rk-key">g</kbd><span>then a place</span></span>`)
      + ab('s-1', 'Terminal', ' rk-ab-run') + ab('s-2', 'Notes', ' rk-ab-run') + ab('s-3', 'Files', ' rk-ab-run')
      + '<button class="rk-ab" id="s-clock" type="button" data-rk-align="center" data-rk-give="aside"><span>12:45</span></button>' + ab('s-cmd', 'bell') + ab('s-more', 'more', ' rk-ab-more');
    el.querySelector('#s-1').setAttribute('aria-current', 'true'); el.querySelector('#s-more').hidden = true;
    document.querySelector('.rk').append(el);
    const a = Rekta.appbar(el), gap = parseFloat(getComputedStyle(el).columnGap), toEnd = dir === 'rtl' ? -1 : 1;
    const r = { overlaps: [], cut: [], loose: [], asideAt: 0, wrongWay: 0, midBeforeGroup: true };
    for (let w = 1200; w >= (word === 'long' ? 500 : 305); w -= 5) {
      el.style.width = `${w}px`; a.layout();
      const cs = getComputedStyle(el), b = el.getBoundingClientRect(), lo = b.left + parseFloat(cs.paddingLeft) - 0.5, hi = b.right - parseFloat(cs.paddingRight) + 0.5;
      const kids = [...el.children].filter((k) => !k.classList.contains('rk-float') && k.getClientRects().length && k.getBoundingClientRect().width > 0);
      for (const k of kids) { const x = k.getBoundingClientRect(); if (x.left < lo || x.right > hi) r.overlaps.push(`${w}:${k.id} out`); }
      kids.forEach((k, i) => kids.slice(i + 1).forEach((l) => {
        const x = k.getBoundingClientRect(), y = l.getBoundingClientRect();
        if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 0.5) r.overlaps.push(`${w}:${k.id}x${l.id}`);
      }));
      const m = el.querySelector('#s-mid');
      const c = el.querySelector('#s-clock').getBoundingClientRect(), runs = ['#s-1', '#s-2', '#s-3'].map((s) => el.querySelector(s)).filter((k) => k.getClientRects().length);
      const last = runs.length && runs[runs.length - 1].getBoundingClientRect(), first = runs.length && runs[0].getBoundingClientRect();
      // While a running thing still stands, the pinned line was worth more than it: it is whole.
      if (mid === 'pinned' && runs.length && m.getClientRects().length && [m, ...m.children].some((k) => k.scrollWidth > k.clientWidth + 1)) r.cut.push(w);
      if (runs.length && Math.abs((dir === 'rtl' ? last.left - c.right : c.left - last.right) - gap) > 1) r.loose.push(w);
      if (runs.length && m && m.getClientRects().length && (dir === 'rtl' ? m.getBoundingClientRect().left < first.right - 0.5 : m.getBoundingClientRect().right > first.left + 0.5)) r.midBeforeGroup = false;
      const unitBox = [...runs, el.querySelector('#s-clock')].map((k) => k.getBoundingClientRect());
      const off = ((Math.min(...unitBox.map((x) => x.left)) + Math.max(...unitBox.map((x) => x.right))) / 2 - (b.left + b.width / 2)) * toEnd;
      if (off > 1 && !runs.some((k) => k.hasAttribute('data-rk-overflow')) && el.querySelector('#s-3').getClientRects().length) r.asideAt++;
      if (off < -1) r.wrongWay++;
    }
    a.destroy(); el.remove();
    res[`${dir} ${mid} ${word}`] = r;
  }
  return res;
});
for (const [k, r] of Object.entries(aside)) {
  ok(!r.overlaps.length && !r.loose.length && r.midBeforeGroup, `a clock that may step aside (${k}): over every width nothing leaves the bar or overlaps, "more" counted, the group stays against the clock and the middle line before it`, JSON.stringify(r).slice(0, 400));
  ok((r.asideAt > 0 || !/long|pinned/.test(k)) && r.wrongWay === 0, `a clock that may step aside (${k}) leaves the centre towards the trailing side only, keeping all three running things`, JSON.stringify({ asideAt: r.asideAt, wrongWay: r.wrongWay }));
  if (k.includes('pinned')) ok(!r.cut.length, `a pinned middle line keeps its words while a running thing stands beside it, the clock stepping aside for it (${k})`, JSON.stringify(r.cut));
}
// The unit under a re-flow's glide, a running thing back from "more", a leading command, a long middle line, and a change only the bar's observers see.
const unitProbe = await sp.evaluate(async () => {
  const wait = window.outlast;
  const frames = (n) => new Promise((res) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : res()); f(); });
  const icon = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/></svg>';
  const ab = (id, word, more = '') => `<button class="rk-ab${more}" id="${id}" type="button">${icon}<span>${word}</span></button>`;
  const bar = (inner, width = 1000) => {
    const el = document.createElement('div'); el.className = 'rk-appbar'; el.dataset.rkRuns = 'recent'; el.style.cssText = `width:${width}px;left:0;right:auto;bottom:200px`;
    el.innerHTML = inner; el.querySelector('.rk-ab-more').hidden = true; document.querySelector('.rk').append(el);
    return { el, a: Rekta.appbar(el) };
  };
  const clockHtml = '<button class="rk-ab" id="p-clock" type="button" data-rk-align="center"><span>12:45</span></button>';
  const res = {};
  // 1. The bar lays out again (a command grows by itself) while a re-flow's own glide still runs on the clock:
  //    the unit is measured in the bar's own box, the re-flow's glide is not cancelled and no glide of the unit starts.
  {
    const { el, a } = bar('<span class="rk-ab-status"><span>offline</span></span>' + clockHtml + ab('p-cmd', 'notifications') + ab('p-more', 'more', ' rk-ab-more'));
    const clock = el.querySelector('#p-clock'); await wait(300);
    const root = document.documentElement.style; root.setProperty('--rk-duration-part', '20000ms');   /* so slow that the re-flow still runs however long a busy machine takes to draw nine frames */
    const done = Rekta.reflow(el, () => { clock.insertAdjacentHTML('beforebegin', ab('p-r1', 'Run 1', ' rk-ab-run')); el.querySelector('#p-r1').style.opacity = '0'; a.layout(); }, { size: false });
    root.removeProperty('--rk-duration-part');
    await frames(6);
    el.querySelector('#p-cmd').style.minWidth = '170px'; await frames(3);
    res.reflowStillRuns = clock.getAnimations().some((x) => x.id !== 'rk-unit');
    res.unitGlides = el.getAnimations({ subtree: true }).filter((x) => x.id === 'rk-unit').length;
    el.getAnimations({ subtree: true }).forEach((x) => { if (x.id !== 'rk-unit' && x.effect.getTiming().iterations !== Infinity) x.finish(); });
    await done; await wait(500);
    const box = [el.querySelector('#p-r1'), clock].map((k) => k.getBoundingClientRect()), b = el.getBoundingClientRect();
    res.offAfterReflow = Math.round(((Math.min(...box.map((x) => x.left)) + Math.max(...box.map((x) => x.right))) / 2 - (b.left + b.width / 2)) * 10) / 10;
    a.destroy(); el.remove();
  }
  // 2. A running thing that went into "more" and comes back stands at its place at once: no glide from where it was hidden.
  {
    const { el, a } = bar('<span class="rk-ab-status"><span>offline</span></span>' + ab('p-1', 'Terminal', ' rk-ab-run') + ab('p-2', 'Notes', ' rk-ab-run') + ab('p-3', 'Files', ' rk-ab-run') + clockHtml + ab('p-c1', 'notifications') + ab('p-c2', 'quick settings') + ab('p-more', 'more', ' rk-ab-more'), 760);
    await wait(300);
    for (let w = 700; w >= 300 && !el.querySelector('.rk-ab-run[data-rk-overflow]'); w -= 10) { el.style.width = `${w}px`; a.layout(); }
    await wait(100);
    const gone = [...el.querySelectorAll('.rk-ab-run[data-rk-overflow]')].map((k) => k.id);
    el.querySelector('#p-c2').remove(); el.querySelector('#p-c1').remove(); await frames(2);
    const back = [...el.querySelectorAll('.rk-ab-run')].filter((k) => gone.includes(k.id) && !k.hasAttribute('data-rk-overflow'));
    res.hiddenThenBack = gone.length > 0 && back.length > 0;
    res.returningGlides = back.map((k) => k.getAnimations().filter((x) => x.id === 'rk-unit').length).reduce((s, n) => s + n, 0);
    a.destroy(); el.remove();
  }
  // 3. The leading side's own command stays while a running thing gives way: running things go first.
  {
    const { el, a } = bar('<span class="rk-ab-status"><span>offline</span></span>' + ab('p-lead', 'tools') + ab('p-1', 'Terminal', ' rk-ab-run') + ab('p-2', 'Notes', ' rk-ab-run') + ab('p-3', 'Files', ' rk-ab-run') + clockHtml + ab('p-c', 'bell') + ab('p-more', 'more', ' rk-ab-more'));
    const wrong = [];
    for (let w = 900; w >= 380; w -= 10) { el.style.width = `${w}px`; a.layout(); const gone = (id) => el.querySelector('#' + id).hasAttribute('data-rk-overflow'); if (gone('p-lead') && ['p-1', 'p-2', 'p-3'].some((id) => !gone(id))) wrong.push(w); }
    res.leadCommandBeforeRuns = wrong;
    a.destroy(); el.remove();
  }
  // 4. A long middle line is cut before the unit's leading edge, with running things standing.
  {
    const { el, a } = bar('<span class="rk-ab-status"><span>offline</span></span><span class="rk-ab-mid" id="p-mid"><span>go to a place, a window or a setting by its name, or search for anything at all</span></span>' + ab('p-1', 'Terminal', ' rk-ab-run') + ab('p-2', 'Notes', ' rk-ab-run') + ab('p-3', 'Files', ' rk-ab-run') + clockHtml + ab('p-c', 'bell') + ab('p-more', 'more', ' rk-ab-more'));
    const over = [];
    for (let w = 1100; w >= 700; w -= 20) { el.style.width = `${w}px`; a.layout(); const mid = el.querySelector('#p-mid'), first = [...el.querySelectorAll('.rk-ab-run')].find((k) => k.getClientRects().length); if (mid.getClientRects().length && first && mid.getBoundingClientRect().right > first.getBoundingClientRect().left + 0.5) over.push(w); }
    res.midOverlaps = over;
    a.destroy(); el.remove();
  }
  // 5. A change the bar only sees through its observers (the clock grows by itself, as when a level display stands in its place)
  //    glides from where the parts stood: every painted frame lies between the start and the end, none beyond.
  {
    const { el, a } = bar('<span class="rk-ab-status"><span>offline</span></span>' + ab('p-1', 'Terminal', ' rk-ab-run') + ab('p-2', 'Notes', ' rk-ab-run') + clockHtml + ab('p-c', 'bell') + ab('p-more', 'more', ' rk-ab-more'));
    const first = el.querySelector('#p-1'); await wait(400);
    const left = () => first.getBoundingClientRect().left, xs = [];
    await new Promise((resolve) => { let n = 0; const snap = () => { xs.push(left()); if (n === 2) el.querySelector('#p-clock').style.minWidth = '240px'; if (++n > 40) return resolve(); requestAnimationFrame(() => setTimeout(snap, 0)); }; snap(); });
    const start = xs[0], end = xs[xs.length - 1], lo = Math.min(start, end) - 1, hi = Math.max(start, end) + 1;
    res.growStart = start; res.growEnd = end;
    res.growOutside = xs.filter((x) => x < lo || x > hi).length;
    res.growReversals = xs.slice(1).filter((x, i) => (x - xs[i]) * (end - start) < -0.5).length;
    a.destroy(); el.remove();
  }
  return res;
});
ok(unitProbe.reflowStillRuns && unitProbe.unitGlides === 0 && Math.abs(unitProbe.offAfterReflow) <= 1, 'a bar that lays out again under a re-flow glide measures in its own box: the glide is not cancelled, the unit starts none and ends in the middle', JSON.stringify(unitProbe));
ok(unitProbe.hiddenThenBack && unitProbe.returningGlides === 0, 'a running thing back from "more" stands at its place at once, no glide from where it was hidden', JSON.stringify(unitProbe));
ok(unitProbe.leadCommandBeforeRuns.length === 0, 'a leading command stays while a running thing gives way', JSON.stringify(unitProbe.leadCommandBeforeRuns));
ok(unitProbe.midOverlaps.length === 0, 'a long middle line is cut before the unit\'s leading edge', JSON.stringify(unitProbe.midOverlaps));
ok(Math.abs(unitProbe.growEnd - unitProbe.growStart) > 20 && unitProbe.growOutside === 0 && unitProbe.growReversals === 0, 'a width change the bar sees through its observers glides from where the parts stood: no frame beyond the way, none going back', JSON.stringify({ start: unitProbe.growStart, end: unitProbe.growEnd, outside: unitProbe.growOutside, back: unitProbe.growReversals }));
// Mis-ordered markup (running things, then the middle line, the state word after them, the clock): the bar puts the
// leading side in order itself, both writing directions, wide and narrow; the middle line overlaps nothing, a focused part
// keeps the keyboard, a part added later is placed too.
const misordered = await sp.evaluate(async () => {
  const wait = window.outlast;
  const icon = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/></svg>';
  const ab = (id, word, more = '') => `<button class="rk-ab${more}" id="${id}" type="button">${icon}<span>${word}</span></button>`;
  const res = {};
  for (const dir of ['ltr', 'rtl']) {
    const el = document.createElement('div'); el.className = 'rk-appbar'; el.dir = dir; el.style.cssText = 'width:1200px;left:0;right:auto;bottom:200px';
    el.innerHTML = ab('o-1', 'Terminal', ' rk-ab-run') + ab('o-2', 'Notes', ' rk-ab-run')
      + '<span class="rk-ab-mid" id="o-mid"><span>go to</span><kbd class="rk-key">g</kbd><span>then a place</span></span><span class="rk-ab-status" id="o-st"><span>offline</span></span>'
      + '<button class="rk-ab" id="o-clock" type="button" data-rk-align="center"><span>12:45</span></button>' + ab('o-cmd', 'bell') + ab('o-more', 'more', ' rk-ab-more');
    el.querySelector('#o-more').hidden = true;
    document.querySelector('.rk').append(el);
    el.querySelector('#o-2').focus();
    let focusouts = 0; el.addEventListener('focusout', () => { focusouts += 1; });
    const a = Rekta.appbar(el);
    const order = () => [...el.children].filter((k) => k.id && k.id !== 'o-more' && !k.classList.contains('rk-float')).map((k) => k.id).join();
    const r = { order: order(), focus: document.activeElement.id, overlaps: [], late: '', focusouts, moveBefore: !!el.moveBefore };
    const frames = (n) => new Promise((res) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : res()); f(); });
    const moved = []; const watch = new MutationObserver((l) => moved.push(l.length)); watch.observe(el, { childList: true });
    await frames(2); a.layout(); await frames(3);
    watch.disconnect(); r.untouched = moved.length;
    for (let w = 1200; w >= 400; w -= 20) {
      el.style.width = `${w}px`; a.layout(); await wait(0);
      const m = el.querySelector('#o-mid'), c = el.querySelector('#o-clock').getBoundingClientRect();
      if (!m.getClientRects().length) continue;
      const x = m.getBoundingClientRect();
      if (Math.min(x.right, c.right) - Math.max(x.left, c.left) > 0.5) r.overlaps.push(w);
    }
    el.style.width = '1200px';
    el.querySelector('#o-1').insertAdjacentHTML('beforebegin', '<span class="rk-ab-status" id="o-st2"><span>paused</span></span>');
    await wait(100);
    r.late = order();
    a.destroy(); el.remove();
    res[dir] = r;
  }
  return res;
});
for (const [dir, r] of Object.entries(misordered)) {
  ok(r.order === 'o-st,o-mid,o-1,o-2,o-clock,o-cmd' && r.focus === 'o-2', `mis-ordered markup (${dir}): the bar puts the state word, the middle line and the running things in order, and a focused one keeps the keyboard`, JSON.stringify(r));
  ok(r.untouched === 0, `a bar already in order is left alone: layout() moves nothing, and a sort does not set itself off again (${dir})`, String(r.untouched));
  ok(!r.moveBefore || r.focusouts === 0, `sorting the leading side where the browser can move a node in place sends the focused part no focusout (${dir})`, String(r.focusouts));
  ok(!r.overlaps.length, `mis-ordered markup (${dir}): over every width the middle line does not lie over the clock`, JSON.stringify(r.overlaps));
  ok(r.late === 'o-st,o-st2,o-mid,o-1,o-2,o-clock,o-cmd', `a part added later is placed too (${dir})`, r.late);
}
// Where the browser cannot move a node in place, the sort inserts the parts again and the focused one gets the keyboard back;
// a bar with no centred control is left as written, and a part written after the clock is not a leading part.
const leadingEdges = await sp.evaluate(async () => {
  const wait = (t) => new Promise((res) => setTimeout(res, t));
  const icon = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/></svg>';
  const ab = (id, word, more = '') => `<button class="rk-ab${more}" id="${id}" type="button">${icon}<span>${word}</span></button>`;
  const markup = (centred) => ab('o-1', 'Terminal', ' rk-ab-run') + ab('o-2', 'Notes', ' rk-ab-run')
    + '<span class="rk-ab-mid" id="o-mid"><span>go to</span></span><span class="rk-ab-status" id="o-st"><span>offline</span></span>'
    + `<button class="rk-ab" id="o-clock" type="button"${centred ? ' data-rk-align="center"' : ''}><span>12:45</span></button>` + ab('o-cmd', 'bell') + ab('o-late', 'Late', ' rk-ab-run') + ab('o-more', 'more', ' rk-ab-more');
  const run = async (centred, noMove) => {
    const el = document.createElement('div'); el.className = 'rk-appbar'; el.style.cssText = 'width:1200px;left:0;right:auto;bottom:200px';
    el.innerHTML = markup(centred); el.querySelector('#o-more').hidden = true;
    if (noMove) el.moveBefore = undefined;
    document.querySelector('.rk').append(el);
    el.querySelector('#o-2').focus();
    const a = Rekta.appbar(el); await wait(100);
    const r = { order: [...el.children].filter((k) => k.id && k.id !== 'o-more' && !k.classList.contains('rk-float')).map((k) => k.id).join(), focus: document.activeElement.id };
    a.destroy(); el.remove();
    return r;
  };
  return { inserted: await run(true, true), plain: await run(false, false) };
});
ok(leadingEdges.inserted.order === 'o-st,o-mid,o-1,o-2,o-clock,o-cmd,o-late' && leadingEdges.inserted.focus === 'o-2', 'without Element.moveBefore() the sort inserts the parts again, leaves a part written after the clock where it is, and the focused one gets the keyboard back', JSON.stringify(leadingEdges.inserted));
ok(leadingEdges.plain.order === 'o-1,o-2,o-mid,o-st,o-clock,o-cmd,o-late', 'a bar with no centred control keeps its parts as written', JSON.stringify(leadingEdges.plain));
await sp.close();
});

// The showcase shows what the reports on 0.5.0 added, each demo where it belongs and working: a status region, a
// field disabled with its reason, the beads, tags that fade in place, the facets' first paint, the carried titles,
// a called place on its accent surface with launch tiles in every width and content fills, a desktop with window
// buttons, running things, a clock with its month, the level in a toast or the bar, programs in the background, a
// disabled bar control, notifications from other programs in a centre, quick settings chosen in place, the session,
// the lock screen and the recent stack.
block('showcase-tiles', 4, async () => {
const sy = await open();
{
  // Tiles: a status region runs; cancelling asks with the destructive answer, then a control that could not act can.
  await sy.evaluate(() => window.site.home.goTo('tiles')); await sy.waitForTimeout(600);
  const job = await sy.evaluate(() => ({ region: !!document.querySelector('#tiles .rk-status-region .rk-figures'), run: +document.querySelector('#job-run').textContent, word: document.querySelector('#job-tag').textContent, again: document.querySelector('#job-again').getAttribute('aria-disabled'), why: (document.getElementById(document.querySelector('#job-again').dataset.rkWhy) || {}).textContent }));
  ok(job.region && job.run > 0 && job.word === 'active' && job.again === 'true' && /still running/.test(job.why), 'tiles: a status region counts, its tag says active, "start again" says why it cannot act', JSON.stringify(job));
  await sy.click('#job-cancel'); await sy.waitForTimeout(400);
  const ask = await sy.evaluate(() => { const d = [...document.querySelectorAll('dialog')].find((x) => x.open); return d && { ok: d.querySelector('[value=ok]').dataset.status, primary: d.querySelector('.rk-btn--primary').value, focus: document.activeElement.value }; });
  ok(ask && ask.ok === 'error' && ask.primary === 'cancel' && ask.focus === 'cancel', 'confirm({ safe: "cancel" }): keeping it is the primary answer, cancelling the build is destructive', JSON.stringify(ask));
  await sy.click('dialog[open] [value=ok]');
  const idle = () => sy.evaluate(() => document.querySelector('#job-tag').textContent === 'idle' && !document.querySelector('#job-tag').dataset.status && document.querySelector('#job-cancel').hidden && document.querySelector('#job-again').getAttribute('aria-disabled') !== 'true');
  ok(await until(sy, idle), 'cancelled, the region is idle and can start again');
  ok(await sy.evaluate(() => !!document.querySelector('#live-tiles a[href="#notes"] [data-rk-carry]') && !document.querySelector('#tile-apps [data-rk-carry]')), 'a tile carries its title into the place it opens, but not into a place it calls up');
  // Inputs: a field disabled with its reason looks disabled, says why and refuses.
  const keep = await sy.evaluate(() => {
    const i = document.querySelector('#keep-days'), plus = i.nextElementSibling; plus.click();
    return { value: i.value, aria: i.getAttribute('aria-disabled'), why: document.querySelector('#keep-why').textContent, described: (i.getAttribute('aria-describedby') || '').includes('keep-why')};
  });
  ok(keep.value === '30' && keep.aria === 'true' && /organisation/.test(keep.why) && keep.described, 'inputs: a stepper with aria-disabled says why and refuses its buttons', JSON.stringify(keep));
  // Data: the large busy line runs for a long wait.
  await sy.evaluate(() => document.querySelector('#startup').click());
  ok(await sy.evaluate(() => { const s = document.querySelector('#busy-stage'), b = s.querySelector('.rk-busy-large'); return !s.hidden && b.getAttribute('role') === 'progressbar' && document.getElementById(b.getAttribute('aria-labelledby')).textContent === 'starting up' && b.getAnimations({ subtree: true }).some((a) => a.animationName === 'rk-busy') && !document.querySelector('.rk-dots--beads'); }), 'data: "start up" runs the large busy line, and the showcase has no beads');
  ok(await sy.evaluate(() => { const l = [...document.querySelectorAll('#busy-start .rk-busy-large--start')]; return l.length === 2 && l.every((b) => b.getAttribute('role') === 'progressbar' && b.getAnimations({ subtree: true }).some((a) => a.animationName === 'rk-busy')) && l[0].querySelector('.busy-mark') && !l[1].querySelector('.busy-mark') && l[0].firstElementChild.getBoundingClientRect().height === l[1].firstElementChild.getBoundingClientRect().height; }), 'data: "start up" also shows the large busy line at the start of a device, with a placeholder mark and without one, the mark\'s area the same height');
  // Lists: the statuses a filter shows stand as tags that fade in place, without a path.
  await sy.evaluate(() => window.site.home.goTo('lists')); await sy.waitForTimeout(500);
  await sy.evaluate(() => document.documentElement.style.setProperty('--rk-duration-small', '20000ms'));      /* so slow that it still fades when it is looked at */
  await sy.click('#comp-status'); await sy.click('#comp-status-menu [data-v="success"]');
  const tagIn = await sy.evaluate(() => { const t = document.querySelector('#comp-tags [data-v="success"]'); const k = t.getAnimations().flatMap((a) => a.effect.getKeyframes()); return { shown: !t.hidden, moves: k.some((f) => f.transform && f.transform !== 'none'), fades: k.some((f) => 'opacity' in f), others: [...document.querySelectorAll('#comp-tags .rk-tag:not([data-v="success"])')].every((x) => x.hidden) }; });
  await sy.evaluate(() => { document.documentElement.style.removeProperty('--rk-duration-small'); document.getAnimations().forEach((a) => a.effect.getComputedTiming().endTime === 20000 && a.finish()); }); await sy.keyboard.press('Escape');
  ok(tagIn.shown && tagIn.others && tagIn.fades && !tagIn.moves, 'lists: the chosen status stands as a tag and fades in place (data-rk-motion="inline")', JSON.stringify(tagIn));
  await sy.evaluate(() => document.querySelector('#comp-clear').click()); await sy.waitForTimeout(500);
  ok(await sy.evaluate(() => [...document.querySelectorAll('#comp-tags .rk-tag')].every((t) => t.hidden)), 'cleared, the tag goes');
  // The showcase's own panorama never ends flush: the window's edge cuts into a section, space-xl from its ends.
  await sy.evaluate(() => window.site.home.goTo('overview')); await sy.waitForTimeout(800);
  const edge = await sy.evaluate(() => {
    const pan = document.querySelector('#pan'), at = pan.getBoundingClientRect().left + pan.clientWidth, xl = Rekta.tokens.px('--rk-space-xl');
    const sec = [...pan.querySelectorAll(':scope > .rk-sec')].map((x) => x.getBoundingClientRect()).find((r) => r.left <= at && r.right >= at);
    return { inside: !!sec, room: sec ? Math.round(Math.min(at - sec.left, sec.right - at)) : 0, xl };
  });
  ok(edge.inside && edge.room >= edge.xl - 1, 'panorama: the window\'s edge falls inside a section, never flush', JSON.stringify(edge));
  ok(await sy.evaluate(() => { const f = document.querySelector('#panorama .rk-facets > div'); return !!f && f.contains(document.querySelector('#facet-0')) && f.hasAttribute('data-rk-narrow'); }), 'panorama: the facets sit in .rk-facets, and pivot() decides narrow there');
}
});

block('showcase-shell', 17, async () => {
const sy = await open();
{
  // A whole system: the desktop's window buttons, the running things, the inactive name.
  await sy.evaluate(() => window.site.home.goTo('system')); await sy.waitForTimeout(700);
  const run0 = await sy.evaluate(() => ({ runs: [...document.querySelectorAll('#screen-bar .rk-ab-run')].map((b) => `${b.dataset.app}${b.getAttribute('aria-current') === 'true' ? '*' : ''}`).join(), pic: document.querySelector('#screen-bar .rk-ab-run img.rk-picture').naturalWidth > 0, win: document.querySelector('#win-name').textContent, btns: [...document.querySelectorAll('#win-bar .rk-titlebar-win > .rk-btn')].map((b) => b.getAttribute('aria-label')).join() }));
  ok(run0.runs === 'notes*,chat' && run0.pic && run0.win === 'Notes' && run0.btns === 'minimize,maximize,close', 'system: running things in the bar, the one in front marked, a picture icon; the window has its three buttons', JSON.stringify(run0));
  await sy.click('#win-max');
  // Measured once the window's own transitions have ended, not after a fixed wait.
  const max = await sy.evaluate(async () => { await Promise.all(document.querySelector('#win').getAnimations().map((x) => x.finished.catch(() => {}))); return { max: document.querySelector('#win').hasAttribute('data-max'), label: document.querySelector('#win-max').getAttribute('aria-label'), glyph: document.querySelector('#win-max use').getAttribute('href'), w: Math.round(document.querySelector('#win').getBoundingClientRect().width), desk: Math.round(document.querySelector('#desk').getBoundingClientRect().width) }; });
  ok(max.max && max.label === 'restore' && max.glyph === '#rk-i-restore' && Math.abs(max.w - max.desk) <= 1, 'maximize fills the desktop and the button becomes restore', JSON.stringify(max));
  await sy.click('#win-max'); await sy.waitForTimeout(500);
  ok(await sy.evaluate(() => !document.querySelector('#win').hasAttribute('data-max') && document.querySelector('#win-max').getAttribute('aria-label') === 'maximize'), 'restore brings it back');
  await sy.mouse.click(...(await sy.evaluate(() => { const r = document.querySelector('#desk').getBoundingClientRect(); return [r.right - 20, r.bottom - 20]; }))); await sy.waitForTimeout(100);
  ok(await sy.evaluate(() => document.querySelector('#win-bar').hasAttribute('data-rk-inactive') && !document.querySelector('#screen-bar [aria-current]')), 'a press on the desktop: the window is inactive, its name steps back');
  await sy.click('#win-min'); await sy.waitForTimeout(100);
  ok(await sy.evaluate(() => document.querySelector('#win-name').textContent === 'Chat'), 'minimize brings the next one to the front');
  await sy.click('#win-min'); await sy.waitForTimeout(100);
  ok(await sy.evaluate(() => document.querySelector('#win').hidden && !document.querySelector('#screen-bar [aria-current]')), 'all minimized, no window shows');
  await sy.click('#screen-bar .rk-ab-run[data-app="notes"]'); await sy.waitForTimeout(100);
  ok(await sy.evaluate(() => !document.querySelector('#win').hidden && document.querySelector('#win-name').textContent === 'Notes' && document.querySelector('#screen-bar .rk-ab-run[data-app="notes"]').getAttribute('aria-current') === 'true'), 'a running thing brings its window back');
  // The bar: a centred clock and its month, a disabled control with its reason, two sides that give way.
  const clock = await sy.evaluate(() => { const b = document.querySelector('#screen-bar').getBoundingClientRect(), c = document.querySelector('#clock').getBoundingClientRect(), runs = [...document.querySelectorAll('#screen-bar .rk-ab-run')].filter((k) => k.getClientRects().length).map((k) => k.getBoundingClientRect()); return { off: Math.abs((Math.min(c.left, ...runs.map((r) => r.left)) + c.right) / 2 - (b.left + b.width / 2)), cast: document.querySelector('#sb-cast').getAttribute('aria-disabled'), tip: document.querySelector('#sb-cast').dataset.rkTip }; });
  ok(clock.off <= 1 && clock.cast === 'true' && /nearby/.test(clock.tip), 'the running things and the clock stand as one unit in the middle of the bar; "cast" cannot act and its tooltip says why', JSON.stringify(clock));
  await sy.click('#clock'); await sy.waitForTimeout(300);
  const cal = await sy.evaluate(() => { const f = document.querySelector('#clock-cal'), c = document.querySelector('#clock').getBoundingClientRect(), r = f.getBoundingClientRect(); return { open: f.matches(':popover-open'), today: +document.querySelector('#month [aria-current="date"]').textContent === new Date().getDate(), off: Math.abs(r.left + r.width / 2 - (c.left + c.width / 2)), days: document.querySelectorAll('#month thead th').length }; });
  ok(cal.open && cal.today && cal.days === 7 && cal.off <= 1, 'the clock opens this month (.rk-month), today framed, centred on the clock', JSON.stringify(cal));
  // A control whose surface is open holds the press tint (docs/navigation.md), measured once its tint has settled and
  // with the pointer away, so no hover tint stands in for it.
  const tint = (sel) => sy.evaluate(async (q) => {
    const c = document.querySelector(q);
    await Promise.all(c.getAnimations().map((a) => a.finished.catch(() => {})));
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.backgroundColor = getComputedStyle(document.documentElement).getPropertyValue('--rk-hover');
    const hover = getComputedStyle(probe).backgroundColor; probe.remove();
    return { expanded: c.getAttribute('aria-expanded'), held: getComputedStyle(c).backgroundColor === hover };
  }, sel);
  await sy.mouse.move(5, 5);
  const calOpen = await tint('#clock');
  ok(calOpen.expanded === 'true' && calOpen.held, 'while its month is open, the clock is expanded and holds the press tint', JSON.stringify(calOpen));
  await sy.keyboard.press('Escape'); await sy.waitForTimeout(200);
  const calShut = await tint('#clock');
  ok(calShut.expanded === 'false' && !calShut.held, 'once the month has closed, the clock lets the tint go', JSON.stringify(calShut));
  // The level: in a toast, then in the bar's middle in place of the clock.
  await watchFor(sy, () => { const t = document.querySelector('.rk-toast.rk-toast--level:not([data-rk-phase])'); return !!t && t.textContent.includes('volume') && t.textContent.includes('70') && !t.dataset.status; });
  await sy.click('#vol-up');
  ok(await cameUp(sy), 'volume up: the level indicator in a toast, at 70%');
  await sy.click('label:has(> input[name=level-in][value=bar])');
  await watchFor(sy, () => document.querySelector('#clock').hasAttribute('data-rk-indicating') && document.querySelector('#clock .level b')?.textContent === '60%' && document.querySelector('#level-said').textContent === 'volume 60%');
  await sy.click('#vol-down');
  ok(await cameUp(sy), 'in the bar: the level stands in place of the clock (indicate()) and is said in a live region');
  ok(await until(sy, () => sy.evaluate(() => !document.querySelector('#clock').hasAttribute('data-rk-indicating') && !!document.querySelector('#clock-time').offsetWidth), 3500), 'then the clock turns back');
  // Programs in the background: a menu with icons and a second level.
  await sy.evaluate(() => { const b = document.querySelector('#sb-bg'); if (b.hasAttribute('data-rk-overflow')) window.site.screenBar.layout(); });
  const bgShown = await sy.evaluate(() => !document.querySelector('#sb-bg').hasAttribute('data-rk-overflow'));
  if (bgShown) {
    await sy.click('#sb-bg'); await sy.waitForTimeout(300);
    await sy.mouse.move(5, 5);
    const bgOpen = await tint('#sb-bg');
    ok(bgOpen.expanded === 'true' && bgOpen.held, 'in the background: while its menu is open, it holds the press tint (menu() writes aria-expanded)', JSON.stringify(bgOpen));
    await sy.keyboard.press('Enter'); await sy.waitForTimeout(200);
    const lvl = await sy.evaluate(() => ({ level: !document.querySelector('#bg-music').hidden, back: (document.querySelector('#bg-music .rk-menu-back') || {}).textContent, focus: document.activeElement.dataset.act, icons: document.querySelectorAll('#bg-menu .rk-menu-item > .rk-icon').length }));
    ok(lvl.level && /Music/.test(lvl.back || '') && lvl.focus === 'previous' && lvl.icons >= 5, 'in the background: a program\'s own menu is a second level with icons', JSON.stringify(lvl));
    await sy.keyboard.press('Escape'); await sy.keyboard.press('Escape'); await sy.waitForTimeout(200);
  } else {
    // At this width "in the background" waits in "more", whose menu appbar() opens with menu(): "more" holds the tint.
    await sy.click('#screen-bar .rk-ab-more'); await sy.waitForTimeout(300);
    await sy.mouse.move(5, 5);
    const moreOpen = await tint('#screen-bar .rk-ab-more');
    ok(moreOpen.expanded === 'true' && moreOpen.held, '"more": while its menu is open, it holds the press tint', JSON.stringify(moreOpen));
    await sy.keyboard.press('Escape');
    const moreShut = await tint('#screen-bar .rk-ab-more');
    ok(moreShut.expanded === 'false' && !moreShut.held, '"more": once its menu has closed, it lets the tint go', JSON.stringify(moreShut));
  }
  // Notifications from another program: from the edge, with its picture and title; the centre takes it on top and
  // the count peeks; dismissed with undo; a tap hints at the swipe.
  await sy.click('#n-message'); let note = null;
  const arrives = await until(sy, async () => { note = await sy.evaluate(() => { const t = document.querySelector('.rk-toast:not([data-rk-phase])'); return t && { edge: t.getAttribute('data-rk-from'), title: (t.querySelector('.rk-toast-title') || {}).textContent, pic: !!t.querySelector('img'), first: document.querySelector('#centre > li b').textContent, n: document.querySelectorAll('#centre > li').length, count: document.querySelector('#sb-count').textContent }; });
    return !!note && note.edge === 'edge' && note.title === 'Ana Ruiz' && note.pic && note.first === 'Ana Ruiz' && note.n === 4 && note.count === '4'; }, 15000);
  ok(arrives, 'a message arrives: a toast from the edge with its picture and title; on top of the centre; the count follows', JSON.stringify(note));
  await sy.click('#n-backup');
  ok(await until(sy, () => sy.evaluate(() => { const t = document.querySelector('.rk-toast:not([data-rk-phase])'); return !!t?.querySelector('.rk-toast-msg svg.rk-icon') && t.querySelector('.rk-toast-title')?.textContent === 'Backup'; }), 15000), 'a backup finishes: its icon, drawn in the toast\'s colour');
  await sy.evaluate(() => window.addEventListener('click', () => { window.hinted = document.querySelector('#centre > li:nth-child(2)').getAnimations().length; }, { once: true }));      // after the row's own handler
  await sy.click('#centre > li:nth-child(2) .centre-text');
  ok(await sy.evaluate(() => window.hinted > 0), 'a tap on a notification hints at its swipe (nudge())');
  await holdToasts(sy);
  await sy.click('#centre > li:first-child [data-rk-remove]');
  ok(await until(sy, () => sy.evaluate(() => { const t = document.querySelector('.rk-toast:not([data-rk-phase]) .rk-toast-msg'); return document.querySelectorAll('#centre > li').length === 4 && !!t && /Dismissed/.test(t.textContent); })), 'dismiss removes it, and a toast offers undo');
  await sy.click('.rk-toast:not([data-rk-phase]) .rk-toast-act'); await sy.waitForTimeout(700);
  ok(await sy.evaluate(() => document.querySelectorAll('#centre > li').length === 5 && document.querySelector('#centre > li b').textContent === 'Backup'), 'undo puts it back where it was');
  await sy.focus('#centre-all'); await sy.keyboard.press('Enter');
  ok(await until(sy, () => sy.evaluate(() => document.querySelectorAll('#centre > li').length === 0)), 'dismiss all removes every notification');
  const lost = await sy.evaluate(() => { const a = document.activeElement, c = document.querySelector('#centre'); return { tag: a.tagName, inList: c.contains(a), hiddenAll: document.querySelector('#centre-all').hidden, after: !!(c.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING) }; });
  ok(lost.hiddenAll && lost.tag !== 'BODY' && !lost.inList && !lost.after, 'dismiss all by keyboard hides itself with the list, and focus goes to the control before the list, not to the page', JSON.stringify(lost));
  await sy.click('.rk-toast:not([data-rk-phase]) .rk-toast-act'); await sy.waitForTimeout(700);
  ok(await sy.evaluate(() => document.querySelectorAll('#centre > li').length === 5), 'undo of dismiss all brings the notifications back');
  await restoreToasts(sy);
  // A picture in a row (docs/collections.md): a square at the density's control height, cropped about its centre, square
  // corners, the rows' hairline inside its edge, the words space-m after it and centred on it; the surface while it
  // loads and when it cannot be shown; hidden from assistive technology, the words name the row.
  const rowPic = (density) => sy.evaluate(async (d) => {
    document.documentElement.dataset.density = d;
    const probe = document.body.appendChild(document.createElement('i'));
    const col = (name) => { probe.style.color = getComputedStyle(document.documentElement).getPropertyValue(name); return getComputedStyle(probe).color; };
    const rowH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rk-control-height')) * parseFloat(getComputedStyle(document.documentElement).fontSize);
    const [shown, gone] = document.querySelectorAll('#copied .rk-row-pic');
    if (!shown.complete) await new Promise((r) => shown.addEventListener('load', r, { once: true }));
    const box = (el) => el.getBoundingClientRect(), cs = (el) => getComputedStyle(el), p = box(shown), words = box(shown.nextElementSibling);
    const out = {
      rowH, w: p.width, h: p.height, fit: cs(shown).objectFit, pos: cs(shown).objectPosition, radius: cs(shown).borderRadius,
      line: `${cs(shown).outlineWidth} ${cs(shown).outlineStyle} ${cs(shown).outlineOffset}`, lineOk: cs(shown).outlineColor === col('--rk-line'),
      gap: Math.round(words.left - p.right), centred: Math.abs((words.top + words.bottom) / 2 - (p.top + p.bottom) / 2) <= 1,
      ground: cs(shown).backgroundColor === col('--rk-surface'),
      gone: { blank: gone.naturalWidth === 1 && gone.naturalHeight === 1 && !/^data:image\/png/.test(gone.getAttribute('src')), w: box(gone).width, h: box(gone).height, ground: cs(gone).backgroundColor === col('--rk-surface') },
      alt: [...document.querySelectorAll('#copied .rk-row-pic')].every((i) => i.getAttribute('alt') === ''),
      edge: Math.round(box(document.querySelector('#copied > li:first-child .copied-words')).left - box(document.querySelector('#copied')).left),
    };
    probe.remove(); delete document.documentElement.dataset.density;
    return out;
  }, density);
  for (const d of ['compact', 'comfortable']) {
    const r = await rowPic(d);
    ok(Math.abs(r.w - r.rowH) < 0.5 && Math.abs(r.h - r.rowH) < 0.5 && r.fit === 'cover' && r.pos === '50% 50%' && r.radius === '0px', `a picture in a row, ${d}: a square at control-height, cropped about its centre, square corners`, JSON.stringify(r));
    ok(r.line === '1px solid -1px' && r.lineOk && r.ground, `a picture in a row, ${d}: the rows' hairline inside its edge, on the surface`, JSON.stringify(r));
    ok(r.gap === 16 && r.centred && r.edge === 0, `a picture in a row, ${d}: its words space-m after it, centred on it; a row without one starts at its edge`, JSON.stringify(r));
    ok(r.gone.blank && Math.abs(r.gone.w - r.rowH) < 0.5 && Math.abs(r.gone.h - r.rowH) < 0.5 && r.gone.ground && r.alt, `a picture in a row, ${d}: one that cannot be shown gets a transparent pixel from start() and keeps its square in the surface; none is named`, JSON.stringify(r));
  }
  // The browser's broken-picture sign stays covered: inside its hairline, the square is the surface alone.
  const goneShot = (await (await sy.$('#copied-gone')).screenshot()).toString('base64');
  const goneColours = await sy.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const { data } = g.getImageData(2, 2, img.width - 4, img.height - 4), seen = new Set();
    for (let i = 0; i < data.length; i += 4) seen.add(`rgb(${data[i]}, ${data[i + 1]}, ${data[i + 2]})`);
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = getComputedStyle(document.documentElement).getPropertyValue('--rk-surface');
    const surface = getComputedStyle(probe).color; probe.remove();
    return { n: seen.size, seen: [...seen].slice(0, 3), surface };
  }, goneShot);
  ok(goneColours.n === 1 && goneColours.seen[0] === goneColours.surface, 'a picture in a row that cannot be shown shows no broken-picture sign: its square is the surface alone', JSON.stringify(goneColours));
  // start() also finds a row's picture that failed before it ran (by its decode), and hears one that fails after.
  // A page of its own on the showcase's origin, so rekta.js can be imported and none of the showcase's script runs in it.
  const lateCtx = await browser.newContext();
  const late = await outlast(await lateCtx.newPage());
  late.on('pageerror', (e) => errors.push(`late start: ${e.message}`));
  await late.goto(`${site}rekta.css`);
  await late.setContent('<!doctype html><link rel="stylesheet" href="rekta.tokens.css"><link rel="stylesheet" href="rekta.css"><ul class="rk rk-rows"><li><img class="rk-row-pic" id="before" alt="" src="data:image/png;base64,AAAA"><span>image</span></li></ul>');
  await until(late, () => late.evaluate(() => document.querySelector('#before').complete));
  const failedFirst = await late.evaluate(() => document.querySelector('#before').naturalWidth);
  // A picture that can be shown, whose source the page changes in the task that runs start(): its decode fails, and
  // start() must still leave the new picture alone.
  const pic = (w, h) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="teal"/></svg>`)}`;
  await late.evaluate(async (src) => { const i = Object.assign(document.createElement('img'), { className: 'rk-row-pic', id: 'kept', alt: '', src }); document.querySelector('li').append(i); await i.decode(); }, pic(4, 3));
  await late.evaluate(async ([url, next]) => { const { start } = await import(url); start(); document.getElementById('kept').src = next; document.querySelector('li').append(Object.assign(document.createElement('img'), { className: 'rk-row-pic', id: 'after', alt: '', src: 'data:image/png;base64,AAAA' })); window.rkStarted = true; }, [`${site}rekta.js`, pic(6, 5)]);
  const blanked = await until(late, () => late.evaluate(() => !!window.rkStarted && ['before', 'after'].every((id) => { const i = document.getElementById(id); return i.naturalWidth === 1 && i.naturalHeight === 1; })));
  ok(failedFirst === 0 && blanked, 'start() gives a transparent pixel to a row\'s picture that failed before it ran and to one that fails after', failedFirst);
  const keptShown = await until(late, () => late.evaluate(() => document.getElementById('kept').naturalWidth === 6));
  await late.waitForTimeout(300);   /* time for a decode that failed on the source change to settle */
  const kept = await late.evaluate(() => { const i = document.getElementById('kept'); return { w: i.naturalWidth, h: i.naturalHeight, svg: /^data:image\/svg/.test(i.getAttribute('src')) }; });
  ok(keptShown && kept.w === 6 && kept.h === 5 && kept.svg, 'start() leaves a row\'s picture that can be shown alone, also when the page changes its source as start() runs', JSON.stringify(kept));
  await lateCtx.close();
  // Quick settings: a side panel; a group gives its place to its list.
  await sy.evaluate(() => document.querySelector('#sb-quick').click());
  // Measured once its slide in has ended, not after a fixed wait a busy runner may not have reached.
  const quick = await sy.evaluate(async () => {
    const d = document.querySelector('#quick-panel');
    await Promise.all(d.getAnimations().map((a) => a.finished.catch(() => {})));
    const r = d.getBoundingClientRect();
    return { open: d.open, right: r.right, vw: document.documentElement.clientWidth, h: r.height, vh: innerHeight };
  });
  ok(quick.open && Math.abs(quick.right - quick.vw) < 1 && Math.abs(quick.h - quick.vh) < 1, 'quick settings: a side panel at the trailing edge, full height', JSON.stringify(quick));
  const quickHeld = await tint('#sb-quick');
  ok(quickHeld.expanded === 'true' && quickHeld.held, 'quick settings: its control holds the press tint while the side panel is open', JSON.stringify(quickHeld));
  await sy.click('#qs-net'); await sy.waitForTimeout(400);
  ok(await sy.evaluate(() => !document.querySelector('#qs-nets').hidden && document.querySelector('#qs-nets > .rk-in-back').textContent === 'back · wi-fi'), 'wi-fi opens its networks in place, under "back · wi-fi"');
  await sy.selectOption('#qs-net-select', 'Office 5G'); await sy.waitForTimeout(400);
  ok(await sy.evaluate(() => document.querySelector('#qs-nets').hidden && document.querySelector('#qs-net-v').textContent === 'Office 5G' && document.activeElement.id === 'qs-net'), 'choosing one goes back to the group, which says it');
  // Opener tiles at the panel's foot: a press grows the area's level out of the tile and switches nothing; the level
  // covers the content, which stays where it was; Escape shrinks it back into the tile, whose word says what was set.
  const foot = await sy.evaluate(() => {
    const d = document.querySelector('#quick-panel'), t = document.querySelector('#qs-bt-tile');
    return Math.round(d.getBoundingClientRect().bottom - parseFloat(getComputedStyle(d).paddingBottom) - t.getBoundingClientRect().bottom);
  });
  ok(foot === 0, 'opener tiles stand at the panel\'s foot', foot);
  const grew = await sy.evaluate(() => {
    const l = document.querySelector('#qs-bt-level'), t = document.querySelector('#qs-bt-tile'), content = document.querySelector('#quick-panel .rk-levels > [data-rk-group]');
    const at = t.getBoundingClientRect(); t.click();
    const a = l.getAnimations()[0], first = a ? a.effect.getKeyframes()[0] : {};
    return { shown: !l.hidden, fromTile: /scale\(0\.\d+, 0\.\d+\)/.test(first.transform || '') && first.backgroundColor === getComputedStyle(t).backgroundColor, covers: l.offsetHeight < content.offsetHeight && l.getBoundingClientRect().bottom <= document.querySelector('#quick-panel .rk-levels').getBoundingClientRect().bottom + 0.5, stays: t.getBoundingClientRect().top === at.top, inert: content.inert, focus: document.activeElement.id, on: document.querySelector('#qs-bt').checked, back: (l.querySelector('.rk-in-back') || {}).textContent };
  });
  ok(grew.shown && grew.fromTile && grew.covers && grew.stays && grew.inert && grew.focus === 'qs-bt' && !grew.on && grew.back === 'back · bluetooth', 'a press grows the level out of the tile over the content, which stays put; focus in it; nothing switched', JSON.stringify(grew));
  await sy.keyboard.press('Space');
  // the growth over, the way back slowed: it is still there however late the look comes
  await sy.evaluate(() => { document.querySelector('#qs-bt-level').getAnimations({ subtree: true }).forEach((a) => a.finish()); document.documentElement.style.setProperty('--rk-duration-part', '20000ms'); });
  await sy.keyboard.press('Escape');
  const shrank = await sy.evaluate(() => {
    const t = document.querySelector('#qs-bt-tile'), a = t.getAnimations().find((x) => !(x instanceof CSSTransition));
    return { hidden: document.querySelector('#qs-bt-level').hidden, grows: !!a && /scale/.test(a.effect.getKeyframes()[0].transform), focus: document.activeElement.id, inert: document.querySelector('#quick-panel .rk-levels > [data-rk-group]').inert, label: t.getAttribute('aria-label'), word: t.querySelector('.rk-opener-state').textContent };
  });
  await sy.evaluate(() => { document.documentElement.style.removeProperty('--rk-duration-part'); document.querySelector('#qs-bt-tile').getAnimations({ subtree: true }).forEach((a) => a.finish()); });
  ok(shrank.hidden && shrank.grows && shrank.focus === 'qs-bt-tile' && !shrank.inert && shrank.label === 'bluetooth, on' && shrank.word === 'on', 'switched in the level; Escape shrinks it back into the tile, focus on it, its word says "on"', JSON.stringify(shrank));
  const still = await sy.evaluate(() => {
    document.documentElement.dataset.motion = 'off'; document.querySelector('#qs-mic-tile').click();
    const n = document.querySelector('#qs-mic-level').getAnimations().length, shown = !document.querySelector('#qs-mic-level').hidden;
    window.site.quickIn.back(); delete document.documentElement.dataset.motion;
    return { n, shown };
  });
  ok(still.shown && still.n === 0, 'motion off: the level stands at once', JSON.stringify(still));
  await sy.keyboard.press('Escape');
  ok(await until(sy, async () => { const t = await tint('#sb-quick'); return t.expanded === 'false' && !t.held; }), 'once the side panel has closed, its control lets the tint go');
  // The session, the lock screen and signing in again.
  await sy.click('#session-open'); await sy.waitForTimeout(400);
  ok(await sy.evaluate(() => { const d = document.querySelector('#session'); return d.open && d.querySelector('.rk-btn--primary').value === 'lock' && Math.round(d.getBoundingClientRect().width) === document.documentElement.clientWidth; }), 'session: a bar across the top, lock first');
  // The windows' motion starts after a press or a wait: it is made long, so no busy machine misses it, then finished.
  const holdStep = () => sy.evaluate(() => document.documentElement.style.setProperty('--rk-duration-part', '20000ms'));
  const endStep = () => sy.evaluate(() => { document.documentElement.style.removeProperty('--rk-duration-part'); document.getAnimations().forEach((a) => a.effect.getComputedTiming().activeDuration === 20000 && a.finish()); });
  await holdStep(); await sy.click('#session [value=lock]');
  const stepping = () => sy.evaluate(() => { const a = document.querySelector('#desk').getAnimations()[0]; return a ? a.effect.getTiming().easing === getComputedStyle(document.documentElement).getPropertyValue('--rk-ease-base').trim() : null; });
  ok(await until(sy, async () => (await stepping()) === true, 5000), 'locking: the windows step back and come to rest');
  await endStep();
  await until(sy, () => sy.evaluate(() => !document.querySelector('#lock').hidden && document.querySelector('#desk').inert && document.activeElement.id === 'lock-pw'), 5000);
  const locked = await sy.evaluate(() => ({ shown: !document.querySelector('#lock').hidden, display: document.querySelector('#lock-time').matches('.rk-display'), size: parseFloat(getComputedStyle(document.querySelector('#lock-time')).fontSize), inert: document.querySelector('#desk').inert, focus: document.activeElement.id }));
  ok(locked.shown && locked.display && locked.size >= 80 && locked.inert && locked.focus === 'lock-pw', 'lock: the lock screen with the time in the display step; the desktop behind it is inert', JSON.stringify(locked));
  await sy.click('#lock-in'); await sy.waitForTimeout(300);
  ok(await sy.evaluate(() => /Type the password/.test(document.querySelector('#lock-form').textContent) && document.querySelector('#lock-pw').getAttribute('aria-invalid') === 'true'), 'an empty password is refused at the field');
  await sy.fill('#lock-pw', 'x');
  await watchFor(sy, () => !document.querySelector('#lock-dots').hidden); await holdStep(); await sy.click('#lock-in');
  ok(await cameUp(sy), 'signing in: the dots run');
  ok(await until(sy, async () => (await stepping()) === true, 15000), 'signing in: the windows come forward and come to rest');
  await endStep();
  ok(await until(sy, () => sy.evaluate(() => document.querySelector('#lock').hidden && !document.querySelector('#desk').inert), 15000), 'then the desktop is back');
  // The recent stack: the one before the current one has focus; Enter brings it to the front.
  await sy.click('#recent-open'); await sy.waitForTimeout(400);
  const rec = await sy.evaluate(() => ({ open: document.querySelector('#recent').open, tiles: [...document.querySelectorAll('#recent-tiles > .rk-tile--preview')].map((t) => t.dataset.app).join(), focus: document.activeElement.dataset.app, foot: !!document.querySelector('#recent-tiles .rk-tile-foot') }));
  ok(rec.open && rec.tiles.startsWith('notes,') && rec.focus === rec.tiles.split(',')[1] && rec.foot, 'the recent stack: preview tiles, the last used first, the one before has focus', JSON.stringify(rec));
  await sy.keyboard.press('Enter'); await sy.waitForTimeout(300);
  ok(await sy.evaluate((f) => !document.querySelector('#recent').open && window.site.desk().front === f, rec.focus), 'Enter brings it to the front');
}
});

block('showcase-phone', 14, async () => {
const sy = await open();
{
  // Opener tiles and their levels in a panel of its own: the tiles as low as what they show, one height for all the
  // levels, each grown from its tile and ending at the panel's foot, scrolling inside, a press beside a level, a double
  // click, the keys, and reduced motion.
  const build = () => {
    const tile = (id, name) => `<button class="rk-tile rk-opener" type="button" id="${id}" data-rk-in="${id}-level" aria-label="${name}, on"><svg class="rk-icon" aria-hidden="true"><use href="#rk-i-bluetooth"/></svg><span class="rk-opener-name">${name}</span><span class="rk-opener-state">on</span></button>`;
    const d = document.createElement('dialog'); d.className = 'rk-sheet rk-sheet--side'; d.id = 'o-panel';
    d.innerHTML = '<form method="dialog" style="--rk-opener-h: 0px"><button class="rk-btn rk-btn--icon rk-btn--quiet rk-sheet-close" value="cancel" aria-label="close">×</button><h2 class="rk-group">panel</h2>'
      + '<div class="rk-levels"><div data-rk-group id="o-group"><div class="rk-tiles" id="o-tiles">' + tile('o-a', 'first') + tile('o-b', 'second') + '</div><div id="o-fill" style="height: 300px"></div></div>'
      + '<section class="rk-region" id="o-a-level" aria-label="first" hidden><button class="rk-btn" type="button" id="o-big" style="display: flex; min-height: 120px">press</button></section>'
      + '<section class="rk-region" id="o-b-level" aria-label="second" hidden>' + [1, 2, 3, 4, 5].map((n) => `<button class="rk-btn" type="button" style="display: flex; width: 100%" id="o-row${n}">row ${n}</button>`).join('') + '</section></div></form>';
    document.querySelector('.rk').append(d);
    Rekta.sheet(d); window.oIn = Rekta.inPlace(d); window.oBig = 0;
    d.querySelector('#o-big').addEventListener('click', () => { window.oBig += 1; });
    d.addEventListener('close', () => window.oIn.reset());
    d.showModal();
  };
  const settle = (p) => p.evaluate(() => Promise.all(document.querySelector('#o-panel').getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))));
  const box = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, width: r.width }; }, sel);
  const level = (p, id) => p.evaluate((i) => { const l = document.querySelector(`#${i}-level`), t = document.querySelector(`#${i}`).getBoundingClientRect(), r = l.getBoundingClientRect(), room = document.querySelector('#o-panel .rk-levels').getBoundingClientRect(), d = document.querySelector('#o-panel');
    return { top: r.top, bottom: r.bottom, height: r.height, tileTop: t.top, roomTop: room.top, roomBottom: d.getBoundingClientRect().bottom - parseFloat(getComputedStyle(d).paddingBottom), panelScrolls: d.scrollHeight > d.clientHeight, scroll: l.scrollHeight, client: l.clientHeight, end: l.lastElementChild.getBoundingClientRect().bottom, shown: !l.hidden }; }, id);
  const press = (p, sel) => p.click(sel, { timeout: 15000 }).catch(() => ok(false, `levels: ${sel} could not be pressed`));   // a broken level fails a check, it does not hang the run
  const close = async (p) => { await p.keyboard.press('Escape'); await settle(p); };
  const ol = await open();
  await ol.evaluate(build); await settle(ol);

  const tiles = await ol.evaluate(() => {
    const all = [...document.querySelectorAll('#o-tiles .rk-tile')], form = document.querySelector('#o-panel form'), name = all[0].querySelector('.rk-opener-name');
    const low = all.map((t) => t.getBoundingClientRect().height);
    const content = 2 * parseFloat(getComputedStyle(all[0]).paddingTop) + Rekta.tokens.px('--rk-tile-icon') + 2 * parseFloat(getComputedStyle(name).lineHeight);
    form.style.removeProperty('--rk-opener-h');
    const unit = all.map((t) => t.getBoundingClientRect().height);
    form.style.setProperty('--rk-opener-h', '0px');
    return { low, unit, content, tileUnit: Rekta.tokens.px('--rk-tile-unit') };
  });
  ok(tiles.low.every((h) => Math.abs(h - tiles.content) < 0.5) && tiles.content < tiles.tileUnit - 20, 'opener tiles: with --rk-opener-h 0 every tile is as high as what it shows, one height for the grid, lower than a tile unit', JSON.stringify(tiles));
  ok(tiles.unit.every((h) => Math.abs(h - tiles.tileUnit) < 0.5), 'opener tiles: without --rk-opener-h they stay one tile unit high', JSON.stringify(tiles));

  // The tiles at the top of the place, room below them: the level's top edge is the tile's.
  await press(ol, '#o-a'); await settle(ol);
  const a = await level(ol, 'o-a');
  ok(await ol.evaluate(() => !!document.activeElement.closest('#o-a-level')), 'levels: a press on the tile puts focus in the level at once');
  await close(ol);
  await press(ol, '#o-b'); await settle(ol);
  const b = await level(ol, 'o-b'); await close(ol);
  ok(Math.abs(a.height - b.height) < 0.5 && Math.abs(b.scroll - b.client) <= 1 && a.end < a.bottom - 20 && b.height > a.height - 1, 'levels: all as tall as the tallest level\'s content, a shorter one fills that height', JSON.stringify({ a, b }));
  ok(Math.abs(a.top - a.tileTop) < 0.5 && Math.abs(b.top - b.tileTop) < 0.5 && a.bottom < a.roomBottom - 20, 'levels: the top edge starts at the tile\'s top edge when the room below allows', JSON.stringify({ a, b }));

  // The tiles at the foot: the level moves up only as far as it needs to end there.
  await ol.evaluate(() => document.querySelector('#o-tiles').before(document.querySelector('#o-fill')));
  await press(ol, '#o-a'); await settle(ol);
  const foot = await level(ol, 'o-a'); await close(ol);
  ok(Math.abs(foot.bottom - foot.roomBottom) < 0.5 && !foot.panelScrolls && foot.top < foot.tileTop - 20 && Math.abs(foot.height - b.height) < 0.5, 'levels: tiles at the foot, the level ends at the place\'s foot and moves up only as far as that needs', JSON.stringify(foot));

  // The grow keeps its curve, only the target box differs: from the tile's box to the level's.
  const flip = await ol.evaluate(() => {
    const t = document.querySelector('#o-a'), l = document.querySelector('#o-a-level'), from = t.getBoundingClientRect();
    t.click();
    const an = l.getAnimations()[0], m = ((an && an.effect.getKeyframes()[0].transform) || '').match(/translate\((-?[\d.e-]+)px, (-?[\d.e-]+)px\) scale\(([\d.e-]+), ([\d.e-]+)\)/);
    l.getAnimations().forEach((x) => x.finish());
    const to = l.getBoundingClientRect();
    return m ? { x: +m[1] - (from.left - to.left), y: +m[2] - (from.top - to.top), sx: +m[3] - from.width / to.width, sy: +m[4] - from.height / to.height } : null;
  });
  ok(flip && [flip.x, flip.y, flip.sx, flip.sy].every((v) => Math.abs(v) < 0.01), 'a level grows from its tile\'s box to its own', JSON.stringify(flip));
  await close(ol);

  // A level longer than the room fills it and scrolls inside itself, not with the panel.
  await ol.evaluate(() => { const l = document.querySelector('#o-b-level'); for (let i = 6; i <= 40; i += 1) { const r = document.createElement('button'); r.type = 'button'; r.className = 'rk-btn'; r.style.cssText = 'display: flex; width: 100%'; r.id = `o-row${i}`; r.textContent = `row ${i}`; l.append(r); } });
  await press(ol, '#o-b'); await settle(ol);
  const long = await level(ol, 'o-b');
  const lb = await box(ol, '#o-b-level');
  await ol.mouse.move((lb.left + lb.right) / 2, (lb.top + lb.bottom) / 2); await ol.mouse.wheel(0, 300); await ol.waitForTimeout(200);
  const scrolled = await ol.evaluate(() => { const l = document.querySelector('#o-b-level'), d = document.querySelector('#o-panel'); document.querySelector('#o-row40').focus(); const r = document.querySelector('#o-row40').getBoundingClientRect(), v = l.getBoundingClientRect();
    return { top: l.scrollTop, panel: d.scrollTop, overflow: getComputedStyle(l).overflowY, seen: r.top >= v.top - 1 && r.bottom <= v.bottom + 1 }; });
  ok(Math.abs(long.height - (long.roomBottom - long.roomTop)) < 0.5 && long.scroll > long.client + 100 && scrolled.overflow === 'auto' && scrolled.top > 100 && scrolled.panel === 0 && scrolled.seen, 'levels: one longer than the room fills it and scrolls inside itself; focus brings a row into view', JSON.stringify({ long, scrolled }));
  const rings = await ol.evaluate(() => {
    const l = document.querySelector('#o-b-level');
    const over = (id) => {
      const e = document.querySelector(`#${id}`); e.focus({ focusVisible: true });
      const s = getComputedStyle(e), reach = parseFloat(s.outlineOffset) + parseFloat(s.outlineWidth), v = l.getBoundingClientRect(), r = e.getBoundingClientRect();
      return { id, t: v.top - (r.top - reach), b: r.bottom + reach - v.bottom, l: v.left - (r.left - reach), r: r.right + reach - v.right };
    };
    // a row with only its edge showing is scrolled in by the least that shows it, so the ring's room must come from the level
    const edge = (id, fromBelow) => { const r = document.querySelector(`#${id}`), top = r.getBoundingClientRect().top - l.getBoundingClientRect().top + l.scrollTop; l.scrollTop = fromBelow ? top - l.clientHeight + 20 : top + r.offsetHeight - 20; };
    edge('o-row20', true); const below = over('o-row20');
    edge('o-row5', false); return [below, over('o-row5')];
  });
  ok(rings.every((x) => x.t <= 0.01 && x.b <= 0.01 && x.l <= 0.01 && x.r <= 0.01), 'levels: a control scrolled into view in a long level shows its whole focus ring', JSON.stringify(rings));
  await close(ol);
  await ol.evaluate(() => { for (let i = 6; i <= 40; i += 1) document.querySelector(`#o-row${i}`).remove(); });

  // Back to the tiles at the top: what the level does not cover is out of reach, and a press there goes back.
  await ol.evaluate(() => document.querySelector('#o-tiles').after(document.querySelector('#o-fill')));
  await press(ol, '#o-a'); await settle(ol);
  const beside = await ol.evaluate(() => { const l = document.querySelector('#o-a-level').getBoundingClientRect(), x = (l.left + l.right) / 2, y = l.bottom + 20, hit = document.elementFromPoint(x, y);
    const g = document.querySelector('#o-group'); return { x, y, hit: hit ? hit.className : '', inert: g.inert, visible: getComputedStyle(g).visibility === 'visible' && g.getBoundingClientRect().height > 0 }; });
  ok(beside.hit === 'rk-levels' && beside.inert && beside.visible, 'levels: what a level does not cover stays visible and out of reach', JSON.stringify(beside));
  await ol.mouse.click(beside.x, beside.y); await settle(ol);
  const shrunk = await ol.evaluate(() => ({ hidden: document.querySelector('#o-a-level').hidden, focus: document.activeElement.id, depth: window.oIn.depth, big: window.oBig, inert: document.querySelector('#o-group').inert }));
  ok(shrunk.hidden && shrunk.focus === 'o-a' && shrunk.depth === 0 && shrunk.big === 0 && !shrunk.inert, 'levels: a press beside the level shrinks it back into its tile and does nothing else', JSON.stringify(shrunk));
  await press(ol, '#o-a'); await settle(ol);
  await press(ol, '#o-panel .rk-sheet-close'); await settle(ol);
  ok(await ol.evaluate(() => !document.querySelector('#o-panel').open && window.oIn.depth === 0), 'levels: the panel\'s own close button, outside the place, still closes the panel');
  await ol.evaluate(() => document.querySelector('#o-panel').showModal()); await settle(ol);

  // The second press of a double click on the tile lands in the level and acts on nothing there.
  await ol.evaluate(() => { document.querySelector('#o-a-level').style.cssText = 'display: flex; flex-direction: column'; document.querySelector('#o-big').style.flex = '1'; });   // the first control fills the level, so any point of the growing level is on it
  const tb = await box(ol, '#o-a');
  await ol.mouse.dblclick((tb.left + tb.right) / 2, tb.top + 80); await settle(ol);
  const dbl = await ol.evaluate(() => ({ open: !document.querySelector('#o-a-level').hidden, big: window.oBig, depth: window.oIn.depth, focus: document.activeElement.id }));
  ok(dbl.open && dbl.big === 0 && dbl.depth === 1, 'levels: a double click on the tile opens the level and the second press acts on nothing in it', JSON.stringify(dbl));
  const bb = await box(ol, '#o-big');
  await ol.waitForTimeout(600); await ol.mouse.click((bb.left + bb.right) / 2, (bb.top + bb.bottom) / 2);
  ok((await ol.evaluate(() => window.oBig)) === 1, 'levels: a later press in the level acts as usual');
  await close(ol);
  await ol.evaluate(() => { document.querySelector('#o-a-level').style.cssText = ''; document.querySelector('#o-big').style.flex = ''; });

  // Escape and focus stay as they were: into the level at once, back to the tile; Escape on the tile closes the panel.
  await ol.evaluate(() => document.querySelector('#o-b').focus()); await ol.keyboard.press('Enter');
  const into = await ol.evaluate(() => ({ focus: document.activeElement.id, open: !document.querySelector('#o-b-level').hidden }));
  ok(into.open && into.focus === 'o-row1', 'levels: Enter on the tile puts focus in the level at once', JSON.stringify(into));
  await ol.keyboard.press('Escape'); await settle(ol);
  ok(await ol.evaluate(() => document.querySelector('#o-b-level').hidden && document.activeElement.id === 'o-b'), 'levels: Escape shrinks the level back, focus on its tile');
  await ol.keyboard.press('Enter'); await ol.keyboard.press('ArrowLeft'); await settle(ol);
  ok(await ol.evaluate(() => document.querySelector('#o-b-level').hidden && document.activeElement.id === 'o-b'), 'levels: ← shrinks it back too');
  await ol.keyboard.press('Escape');
  ok(await until(ol, () => ol.evaluate(() => !document.querySelector('#o-panel').open)), 'levels: Escape on the tile closes the panel');
  await ol.close();

  // Reduced motion: the level stands at once, in the same box.
  const rm = await open({ reducedMotion: 'reduce' });
  await rm.evaluate(build); await settle(rm);
  await press(rm, '#o-b');
  const rmb = await level(rm, 'o-b'), moving = await rm.evaluate(() => document.querySelector('#o-b-level').getAnimations().length);
  await rm.keyboard.press('Escape');
  await press(rm, '#o-a');
  const rma = await level(rm, 'o-a');
  ok(moving === 0 && rma.shown && Math.abs(rma.height - rmb.height) < 0.5 && Math.abs(rma.top - rma.tileTop) < 0.5 && rma.end < rma.bottom - 20, 'levels: under reduced motion the level stands at once at the shared height, at its tile', JSON.stringify({ rma, rmb, moving }));
  await rm.close();
}
});

block('showcase-desk', 21, async () => {
const sy = await open();
{
  // More opener-level cases in a panel of several tiles: a press on another tile beside the level, the wheel at the end of a
  // level, the second press of a double click taking no focus, destroy(), a later press, ordinary tile grids, the focus ring
  // of a level's controls, a level taller than the visible room, and a tile that is hidden.
  const build = (p, { tiles = 6, rtl = false, hiddenTile = false, tall = false } = {}) => p.evaluate(({ tiles, rtl, hiddenTile, tall }) => {
    const tile = (id, name) => `<button class="rk-tile rk-opener" type="button" id="${id}" data-rk-in="${id}-level" aria-label="${name}, on"><svg class="rk-icon" aria-hidden="true"><use href="#rk-i-bluetooth"/></svg><span class="rk-opener-name">${name}</span><span class="rk-opener-state">on</span></button>`;
    const d = document.createElement('dialog'); d.className = 'rk-sheet rk-sheet--side'; d.id = 'o-panel'; if (rtl) d.dir = 'rtl';
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, tiles).map((x) => 'o-' + x);
    d.innerHTML = '<form method="dialog" style="--rk-opener-h: 0px"><button class="rk-btn rk-btn--icon rk-btn--quiet rk-sheet-close" value="cancel" aria-label="close">×</button><h2 class="rk-group">panel</h2>'
      + '<div class="rk-levels"><div data-rk-group id="o-group"><div class="rk-tiles" id="o-tiles">' + ids.map((i) => tile(i, i)).join('') + '</div><div id="o-fill" style="height: 300px"></div></div>'
      + ids.map((i, n) => `<section class="rk-region" id="${i}-level" aria-label="${i}" hidden><label class="rk-slider"><input class="rk-range" type="range" id="${i}-r" min="0" max="10" value="5" aria-label="r"></label><button class="rk-btn" type="button" id="${i}-btn" style="display:flex; min-height: ${n === 1 && tall ? 300 : 40}px">press ${i}</button></section>`).join('') + '</div></form>';
    document.querySelector('.rk').append(d);
    Rekta.sheet(d); window.oIn = Rekta.inPlace(d); window.clicks = {};
    d.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) window.clicks[b.id] = (window.clicks[b.id] || 0) + 1; });
    if (hiddenTile) document.querySelector('#o-b').hidden = true;
    d.showModal();
  }, { tiles, rtl, hiddenTile, tall });
  const settle = (p) => p.evaluate(() => Promise.all(document.querySelector('#o-panel').getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))));
  const r = (p, sel) => p.evaluate((s) => { const q = document.querySelector(s).getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom, h: q.height, w: q.width }; }, sel);
  const state = (p) => p.evaluate(() => ({ hidden: ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => { const l = document.querySelector(`#o-${x}-level`); return l ? l.hidden : null; }), depth: window.oIn.depth, clicks: window.clicks, inert: document.querySelector('#o-group').inert }));

  // T1: a press beside a level on a visible tile of the second row closes it and opens nothing
  const a = await open(); await build(a); await settle(a);
  await a.click('#o-a'); await settle(a);
  const la = await r(a, '#o-a-level'), td = await r(a, '#o-f');
  ok(td.t > la.b, 'x1 precondition: tile f lies below the level', JSON.stringify({ lb: la.b, td: td.t }));
  await a.mouse.click((td.l + td.r) / 2, (td.t + td.b) / 2); await settle(a);
  const s1 = await state(a);
  ok(s1.hidden.every((h) => h) && s1.depth === 0, 'x1 a press on a visible tile beside the level only shrinks the level, no other level opens', JSON.stringify(s1));
  await a.close();
  // T10: a level at the end of its scroll does not hand the wheel to the panel
  const w = await open(); await build(w, { tall: true });
  await w.evaluate(() => { document.querySelector('#o-fill').style.height = '1200px'; document.querySelector('#o-b-level').style.minHeight = '0'; });
  await settle(w);
  await w.click('#o-b'); await settle(w);
  await w.evaluate(() => { const l = document.querySelector('#o-b-level'); for (let i = 0; i < 40; i += 1) { const e = document.createElement('button'); e.type = 'button'; e.className = 'rk-btn'; e.style.cssText = 'display:flex;width:100%'; e.textContent = 'x' + i; l.append(e); } document.querySelector('#o-b-level').scrollTop = 1e6; });
  const wl = await r(w, '#o-b-level');
  await w.mouse.move((wl.l + wl.r) / 2, (wl.t + wl.b) / 2); await w.mouse.wheel(0, 600); await w.waitForTimeout(300);
  const ch = await w.evaluate(() => ({ panelMax: document.querySelector('#o-panel').scrollHeight - document.querySelector('#o-panel').clientHeight, panelScroll: document.querySelector('#o-panel').scrollTop }));
  ok(ch.panelMax > 100 && ch.panelScroll === 0, 'x10 a level scrolled to its end does not scroll the panel behind it', JSON.stringify(ch));
  await w.close();
  // T11: the second press of a double click does not even take focus
  const f = await open(); await build(f); await settle(f);
  await f.evaluate(() => { document.querySelector('#o-a-level').style.cssText = 'display:flex;flex-direction:column'; document.querySelector('#o-a-btn').style.flex = '1'; document.querySelector('#o-a-btn').style.minHeight = '200px'; });
  const tb = await r(f, '#o-a');
  await f.mouse.dblclick((tb.l + tb.r) / 2, tb.t + 90); await settle(f);
  const dd = await f.evaluate(() => ({ focus: document.activeElement.id, clicks: window.clicks, depth: window.oIn.depth, overBtn: document.elementFromPoint(document.querySelector('#o-a').getBoundingClientRect().left + 100, document.querySelector('#o-a').getBoundingClientRect().top + 90).id }));
  ok(dd.depth === 1 && dd.focus === 'o-a-r' && !dd.clicks['o-a-btn'], 'x11 a double click on the tile: focus stays where the level put it', JSON.stringify(dd));
  // T12: after destroy() the guard is gone
  await f.evaluate(() => window.oIn.destroy());
  const lv = await r(f, '#o-a-level');
  await f.waitForTimeout(700);
  await f.mouse.click((lv.l + lv.r) / 2, lv.b + 30); await f.waitForTimeout(300);
  const d2 = await f.evaluate(() => ({ depth: window.oIn.depth }));
  ok(d2.depth === 1, 'x12 after destroy() a press beside the level does nothing', JSON.stringify(d2));
  await f.close();
  // x13: the first press after opening takes focus in a text field of the level
  const k = await open(); await build(k); await settle(k);
  await k.evaluate(() => { const i = document.createElement('input'); i.className = 'rk-input'; i.id = 'o-a-in'; i.setAttribute('aria-label', 'n'); document.querySelector('#o-a-level').append(i); });
  await k.click('#o-a'); await settle(k);
  await k.waitForTimeout(700); await k.click('#o-a-in');
  ok((await k.evaluate(() => document.activeElement.id)) === 'o-a-in', 'x13 a later single press in the level focuses a text field');
  await k.close();
  // x14: a grid of ordinary tiles ignores the opener hook
  const g = await open(); await build(g);
  const hs = await g.evaluate(() => { const form = document.querySelector('#o-panel form'); const t = document.createElement('div'); t.className = 'rk-tiles'; t.innerHTML = '<a class="rk-tile" href="#x">a</a><a class="rk-tile" href="#y">b</a>'; form.append(t); return { h: t.firstElementChild.getBoundingClientRect().height, unit: Rekta.tokens.px('--rk-tile-unit') }; });
  ok(Math.abs(hs.h - hs.unit) < 0.5, 'x14 an ordinary tile grid stays one unit high when the product lowers the opener rows', JSON.stringify(hs));
  await g.close();
  // x15: the focus ring of every control of a level stays whole inside the level's clip box (accessibility.md: a container that clips)
  const fr = await open(); await build(fr); await settle(fr);
  await fr.evaluate(() => { const l = document.querySelector('#o-a-level'); for (let i = 0; i < 12; i += 1) { const e = document.createElement('button'); e.type = 'button'; e.className = 'rk-btn'; e.style.cssText = 'display:flex;width:100%'; e.id = 'rr' + i; e.textContent = 'row ' + i; l.append(e); } });
  await fr.click('#o-a'); await settle(fr);
  const rings = await fr.evaluate(() => {
    const l = document.querySelector('#o-a-level'), out = [];
    for (const e of [l.querySelector('.rk-in-back'), l.querySelector('#rr0'), l.querySelector('#rr11')]) {
      e.focus({ focusVisible: true }); const s = getComputedStyle(e), reach = parseFloat(s.outlineOffset) + parseFloat(s.outlineWidth);
      const lr = l.getBoundingClientRect(), r = e.getBoundingClientRect();
      const clip = { l: lr.left, t: lr.top, r: lr.right, b: lr.bottom };
      out.push({ id: e.id || 'back', over: { l: clip.l - (r.left - reach), t: clip.t - (r.top - reach), r: (r.right + reach) - clip.r, b: (r.bottom + reach) - clip.b }, reach, style: s.outlineStyle });
    }
    return out;
  });
  ok(rings.every((x) => x.over.l <= 0.01 && x.over.r <= 0.01 && (x.id !== 'back' || x.over.t <= 0.01) && (x.id !== 'rr11' || x.over.b <= 0.01)), 'x15 the focus ring of a level\'s controls is whole inside the level', JSON.stringify(rings));
  await fr.close();
  // A level is never taller than the room that shows: the panel scrolls, the level scrolls in itself, they do not nest.
  for (const [vw, vh, touch, foot] of [[1440, 560, false, false], [390, 844, true, false], [1440, 560, false, true]]) {
    const p = await open({ viewport: { width: vw, height: vh }, hasTouch: touch }); await build(p, { tall: true }); await settle(p);
    await p.evaluate((foot) => { document.querySelector('#o-fill').style.height = '900px'; const l = document.querySelector('#o-b-level'); for (let i = 0; i < 40; i += 1) { const e = document.createElement('button'); e.type = 'button'; e.className = 'rk-btn'; e.style.cssText = 'display:flex;width:100%'; e.textContent = 'x' + i; l.append(e); } if (foot) document.querySelector('#o-tiles').before(document.querySelector('#o-fill')); document.querySelector('#o-b').scrollIntoView({ block: 'center' }); }, foot);
    await p.evaluate(() => document.querySelector('#o-b').click()); await settle(p);
    const room = await p.evaluate(() => { const l = document.querySelector('#o-b-level'), d = document.querySelector('#o-panel'), lr = l.getBoundingClientRect(), dr = d.getBoundingClientRect(); return { levelTop: lr.top, levelBottom: lr.bottom, panelTop: dr.top, panelBottom: dr.bottom, scrollsInside: l.scrollHeight > l.clientHeight + 1, panelBefore: d.scrollTop }; });
    await p.mouse.move((vw - 40) / 2 + 20, (room.levelTop + room.levelBottom) / 2); await p.mouse.wheel(0, 3000); await p.waitForTimeout(250);
    const after = await p.evaluate(() => { const l = document.querySelector('#o-b-level'), d = document.querySelector('#o-panel'); l.lastElementChild.focus(); const e = l.lastElementChild.getBoundingClientRect(), v = l.getBoundingClientRect(); return { levelScroll: l.scrollTop, panel: d.scrollTop, last: e.top >= v.top - 1 && e.bottom <= v.bottom + 1 }; });
    ok(room.levelTop >= room.panelTop - 0.5 && room.levelBottom <= room.panelBottom + 0.5 && room.scrollsInside && after.levelScroll > 100 && after.panel === room.panelBefore && after.last, `levels: in a panel that scrolls, a long level fits what shows and scrolls in itself (${vw}x${vh}${foot ? ", tiles at the foot" : ""})`, JSON.stringify({ room, after }));
    await p.close();
  }
  // The level of a tile that is not shown does not count towards the shared height.
  const h = await open(); await build(h, { tall: true, hiddenTile: true }); await settle(h);
  await h.click('#o-a'); await settle(h);
  const hh = await r(h, '#o-a-level');
  ok(hh.h < 250, 'levels: the level of a hidden tile does not count towards the shared height', JSON.stringify(hh));
  await h.close();
}
});

block('showcase-recent', 8, async () => {
const sy = await open();
{
  // All apps: a called place on its accent surface; launch tiles one to four units wide, content fills, the grid's
  // arrows and letters; a launch tile opens its program on the desktop.
  await sy.click('#tile-apps'); await sy.waitForTimeout(1500);
  const apps = await sy.evaluate(() => {
    const head = document.querySelector('[data-rk-place="apps"] .rk-accent-surface'), probe = document.createElement('i');
    probe.style.color = 'var(--rk-accent)'; head.append(probe); const accent = getComputedStyle(probe).color; probe.remove();
    const tiles = [...document.querySelectorAll('#apps-grid .rk-launch')], unit = Rekta.tokens.px('--rk-tile-unit');
    return { shown: !document.querySelector('[data-rk-place="apps"]').hidden, called: document.querySelector('[data-rk-place="apps"]').hasAttribute('data-rk-called'), bg: getComputedStyle(head).backgroundColor === accent,
      widths: tiles.map((t) => Math.round(t.getBoundingClientRect().width / unit)).join(), icons: tiles.map((t) => Math.round(t.querySelector('.rk-icon, .rk-picture').getBoundingClientRect().width)).join(),
      fill: getComputedStyle(document.querySelector('#apps-grid [data-app="notes"]')).backgroundColor, teal: (() => { const i = document.createElement('i'); i.style.color = 'var(--rk-content-teal)'; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; })(),
      running: document.querySelectorAll('#apps-running > .rk-tile--preview').length };
  });
  ok(apps.shown && apps.called && apps.bg, 'all apps: a called place whose header is the accent surface', JSON.stringify(apps));
  ok(apps.widths === '2,1,1,2,3,4' && apps.icons === '96,48,48,48,48,48', 'launch tiles one to four units wide; the icon 48px, 96px on a tile two high', JSON.stringify(apps));
  ok(apps.fill === apps.teal && apps.running >= 2, 'content fills on the launch tiles; the running programs as preview tiles', JSON.stringify(apps));
  await sy.click('label:has(> #apps-fills)'); await sy.waitForTimeout(300);
  ok(await sy.evaluate(() => document.querySelector('#apps-grid').dataset.rkFills === 'plain' && getComputedStyle(document.querySelector('#apps-grid [data-app="notes"]')).backgroundColor === getComputedStyle(document.querySelector('#apps-grid [data-app="chat"]')).backgroundColor), 'one switch makes the set plain');
  await sy.focus('#apps-grid [data-app="chat"]'); await sy.keyboard.press('ArrowRight');
  ok((await sy.evaluate(() => document.activeElement.dataset.app)) === 'notes', 'the arrows move between launch tiles (grid())');
  await sy.keyboard.press('t');
  ok((await sy.evaluate(() => document.activeElement.dataset.app)) === 'terminal', 'a letter jumps to the program that starts with it');
  await sy.keyboard.press('Enter'); await sy.waitForTimeout(2200);
  ok(await sy.evaluate(() => !document.querySelector('[data-rk-place="home"]').hidden && document.querySelector('#win-name').textContent === 'Terminal' && document.querySelector('#screen-bar .rk-ab-run[data-app="terminal"]').getAttribute('aria-current') === 'true'), 'a launch tile opens its program on the desktop, in front, in the bar');
  for (const id of ['files', 'music']) {
    await sy.evaluate(() => window.site.router.navigate('apps')); await sy.waitForTimeout(900);
    await sy.click(`#apps-grid [data-app="${id}"]`); await sy.waitForTimeout(1500);
    await until(sy, () => sy.evaluate(() => document.activeElement.id === 'system-title' && !document.querySelector('#screen-bar').getAnimations({ subtree: true }).length), 15000);      // the place that arrives takes the focus, later on a busy runner
  }
  const few = await sy.evaluate(() => {
    const d = window.site.desk(), runs = [...document.querySelectorAll('#screen-bar .rk-ab-run')];
    return { bar: runs.map((b) => b.dataset.app).join(), want: d.used.filter((x) => d.running.includes(x)).slice(0, 3).join(), running: d.running.length,
      named: runs[0].getAttribute('aria-label') + '|' + runs[0].dataset.rkTip, flush: Math.round(document.querySelector('#clock').getBoundingClientRect().left - runs[runs.length - 1].getBoundingClientRect().right) };
  });
  ok(few.running > 3 && few.bar === few.want && few.bar.startsWith('music,files') && few.named === 'Music, Calm, side B|Calm, side B' && few.flush >= 0 && few.flush <= 8,
    'the desktop\'s bar shows the three programs used last, the last one first, by program name with the window\'s name read and as its tooltip, against the clock', JSON.stringify(few));
  await sy.focus('#screen-bar .rk-ab-run[data-app="music"]'); await sy.keyboard.press('Tab');
  const chosen = await sy.evaluate(() => document.activeElement.dataset.app);
  await sy.keyboard.press('Enter');
  await until(sy, () => sy.evaluate(() => document.querySelector('#screen-bar .rk-ab-run').dataset.app === 'files' && !document.querySelector('#screen-bar').getAnimations({ subtree: true }).length), 15000);      // the bar takes one change of order after the other
  const kept = await sy.evaluate(() => { const f = document.activeElement; return { app: f.dataset.app, first: document.querySelector('#screen-bar .rk-ab-run') === f, ring: f.matches(':focus-visible') }; });
  ok(chosen === 'files' && kept.app === 'files' && kept.first && kept.ring, 'Enter on a running thing brings it to the front of the bar with the focus and its ring still on it', JSON.stringify({ chosen, ...kept }));
}
});

// A place called up where the router calls it (all apps): its parts rise with no title carried in, and nothing turns on
// either side; two called places change sideways; turned round midway, no place shows in between; reduced motion is at once.
block('called-place', 9, async () => {
  const r = await open();
  // The parts of a place at each change of theirs, as "kind way", with the delays.
  const watch = () => r.evaluate(() => {
    window.__seen = [];
    if (window.__watch) window.__watch.disconnect();
    window.__watch = new MutationObserver((list) => {
      for (const el of new Set(list.map((x) => x.target.closest('[data-rk-place]')))) {
        const u = el ? [...el.querySelectorAll('[data-rk-turn]')] : [], kind = [...new Set(u.map((x) => `${x.dataset.rkTurn} ${x.style.getPropertyValue('--_rk-turn-way')}`))].join(), last = window.__seen[window.__seen.length - 1];
        if (u.length && !(last && last.place === el.dataset.rkPlace && last.kind === kind)) window.__seen.push({ place: el.dataset.rkPlace, kind, delays: [...new Set(u.map((x) => parseFloat(x.style.getPropertyValue('--_rk-turn-delay'))))].join(), title: u.filter((x) => x.contains(document.querySelector('#apps-title'))).map((x) => parseFloat(x.style.getPropertyValue('--_rk-turn-delay'))).join() });
      }
    });
    window.__watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-rk-turn'] });
  });
  const seen = () => r.evaluate(() => window.__seen), kinds = (list) => list.map((x) => `${x.place}: ${x.kind}`).join('; ');
  await r.evaluate(() => window.site.home.goTo('system')); await r.waitForTimeout(900);
  await watch(); await r.click('#tile-apps'); await arrived(r, 'apps');
  const up = await seen();
  ok(kinds(up) === 'home: leave 0px, 0px; apps: rise 0px, 32px' && up[1].title === '0' && up[1].delays === '0' && !(await r.$('body > [aria-hidden][style*="position: fixed"]')), 'all apps, called from a tile: the page gives way by the fade alone, then the place rises, its title with the first section', JSON.stringify(up));
  await watch(); await r.evaluate(() => document.querySelector('[data-rk-place="apps"] [data-rk-back]').click()); await arrived(r, 'home');
  const back = await seen();
  ok(kinds(back) === 'apps: leave 0px, 16px; home: rise 0px, 0px', 'back out of it, it goes downwards and the page comes back where it stood', JSON.stringify(back));
  // Called back while it still leaves: it turns round, and the page it was leaving for never shows.
  await r.evaluate(() => window.site.router.navigate('apps')); await arrived(r, 'apps');
  await watch();
  const round = await r.evaluate(async () => {
    const shown = [], apps = document.querySelector('[data-rk-place="apps"]'), home = document.querySelector('[data-rk-place="home"]');
    let on = true; (function frame() { if (!on) return; shown.push([!apps.hidden, !home.hidden].join()); requestAnimationFrame(frame); })();
    history.back(); await new Promise((done) => { const wait = () => (apps.querySelector('[data-rk-turn="leave"]') ? done() : setTimeout(wait, 2)); wait(); });
    apps.querySelectorAll('[data-rk-turn]').forEach((el) => el.getAnimations().forEach((a) => { a.currentTime = 60; }));
    await window.site.router.navigate('apps'); on = false;
    return { shown: [...new Set(shown)].join('|'), place: window.site.router.current };
  });
  await arrived(r, 'apps');
  ok(round.shown === 'true,false' && (await visible(r, 'apps')) && !(await visible(r, 'home')), 'called back while it leaves, the place turns round and no other shows in between', JSON.stringify(round) + JSON.stringify(await seen()));
  await r.evaluate(() => history.back()); await arrived(r, 'home');
  // Sent away while it comes (the browser's way back takes a moment): it goes from what shows, not from its end.
  const away = await r.evaluate(async () => {
    window.site.router.navigate('apps');
    const apps = document.querySelector('[data-rk-place="apps"]'), until = (f) => new Promise((done) => { const wait = () => { const x = f(); if (x) done(x); else setTimeout(wait, 2); }; wait(); });
    const parts = await until(() => { const u = [...apps.querySelectorAll('[data-rk-turn="rise"]')]; return u.length && u; });
    parts.forEach((el) => el.getAnimations().forEach((a) => { a.pause(); a.currentTime = 100; }));
    const was = +getComputedStyle(parts[0]).opacity;
    window.site.router.back(); const runs = parts[0].dataset.rkTurn === 'rise', u = await until(() => apps.querySelector('[data-rk-turn="leave"]'));
    return { was, runs, from: parseFloat(u.style.getPropertyValue('--_rk-turn-opacity')) };
  });
  await arrived(r, 'home');
  ok(away.runs && away.was > 0 && away.was < 1 && Math.abs(away.was - away.from) < 0.01, 'back while it comes, the place leaves from what shows', JSON.stringify(away));
  await r.evaluate(() => document.querySelector('[data-rk-place="home"]').setAttribute('data-rk-called', ''));
  await watch(); await r.evaluate(() => window.site.router.navigate('apps')); await arrived(r, 'apps');
  const two = await seen();
  ok(kinds(two) === 'home: leave -32px, 0px; apps: rise 32px, 0px', 'from one place called up to another the change goes sideways', JSON.stringify(two));
  await watch(); await r.evaluate(() => history.back()); await arrived(r, 'home');
  const twoBack = await seen();
  ok(kinds(twoBack) === 'apps: leave 32px, 0px; home: rise -32px, 0px', 'and back the other way', JSON.stringify(twoBack));
  await r.evaluate(() => document.querySelectorAll('[data-rk-called]').forEach((x) => x.removeAttribute('data-rk-called')));
  await watch(); await r.evaluate(() => window.site.router.navigate('apps')); await arrived(r, 'apps');
  const ordinary = await seen();
  ok(kinds(ordinary) === 'home: leave -32px, 0px; apps: rise 32px, 0px', 'between two ordinary places the change goes sideways too', JSON.stringify(ordinary));
  await r.close();

  // A pivot that picks the place: a facet that is called up rises, and leaves downwards.
  const v = await open();
  const nav = await v.evaluate(async () => {
    const box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;background:var(--rk-bg);z-index:9';
    box.innerHTML = '<div class="rk-pivot rk-pivot--nav" role="tablist" aria-label="places"><button role="tab" id="n1" aria-controls="p1" aria-selected="true">one</button><button role="tab" id="n2" aria-controls="p2" aria-selected="false">two</button></div><div id="p1" role="tabpanel"><p>first</p></div><div id="p2" role="tabpanel" data-rk-called hidden><p>second</p></div>';
    document.body.append(box);
    const api = Rekta.pivot(box.querySelector('.rk-pivot'), { turn: Rekta.turn }), p1 = box.querySelector('#p1 p'), p2 = box.querySelector('#p2 p'), way = (el) => `${el.dataset.rkTurn} ${el.style.getPropertyValue('--_rk-turn-way')}`, out = [];
    const until = (f) => new Promise((done) => { const wait = () => (f() ? done() : setTimeout(wait, 2)); wait(); });
    api.select(1); out.push(way(p1)); await until(() => p2.dataset.rkTurn); out.push(way(p2)); await until(() => !Rekta.turn.running);
    api.select(0); out.push(way(p2)); await until(() => p1.dataset.rkTurn); out.push(way(p1)); await until(() => !Rekta.turn.running);
    box.remove(); return out.join('; ');
  });
  ok(nav === 'leave 0px, 0px; rise 0px, 32px; leave 0px, 16px; rise 0px, 0px', 'a pivot that picks the place moves a facet that is called up as such a place', nav);
  await v.close();

  const rm = await open({ reducedMotion: 'reduce' });
  const now = await rm.evaluate(async () => {
    const m = document.createElement('main'); m.className = 'rk-place'; m.setAttribute('data-rk-called', ''); m.hidden = true; m.style.cssText = 'position:fixed;inset:0;background:var(--rk-bg);z-index:5';
    m.innerHTML = '<h1 class="rk-title">A place</h1><div class="rk-tiles"><a class="rk-tile" href="#">one</a><a class="rk-tile" href="#">two</a></div>';
    document.body.append(m);
    const entered = Rekta.turn.enter(m);
    const set = [...m.querySelectorAll('[data-rk-turn]')].map((u) => [u.dataset.rkTurn, u.style.getPropertyValue('--_rk-turn-delay'), u.style.getPropertyValue('--_rk-turn-duration')].join());
    const t0 = performance.now(); await entered; const took = performance.now() - t0;
    const left = m.querySelectorAll('[data-rk-turn]').length;
    const t1 = performance.now(); await Rekta.turn.leave(m); const went = performance.now() - t1, gone = m.hidden; m.remove();
    return { set, took, left, went, gone };
  });
  ok(now.set.length === 3 && now.set.every((x) => x === 'rise,0ms,0ms') && now.took < 100 && now.left === 0 && now.gone && now.went < 100, 'reduced motion: a place called up stands at once, every part with no delay and no time, and is gone at once', JSON.stringify(now));
  await rm.close();
});

// The desktop's ground (docs/shell.md): plain by default, the picture "sky" or one of yours. The browser measures the
// picture as --check has it (site/sky.json); no word stands on it bare; glass blurs it, and black, more contrast and
// less transparency make the glass opaque while the picture stays. A ground the advice speaks against gets a hint.
block('ground', 84, async () => {
  const g = await open();
  await g.evaluate(() => window.site.home.goTo('system')); await g.waitForTimeout(700);
  const ground = () => g.evaluate(() => getComputedStyle(document.querySelector('#screen')).backgroundImage);
  const hint = () => g.evaluate(() => { const h = document.querySelector('#ground-hint'); return h.hidden ? '' : h.textContent; });
  const pick = async (kind) => { await g.click(`label:has(> input[name=desk-ground][value=${kind}])`); await g.waitForTimeout(300); };
  ok(await ground() === 'none' && await hint() === '', 'the desktop\'s ground is plain by default', await ground());
  await pick('sky');
  const live = await g.evaluate(async () => {
    const img = new Image(); img.src = '../sky.webp'; await img.decode();
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    return RektaColor.groundSamples(x.getImageData(0, 0, c.width, c.height));
  });
  const sky = JSON.parse(readFileSync(join(root, 'site', 'sky.json'), 'utf8'));
  const step = (a, b) => Math.max(...[1, 3, 5].map((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16))));
  const far = Math.max(...sky.bands.map((b, i) => step(b, live.bands[i])), ...sky.cells.flatMap((c, i) => c.map((x, j) => step(x, live.cells[i][j]))));
  ok(live.bands.length === 144 && live.cells.length === 144 && far <= 2, 'site/sky.json is site/sky.webp as the browser measures it with groundSamples, each channel within 2/255', far);
  ok(/sky\.webp/.test(await ground()) && await hint() === '', 'sky covers the desktop and keeps the advice: no hint', `${await ground()} ${await hint()}`);
  const look = () => g.evaluate(() => {
    const bar = getComputedStyle(document.querySelector('#screen-bar')), alpha = (c) => +((c.match(/[\d.]+/g) || [])[3] ?? 1);
    return { picture: /sky\.webp/.test(getComputedStyle(document.querySelector('#screen')).backgroundImage), opaque: alpha(bar.backgroundColor) === 1, blur: /blur/.test(bar.backdropFilter), noteOnGlass: getComputedStyle(document.querySelector('#desk-empty')).backgroundColor === bar.backgroundColor };
  });
  for (const [theme, black, scheme] of [['light', false, 'light'], ['dark', false, 'light'], ['dark', true, 'light'], ['dusk', false, 'light'], ['dusk', false, 'dark'], ['dusk', true, 'dark']]) {
    await g.emulateMedia({ colorScheme: scheme });
    await g.evaluate(([t, b]) => { Rekta.prefs.set('theme', t, { remember: false }); Rekta.prefs.set('ground', b ? 'black' : 'normal', { remember: false }); }, [theme, black]); await g.waitForTimeout(400);
    const name = theme === 'dusk' ? (black ? 'dusk-black' : `dusk-${scheme}`) : (black ? 'black' : theme);
    await pick('plain');
    ok(!(await look()).picture, `${name}, plain: no picture under the desktop`);
    await (await g.$('#screen')).screenshot({ path: join(shots, `ground-${name}-plain.png`) });
    await pick('sky');
    const l = await look();
    ok(l.picture && l.opaque === black && l.blur === !black && l.noteOnGlass, `${name}, sky: the picture stays, the bar's glass ${black ? 'is opaque and does not blur' : 'blurs it'}, the empty desk's note lies on glass`, JSON.stringify(l));
    await (await g.$('#screen')).screenshot({ path: join(shots, `ground-${name}-sky.png`) });
  }
  await g.emulateMedia({ colorScheme: 'light' });
  for (const pref of ['contrast', 'transparency']) {
    await g.evaluate((p) => { Rekta.prefs.set('theme', 'light', { remember: false }); Rekta.prefs.set('ground', 'normal', { remember: false }); Rekta.prefs.set(p, p === 'contrast' ? 'more' : 'reduce', { remember: false }); }, pref); await g.waitForTimeout(400);
    const l = await look();
    ok(l.picture && l.opaque && l.noteOnGlass, `${pref === 'contrast' ? 'more contrast' : 'less transparency'} over sky: the glass is opaque, so nothing of the picture shows through it, and the picture stays`, JSON.stringify(l));
    await g.evaluate((p) => Rekta.prefs.set(p, 'system', { remember: false }), pref);
  }
  // Sky brings its accent (colour.md, A picture's accents): rose, muted, by default, himmel as the other one; plain and
  // a picture of yours bring none. In every theme, contrast set and ground the desk shows the pair of the theme below, the
  // focus ring follows it, and the pair holds the accent rules as measured live against that theme's own colours.
  const PAIRS = {
    rose: { light: ['#714d4b', '#faf8f4'], dark: ['#bb9390', '#1b1916'], 'light-contrast': ['#6f4c4a', '#faf8f4'], 'dark-contrast': ['#efc5c2', '#1b1916'] },
    himmel: { light: ['#7b8892', '#1f1a14'], dark: ['#97a5af', '#1b1916'], 'light-contrast': ['#49565f', '#faf8f4'], 'dark-contrast': ['#99a7b1', '#1b1916'] },
  };
  const hexOf = (rgb) => `#${(rgb.match(/\d+/g) || []).slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join('')}`;
  const deskColours = () => g.evaluate(() => {
    const desk = document.querySelector('#screen'), probe = document.createElement('i'), out = {};
    desk.append(probe);
    for (const n of ['accent', 'on-accent', 'focus', 'bg', 'surface', ...['info', 'success', 'warning', 'error'].flatMap((s) => [`status-${s}-full`, `status-${s}-tile`])]) { probe.style.color = `var(--rk-${n})`; out[n] = getComputedStyle(probe).color; }
    probe.remove();
    return { ...out, set: desk.getAttribute('data-accent') };
  });
  await g.evaluate(() => { Rekta.prefs.set('theme', 'light', { remember: false }); Rekta.prefs.set('ground', 'normal', { remember: false }); Rekta.prefs.set('contrast', 'system', { remember: false }); }); await g.waitForTimeout(400);
  await pick('plain');
  ok((await g.evaluate(() => document.querySelector('#sky-accent').hidden)) && (await deskColours()).set === null, 'plain: no accent comes with the ground, and its choice stays out of sight');
  await pick('sky');
  ok(!(await g.evaluate(() => document.querySelector('#sky-accent').hidden)) && (await g.evaluate(() => document.querySelector('input[name=sky-accent]:checked').value)) === 'rose' && (await deskColours()).set === 'rose', 'sky brings its accent, the muted rose first, and offers himmel beside it');
  for (const more of [false, true]) for (const [theme, black, scheme] of [['light', false, 'light'], ['dark', false, 'light'], ['dark', true, 'light'], ['dusk', false, 'light'], ['dusk', false, 'dark'], ['dusk', true, 'dark']]) {
    await g.emulateMedia({ colorScheme: scheme });
    await g.evaluate(([t, b, m]) => { Rekta.prefs.set('theme', t, { remember: false }); Rekta.prefs.set('ground', b ? 'black' : 'normal', { remember: false }); Rekta.prefs.set('contrast', m ? 'more' : 'system', { remember: false }); }, [theme, black, more]); await g.waitForTimeout(400);
    const dark = theme === 'dark' || (theme === 'dusk' && scheme === 'dark'), set = `${dark ? 'dark' : 'light'}${more ? '-contrast' : ''}`;
    const name = `${theme === 'dusk' ? (black ? 'dusk-black' : `dusk-${scheme}`) : (black ? 'black' : theme)}${more ? ', more contrast' : ''}`;
    for (const accent of ['rose', 'himmel']) {
      await g.click(`label:has(> input[name=sky-accent][value=${accent}])`); await g.waitForTimeout(150);
      const c = await deskColours(), want = PAIRS[accent][set];
      const theme_ = Object.fromEntries(Object.entries(c).filter(([k]) => k !== 'set').map(([k, v]) => [k, hexOf(v)]));
      const rules = await g.evaluate(([a, o, t, x]) => RektaColor.accentCheck(a, o, t, x).problems, [theme_.accent, theme_['on-accent'], theme_, more ? 7 : 4.5]);
      ok(c.set === accent && theme_.accent === want[0] && theme_['on-accent'] === want[1] && theme_.focus === theme_.accent, `${name}, sky: the desk shows ${accent} ${want[0]} on ${want[1]}, and the focus ring follows it`, `${c.set} ${theme_.accent} ${theme_['on-accent']} ${theme_.focus}`);
      ok(!rules.length, `${name}, sky: ${accent} holds 3:1 on the ground, its text at ${more ? 7 : 4.5}:1 and apart from every status, as measured live`, rules.join('; '));
    }
    await g.click('label:has(> input[name=sky-accent][value=rose])');
  }
  // The system's own contrast setting (prefers-contrast: more, no pref set) shows the same pairs as the pref does.
  await g.evaluate(() => { Rekta.prefs.set('theme', 'system', { remember: false }); Rekta.prefs.set('contrast', 'system', { remember: false }); });
  for (const scheme of ['light', 'dark']) {
    await g.emulateMedia({ colorScheme: scheme, contrast: 'more' }); await g.waitForTimeout(400);
    for (const accent of ['rose', 'himmel']) {
      await g.click(`label:has(> input[name=sky-accent][value=${accent}])`); await g.waitForTimeout(150);
      const c = await deskColours(), want = PAIRS[accent][`${scheme}-contrast`];
      ok(hexOf(c.accent) === want[0] && hexOf(c['on-accent']) === want[1] && hexOf(c.focus) === want[0], `system contrast, ${scheme}, sky: the desk shows ${accent} ${want[0]} on ${want[1]}, and the focus ring follows it`, `${hexOf(c.accent)} ${hexOf(c['on-accent'])} ${hexOf(c.focus)}`);
    }
  }
  await g.emulateMedia({ colorScheme: 'light', contrast: 'no-preference' }); await g.waitForTimeout(400);
  await g.click('label:has(> input[name=sky-accent][value=rose])');
  // A named accent the person picked wins over the picture's: the desk's save button turns teal, and the focus ring with it.
  await g.evaluate(() => Rekta.prefs.set('accent', 'teal', { remember: false })); await g.waitForTimeout(400);
  const teal = await g.evaluate(() => {
    const probe = document.createElement('i'); document.body.append(probe); probe.style.color = 'var(--rk-accent)';
    const page = getComputedStyle(probe).color; probe.remove();
    return { page, save: getComputedStyle(document.querySelector('#win-save')).backgroundColor, desk: getComputedStyle(document.querySelector('#screen')).getPropertyValue('--rk-accent').trim() };
  });
  ok(teal.save === teal.page && hexOf(teal.page) !== PAIRS.rose.light[0], 'a named accent the person picked (teal) wins over the picture\'s rose: the desk\'s save button turns teal', JSON.stringify(teal));
  await g.evaluate(() => Rekta.prefs.set('accent', 'product', { remember: false })); await g.waitForTimeout(400);
  ok(hexOf((await deskColours()).accent) === PAIRS.rose.light[0], 'with no named accent picked, the picture\'s rose shows again');
  // A named accent the person picked wins over the picture's on every path a set is written for: each theme, the black
  // ground, dusk, and more contrast from the pref and from the system, for both of sky's accents.
  await g.evaluate(() => Rekta.prefs.set('accent', 'teal', { remember: false }));
  for (const [scheme, contrast] of [['light', 'no-preference'], ['dark', 'no-preference'], ['light', 'more'], ['dark', 'more']]) {
    await g.emulateMedia({ colorScheme: scheme, contrast });
    for (const [theme, black, more] of [['system', false, false], ['dark', false, false], ['dark', true, false], ['dusk', false, false], ['dusk', true, true], ['dark', false, true]]) {
      await g.evaluate(([t, b, m]) => { Rekta.prefs.set('theme', t, { remember: false }); Rekta.prefs.set('ground', b ? 'black' : 'normal', { remember: false }); Rekta.prefs.set('contrast', m ? 'more' : 'system', { remember: false }); }, [theme, black, more]); await g.waitForTimeout(150);
      for (const accent of ['rose', 'himmel']) {
        await g.click(`label:has(> input[name=sky-accent][value=${accent}])`); await g.waitForTimeout(100);
        const c = await g.evaluate(() => { const v = (el, n) => getComputedStyle(el).getPropertyValue(n).trim(); const d = document.querySelector('#screen'), r = document.documentElement; return { desk: v(d, '--rk-accent'), on: v(d, '--rk-on-accent'), focus: v(d, '--rk-focus'), root: v(r, '--rk-accent'), rootOn: v(r, '--rk-on-accent') }; });
        ok(c.desk === c.root && c.on === c.rootOn && c.focus === c.root, `teal picked, system ${scheme}${contrast === 'more' ? ' with more contrast' : ''}, theme ${theme}${black ? ' on black' : ''}${more ? ', more contrast' : ''}: sky's ${accent} gives way on the desk, focus ring included`, JSON.stringify(c));
      }
    }
  }
  await g.emulateMedia({ colorScheme: 'light', contrast: 'no-preference' });
  await g.evaluate(() => { Rekta.prefs.set('accent', 'product', { remember: false }); Rekta.prefs.set('theme', 'light', { remember: false }); Rekta.prefs.set('ground', 'normal', { remember: false }); Rekta.prefs.set('contrast', 'system', { remember: false }); }); await g.waitForTimeout(400);
  await g.click('label:has(> input[name=sky-accent][value=rose])');
  await g.emulateMedia({ colorScheme: 'light' });
  await g.evaluate(() => { Rekta.prefs.set('theme', 'light', { remember: false }); Rekta.prefs.set('ground', 'normal', { remember: false }); Rekta.prefs.set('contrast', 'system', { remember: false }); }); await g.waitForTimeout(400);
  await g.click('label:has(> input[name=sky-accent][value=himmel])');
  await pick('plain'); await pick('sky');
  ok((await deskColours()).set === 'himmel', 'sky chosen again after plain keeps the accent the person picked');
  // A picture of yours: measured as seen in the theme on screen; busy or tinting the glass, a hint, said politely too,
  // and the choice stands.
  const svg = (body, w = 320, h = 180) => ({ name: 'ground.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`) });
  const stripes = svg('<defs><pattern id="s" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="2" height="4" fill="#000"/></pattern></defs><rect width="320" height="180" fill="#fff"/><rect width="320" height="180" fill="url(#s)"/>');
  const loud = svg('<defs><linearGradient id="v"><stop offset="0" stop-color="#ff6a00"/><stop offset=".5" stop-color="#ff0062"/><stop offset="1" stop-color="#7a00ff"/></linearGradient></defs><rect width="320" height="180" fill="url(#v)"/>');
  const lines = svg('<defs><pattern id="w" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="2" fill="#fff"/></pattern></defs><rect width="320" height="180" fill="url(#w)"/>');
  const yours = () => g.evaluate(() => document.querySelector('#ground-yours').checked && /^url\("data:/.test(document.querySelector('#screen').style.getPropertyValue('--screen-ground')));
  const said = () => g.evaluate(() => document.querySelector('#ground-said').textContent);
  const measured = async (file) => { await g.setInputFiles('#ground-file', file); await until(g, yours); await g.evaluate(() => window.site.ground()); };
  for (const [file, want] of [[{ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('words') }, 'This file is not a picture this page can show.'], [loud, 'This picture tints the glass; text stays readable.'], [stripes, 'This picture is busy; glass and text stay readable.']]) {
    await g.setInputFiles('#ground-file', file);
    ok(await until(g, async () => (await hint()) === want) && await yours() && await said() === want, `a ${file.name === 'notes.txt' ? 'file that is no picture' : file === stripes ? 'busy picture' : 'saturated picture'} of yours: "${want}", said in the live region too, and the choice stands`, `${await hint()} | ${await said()} | ${await yours()}`);
  }
  ok((await deskColours()).set === null && (await g.evaluate(() => document.querySelector('#sky-accent').hidden)), 'a picture of yours brings no accent: the desk keeps the page\'s');
  await (await g.$('.fields:has(#ground-hint)')).screenshot({ path: join(shots, 'ground-hint.png') });
  // The busy picture is measured again and plain chosen before it is done: plain stays, without its hint.
  await g.evaluate(() => { for (const v of ['plain', 'yours', 'plain']) document.querySelector(`input[name=desk-ground][value=${v}]`).click(); }); await g.waitForTimeout(600);
  ok(await hint() === '' && await said() === '' && await ground() === 'none', 'plain chosen while a picture is still measured: plain stays, with no hint', `${await hint()} ${await ground()}`);
  await measured(svg('<rect width="8" height="8" fill="#888"/>', 8, 8));
  ok(await hint() === '' && await said() === '', 'a picture smaller than the grid (8 × 8) is measured: calm, no hint, no error', await hint());
  await measured(lines);
  ok(await hint() === '', 'white lines on a transparent picture, laid over the light ground: calm, no hint', await hint());
  await g.evaluate(() => Rekta.prefs.set('theme', 'dark', { remember: false })); await g.waitForTimeout(400);
  await measured(lines);
  ok(await hint() === 'This picture is busy; glass and text stay readable.', 'the same lines over the dark ground: busy, as seen', await hint());
  await g.evaluate(() => Rekta.prefs.set('theme', 'light', { remember: false })); await g.waitForTimeout(400);
  await pick('plain');
  // A large file of yours is still being read when sky is chosen: sky stays.
  const raced = await g.evaluate(async () => {
    const input = document.querySelector('#ground-file'), files = new DataTransfer();
    files.items.add(new File([`<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><!--${'x'.repeat(4e6)}--></svg>`], 'big.svg', { type: 'image/svg+xml' }));
    input.files = files.files; input.dispatchEvent(new Event('change'));
    document.querySelector('input[name=desk-ground][value=sky]').click();
    await new Promise((r) => { setTimeout(r, 1500); }); await window.site.ground();
    return { sky: document.querySelector('input[name=desk-ground][value=sky]').checked, ground: document.querySelector('#screen').style.getPropertyValue('--screen-ground') };
  });
  ok(raced.sky && raced.ground === `url("${site}sky.webp")`, 'sky chosen while a large file of yours is still read: sky stays', JSON.stringify(raced));
  await g.close();
  const f = await open({ forcedColors: 'active' });
  await f.evaluate(() => window.site.home.goTo('system')); await f.waitForTimeout(700);
  await f.click('label:has(> input[name=desk-ground][value=sky])'); await f.waitForTimeout(300);
  ok(await f.evaluate(() => getComputedStyle(document.querySelector('#screen')).backgroundImage) === 'none', 'forced colours: the system\'s ground, no picture');
  await f.close();
});

// Reduced motion: a place change is instant, never skipped.
block('reduced-motion', 4, async () => {
const r = await open({ reducedMotion: 'reduce' });
await r.click('#tile-notes'); await r.waitForTimeout(20);      // at once: a wait for the end of motion would hide a late change
ok(await visible(r, 'notes') && !(await visible(r, 'home')), 'reduced motion: the place changes at once');
await setSize(r, 'w2'); await filterComp(r, 'spark'); await r.waitForTimeout(20);
ok(await r.evaluate(async () => {
  const el = document.querySelector('#built');
  await Rekta.enter(el);
  const still = el.getAnimations().length === 0;
  const a = await Rekta.leave(el);
  return still && a === null && el.getAnimations().length === 0;
}), 'reduced motion: a part neither arrives nor leaves by animation, both at once');
ok(await r.evaluate(() => document.querySelector('#built').getAnimations().length === 0 && document.querySelector('#built').classList.contains('rk-w2') && document.querySelectorAll('#comp-body tr:not([hidden])').length === 1), 'reduced motion: a resize and a filter apply at once');
ok(await r.evaluate(() => {
  const box = document.createElement('div'); box.className = 'rk-dots rk-dots--beads'; box.style.cssText = 'position:fixed;left:0;top:0;width:500px';
  box.innerHTML = '<i></i><i></i><i></i>'; document.body.append(box);
  const lefts = [...box.children].map((i) => Math.round(i.getBoundingClientRect().left)), still = [...box.children].every((i) => !i.getAnimations().length && getComputedStyle(i).opacity === '1');
  box.remove();
  return still && lefts.join() === '235,247,259';
}), 'reduced motion: the deprecated beads stand still in the middle');
// The lines that stand full without motion (a region's, a pending button's, the large busy line): the colour they paint, and
// that no animation runs. Reduced motion and data-motion="off" paint text-faint; forced colours win over both.
const standing = (pg, off) => pg.evaluate((off) => {
  if (off) document.documentElement.dataset.motion = 'off';
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:500px';
  box.innerHTML = '<section class="rk-region" aria-busy="true">x</section><button class="rk-btn" data-rk-pending>x</button><div class="rk-busy-large"><span class="rk-busy-large-word">starting up</span></div><span style="color:var(--rk-text-faint)"></span><span style="color:CanvasText"></span><div class="rk-busy-large rk-busy-large--start"><span class="rk-busy-large-mark"></span><span class="rk-busy-large-word">starting up</span></div>';
  document.body.append(box);
  const [region, button, line, medium, canvas, start] = box.children, big = getComputedStyle(line, '::before'), at = getComputedStyle(start, '::before');
  const out = { large: big.backgroundColor, size: big.backgroundSize, image: big.backgroundImage, name: big.animationName, width: big.width, start: at.backgroundColor, startSize: at.backgroundSize, startImage: at.backgroundImage, startName: at.animationName, startWidth: at.width, region: getComputedStyle(region, '::before').backgroundColor, button: getComputedStyle(button, '::after').backgroundColor, medium: getComputedStyle(medium).color, canvas: getComputedStyle(canvas).color };
  box.remove(); if (off) document.documentElement.removeAttribute('data-motion');
  return out;
}, off);
const calm = (x) => x.large === x.medium && x.region === x.medium && x.button === x.medium && x.size === '100% 100%' && x.image === 'none' && x.name === 'none' && x.width === '400px'
  && x.start === x.medium && x.startSize === '100% 100%' && x.startImage === 'none' && x.startName === 'none' && x.startWidth === '400px';
const forced = (x) => x.large === x.canvas && x.region === x.canvas && x.button === x.canvas && x.start === x.canvas;
{
  const reduced = await standing(r, false);
  ok(calm(reduced), 'reduced motion: the large busy line stands at full width in text-faint, as the region\'s and the button\'s lines do', JSON.stringify(reduced));
  const p0 = await open(), off = await standing(p0, true); await p0.close();
  ok(calm(off), 'data-motion off: the large busy line stands at full width in text-faint, as the region\'s and the button\'s lines do', JSON.stringify(off));
  const fr = await open({ forcedColors: 'active', reducedMotion: 'reduce' }), fro = await standing(fr, false), fof = await standing(fr, true); await fr.close();
  ok(forced(fro) && forced(fof), 'forced colours with reduced motion or data-motion off: the lines that stand full are CanvasText, not text-faint', JSON.stringify([fro, fof]));
}
ok(await r.evaluate(async () => {
  const t = document.createElement('div'); t.className = 'rk-tile'; t.style.cssText = 'position:fixed;left:0;top:0;width:150px;height:150px';
  document.querySelector('.rk').append(t);
  await Rekta.nudge(t, 'right');
  const still = !t.getAnimations().length;
  t.remove();
  return still;
}), 'reduced motion: no gesture hint');
await r.close();
});

// The type scale (typography.md): the showcase lists the nine sizes in order and none that left; one thing takes the
// hero size, twice the title, light, in primary text, inside its section. No text of the page is under 12px, and every
// text has one of the four weights. Light and dark, a phone and a desktop.
block('type-scale', 5, async () => {
for (const [w, h] of [[1440, 900], [375, 812]]) for (const scheme of ['light', 'dark']) {
  const t = await open({ viewport: { width: w, height: h }, colorScheme: scheme });
  await t.evaluate(() => document.querySelector('#typography').scrollIntoView({ block: 'start', behavior: 'instant' }));
  await t.waitForTimeout(600);
  const type = await t.evaluate(() => {
    const sec = document.querySelector('#typography'), px = (el) => parseFloat(getComputedStyle(el).fontSize);
    const rows = [...sec.querySelectorAll('.scale > li')].map((li) => ({ name: li.querySelector('code').textContent, size: px(li.querySelector('.scale-sample')) }));
    const hero = [...document.querySelectorAll('.rk-hero')], s = hero[0] && getComputedStyle(hero[0]);
    const probe = document.createElement('p'); probe.className = 'rk-title'; probe.textContent = 'x'; hero[0]?.after(probe);
    const title = px(probe); probe.remove();
    const textOf = (scope) => [...scope.querySelectorAll('*')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
    const texts = textOf(sec), all = textOf(document.body).filter((el) => !el.closest('script, style, template'));
    const label = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''} "${el.textContent.trim().slice(0, 20)}"`;
    const under = all.filter((el) => px(el) < 12).map((el) => `${label(el)} ${px(el)}px`);
    const weights = all.filter((el) => !['300', '400', '500', '600'].includes(getComputedStyle(el).fontWeight)).map((el) => `${label(el)} ${getComputedStyle(el).fontWeight}`);
    const root = getComputedStyle(document.documentElement);
    return { rows, heroes: hero.length, hero: s && px(hero[0]), title, weight: s?.fontWeight, nums: s?.fontVariantNumeric, ink: s?.color,
      primary: (() => { const d = document.createElement('i'); d.style.color = 'var(--rk-text-primary)'; sec.append(d); const c = getComputedStyle(d).color; d.remove(); return c; })(),
      fits: hero[0] && hero[0].getBoundingClientRect().right <= sec.getBoundingClientRect().right + 0.5 && hero[0].scrollWidth <= hero[0].clientWidth + 1,
      under, weights, smallest: Math.min(...texts.map(px)), biggest: Math.max(...texts.filter((el) => !el.closest('.scale')).map(px)), theme: root.colorScheme };
  });
  const tag = `${w}px ${scheme}`, names = type.rows.map((r) => r.name).join(' ');
  ok(names === 'meta small body sub lead title nav hero display', `${tag}: the showcase lists the nine sizes of the scale, in order, and none that left`, names);
  ok(type.rows.every((r, i) => i === 0 || r.size > type.rows[i - 1].size), `${tag}: each size of the scale is larger than the one before`, JSON.stringify(type.rows.map((r) => r.size)));
  ok(type.heroes === 1 && Math.abs(type.hero - 2 * type.title) < 0.5 && type.weight === '300' && type.nums === 'tabular-nums' && type.ink === type.primary, `${tag}: one thing takes the hero size: twice the title, light, tabular figures, primary text`, JSON.stringify(type));
  ok(type.fits && Math.abs(type.biggest - type.hero) < 0.01, `${tag}: the hero fits its section and is the largest text beside the scale`, JSON.stringify(type));
  ok(type.smallest >= 12 && type.under.length === 0, `${tag}: no text of the page is under 12px`, type.under.slice(0, 8).join(', ') || String(type.smallest));
  ok(type.weights.length === 0, `${tag}: every text of the page has one of the four weights (300, 400, 500, 600)`, type.weights.slice(0, 8).join(', '));
  await (await t.$('#typography')).screenshot({ path: join(shots, `typography-${w}-${scheme}.png`) });
  await t.close();
}
});

// An element of a product's own (own-elements.md): the run's timeline is a toolbar named for the run, one Tab stop; ← →
// move and stop at the ends, Home End go there, Enter shows the step below; every segment says its step, its words, a
// state where it has one and its time. The panorama never takes the arrows from it.
block('run-timeline', 7, async () => {
for (const scheme of ['light', 'dark']) {
  const p = await open({ colorScheme: scheme });
  await go(p, 'live-undo');
  await p.evaluate(() => document.querySelector('#run-strip').scrollIntoView({ block: 'center', behavior: 'instant' }));
  const strip = await p.evaluate(() => {
    const el = document.querySelector('#run-strip'), segs = [...el.querySelectorAll('button')];
    return { role: el.getAttribute('role'), name: el.getAttribute('aria-label'), names: segs.map((s) => s.getAttribute('aria-label')), stops: segs.filter((s) => s.tabIndex === 0).map((s) => s.dataset.step) };
  });
  const named = strip.names.every((n, i) => new RegExp(`^step ${i + 1}, [a-z ]+, (?:(?:failed|active), )?\\d+ seconds`).test(n));
  ok(strip.role === 'toolbar' && strip.name === 'steps of the last run' && strip.names.length === 6 && named, `${scheme}: the run's timeline is a named toolbar whose segments say step, words, state and time`, JSON.stringify(strip));
  ok(strip.names[3].includes(', failed, ') && strip.names[5].includes(', active, ') && JSON.stringify(strip.stops) === '["6"]', `${scheme}: the failed and the running step say their state, and the step shown is the one Tab stop`, JSON.stringify(strip));
  const pan = () => p.evaluate(() => document.querySelector('#pan').scrollLeft);
  const step = () => p.evaluate(() => document.activeElement.dataset.step || document.activeElement.id);
  const before = await pan();
  await p.focus('#run-strip [tabindex="0"]');
  const path = [];
  for (const k of ['Home', 'ArrowLeft', 'ArrowRight', 'End', 'ArrowRight', 'Home', 'ArrowRight', 'ArrowRight', 'ArrowRight']) { await p.keyboard.press(k); path.push(await step()); }
  ok(path.join(' ') === '1 1 2 6 6 1 2 3 4', `${scheme}: ← → move between segments and stop at the ends, Home and End go there`, path.join(' '));
  ok(Math.abs((await pan()) - before) < 1, `${scheme}: the arrows in the timeline never move the panorama`, `${before} → ${await pan()}`);
  await p.keyboard.press('Tab'); await p.keyboard.press('Shift+Tab');
  ok((await step()) === '4', `${scheme}: the Tab stop follows the arrows: Tab out and Shift+Tab back land on the segment arrowed to`, await step());
  await p.keyboard.press('Enter');
  const shown = await p.evaluate(() => ({
    said: document.querySelector('#run-said').textContent, status: document.querySelector('#run-said').dataset.status,
    current: [...document.querySelectorAll('#run-strip [aria-current], #run-log [aria-current]')].map((x) => x.dataset.step).join(' '),
    stop: document.querySelector('#run-strip [tabindex="0"]').dataset.step, focus: document.activeElement.dataset.step,
    ring: getComputedStyle(document.activeElement).outlineWidth,
  }));
  ok(shown.said === 'step 4 · failed · 12 s' && shown.status === 'error' && shown.current === '4 4' && shown.stop === '4' && shown.focus === '4', `${scheme}: Enter shows the step: its word under the strip, the segment and its row marked, focus stays`, JSON.stringify(shown));
  ok(shown.ring === '2px', `${scheme}: a focused segment shows the 2px ring`, shown.ring);
  const said = () => p.evaluate(() => document.querySelector('#run-said').textContent);
  ok(await p.evaluate(() => document.querySelector('#run-said').closest('[role="status"]') !== null), `${scheme}: the step shown is said politely, from a status line under the strip`);
  await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press(' ');
  ok((await said()) === 'step 2 · 8 s', `${scheme}: Space shows the step too`, await said());
  await p.click('#run-strip [data-step="1"]');
  await p.keyboard.press('Tab'); await p.keyboard.press('Shift+Tab');
  ok((await said()) === 'step 1 · 3 s' && (await step()) === '1', `${scheme}: a click shows the step and makes it the Tab stop: Tab out and Shift+Tab back land on it`, `${await said()} / ${await step()}`);
  const widths = await p.evaluate(() => ['#run-strip', '#run-log'].map((x) => document.querySelector(x).getBoundingClientRect().width));
  ok(Math.abs(widths[0] - widths[1]) < 1, `${scheme}: the strip is as wide as the log`, widths.join(' / '));
  await p.keyboard.press('Tab');
  ok(!(await p.evaluate(() => !!document.activeElement.closest('#run-strip'))), `${scheme}: Tab leaves the timeline`);
  await (await p.$('#run-strip')).screenshot({ path: join(shots, `run-timeline-${scheme}.png`) });
  await p.close();
}
});

// Under forced colours every segment, the failed and the running one too, is drawn in the text colour.
block('run-timeline-forced-colours', 2, async () => {
  const p = await open({ forcedColors: 'active' });
  const seg = await p.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('i')); probe.style.color = 'CanvasText';
    const text = getComputedStyle(probe).color; probe.remove();
    return { text, marks: [...document.querySelectorAll('#run-strip .run-seg')].map((b) => getComputedStyle(b, '::before').backgroundColor) };
  });
  ok(seg.marks.length === 6 && seg.marks.every((c) => c === seg.text), 'forced colours: every segment of the run\'s timeline is drawn in the text colour', JSON.stringify(seg));
  await p.close();
});

// A finger tap on a segment shows its step, and each segment's target is the touch target wide.
block('run-timeline-touch', 1, async () => {
  const p = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await p.evaluate(() => document.querySelector('#run-strip').scrollIntoView({ block: 'center', behavior: 'instant' }));
  await p.tap('#run-strip [data-step="3"]');
  const tapped = await p.evaluate(() => ({ said: document.querySelector('#run-said').textContent, narrowest: Math.min(...[...document.querySelectorAll('#run-strip .run-seg')].map((b) => b.getBoundingClientRect().width)), target: Rekta.tokens.px('--rk-touch-target') }));
  ok(tapped.said === 'step 3 · 2 s', 'touch: a tap on a segment shows its step', tapped.said);
  ok(tapped.narrowest >= tapped.target - 0.5, 'touch: every segment is at least the touch target wide', JSON.stringify(tapped));
  await p.close();
});

// Lines, corners and surfaces (layout.md, tiles.md, colour.md): a hairline parts only a table's rows and a menu's
// groups, never a list's rows; stacked sections stand space-xl apart with no line; nothing is rounded but a tile (and a radio's dot); a sheet
// has no edge and square corners; the neutral banner is its surface alone; a tag in running text is its square and word;
// the app bar has a hairline toward the page only where glass is the ground (more contrast and black here).
// Light, dark, black and more contrast, a desktop and a phone.
block('lines-and-surfaces', 16, async () => {
for (const [w, h] of [[1440, 900], [375, 812]]) for (const look of ['light', 'dark', 'black', 'more']) {
  const t = await open({ viewport: { width: w, height: h }, colorScheme: look === 'light' || look === 'more' ? 'light' : 'dark', ...(look === 'more' ? { contrast: 'more' } : {}) });
  if (look === 'black') await t.evaluate(() => { document.documentElement.dataset.theme = 'dark'; document.documentElement.dataset.ground = 'black'; });
  const r = await t.evaluate(async () => {
    const probe = document.body.appendChild(document.createElement('i'));
    const col = (v) => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
    const low = col('--rk-line'), surface = col('--rk-surface'), xl = Rekta.tokens.px('--rk-space-xl');
    probe.remove();
    const label = (el) => `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : ''}${el.id ? '#' + el.id : ''}`;
    const sides = ['Top', 'Right', 'Bottom', 'Left'];
    // A line in line may be a border, an outline, a shadow or a thin fill, on the element or its ::before or
    // ::after; in a place not shown a side set by inset reads auto, so the side that has a length decides.
    const lowLine = (cs) => sides.some((s) => cs[`border${s}Style`] !== 'none' && parseFloat(cs[`border${s}Width`]) > 0 && cs[`border${s}Color`] === low)
      || (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 && cs.outlineColor === low) || cs.boxShadow.includes(low)
      || (cs.backgroundColor === low && Math.min(...[cs.width, cs.height].map(parseFloat).filter(Number.isFinite)) <= 2);
    const hairline = (el) => [null, '::before', '::after'].some((pe) => { const cs = getComputedStyle(el, pe); return (!pe || cs.content !== 'none') && lowLine(cs); });
    // The showcase's own pictures of a device (.phone, .screen), and its swatches are not Rekta's components; a row
    // picture's frame is the picture's edge, not a line between things.
    const data = '.swatch, .token-swatches > span, .rk-row-pic, .rk-table thead th, .rk-table tbody tr, .rk-table thead tr, .rk-menu-sep, .phone, .screen';
    const all = [...document.querySelectorAll('body *')];
    const lines = all.filter(hairline).filter((el) => !el.matches(data) && !el.matches('.rk-appbar')).map(label);
    const appbar = document.querySelector('#bar'), appbarEdge = { shadow: getComputedStyle(appbar).boxShadow, line: hairline(appbar), low };
    const rows = [...document.querySelectorAll('#lists .rk-rows > li')].filter((li) => li.getClientRects().length);
    // No line of any colour between a list's rows, whatever draws it; the space above and below each parts them.
    const noLine = (el) => { const cs = getComputedStyle(el); return ['Top', 'Bottom'].every((s) => parseFloat(cs[`border${s}Width`]) === 0) && cs.boxShadow === 'none' && cs.outlineStyle === 'none'; };
    const long = [...document.querySelectorAll('.rk-virtual, .rk-virtual-row')], bare = rows.length > 1 && long.length > 2 && [...rows, ...long].every(noLine);
    const spaced = rows.filter((li) => li.matches('#pick-rows > li')).every((li) => ['paddingTop', 'paddingBottom'].every((k) => parseFloat(getComputedStyle(li)[k]) === Rekta.tokens.px('--rk-space-s')));
    const table = [...document.querySelectorAll('#lists .rk-table tbody tr')].filter((tr) => tr.getClientRects().length && tr.getAttribute('aria-selected') !== 'true');
    const tableLines = table.length > 1 && table.every((tr) => getComputedStyle(tr).borderTopColor === low && getComputedStyle(tr).borderTopWidth === '1px');
    const round = all.filter((el) => { const cs = getComputedStyle(el); return ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].some((c) => parseFloat(cs[`border${c}Radius`]) > 0); })
      .filter((el) => !el.matches('.rk-tile, input[type=radio]')).map(label);
    const tiles = [...document.querySelectorAll('.rk-tile')].filter((el) => el.getClientRects().length).map((el) => getComputedStyle(el).borderTopLeftRadius);
    // Stacked sections (compact): the next one's title stands space-xl below the last line of the one before.
    const secs = [...document.querySelectorAll('.rk-panorama > .rk-sec')].filter((s) => s.getClientRects().length);
    const stacked = secs.length > 1 && secs[1].getBoundingClientRect().top >= secs[0].getBoundingClientRect().bottom - 1;
    const gap = stacked ? parseFloat(getComputedStyle(secs[0]).paddingBottom) + parseFloat(getComputedStyle(secs[1]).paddingTop) : null;
    const tags = [...document.querySelectorAll('p > .rk-tag[data-status]')].map((el) => getComputedStyle(el).backgroundColor);
    const host = document.querySelector('.rk-place:not([hidden])') || document.querySelector('.rk');
    const ban = host.appendChild(document.createElement('div')); ban.className = 'rk-banner'; ban.innerHTML = '<p>quiet</p>';
    const bs = getComputedStyle(ban), banner = { fill: bs.backgroundColor === surface, line: bs.borderBottomStyle !== 'none' && parseFloat(bs.borderBottomWidth) > 0 };
    ban.remove();
    const sheet = document.querySelector('#sheet'); sheet.showModal(); await window.outlast(400);
    const ss = getComputedStyle(sheet), edge = sides.some((s) => ss[`border${s}Style`] !== 'none' && parseFloat(ss[`border${s}Width`]) > 0);
    const sheetLook = { edge, radius: ss.borderBottomLeftRadius, rr: ss.borderBottomRightRadius };
    sheet.close();
    return { lines, appbarEdge, bare, spaced, tableLines, rows: rows.length, round, tiles, stacked, gap, xl, tags, banner, sheet: sheetLook };
  });
  const tag = `${w}px ${look}`;
  ok(r.lines.length === 0, `${tag}: a hairline parts only a table's rows and a menu's groups`, r.lines.slice(0, 8).join(', '));
  ok(r.bare && r.spaced, `${tag}: no line stands between the rows of a list, and space-s above and below each stays`, JSON.stringify([r.rows, r.bare, r.spaced]));
  ok(r.tableLines, `${tag}: the rows of a table keep their hairline`);
  const glassIsGround = look === 'more' || look === 'black';
  ok(glassIsGround ? r.appbarEdge.line && r.appbarEdge.shadow === `${r.appbarEdge.low} 0px 1px 0px 0px inset` : !r.appbarEdge.line, `${tag}: the app bar has a hairline on its edge toward the page ${glassIsGround ? 'where glass is the ground' : 'only where glass is the ground, not on glass'}`, JSON.stringify(r.appbarEdge));
  ok(r.round.length === 0 && r.tiles.length > 0 && r.tiles.every((x) => x === '2px'), `${tag}: square corners everywhere but a tile's (radius.tile) and a radio's dot`, `${r.round.slice(0, 8).join(', ')} | tiles ${[...new Set(r.tiles)].join(' ')}`);
  ok(w > 760 || (r.stacked && Math.abs(r.gap - r.xl) < 0.5), `${tag}: stacked sections stand space-xl apart, with no line between them`, JSON.stringify({ stacked: r.stacked, gap: r.gap, xl: r.xl }));
  ok(r.tags.length >= 2 && r.tags.every((b) => b === 'rgba(0, 0, 0, 0)'), `${tag}: a tag in running text is its square and word, with no fill`, r.tags.join(' '));
  ok(r.banner.fill && !r.banner.line, `${tag}: the neutral banner is its surface, with no line below`, JSON.stringify(r.banner));
  ok(!r.sheet.edge && r.sheet.radius === '0px' && r.sheet.rr === '0px', `${tag}: a sheet has no edge and square corners`, JSON.stringify(r.sheet));
  await t.evaluate(() => document.querySelector('#lists').scrollIntoView({ block: 'start', behavior: 'instant' }));
  await t.waitForTimeout(600);
  await (await t.$('#lists')).screenshot({ path: join(shots, `surfaces-${w}-${look}.png`) });
  await t.close();
}
});

// Buttons are their words (docs/forms.md#buttons): each kind and state at rest, under more contrast and under forced
// colours; the hover tint, the sink and the pointer; key names written, not boxed; the focus ring on every ground; and
// 44px under a coarse pointer whatever the density.
block('buttons', 26, async () => {
  const FIX = '<p class="rk-actions"><button class="rk-btn" type="button">plain</button><button class="rk-btn rk-btn--quiet" type="button">quiet</button>'
    + '<button class="rk-btn rk-btn--primary" type="button">primary</button><button class="rk-btn" type="button" data-status="error">danger</button>'
    + '<button class="rk-btn" type="button" aria-pressed="true">pressed</button><button class="rk-btn" type="button" data-bk="off">disabled</button>'
    + '<button class="rk-btn" type="button" data-status="error" data-bk="off">gone</button><button class="rk-btn rk-btn--primary" type="button" data-bk="off">nope</button></p><p>press <kbd class="rk-key">Ctrl+K</kbd></p>';
  const look = (p) => p.evaluate((fix) => {
    const rgb = (c) => { const e = document.createElement('i'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
    const host = document.createElement('div'); host.className = 'rk'; host.innerHTML = fix; document.querySelector('#forms').append(host);
    host.querySelectorAll('[data-bk=off]').forEach((b) => Rekta.disable(b, 'Nothing to act on yet.'));
    const out = { t: { ink: rgb('var(--rk-text-primary)'), high: rgb('var(--rk-text-quiet)'), grey: rgb('var(--rk-disabled)'), accent: rgb('var(--rk-accent)'), on: rgb('var(--rk-on-accent)'), bg: rgb('var(--rk-bg)'), error: rgb('var(--rk-status-error-full)'), text: rgb('CanvasText'), canvas: rgb('Canvas'), greyText: rgb('GrayText') } };
    for (const b of host.querySelectorAll('.rk-btn')) {
      const s = getComputedStyle(b), q = getComputedStyle(b, '::before');
      out[b.textContent] = { w: s.borderTopWidth, frame: s.borderTopColor, color: s.color, fill: s.backgroundColor, cursor: s.cursor, why: !!b.getAttribute('aria-describedby'), square: q.content === 'none' ? null : `${q.width} ${q.height} ${q.backgroundColor}` };
    }
    const k = getComputedStyle(host.querySelector('.rk-key'));
    out.key = { frame: k.borderTopWidth, fill: k.backgroundColor, color: k.color, size: k.fontSize, weight: k.fontWeight };
    host.remove();
    return out;
  }, FIX);
  const NONE = 'rgba(0, 0, 0, 0)', framed = (b, colour) => b.w === '2px' && b.frame === colour;
  for (const scheme of ['light', 'dark']) {
    const p = await open({ colorScheme: scheme });
    const r = await look(p), t = r.t, tag = `${scheme}, buttons`;
    ok(['plain', 'quiet', 'danger', 'disabled', 'gone'].every((n) => r[n].w === '2px' && r[n].frame === NONE && r[n].fill === NONE), `${tag}: a button, a quiet and a destructive one are their words, with no frame and no fill`, JSON.stringify(r));
    ok(r.plain.color === t.ink && r.quiet.color === t.high && r.plain.cursor === 'pointer' && r.quiet.cursor === 'pointer', `${tag}: a button's word in ink, a quiet one's in text-quiet, the hand pointer`, JSON.stringify([r.plain, r.quiet]));
    ok(r.primary.fill === t.accent && r.primary.color === t.on && r.primary.cursor === 'pointer', `${tag}: primary is the one filled block, its word in on-accent`, JSON.stringify(r.primary));
    ok(r.danger.square === `8px 8px ${t.error}` && r.danger.color === t.ink && r.danger.fill === NONE, `${tag}: a destructive button is its word in ink behind the 8px error square, never filled`, JSON.stringify(r.danger));
    ok(r.pressed.fill === t.ink && r.pressed.color === t.bg, `${tag}: a pressed toggle button is an ink block with ground-coloured words`, JSON.stringify(r.pressed));
    ok(r.disabled.color === t.grey && r.disabled.cursor === 'not-allowed' && r.disabled.why && r.gone.square === `8px 8px ${t.grey}` && r.gone.color === t.grey, `${tag}: disabled with a reason, its word and a destructive one's square turn grey, the pointer says not allowed`, JSON.stringify([r.disabled, r.gone]));
    ok(r.key.frame === '0px' && r.key.fill === NONE && r.key.color === t.high && r.key.size === '12px' && r.key.weight === '600', `${scheme}: a key's name is written in meta, semibold, text-quiet, with no frame or fill`, JSON.stringify(r.key));
    ok(r.nope.w === '2px' && r.nope.frame === NONE && r.nope.fill === NONE && r.nope.color === t.grey, `${scheme}: a disabled primary button has neither fill nor frame`, JSON.stringify(r.nope));
    await p.evaluate(() => Rekta.prefs.set('contrast', 'more', { remember: false })); await p.waitForTimeout(300);
    const m = await look(p), mt = m.t;
    ok(framed(m.plain, mt.ink) && framed(m.danger, mt.ink) && framed(m.quiet, mt.high) && framed(m.disabled, mt.grey) && framed(m.gone, mt.grey), `${scheme}, contrast "more": a button without a fill gets its 2px frame back in its word's colour`, JSON.stringify(m));
    ok(m.primary.fill === mt.accent && m.primary.frame === mt.accent && m.pressed.fill === mt.ink && m.pressed.frame === mt.ink && m.danger.color === mt.ink, `${scheme}, contrast "more": primary and pressed are their fill, with no frame of another colour; a destructive word stays ink`, JSON.stringify([m.primary, m.pressed, m.danger]));
    ok(framed(m.nope, mt.grey) && m.nope.fill === NONE, `${scheme}, contrast "more": a disabled primary button is framed in the disabled grey`, JSON.stringify(m.nope));
    ok(m.key.frame === '0px' && m.key.color === mt.high, `${scheme}, contrast "more": a key's name gains no frame`, JSON.stringify(m.key));
    await p.close();
  }
  // The system's own setting frames them too, and the person's "normal" takes the frames away again.
  const sys = await open({ contrast: 'more' });
  const s1 = await look(sys);
  await sys.evaluate(() => Rekta.prefs.set('contrast', 'normal', { remember: false })); await sys.waitForTimeout(300);
  const s2 = await look(sys);
  ok(framed(s1.plain, s1.t.ink) && framed(s1.quiet, s1.t.high) && framed(s1.nope, s1.t.grey) && s2.plain.frame === NONE && s2.quiet.frame === NONE, 'the system asks for more contrast: buttons are framed; contrast "normal" against it: no frames', JSON.stringify([s1.plain, s1.quiet, s2.plain, s2.quiet]));
  await sys.close();
  const fc = await open({ forcedColors: 'active' });
  const f = await look(fc);
  ok(['plain', 'quiet', 'primary', 'danger', 'pressed', 'disabled'].every((n) => f[n].w === '2px' && f[n].frame !== NONE && f[n].frame !== f.t.canvas) && f.disabled.frame === f.t.greyText && f.plain.frame !== f.t.greyText, 'forced colours: every button has its 2px frame, a disabled one in the system\'s grey', JSON.stringify(f));
  ok(f.danger.square === `8px 8px ${f.t.text}`, 'forced colours: a destructive button keeps its square, in the text colour', JSON.stringify([f.danger, f.t.text]));
  await fc.close();

  // Hover tint over the whole target, the sink while pressed, nothing on a disabled one.
  const p = await open();
  await p.evaluate((fix) => { const host = document.createElement('div'); host.className = 'rk'; host.id = 'bk'; host.style.cssText = 'position:fixed;left:40px;top:120px;z-index:9999;background:var(--rk-bg);padding:16px'; host.innerHTML = fix; document.body.append(host); host.querySelectorAll('[data-bk=off]').forEach((b) => Rekta.disable(b, 'Nothing to act on yet.')); }, FIX);
  const state = (n) => p.evaluate((i) => { const b = document.querySelectorAll('#bk .rk-btn')[i], s = getComputedStyle(b); return { fill: s.backgroundColor, transform: s.transform, hover: getComputedStyle(document.documentElement).getPropertyValue('--rk-hover').trim() }; }, n);
  const still = (n) => until(p, () => p.evaluate((i) => !document.querySelectorAll('#bk .rk-btn')[i].getAnimations().length, n), 15000);      // a busy runner shows the frames later
  const press = async (n) => {
    const box = await (await p.$(`#bk .rk-btn:nth-child(${n + 1})`)).boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(400);
    const hovered = await state(n);
    await p.mouse.down(); await p.waitForTimeout(300); await still(n);
    const down = await state(n);
    await p.mouse.up(); await p.mouse.move(5, 5); await p.waitForTimeout(400); await still(n);
    return { hovered, down, after: await state(n) };
  };
  const scaleOf = (m) => (m === 'none' ? 1 : +m.match(/matrix\(([^,]+)/)[1]);
  const plain = await press(0), hoverFill = await p.evaluate(() => { const e = document.createElement('i'); e.style.backgroundColor = 'var(--rk-hover)'; document.body.append(e); const v = getComputedStyle(e).backgroundColor; e.remove(); return v; });
  const sink = await p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rk-row-press-scale')));
  ok(plain.hovered.fill === hoverFill, 'a button takes the hover tint where the pointer rests', JSON.stringify(plain));
  ok(Math.abs(scaleOf(plain.down.transform) - sink) < 1e-6 && scaleOf(plain.after.transform) === 1, `a pressed button sinks to row-press-scale (${sink}) and comes back`, JSON.stringify(plain));
  const off = await press(5);
  ok(off.hovered.fill === NONE && scaleOf(off.down.transform) === 1, 'a disabled button takes no tint and does not sink', JSON.stringify(off));

  // The same sink on a word in the app bar and a menu's item; a toggle button answers by changing alone. The way in
  // takes duration-press, the way back duration-small. A tint that lies over a fill fades as every state change does.
  await p.evaluate(() => {
    const host = document.createElement('div'); host.className = 'rk'; host.id = 'pk'; host.style.cssText = 'position:fixed;left:40px;top:320px;width:300px;z-index:9999;background:var(--rk-bg)';
    host.innerHTML = '<button class="rk-ab" type="button">mail</button><button class="rk-menu-item" type="button">rename</button><button class="rk-btn" type="button" aria-pressed="false">bold</button><a class="rk-tile" href="#" style="height:80px">tile</a><button class="rk-btn rk-btn--primary" type="button">save</button>';
    document.body.append(host);
  });
  const held = async (n) => {
    const box = await (await p.$(`#pk > :nth-child(${n})`)).boundingBox();
    const read = () => p.evaluate((i) => { const s = getComputedStyle(document.querySelector(`#pk > :nth-child(${i})`)), at = s.transitionProperty.split(', ').indexOf('transform'); return { transform: s.transform, time: s.transitionDuration.split(', ')[at] }; }, n);
    const rest = await read();
    await p.mouse.move(box.x + 20, box.y + box.height / 2); await p.mouse.down(); await p.waitForTimeout(300);
    await until(p, () => p.evaluate((i) => !document.querySelector(`#pk > :nth-child(${i})`).getAnimations().length, n), 15000);
    const down = await read();
    await p.mouse.up(); await p.mouse.move(5, 5);
    return { rest, down };
  };
  const word = await held(1), entry = await held(2), toggled = await held(3);
  ok([word, entry].every((h) => Math.abs(scaleOf(h.down.transform) - sink) < 1e-6 && h.down.time === '0.1s' && h.rest.time === '0.25s'), 'a word in the app bar and a menu item sink over 100ms and come back over 250ms', JSON.stringify([word, entry]));
  ok(scaleOf(toggled.down.transform) === 1, 'a toggle button does not sink: its change is the answer', JSON.stringify(toggled));
  const tint = async (n) => {
    await p.evaluate(() => document.documentElement.style.setProperty('--rk-duration-small', '3000ms'));
    const box = await (await p.$(`#pk > :nth-child(${n})`)).boundingBox();
    const alpha = () => p.evaluate((i) => { const c = getComputedStyle(document.querySelector(`#pk > :nth-child(${i})`)).getPropertyValue('--_rk-tint'); return +(c.match(/[\d.]+/g) || []).at(-1); }, n);
    const before = await alpha();
    await p.mouse.move(box.x + 20, box.y + box.height / 2);
    await p.evaluate(() => document.getAnimations().forEach((a) => { if (a instanceof CSSTransition) { a.pause(); a.currentTime = 700; } }));      // held on its way
    const between = await alpha();
    await p.evaluate(() => document.getAnimations().forEach((a) => a instanceof CSSTransition && a.finish()));
    const full = await alpha();
    await p.mouse.move(5, 5);
    await p.evaluate(() => { document.documentElement.style.removeProperty('--rk-duration-small'); document.getAnimations().forEach((a) => a instanceof CSSTransition && a.finish()); });
    return { before, between, full };
  };
  for (const [n, what] of [[4, 'a tile'], [5, 'the primary button']]) {
    const t = await tint(n);
    ok(t.before === 0 && t.between > 0 && t.between < t.full, `the hover tint of ${what} fades in over its fill`, JSON.stringify(t));
  }
  await p.evaluate(() => document.getElementById('pk').remove());

  // A floating surface opens from the edge at its control: the side away from it is still hidden at first.
  const opening = await p.evaluate(async () => {
    const f = document.createElement('div'); f.className = 'rk-float'; f.style.cssText = 'position:fixed;inset:200px auto auto 200px;width:200px;height:160px'; f.setAttribute('popover', 'manual');
    document.querySelector('.rk').append(f);
    const out = {};
    for (const side of ['below', 'above']) {
      f.dataset.rkSide = side; f.showPopover();
      const a = f.getAnimations().find((x) => x.animationName === 'rk-float-open'); a.pause(); a.currentTime = 0;
      const s = getComputedStyle(f), t = a.effect.getTiming();
      out[side] = [s.clipPath, s.opacity, s.transform, t.duration, a.effect.getKeyframes()[0].easing].join(' | ');
      a.finish(); out[`${side}Rest`] = getComputedStyle(f).clipPath;
      f.hidePopover(); f.getBoundingClientRect();                                             /* hidden for a style pass, or the next opening is no new one */
    }
    f.remove();
    return out;
  });
  const lands = '0 | none | 250 | cubic-bezier(0.15, 0.98, 0.29, 1)';
  ok(opening.below === `inset(0px 0px 12.5%) | ${lands}` && opening.above === `inset(12.5% 0px 0px) | ${lands}`, 'a floating surface opens from the edge at its control and gives its last eighth free', JSON.stringify(opening));
  ok(opening.belowRest === 'none' && opening.aboveRest === 'none', 'an open floating surface is not clipped', JSON.stringify(opening));

  // The focus ring: 2px, 2px outside the whole target, at 3:1 against the ground it lies on, on every ground a button stands on.
  const ringsOn = (q) => q.evaluate(() => {
    const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    const grounds = ['<div style="background:var(--rk-bg)">', '<div style="background:var(--rk-surface)">', '<div class="rk-accent-surface">', '<div class="rk-banner">']
      .concat(['info', 'success', 'warning', 'error'].map((st) => `<div class="rk-banner" data-status="${st}">`));
    const host = document.createElement('div'); host.className = 'rk';
    host.innerHTML = grounds.map((g) => `${g}<p class="rk-actions" style="padding:8px"><button class="rk-btn" type="button">a</button><button class="rk-btn rk-btn--primary" type="button">b</button><button class="rk-btn rk-btn--quiet" type="button">c</button><button class="rk-btn" type="button" data-status="error">d</button></p></div>`).join('');
    document.body.append(host);
    let low = { r: 99, what: '' }, shape = true;
    for (const b of host.querySelectorAll('.rk-btn')) {
      b.focus({ focusVisible: true });
      const s = getComputedStyle(b);
      if (!b.matches(':focus-visible') || s.outlineStyle !== 'solid' || s.outlineWidth !== '2px' || s.outlineOffset !== '2px') shape = false;
      let g = b.parentElement; while (getComputedStyle(g).backgroundColor === 'rgba(0, 0, 0, 0)' && g.parentElement) g = g.parentElement;
      const r = ratio(s.outlineColor, getComputedStyle(g).backgroundColor);
      if (r < low.r) low = { r, what: `${b.className} on ${g.className || g.getAttribute('style')}` };
    }
    host.remove();
    return { low, shape };
  });
  const looks = [['light', {}], ['dark', {}], ['light', { contrast: 'more' }], ['dark', { contrast: 'more' }], ['dark', { ground: 'black' }], ['light', { accent: 'teal' }]];
  for (const [scheme, prefs] of looks) {
    const q = await open({ colorScheme: scheme });
    await q.evaluate((ps) => Object.entries(ps).forEach(([k, v]) => Rekta.prefs.set(k, v, { remember: false })), prefs); await q.waitForTimeout(400);
    const r = await ringsOn(q);
    ok(r.shape && r.low.r >= 3, `${scheme} ${JSON.stringify(prefs)}: a focused button shows the 2px ring 2px outside its target, at 3:1 or more on every ground`, `${r.shape} ${r.low.what} ${r.low.r.toFixed(2)}:1`);
    await q.close();
  }
  await p.close();

  // A coarse pointer: 44px whatever the density, a compact one chosen too.
  const m = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const tall = await m.evaluate((fix) => {
    document.documentElement.dataset.density = 'compact';
    const host = document.createElement('div'); host.className = 'rk'; host.innerHTML = `${fix}<button class="rk-btn rk-btn--icon rk-btn--quiet" type="button" aria-label="more">…</button>`; document.querySelector('#forms').append(host);
    const out = { coarse: matchMedia('(pointer: coarse)').matches, control: (() => { const e = document.createElement('div'); e.style.height = 'var(--rk-control-height)'; document.body.append(e); const h = e.getBoundingClientRect().height; e.remove(); return h; })(), heights: [...host.querySelectorAll('.rk-btn')].map((b) => Math.round(b.getBoundingClientRect().height)) };
    host.remove(); delete document.documentElement.dataset.density;
    return out;
  }, FIX);
  ok(tall.coarse && tall.control === 32 && tall.heights.every((h) => h >= 44), 'a coarse pointer: every button stays 44px high under the compact density', JSON.stringify(tall));
  await m.close();
});

// When the focus ring shows (accessibility.md): it comes with the key that moves the focus and goes with the next press,
// whatever draws it; a field that takes text always shows it; it never marks the chosen entry.
block('focus-ring', 6, async () => {
  const p = await open();
  await p.evaluate(() => {
    const host = document.createElement('div'); host.className = 'rk'; host.id = 'hr'; host.style.cssText = 'position:fixed;left:0;top:0;width:420px;padding:16px;display:grid;gap:8px;z-index:99;background:var(--rk-bg)';
    host.innerHTML = '<button class="rk-btn" type="button" id="hr-btn">go</button><select class="rk-input" id="hr-select"><option>one<option>two</select>'
      + '<label class="rk-toggle" id="hr-toggle"><span class="rk-toggle-label">a</span><input type="checkbox"><span class="rk-toggle-track"></span></label>'
      + '<label class="rk-toggle rk-toggle--row" id="hr-row"><span class="rk-toggle-label">dark</span><input type="checkbox"><span class="rk-toggle-track"></span></label>'
      + '<div class="rk-segments" role="radiogroup"><label id="hr-seg"><input type="radio" name="hr" checked>a</label><label><input type="radio" name="hr">b</label></div>'
      + '<ul class="rk-tree" role="tree"><li role="treeitem" tabindex="0" id="hr-tree"><div class="rk-tree-row">leaf</div></li></ul>'
      + '<input class="rk-input" id="hr-text" value="words"><p id="hr-ground">ground</p><button class="rk-btn" type="button" id="hr-open">open</button><input class="rk-range" type="range" id="hr-range">'
      + '<dialog class="rk-sheet" id="hr-dlg"><form method="dialog"><button class="rk-btn" id="hr-first">first</button></form></dialog>';
    document.body.append(host);
    document.getElementById('hr-open').onclick = () => document.getElementById('hr-dlg').showModal();
    // every box in sight that draws the ring, by the id of the control it belongs to
    window.hrRings = () => [...new Set([...document.querySelectorAll('body *')].filter((e) => {
      const cs = getComputedStyle(e); return e.getClientRects().length && cs.outlineStyle === 'solid' && parseFloat(cs.outlineWidth) >= 2 && !/, 0\)$|transparent/.test(cs.outlineColor);
    }).map((e) => (e.closest('[id]') || e).id))];
  });
  const rings = () => p.evaluate(() => window.hrRings().join());
  const ids = ['hr-btn', 'hr-select', 'hr-toggle', 'hr-row', 'hr-seg', 'hr-tree', 'hr-text', 'hr-open'], keys = [], pressed = []; let rowRing;
  await p.click('#hr-ground'); await p.evaluate(() => { const s = document.createElement('button'); s.id = 'hr-start'; document.getElementById('hr').prepend(s); s.focus(); });
  for (const id of ids) {
    await p.keyboard.press('Tab'); await until(p, async () => !(await p.$('.rk-ring')));
    keys.push(await rings());
    if (id === 'hr-row') rowRing = await p.evaluate(() => ['#hr-row', '#hr-row .rk-toggle-track'].map((s) => getComputedStyle(document.querySelector(s)).outlineStyle).join());
    await p.click(`#${id}`); if (id === 'hr-open') await p.keyboard.press('Escape'); if (id === 'hr-select') await p.keyboard.press('Escape');
    if (id === 'hr-open') break;
    pressed.push(await rings());
  }
  ok(keys.join() === ids.join(), 'a key that moves the focus brings the ring, on every kind of control', JSON.stringify(keys));
  ok(rowRing === 'solid,none', 'a row with a switch wears the ring as one control, its track none of its own', rowRing);
  ok(pressed.join('|') === ids.slice(0, -1).map((x) => (x === 'hr-text' ? x : '')).join('|'), 'a press takes the ring away, also from the control that wears it; a text field keeps it', JSON.stringify(pressed));
  await p.click('#hr-text'); const typed = await rings();
  await p.click('#hr-btn'); await p.keyboard.press('Shift'); const shift = await rings();
  await p.click('#hr-open'); const opened = await rings(); await p.keyboard.press('Escape'); await until(p, () => p.evaluate(() => !document.getElementById('hr-dlg').open));
  await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Enter'); const byKey = await rings();
  await p.keyboard.press('Escape'); await until(p, () => p.evaluate(() => !document.getElementById('hr-dlg').open));
  ok(typed === 'hr-text' && shift === '' && opened === '' && byKey === 'hr-first', 'a clicked text field shows the ring, a bare Shift brings none, and a sheet shows it on its first control only when a key opened it', JSON.stringify({ typed, shift, opened, byKey }));
  // A slider's ring lies around its thumb, which no style reads out: its picture does.
  const range = async () => (await p.locator('#hr-range').screenshot()).toString('base64');
  await p.focus('#hr-open'); await p.keyboard.press('Tab'); const thumbKey = await range(); await p.click('#hr-range'); const thumbPress = await range(); await p.click('#hr-ground'); const thumbRest = await range();
  ok(thumbKey !== thumbRest && thumbPress === thumbRest, 'a slider: a key brings the ring around its thumb, a press takes it away');
  await p.evaluate(() => document.getElementById('hr').remove());
  // A list that keeps the focus: the entry Enter would take is tinted; the ring comes to it with an arrow key only.
  await p.evaluate(() => document.querySelector('#find-token').scrollIntoView({ block: 'center', behavior: 'instant' }));
  const entry = (q) => p.evaluate((s) => { const o = document.querySelector(s), cs = getComputedStyle(o); return { ring: cs.outlineStyle === 'solid', tint: cs.backgroundColor !== 'rgba(0, 0, 0, 0)' }; }, q);
  await p.click('#find-token'); await p.keyboard.type('bg'); const first = '.rk-combo-list [role=option][aria-selected=true]';
  await until(p, async () => !!(await p.$(first))); await p.waitForTimeout(400); const byHand = await entry(first), fieldToo = await rings();
  await p.keyboard.press('ArrowDown'); const led = await entry(first); await p.keyboard.press('Escape');
  ok(!byHand.ring && byHand.tint && fieldToo === 'find-token' && led.ring, 'a combobox: the active entry is tinted, the field wears the ring, and an arrow key brings it to the entry', JSON.stringify({ byHand, fieldToo, led }));
  await p.click('#log .rk-virtual-row'); const row = () => p.evaluate(() => { const r = document.querySelector('#log .rk-virtual-row[data-rk-active]'); return !!r && getComputedStyle(r).outlineStyle === 'solid'; });
  const clicked = await row(); await p.keyboard.press('ArrowDown'); const moved = await row();
  ok(!clicked && moved, 'a long list: a clicked row wears no ring, a key brings it to the active one', JSON.stringify({ clicked, moved }));
  await p.close();
});

// The ring's hand where the page does not hear the key: focus that comes back out of a frame shows its ring, start() on a
// part of the page never leaves the rest without one, and forced colours, which drop the tint, keep it on the active entry.
block('focus-ring-back', 12, async () => {
  const p = await open(), ringOn = (sel) => p.evaluate((s) => { const e = document.querySelector(s), cs = getComputedStyle(e); return cs.outlineStyle === 'solid' && parseFloat(cs.outlineWidth) >= 2; }, sel);
  await p.evaluate(() => {
    const host = document.createElement('div'); host.className = 'rk'; host.id = 'fr'; host.style.cssText = 'position:fixed;left:0;top:0;width:220px;z-index:99;background:var(--rk-bg)';
    host.innerHTML = '<button class="rk-btn" type="button" id="fr-a">a</button><iframe id="fr-in" srcdoc="<button id=i>in</button>" style="height:50px"></iframe><button class="rk-btn" type="button" id="fr-b">b</button>'
      + '<label class="rk-toggle rk-toggle--row" id="fr-row"><span class="rk-toggle-label">Donaudampfschifffahrtsgesellschaftskapitänsmütze</span><input type="checkbox"><span class="rk-toggle-track"></span><span class="rk-toggle-word" data-on="on" data-off="off"></span></label>';
    document.body.append(host);
  });
  await p.click('#fr-a'); await p.frameLocator('#fr-in').locator('#i').click(); await p.keyboard.press('Tab');
  ok(await until(p, () => ringOn('#fr-b')), 'Tab out of a frame shows the ring, though the last press in the page was a click');
  await p.click('#fr-b'); ok(!(await ringOn('#fr-b')), 'a press after a frame had the focus still takes the ring away');
  await p.click('#fr-a'); await p.frameLocator('#fr-in').locator('#i').click(); await p.keyboard.press('Shift+Tab');
  ok(await until(p, () => ringOn('#fr-a')), 'Shift+Tab out of a frame shows the ring, also on the control pressed before');
  await p.click('#fr-b'); await p.frameLocator('#fr-in').locator('#i').click(); await p.click('#fr-b');
  ok(!(await ringOn('#fr-b')), 'a click back out of a frame brings no ring');
  // The window goes and comes back, told as the browser tells it: the control that had the focus gets it again, before any press.
  const back = await p.evaluate(async () => {
    const root = document.documentElement, b = document.querySelector('#fr-b'), told = (el) => { el.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); return root.hasAttribute('data-rk-pointer'); };
    const leave = async () => { window.dispatchEvent(new Event('blur')); await new Promise((r) => setTimeout(r)); await new Promise((r) => setTimeout(r)); };
    b.focus(); await leave(); const same = told(b), later = told(document.querySelector('#fr-a')); await leave(); return { same, later, other: told(document.querySelector('#fr-a')) };
  });
  ok(back.same && back.later && !back.other, 'the window giving the focus back to what had it brings no ring; focus that comes elsewhere does', JSON.stringify(back));
  ok(await p.evaluate(() => { const r = document.querySelector('#fr-row'); return r.scrollWidth <= r.clientWidth; }), 'a row with a switch breaks a long name instead of pushing the switch out');
  await p.close();
  // The active entry after a press and typing: the ring joins the tint under more contrast, asked by the system or set, and under forced colours.
  const first = '.rk-combo-list [role=option][aria-selected=true]', found = '.rk-palette [role=option][aria-selected=true]', row = '#log .rk-virtual-row[data-rk-active]';
  for (const [name, opts, set, want] of [['forced colours', { forcedColors: 'active' }, '', true], ['more contrast from the system', { contrast: 'more' }, '', true], ['more contrast set', {}, 'more', true], ['normal contrast', {}, '', false], ['normal contrast set against the system', { contrast: 'more' }, 'normal', false]]) {
    const q = await open(opts), solid = (sel) => q.evaluate((s) => getComputedStyle(document.querySelector(s)).outlineStyle === 'solid', sel);
    if (set) await q.evaluate((v) => Rekta.prefs.set('contrast', v), set);
    await q.click('#find-token'); await q.keyboard.type('bg'); await until(q, async () => !!(await q.$(first))); const combo = await solid(first);
    await q.keyboard.press('Escape'); await q.click('#log .rk-virtual-row'); await until(q, async () => !!(await q.$(row))); const list = await solid(row);
    await q.click('#ab-goto'); await q.keyboard.type('tok'); await until(q, async () => !!(await q.$(found))); const palette = await solid(found);
    ok(combo === want && list === want && palette === want, `${name}: after a press and typing, the active entry of a combobox, a long list and the palette ${want ? 'wears the ring' : 'is tinted, without a ring'}`, JSON.stringify({ combo, list, palette }));
    await q.close();
  }
  const ctx = await browser.newContext(), s = await outlast(await ctx.newPage()); await s.goto(base + 'none');
  await s.setContent(`<link rel="stylesheet" href="${site}rekta.tokens.css"><link rel="stylesheet" href="${site}rekta.css"><body class="rk"><div id="part"><button class="rk-btn" id="x">x</button></div><button class="rk-btn" id="y">y</button><button class="rk-btn" id="z">z</button>`);
  await s.addScriptTag({ url: `${site}rekta.global.js` }); await s.evaluate(() => { window.started = Rekta.start({ root: document.querySelector('#part'), restore: false }); });
  await s.click('#x'); await s.click('#y'); await s.keyboard.press('Tab');
  ok(await s.evaluate(() => document.activeElement.id === 'z' && getComputedStyle(document.activeElement).outlineStyle === 'solid'), 'start() on a part of the page: Tab outside it shows the ring after a press inside it');
  const mark = () => s.evaluate(() => document.documentElement.hasAttribute('data-rk-pointer'));
  await s.click('#y'); const running = await mark(); await s.evaluate(() => window.started.destroy()); const stopped = await mark(); await s.click('#y');
  ok(running && !stopped && !(await mark()), 'stopped, it takes its mark off the page and hears no further press');
  await ctx.close();
});

// A wide pivot whose row scrolls downwards too: Tab glides it down and the wheel stops that glide. A sideways scroll by hand
// still chooses the facet it leads to.
block('wide-pivot-scroll', 1, async () => {
  const c = await browser.newContext({ viewport: { width: 1900, height: 800 } }), s = await outlast(await c.newPage()), five = [0, 1, 2, 3, 4];
  s.on('pageerror', (e) => errors.push(`a pivot's stopped glide: ${e.message}`));
  await s.goto(base + 'none');
  await s.setContent(`<link rel="stylesheet" href="${site}rekta.tokens.css"><link rel="stylesheet" href="${site}rekta.css"><style>#row { height: 400px; overflow-y: auto } #row > [role=tabpanel] { overflow: visible; height: auto }</style><body class="rk"><div style="width:1800px"><div class="rk-pivot" role="tablist" aria-label="facets">${five.map((i) => `<button role="tab" id="t${i}" aria-controls="p${i}" aria-selected="${!i}">t${i}</button>`).join('')}</div><div id="row">${five.map((i) => `<div role="tabpanel" id="p${i}" aria-labelledby="t${i}"><button class="rk-btn" type="button" id="a${i}">a</button><div style="height:900px;width:560px"></div><button class="rk-btn" type="button">b</button></div>`).join('')}</div></div>`);
  await s.addScriptTag({ url: `${site}rekta.global.js` });
  await s.evaluate(() => { document.documentElement.style.setProperty('--rk-duration-small', '20000ms'); Rekta.start({ restore: false }); window.told = []; window.pv = Rekta.pivot(document.querySelector('.rk-pivot'), { onSelect: (i) => window.told.push(i) }); });      /* so slow that the glide is still on its way when the wheel comes */
  const top = () => s.evaluate(() => document.querySelector('#row').scrollTop), row = await (await s.$('#row')).boundingBox();
  await s.mouse.move(row.x + 300, row.y + 200); await s.focus('#a0'); await s.keyboard.press('Tab');
  const glides = await until(s, async () => (await top()) > 2, 15000);
  await s.mouse.wheel(0, 1);
  let was = -1; const stands = await until(s, async () => { const now = await top(), same = now === was; was = now; return same; }, 15000);
  for (let i = 0; i < 20; i += 1) { await s.mouse.wheel(80, 0); await s.waitForTimeout(20); }
  const chosen = await until(s, () => s.evaluate(() => window.pv.wide && window.told.length > 0 && document.querySelector('[aria-selected=true]').id === `t${window.told.at(-1)}`), 15000);
  ok(glides && stands && was < 500 && chosen, 'a wide pivot whose downward glide the wheel has stopped still follows a sideways scroll', JSON.stringify({ glides, stands, was, told: await s.evaluate(() => window.told) }));
  await c.close();
});

// A page of its own with nothing but this markup, the stylesheets and rekta.js, not started.
async function bare(html, opts = {}) {
  const p = await outlast(await (await browser.newContext({ viewport: { width: 1280, height: 800 }, ...opts })).newPage());
  p.on('pageerror', (e) => errors.push(`${running}: ${e.message}`));
  p.close = () => p.context().close();
  await p.goto(`${base}none`);
  await p.setContent(`<!doctype html><link rel="stylesheet" href="${site}rekta.tokens.css"><link rel="stylesheet" href="${site}rekta.fonts.css"><link rel="stylesheet" href="${site}rekta.css"><style>body { margin: 0 }</style><body class="rk">${html}`);
  await p.addScriptTag({ url: `${site}rekta.global.js` });
  return p;
}

// A panorama that goes takes the room of its section strip with it: what sticks below that strip has it back.
block('strip-room-goes', 2, async () => {
  const place = (n) => `<main class="rk-place" id="place-${n}"><nav class="rk-pivot" id="nav-${n}"><a href="#${n}0">one</a><a href="#${n}1">two</a></nav><div class="rk-panorama" id="pan-${n}" aria-label="sections"><section class="rk-sec" id="${n}0">${'<p>line</p>'.repeat(60)}</section><section class="rk-sec" id="${n}1">two</section></div></main>`;
  const p = await bare(`<style>:root { --rk-topedge-h: 59px }</style>${place('a')}<main class="rk-place" id="table"><table class="rk-table" data-rk-rolls="page"><thead><tr><th>name</th></tr></thead><tbody>${'<tr><td>a row</td></tr>'.repeat(90)}</tbody></table></main>`, { viewport: { width: 390, height: 844 } });
  const room = () => p.evaluate(() => document.documentElement.style.getPropertyValue('--rk-pivot-h'));
  await p.evaluate(() => { window.show = (n) => Rekta.panorama(document.getElementById(`pan-${n}`), { pivot: document.getElementById(`nav-${n}`) }); window.a = window.show('a'); }); await p.waitForTimeout(200);
  const had = await room();
  await p.evaluate((next) => { document.getElementById('place-a').insertAdjacentHTML('afterend', next); window.b = window.show('b'); }, place('b')); await p.waitForTimeout(200);
  await p.evaluate(() => { window.a.destroy(); document.getElementById('place-a').remove(); }); const next = await room();
  ok(parseFloat(had) > 0 && parseFloat(next) > 0, 'a panorama that goes leaves the room of the next place alone', JSON.stringify({ had, next }));
  await p.evaluate(() => { window.b.destroy(); document.getElementById('place-b').remove(); }); await p.setViewportSize({ width: 1180, height: 820 }); await p.evaluate(() => scrollTo({ top: 900, behavior: 'instant' })); await p.waitForTimeout(200);
  const top = await p.evaluate(() => Math.round(document.querySelector('th').getBoundingClientRect().top)), left = await room();
  ok(left === '' && top === 59, 'the last one takes it away, and a table head sticks right below the top edge', JSON.stringify({ left, top }));
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(([a, b]) => { document.getElementById('table').insertAdjacentHTML('beforebegin', a + b); document.getElementById('nav-b').style.paddingBottom = '40px'; window.a = window.show('a'); window.b = window.show('b'); }, [place('a'), place('b')]); await p.waitForTimeout(200);
  const both = await room(), tall = await p.evaluate(() => ['nav-a', 'nav-b'].map((id) => `${document.getElementById(id).offsetHeight}px`));
  await p.evaluate(() => window[document.documentElement.style.getPropertyValue('--rk-pivot-h') === `${document.getElementById('nav-b').offsetHeight}px` ? 'b' : 'a'].destroy()); const one = await room();
  await p.evaluate(() => { window.a.destroy(); window.b.destroy(); }); const no = await room();
  ok(tall[0] !== tall[1] && tall.includes(both) && one === tall.find((h) => h !== both) && no === '', 'of two strips that stick at once, the one that stays keeps its room when the other goes', JSON.stringify({ tall, both, one, no }));
  await p.close();
});

// A part destroyed before the fonts are in measures nothing afterwards: it may be out of the page by then.
block('destroyed-before-fonts', 2, async () => {
  const titles = (tag, n) => Array.from({ length: n }, (_, i) => (tag === 'a' ? `<a href="#s${i}">title ${i}</a>` : `<button role="tab" aria-controls="p${i}" aria-selected="${!i}">title ${i}</button>`)).join('');
  const p = await bare(`<div class="rk-appbar" id="bar"><nav class="rk-ab-places"><a class="rk-ab" href="#">here</a></nav><button class="rk-ab rk-ab-more" type="button" hidden>more</button></div>
    <main class="rk-place"><nav class="rk-pivot" id="nav">${titles('a', 2)}</nav><div class="rk-panorama" id="pan" aria-label="sections"><section class="rk-sec" id="s0">one</section><section class="rk-sec" id="s1">two</section></div></main>
    <nav class="rk-pivot" id="strip">${titles('a', 2)}</nav>
    <div style="width:1280px"><div class="rk-pivot" role="tablist" id="tabs" aria-label="facets">${titles('button', 2)}</div><div id="row"><div role="tabpanel" id="p0">a</div><div role="tabpanel" id="p1">b</div></div></div>`);
  const seen = await p.evaluate(async () => {
    const $ = (id) => document.getElementById(id), later = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r))));
    const bar = Rekta.appbar($('bar')); bar.destroy(); $('bar').remove();
    Rekta.panorama($('pan'), { pivot: $('nav') }).destroy();
    Rekta.strip($('strip')).destroy(); $('strip').removeAttribute('data-rk-measured');
    Rekta.pivot($('tabs')).destroy(); $('tabs').removeAttribute('data-rk-measured');
    for (const el of [$('nav'), $('pan')]) el.removeAttribute('data-rk-fit');
    await document.fonts.ready; await later();
    return { places: document.documentElement.hasAttribute('data-rk-places'), pan: $('pan').hasAttribute('data-rk-fit') || $('nav').hasAttribute('data-rk-fit'), strip: $('strip').hasAttribute('data-rk-measured'), pivot: $('tabs').hasAttribute('data-rk-measured') };
  });
  ok(!seen.places, 'an app bar destroyed and taken away before the fonts are in leaves the top strip of the places alone', JSON.stringify(seen));
  ok(!seen.pan && !seen.strip && !seen.pivot, 'nor does a destroyed panorama, strip or pivot measure again', JSON.stringify(seen));
  await p.close();
});

// A facet of another height moves the titles as one of the same height does (motion.md): only a new width, face or word
// measures them again, and that applies at once.
block('titles-keep-moving', 5, async () => {
  const facets = (id, heights) => `<div class="rk-pivot" role="tablist" id="${id}" aria-label="${id}">${heights.map((h, i) => `<button role="tab" aria-controls="${id}-${i}" aria-selected="${!i}">title ${i}</button>`).join('')}</div><div>${heights.map((h, i) => `<div role="tabpanel" id="${id}-${i}" style="height:${h}px" ${i ? 'hidden' : ''}>facet</div>`).join('')}</div>`;
  const p = await bare(`<main class="rk-place" id="place">${facets('same', [80, 80])}${facets('other', [80, 400, 20])}</main>`);
  const grown = await p.evaluate(async () => {
    document.documentElement.style.setProperty('--rk-duration-small', '20000ms');
    await document.fonts.ready;
    const frames = async (n) => { for (let i = 0; i < n; i += 1) await new Promise((r) => requestAnimationFrame(r)); };
    const scale = (el) => new DOMMatrix(getComputedStyle(el).transform).a, out = {};
    const pivots = Object.fromEntries(['same', 'other'].map((id) => [id, Rekta.pivot(document.getElementById(id))]));
    await frames(4);
    for (const [id, i] of [['same', 1], ['other', 1], ['other', 2], ['other', 0]]) {
      pivots[id].select(i); await frames(6);
      const t = document.getElementById(id).children[i];
      out[`${id} ${i}`] = { scale: scale(t), moving: t.getAnimations().some((a) => a.transitionProperty === 'transform') };
      for (const title of t.parentElement.children) title.getAnimations().forEach((a) => a.finish());
      await frames(1);
    }
    return out;
  });
  ok(Object.values(grown).every((g) => g.moving && g.scale < 0.99), 'every facet change moves the titles, whatever the heights', JSON.stringify(grown));
  const again = await p.evaluate(async () => {
    const strip = document.getElementById('other'), t = strip.children[1], frames = async (n) => { for (let i = 0; i < n; i += 1) await new Promise((r) => requestAnimationFrame(r)); };
    const fits = () => Math.abs(parseFloat(t.style.getPropertyValue('--_rk-w')) - t.offsetWidth) < 1 && !t.getAnimations().some((a) => a.transitionProperty === 'margin-inline-end' || a.transitionProperty === 'margin-right'), was = t.offsetWidth, out = {};
    t.textContent = 'title 1 with more words'; await frames(4); out.words = t.offsetWidth > was + 20 && fits();
    const wide = t.offsetWidth; strip.style.setProperty('--_rk-active', '20px'); await frames(4); out.size = t.offsetWidth < wide - 20 && fits();
    return out;
  });
  ok(again.words && again.size, 'other words and another size are measured again, at once', JSON.stringify(again));
  const base = await p.evaluate(async () => {
    const strip = document.getElementById('other'), read = () => parseFloat(strip.style.getPropertyValue('--_rk-base')), was = read(), wide = strip.children[1].style.getPropertyValue('--_rk-w');
    document.head.insertAdjacentHTML('beforeend', '<style>#other > button { line-height: 3 }</style>'); for (let i = 0; i < 4; i += 1) await new Promise((r) => requestAnimationFrame(r));
    return { was, is: read(), sameWidth: wide === strip.children[1].style.getPropertyValue('--_rk-w') };
  });
  ok(base.sameWidth && base.is > base.was + 5, 'a taller line moves the baseline the titles stand on, though no width changes', JSON.stringify(base));
  await p.close();
  const s = await bare('<main class="rk-place"><div class="rk-side"><div class="rk-pivot rk-pivot--side" role="tablist" id="side" aria-label="side"><button role="tab" aria-controls="f0" aria-selected="true">title 0</button><button role="tab" aria-controls="f1" aria-selected="false">title 1</button></div><div><div role="tabpanel" id="f0">facet</div><div role="tabpanel" id="f1" hidden>facet</div></div></div></main>');
  await s.evaluate(() => { document.documentElement.style.setProperty('--rk-duration-small', '20000ms'); Rekta.pivot(document.getElementById('side')); }); await s.waitForTimeout(200);
  await s.setViewportSize({ width: 1280, height: 400 }); await s.waitForTimeout(200);     // the titles measure the same there
  const row = await s.evaluate(() => { const strip = document.getElementById('side'), t = strip.children[1]; return { way: getComputedStyle(strip).flexDirection, scale: new DOMMatrix(getComputedStyle(t).transform).a, moving: t.getAnimations().map((a) => a.transitionProperty) }; });
  ok(row.way === 'row' && row.scale < 0.99 && !row.moving.includes('transform'), 'titles down the side that become a row have their sizes at once', JSON.stringify(row));
  await s.close();
});

// A place that holds a split comes as every place does: the split, wide at last, settles its panes before the change and
// ends only a change of its own (motion.md, "Go").
block('place-with-split', 3, async () => {
  const p = await bare(`<main class="rk-place" id="from"><h1 class="rk-title">from</h1></main><main class="rk-place" id="to" hidden><h1 class="rk-title">to</h1><div class="rk-split" id="split"><section class="rk-split-list"><p id="in-list">list</p></section><div class="rk-split-handle"></div><section class="rk-split-detail"><p id="in-detail">detail</p></section></div></main>`);
  const seen = await p.evaluate(async () => {
    document.documentElement.style.setProperty('--rk-duration-whole', '20000ms');
    const $ = (id) => document.getElementById(id), frames = async (n) => { for (let i = 0; i < n; i += 1) await new Promise((r) => requestAnimationFrame(r)); };
    const coming = () => ['in-list', 'in-detail'].map((id) => $(id).dataset.rkTurn === 'rise' && $(id).getAnimations().some((a) => a.playState === 'running')), out = {};
    window.split = Rekta.split($('split'));
    await frames(3); await Rekta.turn.leave($('from')); Rekta.turn.enter($('to')); await frames(6);
    out.first = { running: Rekta.turn.running, coming: coming() };
    Rekta.turn.finish(); $('to').hidden = true; await frames(3); Rekta.turn.enter($('to'), { back: true }); await frames(6);
    out.again = { running: Rekta.turn.running, coming: coming() };
    Rekta.turn.finish(); return out;
  });
  ok([seen.first, seen.again].every((s) => s.running && s.coming.every(Boolean)), 'a place with a wide split comes in waves, both panes with it, the first time and again', JSON.stringify(seen));
  // A window that narrows or widens, and a pane picked at once, change the split's panes only: the place goes on coming.
  const during = [], change = () => p.evaluate(async () => { Rekta.turn.finish(); const to = document.getElementById('to'); to.hidden = true; await new Promise((r) => requestAnimationFrame(r)); Rekta.turn.enter(to); });
  const goesOn = () => p.evaluate(async () => { for (let i = 0; i < 6; i += 1) await new Promise((r) => requestAnimationFrame(r)); return `${window.split.sideways} ${Rekta.turn.running} ${!!document.querySelector('#to [data-rk-turn="rise"]')}`; });
  await change(); await p.setViewportSize({ width: 600, height: 800 }); during.push(await goesOn());
  await change(); await p.evaluate(() => { window.split.show('detail', { animate: false }); }); during.push(await goesOn());
  await change(); await p.setViewportSize({ width: 1280, height: 800 }); during.push(await goesOn());
  ok(during.join() === 'false true true,false true true,true true true', 'nor does a split that changes its class, or shows its other pane at once, end the change of its place', during.join());
  await p.setViewportSize({ width: 600, height: 800 }); await p.evaluate(() => { Rekta.turn.finish(); window.split.show('list', { animate: false }); });
  const compact = await p.evaluate(async () => {
    const [list, detail] = [...document.querySelectorAll('.rk-split-list, .rk-split-detail')], frames = async (n) => { for (let i = 0; i < n; i += 1) await new Promise((r) => requestAnimationFrame(r)); };
    await frames(3); const one = !list.hidden && detail.hidden;
    document.documentElement.style.setProperty('--rk-duration-quick', '20000ms'); window.split.show('detail'); await frames(3);
    return { one, running: Rekta.turn.running };
  });
  await p.setViewportSize({ width: 1280, height: 800 });
  const widened = await p.evaluate(async () => { for (let i = 0; i < 6; i += 1) await new Promise((r) => requestAnimationFrame(r)); const [list, detail] = [...document.querySelectorAll('.rk-split-list, .rk-split-detail')]; return { list: list.hidden, detail: detail.hidden, leaving: !!document.querySelector('[data-rk-turn="leave"]') }; });
  ok(compact.one && compact.running && !widened.list && !widened.detail && !widened.leaving, 'a window that widens still ends the change between the split\'s own panes', JSON.stringify({ ...compact, ...widened }));
  await p.close();
});

// The system's bar around an installed app has the colour of the ground that shows, whoever chose it (shell.md).
block('theme-colour', 3, async () => {
  const p = await bare('<p>page</p>');
  await p.evaluate(() => { document.head.insertAdjacentHTML('beforeend', '<meta name="theme-color" content="#111111" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#222222" media="(prefers-color-scheme: dark)">'); document.documentElement.dataset.motion = 'off'; window.started = Rekta.start({ restore: false }); });
  const now = async () => { await p.waitForTimeout(100); return p.evaluate(() => { const metas = [...new Set([...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content))].join(), bg = getComputedStyle(document.documentElement).getPropertyValue('--rk-bg').trim(); return { metas, bg, same: metas === bg }; }); };
  const seen = { start: await now() }, set = async (name, value) => { await p.evaluate(([n, v]) => Rekta.prefs.set(n, v), [name, value]); seen[`${name} ${value}`] = await now(); };
  await set('theme', 'dark'); await set('ground', 'black'); await set('ground', 'normal'); await set('theme', 'dusk'); await set('contrast', 'more'); await set('theme', 'system'); await set('contrast', 'system');
  await p.emulateMedia({ colorScheme: 'dark' }); seen['system dark'] = await now();
  ok(Object.values(seen).every((s) => s.same) && new Set(Object.values(seen).map((s) => s.bg)).size >= 4, 'theme-color follows the ground through theme, black ground, contrast and the system', JSON.stringify(seen));
  await p.emulateMedia({ colorScheme: 'light' }); await set('theme', 'light'); const calm = await now();
  await p.evaluate(() => { document.head.insertAdjacentHTML('beforeend', '<style>:root[data-contrast="more"] { --rk-bg: #ffffff }</style>'); document.documentElement.dataset.contrast = 'more'; }); const more = await now();
  ok(calm.same && more.same && more.bg !== calm.bg, 'and through contrast alone, where a product has a ground of its own for it', JSON.stringify({ calm, more })); await set('contrast', 'system'); await set('theme', 'system');
  await p.evaluate(() => window.started.destroy()); await p.emulateMedia({ colorScheme: 'dark' }); const after = await now();
  ok(!after.same, 'stopped, it follows no more', JSON.stringify(after));
  await p.close();
});

// A control of the app bar that opens a popover of the page's own holds its tint while that is open (navigation.md, "A
// control whose surface is open").
block('app-bar-popover', 2, async () => {
  const p = await bare('<div class="rk-appbar" id="bar"><button class="rk-ab" id="one" popovertarget="pop">one</button><button class="rk-ab" id="plain">plain</button><button class="rk-ab rk-ab-more" hidden>more</button></div><div id="pop" popover>surface</div><div id="other" popover>other</div>');
  await p.evaluate(() => { document.documentElement.dataset.motion = 'off'; window.bar = Rekta.appbar(document.getElementById('bar')); });
  const see = async () => { await p.mouse.move(5, 5); await p.waitForTimeout(100); return p.evaluate(() => [...document.querySelectorAll('#one, #two, #plain')].map((c) => `${c.id} ${c.getAttribute('aria-expanded')} ${getComputedStyle(c).backgroundColor !== getComputedStyle(document.getElementById('plain')).backgroundColor}`).join()); };
  const shut = await see(); await p.click('#one'); const open = await see(); await p.keyboard.press('Escape'); const closed = await see();
  ok(shut === 'one false false,plain null false' && open === 'one true true,plain null false' && closed === shut, 'a control with popovertarget is expanded, and tinted, while its popover is open', [shut, open, closed].join(' / '));
  await p.evaluate(() => { const b = document.createElement('button'); b.className = 'rk-ab'; b.id = 'two'; b.textContent = 'two'; b.setAttribute('popovertarget', 'other'); document.getElementById('one').after(b); });
  await p.waitForTimeout(100); await p.click('#two'); const late = await see();
  ok(late === 'one false false,two true true,plain null false', 'one that comes later too, and each only for its own', late);
  await p.evaluate(() => { document.getElementById('other').hidePopover(); window.bar.destroy(); }); await p.click('#one'); const gone = await see();
  ok(gone.startsWith('one null') && gone.includes('two null'), 'a destroyed bar writes nothing more and takes back what it wrote', gone);
  await p.close();
});

// After a deletion that was asked about, the focus goes on from the entry that went (forms.md, "Dialog levels").
block('focus-after-deletion', 3, async () => {
  const p = await bare('<button class="rk-btn" id="before">before</button><ul class="rk-rows" id="list">' + ['a', 'b', 'c'].map((n) => `<li id="${n}"><span>${n}</span><button class="rk-btn" id="del-${n}">delete</button></li>`).join('') + '</ul>');
  await p.evaluate(() => {
    const list = document.getElementById('list');
    list.addEventListener('click', async (e) => { const row = e.target.closest('li'); if (row && await Rekta.confirm({ title: 'Delete it?', ok: 'delete', cancel: 'keep', safe: 'cancel' })) { Rekta.focusAfterRemoval(list, row, () => row.remove()); window.went = row.id; } });
  });
  const remove = async (n) => { await p.focus(`#del-${n}`); await p.keyboard.press('Enter'); await until(p, () => p.evaluate(() => !!document.querySelector('dialog[open]'))); await p.waitForTimeout(500); await p.click('dialog[open] button[value="ok"]'); await until(p, () => p.evaluate((id) => window.went === id, n)); return focused(p); };
  const seen = [await remove('b'), await remove('c'), await remove('a')];
  ok(seen.join() === 'del-c,del-a,before', 'to the next entry, at the end to the one before, after the last to the control before the list', seen.join());
  await p.close();
});

// Work with progress (sound.md): its toast comes without a sound, its end too, and only its failure sounds, as a refusal.
// Every tone and every toast's words are noted in the page as they come, so the machine's speed does not matter.
block('work-with-progress', 4, async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } }), s = await outlast(await c.newPage()), { base: tone, partials, figures } = JSON.parse(readFileSync(join(root, 'tokens/rekta.sound.json'), 'utf8')).sound;
  s.on('pageerror', (e) => errors.push(`work with progress: ${e.message}`));
  await s.addInitScript(() => {
    window.heard = []; window.said = []; window.alerts = []; window.verbs = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (at) { window.heard.push(Math.round(this.frequency.value)); return start.call(this, at); };
    new MutationObserver(() => { const t = document.querySelector('#toasts .rk-toast:not([data-rk-phase])'), word = t?.querySelector('.rk-toast-msg')?.textContent; if (word && !window.said.includes(word)) { window.said.push(word); window.alerts.push(`${t.getAttribute('role')}|${t.dataset.status}|${word}`); } window.verbs += document.querySelectorAll('#toasts .rk-toast-act').length; }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  await s.goto(base); const refusal = figures.refusal.notes.flatMap(([, note]) => partials.map(([multiple]) => Math.round(tone * note * multiple)));
  // A figure pressed last sounds after everything the copy may have played: what is heard before it is all there was.
  const copy = async (end, words) => {
    await s.evaluate(() => { window.heard = []; }); await s.click(`[data-copy="${end}"]`);
    await s.waitForFunction((w) => window.said.includes(w), words, { timeout: 15000 });
    if (end === 'done') await s.click('[data-sound="volume"]');
    await until(s, () => s.evaluate(() => window.heard.length > 0), 15000);
    return s.evaluate(() => ({ heard: window.heard, began: window.said.includes('Copying 3 photos.'), verbs: window.verbs }));
  };
  const failed = await copy('failed', '3 photos were not copied: the disk is full.');
  ok(failed.began && JSON.stringify(failed.heard) === JSON.stringify(refusal), 'a copy starts silent, and its failure sounds as a refusal', JSON.stringify(failed));
  const done = await copy('done', 'Copied 3 photos.');
  ok(done.began && JSON.stringify(done.heard) === JSON.stringify(partials.map(([multiple]) => Math.round(tone * multiple))), 'a copy that works is silent at its start and its end: the next thing heard is the figure pressed after it', JSON.stringify(done));
  const alerts = await s.evaluate(() => window.alerts);      // one page for both copies: each toast's role and status beside its words
  ok(JSON.stringify(alerts.filter((a) => /cop/i.test(a))) === JSON.stringify(['null|undefined|Copying 3 photos.', 'alert|error|3 photos were not copied: the disk is full.', 'null|undefined|Copied 3 photos.']), 'only a copy that fails ends in an error toast, announced at once', JSON.stringify(alerts));
  ok(!failed.verbs && !done.verbs, 'the toast of a copy never carries an action, not while it runs, not when it ends or fails', JSON.stringify({ failed, done }));
  await c.close();
});

// Alt+Tab away after a click and back: the shortcut's own key brings no ring, on a select least of all, to which a browser
// gives one after a click; the next Tab does. The window's leaving is told as the browser tells it, the keys are real.
block('alt-tab', 1, async () => {
  const p = await open();
  await p.evaluate(() => {
    const host = document.createElement('div'); host.className = 'rk'; host.style.cssText = 'position:fixed;left:0;top:0;z-index:99;background:var(--rk-bg)';
    host.innerHTML = '<select class="rk-input" id="at-select"><option>one<option>two</select><button class="rk-btn" type="button" id="at-next">next</button>';
    document.body.append(host);
  });
  const look = () => p.evaluate(() => { const e = document.activeElement; return { on: e.id, kept: e.matches(':focus-visible'), ring: getComputedStyle(e).outlineStyle === 'solid' }; });
  for (const shortcut of ['Alt', 'Control']) {
    await p.click('#at-select'); await p.keyboard.press('Escape'); const clicked = await look();
    await p.keyboard.down(shortcut); await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await p.keyboard.up(shortcut);
    await p.evaluate(() => document.activeElement.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))); const back = await look();
    await p.keyboard.press('Tab'); const next = await look();
    ok(clicked.on === 'at-select' && clicked.kept && !clicked.ring && back.on === 'at-select' && back.kept && !back.ring, `a click, away with ${shortcut}+Tab and back: no ring, though the browser would keep one`, JSON.stringify({ clicked, back }));
    ok(next.on === 'at-next' && next.ring, `Tab after coming back from ${shortcut}+Tab shows the ring`, JSON.stringify(next));
  }
  await p.close();
});

// Turning round (motion.md), several times: each run of a level takes the time of what is left of the whole way, read
// from the box it stands on, and the whole time again once it stood, or for another tile's level. The page is told how
// far each run is, all in one go, so no machine is too slow for it. Each part of the content has one fade at a time.
block('turning-round-times', 1, async () => {
  const p = await open();
  await p.evaluate(() => {
    const d = document.createElement('dialog'), tile = (id) => `<button class="rk-tile rk-opener" type="button" id="${id}" data-rk-in="${id}-level"><span class="rk-opener-name">${id}</span></button>`;
    d.className = 'rk-sheet rk-sheet--side'; d.id = 'tr';
    d.innerHTML = `<form method="dialog"><div class="rk-levels"><div data-rk-group><div class="rk-tiles">${tile('tr-a')}${tile('tr-b')}</div></div>`
      + ['tr-a', 'tr-b'].map((id) => `<section class="rk-region" id="${id}-level" aria-label="${id}" hidden><button class="rk-btn" type="button" style="display: flex; height: 400px">row</button></section>`).join('') + '</div></form>';
    document.querySelector('.rk').append(d); window.trIn = Rekta.inPlace(d); d.showModal();
  });
  const turns = await p.evaluate(() => {
    const el = (id) => document.querySelector(`#${id}`), wide = (id) => el(id).getBoundingClientRect().width, whole = Rekta.tokens.ms('--rk-duration-part');
    const grown = (id) => el(id).getAnimations().filter((a) => !(a instanceof CSSTransition) && /scale/.test(a.effect.getKeyframes()[0].transform || ''));
    const fades = (id) => Math.max(...[...el(id).children].map((c) => c.getAnimations().filter((a) => !(a instanceof CSSTransition) && a.effect.getKeyframes().some((k) => 'opacity' in k)).length));
    const small = wide('tr-a'), out = []; let big = 0;
    // Turns with `turn`, notes the run on `id` (the last growth there, and how many there are) and where it starts, then takes it to `time`, a share of its own.
    const run = (what, turn, id, to, time) => {
      const was = wide(out.length ? out.at(-1).id : 'tr-a-level'); turn();
      const all = grown(id), a = all.at(-1), took = a.effect.getTiming().duration;
      out.push({ what, id, was, starts: wide(id), runs: all.length, fades: fades(id), took, want: Math.max(Rekta.tokens.ms('--rk-duration-press'), whole * Math.abs(to() - was) / (big - small || Infinity)) });
      a.currentTime = took * time;
    };
    const open = (id) => () => el(id).click(), back = () => window.trIn.back(), level = () => big, tile = () => small;
    open('tr-a')(); grown('tr-a-level').forEach((a) => a.finish()); big = wide('tr-a-level');
    run('back from the whole level', back, 'tr-a', tile, 0.4);
    run('up again', open('tr-a'), 'tr-a-level', level, 0.45);
    run('back again', back, 'tr-a', tile, 0.35);
    run('up a third time', open('tr-a'), 'tr-a-level', level, 0.02);
    run('back at once', back, 'tr-a', tile, 0.2);
    out.push({ what: 'another tile meanwhile', ...(() => { open('tr-b')(); const a = grown('tr-b-level').at(-1); return { runs: 1, fades: fades('tr-b-level'), took: a.effect.getTiming().duration, want: whole }; })() });
    return { small, big, out };
  });
  ok(turns.big > turns.small + 50 && turns.out.length === 6, 'turning round: a level grown out of its tile, wider than it', JSON.stringify(turns));
  for (const t of turns.out) ok(Math.abs(t.took - t.want) < 2 && t.runs === 1 && Math.abs((t.starts ?? 0) - (t.was ?? 0)) < 0.5, `turning round, ${t.what}: from where it stands, in the time of what is left of the whole way`, JSON.stringify(t));
  ok(turns.out.every((t) => t.fades === 1), 'turning round: what it holds fades in once, never twice over', JSON.stringify(turns.out.map((t) => t.fades)));
  await p.close();
});

// Three heights (forms.md): the row at the density's control height, the bar's 48px, the tile.
block('three-heights', 2, async () => {
  const p = await open();
  const heights = await p.evaluate(() => {
    const out = {}, off = [];
    for (const d of ['comfortable', 'compact']) {
      document.documentElement.dataset.density = d;
      const row = Rekta.tokens.px('--rk-control-height'), h = (s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => e.offsetHeight);
      out[d] = row;
      for (const s of ['.rk-actions > .rk-btn:not([aria-pressed])', '.rk-field > input.rk-input', 'select.rk-input', '.rk-segments > label', '.rk-toggle', '.rk-range', '.rk-stepper', '.rk-virtual-row', '.rk-tree-row', '#lists .rk-table .rk-sort']) { const all = h(s); if (!all.length || all.some((x) => Math.abs(x - row) > 0.5)) off.push(`${d} ${s}: ${[...new Set(all)]}`); }
      for (const s of ['.rk-rows[data-rk-select] > li', '.rk-table tbody tr', '.rk-btn[aria-pressed]']) { const all = h(s); if (!all.length || all.some((x) => x < row - 0.5)) off.push(`${d} ${s}: at least ${row}, is ${[...new Set(all)]}`); }
      const bar = h('#bar > .rk-ab, #bar :not(.rk-ab-places) > .rk-ab'); if (!bar.length || bar.some((x) => x !== 48)) off.push(`${d} bar: ${[...new Set(bar)]}`);
    }
    delete document.documentElement.dataset.density;
    return { out, off };
  });
  ok(heights.out.comfortable === 44 && heights.out.compact === 32 && !heights.off.length, 'whatever is pressed is a row (control-height, or more with a second line), 48px in the bar, or a tile', JSON.stringify(heights));
  // A single state above a panel's tiles: a row whose every part switches it.
  await p.evaluate(() => document.querySelector('#sb-quick').click());
  await p.evaluate(() => Promise.all(document.querySelector('#quick-panel').getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))));
  const at = await p.evaluate(() => {
    const r = document.querySelector('#quick-panel .rk-toggle--row:has(#qs-dark)'), b = r.getBoundingClientRect(), slider = document.querySelector('#quick-panel .rk-slider').getBoundingClientRect(), grid = document.querySelector('#quick-panel .rk-tiles').getBoundingClientRect(), word = r.querySelector('.rk-toggle-word').getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2, wide: Math.abs(b.width - slider.width) < 0.5, tall: b.height === Rekta.tokens.px('--rk-control-height'), above: b.bottom <= grid.top && r.nextElementSibling.matches('.rk-tiles'), end: Math.abs(word.right - b.right) < 0.5 };
  });
  const state = () => p.evaluate(() => [document.querySelector('#qs-dark').checked, document.documentElement.dataset.theme || '', getComputedStyle(document.querySelector('#quick-panel .rk-toggle--row:has(#qs-dark)')).outlineStyle].join());
  await p.mouse.click(at.x, at.y); await until(p, async () => /dark/.test(await state()) && !(await p.evaluate(() => document.documentElement.hasAttribute('data-rk-crossfade'))));   /* the cross-fade takes no press */
  const on = await state();
  await p.mouse.click(at.x, at.y); await until(p, async () => /light/.test(await state())); const off = await state();
  ok(at.wide && at.tall && at.above && at.end && on === 'true,dark,none' && off === 'false,light,none', 'a single state above the tiles is a row with its switch at the end, and a press in the middle of the row switches it', JSON.stringify({ at, on, off }));
  await p.close();
});

// A sheet in a compact window stands at the bottom edge and comes from there; a finger draws it away, never the only
// way (motion.md "From the edge", states.md "Layers"). Real touches, so the browser's own scrolling takes part.
block('sheet-phone', 55, async () => {
  const make = (p, { rows = 0, dirty = false } = {}) => p.evaluate(async ({ rows, dirty }) => {
    document.querySelectorAll('#bs, #bs-open').forEach((el) => el.remove());
    const opener = document.createElement('button'); opener.id = 'bs-open'; opener.textContent = 'open';
    const d = document.createElement('dialog'); d.className = 'rk-sheet'; d.id = 'bs'; d.setAttribute('aria-labelledby', 'bs-t');
    if (dirty) d.setAttribute('closedby', 'closerequest');
    d.innerHTML = `<form method="dialog"><p class="rk-kicker">service</p><h2 class="rk-group" id="bs-t">Restart now?</h2><p class="rk-meta" id="bs-text">Open connections are cut and come back by themselves.</p>${'<p class="rk-meta">A line to scroll past.</p>'.repeat(rows)}<p class="rk-field"><label for="bs-f">note</label><input id="bs-f"></p><p class="rk-actions"><button class="rk-btn" value="ok">restart</button><button class="rk-btn rk-btn--primary" value="cancel">keep it running</button></p></form>`;
    document.querySelector('.rk').append(opener, d);
    Rekta.sheet(d, { dirty: () => dirty });
    window.bsClosed = 0; d.addEventListener('close', () => { window.bsClosed += 1; });
    opener.focus(); d.showModal();
  }, { rows, dirty });
  const stand = (p) => p.waitForTimeout(600);
  const box = (p) => p.evaluate(() => { const d = document.querySelector('#bs'), r = d.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, width: r.width, height: r.height, open: d.open, value: d.returnValue, scroll: d.scrollTop, asking: d.hasAttribute('data-rk-asking'), shade: +getComputedStyle(d, '::backdrop').opacity }; });
  const at = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + Math.min(40, r.width / 2), y: r.top + r.height / 2 }; }, sel);
  // A finger that goes `dy` in steps, slow by default so that half the way decides; `end: false` leaves it down. Its
  // touches carry a time of their own, so its speed is the same on a busy machine.
  const finger = async (p, from, dy, { steps = 8, wait = 30, rest = 150, end = true, dx = 0, back = 0 } = {}) => {
    const cdp = p.cdp || (p.cdp = await p.context().newCDPSession(p));
    let now = Date.now() / 1000;
    const send = async (type, x, y, after = 0) => { await p.waitForTimeout(after); now += after / 1000; await cdp.send('Input.dispatchTouchEvent', { type, timestamp: now, touchPoints: /End|Cancel/.test(type) ? [] : [].concat(x).map((at, id) => ({ x: at, y, id })) }); };
    await send('touchStart', from.x, from.y);
    for (let i = 1; i <= steps; i++) await send('touchMove', from.x + (dx * i) / steps, from.y + (dy * i) / steps, wait);
    if (rest) for (let i = 0; i < 2; i++) await send('touchMove', from.x + dx, from.y + dy, rest);
    if (back) for (let i = 1; i <= steps; i++) await send('touchMove', from.x + dx, from.y + dy - (back * i) / steps, wait);
    if (end) await send('touchEnd');
    const lift = () => send('touchEnd');
    lift.cancel = () => send('touchCancel');
    lift.second = () => send('touchStart', [from.x, from.x + 100], from.y + dy);
    return lift;
  };
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

  // Where it stands, and how it comes and goes, in both windows.
  for (const [name, opts, low] of [['compact', phone, true], ['a short window', { viewport: { width: 844, height: 390 } }, true], ['a wide window', {}, false]]) {
    const p = await open(opts); await make(p);
    const come = await p.evaluate(() => { const d = document.querySelector('#bs'), a = d.getAnimations().find((x) => x.animationName === 'rk-from-top'); a.pause(); a.currentTime = 0; const s = getComputedStyle(d), out = { y: new DOMMatrix(s.transform).m42, h: d.offsetHeight, opacity: +s.opacity, dur: a.effect.getTiming().duration, want: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rk-duration-part')) }; a.play(); return out; });
    await stand(p); const b = await box(p), win = opts.viewport || { width: 1440, height: 900 };
    ok(low ? Math.abs(b.bottom - win.height) < 1 && b.top >= 47 : b.top === 0, `${name}: a sheet stands at the ${low ? 'bottom' : 'top'} edge`, JSON.stringify(b));
    ok(low ? Math.abs(come.y - come.h) < 1 && come.opacity === 1 : come.y === -16 && come.opacity === 0, `${name}: it comes ${low ? 'whole from below, without a fade' : 'from 16px above with a fade'}`, JSON.stringify(come));
    ok(come.dur === come.want || come.dur === come.want * 1000, `${name}: it comes over duration-part`, JSON.stringify(come));
    const go = await p.evaluate(() => { const d = document.querySelector('#bs'); d.close('cancel'); const a = d.getAnimations().find((x) => !x.animationName && !x.effect.pseudoElement), k = a.effect.getKeyframes(), t = (n) => getComputedStyle(document.documentElement).getPropertyValue(n); return { dur: a.effect.getTiming().duration, to: k[k.length - 1].transform, short: parseFloat(t('--rk-duration-small')), quick: parseFloat(t('--rk-duration-quick')) }; });
    ok(low ? go.dur === go.short && go.to === 'translateY(100%)' : go.dur === go.quick && go.to === 'translateY(-16px)', `${name}: it leaves the way it came`, JSON.stringify(go));
    ok(await until(p, () => p.evaluate(() => window.bsClosed === 1 && document.activeElement.id === 'bs-open'), 3000), `${name}: gone, focus is back on what opened it`);
    await p.close();
  }

  // The look: opaque ground, square, in both themes and under more contrast; the side panel keeps its edge.
  for (const [scheme, contrast] of [['light', 'no-preference'], ['dark', 'no-preference'], ['light', 'more'], ['dark', 'more']]) {
    const p = await open({ ...phone, colorScheme: scheme, contrast }); await make(p); await stand(p);
    const look = await p.evaluate(() => { const s = getComputedStyle(document.querySelector('#bs')), probe = document.createElement('i'); probe.style.cssText = 'background: var(--rk-bg); color: var(--rk-text-primary)'; document.querySelector('.rk').append(probe); const w = getComputedStyle(probe), out = { bg: s.backgroundColor === w.backgroundColor, ink: s.color === w.color, radius: s.borderRadius, shadow: s.boxShadow }; probe.remove(); return out; });
    ok(look.bg && look.ink && look.radius === '0px' && look.shadow === 'none', `${scheme}, contrast ${contrast}: a compact sheet is square on the ground's own colour`, JSON.stringify(look));
    await p.close();
  }

  const p = await open(phone);
  // The finger: one to one, the shading with it; short of half it comes back, past half it goes, answered as a cancel.
  await make(p); await stand(p); let b0 = await box(p), text = await at(p, '#bs-text');
  let lift = await finger(p, text, 60, { end: false }); let b = await box(p);
  ok(Math.abs(b.top - b0.top - 60) < 1.5 && Math.abs(b.shade - (1 - 60 / b0.height)) < 0.02, 'a sheet follows the finger one to one, its shading with it', JSON.stringify([b0.top, b.top, b.shade]));
  await lift(); await stand(p); b = await box(p);
  ok(b.open && Math.abs(b.top - b0.top) < 1 && b.shade === 1, 'let go short of half the way, it comes back', JSON.stringify(b));
  await finger(p, text, Math.round(b0.height * 0.7));
  ok(await until(p, () => p.evaluate(() => window.bsClosed === 1 && !document.querySelector('#bs').open), 3000) && (await box(p)).value === 'cancel' && (await p.evaluate(() => document.activeElement.id)) === 'bs-open', 'past half the way it goes, answered as a cancel, and focus returns', JSON.stringify(await box(p)));
  // Caught while it still comes, it goes on from where it stands; drawn away, only the rest of the way takes time.
  await make(p); await p.evaluate(() => { const a = document.querySelector('#bs').getAnimations({ subtree: true }); a.forEach((x) => { x.pause(); x.currentTime = 60; }); }); b0 = await box(p);
  lift = await finger(p, await at(p, '#bs-text'), 40, { end: false }); b = await box(p); await lift(); await stand(p);
  ok(b0.bottom > 850 && Math.abs(b.top - b0.top - 40) < 1.5, 'a finger that catches it while it comes draws it from where it stands', JSON.stringify([b0.top, b.top]));
  await make(p); await stand(p); b0 = await box(p);
  await p.evaluate(() => { const d = document.querySelector('#bs'), animate = d.animate; window.bsTimes = []; d.animate = function (k, t) { window.bsTimes.push(t.duration); return animate.call(this, k, t); }; });
  await finger(p, await at(p, '#bs-text'), Math.round(b0.height * 0.7)); const rest = await p.evaluate(() => [window.bsTimes.at(-1), Rekta.tokens.ms('--rk-duration-small')]);
  ok(rest[0] > 0 && rest[0] < rest[1] * 0.9, 'let go past half the way, the rest takes less than the whole way', JSON.stringify(rest));
  await until(p, () => p.evaluate(() => window.bsClosed === 1), 3000);
  // Thrown: the direction decides, whatever the half says.
  await make(p); await stand(p); await finger(p, await at(p, '#bs-text'), 80, { steps: 4, wait: 10, rest: 0 });
  ok(b0.height > 170 && await until(p, () => p.evaluate(() => window.bsClosed === 1), 3000), 'thrown down, it goes, short of half the way too', b0.height);
  await make(p); await stand(p); await finger(p, await at(p, '#bs-text'), Math.round(b0.height * 0.8), { steps: 4, wait: 10, rest: 150, back: 40 }); await stand(p);
  ok((await box(p)).open, 'thrown back up past half the way, it stays');
  // Taken away by the system, or joined by a second finger, it is no answer, however far it had gone.
  await make(p); await stand(p); b0 = await box(p);
  lift = await finger(p, await at(p, '#bs-text'), Math.round(b0.height * 0.7), { end: false }); await lift.cancel(); await stand(p); b = await box(p);
  ok(b.open && Math.abs(b.top - b0.top) < 1, 'a finger the system takes away gives no answer: the sheet comes back', JSON.stringify([b0.top, b.top, b.open]));
  lift = await finger(p, await at(p, '#bs-text'), 60, { end: false }); await lift.second(); await stand(p); b = await box(p); await lift();
  ok(b.open && Math.abs(b.top - b0.top) < 1, 'a second finger lets the sheet go: it comes back', JSON.stringify([b0.top, b.top]));
  for (const [end, how] of [['lifted', (lift) => lift()], ['taken away by the system', (lift) => lift.cancel()]]) {
    await make(p); await stand(p); b0 = await box(p);
    lift = await finger(p, await at(p, '#bs-text'), 60, { end: false }); b = await box(p);
    await p.evaluate(() => document.querySelector('#bs-text').remove()); await how(lift); await stand(p);
    const gone = await box(p);
    ok(b.top - b0.top > 50 && gone.open && Math.abs(gone.bottom - b0.bottom) < 1, `a row removed under the finger, the finger ${end}: the sheet settles`, JSON.stringify([b0.top, b.top, gone.top]));
  }
  await make(p); await stand(p); b0 = await box(p);
  await p.evaluate(() => document.querySelector('#bs').setAttribute('closedby', 'none'));
  lift = await finger(p, await at(p, '#bs-text'), 60, { end: false }); b = await box(p); await lift(); await stand(p);
  ok(Math.abs(b.top - b0.top) < 1, 'a sheet that no request closes does not follow the finger', JSON.stringify([b0.top, b.top]));
  // Never from a control, never sideways, never upwards.
  await make(p); await p.evaluate(() => {
    const more = document.createElement('div');
    more.innerHTML = '<details><summary id="bs-summary">more</summary>words</details><div id="bs-edit" contenteditable="true">edit me</div><div id="bs-option" role="option" tabindex="0">an entry</div><div id="bs-slider" role="slider" tabindex="0" aria-valuenow="1">1</div><div id="bs-role" role="button" tabindex="0">press</div><a id="bs-link" href="#x" style="display: block">a link</a><div id="bs-choose" data-rk-press tabindex="0">a row</div><div id="bs-split" role="separator" tabindex="0">an edge</div>';
    for (const el of more.querySelectorAll('[id]')) el.style.cssText += '; min-height: 44px';
    document.querySelector('#bs form').after(more);
  }); await stand(p); b0 = await box(p);
  const controls = [['a button', '#bs button[value=ok]'], ['a field', '#bs-f'], ['a line that unfolds', '#bs-summary'], ['text that can be edited', '#bs-edit'], ['an entry that can be chosen', '#bs-option'], ['a slider by role', '#bs-slider'], ['a button by role', '#bs-role'], ['a link', '#bs-link'], ['a row that can be chosen', '#bs-choose'], ['an edge that is drawn', '#bs-split']].map(([what, sel]) => [what, sel, 60, 0]);
  for (const [what, sel, dy, dx] of [...controls, ['words, sideways', '#bs-text', 10, 90], ['words, upwards', '#bs-text', -90, 0]]) {
    lift = await finger(p, await at(p, sel), dy, { end: false, dx }); b = await box(p); await lift(); await stand(p);
    ok(b.open && Math.abs(b.top - b0.top) < 1, `a finger on ${what} does not draw the sheet`, JSON.stringify([b0.top, b.top]));
  }
  // Scrolled content scrolls first; at its top the finger draws the sheet.
  await make(p, { rows: 40 }); await stand(p); b0 = await box(p);
  await p.evaluate(() => { document.querySelector('#bs').scrollTop = 300; });
  lift = await finger(p, { x: 60, y: 400 }, 120, { end: false }); b = await box(p); await lift();
  ok(Math.abs(b.top - b0.top) < 1 && b.scroll < 300, 'with content scrolled, a finger drawn down scrolls it back and the sheet stands', JSON.stringify(b));
  await p.evaluate(() => { document.querySelector('#bs').scrollTop = 0; }); await p.waitForTimeout(100);
  lift = await finger(p, { x: 60, y: 200 }, 100, { end: false }); b = await box(p); await lift(); await stand(p);
  ok(b0.top >= 47 && Math.abs(b.top - b0.top - 100) < 1.5, 'at the top of its content the finger draws the sheet', JSON.stringify([b0.top, b.top]));
  // One finger does one thing: it draws the sheet and the list in it stands close, or it scrolls the list, whose gaps
  // stretch (motion.md, "Scrolling"), and the sheet stands. Small steps first: the finger's way is not yet clear in them.
  await make(p); await p.evaluate(() => {
    const ul = document.createElement('ul'); ul.className = 'rk-rows'; ul.id = 'bs-list'; ul.style.cssText = 'height: 240px; overflow-y: auto; margin: 0';
    for (let i = 0; i < 60; i++) ul.append(Object.assign(document.createElement('li'), { textContent: `row ${i}` }));
    document.querySelector('#bs-text').after(ul); window.bsStretch = 0;
    (function look() { for (const li of ul.children) window.bsStretch = Math.max(window.bsStretch, ...(li.style.translate.match(/-?[\d.]+/g) || [0]).map((v) => Math.abs(v))); if (ul.isConnected) requestAnimationFrame(look); }());
  }); await stand(p); b0 = await box(p);
  const row = await at(p, '#bs-list'), stretch = () => p.evaluate(() => { const most = window.bsStretch; window.bsStretch = 0; return [most, document.querySelector('#bs-list').scrollTop]; });
  lift = await finger(p, row, 90, { steps: 30, wait: 16, rest: 0, end: false }); b = await box(p); const drawn = await stretch(); await lift(); await stand(p);
  ok(Math.abs(b.top - b0.top - 90) < 1.5 && drawn[0] < 0.1 && drawn[1] === 0, 'a finger that draws the sheet from a list in it does not stretch the list', JSON.stringify([b0.top, b.top, drawn]));
  for (const [what, dy, from] of [['up', -90, 0], ['back down', 90, 600]]) {
    await p.evaluate((y) => { document.querySelector('#bs-list').scrollTop = y; }, from); await stretch(); lift = await finger(p, row, dy, { steps: 6, wait: 16, rest: 0, end: false }); await p.waitForTimeout(50); b = await box(p); const scrolled = await stretch(); await lift(); await stand(p);
    ok(Math.abs(b.top - b0.top) < 1 && scrolled[0] > 0.5 && Math.abs(scrolled[1] - from) > 40, `a finger that scrolls a list in a sheet ${what} stretches the list and leaves the sheet`, JSON.stringify([b0.top, b.top, scrolled]));
  }
  // A list that makes its rows anew takes away the one the finger is on: at rest, then drawn on, it still answers.
  await p.evaluate(() => { document.querySelector('#bs-list').scrollTop = 300; document.querySelector('#bs-list').addEventListener('touchstart', (e) => { window.bsRow = e.target; }, { once: true, passive: true }); });
  lift = await finger(p, row, -60, { steps: 6, wait: 16, rest: 0, end: false }); await p.evaluate(() => window.bsRow.remove());
  await until(p, () => p.evaluate(() => ![...document.querySelector('#bs-list').children].some((li) => li.style.translate))); await p.waitForTimeout(100); await stretch();
  for (let i = 1; i <= 6; i++) { await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: row.x, y: row.y - 60 - i * 15, id: 0 }] }); await p.waitForTimeout(16); }
  await p.waitForTimeout(50); const orphan = await stretch(); await lift(); await stand(p);
  ok(await p.evaluate(() => !window.bsRow.isConnected) && orphan[0] > 0.5, 'a finger whose row the list has taken away still stretches the list', JSON.stringify(orphan));
  // Something to lose: drawn away it comes back and asks.
  await make(p, { dirty: true }); await stand(p); b0 = await box(p); await finger(p, await at(p, '#bs-text'), Math.round(b0.height * 0.7)); await stand(p); b = await box(p);
  ok(b.open && b.asking && Math.abs(b.bottom - 844) < 1, 'with unsaved input it comes back and asks', JSON.stringify(b));
  // The keyboard and assistive technology have the same way out as in any sheet.
  await make(p); await stand(p); await p.keyboard.press('Escape');
  ok(await until(p, () => p.evaluate(() => window.bsClosed === 1), 3000), 'Escape closes a compact sheet');
  await make(p); await stand(p);
  const said = await p.locator('#bs').ariaSnapshot();
  ok(/dialog "Restart now\?"/.test(said) && /button "keep it running"/.test(said), 'assistive technology hears a dialog by its title and its way out', said);
  // The on-screen keyboard: the sheet stands above what it covers.
  const kb = await p.evaluate(() => { const vv = window.visualViewport; Object.defineProperty(vv, 'height', { configurable: true, get: () => innerHeight - 300 }); vv.dispatchEvent(new Event('resize')); const r = document.querySelector('#bs').getBoundingClientRect(), up = { bottom: r.bottom, top: r.top, h: innerHeight }; delete vv.height; vv.dispatchEvent(new Event('resize')); return { ...up, back: document.querySelector('#bs').getBoundingClientRect().bottom }; });
  ok(Math.abs(kb.bottom - (kb.h - 300)) < 1 && kb.top >= 0 && Math.abs(kb.back - kb.h) < 1, 'a sheet stands above the on-screen keyboard and goes back down with it', JSON.stringify(kb));
  const zoomed = await p.evaluate(() => { const vv = window.visualViewport, was = document.querySelector('#bs').getBoundingClientRect().bottom; Object.defineProperty(vv, 'height', { configurable: true, get: () => innerHeight / 2 }); Object.defineProperty(vv, 'scale', { configurable: true, get: () => 2 }); vv.dispatchEvent(new Event('resize')); const now = document.querySelector('#bs').getBoundingClientRect().bottom; delete vv.height; delete vv.scale; vv.dispatchEvent(new Event('resize')); return [was, now]; });
  ok(zoomed[0] === zoomed[1], 'a page zoomed in is no keyboard: the sheet stays where it stands', JSON.stringify(zoomed));
  await make(p, { rows: 40 }); await stand(p);
  const deep = await p.evaluate(async () => { const vv = window.visualViewport, f = document.querySelector('#bs-f'); f.focus(); const before = f.getBoundingClientRect().bottom; Object.defineProperty(vv, 'height', { configurable: true, get: () => innerHeight - 300 }); vv.dispatchEvent(new Event('resize')); await new Promise((r) => setTimeout(r, 200)); const r = f.getBoundingClientRect(), d = document.querySelector('#bs').getBoundingClientRect(); delete vv.height; vv.dispatchEvent(new Event('resize')); return { before, top: r.top, bottom: r.bottom, sheet: [d.top, d.bottom], edge: innerHeight - 300 }; });
  ok(deep.before > deep.edge && deep.top >= deep.sheet[0] && deep.bottom <= deep.sheet[1] - 6 && deep.sheet[1] <= deep.edge + 1, 'in a tall sheet the field with focus is in view above the keyboard, its ring too', JSON.stringify(deep));
  // The side panel and the session's actions keep their edges here, and no finger draws them down.
  for (const [what, classes, stays] of [['a side panel', 'rk-sheet rk-sheet--side', (r) => r.top === 0 && r.right === 390 && r.bottom === 844], ["the session's actions", 'rk-sheet rk-session', (r) => r.bottom < 843]]) {
    await p.evaluate((c) => { document.querySelector('#bs')?.remove(); const d = document.createElement('dialog'); d.id = 'bs'; d.className = c; d.setAttribute('aria-label', 'x'); d.innerHTML = '<h2 class="rk-group" id="bs-text">words to put a finger on</h2><p><button class="rk-btn">close</button></p>'; document.querySelector('.rk').append(d); Rekta.sheet(d); d.showModal(); }, classes);
    await stand(p); b0 = await box(p); lift = await finger(p, await at(p, '#bs-text'), 60, { end: false }); b = await box(p); await lift(); await stand(p);
    const r = await p.evaluate(() => { const { top, right, bottom } = document.querySelector('#bs').getBoundingClientRect(); return { top, right, bottom }; });
    ok(stays(r) && Math.abs(b.top - b0.top) < 1, `${what} keeps its edge in a compact window and does not follow a finger down`, JSON.stringify([r, b0.top, b.top]));
  }
  await p.close();

  // Reduced motion: it follows the finger, and the rest is there in one frame.
  const q = await open({ ...phone, reducedMotion: 'reduce' }); await make(q); b0 = await box(q);
  lift = await finger(q, await at(q, '#bs-text'), 60, { end: false }); const held = await box(q); await lift(); const after = await box(q);
  ok(Math.abs(b0.bottom - 844) < 1 && Math.abs(held.top - b0.top - 60) < 1.5 && Math.abs(after.top - b0.top) < 1, 'reduced motion: it follows the finger and is back at once', JSON.stringify([b0.top, held.top, after.top]));
  await finger(q, await at(q, '#bs-text'), Math.round(b0.height * 0.7));
  ok(await q.evaluate(() => !document.querySelector('#bs').open), 'reduced motion: drawn away it is gone at once');
  await q.close();
});

// A person is a name, with a square picture or a quiet sign beside it (collections.md, "A person").
block('person', 6, async () => {
  for (const [scheme, contrast] of [['light', 'no-preference'], ['dark', 'no-preference'], ['light', 'more'], ['dark', 'more']]) {
    const p = await open({ colorScheme: scheme, contrast, viewport: scheme === 'light' ? { width: 390, height: 844 } : { width: 1440, height: 900 }, hasTouch: scheme === 'light', isMobile: scheme === 'light' });
    const r = await p.evaluate(async () => {
      const host = document.createElement('div'); host.className = 'rk';
      const tall = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="90"><rect width="40" height="90" fill="#888"/></svg>')}`;
      host.innerHTML = `<ul class="rk-rows"><li><img class="rk-row-pic" alt="" src="${tall}"><span><b>Mara</b></span></li><li><svg class="rk-icon rk-row-pic" id="sign" aria-hidden="true"><use href="#rk-i-user"/></svg><span id="no-pic"><b>Tomas</b></span></li></ul><p><span class="rk-person"><svg class="rk-icon rk-row-pic" id="small-sign" aria-hidden="true"><use href="#rk-i-user"/></svg>Tomas</span></p>`
        + `<p>with <span class="rk-person"><img class="rk-row-pic" alt="" src="${tall}">Mara</span></p>`
        + `<div class="rk-post"><img class="rk-row-pic" alt="" src="${tall}"><p id="by"><b>Mara</b></p><div class="rk-post-text"><p>${'A longer remark that takes several lines. '.repeat(12)}</p></div></div>`;
      document.querySelector('#system').append(host);
      await Promise.all([...host.querySelectorAll('img')].map((i) => i.decode()));
      const probe = document.createElement('i'); probe.style.cssText = 'position: absolute; height: var(--rk-control-height); outline: 1px solid var(--rk-line); color: var(--rk-text-quiet)'; host.append(probe);
      const b = (el) => el.getBoundingClientRect(), [row, line, post] = host.querySelectorAll('img'), s = (el) => getComputedStyle(el), name = (el) => el.closest('li, .rk-person').querySelector('b') || el.parentElement;
      const out = {
        control: b(probe).height, row: [b(row).width, b(row).height], line: [b(line).width, b(line).height], post: [b(post).width, b(post).height],
        fit: [row, line, post].every((i) => s(i).objectFit === 'cover' && s(i).borderRadius === '0px' && s(i).outlineColor === s(probe).outlineColor && s(i).outlineStyle === 'solid'),
        rowMid: Math.abs(b(row).top + b(row).height / 2 - b(name(row)).top - b(name(row)).height / 2), lineMid: Math.abs(b(line).top + b(line).height / 2 - b(line.parentElement).top - b(line.parentElement).height / 2),
        postTop: b(post).top - b(host.querySelector('#by')).top, edges: [...host.querySelectorAll('#by, .rk-post-text')].map((el) => Math.round(b(el).left)), beside: b(host.querySelector('.rk-post-text')).left - b(post).right,
        baseline: (() => { const bottom = (n) => { const g = document.createRange(); g.selectNodeContents(n); return g.getBoundingClientRect().bottom; }; return Math.abs(bottom(line.nextSibling) - bottom(line.parentElement.previousSibling)); })(),
        sign: (() => { const [big, small] = ['#sign', '#small-sign'].map((q) => host.querySelector(q)), g = b(big.querySelector('use')), o = b(big); return { box: [o.width, o.height, b(small).width, b(small).height], glyph: g.width, mid: Math.abs(g.top + g.height / 2 - o.top - o.height / 2), quiet: s(big).color === s(probe).color && s(big).outlineStyle === 'none' && s(big).backgroundColor === 'rgba(0, 0, 0, 0)' }; })(),
        names: b(host.querySelector('#no-pic')).left - b(row.nextElementSibling).left, over: document.documentElement.scrollWidth - innerWidth,
      };
      host.id = 'people-probe'; return out;
    });
    const said = await p.locator('#people-probe').ariaSnapshot(), what = `${scheme}, contrast ${contrast}`;
    ok(r.row.every((v) => v === r.control) && r.post.every((v) => v === r.control) && r.line.every((v) => v === 20), `${what}: a person's picture is square, at the control height in a row and beside a comment, 20px in a line`, JSON.stringify(r));
    ok(r.fit, `${what}: it is cropped, square-cornered, with the hairline inside its edge`);
    ok(r.baseline < 0.5 && r.beside > 0, `${what}: in a line of text the name stands on the line's own baseline`, r.baseline);
    ok(r.rowMid < 1.5 && r.lineMid < 3 && Math.abs(r.postTop) < 1.5, `${what}: centred on the name in a row and a line, at the top of a comment`, JSON.stringify(r));
    ok(r.edges[0] === r.edges[1] && r.beside > 0 && r.over <= 1, `${what}: a comment's name and text share one edge beside the picture`, JSON.stringify(r));
    ok(r.names === 0 && r.sign.quiet && r.sign.box.join() === [r.control, r.control, 20, 20].join() && r.sign.glyph <= 20 && r.sign.mid < 2, `${what}: without a picture a quiet sign takes its box, so the names start at one edge`, JSON.stringify([r.names, r.sign]));
    ok(!/img/.test(said) && /Mara/.test(said), `${what}: assistive technology hears the name and no picture`, said);
    await p.close();
  }
  const q = await open();
  ok(await q.evaluate(() => [...document.querySelectorAll('#people > li')].every((li) => li.querySelector('b').textContent && (!li.querySelector('img') || li.querySelector('img').naturalWidth > 0)) && document.querySelectorAll('#people > li > svg.rk-row-pic').length === 1), 'the showcase has people with a picture and one with the sign');
  const people = await q.locator('#people').ariaSnapshot();
  await q.evaluate(() => document.querySelector('#people-all').click());
  ok(await q.evaluate(() => { const line = document.querySelector('#people-line'), d = document.querySelector('#people-sheet'); return d.open && d.querySelectorAll('li').length === line.querySelectorAll('.rk-person').length + Number(document.querySelector('#people-all').textContent); }), 'the number of the others opens the list of all');
  ok(!/img/.test(people) && ['Ana Ruiz', 'Jon Weber', 'Tomas Ek'].every((name) => people.split(name).length === 2), 'and assistive technology hears each name once, and no picture', people);
  await q.close();
});

// A conversation (live.md): rows at one edge; an answer grows and holds still for whoever reads further up; "send"
// becomes "stop" in the same place.
block('conversation', 49, async () => {
  const LINE = 'A line of the answer that is long enough to wrap on a narrow window, twice even.\n';
  const make = (p) => p.evaluate((line) => {
    window.ch?.destroy(); document.querySelector('#ch')?.remove();
    const el = document.createElement('div'); el.id = 'ch'; el.className = 'rk rk-chat'; el.style.cssText = 'position: fixed; z-index: 50; inset: 0 auto auto 0; width: min(100vw, 480px); height: 400px; background: var(--rk-bg)';
    el.innerHTML = '<div class="rk-chat-log" aria-label="conversation"></div><form class="rk-chat-line"><textarea class="rk-input" rows="1" aria-label="message"></textarea><button class="rk-btn rk-btn--primary">send</button></form>';
    document.body.append(el);
    window.sent = []; window.stops = 0; window.faults = []; window.onerror = (message) => { window.faults.push(message); };
    window.ch = Rekta.chat(el, { onSend: (t) => { window.sent.push(t); }, onStop: () => { window.stops += 1; } });
    const status = el.querySelector('[role=status]'); window.said = []; new MutationObserver(() => { if (status.isConnected) window.said.push(status.textContent); }).observe(status, { childList: true, characterData: true, subtree: true });
    for (let i = 0; i < 6; i++) window.ch.add({ by: 'Ana', text: `post ${i}. ${line.repeat(2)}`.trim() });
  }, LINE);
  const see = (p) => p.evaluate(() => {
    const el = document.querySelector('#ch'), log = el.querySelector('.rk-chat-log'), button = el.querySelector('form button'), more = el.querySelector('.rk-live-more'), r = button.getBoundingClientRect(), all = [...log.children];
    return { gap: log.scrollHeight - log.clientHeight - log.scrollTop, top: log.scrollTop, more: !more.hidden, word: button.innerText.trim(), box: [r.left, r.top, r.width, r.height], posts: all.length, last: all[all.length - 1].innerText, busy: all[all.length - 1].getAttribute('aria-busy'), focus: all.indexOf(document.activeElement), first: Math.round(all[0].getBoundingClientRect().top), sent: window.sent, stops: window.stops, said: window.said, field: el.querySelector('textarea').value };
  });
  // A press soon after the word has turned does nothing (below): this is long enough after it.
  const settled = async (q) => q.pass(await q.evaluate(() => Rekta.tokens.ms('--rk-duration-second-press')) + 100);
  const p = await open(); await make(p); await p.waitForTimeout(500);
  let a = await see(p);
  ok(a.gap <= 1 && a.word === 'send', 'a conversation opens at its end, with "send"', JSON.stringify(a));

  // Sending and growing at the end.
  const field = p.locator('#ch textarea');
  await field.fill('first'); await p.keyboard.press('Shift+Enter'); await p.keyboard.type('second'); await p.keyboard.press('Enter'); a = await see(p);
  ok(a.sent.length === 1 && a.sent[0] === 'first\nsecond' && a.field === '' && /^you/.test(a.last) && a.gap <= 1, 'Shift+Enter starts a line, Enter sends, and what is sent is a post at once', JSON.stringify(a));
  await p.keyboard.press('Enter');
  ok((await see(p)).sent.length === 1, 'an empty field sends nothing');
  const sendBox = a.box;
  await p.evaluate((line) => { window.ans = window.ch.begin({ by: 'Assistant' }); window.ans.write(line.repeat(8)); }, LINE);
  a = await see(p);
  ok(a.gap <= 1 && !a.more && a.busy === 'true' && /writing/.test(a.last), 'at the end, a growing answer is followed, and it says it is being written', JSON.stringify(a));
  ok(a.word === 'stop' && a.box.every((v, i) => Math.abs(v - sendBox[i]) < 0.5) && await p.evaluate(() => { const b = document.querySelector('#ch form button'); return !b.disabled && b.getAttribute('aria-disabled') !== 'true'; }), '"send" becomes "stop" in the same place and width, and it can be pressed', JSON.stringify([a.word, sendBox, a.box]));
  ok(await p.locator('#ch form button').ariaSnapshot() === '- button "stop"', 'assistive technology hears one word on the button', await p.locator('#ch form button').ariaSnapshot());

  // Reading further up: a short scroll is enough, and nothing moves.
  await p.mouse.move(100, 150); await p.mouse.wheel(0, -12); await until(p, async () => (await see(p)).gap > 4); await p.waitForTimeout(300); const held = await see(p);
  await p.evaluate((line) => { window.ans.write(line.repeat(4)); }, LINE); await p.waitForTimeout(200); a = await see(p);
  ok(a.top === held.top && a.first === held.first && a.gap > held.gap + 40 && a.more, 'one short scroll up, and the growing answer holds still with a way back', JSON.stringify([held.top, a.top, held.first, a.first, a.gap, a.more]));
  await p.click('#ch .rk-live-more', { timeout: 15000 }).catch(() => {}); a = await see(p);
  ok(a.gap <= 1 && !a.more, '"new · show" leads to the end', JSON.stringify(a));
  await p.evaluate((line) => { window.ans.write(line.repeat(2)); }, LINE);
  ok((await see(p)).gap <= 1, 'and the end is followed again');

  // The keyboard: one stop, arrows between posts; an earlier post under focus holds the list still.
  await p.focus('#ch .rk-chat-log'); await p.keyboard.press('ArrowUp'); const lastFocus = (await see(p)).focus; await p.keyboard.press('ArrowUp'); a = await see(p);
  ok(lastFocus === a.posts - 1 && a.focus === a.posts - 2, 'the arrows go from post to post, from the last one on', JSON.stringify([lastFocus, a.focus, a.posts]));
  await p.waitForTimeout(200); const read = await see(p); await p.evaluate((line) => { window.ans.write(line.repeat(4)); }, LINE); a = await see(p);
  ok(a.top === read.top && a.more, 'with focus on an earlier post nothing moves', JSON.stringify([read.top, a.top]));
  await p.evaluate(() => { for (const text of ['short', 'shorter']) window.ch.add({ by: 'Ana', text }); }); await p.keyboard.press('End'); await p.evaluate(() => { const log = document.querySelector('#ch .rk-chat-log'); log.scrollTop = log.scrollHeight; }); await p.waitForTimeout(100);
  await p.keyboard.press('ArrowUp'); await p.waitForTimeout(100); const still = await see(p); await p.evaluate(() => { for (let i = 0; i < 4; i++) window.ch.add({ by: 'Ana', text: 'more' }); }); a = await see(p);
  ok(still.gap <= 1 && a.top === still.top && a.more, 'nor where that post stood in view with the end', JSON.stringify([still.gap, still.top, a.top]));
  await p.keyboard.press('Home'); const home = (await see(p)).focus; await p.keyboard.press('End');
  ok(home === 0 && (await see(p)).focus === a.posts - 1, 'Home and End go to the first and the last post');
  ok(await p.evaluate(() => document.querySelectorAll('#ch .rk-chat-log, #ch .rk-chat-log *').length && [...document.querySelectorAll('#ch .rk-chat-log, #ch .rk-chat-log *')].filter((e) => e.tabIndex === 0).length === 1), 'the list is one tab stop');

  // Stopping.
  await p.evaluate((line) => { window.ans.end(); window.ans = window.ch.begin({ by: 'Assistant' }); window.ans.write(line); }, LINE); await settled(p);
  await p.locator('#ch form button').focus(); await p.keyboard.press('Enter'); a = await see(p); const kept = a.last;
  ok(a.stops === 1 && a.word === 'send' && /stopped · the rest is missing$/.test(a.last.trim()) && a.last.includes('A line of the answer') && !/writing/.test(a.last), 'stop keeps the words and says the rest is missing', JSON.stringify([a.stops, a.word, a.last.slice(-60)]));
  await p.evaluate(() => { window.ans.write('late words'); window.ans.end(); });
  ok((await see(p)).last === kept, 'what is written to a stopped answer is ignored');
  await p.evaluate(() => { window.ans = window.ch.begin({ by: 'Assistant' }); window.ans.write('One two three.'); }); await field.focus(); await p.keyboard.type('next'); await p.keyboard.press('Enter'); a = await see(p);
  ok(a.sent.length === 1 && a.field === 'next' && a.word === 'stop', 'while an answer grows Enter waits and the field keeps its text', JSON.stringify([a.sent, a.field, a.word]));
  await p.keyboard.press('Escape'); a = await see(p);
  ok(a.stops === 2 && a.word === 'send' && a.field === 'next', 'Escape stops the answer', JSON.stringify([a.stops, a.word]));
  // The word a press was aimed at.
  const spot = { x: a.box[0] + a.box[2] / 2, y: a.box[1] + a.box[3] / 2 };
  await p.evaluate(() => { window.ans = window.ch.begin({ by: 'Assistant' }); }); await settled(p); await p.mouse.move(spot.x, spot.y); await p.mouse.down(); await p.evaluate(() => window.ans.end()); await settled(p); await p.mouse.up(); a = await see(p);
  ok(a.sent.length === 1 && a.field === 'next', 'a press aimed at "stop" as the answer ends does not send', JSON.stringify(a.sent));
  await p.evaluate(() => { document.querySelector('#ch form').addEventListener('submit', () => { window.ans = window.ch.begin({ by: 'Assistant' }); }, { once: true }); }); await settled(p); await p.mouse.dblclick(spot.x, spot.y); a = await see(p);
  ok(a.sent.length === 2 && a.stops === 2 && a.word === 'stop', 'a double click on "send" does not stop what it started', JSON.stringify([a.sent.length, a.stops, a.word]));

  await p.evaluate(() => { window.ans.end(); window.sent.length = 0; window.stops = 0; window.ans = window.ch.begin({ by: 'Assistant' }); }); await field.fill('draft'); await settled(p); await p.mouse.dblclick(spot.x, spot.y); a = await see(p);
  const spotNow = { x: a.box[0] + a.box[2] / 2, y: a.box[1] + a.box[3] / 2 };
  ok(a.stops === 1 && a.sent.length === 0 && a.field === 'draft', 'a double click on "stop" stops and does not send the draft', JSON.stringify([a.stops, a.sent, a.field]));
  // A press let go elsewhere leaves nothing behind; a key held down presses once; Space means the word it went down on.
  const letGoElsewhere = async () => { await p.mouse.move(spotNow.x, spotNow.y); await p.mouse.down(); await p.mouse.move(spotNow.x, spotNow.y - 200); await p.mouse.up(); };
  const button = p.locator('#ch form button'), begin = () => p.evaluate(() => { window.ans = window.ch.begin({ by: 'Assistant' }); });
  await letGoElsewhere(); await begin(); await settled(p); await button.focus(); await p.keyboard.press('Enter'); a = await see(p);
  ok(a.stops === 2 && a.sent.length === 0, 'after a press on "send" let go elsewhere, a key on "stop" stops', JSON.stringify([a.stops, a.sent]));
  await settled(p); await begin(); await letGoElsewhere(); await p.evaluate(() => window.ans.end()); await settled(p); await button.focus(); await p.keyboard.press('Enter'); a = await see(p);
  ok(a.sent.join() === 'draft' && a.stops === 2, 'after a press on "stop" let go elsewhere, a key on "send" sends', JSON.stringify([a.stops, a.sent]));
  await p.evaluate(() => { document.querySelector('#ch form').addEventListener('submit', () => { window.ans = window.ch.begin({ by: 'Assistant' }); }, { once: true }); }); await field.fill('held'); await button.focus();
  await p.keyboard.down('Enter'); await p.keyboard.down('Enter'); await p.keyboard.down('Enter'); await p.keyboard.up('Enter'); a = await see(p);
  ok(a.sent.join() === 'draft,held' && a.stops === 2 && a.word === 'stop', 'Enter held on "send" sends once and does not stop the answer', JSON.stringify([a.stops, a.sent, a.word]));
  await field.fill('kept'); await settled(p); await button.focus(); await p.keyboard.down(' '); await p.evaluate(() => window.ans.end()); await p.keyboard.up(' '); a = await see(p);
  ok(a.sent.length === 2 && a.field === 'kept', 'Space that went down on "stop" does not send as the answer ends', JSON.stringify([a.sent, a.field]));
  await field.evaluate((f) => f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })));
  ok((await see(p)).sent.length === 2, 'Enter that ends an input method\'s word does not send');
  // Two presses in a row on "stop": the second falls on "send" and does nothing, by pointer, touch or key, whatever the
  // browser counts as a double click (each click here is a first one). The time after the turn is made long, so that a
  // slow machine does not outlast it; after the time that ships, the next press sends.
  const second = (q, time) => q.evaluate((t) => { const s = document.documentElement.style; if (t) s.setProperty('--rk-duration-second-press', t); else s.removeProperty('--rk-duration-second-press'); }, time);
  const fresh = async (q) => { await second(q, ''); await make(q); await q.evaluate(() => { window.clicks = []; document.querySelector('#ch form button').addEventListener('click', (e) => window.clicks.push(e.detail)); window.ans = window.ch.begin({ by: 'Assistant' }); }); await q.fill('#ch textarea', 'draft'); await settled(q); await q.focus('#ch form button'); };
  const middle = async (q) => { const [x, y, w, h] = (await see(q)).box; return [x + w / 2, y + h / 2]; };
  const touching = await open({ viewport: { width: 390, height: 844 }, hasTouch: true });
  for (const [what, q, strike, detail] of [['clicks', p, async () => p.mouse.click(...await middle(p)), 1], ['taps', touching, async () => touching.touchscreen.tap(...await middle(touching)), 1], ['Enter', p, () => p.keyboard.press('Enter'), 0], ['Space', p, () => p.keyboard.press(' '), 0]]) {
    await fresh(q); await strike(); const once = await see(q); await second(q, '60s'); await q.waitForTimeout(120); await strike(); a = await see(q);
    const clicks = await q.evaluate(() => window.clicks); await second(q, ''); await settled(q); await strike(); const later = await see(q);
    ok(once.stops === 1 && once.word === 'send' && clicks.length === 2 && (what === 'taps' || clicks.every((d) => d === detail)) && a.stops === 1 && a.sent.length === 0 && a.field === 'draft', `${what}, twice in a row on "stop", stop and keep the draft`, JSON.stringify([clicks, a.stops, a.sent, a.field]));
    ok(later.sent.join() === 'draft', `${what}: a press after that time sends`, JSON.stringify(later.sent));
  }
  await touching.close();
  // Struck on and on, "stop" sends nothing however long it goes on; after a pause the next press sends. The presses
  // carry their own times, so a slow machine cannot stretch the gaps between them.
  const struck = (q, how, count, gap) => q.evaluate(({ how, count, gap }) => {
    const b = document.querySelector('#ch form button'), from = performance.now();
    const at = (e, t) => { Object.defineProperty(e, 'timeStamp', { value: t }); b.dispatchEvent(e); };
    for (let i = 0; i < count; i++) {
      const t = from + i * gap;
      at(how === 'pointer' ? new MouseEvent('pointerdown', { bubbles: true }) : new KeyboardEvent('keydown', { key: how, bubbles: true }), t);
      at(new MouseEvent('click', { bubbles: true, cancelable: true, detail: how === 'pointer' ? 1 : 0 }), t);
    }
    const before = [window.stops, window.sent.length];
    const later = from + (count - 1) * gap + Rekta.tokens.ms('--rk-duration-second-press') + 100;
    at(new MouseEvent('click', { bubbles: true, cancelable: true, detail: how === 'pointer' ? 1 : 0 }), later);
    return { before, after: window.sent.join() };
  }, { how, count, gap });
  for (const how of ['pointer', 'Enter', ' ']) for (const [count, gap] of [[4, 180], [6, 120]]) {
    await fresh(p); const r = await struck(p, how, count, gap);
    ok(r.before.join() === '1,0' && r.after === 'draft', `${how === ' ' ? 'Space' : how}, ${count} presses ${gap} ms apart, send nothing; one meant press later sends`, JSON.stringify(r));
  }
  // An answer that ends by itself turns the word too; one that follows another at once does not.
  await fresh(p); await second(p, '60s'); await p.evaluate(() => window.ans.end()); await p.mouse.click(...await middle(p)); a = await see(p);
  ok(a.word === 'send' && a.sent.length === 0 && a.field === 'draft', 'a press on "stop" that comes just after the answer has ended does not send', JSON.stringify([a.sent, a.field]));
  await fresh(p); await begin(); await second(p, '300ms'); await p.keyboard.press('Enter'); a = await see(p);
  ok(a.stops === 1, 'an answer that follows another at once leaves "stop" as it stood: it can be pressed', a.stops);
  // The time is the press's own: a page too busy to hear it says nothing about when it came.
  await fresh(p); await p.keyboard.press('Enter'); await p.evaluate(() => { const b = document.querySelector('#ch form button'), soon = performance.now() + 50, end = performance.now() + 700; while (performance.now() < end); for (const type of ['pointerdown', 'click']) { const e = new MouseEvent(type, { bubbles: true, cancelable: true, detail: 1 }); Object.defineProperty(e, 'timeStamp', { value: soon }); b.dispatchEvent(e); } }); a = await see(p);
  ok(a.stops === 1 && a.sent.length === 0, 'a press heard late by a busy page counts from when it was made', JSON.stringify([a.stops, a.sent]));
  // Held down, a key presses once, however long and whatever the word does meanwhile; in the field too.
  for (const [what, key] of [['Enter', 'Enter'], ['Space', ' ']]) {
    await fresh(p); await p.keyboard.down(key); await p.keyboard.down(key); await p.evaluate(() => window.ans.end()); await settled(p); await p.keyboard.down(key); await p.keyboard.up(key); a = await see(p);
    ok(a.sent.length === 0 && a.field === 'draft' && a.stops === (key === 'Enter' ? 1 : 0), `${what} held on "stop" past the end of the answer sends nothing`, JSON.stringify([a.stops, a.sent, a.field]));
    await fresh(p); await p.keyboard.down(key); await p.keyboard.down(key); await p.keyboard.down(key); await p.keyboard.up(key); a = await see(p);
    ok(a.stops === 1 && a.sent.length === 0, `${what} held on "stop" stops once`, JSON.stringify([a.stops, a.sent]));
  }
  await fresh(p); await field.focus(); await p.keyboard.down('Enter'); await p.keyboard.down('Enter'); await p.evaluate(() => window.ans.end()); await settled(p); await p.keyboard.down('Enter'); await p.keyboard.up('Enter'); a = await see(p);
  ok(a.sent.length === 0 && a.field === 'draft', 'Enter held in the field as the answer ends sends nothing', JSON.stringify([a.sent, a.field]));
  await p.keyboard.press('Enter');
  ok((await see(p)).sent.join() === 'draft', 'and pressed again it sends');
  // A click that no pointer began counts from now, whatever pointer pressed before it.
  await fresh(p); await p.mouse.click(...await middle(p)); await settled(p); await p.evaluate(() => document.querySelector('#ch form button').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
  ok((await see(p)).sent.join() === 'draft', 'a click without a press of its own is not taken for an earlier one');
  await make(p); await p.fill('#ch textarea', 'at once'); await p.evaluate(() => document.querySelector('#ch form button').click());
  ok((await see(p)).sent.join() === 'at once', 'the first press on a new conversation sends at once');
  // Space taken off the button leaves nothing behind for the next press.
  await fresh(p); await p.keyboard.down(' '); await p.keyboard.press('Shift+Tab'); await p.keyboard.up(' '); await p.evaluate(() => window.ans.end()); await settled(p); await button.focus(); await p.keyboard.press('Enter'); a = await see(p);
  ok(a.stops === 0 && a.sent.join() === 'draft', 'after Space went down on "stop" and the focus left it, a key on "send" sends', JSON.stringify([a.stops, a.sent]));
  await make(p); await field.fill('kept');
  // Sending leads to the end from anywhere; a new answer ends the one before it.
  await p.evaluate(() => { document.querySelector('#ch .rk-chat-log').scrollTop = 0; }); await until(p, () => p.evaluate(() => !window.ch.following)); await field.focus(); await p.keyboard.press('Enter'); a = await see(p);
  ok(a.sent.length === 1 && a.gap <= 1, 'sending leads to the end from further up', JSON.stringify([a.sent.length, a.gap]));
  const two = await p.evaluate(async () => { const one = window.ch.begin({ by: 'Assistant' }); one.write('one'); const next = window.ch.begin({ by: 'Assistant' }); next.write('two'); one.write(' late'); await new Promise((r) => setTimeout(r, 50)); const out = [one.post.getAttribute('aria-busy'), one.post.querySelector('.rk-post-text').textContent, next.post.getAttribute('aria-busy')]; next.end(); return out; });
  ok(two[0] !== 'true' && two[1] === 'one' && two[2] === 'true', 'a new answer ends the one before it', JSON.stringify(two));
  // Scrolled back to within a row, it follows again; the slowest scroll up stops it.
  const gapTo = (px) => p.evaluate((n) => { const l = document.querySelector('#ch .rk-chat-log'); l.scrollTop = l.scrollHeight - l.clientHeight - n; }, px);
  await gapTo(120); await until(p, () => p.evaluate(() => !window.ch.following)); await gapTo(12);
  ok(await until(p, async () => (await see(p)).gap <= 1 && await p.evaluate(() => window.ch.following)), 'scrolled back to within a row of the end, it is followed again', (await see(p)).gap);
  await p.mouse.move(100, 150); for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, -1); await p.waitForTimeout(60); } await p.waitForTimeout(200);
  const slow = await see(p); await p.evaluate((line) => window.ch.add({ by: 'Ana', text: line }), LINE); a = await see(p);
  ok(slow.gap >= 3 && slow.gap <= 5 && a.top === slow.top && a.more, 'a scroll up of a pixel at a time stops following too', JSON.stringify([slow.gap, slow.top, a.top]));
  await gapTo(0);
  // WebKit drops a scroll while a script sets the place, so a list that stands at its end is not set there again. The
  // other engines keep the scroll; here a write simply comes before the scroll's event, which every engine can show.
  await until(p, () => p.evaluate(() => window.ch.following));
  const unheard = await p.evaluate(() => { const l = document.querySelector('#ch .rk-chat-log'), answer = window.ch.begin({ by: 'Assistant' }); answer.write('w '); const was = l.scrollTop; l.scrollTop -= 4; answer.write('w '); const out = [was, l.scrollTop, window.ch.following]; answer.end(); return out; });
  ok(!unheard[2] && unheard[1] === unheard[0] - 4, 'a scroll up whose event is still to come holds the list against the next word', JSON.stringify(unheard));
  await gapTo(0);
  // A platform that bounces at the end tells of places past it, and comes back: that is no scroll up.
  await until(p, () => p.evaluate(() => window.ch.following));
  const bounce = await p.evaluate(() => { const l = document.querySelector('#ch .rk-chat-log'), end = l.scrollHeight - l.clientHeight, out = []; let at = end; Object.defineProperty(l, 'scrollTop', { configurable: true, get: () => at, set: () => {} }); for (const past of [30, 12, 0]) { at = end + past; l.dispatchEvent(new Event('scroll')); out.push(window.ch.following); } delete l.scrollTop; return out; });
  ok(bounce.join() === 'true,true,true', 'a list that bounces past its end and back still follows it', JSON.stringify(bounce));

  // What a screen reader hears: who writes, then the whole post once; never word by word.
  await p.waitForTimeout(100); await p.evaluate(async () => { window.said.length = 0; const n = window.ch.begin({ by: 'Assistant' }); await new Promise((r) => setTimeout(r, 20)); for (const w of ['The ', 'ferry ', 'leaves.\n', 'At ten.']) { n.write(w); await new Promise((r) => setTimeout(r, 20)); } n.end(); });
  await p.waitForTimeout(100); const heard = await p.evaluate(() => ({ said: window.said.filter(Boolean), live: document.querySelector('#ch .rk-chat-log').getAttribute('aria-live'), role: document.querySelector('#ch .rk-chat-log').getAttribute('role') }));
  ok(heard.live === 'off' && heard.role === 'log' && heard.said.length === 2 && heard.said[0] === 'Assistant is writing' && heard.said[1] === 'Assistant: The ferry leaves.\nAt ten.', 'assistive technology hears who writes, then the post once it is complete', JSON.stringify(heard));
  const hear = async (act) => { await p.evaluate(() => { window.said.length = 0; }); await p.evaluate(act); await p.waitForTimeout(150); return p.evaluate(() => window.said.filter(Boolean)); };
  const both = await hear(() => { window.ch.add({ by: 'Ana', text: 'one' }); window.ch.add({ by: 'Jon', text: 'two' }); });
  ok(both.join('|') === 'Ana: one\nJon: two', 'of two posts at once neither is lost', JSON.stringify(both));
  const again = await p.evaluate(async () => { window.said.length = 0; for (let i = 0; i < 2; i++) { window.ch.add({ by: 'Ana', text: 'same' }); await new Promise((r) => setTimeout(r, 100)); } return window.said; });
  ok(again.join('|').replace(/^\|/, '') === 'Ana: same||Ana: same', 'the same post twice is said twice: the status is emptied between', JSON.stringify(again));
  ok((await hear(() => window.ch.add({ by: 'you', text: 'mine' }))).length === 0, "the person's own post is not read out to them");
  await begin(); await settled(p); await p.evaluate(() => window.ans.write('Half')); await field.focus();
  const cut = await hear(() => document.querySelector('#ch form button').click());
  ok(cut.length === 1 && cut[0] === 'Assistant: Half\nstopped · the rest is missing', 'a stopped answer is read with the line that says so', JSON.stringify(cut));
  await p.evaluate(() => window.ch.add({ by: 'Ana', text: '<img src=x onerror="window.pwned=1"><b>bold</b>' })); await p.waitForTimeout(100);
  ok(await p.evaluate(() => !document.querySelector('#ch .rk-post img') && !window.pwned && document.querySelector('#ch .rk-post:last-child .rk-post-text').textContent.startsWith('<img')), 'text is text, never markup');

  // Words fade in; the field grows and the list still shows its end.
  const fade = await p.evaluate(() => { window.ans = window.ch.begin({ by: 'Assistant' }); window.ans.write('Fading '); const s = document.querySelector('#ch .rk-post:last-child .rk-post-text span'), an = s && s.getAnimations()[0]; return an ? { dur: an.effect.getTiming().duration, from: an.effect.getKeyframes()[0].opacity, want: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rk-duration-small')) } : null; });
  ok(fade && fade.from === '0' && fade.dur === fade.want, 'new words fade in over duration-small', JSON.stringify(fade));
  ok(await until(p, () => p.evaluate(() => !document.querySelector('#ch .rk-post:last-child .rk-post-text span'))), 'and leave plain text behind');
  await field.fill('one\ntwo\nthree\nfour'); await p.waitForTimeout(200); const tall = await p.evaluate(() => document.querySelector('#ch textarea').offsetHeight); a = await see(p);
  await field.fill(Array(30).fill('row').join('\n')); await p.waitForTimeout(200); const cap = await p.evaluate(() => [document.querySelector('#ch textarea').offsetHeight, document.querySelector('#ch textarea').scrollHeight, parseFloat(getComputedStyle(document.querySelector('#ch form button')).minHeight)]);
  ok(tall > cap[2] * 1.5 && Math.abs(cap[0] - 4 * cap[2]) < 1 && cap[1] > cap[0] && a.gap <= 1, 'the field grows with its text to four times the control height, and the end stays in view', JSON.stringify([tall, cap, a.gap]));
  await p.close();

  // A list that fits: nothing is out of sight, so nothing leads there, and once focus has left it follows again.
  const s = await open(); await make(s);
  await s.evaluate(() => { document.querySelectorAll('#ch .rk-post').forEach((x) => x.remove()); for (const text of ['one', 'two']) window.ch.add({ by: 'Ana', text }); });
  await s.focus('#ch .rk-chat-log'); await s.keyboard.press('Home'); await s.evaluate(() => window.ch.add({ by: 'Ana', text: 'three' })); a = await see(s);
  ok(a.gap <= 1 && a.focus === 0 && !a.more, 'with every post in view there is no "new · show"', JSON.stringify([a.gap, a.focus, a.more]));
  await s.focus('#ch textarea'); await s.evaluate((line) => window.ch.add({ by: 'Ana', text: line.repeat(12) }), LINE); a = await see(s);
  ok(a.gap <= 1 && !a.more, 'and once focus has left the earlier post the end is followed again', JSON.stringify([a.gap, a.more]));
  // A list that gets taller moves up to its end by itself: that is no scroll of the person's.
  await s.evaluate(() => { document.querySelector('#ch').style.height = '600px'; }); await s.waitForTimeout(200); await s.evaluate((line) => window.ch.add({ by: 'Ana', text: line }), LINE); a = await see(s);
  ok(a.gap <= 1 && !a.more, 'a list that gets taller still follows its end', JSON.stringify([a.gap, a.more]));
  // The browser tells late of a place the list was set to: that word does not let go of an earlier post with focus.
  await s.evaluate(() => { document.querySelectorAll('#ch .rk-post').forEach((x) => x.remove()); for (const text of ['one', 'two']) window.ch.add({ by: 'Ana', text }); }); await s.focus('#ch .rk-chat-log'); await s.keyboard.press('Home');
  const late = await s.evaluate(() => { document.querySelector('#ch .rk-chat-log').dispatchEvent(new Event('scroll')); return window.ch.following; });
  ok(!late, 'a scroll event without a scroll does not let go of an earlier post with focus');
  await s.keyboard.press('End');
  ok(!await s.evaluate(() => window.ch.following), 'focus that goes on to the last post stays in the list: no end is followed');
  // The way back goes once a taller list shows everything, also where it does not scroll for it.
  await s.evaluate((line) => { document.querySelector('#ch').style.height = '300px'; document.querySelectorAll('#ch .rk-post').forEach((x) => x.remove()); for (let i = 0; i < 5; i++) window.ch.add({ by: 'Ana', text: line }); }, LINE);
  await s.focus('#ch .rk-chat-log'); await s.keyboard.press('Home'); await until(s, async () => (await see(s)).top === 0); await s.evaluate(() => new Promise((heard) => { requestAnimationFrame(() => requestAnimationFrame(heard)); })); await s.evaluate((line) => window.ch.add({ by: 'Ana', text: line }), LINE); const low = await see(s);
  await s.evaluate(() => { document.querySelector('#ch').style.height = '800px'; }); await s.waitForTimeout(200); a = await see(s);
  ok(low.more && low.top === 0 && low.gap > 1 && a.gap <= 1 && !a.more, 'once a taller list shows everything, "new · show" goes', JSON.stringify([low.more, low.top, low.gap, a.gap, a.more]));
  const faults = await s.evaluate(() => window.faults);
  ok(!faults.length, 'and no error is raised on the way', faults.join());
  // The window's leaving, told as the browser tells it, takes no focus from the earlier post: the list stays held.
  await s.evaluate((line) => { document.hasFocus = () => false; document.activeElement.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null })); delete document.hasFocus; window.ch.add({ by: 'Ana', text: line.repeat(12) }); }, LINE); const leftAlone = await see(s);
  ok(a.focus === 0 && leftAlone.top === a.top && leftAlone.more, 'a window that is left while focus is on an earlier post leaves the list held', JSON.stringify([a.focus, a.top, leftAlone.top, leftAlone.more]));
  // In a sheet, Escape stops the answer first; held down it goes no further, pressed again it closes the sheet.
  await s.evaluate(() => { const d = document.createElement('dialog'); d.className = 'rk-sheet'; d.id = 'cs'; d.setAttribute('aria-label', 'c'); document.querySelector('.rk').append(d); d.append(document.querySelector('#ch')); document.querySelector('#ch').style.position = 'static'; Rekta.sheet(d); d.showModal(); window.ch.begin({ by: 'Assistant' }); });
  await s.focus('#cs textarea'); await s.keyboard.down('Escape'); await s.keyboard.down('Escape'); await s.keyboard.up('Escape'); await s.waitForTimeout(400);
  const first = await s.evaluate(() => [window.stops, document.querySelector('#cs').open]); await s.keyboard.press('Escape');
  ok(first.join() === '1,true' && await until(s, () => s.evaluate(() => !document.querySelector('#cs').open), 3000), 'in a sheet Escape stops the answer first, held down too, and the next one closes the sheet', JSON.stringify(first));
  await s.close();

  // Every look: rows at one edge, the page's ink, the target size on a phone, no overflow; reduced motion has no fade.
  for (const [scheme, contrast, phone] of [['light', 'no-preference', true], ['dark', 'no-preference', false], ['light', 'more', false], ['dark', 'more', true]]) {
    const q = await open({ colorScheme: scheme, contrast, reducedMotion: 'reduce', ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : {}) }); await make(q);
    const r = await q.evaluate(() => {
      const n = window.ch.begin({ by: 'Assistant' }); n.write('At once.');
      window.ch.add({ by: 'you', text: 'mine' });
      const el = document.querySelector('#ch'), posts = [...el.querySelectorAll('.rk-post')], s = (e) => getComputedStyle(e), root = s(el), b = el.querySelector('form button').getBoundingClientRect(), f = el.querySelector('textarea').getBoundingClientRect();
      return { edges: new Set(posts.flatMap((x) => [...x.children]).map((x) => Math.round(x.getBoundingClientRect().left))).size, grounds: posts.every((x) => s(x).backgroundColor === 'rgba(0, 0, 0, 0)' && s(x).borderRadius === '0px'), ink: posts.every((x) => s(x.querySelector('.rk-post-text')).color === root.color && s(x.querySelector('b')).color === root.color), spans: el.querySelectorAll('.rk-post-text span').length, b: [b.height, b.bottom], f: [f.height, f.bottom], font: parseFloat(s(el.querySelector('textarea')).fontSize), over: document.documentElement.scrollWidth - innerWidth };
    });
    const what = `${scheme}, contrast ${contrast}${phone ? ', phone' : ''}`;
    ok(r.edges === 1 && r.grounds && r.ink, `${what}: every post stands at one edge on the ground, in the same ink`, JSON.stringify(r));
    ok(r.spans === 0, `${what}: under reduced motion words are there at once`, r.spans);
    ok(Math.abs(r.b[0] - r.f[0]) < 1 && Math.abs(r.b[1] - r.f[1]) < 1 && r.over <= 1 && (!phone || (r.b[0] >= 44 && r.font >= 16)), `${what}: field and button share one height`, JSON.stringify(r));
    await q.close();
  }

  // On a phone the finger that reads further up is let be, and the showcase's conversation answers and stops.
  const m = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await make(m); await m.waitForTimeout(400);
  await m.evaluate((line) => { window.ans = window.ch.begin({ by: 'Assistant' }); window.ans.write(line.repeat(6)); }, LINE);
  // Only a DevTools session can send touches that scroll.
  if (browser.browserType().name() === 'chromium') {
    const cdp = await m.context().newCDPSession(m), touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 120, y }] });
    await touch('touchStart', 150); for (let i = 1; i <= 6; i++) { await m.waitForTimeout(30); await touch('touchMove', 150 + i * 20); }
    await m.waitForTimeout(150); const finger = await see(m); await m.evaluate((line) => { window.ans.write(line.repeat(4)); }, LINE); const after = await see(m); await touch('touchEnd');
    ok(finger.gap > 40 && after.top === finger.top && after.more, 'under a finger that reads further up nothing moves', JSON.stringify([finger.gap, finger.top, after.top]));
    await m.evaluate(() => { const l = document.querySelector('#ch .rk-chat-log'); l.scrollTop = l.scrollHeight; }); await until(m, () => m.evaluate(() => window.ch.following));
    await touch('touchStart', 150); await touch('touchMove', 166); for (let y = 167; y <= 196; y++) { await m.waitForTimeout(20); await touch('touchMove', y); }
    await m.waitForTimeout(100); const crept = await see(m); await touch('touchEnd');
    ok(crept.gap > 20, 'a finger that creeps up a pixel at a time moves the list', crept.gap);
  }
  // The same rule in every engine: a made-up finger that is down, and the scrolling it would do set by hand, frame by frame.
  // An engine may round each place to a pixel. This proves that the conversation stops following; it does not prove that the engine scrolls under a real finger.
  for (const step of [20, 1]) {
    await make(m); await m.waitForTimeout(100);
    const [from, up, last, still] = await m.evaluate(async ([px, line]) => {
      const log = document.querySelector('#ch .rk-chat-log'), row = log.lastElementChild, frame = () => new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next)));
      const made = (type, y) => { const e = new Event(type, { bubbles: true, cancelable: true }), at = [{ identifier: 1, target: row, clientX: 120, clientY: y }]; return Object.assign(e, { touches: type === 'touchend' ? [] : at, targetTouches: type === 'touchend' ? [] : at, changedTouches: at }); };
      const answer = window.ch.begin({ by: 'Assistant' }), start = log.scrollTop;
      row.dispatchEvent(made('touchstart', 150));
      for (let n = 1; n <= (px === 1 ? 30 : 6); n++) { row.dispatchEvent(made('touchmove', 150 + n * px)); log.scrollTop -= px; await frame(); answer.write('word '); }
      const held = log.scrollTop; answer.write(line.repeat(4)); await frame(); const end = log.scrollTop;
      row.dispatchEvent(made('touchend', 270)); answer.end();
      return [start, held, end, !window.ch.following && !document.querySelector('#ch .rk-live-more').hidden];
    }, [step, LINE]);
    ok(Math.abs(from - up - (step === 1 ? 30 : 120)) < 6 && Math.abs(last - up) < 1.5 && still, `scrolled up ${step} px a frame under a finger while the answer grows, the list stands`, JSON.stringify([from, up, last, still]));
  }
  await m.close();
  const site = await open(); await site.evaluate(() => { document.querySelector('#talk textarea').focus({ preventScroll: true }); document.querySelector('#talk textarea').value = 'hello'; document.querySelector('#talk form').requestSubmit(); });
  const word = () => site.evaluate(() => { const b = document.querySelector('#talk form button'); return [...b.children].filter((s) => s.style.visibility !== 'hidden').map((s) => s.textContent).join(); });
  ok(await until(site, () => site.evaluate(() => document.querySelector('#talk .rk-post:last-child .rk-post-text').textContent.length > 20), 6000) && await word() === 'stop', 'the showcase answers in a growing post');
  await settled(site); await site.evaluate(() => document.querySelector('#talk form button').click());
  ok(await word() === 'send' && await site.evaluate(() => /the rest is missing/.test(document.querySelector('#talk .rk-post:last-child').textContent)), 'and stops');
  await site.close();
  // Without field-sizing the script measures the field. In Firefox and WebKit the list moves while the field is low for the
  // measurement, and stays there. In Chromium the made-up scrollHeight does both: the field ends more than a row higher than it
  // was measured at, and the list keeps the place it had then.
  for (const lines of [1, 4]) {
    const q = await open(); await make(q);
    await q.evaluate(() => {
      const supports = CSS.supports.bind(CSS); CSS.supports = (...a) => a[0] !== 'field-sizing' && supports(...a);
      const field = document.querySelector('#ch textarea'), log = document.querySelector('#ch .rk-chat-log'), tall = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight');
      field.style.fieldSizing = 'fixed';
      Object.defineProperty(field, 'scrollHeight', { get() { const place = log.scrollTop; log.scrollTop = place - 1; log.scrollTop = place; return tall.get.call(this) + 120; } });
    });
    const at = async () => { const { gap } = await see(q); return [await q.evaluate(() => window.ch.following), gap]; };
    await q.fill('#ch textarea', Array(lines).fill('line').join('\n')); await q.waitForTimeout(200); const typed = await at();
    await q.press('#ch textarea', 'Enter'); await q.waitForTimeout(400); const sent = await at();
    ok([typed, sent].every(([follows, gap]) => follows && gap <= 1), `without field-sizing, typing and sending ${lines} line(s) stays at the end`, JSON.stringify([typed, sent]));
    await q.close();
  }
});

// Parts of about equal time: the longest block first, each to the part with the least so far.
function shareOut(count) {
  const parts = Array.from({ length: count }, () => ({ seconds: 0, names: [] }));
  for (const b of [...blocks].sort((x, y) => y.seconds - x.seconds)) {
    const part = parts.reduce((least, x) => (x.seconds < least.seconds ? x : least));
    part.names.push(b.name); part.seconds += b.seconds;
  }
  return parts;
}
const notOnce = (names) => blocks.map((b) => b.name).filter((name) => names.filter((n) => n === name).length !== 1);

// The parts the workflow runs: 1 to n of n, and together every block exactly once.
function list() {
  const workflow = readFileSync(join(root, '.github/workflows/check.yml'), 'utf8');
  const asked = [...workflow.matchAll(/^ +- node test\/smoke\.mjs --part (\S+)$/gm)].map((m) => m[1]);
  const parts = shareOut(asked.length), wrong = notOnce(parts.flatMap((x) => x.names));
  parts.forEach((x, i) => console.log(`${i + 1}/${parts.length}, about ${Math.round(x.seconds)} s: ${x.names.join(' ')}`));
  if (wrong.length) console.log(`NOT EXACTLY ONCE: ${wrong.join(' ')}`);
  const complete = asked.length > 0 && asked.every((part, i) => part === `${i + 1}/${asked.length}`);
  if (!complete) console.log(`THE WORKFLOW'S PARTS ARE NOT 1 TO n OF n: ${asked.join(' ')}`);
  return complete && !wrong.length;
}

async function runBlocks(names) {
  if (!names.length) throw new Error('no block selected');
  const chosen = names.map((name) => blocks.find((b) => b.name === name) || (() => { throw new Error(`no block is called ${name}`); })());
  ({ chromium } = await import(process.env.PLAYWRIGHT || 'playwright'));
  browser = await chromium.launch();
  const took = [];
  for (const b of chosen) {
    const start = Date.now(), before = passed + failures.length;
    running = b.name;
    try { await b.run(); } catch (e) { failures.push(`${b.name}: BROKEN OFF: ${e.message}`); console.error(e); }
    if (passed + failures.length === before) failures.push(`${b.name}: checked nothing`);
    await Promise.all(browser.contexts().map((c) => c.close()));
    took.push(`${b.name} ${((Date.now() - start) / 1000).toFixed(1)}`);
  }
  await browser.close();
  console.log(`seconds: ${took.join(', ')}`);
  return { passed, failures, errors, ran: names };
}

// Each part in a process of its own. One that ends without its report broke off, and what it said stands above.
async function runParts(count) {
  const reports = await Promise.all(Array.from({ length: count }, (_, i) => new Promise((done) => {
    const part = `${i + 1}/${count}`, child = fork(fileURLToPath(import.meta.url), ['--part', part]);
    let report = { passed: 0, failures: [`part ${part} BROKE OFF`], errors: [], ran: [] };
    child.on('message', (m) => { report = m; });
    child.on('exit', () => done(report));
  })));
  const all = { passed: reports.reduce((n, r) => n + r.passed, 0), failures: reports.flatMap((r) => r.failures), errors: reports.flatMap((r) => r.errors), ran: reports.flatMap((r) => r.ran) };
  const wrong = notOnce(all.ran);
  if (wrong.length) all.failures.push(`not run exactly once: ${wrong.join(' ')}`);
  return all;
}

function finish({ passed: good, failures: failed, errors: thrown }) {
  console.log(`${good} checks passed`);
  if (failed.length) console.log(`FAILED:\n  ${failed.join('\n  ')}`);
  console.log(thrown.length ? `PAGE ERRORS:\n  ${thrown.join('\n  ')}` : 'no page errors');
  return !failed.length && !thrown.length;
}

async function main([how, what = '']) {
  if (how === '--list') return list();
  if (how === '--jobs' && +what > 0) return finish(await runParts(+what));
  const [part, count] = what.split('/').map(Number);
  if (how === '--part' && !(part >= 1 && part <= count)) throw new Error(`no such part: ${what}`);
  if (how && !['--part', '--only'].includes(how)) throw new Error(`unknown: ${how} ${what}`);
  const names = how === '--part' ? shareOut(count)[part - 1].names : how === '--only' ? what.split(',') : blocks.map((b) => b.name);
  const report = await runBlocks(names);
  if (process.send) await new Promise((sent) => process.send(report, sent));
  return finish(report);
}
const good = await main(process.argv.slice(2));
server.close();
process.exit(good ? 0 : 1);
