#!/usr/bin/env node
// Plain Node, no dependencies. Builds the showcase site from site/ and the dist/ files it runs on. Like the docs, the
// site takes its numbers from the tokens at build time: {{token-name}} becomes the token's value ({{token-name|px}}
// in px at the default text size), and
// <!--@block--> becomes generated markup (status tiles, swatches, contrast pairs, the type scale, the token data).
//
//   node scripts/build-site.mjs                  runs the build, then writes _site/: the home page, shell/ and
//                                                reference/ (a page per section of site/index.html, cut by
//                                                lib/site-pages.mjs), example/ (site/index.html whole, a panorama to
//                                                use), beside dist/rekta.* and dist/fonts/; the same pages again
//                                                under de/, in German (site/de.mjs, lib/site-language.mjs)
//   node scripts/build-site.mjs --single FILE    also writes the example as one self-contained page (styles, fonts and scripts
//                                                inline, no <html>/<head>/<body> wrapper) for hosts that take a single
//                                                file, such as an artifact
//   node scripts/build-site.mjs --serve          then serves _site/ on http://127.0.0.1:4199 (Ctrl+C to stop)

import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, createReadStream, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGUAGE_LINK, germanHtml, germanPage, speaker, textsInScript, withLanguages } from './lib/site-language.mjs';
import { cut, only, restScript, toRoot } from './lib/site-pages.mjs';
import * as german from '../site/de.mjs';
import { buildDist, buildTokensJson, cssValue, deprecatedTokens, loadIcons, loadSound, loadTokens, tokenName, walk } from './build.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, '_site');
const dist = join(root, 'dist');
const site = join(root, 'site');

const version = buildDist();
const tokens = loadTokens();

