// Cuts the showcase (site/index.html, one place with every example) into pages to read: a topic page per section, their
// index, and the frame every page of the site stands in. site/index.html stays the one source of the examples: a section
// that is new there gets its page, its entry beside the topics and its old address without a line here.
//
// In the source an element on a line of its own with data-in="place" stands only in the example place, one with
// data-in="reading" only in the topic pages. Addresses in the source are relative to the site's root; toRoot() makes
// them relative to the page they land on, so the site works under any path.

import { LANGUAGE_LINK } from './site-language.mjs';

const SOURCE = 'https://github.com/DerDaehne/Rekta-Design';

// The topics in reading order, by the section they show. A section that is not named here follows the one before it in
// the source, under its name in the strip.
const GROUPS = [
  ['basics', { principles: 'principles', roots: 'reasons', colour: 'colour', typography: 'type', look: 'themes', accessibility: 'accessibility' }],
  ['structure', { tiles: 'tiles', panorama: 'panorama and pivot', navigation: 'navigation', lists: 'lists', data: 'data' }],
  ['input', { forms: 'forms', inputs: 'fields', feedback: 'messages', 'live-undo': 'live and undo' }],
  ['motion and sound', { motion: 'motion', sound: 'sound' }],
  ['surfaces', { desktop: 'a desktop app', system: 'the parts of a shell', shell: 'an installed app', platforms: 'platforms' }],
  ['take it', { start: 'get started', icons: 'icons' }],
];
// The place's own first section: it introduces the place, not a topic, so the site's home page stands for it.
const INTRO = 'overview';

// The whole element that starts at `start`, its nested ones of the same name included.
function elementAt(html, start) {
  const name = /^<([\w-]+)/.exec(html.slice(start, start + 40))[1], tags = new RegExp(`<(/?)${name}\\b`, 'g');
  tags.lastIndex = start;
  for (let depth = 0, m; (m = tags.exec(html));) {
    depth += m[1] ? -1 : 1;
    if (!depth) return html.slice(start, html.indexOf('>', m.index) + 1);
  }
  throw new Error(`<${name}> at ${start} is never closed`);
}
const elements = (html, opening) => [...html.matchAll(opening)].map((m) => ({ id: m[1], html: elementAt(html, m.index) }));
const text = (html) => html.replace(/<[^>]*>/g, '').trim();
const sentence = (words) => words[0].toUpperCase() + words.slice(1);

export const only = (html, where) => html.split('\n').filter((line) => { const at = /\sdata-in="(\w+)"/.exec(line); return !at || at[1] === where; }).join('\n');
// Only in tags: a listing on a page shows an address as a reader would write it.
export const toRoot = (html, up) => html.replace(/<[a-z][^>]*>/g, (tag) => tag.replace(/\b(href|src|poster)="(?!#|[a-z]+:|\.\.\/)(?:\.\/)?([^"]*)"/g, (_, name, to) => `${name}="${up + to || './'}"`));

function groupTopics(sections, strip) {
  const groups = GROUPS.map(([name, topics]) => ({ name, ids: Object.keys(topics) })), labels = Object.assign({}, ...GROUPS.map(([, topics]) => topics));
  const names = new Map([...strip.matchAll(/<a href="#([\w-]+)"[^>]*>(.*?)<\/a>/g)].map((m) => [m[1], m[2]]));
  let before = null;
  for (const { id } of sections) {
    const home = groups.find((g) => g.ids.includes(id));
    if (!home) { const g = groups.find((x) => x.ids.includes(before)) || groups[0]; g.ids.splice(g.ids.indexOf(before) + 1, 0, id); }
    before = id;
  }
  const byId = new Map(sections.map((s) => [s.id, s]));
  return groups.map((g) => ({
    name: g.name,
    topics: g.ids.filter((id) => byId.has(id)).map((id) => ({ id, name: labels[id] || names.get(id) || id, html: byId.get(id).html, says: text(/<h2[^>]*>(.*?)<\/h2>/s.exec(byId.get(id).html)?.[1] || '') })),
  })).filter((g) => g.topics.length);
}

