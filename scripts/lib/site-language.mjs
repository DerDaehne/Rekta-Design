// The site's second language. The English page is the one source of the structure; site/de.mjs holds the German beside it,
// by the English text. germanPage() walks a finished English page and exchanges its texts, so no page is written twice.
//
// A text is what stands in one element. Where words and elements are mixed in it, the elements are numbered, so the
// German sentence may order them its own way: "Press <1/>, or <2>read on</2>." Code, keys and icons are closed: <1/>.

const VOID = new Set(['meta', 'link', 'input', 'img', 'br', 'hr']);
const CLOSED = new Set(['script', 'style', 'svg', 'pre', 'code', 'kbd']);
const SPOKEN = ['aria-label', 'aria-valuetext', 'title', 'alt', 'placeholder', 'data-rk-tip', 'data-rk-pending-label', 'data-rk-in-name', 'data-on', 'data-off', 'data-about', 'data-said', 'data-name', 'data-unit'];
const PART = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/?[a-z][^>]*>|[^<]+/gi;
const TITLE_END = ' · Rekta Design';

// Where the build puts the link to the same page in the other language.
export const LANGUAGE_LINK = '<!--language-->';
// The site's own address, for what search engines are told about a page's two languages.
export const ADDRESS = 'https://rekta.design/';

// A tree of { open, name, kids, close }; what is closed or void has its whole source in `open`, a text is { text }.
function parse(html) {
  const root = { kids: [] }, path = [root];
  let closed = null;
  for (const [part] of html.matchAll(PART)) {
    const name = /^<\/?([a-z][\w-]*)/i.exec(part)?.[1].toLowerCase(), end = part.startsWith('</');
    if (closed) {
      closed.open += part;
      if (end && name === closed.name) closed = null;
    } else if (!name) path.at(-1).kids.push(part.startsWith('<') ? { open: part } : { text: part });
    else if (end) {
      const node = path.pop();
      if (node.name !== name) throw new Error(`<${node.name}> is closed by ${part}`);
      node.close = part;
    } else {
      const node = { open: part, name };
      path.at(-1).kids.push(node);
      if (CLOSED.has(name)) closed = node;
      else if (!VOID.has(name)) { node.kids = []; path.push(node); }
    }
  }
  return root;
}
const write = (node) => node.text ?? `${node.open ?? ''}${(node.kids ?? []).map(write).join('')}${node.close ?? ''}`;

const isWords = (node) => /\p{L}/u.test((node?.text ?? '').replace(/&\w+;/g, ''));
const isBlank = (node) => node.text !== undefined && !node.text.trim();
const isPicture = (node) => node.text === undefined && !node.kids && node.name !== 'code' && node.name !== 'kbd';
// An element at the edge of a sentence that is no part of it: an icon or a checkbox, or a value set right against the word.
const isApart = (node, touches) => isBlank(node) || isPicture(node) || (node.text === undefined && touches);
function sentenceIn(kids) {
  let from = 0, to = kids.length;
  while (isApart(kids[from], /^[\p{L}\d]/u.test(kids[from + 1]?.text))) from += 1;
  while (isApart(kids[to - 1], /[\p{L}\d]$/u.test(kids[to - 2]?.text ?? ''))) to -= 1;
  return [from, to];
}

// The sentence as its key, and every element in it by its number.
function numbered(kids) {
  const elements = [];
  const key = (list) => list.map((node) => {
    if (node.text !== undefined) return node.text;
    const n = elements.push(node);
    return node.kids ? `<${n}>${key(node.kids)}</${n}>` : `<${n}/>`;
  }).join('');
  return { key: key(kids).replace(/\s+/g, ' ').trim(), elements };
}
function filled(text, elements) {
  const used = new Set(), out = text.replace(/<(\/?)(\d+)(\/?)>/g, (_, end, n) => { used.add(+n); return end ? elements[n - 1].close : elements[n - 1].open; });
  if (used.size !== elements.length) throw new Error(`"${text}" does not hold every element of its English`);
  return out;
}

// Numbers in a text of no words, as German writes them.
const germanFigures = (text) => text.replace(/(^|\d)%/g, '$1\u00a0%').replace(/(\d)\.(\d+:1)/g, '$1,$2');