// Every token as data: name, group, value (light, or comfortable), alt (dark, or compact), description, path.
const GROUP = { color: 'colour', typography: 'type', spacing: 'space', radius: 'radius', size: 'size', density: 'density', motion: 'motion', timing: 'timing', layer: 'layer', window: 'window', breakpoint: 'breakpoint' };
function tokenData() {
  const out = new Map();
  const add = (path, token, base, alt) => {
    const name = tokenName(path), entry = out.get(name) || { name, group: GROUP[path[0]], path: base, description: token.$description || '' };
    const v = cssValue(tokens, path, token);
    if (alt) { entry.alt = v; entry.altLabel = alt; } else entry.value = v;
    out.set(name, entry);
  };
  walk(tokens.color.light, ['color', 'light'], (p, t) => add(p, t, `color.*.${p.slice(2).join('.')}`));
  walk(tokens.color.dark, ['color', 'dark'], (p, t) => add(p, t, `color.*.${p.slice(2).join('.')}`, 'dark'));
  walk(tokens.density.comfortable, ['density', 'comfortable'], (p, t) => add(p, t, `density.*.${p.slice(2).join('.')}`));
  walk(tokens.density.compact, ['density', 'compact'], (p, t) => add(p, t, `density.*.${p.slice(2).join('.')}`, 'compact'));
  for (const g of ['typography', 'spacing', 'radius', 'size', 'motion', 'timing', 'layer', 'window', 'breakpoint']) walk(tokens[g], [g], (p, t) => add(p, t, p.join('.')));
  return [...out.values()];
}
const data = tokenData();
const gone = deprecatedTokens(tokens);
const byName = new Map(data.map((t) => [t.name, t]));
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const WORD = { info: 'active', success: 'done', warning: 'waiting', error: 'failed' };
const blocks = {
  status: () => ['info', 'success', 'warning', 'error'].map((st, i) => `<div class="rk-tile" data-status="${st}" style="--rk-i:${i}"><span class="rk-tile-word">${WORD[st]}</span>`
    + `<span class="rk-stat"><b data-ratio="text-primary status-${st}-tile">–</b><span>primary text on ${st}</span></span>`
    + `<span class="rk-meta">${byName.get(`status-${st}-tile`).value} · ${byName.get(`status-${st}-tile`).alt}</span></div>`).join('\n'),
  swatches: () => `<ul class="swatches">${['bg', 'surface', 'text-primary', 'text-quiet', 'text-faint', 'line', 'accent', 'focus', 'disabled'].map((n) => {
    const t = byName.get(n), v = t.value.startsWith('var(') ? 'text-primary' : t.value, a = t.alt.startsWith('var(') ? 'text-primary' : t.alt;
    return `<li><span class="swatch" style="background:var(--rk-${n})"></span><code>${n}</code><span class="rk-meta">${esc(v)} · ${esc(a)}</span></li>`;
  }).join('')}</ul>`,
  pairs: () => `<table class="rk-table pairs"><thead><tr><th scope="col">pair</th><th scope="col" class="rk-num">needs</th><th scope="col" class="rk-num">now</th></tr></thead><tbody>${[
    ['text-primary', 'bg', 4.5], ['text-primary', 'surface', 4.5], ['text-quiet', 'bg', 4.5], ['text-quiet', 'surface', 4.5],
    ['text-faint', 'bg', 3], ['focus', 'bg', 3], ['on-accent', 'accent', 4.5],
  ].map(([fg, bg, min]) => `<tr><th scope="row"><code>${fg}</code> on <code>${bg}</code></th><td class="rk-num">${min}:1</td><td class="rk-num"><b data-ratio="${fg} ${bg}" data-min="${min}">–</b></td></tr>`).join('')}</tbody></table>`,
  typescale: () => `<ul class="rk-rows scale">${data.filter((t) => t.group === 'type' && t.name.startsWith('font-size-') && !gone.has(t.name)).map((t) => `<li><span class="scale-sample" style="font-size:var(--rk-${t.name})">Rekta</span><span><code>${t.name.slice(10)}</code> <span class="rk-meta">${esc(t.value)}</span></span></li>`).join('')}</ul>`,
  'tokens-data': () => `<script type="application/json" id="tokens-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`,
  // Every theme and the named accents, resolved as rekta.tokens.json has them: what rekta.color.js measures against.
  'themes-data': () => { const j = buildTokensJson(tokens, version); return `<script type="application/json" id="themes-data">${JSON.stringify({ themes: j.themes, accents: j.accents })}</script>`; },
  'sound-data': () => `<script type="application/json" id="sound-data">${JSON.stringify(loadSound())}</script>`,
  // The icon sprite inline, so <use href="#rk-i-NAME"> works in the page and in the single-file build alike.
  icons: () => readFileSync(join(dist, 'rekta.icons.svg'), 'utf8').trim().replace('<svg ', '<svg aria-hidden="true" '),
  'icon-gallery': () => `<ul class="icon-gallery">${Object.keys(loadIcons()).map((n) => `<li><svg class="rk-icon" aria-hidden="true"><use href="#rk-i-${n}"/></svg><code>${n}</code></li>`).join('')}</ul>`,
};
const expand = (text) => text.replace(/<!--@([\w-]+)-->/g, (_, n) => { if (!blocks[n]) throw new Error(`unknown block <!--@${n}-->`); return blocks[n](); });
// The numbers come last, after the cut and the translation: a text names its token, so a new value needs no new German.
function withNumbers(text) {
  return text.replace(/\{\{([\w-]+)(\|px)?\}\}/g, (_, n, px) => {
      if (n === 'version') return version;
      const t = byName.get(n);
      if (!t) throw new Error(`unknown token {{${n}}}`);
      return esc(px ? t.value.replace(/(-?[\d.]+)rem\b/g, (m, v) => `${+v * 16}px`) : t.value);
    });
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const read = (f) => expand(readFileSync(join(site, f), 'utf8')), showcase = read('index.html');
const write = (f, content) => { mkdirSync(dirname(join(out, f)), { recursive: true }); writeFileSync(join(out, f), content); };
const writePage = (f, html, lang) => write(f, withNumbers(withLanguages(html, f.replace(/^de\//, ''), lang)));
const { pages, rest } = cut(showcase, { home: read('pages/home.html'), shell: read('pages/shell.html'), icons: blocks.icons() });
pages['example/index.html'] = toRoot(only(showcase, 'place'), '../');
write('site-rest.js', restScript(withNumbers(rest)));

// Every page twice: as it is, and in German under de/. A text without its German stays English and is named here; test/site.mjs fails on it.
const missing = new Set(), say = speaker(german, missing);
for (const [f, content] of Object.entries(pages)) {
  if (!f.endsWith('.html')) { write(f, content); write(`de/${f}`, content); continue; }
  writePage(f, content, 'en');
  writePage(`de/${f}`, germanPage(content, say), 'de');
}
write('de/site-rest.js', restScript(withNumbers(germanHtml(rest, say))));
for (const script of ['site', 'pages']) {      // a page loads the words of its own script alone
  const texts = [...new Set(textsInScript(readFileSync(join(site, `${script}.js`), 'utf8')))];
  write(`de/${script}-words.js`, `/* Written by build-site.mjs: the German of what ${script}.js shows (site/de.mjs). */
window.siteWords = ${JSON.stringify(Object.fromEntries(texts.map((text) => [text, say(text)]).filter(([text, words]) => words !== text)))};
`);
}
const manifest = JSON.parse(readFileSync(join(site, 'manifest.webmanifest'), 'utf8'));
write('de/manifest.webmanifest', JSON.stringify({ ...manifest, lang: 'de', description: say(manifest.description), icons: manifest.icons.map((i) => ({ ...i, src: `../${i.src}` })) }, null, 2));
if (missing.size) console.warn(`site/de.mjs lacks ${missing.size} texts:\n  ${[...missing].join('\n  ')}`);
for (const f of ['img', 'film']) cpSync(join(site, f), join(out, f), { recursive: true });
for (const f of readdirSync(site)) {
  if (/\.(css|js|png|svg|webp|webmanifest)$/.test(f) && f !== 'sw.js') copyFileSync(join(site, f), join(out, f));
}
for (const f of readdirSync(dist)) if (f.startsWith('rekta.')) copyFileSync(join(dist, f), join(out, f));
// A visitor downloads the stylesheet's rules, not its comments: they are half of it on the wire. Its first line stays.
const [title, ...rules] = readFileSync(join(dist, 'rekta.css'), 'utf8').split('\n');
write('rekta.css', `${title}\n${rules.join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*\n/g, '\n')}`);
cpSync(join(dist, 'fonts'), join(out, 'fonts'), { recursive: true });
// The service worker caches every file of the site but the film, a page under the address people open; its version is a hash of them, so each change makes a new one.
const files = [];
(function list(dir, rel) { for (const f of readdirSync(dir).sort()) { const p = join(dir, f); if (statSync(p).isDirectory()) list(p, `${rel}${f}/`); else files.push(`${rel}${f}`); } }(out, ''));
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(join(out, f)));
writeFileSync(join(out, 'sw.js'), readFileSync(join(site, 'sw.js'), 'utf8').replace('__RK_VERSION__', `${version}-${hash.digest('hex').slice(0, 10)}`).replace('__RK_FILES__', JSON.stringify(['./', ...files.filter((f) => !f.startsWith('film/')).map((f) => f.replace(/\/index\.html$/, '/'))])));
console.log(`✓ _site/ written (Rekta Design ${version} showcase)`);

const single = process.argv.indexOf('--single');
if (single > 0) {
  const target = process.argv[single + 1];
  if (!target) throw new Error('--single needs a file name');
  const html = withNumbers(only(showcase, 'single')).replaceAll(LANGUAGE_LINK, '');
  const read = (f) => readFileSync(join(out, f), 'utf8');
  const fonts = read('rekta.fonts.css').replace(/url\(fonts\/([\w.-]+)\)/g, (_, f) => `url(data:font/woff2;base64,${readFileSync(join(out, 'fonts', f)).toString('base64')})`);
  const style = (f) => {
    const css = f === 'rekta.fonts.css' ? fonts : read(f);
    if (/<\/style/i.test(css)) throw new Error(`${f} contains a closing style tag`);
    return `<style>\n${css}</style>`;
  };
  const script = (f) => {
    // The showcase's picture travels inside the page too.
    const js = read(f).replace(/'([\w-]+\.webp)'/g, (_, p) => `'data:image/webp;base64,${readFileSync(join(out, p)).toString('base64')}'`);
    if (/<\/script/i.test(js)) throw new Error(`${f} contains a closing script tag`);
    return `<script>\n${js}</script>`;
  };
  const head = /<head>([\s\S]*?)<\/head>/.exec(html)[1], body = /<body>([\s\S]*?)<\/body>/.exec(html)[1];
  const inline = (part) => part
    .replace(/<link rel="stylesheet" href="([\w.-]+)">/g, (_, f) => style(f))
    .replace(/<script src="([\w.-]+)"><\/script>/g, (_, f) => script(f));
  // The dist files do not travel with one page, so their download links become plain names.
  const page = (inline(head).replace(/^\s*<meta[^>]*>\n/gm, '').replace(/^\s*<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n/gm, '') + inline(body)).replace(/<a href="(rekta\.[\w.]+)" download>([^<]*)<\/a>/g, '<code>$2</code>');
  writeFileSync(target, page.trim() + '\n');
  console.log(`✓ ${target} written (${Math.round(page.length / 1024)} kB, self-contained)`);
}

if (process.argv.includes('--serve')) {
  const types = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json', '.woff2': 'font/woff2', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8',
    '.svg': 'image/svg+xml', '.png': 'image/png', '.mp4': 'video/mp4', '.webmanifest': 'application/manifest+json',
  };
  createServer((req, res) => {
    try {
      let file = join(out, normalize(decodeURIComponent(new URL(req.url, 'http://localhost').pathname)));
      if (file !== out && !file.startsWith(out + sep)) throw new Error('outside _site');
      if (statSync(file).isDirectory()) {
        if (!req.url.split('?')[0].endsWith('/')) { res.writeHead(301, { location: `${req.url}/` }).end(); return; }
        file = join(file, 'index.html');
      }
      statSync(file);
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
      createReadStream(file).pipe(res);
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
    }
  }).listen(4199, '127.0.0.1', () => console.log('serving http://127.0.0.1:4199'));
}