const FOOT = `<footer class="site-foot"><p class="rk-facts">Code, tokens and script: MIT. Docs and pictures: CC BY 4.0. Figtree: SIL Open Font License 1.1. <a href="${SOURCE}/blob/main/NOTICE" target="_blank" rel="noopener">NOTICE</a></p></footer>`;

// One page of the site: `up` is the way from it to the site's root, `at` the entry of the head it belongs to.
function frame({ title, description, at, here = 'page', up, main, topic = '', head = '', styles = [], scripts = [], inside = '', before = '' }) {
  const link = (href, name) => `<a class="go" href="${href}"${at === name ? ` aria-current="${here}"` : ''}>${name}</a>`;
  return toRoot(`<!doctype html>
<html lang="en"${topic ? ` data-topic="${topic}"` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'">
<meta name="referrer" content="same-origin">
<meta name="description" content="${description}">
<title>${title}</title>
<meta name="theme-color" content="#faf8f4" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1b1916" media="(prefers-color-scheme: dark)">
<link rel="icon" href="icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="icon-192.png">
${head}${['rekta.tokens.css', 'rekta.fonts.css', 'rekta.css', ...styles, 'pages.css'].map((f) => `<link rel="stylesheet" href="${f}">`).join('\n')}
${['rekta.global.js', ...scripts, 'site-head.js'].map((f) => `<script src="${f}"></script>`).join('\n')}
</head>
<body>
${before}<div class="rk site rk-place" id="app">
<header class="site-top">${link('./', 'rekta')}${link('shell/', 'desktop')}${link('reference/', 'reference')}<a class="go" href="${SOURCE}" target="_blank" rel="noopener">source</a>${LANGUAGE_LINK}</header>
${main}
${FOOT}
${inside}</div>
<script src="${topic ? 'site.js' : 'pages.js'}"></script>
</body>
</html>
`, up);
}

function indexPage(groups) {
  const rows = (list) => `<ul class="rk-rows topics">${list.map(([href, name, says]) => `<li><a class="go" href="${href}">${name}</a><span class="quiet">${says}</span></li>`).join('\n')}</ul>`;
  return frame({
    title: 'Reference · Rekta Design', description: 'Every part of Rekta, explained and there to try.', at: 'reference', up: '../',
    main: `<main><div class="ref"><article><h1 class="rk-title">Reference</h1>
<p>Every part of Rekta, explained and there to try. For the full rules, read the <a href="${SOURCE}/tree/main/docs" target="_blank" rel="noopener">docs</a>.</p>
${groups.map((g) => `<h2 class="rk-group">${g.name}</h2>\n${rows(g.topics.map((t) => [`reference/${t.id}/`, t.name, t.says]))}`).join('\n')}
<h2 class="rk-group">all at once</h2>
${rows([['example/', 'a panorama to use', 'All of it in one place that moves sideways, as an app you can install.'], ['example/#tokens', 'every token', 'Every value in a table you can search, sort and filter.']])}
</article></div></main>`,
  });
}

function topicPage(topic, groups, source) {
  const ids = new Set(groups.flatMap((g) => g.topics.map((t) => t.id)));
  // The places a topic leads to come along, so its links turn there as they do in the place; a split needs the window's
  // height, so it stays in the example.
  const along = source.places.filter((p) => topic.html.includes(`href="#${p.id}"`) && !p.html.includes('rk-split'));
  const here = new Set([topic.id, ...along.map((p) => p.id)]);
  const relink = (html) => html.replace(/href="#([\w-]+)([^"]*)"( data-goto="[\w-]+")?/g, (all, id, rest) => {
    if (here.has(id)) return all;
    if (ids.has(id)) return `href="reference/${id}/"`;
    return source.places.some((p) => p.id === id) ? `href="example/#${id}${rest}"` : all;
  });
  const nav = groups.map((g) => `<h2>${g.name}</h2><ul>${g.topics.map((t) => `<li><a class="go" href="reference/${t.id}/"${t === topic ? ' aria-current="page"' : ''}>${t.name}</a></li>`).join('')}</ul>`).join('\n');
  return frame({
    title: `${sentence(topic.name)} · Rekta Design`, description: topic.says, at: 'reference', here: 'true', up: '../../', topic: topic.id,
    head: topic.html.includes('id="pwa-') ? '<link rel="manifest" href="manifest.webmanifest">\n' : '',
    styles: ['site.css'], scripts: ['rekta.color.global.js', 'site-rest.js'],
    before: `${source.icons}\n`,
    main: `${relink(source.above)}<main class="rk-place" data-rk-place="home" aria-labelledby="topic-title"><div class="ref"><article><h1 class="rk-title" id="topic-title">${sentence(topic.name)}</h1>
${relink(topic.html)}</article>
<nav aria-label="Topics">${nav}</nav></div></main>
${along.map((p) => relink(p.html)).join('\n')}`,
    inside: relink(source.below),
  });
}

