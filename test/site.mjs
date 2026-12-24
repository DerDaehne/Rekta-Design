#!/usr/bin/env node
// Checks the site in _site/ as GitHub Pages serves it, under a subpath: the cut of site/index.html into pages (every
// section on exactly one topic page, every old address leading to a page, no dead link inside), its two languages (every
// text in both, no English left on a German page, every language link there and back), and with Playwright every page at
// three widths in both themes (nothing sideways, no error, one h1, headings in order, a name on every control), the
// film's start, the size of a page, the remembered language, and that the examples work on the page of their topic.
//   node scripts/build-site.mjs && node test/site.mjs           the cut alone, no dependency
//   PLAYWRIGHT=/path/to/playwright/index.mjs node test/site.mjs --browser [--shots DIR]
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cut } from '../scripts/lib/site-pages.mjs';
import { textsInScript, textsOf } from '../scripts/lib/site-language.mjs';
import { de, same } from '../site/de.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, '_site');
const failures = [];
let passed = 0;
function ok(cond, what, detail = '') { if (cond) passed += 1; else failures.push(`${what}${detail !== '' ? ` (${detail})` : ''}`); }

const pages = readdirSync(out, { recursive: true }).filter((f) => f.endsWith('index.html'));
const read = (f) => readFileSync(join(out, f), 'utf8');
const isGerman = (f) => f.startsWith('de/'), english = pages.filter((f) => !isGerman(f)), german = pages.filter(isGerman);
const reading = english.filter((f) => f !== 'example/index.html'), toRead = pages.filter((f) => !f.endsWith('example/index.html'));
const SECTION = /<section class="rk-sec\b[^"]*" id="([\w-]+)"/g;
const sectionsOf = (html) => [...html.matchAll(SECTION)].map((m) => m[1]);