function speakTag(node, say, plain) {
  const named = node.name === 'meta' && /\sname="description"/.test(node.open) ? ['content'] : node.name === 'input' && !/\stype="/.test(node.open) ? [...SPOKEN, 'value'] : SPOKEN;
  node.open = node.open.replace(/^<[^>]*>/, (tag) => tag.replace(/\s([\w-]+)="([^"]+)"/g, (all, name, text) => (named.includes(name) ? ` ${name}="${isWords({ text }) ? say(text) : plain(text)}"` : all)));
}
// A list written into the page as data: its descriptions are read by people.
function speakData(node, say) {
  const [, open, json, close] = /^(<[^>]*>)([\s\S]*)(<\/script>)$/.exec(node.open), data = JSON.parse(json);
  if (!Array.isArray(data)) return;
  for (const entry of data) if (entry.description) entry.description = say(entry.description);
  node.open = open + JSON.stringify(data).replace(/</g, '\\u003c') + close;
}
function speakKids(node, say, plain) {
  if (!node.kids.some(isWords)) {
    for (const kid of node.kids) if (kid.text !== undefined) kid.text = plain(kid.text);
    node.kids.forEach((kid) => speak(kid, say, plain));
    return;
  }
  const [from, to] = sentenceIn(node.kids), sentence = node.kids.slice(from, to);
  node.kids.forEach((kid, i) => { if (i < from || i >= to) speak(kid, say, plain); });
  const { key, elements } = numbered(sentence);
  elements.forEach((element) => { speakTag(element, say, plain); if (element.name === 'kbd') speakKey(element); });
  const source = sentence.map(write).join(''), [lead] = /^\s*/.exec(source), [tail] = /\s*$/.exec(source);
  node.kids.splice(from, to - from, { text: lead + filled(say(key), elements) + tail });
}
const GERMAN_KEYS = { Space: 'Leertaste', Home: 'Pos1', End: 'Ende' };
function speakKey(node) { node.open = node.open.replace(/>(Space|Home|End)</, (_, name) => `>${GERMAN_KEYS[name]}<`); }
function speak(node, say, plain) {
  if (node.text !== undefined) return;
  if (node.open) speakTag(node, say, plain);
  if (node.name === 'kbd') speakKey(node);
  if (node.name === 'script' && node.open.includes('type="application/json"')) speakData(node, say);
  if (node.kids) speakKids(node, say, plain);
}

// Every text of a page or a piece of one, in its order: what site/de.mjs has to hold.
export function textsOf(html) {
  const found = [];
  speak(parse(html), (text) => { found.push(text); return text; }, (text) => text);
  return found;
}

// The German of a text. A title is a name with a capital: "Tiles" is "tiles". `missing` gathers what nobody translated.
export function speaker({ de, same }, missing = new Set()) {
  const known = (text) => (Object.hasOwn(de, text) ? de[text] : same.some((s) => (s instanceof RegExp ? s.test(text) : s === text)) ? text : null);
  const capital = (text) => text[0].toUpperCase() + text.slice(1);
  return (text) => {
    if (text.endsWith(TITLE_END)) return speaker({ de, same }, missing)(text.slice(0, -TITLE_END.length)) + TITLE_END;
    const lower = text[0].toLowerCase() + text.slice(1), german = known(text) ?? (lower !== text && known(lower) !== null ? capital(known(lower)) : null);
    if (german === null) missing.add(text);
    return german ?? text;
  };
}

export function germanHtml(html, say) {
  const tree = parse(html);
  speak(tree, say, germanFigures);
  return write(tree);
}

// The files both languages share stand at the root of the site, one step above de/; what has words has a German file.
const GERMAN_FILES = /(^|\/)(site-rest\.js|site-moved\.js|manifest\.webmanifest)$/;
const germanAddress = (to) => (/^(#|[a-z]+:)/.test(to) || !/\.\w+$/.test(to) || GERMAN_FILES.test(to) ? to : `../${to.replace(/-en\./, '-de.')}`);

export function germanPage(html, say) {
  const words = /<script src="[^"]*\bpages\.js">/.test(html) ? 'pages-words.js' : 'site-words.js';
  return germanHtml(html, say)
    .replace('<html lang="en"', '<html lang="de"')
    .replace(/<[a-z][^>]*>/g, (tag) => tag.replace(/\b(href|src|poster)="([^"]*)"/g, (_, name, to) => `${name}="${germanAddress(to)}"`))
    .replace(/<script src="([^"]*)site-head\.js">/, (all, up) => `<script src="${up}rekta.strings.de.global.js"></script>\n<script src="${up}de/${words}"></script>\n${all}`);
}

// What a finished page says about its other language: the link people press, and what search engines read.
export function withLanguages(html, path, lang) {
  const address = path.replace(/index\.html$/, ''), up = '../'.repeat(path.split('/').length - 1);
  const [other, word, to] = lang === 'en' ? ['de', 'deutsch', `${up}de/${address}`] : ['en', 'english', `../${up}${address}`];
  const known = [['en', ''], ['de', 'de/'], ['x-default', '']].map(([name, at]) => `<link rel="alternate" hreflang="${name}" href="${ADDRESS}${at}${address}">`);
  return html
    .replaceAll(LANGUAGE_LINK, `<a class="go" href="${to}" hreflang="${other}" lang="${other}">${word}</a>`)
    .replace('</title>', `</title>\n<link rel="canonical" href="${ADDRESS}${lang === 'de' ? 'de/' : ''}${address}">\n${known.join('\n')}`);
}

// The texts a script shows: tx`…`, each value a number in the key, as window.siteText (site-head.js) reads them.
export function textsInScript(code) {
  return [...code.matchAll(/\btx`((?:[^`$]|\$(?!\{)|\$\{[^{}`]*\})*)`/g)].map(([, text]) => { let n = 0; return text.replace(/\$\{[^{}`]*\}/g, () => `{${n++}}`); });
}