// Returns every page and script the cut makes, by its path in the site, and the whole example place as `rest`: site.js feeds
// every example at once, and finds those that are not on a topic's page there, outside the document (restScript).
export function cut(rendered, { home, shell, icons }) {
  const html = only(rendered, 'reading');
  const places = elements(html, /<main class="rk-place[^"]*" data-rk-place="([\w-]+)"/g), [panorama, ...others] = places;
  const [intro, ...sections] = elements(panorama.html, /<section class="rk-sec\b[^"]*" id="([\w-]+)"/g);
  if (intro.id !== INTRO) throw new Error(`site/index.html opens on #${intro.id}, not on #${INTRO}`);
  const app = elementAt(html, html.indexOf('<div class="rk app"')), inner = app.slice(app.indexOf('>') + 1, app.lastIndexOf('</div>'));
  const last = others.at(-1).html;
  const above = inner.slice(0, inner.indexOf(panorama.html)).replace(/<header class="rk-titlebar"[\s\S]*?<\/header>/, '').replace(/<!--[\s\S]*?-->/g, '').trim();
  const source = { places: others, icons, above: `${above}\n`, below: `${inner.slice(inner.indexOf(last) + last.length).replace(/<!--[\s\S]*?-->/g, '').trim()}\n` };
  const groups = groupTopics(sections, /<nav[^>]* id="nav"[\s\S]*?<\/nav>/.exec(html)[0]), topics = groups.flatMap((g) => g.topics);
  const pages = {
    'index.html': frame({ title: 'Rekta Design', description: 'Rekta is a design framework for calm software: principles, values, parts, motion, sound and a native core.', at: 'rekta', up: '', main: `<main>${home}</main>`, scripts: ['site-moved.js'] }),
    'shell/index.html': frame({ title: 'rekta-shell · Rekta Design', description: 'rekta-shell is a desktop for KDE Plasma 6, built with Rekta.', at: 'desktop', up: '../', main: `<main>${shell}</main>` }),
    'reference/index.html': indexPage(groups),
  };
  for (const t of topics) pages[`reference/${t.id}/index.html`] = topicPage(t, groups, source);
  // The site was one page until 0.7.1: the addresses of its sections and places lead on from the home page.
  const moved = { ...Object.fromEntries(topics.map((t) => [t.id, `reference/${t.id}/`])), ...Object.fromEntries(others.map((p) => [p.id, 'example/'])) };
  pages['site-moved.js'] = `/* Written by build-site.mjs: where the sections and places of the former single page are now. */
(function () {
  'use strict';
  var moved = ${JSON.stringify(moved)};
  function lead() {
    var id = (/^#([\\w-]+)/.exec(location.hash) || [])[1], to = Object.prototype.hasOwnProperty.call(moved, id) && moved[id];
    if (to) location.replace(to + (to === 'example/' ? location.hash : ''));
  }
  lead();
  addEventListener('hashchange', lead);
}());
`;
  return { pages, rest: html.slice(html.indexOf('<body>') + 6, html.lastIndexOf('<script src="site.js">')).replace(icons, '') };
}
export const restScript = (rest) => `/* Written by build-site.mjs: the whole example place, for the parts of it a topic's page does not show. */
window.siteRest = ${JSON.stringify(rest).replace(/<\//g, '<\\/')};
`;