// The cut: what is in the source is on one page of the reference, and nothing else is.
const source = sectionsOf(readFileSync(join(root, 'site/index.html'), 'utf8')), cutInto = reading.flatMap((f) => sectionsOf(read(f)));
ok(source[0] === 'overview' && source.length > 20, 'the source opens on the place itself', source.join());
ok(source.slice(1).every((id) => cutInto.filter((x) => x === id).length === 1) && cutInto.length === source.length - 1, 'every section of the source stands on exactly one page to read', cutInto.join());
ok(source.slice(1).every((id) => sectionsOf(read(`reference/${id}/index.html`))[0] === id), 'a section is on the page that has its name');
ok(sectionsOf(read('example/index.html')).join() === source.join(), 'the example place holds every section');
{
  // A section nobody told the cut about: it gets a page, a link beside every topic and its address.
  const planted = read('example/index.html').replaceAll('../', '').replace(/( {6}<section class="rk-sec\b[^"]*" id="forms")/, '      <section class="rk-sec" id="planted" aria-labelledby="planted-title">\n<h2 class="rk-group" id="planted-title">New here.</h2><section>inside</section></section>\n$1').replace('<a href="#forms">', '<a href="#planted">planted words</a><a href="#forms">');
  const made = cut(planted, { home: '', shell: '', icons: '' }).pages;
  ok(/<h1[^>]*>Planted words<\/h1>[\s\S]*<section>inside<\/section><\/section><\/article>/.test(made['reference/planted/index.html']) && made['reference/tiles/index.html'].includes('href="../../reference/planted/"') && made['site-moved.js'].includes('"planted":"reference/planted/"'), 'a new section of the source gets its page, its link and its address by itself');
}

// Links: every address in every page leads to a file, and every fragment to an element there.
const PLACES = ['home', 'tokens', 'notes', 'apps'];
for (const f of pages) {
  const html = read(f), dead = [];
  for (const [, to] of html.replace(/<pre[\s\S]*?<\/pre>/g, '').matchAll(/<[a-z][^>]*?\s(?:href|src|poster)="([^"]*)"/g)) {
    if (/^[a-z]+:/.test(to)) continue;
    const [path, hash] = to.split('#'), at = path ? join(dirname(join(out, f)), path) : join(out, f), file = path.endsWith('/') ? join(at, 'index.html') : at;
    if (to.startsWith('/') || !file.startsWith(out) || !existsSync(file) || statSync(file).isDirectory()) { dead.push(to); continue; }
    const id = (hash || '').split(/[/?]/)[0], there = id && file.endsWith('.html') ? readFileSync(file, 'utf8') : '';
    if (id && !there.includes(` id="${id}"`) && !there.includes(`data-rk-place="${id}"`)) dead.push(to);
  }
  ok(!dead.length, `${f}: every link inside the site leads somewhere`, dead.join(' '));
  const foreign = [...html.matchAll(/<(?:link(?! rel="(?:canonical|alternate)")|script|img|video|source)\b[^>]*?(?:href|src|poster)="(https?:)?\/\/[^"]*"/g)].map((m) => m[0]);
  ok(!foreign.length, `${f}: takes nothing from another server`, foreign.join(' '));
}

// The addresses of the single page the site was until 0.7.1.
const OLD = ['roots', 'principles', 'colour', 'typography', 'tiles', 'panorama', 'motion', 'sound', 'lists', 'desktop', 'feedback', 'live-undo', 'navigation', 'forms', 'inputs', 'data', 'look', 'accessibility', 'icons', 'shell', 'system', 'platforms', 'start'];
const leadsTo = (hash, at = '') => {
  let to = null;
  new Function('location', 'addEventListener', read(`${at}site-moved.js`))({ hash, replace: (x) => { to = x; } }, () => {});
  return to;
};
ok(leadsTo('#tiles') === leadsTo('#tiles', 'de/') && leadsTo('#tokens/accent', 'de/') === 'example/#tokens/accent', 'and on the German home page to the German ones');
for (const id of OLD) ok(leadsTo(`#${id}`) === `reference/${id}/` && existsSync(join(out, 'reference', id, 'index.html')), `the old address #${id} leads to its page`, leadsTo(`#${id}`));
ok(leadsTo('#tokens/accent') === 'example/#tokens/accent' && leadsTo('#notes') === 'example/#notes' && leadsTo('#apps') === 'example/#apps', 'the old addresses of the places lead into the example');
ok(['', '#', '#overview', '#begin', '#constructor'].every((h) => leadsTo(h) === null), 'what the home page has, or nobody knows, stays there');
ok(!OLD.concat(PLACES).some((id) => read('index.html').includes(` id="${id}"`)), 'no part of the home page takes an old address');

// Two languages: the same pages in both, no text in one alone, no English on a German page.
// Everyday English no German sentence holds. ("in", "was", "so", "an", "die", "war" are German too.)
const ENGLISH = /\b(the|and|with|your|you|this|that|from|which|its|are|has|have|when|what|they|into|every|nothing|something|copied|shown|opens|press|selected)\b/i;
const isSame = (text) => /^[\d.,× ]+(ms|px)?$/.test(text) || same.some((s) => (s instanceof RegExp ? s.test(text) : s.toLowerCase() === text.toLowerCase()));
const wordsOf = (f) => [...new Set(textsOf(read(f).replace(/<a class="go"[^>]*hreflang[\s\S]*?<\/a>/g, '')))].map((text) => text.replace(/ · Rekta Design$/, '')).filter((text) => !isSame(text));
ok(german.length === english.length && english.every((f) => existsSync(join(out, 'de', f)) && sectionsOf(read(`de/${f}`)).join() === sectionsOf(read(f)).join()), 'every page stands in both languages, with the same sections', `${english.length} ${german.length}`);
for (const f of english) {
  const before = new Set(wordsOf(f)), after = wordsOf(`de/${f}`);
  const left = after.filter((text) => before.has(text) || ENGLISH.test(text.replace(/\((docs\/|segment)[^)]*\)/g, '')));
  ok(after.length > 5 && !left.length, `de/${f}: no English is left in its texts`, left.slice(0, 5).join(' | '));
}
{
  // A German text nobody shows has lost its English: its longest stretch of plain words must stand somewhere in de/.
  const shown = readdirSync(join(out, 'de'), { recursive: true }).filter((f) => /\.(html|js|webmanifest)$/.test(f)).map((f) => read(`de/${f}`)).join('\n').replaceAll('\\', '');
  const plain = (text) => text.split(/<\/?\d+\/?>|\{+[^}]*\}+/).sort((a, b) => b.length - a.length)[0];
  const lost = Object.values(de).filter((text) => !shown.toLowerCase().includes(plain(text).toLowerCase()));
  ok(!lost.length, 'every German text in site/de.mjs is shown somewhere', lost.slice(0, 5).join(' | '));
  const wordsIn = (file) => JSON.parse(/window\.siteWords = (.*);/.exec(read(file))[1]), words = { ...wordsIn('de/site-words.js'), ...wordsIn('de/pages-words.js') };
  const unsaid = ['site.js', 'pages.js'].flatMap((f) => textsInScript(readFileSync(join(root, 'site', f), 'utf8'))).filter((text) => !words[text] && !isSame(text));
  ok(Object.keys(words).length > 300 && !unsaid.length, 'every text a script shows has its German', unsaid.slice(0, 5).join(' | '));
}
{
  // A sentence in a script that does not go through tx`…` would stay English.
  const sentence = /(?<![a-z])'[A-Za-z][a-z]*,?( [A-Za-z“][\w“”’]*[,:]?){2,}[.?…]?'/g;
  const bare = ['site.js', 'pages.js'].flatMap((f) => [...readFileSync(join(root, 'site', f), 'utf8').replace(/^\s*\/\/.*$/gm, '').matchAll(sentence)].map(([text]) => text));
  ok(!bare.length, 'no script shows a sentence past the translation', bare.join(' | '));
}
for (const f of pages) {
  const html = read(f), links = [...html.matchAll(/<a\b[^>]*href="([^"]*)" hreflang="(\w\w)" lang="(\w\w)">(\w+)<\/a>/g)], [, to, lang, spoken, word] = links[0] ?? [];
  const other = isGerman(f) ? f.slice(3) : `de/${f}`, there = to && join(out, dirname(f), to, 'index.html');
  ok(links.length === 1 && there === join(out, other) && existsSync(there) && lang === spoken && word === (isGerman(f) ? 'english' : 'deutsch') && lang === (isGerman(f) ? 'en' : 'de'), `${f}: one link to the same page in the other language`, `${links.length} ${to}`);
  const address = (page) => `https://rekta.design/${page.replace(/index\.html$/, '')}`, plain = isGerman(f) ? other : f;
  const told = [...html.matchAll(/<link rel="alternate" hreflang="([\w-]+)" href="([^"]*)">/g)].map((m) => `${m[1]} ${m[2]}`).join();
  ok(html.includes(`<html lang="${isGerman(f) ? 'de' : 'en'}"`) && html.includes(`<link rel="canonical" href="${address(f)}">`) && told === `en ${address(plain)},de ${address(`de/${plain}`)},x-default ${address(plain)}`, `${f}: says its language and where the other one is`, told);
}
for (const f of german) {
  const silent = [...read(f).matchAll(/<a\b[^>]*href="https:\/\/github\.com\/[^"]*(?:#|\/blob\/|\/tree\/)[^"]*"[^>]*>([\s\S]*?)<\/a>/g)].filter(([, words]) => !words.includes('englisch'));
  ok(!silent.length, `${f}: a link to a document in English says so`, silent.map((m) => m[1]).join(' | '));
}

if (process.argv.includes('--browser')) await inTheBrowser();
console.log(`${passed} checks passed`);
if (failures.length) console.log(`FAILED:\n  ${failures.join('\n  ')}`);
process.exit(failures.length ? 1 : 0);

async function inTheBrowser() {
  const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
  const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
  if (shots) mkdirSync(shots, { recursive: true });
  const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
  const server = createServer((req, res) => {
    const path = decodeURIComponent(req.url.split('?')[0]);
    let file = join(out, path.replace(/^\/Rekta-Design/, ''));
    if (!path.startsWith('/Rekta-Design/') || !existsSync(file)) { res.writeHead(404).end(); return; }
    if (statSync(file).isDirectory()) {
      if (!path.endsWith('/')) { res.writeHead(301, { location: `${path}/` }).end(); return; }
      file = join(file, 'index.html');
    }
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
    createReadStream(file).pipe(res);
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.on('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/Rekta-Design/`;
  const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

  async function open(path, { errors = [], requests = [], ...opts } = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', serviceWorkers: 'block', ...opts }), p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    p.on('requestfailed', (r) => { if (!r.url().endsWith('.mp4')) errors.push(`failed: ${r.url()}`); });
    p.on('request', (r) => requests.push(r.url()));
    p.close = () => ctx.close();
    await p.goto(base + path);
    await p.waitForLoadState('load');
    return p;
  }
  const until = async (p, cond, arg) => p.waitForFunction(cond, arg, { timeout: 10000 }).then(() => true, () => false);

  // What a page is, whatever its width: read in the page.
  const look = () => {
    const shown = (el) => el.checkVisibility({ visibilityProperty: true }) && !el.closest('[inert]');      // an example phone's screen has a title of its own
    const levels = [...document.querySelectorAll('h1, h2, h3, h4')].filter(shown).map((h) => +h.tagName[1]);
    const unnamed = [...document.querySelectorAll('a[href], button, input, select, textarea, video')].filter(shown).filter((el) => {
      const by = (el.getAttribute('aria-labelledby') || '').split(' ').map((id) => document.getElementById(id)?.textContent || '').join('');
      return !(el.getAttribute('aria-label') || by || el.textContent.trim() || [...(el.labels || [])].map((l) => l.textContent).join('').trim() || el.title || el.querySelector('img[alt]:not([alt=""])'));
    }).map((el) => el.outerHTML.slice(0, 80));
    const wide = document.documentElement.scrollWidth - innerWidth;
    const over = [...document.querySelectorAll('.ref article *, .thought *, .open *, .site-top *')].filter(shown).filter((el) => el.getBoundingClientRect().right > innerWidth + 1 && !el.closest('.rk-table-wrap, pre, .rk-pivot, [role=region], .rk-chart, .rk-facets, .screen, .rk-virtual, .phone')).map((el) => el.outerHTML.slice(0, 70));
    return { h1: levels.filter((l) => l === 1).length, skips: levels.some((l, i) => i && l > levels[i - 1] + 1) ? levels.join('') : '', unnamed, wide, over: over.slice(0, 3), dark: getComputedStyle(document.body).backgroundColor, reached: document.documentElement.scrollHeight > innerHeight };
  };
  // The texts a German page shows once its scripts have run, code and names apart.
  const englishLeft = (english) => {
    const found = [], pattern = new RegExp(english, 'i'), closed = 'code, pre, kbd, script, style, [lang=en]';
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) if (!walk.currentNode.parentElement.closest(closed)) found.push(walk.currentNode.data);
    for (const el of document.querySelectorAll('[aria-label], [title], [alt], [placeholder], [data-rk-tip]')) for (const name of ['aria-label', 'title', 'alt', 'placeholder', 'data-rk-tip']) found.push(el.getAttribute(name) || '');
    return found.filter((text) => pattern.test(text)).map((text) => text.trim().slice(0, 90));
  };
  // A tile's words stay on it, also the longer ones; the example's too.
  const spilled = () => [...document.querySelectorAll('.rk-tile .rk-stat b, .rk-tile .rk-stat > span, .rk-tile-word')].filter((el) => {
    const words = document.createRange(), tile = el.closest('.rk-tile').getBoundingClientRect();
    words.selectNodeContents(el);
    return el.checkVisibility() && (words.getBoundingClientRect().right > tile.right + 1 || words.getBoundingClientRect().left < tile.left - 1);
  }).map((el) => el.textContent);
  for (const path of ['example/', 'de/example/']) for (const width of [390, 1440]) {
    const p = await open(path, { viewport: { width, height: 900 } });
    await p.waitForTimeout(1200);
    const out = await p.evaluate(spilled);
    ok(!out.length, `${path} ${width}: every word stays on its tile`, out.join(' | '));
    await p.close();
  }
  for (const f of toRead) {
    const path = f.replace(/index\.html$/, ''), name = path.replaceAll('/', '-').replace(/-$/, '') || 'home';
    for (const width of [390, 768, 1440]) {
      for (const colorScheme of ['light', 'dark']) {
        const errors = [], p = await open(path, { errors, viewport: { width, height: 900 }, colorScheme });
        await p.waitForTimeout(250);
        const r = await p.evaluate(look), at = `${path || '/'} ${width} ${colorScheme}`;
        ok(!errors.length, `${at}: no error`, errors.slice(0, 3).join(' | '));
        ok(r.wide <= 0 && !r.over.length, `${at}: nothing stands out sideways`, `${r.wide} ${r.over.join(' ')}`);
        ok(r.dark === (colorScheme === 'dark' ? 'rgb(27, 25, 22)' : 'rgb(250, 248, 244)'), `${at}: the theme is the system's`, r.dark);
        if (colorScheme === 'light') ok(r.h1 === 1 && !r.skips && !r.unnamed.length, `${at}: one h1, headings in order, a name on every control`, JSON.stringify(r));
        if (isGerman(f)) ok(!(await p.evaluate(englishLeft, ENGLISH.source)).length, `${at}: shows no English`, (await p.evaluate(englishLeft, ENGLISH.source)).slice(0, 5).join(' | '));
        if (shots) await p.screenshot({ path: join(shots, `${name}-${width}-${colorScheme}.png`), fullPage: true });
        await p.close();
      }
    }
    // Zoomed to 200 %, a window of 1280 is 640 wide.
    const zoomed = await open(path, { viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 }), z = await zoomed.evaluate(look);
    ok(z.wide <= 0 && !z.over.length, `${path || '/'}: nothing stands out sideways at 200 %`, `${z.wide} ${z.over.join(' ')}`);
    await zoomed.close();
  }

  // What a visit to a page brings over the wire, compressed as the host does, without the film.
  const { gzipSync } = await import('node:zlib');
  for (const path of ['', 'shell/', 'reference/', 'reference/system/', 'reference/icons/', 'de/', 'de/shell/', 'de/reference/', 'de/reference/system/']) {
    const requests = [], p = await open(path, { requests, reducedMotion: 'reduce' });
    await p.waitForTimeout(400);
    for (let y = 0; y < 8000; y += 700) { await p.evaluate((to) => scrollTo(0, to), y); await p.waitForTimeout(40); }
    const files = [...new Set(requests)].filter((u) => u.startsWith(base)).map((u) => join(out, new URL(u).pathname.replace('/Rekta-Design', ''))).map((f) => (statSync(f).isDirectory() ? join(f, 'index.html') : f));
    const size = files.reduce((sum, f) => sum + (/\.(html|css|js|svg|json|webmanifest)$/.test(f) ? gzipSync(readFileSync(f)).length : statSync(f).size), 0);
    ok(size < 300 * 1024 && !files.some((f) => f.endsWith('.mp4')), `${path || '/'}: under 300 kB, and no film under reduced motion`, `${Math.round(size / 1024)} kB`);
    console.log(`${path || '/'}: ${Math.round(size / 1024)} kB over the wire`);
    await p.close();
  }

  // The film: once, silent, by itself; a still picture under reduced motion; sound on request. Some builds of Chromium
  // cannot decode it: there only its page is checked, and the run says so.
  const probe = await open('shell/', { reducedMotion: 'reduce' }), plays = await probe.evaluate(() => document.createElement('video').canPlayType('video/mp4; codecs="avc1.640028"') !== '');
  await probe.close();
  if (!plays) console.log('the film was not played: this Chromium has no H.264');
  if (plays) {
    const p = await open('shell/', { reducedMotion: 'no-preference' });
    ok(await until(p, () => { const v = document.querySelector('video'); return !v.paused && v.muted && !v.loop && !v.autoplay; }), 'the film starts by itself, silent');
    await p.click('[data-sound]');
    ok(await until(p, () => !document.querySelector('video').muted && document.querySelector('[data-sound]').textContent === 'sound off'), 'sound comes on request');
    await p.evaluate(() => { document.querySelector('video').playbackRate = 8; });
    ok(await until(p, () => document.querySelector('video').paused && document.querySelector('[data-play]').textContent === 'play again'), 'at its end it stands still and offers to play again');
    await p.close();
    const s = await open('shell/', { reducedMotion: 'reduce' });
    await s.waitForTimeout(600);
    ok(await s.evaluate(() => { const v = document.querySelector('video'); return v.paused && v.readyState === 0; }) && (await s.textContent('[data-play]')) === 'play the film', 'under reduced motion the still picture stands, and nothing is loaded');
    await s.focus('[data-play]'); await s.keyboard.press('Enter');
    ok(await until(s, () => !document.querySelector('video').paused), 'and Enter on its button plays it');
    await s.close();
  }

  // The film speaks the page's language.
  for (const [path, end] of [['shell/', 'en'], ['de/shell/', 'de']]) {
    const p = await open(path, { reducedMotion: 'reduce' }), film = await p.evaluate(() => { const v = document.querySelector('video'); return `${v.poster} ${v.src || v.querySelector('source').src}`; });
    ok(new RegExp(`poster-${end}\\.webp .*rekta-film-${end}\\.mp4$`).test(film), `${path}: the film and its still picture are in the page's language`, film);
    await p.close();
  }

  // The language: nobody is sent anywhere on a first visit; a choice is kept, on the same page and place.
  {
    const p = await open('reference/tiles/', { locale: 'de-DE' });
    ok(p.url() === `${base}reference/tiles/`, 'a first visit stays where it was sent, whatever the browser speaks', p.url());
    await p.click('a[hreflang=de]');
    ok(await until(p, () => location.pathname.endsWith('/de/reference/tiles/') && document.documentElement.lang === 'de'), 'the link leads to the same page in German', p.url());
    await p.goto(`${base}shell/`);
    ok(await until(p, () => location.pathname.endsWith('/de/shell/')), 'from then on an English address opens in German', p.url());
    await p.click('a[hreflang=en]');
    ok(await until(p, () => /Design\/shell\/$/.test(location.pathname)), 'and back', p.url());
    await p.goto(`${base}de/`);
    ok(await until(p, () => location.pathname === '/Rekta-Design/'), 'which is kept too', p.url());
    await p.goto(`${base}example/?q=tile#tokens/accent`); await p.evaluate(() => document.querySelector('a[hreflang=de]').click());
    ok(await until(p, () => location.pathname.endsWith('/de/example/') && location.search === '?q=tile' && location.hash === '#tokens/accent'), 'a place inside a page and its query are kept across the languages', p.url());
    await p.goto(`${base}de/shell/`);
    const [tab] = await Promise.all([p.context().waitForEvent('page'), p.click('a[hreflang=en]', { button: 'middle' })]);
    // The new tab starts on about:blank, whose load has long happened.
    await tab.waitForURL((u) => u.href !== 'about:blank');
    await tab.waitForLoadState('load');
    ok(tab.url() === `${base}shell/`, 'a language link opened in a new tab stays in its language', tab.url());
    await p.close();
  }

  // Old addresses, in a real browser.
  {
    const p = await open('#tiles');
    ok(await until(p, () => location.pathname.endsWith('/reference/tiles/')), 'an old address opens the page of its topic', p.url());
    const t = await open('#tokens/accent');
    ok(await until(t, () => location.pathname.endsWith('/example/') && location.hash === '#tokens/accent' && !document.querySelector('[data-rk-place=tokens]').hidden), 'the address of a token opens it in the example', t.url());
    await p.close(); await t.close();
  }

  // The live examples on the pages to read.
  {
    const errors = [], home = await open('', { errors });
    await home.click('[data-build]'); await home.click('[data-arrive]');
    ok(await until(home, () => document.querySelector('#builds b').textContent === '13' && document.querySelectorAll('#arrivals li').length === 2), 'home: a build is counted, a line arrives');
    for (const b of await home.$$('[data-tone]')) await b.click();
    ok((await home.textContent('[data-value=bg]')) === '#faf8f4', 'home: the values are the theme\'s', await home.textContent('[data-value=bg]'));
    await home.emulateMedia({ colorScheme: 'dark' });
    ok(await until(home, () => document.querySelector('[data-value=bg]').textContent === '#1b1916'), 'home: they change with it');

    const topic = (id, opts = {}) => open(`reference/${id}/`, { errors, ...opts });
    const tiles = await topic('tiles');
    await tiles.click('#tile-pin'); await tiles.click('#tile-presses');
    ok(await tiles.evaluate(() => document.querySelectorAll('[data-pinned]').length === 1 && document.querySelector('#press-sheet').open), 'tiles: a tile is pinned, a button tile opens its sheet');
    ok((await tiles.textContent('#seen-n')) === '2', 'tiles: this page counts among the sections seen', await tiles.textContent('#seen-n'));
    const colour = await topic('colour');
    ok(await until(colour, () => /^\d+\.\d:1$/.test(document.querySelector('.pairs [data-ratio]').textContent)), 'colour: contrast is measured live');
    const lists = await topic('lists');
    ok(!(await lists.isVisible('#bar')), 'lists: the app bar is away while it carries nothing');
    await lists.click('#comp-body tr:nth-child(1)'); await lists.click('#comp-body tr:nth-child(2)', { modifiers: ['Control'] });
    ok(await until(lists, () => document.querySelector('#bar').checkVisibility() && /2/.test(document.querySelector('.rk-ab-count').textContent)), 'lists: it comes with a selection');
    await lists.click('#sel-archive');
    ok(await until(lists, () => /54|2 archived/.test(document.querySelector('#comp-facts').textContent) && document.querySelector('.rk-toast')), 'lists: rows are archived, and a toast offers them back', await lists.textContent('#comp-facts'));
    const feedback = await topic('feedback');
    await feedback.click('#f-event');
    ok(await until(feedback, () => document.querySelector('.rk-toast')?.checkVisibility()), 'messages: a toast stands');
    const motion = await topic('motion');
    await motion.click('a[href="#notes"]');
    ok(await until(motion, () => !document.querySelector('[data-rk-place=notes]').hidden && document.querySelector('[data-rk-place=home]').hidden), 'motion: a place turns');
    await motion.keyboard.press('Escape');
    ok(await until(motion, () => !document.querySelector('[data-rk-place=home]').hidden), 'motion: and Escape turns back');
    const live = await topic('live-undo');
    await live.click('#ag-run');
    ok(await until(live, () => document.querySelector('#ag-task')?.checkVisibility()), 'live and undo: a program at work stands in the app bar');
    const data = await topic('data');
    ok(await data.evaluate(() => document.querySelectorAll('#chart-line svg, #chart-bars svg').length >= 2), 'data: the charts are drawn');
    const inputs = await topic('inputs');
    await inputs.fill('#b-value', '77');
    ok(await until(inputs, () => document.querySelector('#built .rk-stat b').textContent === '77'), 'fields: the builder changes its tile');
    const look = await topic('look');
    await look.evaluate(() => document.querySelector('input[name=theme][value=dark]').click());
    ok(await until(look, () => document.documentElement.dataset.theme === 'dark'), 'themes: a choice is taken');
    await look.goto(base);
    ok(await look.evaluate(() => document.documentElement.dataset.theme === 'dark'), 'themes: and every page keeps it');
    const system = await topic('system');
    await system.click('input[name=desk-ground][value=sky]', { force: true });
    ok(await until(system, () => /sky\.webp/.test(getComputedStyle(document.querySelector('#screen')).backgroundImage)), 'the parts of a shell: the desktop takes its picture');
    await system.keyboard.press('Control+k'); await system.keyboard.type('sparkl'); await system.keyboard.press('Escape'); await system.keyboard.press('Escape');
    await system.keyboard.press('Control+k'); await system.keyboard.type('forms'); await system.keyboard.press('Enter');
    ok(await until(system, () => location.pathname.endsWith('/reference/forms/')), 'Ctrl+K goes from topic to topic', system.url());
    const listen = await open('de/reference/lists/', { errors });
    await listen.click('#comp-body tr:nth-child(1)'); await listen.click('#comp-body tr:nth-child(2)', { modifiers: ['Control'] }); await listen.click('#sel-archive');
    ok(await until(listen, () => /2 archiviert/.test(document.querySelector('#comp-facts').textContent) && /archiviert.*rückgängig/s.test(document.querySelector('.rk-toast')?.textContent)), 'in German, lists answer in German', await listen.textContent('#comp-facts'));
    ok(!(await listen.evaluate(englishLeft, ENGLISH.source)).length, 'and leave no English behind', (await listen.evaluate(englishLeft, ENGLISH.source)).join(' | '));
    const shell = await topic('shell', { serviceWorkers: 'allow' });
    ok(await until(shell, () => document.querySelector('#pwa-offline').textContent === 'yes'), 'an installed app: the site is ready for offline', await shell.textContent('#pwa-offline'));
    await shell.context().setOffline(true);
    await shell.goto(`${base}reference/tiles/`); await shell.goto(`${base}example/`);
    ok(await until(shell, () => document.querySelector('#pan .rk-sec')), 'and its pages open without a connection');
    await shell.goto(`${base}de/reference/tiles/`);
    ok(await until(shell, () => document.documentElement.lang === 'de' && document.querySelector('#tiles')), 'the German ones too');
    ok(!errors.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e)).length, 'none of it makes an error', errors.slice(0, 4).join(' | '));
  }
  await browser.close();
  server.close();
}
