#!/usr/bin/env node
// Plain Node, no dependencies. The one build for Rekta Design.
//
//   node scripts/build.mjs           writes dist/:
//     rekta.tokens.css    every token as a --rk- custom property: light on :root, dark for a dark system setting
//                         (unless the page chose light) and for [data-theme="dark"], compact density for a fine
//                         pointer (unless [data-density="comfortable"]) and for [data-density="compact"], every
//                         motion duration 0s under reduced motion (unless [data-motion="on"]) and [data-motion="off"],
//                         the contrast colours for more contrast (unless [data-contrast="normal"]) and for
//                         [data-contrast="more"], dusk for [data-theme="dusk"] (its light variant, its dark one for a dark
//                         system setting, each with its own contrast colours), the black ground over dark for
//                         [data-ground="black"], opaque glass for
//                         reduced transparency (unless [data-transparency="normal"]) and for
//                         [data-transparency="reduce"], and each named accent
//                         (tokens/rekta.accents.json) for [data-accent="NAME"] in each theme and contrast
//     rekta.tokens.json   resolved, platform-neutral values for other frameworks (see docs/platforms.md)
//     rekta.css           the components (src/css/rekta.css)
//     rekta.fonts.css     @font-face rules for the bundled Figtree files, copied to dist/fonts/
//     rekta.js            the behaviour as an ES module (src/js/rekta.js)
//     rekta.global.js     the same as a classic script that sets window.Rekta
//     rekta.color.js      the colour rules as an ES module (scripts/lib/color.mjs), rekta.color.global.js as a classic
//                         script that sets window.RektaColor: contrast, apart from status, an accent's check and
//                         derivation, a ground's advice
//   and core/src/ (committed, so the C library builds without Node):
//     rk_tokens.h         the tokens as C tables in the order of the enums in core/include/rekta.h
//     rk_icons.h          the icons as polylines on the 20-unit grid
//     rk_fonts.h          the Figtree files in core/fonts/ as byte arrays
//   node scripts/build.mjs --check   checks the tokens and the stylesheet instead of writing (exit 1 on failure),
//                                    that core/src/ is up to date, that no file but README.md, NOTICE,
//                                    CHANGELOG.md and this script names another design system as a rule's
//                                    reason, and that every link to a heading in README.md and docs/ resolves.
//                                    Needs git and a git checkout: it reads the files git tracks or would add.
//   node scripts/build.mjs --accent COLOUR   derives an accent from one colour for every theme (docs/colour.md)

import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { accentCheck, apartFromStatus, contrast, deriveAccent, distance, GROUND, groundCheck, groundSamples, oklch, over, parse, TEXT, toHex8 } from './lib/color.mjs';
import { coreFonts, coreIcons, coreTokens } from './lib/core.mjs';
import { accentVeil, accentVeilProblems, borrowedSelfTest, borrowedProblems, MAY_NAME_BORROWED, ruleProblems } from './lib/rules.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const PREFIX = 'rk';

export function loadTokens() {
  return JSON.parse(readFileSync(join(root, 'tokens', 'rekta.tokens.json'), 'utf8'));
}

// Walks the tree and calls fn(path, token) for every node carrying $value.
export function walk(node, path, fn) {
  for (const [key, value] of Object.entries(node)) {
    if (key.startsWith('$') || !value || typeof value !== 'object') continue;
    if ('$value' in value) fn([...path, key], value);
    else walk(value, [...path, key], fn);
  }
}

// The token's name (the custom property without --rk-). Documented in docs/platforms.md.
export function tokenName(path) {
  const [group, ...rest] = path;
  switch (group) {
    case 'color': return rest.slice(1).join('-');                    // color.light.text.primary -> text-primary
    case 'typography': {
      const [kind, key] = rest;
      return { 'font-family': `font-${key}`, weight: `font-weight-${key}`, size: `font-size-${key}`, scale: `${key}-scale`, metrics: `font-${key}`, 'line-height': `line-height-${key}` }[kind];
    }
    case 'spacing': return `space-${rest.join('-')}`;
    case 'radius': return `radius-${rest.join('-')}`;
    case 'size': return rest.join('-');
    case 'density': return rest.slice(1).join('-');                  // density.compact.control-height -> control-height
    case 'motion': {
      // A group of its own (heft, busy, dots, ...) prefixes its name: motion.heft.min -> heft-min.
      const [kind, key] = rest;
      return { duration: `duration-${key}`, easing: `ease-${key}`, transform: key, proportion: key }[kind] ?? `${kind}-${key}`;
    }
    case 'timing': return `duration-${rest.join('-')}`;
    case 'layer': return `layer-${rest.join('-')}`;
    case 'window': return `window-${rest.join('-')}`;
    case 'breakpoint': return `bp-${rest.join('-')}`;
    default: throw new Error(`no naming rule for ${path.join('.')}`);
  }
}

// Sizes that should follow the user's text size go out as rem on the web.
const REM = (path) => (path[0] === 'typography' && path[1] === 'size')
  || (path[0] === 'size' && ['tile-unit', 'tile-unit-ultrawide', 'touch-target', 'appbar-height', 'pane-min'].includes(path[1]))
  || (path[0] === 'density' && ['control-height', 'row-height'].includes(path[2]));

const rem = (px) => `${+(px / 16).toFixed(4)}rem`;

function resolveAlias(tokens, ref) {
  const node = ref.slice(1, -1).split('.').reduce((n, k) => n?.[k], tokens);
  if (!node || !('$value' in node)) throw new Error(`alias to a missing token: ${ref}`);
  return node;
}

export function cssValue(tokens, path, token) {
  const v = token.$value;
  if (typeof v === 'string' && v.startsWith('{')) {
    const target = v.slice(1, -1).split('.');
    return `var(--${PREFIX}-${tokenName(target)})`;
  }
  switch (token.$type) {
    case 'color': case 'duration': return String(v);
    case 'number': {
      const unit = token.$extensions?.rekta?.unit;
      return unit ? `${v}${unit}` : String(v);
    }
    case 'fontWeight': return String(v);
    case 'dimension': return REM(path) ? rem(v.value) : `${v.value}${v.unit}`;
    case 'fluidDimension': return `clamp(${rem(v.min.value)}, ${+(v.viewport * 100).toFixed(2)}cqi, ${rem(v.max.value)})`;
    case 'fontFamily': return (Array.isArray(v) ? v : [v]).map((n) => (/\s/.test(n) ? `"${n}"` : n)).join(', ');
    case 'cubicBezier': return `cubic-bezier(${v.join(', ')})`;
    default: throw new Error(`unknown $type ${token.$type} at ${path.join('.')}`);
  }
}

function collect(tokens, node, base) {
  const out = [];
  walk(node, base, (path, token) => out.push({ path, token, name: tokenName(path) }));
  return out;
}

const decl = (tokens, list) => list.map(({ path, token, name }) => `  --${PREFIX}-${name}: ${cssValue(tokens, path, token)};`).join('\n');

export function buildTokensCss(tokens) {
  const light = collect(tokens, tokens.color.light, ['color', 'light']);
  const dark = collect(tokens, tokens.color.dark, ['color', 'dark']);
  const comfortable = collect(tokens, tokens.density.comfortable, ['density', 'comfortable']);
  const compact = collect(tokens, tokens.density.compact, ['density', 'compact']);
  const rest = ['typography', 'spacing', 'radius', 'size', 'motion', 'timing', 'layer', 'window', 'breakpoint']
    .flatMap((g) => collect(tokens, tokens[g], [g]));
  const durations = collect(tokens, tokens.motion.duration, ['motion', 'duration']);
  const zero = durations.map(({ name }) => `  --${PREFIX}-${name}: 0s;`).join('\n');
  const { contrastLight, contrastDark } = contrastLists(tokens);
  const { duskLight, duskDark, duskLightContrast, duskDarkContrast } = duskLists(tokens);
  const black = collect(tokens, tokens.color[BLACK], ['color', BLACK]);
  return `/* Rekta Design tokens. Generated from tokens/rekta.tokens.json by scripts/build.mjs; do not edit. */

/* Light, comfortable, full motion. */
:root {
${decl(tokens, light)}
${decl(tokens, comfortable)}
${decl(tokens, rest)}
  color-scheme: light;
}

/* Dark: the system setting, unless the page chose light; and an explicit choice. */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
${decl(tokens, dark).replace(/^/gm, '  ')}
    color-scheme: dark;
  }
}
:root[data-theme="dark"] {
${decl(tokens, dark)}
  color-scheme: dark;
}

/* Dusk (prefs: theme), a theme the person picks and no system setting asks for: over light, and over dark when the
   system is dark. Both blocks set the same names (every colour either variant changes), so no light value reaches dark. */
:root[data-theme="dusk"] {
${decl(tokens, duskLight)}
}
@media (prefers-color-scheme: dark) {
  :root[data-theme="dusk"] {
${decl(tokens, duskDark).replace(/^/gm, '  ')}
  }
}

/* Compact density: a fine primary pointer and no coarse one, unless the page chose comfortable; and an explicit choice. */
@media (pointer: fine) and (not (any-pointer: coarse)) {
  :root:not([data-density="comfortable"]) {
${decl(tokens, compact).replace(/^/gm, '  ')}
  }
}
:root[data-density="compact"] {
${decl(tokens, compact)}
}
:root[data-density="comfortable"] {
${decl(tokens, comfortable)}
}

/* Reduced motion: every transition becomes instant, never skipped. timing.* (wall time) stays. */
@media (prefers-reduced-motion: reduce) {
  :root:not([data-motion="on"]) {
${zero.replace(/^/gm, '  ')}
  }
}
:root[data-motion="off"] {
${zero}
}

/* More contrast: the system setting, unless the page chose normal; and an explicit choice. Light first, dark over it.
   Both blocks set the same names (every colour either contrast set changes), so no light value reaches dark. */
@media (prefers-contrast: more) {
  :root:not([data-contrast="normal"]) {
${decl(tokens, contrastLight).replace(/^/gm, '  ')}
  }
}
:root[data-contrast="more"] {
${decl(tokens, contrastLight)}
}
@media (prefers-contrast: more) and (prefers-color-scheme: dark) {
  :root:not([data-contrast="normal"]):not([data-theme="light"]) {
${decl(tokens, contrastDark).replace(/^/gm, '  ')}
  }
}
@media (prefers-contrast: more) {
  :root:not([data-contrast="normal"])[data-theme="dark"] {
${decl(tokens, contrastDark).replace(/^/gm, '  ')}
  }
}
@media (prefers-color-scheme: dark) {
  :root[data-contrast="more"]:not([data-theme="light"]) {
${decl(tokens, contrastDark).replace(/^/gm, '  ')}
  }
}
:root[data-contrast="more"][data-theme="dark"] {
${decl(tokens, contrastDark)}
}

/* More contrast in dusk: its own contrast sets over the contrast colours above, light first, dark over it. */
@media (prefers-contrast: more) {
  :root:not([data-contrast="normal"])[data-theme="dusk"] {
${decl(tokens, duskLightContrast).replace(/^/gm, '  ')}
  }
}
:root[data-contrast="more"][data-theme="dusk"] {
${decl(tokens, duskLightContrast)}
}
@media (prefers-contrast: more) and (prefers-color-scheme: dark) {
  :root:not([data-contrast="normal"])[data-theme="dusk"] {
${decl(tokens, duskDarkContrast).replace(/^/gm, '  ')}
  }
}
@media (prefers-color-scheme: dark) {
  :root[data-contrast="more"][data-theme="dusk"] {
${decl(tokens, duskDarkContrast).replace(/^/gm, '  ')}
  }
}

/* The black ground (prefs: ground), a choice of the person's that no system setting makes: over a dark theme only (dark,
   or dusk under a dark system), after the contrast colours so it lies over them alike. */
@media (prefers-color-scheme: dark) {
  :root[data-ground="black"]:not([data-theme="light"]) {
${decl(tokens, black).replace(/^/gm, '  ')}
  }
}
:root[data-ground="black"][data-theme="dark"] {
${decl(tokens, black)}
}

/* Reduced transparency: glass is the ground (rekta.css takes the blur away). */
@media (prefers-reduced-transparency: reduce) {
  :root:not([data-transparency="normal"]) {
    --${PREFIX}-glass: var(--${PREFIX}-bg);
  }
}
:root[data-transparency="reduce"] {
  --${PREFIX}-glass: var(--${PREFIX}-bg);
}
${accentsCss(tokens)}`;
}

// The named accents (tokens/rekta.accents.json): each a pair per theme and per contrast set, picked with
// data-accent="NAME" on the root (prefs: accent). The selectors are the themes' and the contrast sets' with the name
// added, so a named accent wins over a product's own --rk-accent on :root and in the selectors of docs/platforms.md.
const accentFile = () => JSON.parse(readFileSync(join(root, 'tokens', 'rekta.accents.json'), 'utf8'));
export function loadAccents() { return accentFile().accents; }
// Accent names that left, each with the accent that takes its place for one release.
export function loadSuccessors() { return accentFile().successors; }
function accentsCss(tokens) {
  const value = (v) => (v.startsWith('{') ? `var(--${PREFIX}-${tokenName(v.slice(1, -1).split('.'))})` : v);
  const set = (name, p, indent) => [...['accent', 'on-accent'].map((k) => [k, value(p[k])]), ['accent-veil', `var(--${PREFIX}-${accentVeil(name, p)})`]]
    .map(([k, v]) => `${indent}--${PREFIX}-${k}: ${v};`).join('\n');
  const left = Object.entries(loadSuccessors());
  return Object.entries(loadAccents()).map(([name, a]) => {
    const names = [name, ...left.filter(([, to]) => to === name).map(([old]) => old)].map((n) => `[data-accent="${n}"]`);
    const r = names.length > 1 ? `:root:is(${names.join(', ')})` : `:root${names[0]}`, light = set(name, a.light, '  '), dark = set(name, a.dark, '  '), lc = set(name, a[CONTRAST.light], '  '), dc = set(name, a[CONTRAST.dark], '  ');
    const deep = (x) => x.replace(/^/gm, '  ');
    return `
/* Accent "${name}". */
${r} {
${light}
}
@media (prefers-color-scheme: dark) {
  ${r}:not([data-theme="light"]) {
${deep(dark)}
  }
}
${r}[data-theme="dark"] {
${dark}
}
@media (prefers-contrast: more) {
  ${r}:not([data-contrast="normal"]) {
${deep(lc)}
  }
}
${r}[data-contrast="more"] {
${lc}
}
@media (prefers-contrast: more) and (prefers-color-scheme: dark) {
  ${r}:not([data-contrast="normal"]):not([data-theme="light"]) {
${deep(dc)}
  }
}
@media (prefers-contrast: more) {
  ${r}:not([data-contrast="normal"])[data-theme="dark"] {
${deep(dc)}
  }
}
@media (prefers-color-scheme: dark) {
  ${r}[data-contrast="more"]:not([data-theme="light"]) {
${deep(dc)}
  }
}
${r}[data-contrast="more"][data-theme="dark"] {
${dc}
}
`;
  }).join('');
}

// The contrast colours as declarations for each theme: every name either contrast set changes, from the theme's
// contrast set where it has one and from the theme itself where not. The accent is never in them, so a product's
// accent stays.
export const CONTRAST = { light: 'light-contrast', dark: 'dark-contrast' };
// The black ground: a set over the dark theme (docs/colour.md), never a theme of its own.
export const BLACK = 'black';
// Dusk, a theme the person picks (docs/colour.md): a set over light and one over dark, the system's setting picking the
// variant, each with its own set for more contrast. It changes only the neutrals and what is mixed from them (MIXED).
export const DUSK = { light: 'dusk-light', dark: 'dusk-dark', 'light-contrast': 'dusk-light-contrast', 'dark-contrast': 'dusk-dark-contrast' };
const NEUTRALS = ['bg', 'surface', 'text-primary', 'line', 'text-faint', 'text-quiet'];
const MIXED = ['hover', 'hover-fill', 'disabled', 'behind', 'glass'];
// Every resolved theme of rekta.tokens.json: the theme it starts from and the sets laid over it, in order; the pair each
// named accent takes there (its text contrast is that pair's, TEXT); under a black ground, the theme it lies over.
const THEMES = {
  light: { base: 'light', sets: [], pair: 'light' },
  dark: { base: 'dark', sets: [], pair: 'dark' },
  'light-contrast': { base: 'light', sets: [CONTRAST.light], pair: 'light-contrast' },
  'dark-contrast': { base: 'dark', sets: [CONTRAST.dark], pair: 'dark-contrast' },
  black: { base: 'dark', sets: [BLACK], pair: 'dark', over: 'dark' },
  'black-contrast': { base: 'dark', sets: [CONTRAST.dark, BLACK], pair: 'dark-contrast', over: 'dark-contrast' },
  'dusk-light': { base: 'light', sets: [DUSK.light], pair: 'light' },
  'dusk-dark': { base: 'dark', sets: [DUSK.dark], pair: 'dark' },
  'dusk-light-contrast': { base: 'light', sets: [DUSK.light, CONTRAST.light, DUSK['light-contrast']], pair: 'light-contrast' },
  'dusk-dark-contrast': { base: 'dark', sets: [DUSK.dark, CONTRAST.dark, DUSK['dark-contrast']], pair: 'dark-contrast' },
  'dusk-black': { base: 'dark', sets: [DUSK.dark, BLACK], pair: 'dark', over: 'dusk-dark' },
  'dusk-black-contrast': { base: 'dark', sets: [DUSK.dark, CONTRAST.dark, DUSK['dark-contrast'], BLACK], pair: 'dark-contrast', over: 'dusk-dark-contrast' },
};
const ALL_TEXT = Object.fromEntries(Object.entries(THEMES).map(([k, v]) => [k, TEXT[v.pair]]));
// The resolved themes a value set for one theme or contrast set shows in (a product's accent or code, a named accent).
const shownIn = (pair) => Object.keys(THEMES).filter((k) => THEMES[k].pair === pair);
// A theme with sets laid over it, as a token tree in which an alias to the theme resolves to the set's value: under the
// black ground, an alias to color.dark.bg is black.
function overlay(tokens, theme, sets) {
  const lay = (base, top) => {
    const out = { ...base };
    for (const [k, v] of Object.entries(top)) if (!k.startsWith('$')) out[k] = v && typeof v === 'object' && !('$value' in v) && base[k] ? lay(base[k], v) : v;
    return out;
  };
  return { ...tokens, color: { ...tokens.color, [theme]: sets.reduce((n, set) => lay(n, tokens.color[set]), tokens.color[theme]) } };
}
// Declarations of a theme with sets over it, for every name in names: the last set's that has it, else the theme's own.
function layered(tokens, theme, sets, names) {
  const by = new Map();
  for (const node of [theme, ...sets]) for (const e of collect(tokens, tokens.color[node], ['color', node])) by.set(e.name, e);
  return collect(tokens, tokens.color[theme], ['color', theme]).filter((e) => names.has(e.name)).map((e) => by.get(e.name));
}
const changes = (tokens, sets) => {
  const names = new Set();
  for (const set of sets) walk(tokens.color[set], ['color', set], (p) => names.add(tokenName(p)));
  return names;
};
function contrastLists(tokens) {
  const names = changes(tokens, Object.values(CONTRAST));
  return { contrastLight: layered(tokens, 'light', [CONTRAST.light], names), contrastDark: layered(tokens, 'dark', [CONTRAST.dark], names) };
}
// Dusk's declarations: every name either variant changes, and under more contrast every name its sets change, from the
// theme's own sets laid as in THEMES.
function duskLists(tokens) {
  const names = changes(tokens, [DUSK.light, DUSK.dark]), more = changes(tokens, Object.values(DUSK));
  const of = (theme, list) => layered(tokens, THEMES[theme].base, THEMES[theme].sets, list);
  return { duskLight: of('dusk-light', names), duskDark: of('dusk-dark', names), duskLightContrast: of('dusk-light-contrast', more), duskDarkContrast: of('dusk-dark-contrast', more) };
}

// Resolved, platform-neutral values: colours as #rrggbb or #rrggbbaa, lengths in logical px, durations in ms,
// easings as [x1, y1, x2, y2], angles in degrees, fluid sizes as {min, max, viewport}.
export function buildTokensJson(tokens, version) {
  const plain = (path, token, tk = tokens) => {
    let t = token;
    while (typeof t.$value === 'string' && t.$value.startsWith('{')) t = resolveAlias(tk, t.$value);
    const v = t.$value;
    switch (t.$type) {
      case 'color': return toHex8(parse(v));
      case 'dimension': return v.value;
      case 'fluidDimension': return { min: v.min.value, max: v.max.value, viewport: v.viewport };
      case 'duration': return parseFloat(v) * (String(v).endsWith('ms') ? 1 : 1000);
      default: return v;
    }
  };
  const group = (node, base, tk = tokens) => {
    const out = {};
    walk(node, base, (path, token) => { out[tokenName(path)] = plain(path, token, tk); });
    return out;
  };
  // A theme with its sets over it, every alias resolved in it.
  const themed = (theme, ...sets) => { const tk = overlay(tokens, theme, sets); return group(tk.color[theme], ['color', theme], tk); };
  const describe = (node, base) => {
    const out = {};
    walk(node, base, (path, token) => { if (token.$description) out[tokenName(path)] = token.$description; });
    return out;
  };
  // A colour's description is its light and dark one; the contrast sets describe only why their value differs.
  const all = describe({ light: tokens.color.light, dark: tokens.color.dark }, ['color']);
  for (const g of ['typography', 'spacing', 'radius', 'size', 'density', 'motion', 'timing', 'layer', 'window', 'breakpoint']) Object.assign(all, describe(tokens[g], [g]));
  return {
    name: 'Rekta Design',
    version,
    units: { length: 'logical px (CSS px, Android dp, Apple pt)', duration: 'ms', angle: 'deg', easing: 'cubic-bezier [x1, y1, x2, y2]', frequency: 'Hz', fluid: '{min, max, viewport}: interpolate between min and max at viewport × hosting box width' },
    // light-contrast and dark-contrast: the whole theme for more contrast, its contrast set over it; black and
    // black-contrast: the dark ones with the black ground over them; dusk-*: dusk's variants, each complete (THEMES,
    // docs/colour.md).
    themes: Object.fromEntries(Object.entries(THEMES).map(([k, v]) => [k, themed(v.base, ...v.sets)])),
    densities: { comfortable: group(tokens.density.comfortable, ['density', 'comfortable']), compact: group(tokens.density.compact, ['density', 'compact']) },
    typography: group(tokens.typography, ['typography']),
    spacing: group(tokens.spacing, ['spacing']),
    radius: group(tokens.radius, ['radius']),
    size: group(tokens.size, ['size']),
    motion: group(tokens.motion, ['motion']),
    timing: group(tokens.timing, ['timing']),
    layer: group(tokens.layer, ['layer']),
    window: group(tokens.window, ['window']),
    breakpoint: group(tokens.breakpoint, ['breakpoint']),
    descriptions: all,
    // Tokens kept for one release after they left: what to read instead. Their values above are the new token's.
    deprecated: Object.fromEntries(deprecatedTokens(tokens)),
    hooks: Object.fromEntries(Object.entries(loadHooks()).map(([k, v]) => [`--rk-${k}`, v])),
    // The fixed measures (tokens/rekta.fixed.json), without where rekta.css and rekta.js write them.
    fixed: Object.fromEntries(Object.entries(loadFixed().fixed).map(([k, { px, rule, see, derived }]) => [k, { px, rule, see, ...(derived ? { derived } : {}) }])),
    // The sound family (tokens/rekta.sound.json): the recipe a platform builds its tones from (docs/sound.md).
    sound: loadSound(),
    // The named accents (tokens/rekta.accents.json), resolved: per theme the accent and the text on it; under the black
    // ground and in dusk the pair of the theme below, its aliases resolved there.
    // accentSuccessors: a name that left and the accent to take for it (a stored choice).
    accentSuccessors: loadSuccessors(),
    accents: Object.fromEntries(Object.entries(loadAccents()).map(([name, a]) => [name, {
      description: a.$description,
      ...Object.fromEntries(Object.entries(THEMES).map(([theme, v]) => [theme, Object.fromEntries(Object.entries(a[v.pair] || {}).map(([k, c]) => [k, resolveColor(overlay(tokens, v.base, v.sets), c)]))])),
    }])),
  };
}
// Every token that carries $deprecated, by name, with what it says to read instead. A colour or a density's token
// carries it in light and comfortable, under the name every theme and density shares.
export function deprecatedTokens(tokens) {
  const out = new Map(), add = (p, t) => { if (t.$deprecated) out.set(tokenName(p), t.$deprecated); };
  for (const g of ['typography', 'spacing', 'radius', 'size', 'motion', 'timing', 'layer', 'window', 'breakpoint']) walk(tokens[g], [g], add);
  walk(tokens.color.light, ['color', 'light'], add);
  walk(tokens.density.comfortable, ['density', 'comfortable'], add);
  return out;
}

// The type scale (docs/typography.md): these sizes and weights and no others.
const TYPE_SIZES = ['meta', 'small', 'body', 'sub', 'lead', 'title', 'nav', 'hero', 'display'];
const TYPE_WEIGHTS = ['light', 'regular', 'medium', 'semibold'];
// A name that left stays for one release as a deprecated alias of exactly the one that took its place.
const TYPE_LEFT = {
  size: { xxs: 'meta', xs: 'small', s: 'body', m: 'sub', l: 'lead', xl: 'lead', group: 'lead', xxl: 'title', 'pivot-active': 'title', 'nav-active': 'nav' },
  weight: { bold: 'semibold' },
};
// An inactive title's size that left is its active size × typography.scale.pivot.
const TYPE_INACTIVE = { 'pivot-inactive': 'title', 'nav-inactive': 'nav' };
const TYPE_MIN = 12;   // px: nothing is set smaller
const tokenKeys = (node) => Object.keys(node).filter((k) => !k.startsWith('$'));
const near = (x, y) => Math.abs(x - y) < 1e-9;
const fluidTimes = (v, base, k) => near(v.min.value, base.min.value * k) && near(v.max.value, base.max.value * k) && near(v.viewport, base.viewport * k);

function liveNames(ty, kind, want) {
  const live = tokenKeys(ty[kind]).filter((k) => !ty[kind][k].$deprecated);
  return live.join(' ') === want.join(' ') ? [] : [`typography.${kind} is ${live.join(', ')}; the scale is ${want.join(', ')} (docs/typography.md): a ${kind} that left carries $deprecated`];
}
function leftAliases(ty, kind) {
  const problems = [], table = { ...TYPE_LEFT[kind], ...(kind === 'size' ? TYPE_INACTIVE : {}) };
  const gone = tokenKeys(ty[kind]).filter((k) => ty[kind][k].$deprecated);
  for (const k of gone) if (!(k in table)) problems.push(`typography.${kind}.${k} is deprecated, but scripts/build.mjs (TYPE_LEFT) does not say what took its place`);
  for (const [k, to] of Object.entries(TYPE_LEFT[kind])) {
    const v = ty[kind][k]?.$value, want = `{typography.${kind}.${to}}`;
    if (!ty[kind][k]?.$deprecated) problems.push(`typography.${kind}.${k} left the scale: it stays for one release, deprecated`);
    else if (v !== want) problems.push(`typography.${kind}.${k} is deprecated, so it is the alias ${want}, not ${JSON.stringify(v)}`);
  }
  return problems;
}
function inactiveSizes(ty) {
  const problems = [];
  for (const [k, active] of Object.entries(TYPE_INACTIVE)) {
    const v = ty.size[k]?.$value;
    if (!v || !fluidTimes(v, ty.size[active].$value, ty.scale.pivot.$value)) problems.push(`typography.size.${k} is not typography.size.${active} × typography.scale.pivot (min, max and viewport)`);
  }
  return problems;
}
// hero and display are derived, not chosen: twice title and twice nav at every width.
function derivedSizes(ty) {
  return [['hero', 'title'], ['display', 'nav']].filter(([big, base]) => !ty.size[big] || !ty.size[base] || !fluidTimes(ty.size[big].$value, ty.size[base].$value, 2))
    .map(([big, base]) => `typography.size.${big} is not twice typography.size.${base} (min, max and viewport)`);
}
function sizeFloor(ty) {
  const px = (v) => (typeof v === 'string' ? TYPE_MIN : v.min ? v.min.value : v.value);
  return tokenKeys(ty.size).filter((k) => px(ty.size[k].$value) < TYPE_MIN).map((k) => `typography.size.${k} is ${px(ty.size[k].$value)}px: no size is under ${TYPE_MIN}px`);
}
export function typeScale(tokens) {
  const ty = tokens.typography;
  return [...liveNames(ty, 'size', TYPE_SIZES), ...liveNames(ty, 'weight', TYPE_WEIGHTS), ...leftAliases(ty, 'size'), ...leftAliases(ty, 'weight'),
    ...inactiveSizes(ty), ...derivedSizes(ty), ...sizeFloor(ty)];
}

// The stylesheet sets no size or weight of its own: a font-size reads a size token (the pivot scales the active one,
// itself a size token), a weight a weight token, and the shorthand only inherits. The one literal is the field's floor
// against a phone's zoom, above the smallest size.
const TYPE_RULES = [
  ['font-size', (v) => /^var\(--rk-font-size-[\w-]+\)$/.test(v) || ['var(--_rk-active)', 'calc(var(--_rk-active) * var(--rk-pivot-scale))', 'max(16px, 1rem)'].includes(v), 'a size is a typography.size token'],
  ['--_rk-active', (v) => /^var\(--rk-font-size-[\w-]+\)$/.test(v), 'the active title\'s size is a typography.size token'],
  ['font-weight', (v) => /^var\(--rk-font-weight-[\w-]+\)$/.test(v) || v === 'inherit', 'a weight is a typography.weight token'],
  ['font', (v) => v === 'inherit', 'the shorthand only inherits: size and weight come from their tokens'],
];
// Every declaration of a stylesheet as [selector, property, value, blocks], comments left out. The selector is the
// innermost block's, and blocks names every block around it from the outside in, so a rule inside @media or @container
// keeps its condition, and a declaration beside a nested block is still read.
export function* declarations(css) {
  const open = [];
  for (const [, text, brace] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]*)([{}])/g)) {
    const parts = text.split(';'), head = brace === '{' ? parts.pop().trim().replace(/\s+/g, ' ') : undefined;
    for (const m of parts.map((d) => /^\s*([\w-]+)\s*:([\s\S]*)$/.exec(d)).filter(Boolean)) yield [open.at(-1) ?? '', m[1], m[2].trim(), [...open]];
    if (head === undefined) open.pop(); else open.push(head);
  }
}
export function stylesheetType(css) {
  const rules = new Map(TYPE_RULES.map(([prop, fine, why]) => [prop, { fine, why }]));
  return [...declarations(css)].filter(([, prop, v]) => rules.has(prop) && !rules.get(prop).fine(v))
    .map(([, prop, v]) => `rekta.css sets ${prop}: ${v}: ${rules.get(prop).why}`);
}

// The colour roles (docs/colour.md): these 27 in light and dark, and no other. A role that left stays for one release
// there as a deprecated alias of a role of its own theme; no set laid over a theme gives it a value.
const ROLES = ['bg', 'surface', 'text-primary', 'line', 'text-faint', 'text-quiet', 'accent', 'on-accent',
  ...['info', 'success', 'warning', 'error'].flatMap((s) => [`status-${s}-full`, `status-${s}-tile`]),
  'content-teal', 'content-steel', 'content-violet', 'content-plum', 'content-rose', 'focus', 'hover', 'hover-fill', 'disabled', 'behind', 'glass'];
function rolesOf(tokens, set) {
  const live = [], gone = [];
  walk(tokens.color[set], ['color', set], (p, t) => (t.$deprecated ? gone : live).push({ name: tokenName(p), value: t.$value }));
  return { live, gone };
}
function aliasOfOwnRole(set, value) {
  const to = /^\{color\.([\w-]+)\.([\w.-]+)\}$/.exec(value);
  return !!to && to[1] === set && ROLES.includes(tokenName(['color', set, ...to[2].split('.')]));
}
function setRoles(tokens, set) {
  const { live, gone } = rolesOf(tokens, set), names = new Set(live.map((r) => r.name)), base = ['light', 'dark'].includes(set);
  return [
    ...live.filter((r) => !ROLES.includes(r.name)).map((r) => `color.${set} sets ${r.name}, which is not one of the ${ROLES.length} roles (docs/colour.md): a role that left carries $deprecated in light and dark only`),
    ...(base ? ROLES.filter((n) => !names.has(n)).map((n) => `color.${set} lacks the role ${n}`) : []),
    ...(!base && gone.length ? [`color.${set} sets ${gone.map((r) => r.name).join(', ')}, which left the roles: only light and dark keep it, as an alias`] : []),
    ...gone.filter((r) => !aliasOfOwnRole(set, r.value)).map((r) => `color.${set}.${r.name} is deprecated, so it is an alias of a role of color.${set}, not ${JSON.stringify(r.value)}`),
  ];
}
export function colourRoles(tokens) {
  return Object.keys(tokens.color).filter((k) => !k.startsWith('$')).flatMap((set) => setRoles(tokens, set));
}
// One radius (docs/tiles.md): radius.tile, 0 to 2px, for tiles; everything else is square and needs no token. A radius
// that left stays for one release at 0.
const RADII = ['tile'];
export function radii(tokens) {
  const problems = [], keys = tokenKeys(tokens.radius), live = keys.filter((k) => !tokens.radius[k].$deprecated);
  if (live.join(' ') !== RADII.join(' ')) problems.push(`radius is ${live.join(', ')}; Rekta has one radius, ${RADII.join(', ')} (docs/tiles.md): a radius that left carries $deprecated`);
  const px = (k) => tokens.radius[k].$value.value;
  if (tokens.radius.tile && !(px('tile') >= 0 && px('tile') <= 2)) problems.push(`radius.tile is ${px('tile')}px: a tile is eased by 0 to 2px`);
  for (const k of keys.filter((n) => tokens.radius[n].$deprecated)) if (px(k) !== 0) problems.push(`radius.${k} left the radii, so it is 0 for its last release, not ${px(k)}px`);
  return problems;
}
// Two heights, by pointer (docs/layout.md): a density holds the control height and the button's padding; a row is a
// control's height, so row-height stays one release as its alias.
const DENSITY = ['control-height', 'control-padding'];
export function densities(tokens) {
  const problems = [];
  for (const d of ['comfortable', 'compact']) {
    const n = tokens.density[d], keys = tokenKeys(n), live = keys.filter((k) => !n[k].$deprecated);
    if (live.join(' ') !== DENSITY.join(' ')) problems.push(`density.${d} is ${live.join(', ')}; a density is ${DENSITY.join(', ')} (docs/layout.md): a token that left carries $deprecated`);
    for (const k of keys.filter((x) => n[x].$deprecated)) if (n[k].$value !== `{density.${d}.control-height}`) problems.push(`density.${d}.${k} is deprecated, so it is the alias {density.${d}.control-height}, not ${JSON.stringify(n[k].$value)}`);
  }
  return problems;
}
// Lines only where they structure data (docs/layout.md): a hairline (1px line on an edge) parts a table's
// rows and head and a menu's groups, and nothing else, the rows of a list least of all; space and type part the rest. Corners are square
// but a tile's (radius.tile) and a round mark's (50%).
const HAIRLINES = ['.rk-table thead th { border-bottom }', '.rk-table tbody tr { border-top }', '.rk-table tbody tr:last-child { border-bottom }', '@container rk (max-width: 759.98px) { .rk-table thead tr { border-bottom }',
  '.rk-menu-sep { border-top }'];
// The colour is read by more than lines, so every read of it in any property is held, not only a border's: these are
// the reads that draw no edge (a track, a meter, a scrollbar, a chart's grid, a row picture's frame).
const NOT_LINES = [':root { scrollbar-color }', '[data-rk-wide]:not(.rk-pivot) { scrollbar-color }', '@container rk-facets (min-width: var(--rk-pivot-wide)) { .rk-facets > :not([data-rk-wide], [data-rk-narrow]) { scrollbar-color }',
  '.rk-virtual { scrollbar-color }', '@container rk (min-width: 760px) { @media (min-height: 481px) { .rk-panorama { scrollbar-color }', '.rk-range::-webkit-slider-runnable-track { background }', '.rk-range::-moz-range-track { background }',
  ".rk-range:is(:disabled, [aria-disabled='true'])::-webkit-slider-runnable-track { background }", '.rk-meter { background }', '.rk-chart-grid line { stroke }', '.rk-row-pic { outline }'];
// The one conditional line: where glass is the ground (more contrast, less transparency, the black ground), the app
// bar keeps a hairline on its edge toward the page; on glass it has none. Each state is asked for by the system and by
// the root's switch.
const APPBAR_EDGE = ["@media (prefers-contrast: more) { :root:not([data-contrast='normal']) .rk-appbar { box-shadow }", ":root[data-contrast='more'] .rk-appbar { box-shadow }",
  "@media (prefers-reduced-transparency: reduce) { :root:not([data-transparency='normal']) .rk-appbar { box-shadow }", ":root[data-transparency='reduce'] .rk-appbar { box-shadow }",
  "@media (prefers-color-scheme: dark) { :root[data-ground='black']:not([data-theme='light']) .rk-appbar { box-shadow }", ":root[data-ground='black'][data-theme='dark'] .rk-appbar { box-shadow }"];
function lineReads(css) {
  return [...declarations(css.replace(DEPRECATED_BLOCK, ''))].filter(([, , v]) => v.includes('var(--rk-line)')).map(([, prop, , blocks]) => `${blocks.join(' { ')} { ${prop} }`);
}
function roundings(css) {
  return [...declarations(css)].filter(([, prop, v]) => /^border(?:-[a-z]+)*-radius$/.test(prop) && !['0', '50%', 'var(--rk-radius-tile)'].includes(v))
    .map(([sel, prop, v]) => `rekta.css rounds ${sel} by ${prop}: ${v}: corners are square, a tile's radius.tile, a round mark's 50%`);
}
export function stylesheetSurfaces(css) {
  const reads = lineReads(css);
  return [...roundings(css),
    ...reads.filter((r) => ![...HAIRLINES, ...APPBAR_EDGE, ...NOT_LINES].includes(r)).map((r) => `rekta.css reads line at ${r}: lines only where they structure data (docs/layout.md), the ${HAIRLINES.length} HAIRLINES and the app bar's edge where glass is the ground (APPBAR_EDGE) in scripts/build.mjs; a read that draws no edge belongs in NOT_LINES`),
    ...HAIRLINES.filter((h) => !reads.includes(h)).map((h) => `rekta.css draws no hairline at ${h}: a table's rows and a menu's groups keep theirs`),
    ...APPBAR_EDGE.filter((h) => !reads.includes(h)).map((h) => `rekta.css draws no hairline at ${h}: where glass is the ground, the app bar keeps its edge`)];
}

// A part that left stays for one release, marked in the stylesheet by a block that opens with "/* deprecated:" and ends
// with "/* end deprecated */"; only there may a rule still read the tokens that left with it.
const DEPRECATED_BLOCK = /\/\* deprecated:[\s\S]*?\/\* end deprecated \*\//g;

// What of Rekta's own reads a deprecated token: files is { path: text }. A product may read one for a release; Rekta's
// stylesheet (outside its deprecated blocks), script and showcase never do.
export function deprecatedReads(tokens, files) {
  const problems = [], gone = deprecatedTokens(tokens);
  for (const [file, text] of Object.entries(files)) {
    for (const m of text.replace(DEPRECATED_BLOCK, '').matchAll(/--rk-([a-z][\w-]*\w)/g)) if (gone.has(m[1])) problems.push(`${file} reads --rk-${m[1]}, which is deprecated: ${gone.get(m[1])}`);
  }
  return problems;
}

// Markup that left and stays for one release (docs/forms.md, docs/data.md): each says what to use instead.
const DEPRECATED_MARKUP = [
  { what: 'rk-dots--beads', test: /\brk-dots--beads\b/, instead: 'the large busy line (rk-busy-large, docs/data.md#progress)' },
  { what: 'a radio drawn as a checkbox (label.rk-switch around input[type=radio])', test: /<label\b[^>]*\bclass=["'][^"']*\brk-switch\b[^"']*["'][^>]*>(?:(?!<\/label>)[\s\S])*?<input\b[^>]*\btype=["']?radio\b/, instead: 'segments (rk-segments), a select or a combobox (docs/forms.md#inputs)' },
];

// What of Rekta's own uses markup that left: files is { path: text }. A product may use it for a release; Rekta's script
// and showcase never do.
export function deprecatedUses(files) {
  const problems = [];
  for (const [file, text] of Object.entries(files)) {
    for (const d of DEPRECATED_MARKUP) if (d.test.test(text)) problems.push(`${file} uses ${d.what}, which is deprecated: use ${d.instead}`);
  }
  return problems;
}

// A colour of a file beside the tokens (an accent's): #rrggbb, or an alias to a colour token, resolved.
function resolveColor(tokens, v) {
  let t = { $value: v };
  while (typeof t.$value === 'string' && t.$value.startsWith('{')) t = resolveAlias(tokens, t.$value);
  return toHex8(parse(t.$value));
}
// The public hooks (tokens/rekta.hooks.json): --rk- properties that are not tokens, by name without the prefix.
export function loadHooks() { return JSON.parse(readFileSync(join(root, 'tokens', 'rekta.hooks.json'), 'utf8')).hooks; }

// typography.metrics are Figtree's hhea ascender and descender per em; read them from the shipped face so the tokens cannot drift from it.
function faceMetrics(buf) {
  const tables = new Map();
  for (let i = 0; i < buf.readUInt16BE(4); i++) tables.set(buf.toString('latin1', 12 + 16 * i, 16 + 16 * i), buf.readUInt32BE(20 + 16 * i));
  const hhea = tables.get('hhea'), head = tables.get('head');
  if (hhea === undefined || head === undefined) throw new Error('no hhea or head table');
  const em = buf.readUInt16BE(head + 18);
  return { ascent: buf.readInt16BE(hhea + 4) / em, descent: -buf.readInt16BE(hhea + 6) / em };
}
export function fontMetricsProblems(tokens, file = join(root, 'core', 'fonts', 'figtree-400.ttf'), read = readFileSync) {
  let got;
  try { got = faceMetrics(read(file)); } catch (e) { return [`${file} cannot be read as a font (${e.code || e.message})`]; }
  return Object.entries(got).filter(([k, v]) => Math.abs(tokens.typography.metrics[k].$value - v) > 0.005)
    .map(([k, v]) => `typography.metrics.${k} is ${tokens.typography.metrics[k].$value}, but the shipped face (core/fonts/figtree-400.ttf, hhea) has ${v}`);
}

function fontsCss() {
  const ranges = JSON.parse(readFileSync(join(root, 'scripts', 'font-ranges.json'), 'utf8'));
  const rule = (subset) => `@font-face { font-family: Figtree; font-style: normal; font-weight: 300 700; font-display: swap; src: url(fonts/figtree-${subset}-wght.woff2) format('woff2'); unicode-range: ${ranges[subset]}; }`;
  return '/* Figtree (SIL OFL 1.1), variable, weights 300 to 700. Ship these files with the app; never load them from a CDN. */\n' + Object.keys(ranges).map(rule).join('\n') + '\n';
}

// The ES module becomes a classic script: export statements go, the module's names are gathered on window.Rekta.
export function toGlobal(esm, global = 'Rekta', what = 'Rekta Design behaviour', from = 'src/js/rekta.js') {
  const names = [...esm.matchAll(/^export\s+(?:async\s+function\*?|function\*?|const|class|let)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
  const body = esm.replace(/^export\s+(async\s+function|function|const|class|let)\s/gm, '$1 ').replace(/^export\s*\{[^}]*\};?\s*$/gm, '');
  if (/^export\b/m.test(body)) throw new Error(`${from} has an export the classic script cannot carry`);
  return `/* ${what}, classic script. Generated from ${from} by scripts/build.mjs; do not edit. */\n(function () {\n${body}\nwindow.${global} = { ${names.join(', ')} };\n})();\n`;
}

// Said by --check without failing it: trade-offs the docs name (accessibility.md), measured on every build.
const notes = [];
// The text colours allowed on glass, and the parts of rekta.css that stand on it: the app bar and everything in it
// (.rk-appbar, .rk-ab, .rk-ab-*), but not its "more" menu, which floats on bg.
const GLASS_TEXT = ['text-primary', 'text-quiet'];
const GLASS_PARTS = { '.rk-appbar': /\.rk-(?:appbar|ab(?:-(?!menu\b)[\w-]+)?)(?![\w-])/ };

// A see-through window (docs/shell.md) is blended whole, its text too, over a blur of what lies behind, as stored sRGB
// values. Any colour may lie behind it; the contrast is lowest behind a grey (every channel equal), so all 256 greys.
const BEHIND = Array.from({ length: 256 }, (_, i) => toHex8({ r: i / 255, g: i / 255, b: i / 255, a: 1 }));
function blend(css, behind, opacity) {
  const top = parse(css), under = parse(behind), mix = (k) => top[k] * opacity + under[k] * (1 - opacity);
  return toHex8({ r: mix('r'), g: mix('g'), b: mix('b'), a: 1 });
}
// The strong step lets as much through as glass; at the slight one text-primary and text-quiet keep the text
// contrast on bg and surface over every colour behind (docs/colour.md).
function seeThroughProblems(theme, c, windows, text) {
  const problems = [], strong = windows['window-translucent-strong'], slight = windows['window-translucent-slight'];
  const glass = +parse(c.glass).a.toFixed(2);
  if (strong !== glass) problems.push(`${theme}: window-translucent-strong is ${strong}, glass lets ${glass} through`);
  for (const bg of ['bg', 'surface']) for (const fg of ['text-primary', 'text-quiet']) {
    const r = Math.min(...BEHIND.map((x) => contrast(blend(c[fg], x, slight), blend(c[bg], x, slight))));
    if (r < text) problems.push(`${theme}: ${fg} on ${bg} in a see-through window at window-translucent-slight is ${r.toFixed(2)}:1 at worst, needs ${text}:1`);
  }
  return problems;
}

// Every group of rekta.tokens.json reaches the stylesheet and the resolved JSON; both lists of groups are kept by hand.
const JSON_KEY = { color: 'themes', density: 'densities' };
function groupsMissingFromOutputs(tokens, css, json) {
  const problems = [];
  for (const g of Object.keys(tokens).filter((k) => !k.startsWith('$'))) {
    const names = collect(tokens, tokens[g], [g]).map((x) => x.name);
    if (!names.length) { problems.push(`token group ${g} holds no token`); continue; }
    if (!names.some((n) => css.includes(`--${PREFIX}-${n}:`))) problems.push(`token group ${g} does not reach the stylesheet`);
    const key = JSON_KEY[g] ?? g;
    if (!json[key] || !Object.keys(json[key]).length) problems.push(`token group ${g} does not reach the resolved JSON as ${key}`);
  }
  return problems;
}

// The fixed measures (tokens/rekta.fixed.json): lengths the same in every theme and density, each with its rule.
export function loadFixed() { return JSON.parse(readFileSync(join(root, 'tokens', 'rekta.fixed.json'), 'utf8')); }
// Every length a stylesheet writes, in px (a rem is 16), with the selector and property it stands in; a query's are
// under its at-rule (selector '@…', property ''), a keyframe's under '@keyframes name from'. Zero is no measure.
export function cssLengths(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')), lineAt = (i) => src.slice(0, i).split('\n').length;
  const out = [], lengths = (text, at, sel, prop) => {
    for (const m of text.matchAll(/(?<![\w.-])(-?\d*\.?\d+)(px|rem)\b/g)) {
      const px = Math.abs(+m[1]) * (m[2] === 'rem' ? 16 : 1);
      if (px) out.push({ sel, prop, px, text: m[0], line: lineAt(at + m.index) });
    }
  };
  for (const m of src.matchAll(/@(?:media|container)[^{]*/g)) lengths(m[0], m.index, m[0].trim().replace(/\s+/g, ' '), '');
  const frames = [...src.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)].map((m) => {
    let depth = 1, end = m.index + m[0].length;
    for (; depth && end < src.length; end++) depth += src[end] === '{' ? 1 : src[end] === '}' ? -1 : 0;
    return { name: m[1], start: m.index, end };
  });
  for (const m of src.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const frame = frames.find((k) => m.index > k.start && m.index < k.end);
    const sel = `${frame ? `@keyframes ${frame.name} ` : ''}${m[1].trim().replace(/\s+/g, ' ')}`;
    let at = m.index + m[0].indexOf('{') + 1;
    for (const decl of m[2].split(';')) {
      const colon = decl.indexOf(':');
      if (colon > 0) lengths(decl.slice(colon + 1), at + colon + 1, sel, decl.slice(0, colon).trim());
      at += decl.length + 1;
    }
  }
  return out;
}
// Where an empty selector part may stand: the line and the ring hold on every element.
const ANYWHERE = new Set(['border', 'outline', 'outline-offset']);
// A selector list is told apart at its top-level commas; a keyframe's name and a query's at-rule stay with each piece.
export function subjects(sel) {
  const [, head = '', list] = sel.match(/^(@keyframes [\w-]+ |@media |@container [\w-]+ )?(.*)$/), out = [];
  let depth = 0, from = 0;
  for (let i = 0; i < list.length; i++) {
    if ('([' .includes(list[i])) depth++;
    else if (')]'.includes(list[i])) depth--;
    else if (list[i] === ',' && !depth) { out.push(head + list.slice(from, i).trim()); from = i + 1; }
  }
  return [...out, head + list.slice(from).trim()];
}
// A part names what a selector ends in (its subject), after a combinator or at its start: '.rk-a' is not the end of
// '.rk-b .rk-a-x', and what a descendant selector adds is a place of its own. The empty part is any.
export function endsInPart(subject, part) {
  if (!part) return true;
  return subject.endsWith(part) && !/[^\s>+~]/.test(subject.at(-part.length - 1) || ' ');
}
// What the list says against the stylesheet and the script: each length in css is claimed by an entry of the same
// value at a [selector part, property] it names (the property or one of its longhands), and each entry with places
// claims one; a js entry's text is in js; a token written out has the token's value. anchors(file) gives a docs
// page's heading anchors.
export function fixedProblems(css, js, list, tokensJson, anchors) {
  const problems = [], all = [...Object.entries(list.fixed), ...Object.entries(list.writtenOut)];
  // outline-offset is no longhand of outline.
  const prop = (want, have) => have === want || (!!want && have.startsWith(`${want}-`) && have !== 'outline-offset');
  const claims = (e, l, subject) => Math.abs(e.px - l.px) < 1e-9 && (e.css || []).some(([part, p]) => endsInPart(subject, part) && prop(p, l.prop));
  const lengths = cssLengths(css), used = new Set();
  for (const l of lengths) {
    const by = subjects(l.sel).map((subject) => all.filter(([, e]) => claims(e, l, subject)));
    if (by.some((b) => !b.length)) problems.push(`rekta.css:${l.line} writes ${l.text} (${l.prop || l.sel}) in ${l.sel.slice(0, 80)}: no fixed measure says it (tokens/rekta.fixed.json); read a token, or add the measure with its rule`);
    for (const [id] of by.flat()) used.add(id);
  }
  for (const [id, e] of all) {
    if (!/^[a-z][a-z0-9-]*$/.test(id)) problems.push(`tokens/rekta.fixed.json: "${id}" is not a lowercase name`);
    if (!(typeof e.px === 'number' && e.px > 0)) problems.push(`tokens/rekta.fixed.json: ${id} has no length in px`);
    if (e.css && !used.has(id)) problems.push(`tokens/rekta.fixed.json: ${id} (${e.px}px) is written nowhere it says in rekta.css`);
    for (const s of e.js || []) if (!js.includes(s)) problems.push(`tokens/rekta.fixed.json: ${id} expects rekta.js to say ${s}, and it does not`);
    if (!e.css && !e.js && !e.derived) problems.push(`tokens/rekta.fixed.json: ${id} names no place in rekta.css or rekta.js and is not derived`);
    for (const [part, p] of e.css || []) if (!part && !ANYWHERE.has(p)) problems.push(`tokens/rekta.fixed.json: ${id} claims ${p || 'any property'} under any selector; name the selectors it is written in`);
  }
  for (const [id, e] of Object.entries(list.fixed)) {
    if (!e.rule) problems.push(`tokens/rekta.fixed.json: ${id} names no rule`);
    const [file, anchor] = String(e.see || '').split('#'), known = anchors(file);
    if (!known) problems.push(`tokens/rekta.fixed.json: ${id} points to ${e.see}, which is no page of docs/`);
    else if (anchor && !known.has(anchor)) problems.push(`tokens/rekta.fixed.json: ${id} points to ${e.see}, and ${file} has no such heading`);
  }
  for (const [id, e] of Object.entries(list.writtenOut)) {
    const [g, k] = e.token.split('.'), v = tokensJson[g]?.[k];
    if (typeof v !== 'number' || Math.abs(v + (e.offset || 0) - e.px) > 1e-9) problems.push(`tokens/rekta.fixed.json: ${id} writes ${e.px}px for ${e.token}${e.offset ? ` ${e.offset > 0 ? '+' : '-'} ${Math.abs(e.offset)}` : ''}, which is ${v}`);
  }
  return problems;
}

// docs/own-elements.md (The list) names the same measures as tokens/rekta.fixed.json, with the same lengths.
export function fixedTableProblems(doc, list) {
  const problems = [], from = doc.indexOf('### The list'), to = doc.indexOf('\n## ', from);
  const table = new Map([...doc.slice(from, to).matchAll(/^\| `([a-z0-9-]+)` \| ([\d.]+) \|/gm)].map((m) => [m[1], +m[2]]));
  for (const [id, e] of Object.entries(list.fixed)) if (table.get(id) !== e.px) problems.push(`docs/own-elements.md (The list) ${table.has(id) ? `says ${table.get(id)}px for` : 'lacks'} ${id}${table.has(id) ? `, tokens/rekta.fixed.json ${e.px}px` : ''}`);
  for (const id of table.keys()) if (!(id in list.fixed)) problems.push(`docs/own-elements.md (The list) names ${id}, which tokens/rekta.fixed.json does not`);
  return problems;
}

// The sound family (tokens/rekta.sound.json): a recipe, no audio file (docs/sound.md).
export function loadSound() { return JSON.parse(readFileSync(join(root, 'tokens', 'rekta.sound.json'), 'utf8')).sound; }
// A figure as samples at full level, by the formula of docs/sound.md (The tone).
export function soundSamples(sound, notes, rate = 48000) {
  const { base, partials, peak, floor, attack, decay } = sound;
  const envelope = (t) => (t <= attack ? floor * (peak / floor) ** (t / attack) : peak * (floor / peak) ** ((t - attack) / (decay - attack)));
  const out = new Float64Array(Math.ceil((Math.max(...notes.map(([start]) => start)) + decay) * rate / 1000));
  for (const [start, note] of notes) {
    for (let i = Math.ceil(start * rate / 1000); i < out.length; i++) {
      const t = i * 1000 / rate - start;
      if (t > decay) break;
      out[i] += envelope(t) * partials.reduce((sum, [multiple, share]) => sum + share * Math.sin(2 * Math.PI * base * note * multiple * t / 1000), 0);
    }
  }
  return out;
}
// The tables of docs/sound.md as the recipe writes them.
function soundTables({ figures, silence, partials, ...values }) {
  const by = (pairs) => pairs.map(([a, b]) => `${a} × ${b}`).join(', '), rows = (list) => list.map((cells) => `| ${cells.join(' | ')} |`);
  const situations = Object.keys(silence.notification), head = ['Event', ...situations.map((name) => name.replaceAll('-', ' '))];
  return {
    silence: rows([head, ...Object.entries(silence).map(([event, at]) => [`\`${event}\``, ...situations.map((name) => at[name])])]),
    figures: rows(Object.entries(figures).map(([event, f]) => [`\`${event}\``, f.reason, by(f.notes)])),
    values: Object.entries({ ...values, partials: by(partials) }).map(([name, v]) => `| \`${name}\` | ${v} |`),
  };
}
// The recipe against its own rules (no figure too long, none clipping, critical the arrival twice and no louder) and
// docs/sound.md against the recipe: every row of its three tables, and no row more.
export function soundProblems(sound, doc) {
  const problems = [], say = (text) => problems.push(`tokens/rekta.sound.json: ${text}`), loudest = {};
  for (const [event, { notes }] of Object.entries(sound.figures)) {
    const samples = soundSamples(sound, notes), ms = Math.max(...notes.map(([start]) => start)) + sound.decay;
    loudest[event] = samples.reduce((top, v) => Math.max(top, Math.abs(v)), 0);
    if (!(ms <= sound.longest)) say(`${event} lasts ${ms}ms, longer than ${sound.longest}ms`);
    if (!(loudest[event] < 1)) say(`${event} reaches ${loudest[event].toFixed(2)} of full scale and clips`);
  }
  const once = sound.figures.notification.notes, twice = sound.figures.critical.notes, again = twice[once.length]?.[0];
  if (JSON.stringify(twice) !== JSON.stringify([...once, ...once.map(([start, note]) => [start + again, note])])) say('critical is not the notification\'s figure twice');
  else if (loudest.critical > loudest.notification + 1e-3) say('critical is louder than a notification');
  const tables = Object.values(soundTables(sound)).flat(), written = doc.split('\n').filter((line) => /^\| (`|Event \| calm)/.test(line));
  for (const row of tables) if (!written.some((line) => line.startsWith(row))) problems.push(`docs/sound.md lacks the row "${row}" of tokens/rekta.sound.json`);
  if (written.length !== tables.length) problems.push(`docs/sound.md has ${written.length} rows for the ${tables.length} of tokens/rekta.sound.json`);
  return problems;
}

function check(tokens) {
  // A theme without a role cannot be resolved: name the role before anything resolves it.
  const roles = colourRoles(tokens);
  if (roles.length) return roles;
  const problems = [];
  const t = buildTokensJson(tokens, 'check');
  problems.push(...groupsMissingFromOutputs(tokens, buildTokensCss(tokens), t));
  if (problems.length) return problems;
  const STATUS = ['info', 'success', 'warning', 'error'];
  // The showcase's ground, a picture (docs/shell.md): its bands and cells as groundSamples measures them.
  const sky = JSON.parse(readFileSync(join(root, 'site', 'sky.json'), 'utf8')), cells = GROUND.columns * GROUND.rows;
  if (sky.bands.length !== cells || sky.cells.length !== cells) problems.push(`site/sky.json holds ${sky.bands.length} bands and ${sky.cells.length} cells, needs ${cells} of each`);
  // A contrast set changes only colours its theme has, and never the accent: that slot is the product's.
  for (const [theme, set] of Object.entries(CONTRAST)) {
    const own = new Set();
    walk(tokens.color[theme], ['color', theme], (p) => own.add(tokenName(p)));
    walk(tokens.color[set], ['color', set], (p) => {
      const n = tokenName(p);
      if (!own.has(n)) problems.push(`color.${set} sets ${n}, which color.${theme} does not have`);
      if (n === 'accent' || n === 'on-accent') problems.push(`color.${set} sets ${n}: the accent is the product's (docs/platforms.md)`);
    });
  }
  // The black ground changes only colours the dark theme has, and never the accent.
  walk(tokens.color[BLACK], ['color', BLACK], (p) => {
    const n = tokenName(p);
    if (!(n in t.themes.dark)) problems.push(`color.${BLACK} sets ${n}, which color.dark does not have`);
    if (n === 'accent' || n === 'on-accent') problems.push(`color.${BLACK} sets ${n}: the accent is the product's (docs/platforms.md)`);
  });
  // Dusk carries its picture's cast in the neutrals and what is mixed from them (the veils, disabled, behind, glass):
  // status, content fills and the accent stay those of the theme below.
  for (const set of Object.values(DUSK)) walk(tokens.color[set], ['color', set], (p) => {
    const n = tokenName(p);
    if (![...NEUTRALS, ...MIXED].includes(n)) problems.push(`color.${set} sets ${n}: dusk changes only the neutrals and ${MIXED.join(', ')} (docs/colour.md)`);
  });
  // The neutrals carry a cast, never a hue: a chroma of at most 0.022, measured to three decimal places. The rounding
  // carries weight (dusk-dark's ground measures 0.02202), so colour.md says it, in the words checked here.
  const CAST = 0.022, castRule = `at a chroma of at most ${CAST} (OKLCH, measured to three decimal places)`;
  if (!readFileSync(join(root, 'docs', 'colour.md'), 'utf8').replace(/\s+/g, ' ').includes(castRule)) problems.push(`docs/colour.md (Neutral surfaces) does not say how the neutrals' chroma is measured: "${castRule}"`);
  for (const theme of Object.keys(THEMES)) {
    const c = t.themes[theme];
    // More contrast holds every text pair at 7:1 (WCAG AAA); marks keep 3:1.
    const text = ALL_TEXT[theme];
    for (const n of NEUTRALS) {
      const chroma = oklch(c[n])[1];
      if (+chroma.toFixed(3) > CAST) problems.push(`${theme}: ${n} ${c[n]} has a chroma of ${chroma.toFixed(3)}, a neutral's is at most ${CAST}`);
    }
    const need = (fg, bg, min, what) => { const r = contrast(c[fg], c[bg]); if (r < min) problems.push(`${theme}: ${what} ${fg} on ${bg} is ${r.toFixed(2)}:1, needs ${min}:1`); };
    for (const bg of ['bg', 'surface']) {
      need('text-primary', bg, text, 'text');
      need('text-quiet', bg, text, 'secondary text');
      need('text-faint', bg, text, 'placeholder');
      need('focus', bg, 3, 'focus ring');
      need('accent', bg, 3, 'accent');
      for (const s of STATUS) need(`status-${s}-full`, bg, 3, 'status mark');
    }
    need('on-accent', 'accent', text, 'text');
    // The plain toast is ink with ground-coloured words; a neutral tag's square in it takes the words' colour (rekta.css).
    need('bg', 'text-primary', text, 'a tag\'s word and neutral square in an ink toast');
    for (const s of STATUS) need('text-primary', `status-${s}-tile`, text, 'tile text');
    // On black, a surface and a hairline stand off the ground at least as far as on the dark ground (docs/colour.md).
    if (THEMES[theme].over) {
      const d = t.themes[THEMES[theme].over];
      for (const fg of ['surface', 'line']) need(fg, 'bg', +contrast(d[fg], d.bg).toFixed(2), `as on the ground of ${THEMES[theme].over}, ${fg === 'surface' ? 'a surface' : 'a hairline'}`);
    }
    // Text on glass: the blur averages what is behind, so all white and all black are the limits. Only text-primary
    // and text-quiet may stand on it (docs/colour.md); rekta.css is held to that below.
    for (const behind of ['#ffffff', '#000000']) for (const fg of GLASS_TEXT) {
      const r = contrast(c[fg], over(c.glass, behind));
      if (r < text) problems.push(`${theme}: ${fg} on glass over ${behind} is ${r.toFixed(2)}:1, needs ${text}:1`);
    }
    // See-through windows are opaque under more contrast and on the black ground; the other themes are measured.
    if (['light', 'dark'].includes(THEMES[theme].pair) && !THEMES[theme].over) problems.push(...seeThroughProblems(theme, c, t.window, text));
    // Over a picture, text on glass holds as over white and black, and the showcase's own picture keeps the advice.
    const ground = groundCheck(sky.bands, sky.cells, c);
    if (ground.text < text) problems.push(`${theme}: text on glass over site/sky.webp is ${ground.text.toFixed(2)}:1, needs ${text}:1`);
    for (const a of ground.advice) problems.push(`${theme}: site/sky.webp, the showcase's ground: ${a}`);
    // Statuses must stay apart under red-green colour blindness (OKLab distance of the simulated colours).
    for (const form of ['full', 'tile']) for (const kind of ['protan', 'deutan']) {
      for (let i = 0; i < STATUS.length; i += 1) for (let j = i + 1; j < STATUS.length; j += 1) {
        const d = distance(c[`status-${STATUS[i]}-${form}`], c[`status-${STATUS[j]}-${form}`], kind);
        if (d < 0.09) problems.push(`${theme}: ${STATUS[i]} and ${STATUS[j]} ${form} are ${d.toFixed(3)} apart under ${kind}, need 0.09`);
      }
    }
    // Under blue-yellow colour blindness (tritan) the separation is reported, not required: the word on every status
    // tile carries the meaning there (docs/accessibility.md).
    for (const form of ['full', 'tile']) for (let i = 0; i < STATUS.length; i += 1) for (let j = i + 1; j < STATUS.length; j += 1) {
      const d = distance(c[`status-${STATUS[i]}-${form}`], c[`status-${STATUS[j]}-${form}`], 'tritan');
      if (d < 0.09) notes.push(`${theme}: ${STATUS[i]} and ${STATUS[j]} ${form} are ${d.toFixed(3)} apart under tritan (0.09 is required under protan and deutan)`);
    }
    // A content fill (docs/tiles.md) carries ink like a status tile, and stays apart from status so it never reads as
    // one. One that is the surface (the contrast sets: plain under more contrast) has nothing to keep apart.
    for (const name of Object.keys(c).filter((n) => n.startsWith('content-'))) {
      need('text-primary', name, text, 'tile text');
      if (c[name] === c.surface) continue;
      const apart = apartFromStatus(c[name], c), tritan = apart.nearest.tritan;
      for (const p of apart.problems) problems.push(`${theme}: ${name} ${c[name]}: ${p}`);
      if (tritan.distance < 0.09) notes.push(`${theme}: ${name} is ${tritan.distance.toFixed(3)} from status-${tritan.status}-${tritan.form} under tritan`);
    }
  }
  // The advice speaks where it should: black and white stripes are busy, a saturated gradient tints the glass.
  const stripes = groundCheck(['#000000', '#ffffff'], Array(cells).fill(['#000000', '#ffffff']), t.themes.light);
  const vivid = groundCheck(['#ff6a00', '#ff0062', '#7a00ff'], [['#ff6a00']], t.themes.light);
  if (stripes.calm) problems.push('groundCheck finds black and white stripes calm');
  if (vivid.grey) problems.push('groundCheck finds the glass over a saturated gradient grey');
  // The edge of "more than a quarter": a quarter of the cells busy is calm, one more is not.
  const quarter = (k) => Array.from({ length: cells }, (_, i) => (i < k ? ['#000000', '#ffffff'] : ['#808080', '#808080']));
  if (!groundCheck(['#808080'], quarter(cells / 4), t.themes.light).calm) problems.push('groundCheck finds a ground busy with exactly a quarter of its cells over 3:1 inside');
  if (groundCheck(['#808080'], quarter(cells / 4 + 1), t.themes.light).calm) problems.push('groundCheck finds a ground calm with more than a quarter of its cells over 3:1 inside');
  // A picture smaller than the grid gives every empty cell the pixel under its centre. One pixel high, black with a
  // white pixel at the middle of each column of cells: busy only in the first row, every other cell white.
  for (const [w, h, busy, rest] of [[1, 1, 0, '#000000'], [1600, 1, GROUND.columns, '#ffffff']]) {
    const data = Uint8Array.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 || Math.floor(i / 4) % (w / GROUND.columns) === w / GROUND.columns / 2 ? 255 : 0));
    try {
      const s = groundSamples({ data, width: w, height: h }), r = groundCheck(s.bands, s.cells, t.themes.light);
      const off = s.bands.slice(GROUND.columns).find((b) => b !== rest);
      if (s.bands.length !== cells || Math.round(r.busy * cells) !== busy || off) problems.push(`groundSamples on a ${w} × ${h} picture: ${s.bands.length} bands, ${Math.round(r.busy * cells)} busy cells, a band ${off || rest}; needs ${cells}, ${busy} and ${rest} below the first row`);
    } catch (e) { problems.push(`groundSamples on a ${w} × ${h} picture: ${e.message}`); }
  }
  // Every named accent holds the accent rules in each theme and contrast set (docs/colour.md).
  for (const [name, a] of Object.entries(t.accents)) {
    if (!/^[a-z][a-z-]*$/.test(name)) problems.push(`tokens/rekta.accents.json: "${name}" is not a lowercase name`);
    for (const [theme, text] of Object.entries(ALL_TEXT)) {
      if (!a[theme] || !a[theme].accent || !a[theme]['on-accent']) { problems.push(`tokens/rekta.accents.json: ${name} has no accent and on-accent for ${THEMES[theme].pair}`); continue; }
      for (const p of accentCheck(a[theme].accent, a[theme]['on-accent'], t.themes[theme], text).problems) problems.push(`${theme}: accent ${name} ${a[theme].accent}: ${p}`);
    }
  }
  const picked = loadAccents();
  problems.push(...accentVeilProblems(t.accents, t.themes, ALL_TEXT, (name, theme) => accentVeil(name, picked[name][THEMES[theme].pair])));
  for (const [old, to] of Object.entries(loadSuccessors())) if (!(to in t.accents) || old in t.accents) problems.push(`tokens/rekta.accents.json: the successor of ${old} is ${to}: a name that left leads to an accent that stands`);
  problems.push(...ruleProblems(t, THEMES), ...borrowedProblems(valueSources()), ...ownValuesSelfTest(t));
  // Every --rk- property the stylesheet reads is a token or a documented hook.
  const css = readFileSync(join(root, 'src', 'css', 'rekta.css'), 'utf8');
  // On glass only the text colours measured above: a rule that colours a part of a glass surface in a lower one
  // fails (disabled stays allowed: it is not text to read, WCAG 1.4.3). A new glass surface names its parts here.
  for (const [, sel, body] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = sel.trim().split(/,(?![^(]*\))/).map((x) => x.trim());
    if (/background(?:-color)?\s*:[^;]*var\(--rk-glass\)/.test(body)) {
      for (const x of selectors) if (!(x in GLASS_PARTS)) problems.push(`rekta.css puts ${x} on glass: add its parts to GLASS_PARTS in scripts/build.mjs, so the text on it is checked`);
    }
    const color = /(?:^|;)\s*color\s*:\s*var\(--rk-([\w-]+)\)/.exec(body);
    if (!color || GLASS_TEXT.includes(color[1]) || !/^text-/.test(color[1])) continue;
    for (const x of selectors) for (const [host, parts] of Object.entries(GLASS_PARTS)) {
      if (parts.test(x)) problems.push(`rekta.css colours ${x} in ${color[1]} on glass (${host}): only ${GLASS_TEXT.join(' and ')} stand on glass`);
    }
  }
  const defined = new Set();
  for (const g of ['color']) walk(tokens.color.light, ['color', 'light'], (p) => defined.add(tokenName(p)));
  for (const g of ['typography', 'spacing', 'radius', 'size', 'motion', 'timing', 'layer', 'window', 'breakpoint']) walk(tokens[g], [g], (p) => defined.add(tokenName(p)));
  walk(tokens.density.comfortable, ['density', 'comfortable'], (p) => defined.add(tokenName(p)));
  const HOOKS = new Set(Object.keys(loadHooks()));
  // The docs' table of public hooks names exactly these (the product's series codes as one row, -1 to -8).
  {
    const doc = readFileSync(join(root, 'docs', 'behaviour.md'), 'utf8');
    const a = doc.indexOf('### Public hooks'), b = doc.indexOf('\n### ', a + 1);
    const table = new Set([...doc.slice(a, b).matchAll(/`--rk-([\w-]+)`/g)].map((m) => m[1]));
    for (const h of HOOKS) if (!table.has(h) && !(/^series-[2-7]$/.test(h) && table.has('series-1') && table.has('series-8'))) problems.push(`docs/behaviour.md (Public hooks) lacks --rk-${h}`);
    for (const h of table) if (!HOOKS.has(h)) problems.push(`docs/behaviour.md (Public hooks) lists --rk-${h}, which tokens/rekta.hooks.json does not`);
  }
  // Every function the script exports has its words in the docs.
  {
    const doc = readFileSync(join(root, 'docs', 'behaviour.md'), 'utf8'), script = readFileSync(join(root, 'src', 'js', 'rekta.js'), 'utf8');
    for (const [, name] of script.matchAll(/^export (?:async )?function (\w+)/gm)) if (!new RegExp(`\`${name}\\b`).test(doc)) problems.push(`docs/behaviour.md does not name ${name}(), which src/js/rekta.js exports`);
  }
  // Every content fill has its rule in rekta.css (docs/tiles.md), and no rule names one that is not a token.
  {
    const fills = Object.keys(t.themes.light).filter((n) => n.startsWith('content-')).map((n) => n.slice(8));
    const ruled = new Set([...css.matchAll(/\[data-rk-fill='([\w-]+)'\]\s*\{\s*--_rk-fill:\s*var\(--rk-content-([\w-]+)\)/g)].filter((m) => m[1] === m[2]).map((m) => m[1]));
    for (const f of fills) if (!ruled.has(f)) problems.push(`rekta.css has no rule for the content fill ${f} ([data-rk-fill='${f}'] { --_rk-fill: var(--rk-content-${f}) })`);
    for (const f of ruled) if (!fills.includes(f)) problems.push(`rekta.css fills tiles with content-${f}, which is not a token`);
  }
  for (const m of css.matchAll(/var\(--rk-([\w-]+)/g)) {
    if (!defined.has(m[1]) && !HOOKS.has(m[1])) problems.push(`rekta.css reads --rk-${m[1]}, which is neither a token nor a public hook`);
  }
  problems.push(...typeScale(tokens), ...radii(tokens), ...densities(tokens), ...stylesheetSurfaces(css));
  {
    const own = ['src/css/rekta.css', 'src/js/rekta.js', 'site/site.css', 'site/site.js', 'site/site-head.js', 'site/index.html', 'site/pages.css', 'site/pages.js', 'site/pages/home.html', 'site/pages/shell.html', 'scripts/build-site.mjs', 'scripts/lib/site-pages.mjs'];
    problems.push(...deprecatedReads(tokens, Object.fromEntries(own.map((f) => [f, readFileSync(join(root, f), 'utf8')]))));
    problems.push(...deprecatedUses(Object.fromEntries(own.filter((f) => f !== 'src/css/rekta.css').map((f) => [f, readFileSync(join(root, f), 'utf8')]))));
    // The check itself: each planted use fails with exactly one problem that names it, and clean text passes.
    const plants = [
      ['the beads', { 'planted.html': '<div class="rk-dots rk-dots--beads"><i></i></div>' }, 'rk-dots--beads'],
      ['a radio drawn as a checkbox', { 'planted.html': '<label class="rk-switch"><input type="radio" name="x"> a</label>' }, 'a radio drawn as a checkbox'],
      ['a radio drawn as a checkbox, with more on the label', { 'planted.js': '`<label class="rk-switch" for="x">\n <input id="x" type="radio">`' }, 'a radio drawn as a checkbox'],
      ['a radio with another class after rk-switch', { 'planted.html': '<label class="rk-switch x"><input type="radio" name="x"> a</label>' }, 'a radio drawn as a checkbox'],
      ['a radio with another class before rk-switch', { 'planted.html': '<label class="x rk-switch"><input type="radio" name="x"> a</label>' }, 'a radio drawn as a checkbox'],
      ['a radio whose type has no quotes', { 'planted.html': '<label class="rk-switch"><input type=radio name="x"> a</label>' }, 'a radio drawn as a checkbox'],
      ['a radio that is not the first child of its label', { 'planted.html': '<label class="rk-switch"><span>a</span> <input name="x" type="radio"></label>' }, 'a radio drawn as a checkbox'],
    ];
    for (const [name, files, say] of plants) {
      const got = deprecatedUses(files);
      if (got.length !== 1 || !got[0].includes(say)) problems.push(`--check does not catch ${name} (got ${JSON.stringify(got)})`);
    }
    for (const clean of ['<label class="rk-switch"><input type="checkbox"> a</label>', '<div class="rk-segments"><label><input type="radio" name="x">a</label></div>', '<div class="rk-dots"><i></i></div>', '<label class="rk-switch"><input type="checkbox"></label><label><input type="radio" name="x">a</label>']) {
      if (deprecatedUses({ 'clean.html': clean }).length) problems.push(`--check calls this deprecated: ${clean}`);
    }
    const planted = '/* deprecated: x */\n.a { left: var(--rk-beads-track); }\n/* end deprecated */\n.b { left: var(--rk-beads-track); }';
    const reads = deprecatedReads(tokens, { 'planted.css': planted });
    if (reads.length !== 1 || !reads[0].includes('--rk-beads-track')) problems.push(`--check does not hold a deprecated token's read to its deprecated block (got ${JSON.stringify(reads)})`);
  }
  problems.push(...stylesheetType(css));
  // Every curve is a token: a CSS keyword curve (ease, ease-in, ease-out, ease-in-out) has no value a native
  // implementation could read.
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/[\s:,](ease(?:-in-out|-in|-out)?)(?=[\s;,)])/g)) problems.push(`rekta.css uses the keyword curve ${m[1]}: read a --rk-ease-* token`);
  // A keyframe's offset cannot read a property: where one stands for a token, it must say the token's value.
  {
    const frames = (name) => (new RegExp(`@keyframes ${name} \\{([\\s\\S]*?)\\n\\}`).exec(css) || [])[1] || '';
    const at = (name, prop) => [...frames(name).matchAll(/(\d+(?:\.\d+)?)% \{([^}]*)\}/g)].filter((m) => m[2].includes(prop)).map((m) => +m[1] / 100);
    const want = (name, prop, token, value) => {
      if (!at(name, prop).some((x) => Math.abs(x - value) < 1e-9)) problems.push(`rekta.css @keyframes ${name} has no ${prop} stop at ${+(value * 100).toFixed(4)}% (${token})`);
    };
    const curve = (name, stop, token) => {
      const body = (new RegExp(`\\b${stop}% \\{([^}]*)\\}`).exec(frames(name)) || [])[1] || '';
      const v = `cubic-bezier(${t.motion[token].join(', ')})`;
      if (!body.includes(`animation-timing-function: ${v}`)) problems.push(`rekta.css @keyframes ${name} ${stop}% does not run on ${token}, ${v}`);
    };
    const m = t.motion;
    want('rk-dots', 'opacity: 1', 'dots-whole-at', m['dots-whole-at']);
    want('rk-dots', 'opacity: 1', 'dots-fade-at', m['dots-fade-at']);
    want('rk-dots', 'var(--rk-dots-middle-start)', 'dots-middle-start-at', m['dots-middle-start-at']);
    want('rk-dots', 'var(--rk-dots-middle-end)', 'dots-middle-end-at', m['dots-middle-end-at']);
    curve('rk-dots', '0', 'dots-ease-arrive');
    curve('rk-dots', String(+(m['dots-middle-end-at'] * 100).toFixed(4)), 'dots-ease-leave');
    want('rk-beads', 'opacity: 1', 'beads-fade', m['beads-fade']);
    want('rk-beads', 'opacity: 1', '1 - beads-fade', 1 - m['beads-fade']);
    // The build-in's travel and its fade are two animations on the same curve: the travel reads its distance, the
    // tile rule runs both on ease-landing, travel over duration-whole and opacity over duration-small.
    if (!/@keyframes rk-build-in \{ from \{ transform: translateY\(var\(--rk-arrive-distance\)\); \} \}/.test(css)) problems.push('rekta.css @keyframes rk-build-in does not rise by --rk-arrive-distance');
    if (!/rk-build-in var\(--rk-duration-whole\) var\(--rk-ease-landing\)/.test(css) || !/rk-build-in-fade var\(--rk-duration-small\) var\(--rk-ease-landing\)/.test(css)) problems.push('rekta.css: a tile builds in over duration-whole and is whole after duration-small, both on ease-landing');
  }
  const js = readFileSync(join(root, 'src', 'js', 'rekta.js'), 'utf8');
  // Where no stylesheet stands, the script runs on ease-base written out.
  const written = (/m\[1\]\.split\(','\)\.map\(Number\) : (\[[^\]]*\])/.exec(js) || [])[1];
  if (written !== `[${t.motion['ease-base'].join(', ')}]`) problems.push(`src/js/rekta.js: bezier() falls back to ${written}, ease-base is [${t.motion['ease-base'].join(', ')}]`);
  // Every length rekta.css writes is a fixed measure with its rule, or a token written out (docs/own-elements.md).
  {
    const pages = (file) => (/^docs\/[\w-]+\.md$/.test(file) && existsSync(join(root, file)) ? headingAnchors(readFileSync(join(root, file), 'utf8')) : null);
    const list = loadFixed(), doc = readFileSync(join(root, 'docs', 'own-elements.md'), 'utf8');
    const problemsOf = (c, j, l, d) => [...fixedProblems(c, j, l, t, pages), ...fixedTableProblems(d, l)];
    const now = problemsOf(css, js, list, doc);
    problems.push(...now);
    // The check itself: each case planted fails with exactly one problem that names it, and nothing else fails.
    const edit = (change) => { const l = structuredClone(list); change(l); return l; };
    const withRow = doc.replace('| `hairline` |', '| `planted` | 3 | x |\n| `hairline` |');
    const IN_SCRIPT = ['export function start('];      // a place that is there
    const plants = [
      ['a length no entry has', '.rk-planted', { css: '.rk-planted { margin: 7px; }' }],
      ['a common measure in a new rule', '.rk-planted', { css: '.rk-planted { gap: 6px; }' }],
      ['a common measure in a new rule\'s ::before', '.rk-planted', { css: '.rk-planted::before { width: 8px; }' }],
      ['a listed length at another property', '(margin) in .rk-toggle-track', { css: '.rk-toggle-track { margin: 46px; }' }],
      ['a listed length at another selector', '.rk-planted', { css: '.rk-planted { width: 46px; }' }],
      ['a name that only starts like a listed part', '.rk-toggle-track-wide', { css: '.rk-toggle-track-wide { width: 46px; }' }],
      ['a keyframe of another name', 'rk-ab-in-alt', { css: '@keyframes rk-ab-in-alt { from { transform: translateY(12px); } }' }],
      ['an outline offset counted as an outline', '.rk-planted', { css: '.rk-planted { outline-offset: -1px; }' }],
      ['a listed length in a descendant of a listed place', '.rk-toggle-track .rk-planted', { css: '.rk-toggle-track .rk-planted { width: 46px; }' }],
      ['a listed length in a list that holds a listed place', '.rk-planted, .rk-toggle-track', { css: '.rk-planted, .rk-toggle-track { width: 46px; }' }],
      ['an outline offset in a descendant of a listed place', '.rk-tile .rk-planted', { css: '.rk-tile .rk-planted { outline-offset: -1px; }' }],
      ['a length next to a listed one', '47px', { css: '.rk-toggle-track { width: 47px; }' }],
      ['an entry written nowhere', 'planted (3px) is written nowhere', { list: edit((l) => { l.fixed.planted = { ...l.fixed['toggle-width'], px: 3 }; }), doc: withRow }],
      ['a js text that is gone', 'planted expects rekta.js', { list: edit((l) => { l.fixed.planted = { px: 3, rule: 'x', see: 'docs/principles.md', js: ['rk-planted-text'] }; }), doc: withRow }],
      ['a link to a missing heading', 'no such heading', { list: edit((l) => { l.fixed.hairline.see = 'docs/principles.md#rk-planted'; }) }],
      ['a token written out with another value', 'planted writes 761px', { list: edit((l) => { l.writtenOut.planted = { ...l.writtenOut.sideways, css: undefined, js: IN_SCRIPT, px: 761 }; }) }],
      ['an entry claiming a property under any selector', 'mark-gap claims gap under any selector', { list: edit((l) => { l.fixed['mark-gap'].css.push(['', 'gap']); }) }],
      ['an entry with no rule', 'hairline names no rule', { list: edit((l) => { l.fixed.hairline.rule = ''; }) }],
      ['a link to something that is no docs page', 'README.md, which is no page of docs/', { list: edit((l) => { l.fixed.hairline.see = 'README.md'; }) }],
      ['a name that is not lowercase', '"Sideways" is not a lowercase name', { list: edit((l) => { l.writtenOut.Sideways = l.writtenOut.sideways; delete l.writtenOut.sideways; }) }],
      ['an entry with no length', 'planted has no length in px', { list: edit((l) => { l.writtenOut.planted = { ...l.writtenOut['above-short'], css: undefined, js: IN_SCRIPT, px: 'x' }; }) }],
      ['an entry that names no place and is not derived', 'planted names no place', { list: edit((l) => { l.writtenOut.planted = { ...l.writtenOut['above-short'], css: undefined, js: undefined }; }) }],
      ['a table row with another length', 'says 3px for hairline', { doc: doc.replace('| `hairline` | 1 |', '| `hairline` | 3 |') }],
      ['a table row the list lacks', 'names planted', { doc: withRow }],
    ];
    for (const [what, names, p] of plants) {
      const found = problemsOf(p.css ? `${css}\n${p.css}` : css, js, p.list || list, p.doc || doc).filter((x) => !now.includes(x));
      if (found.length !== 1 || !found[0].includes(names)) problems.push(`the fixed-measure check misses ${what}: ${found.join(' | ') || 'nothing found'}`);
    }
  }
  // The sound family keeps its own rules, and docs/sound.md says what the recipe holds.
  {
    const sound = loadSound(), doc = readFileSync(join(root, 'docs', 'sound.md'), 'utf8'), now = soundProblems(sound, doc);
    problems.push(...now);
    const edit = (change) => { const s = structuredClone(sound); change(s); return s; };
    const plants = [
      ['a figure too long', 'critical lasts 1001ms', edit((s) => { s.decay = 401; })],
      ['a figure that clips', 'refusal reaches', edit((s) => { s.peak = 1.2; })],
      ['a critical figure of its own', 'critical is not', edit((s) => { s.figures.critical.notes[3][1] = 2; })],
      ['a critical figure louder than a notification', 'critical is louder', edit((s) => { s.figures.critical.notes = [0, 5].flatMap((at) => s.figures.notification.notes.map(([start, note]) => [start + at, note])); })],
      ['another factor of silence', 'lacks the row "| `critical`', edit((s) => { s.silence.critical.call = 0; })],
      ['two situations that change places', 'lacks the row "| Event', sound, doc.replace('| music | call |', '| call | music |')],
      ['a factor under another situation', 'lacks the row "| `notification`', edit((s) => { const at = s.silence.notification; [at.music, at.call] = [at.call, at.music]; })],
      ['a situation of another name', 'lacks the row "| `critical`', edit((s) => { const at = s.silence.critical; at.asleep = at.locked; delete at.locked; })],
      ['another note', 'lacks the row "| `volume`', edit((s) => { s.figures.volume.notes[0][1] = 2; })],
      ['another partial', 'lacks the row "| `partials`', edit((s) => { s.partials[2][1] = 0.06; })],
      ['a row the recipe lacks', 'rows for the', sound, `${doc}\n| \`planted\` | 1 |`],
    ];
    for (const [what, names, s, d = doc] of plants) if (!soundProblems(s, d).some((x) => x.includes(names) && !now.includes(x))) problems.push(`the sound check misses ${what}`);
  }
  // The script reads tokens by name too.
  for (const m of js.matchAll(/'--rk-([\w-]*\w)'/g)) {
    if (!defined.has(m[1]) && !HOOKS.has(m[1])) problems.push(`rekta.js reads --rk-${m[1]}, which is neither a token nor a public hook`);
  }
  // Every word the script shows or says comes from its strings catalogue (rk-strings-begin … end), so a product can
  // translate it: an English phrase in a literal anywhere else fails. A heuristic: two words in a row, outside errors
  // thrown, console output and selectors.
  {
    const a = js.indexOf('// rk-strings-begin'), b = js.indexOf('// rk-strings-end');
    if (a < 0 || b < a) problems.push('rekta.js has no strings catalogue (rk-strings-begin … rk-strings-end)');
    const lines = js.split('\n'), first = js.slice(0, a).split('\n').length, last = js.slice(0, b).split('\n').length;
    const TECH = /throw new Error|console\.|querySelector|\.matches\(|closest\(|cssText|insertAdjacentHTML|new RegExp/;
    lines.forEach((line, i) => {
      if (i + 1 >= first && i + 1 <= last) return;
      const l = line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
      if (TECH.test(l)) return;
      for (const m of l.matchAll(/'([^'\n]*)'|`([^`\n]*)`|"([^"\n]*)"/g)) {
        const text = (m[1] ?? m[2] ?? m[3]).replace(/\$\{[^}]*\}/g, ' ').replace(/\s+/g, ' ');
        if (/[A-Za-z]{2,} [a-z]{2,}/.test(text) && !/[[\]#>:]|^\s*\.|--|rk-|\(/.test(text)) problems.push(`rekta.js:${i + 1} shows words outside its strings catalogue: "${text.trim().slice(0, 60)}"`);
      }
    });
  }
  // Each catalogue shipped in another language has exactly the English keys. An entry that counts (COUNT_ARG in
  // rekta.js) is a set of plural forms with at least one and other, each an Intl.PluralRules category; every other
  // entry is a string or a function. The catalogues are imported, as a product would.
  {
    const counts = new Set(((js.match(/const COUNT_ARG = \{([^}]*)\}/) || [])[1] || '').match(/\w+(?=:)/g) || []);
    if (!counts.size) problems.push('rekta.js names no counting entries (COUNT_ARG)');
    const shape = (file, name) => {
      const code = `const m = await import(${JSON.stringify(pathToFileURL(file).href)}); console.log(JSON.stringify(Object.fromEntries(Object.entries(m[${JSON.stringify(name)}]).map(([k, v]) => [k, v && typeof v === 'object' ? Object.keys(v) : typeof v]))));`;
      try { return JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], { stdio: 'pipe' }).toString()); }
      catch (e) { problems.push(`${file} cannot be imported: ${String(e.stderr || e.message).split('\n').find((l) => /Error/.test(l)) || e.message}`); return null; }
    };
    const CATEGORIES = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);
    const judge = (label, cat) => {
      for (const [k, v] of Object.entries(cat)) {
        if (counts.has(k)) {
          if (!Array.isArray(v)) problems.push(`${label}: ${k} counts, so it is a set of plural forms ({ one, other, ... }), not a ${v}`);
          else {
            for (const f of ['one', 'other']) if (!v.includes(f)) problems.push(`${label}: ${k} lacks its "${f}" form`);
            for (const f of v) if (!CATEGORIES.has(f)) problems.push(`${label}: ${k} has "${f}", which is not a plural category`);
          }
        } else if (Array.isArray(v)) problems.push(`${label}: ${k} has plural forms but does not count (add it to COUNT_ARG)`);
      }
    };
    const en = shape(join(root, 'src', 'js', 'rekta.js'), 'strings');
    if (en) judge('rekta.js', en);
    for (const f of readdirSync(join(root, 'src', 'js')).filter((x) => /^strings\.[\w-]+\.js$/.test(x))) {
      const lang = f.slice(8, -3).replace('-', '_'), other = shape(join(root, 'src', 'js', f), lang);
      if (!en || !other) continue;
      judge(`src/js/${f}`, other);
      for (const k of Object.keys(en)) if (!(k in other)) problems.push(`src/js/${f} lacks ${k}`);
      for (const k of Object.keys(other)) if (!(k in en)) problems.push(`src/js/${f} has ${k}, which rekta.js does not use`);
    }
  }
  // The TypeScript declarations (src/js/rekta.d.ts, shipped as dist/rekta.d.ts) name exactly what rekta.js exports,
  // and every catalogue has its own declaration.
  {
    const dts = readFileSync(join(root, 'src', 'js', 'rekta.d.ts'), 'utf8');
    const exported = new Set([...js.matchAll(/^export (?:async )?(?:function|const|let) (\w+)/gm)].map((m) => m[1]));
    const declared = new Set([...dts.matchAll(/^export declare (?:function|const|let) (\w+)/gm)].map((m) => m[1]));
    for (const n of exported) if (!declared.has(n)) problems.push(`rekta.js exports ${n}, which src/js/rekta.d.ts does not declare`);
    for (const n of declared) if (!exported.has(n)) problems.push(`src/js/rekta.d.ts declares ${n}, which rekta.js does not export`);
    // The accent pref's names are the named accents (tokens/rekta.accents.json) and product.
    const names = new Set((((/type AccentName = ([^;]*);/.exec(dts) || [])[1]) || '').match(/'[\w-]+'/g)?.map((x) => x.slice(1, -1)) || []);
    for (const n of ['product', ...Object.keys(t.accents)]) if (!names.has(n)) problems.push(`src/js/rekta.d.ts: AccentName lacks '${n}'`);
    const left = /const ACCENT_SUCCESSORS = \{([^}]*)\};/.exec(js), said = Object.fromEntries([...(left ? left[1] : '').matchAll(/(\w+): '(\w+)'/g)].map((m) => [m[1], m[2]]));
    if (JSON.stringify(said) !== JSON.stringify(loadSuccessors())) problems.push(`src/js/rekta.js: ACCENT_SUCCESSORS is ${JSON.stringify(said)}, tokens/rekta.accents.json has ${JSON.stringify(loadSuccessors())}`);
    for (const n of names) if (n !== 'product' && !(n in t.accents)) problems.push(`src/js/rekta.d.ts: AccentName has '${n}', which tokens/rekta.accents.json does not`);
    for (const f of readdirSync(join(root, 'src', 'js')).filter((x) => /^strings\.[\w-]+\.js$/.test(x))) {
      if (!existsSync(join(root, 'src', 'js', f.replace(/\.js$/, '.d.ts')))) problems.push(`src/js/${f} has no declaration (${f.replace(/\.js$/, '.d.ts')})`);
    }
    // No `any` in a declaration: a product that keeps dist/ in its own tree lints these files with its code, and
    // typescript-eslint's recommended rules refuse it. Comments are prose and may say "any".
    for (const f of readdirSync(join(root, 'src', 'js')).filter((x) => x.endsWith('.d.ts'))) {
      const code = readFileSync(join(root, 'src', 'js', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      code.split('\n').forEach((l, i) => { if (/(?<![\w$])any(?![\w$])/.test(l.replace(/'[^']*'|"[^"]*"/g, ''))) problems.push(`src/js/${f} uses the type any (${l.trim().slice(0, 60)})`); });
    }
  }
  // Importing the module touches no DOM, so a page that renders on the server can import it (call it in the browser).
  try { execFileSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(pathToFileURL(join(root, 'src', 'js', 'rekta.js')).href)})`], { stdio: 'pipe' }); }
  catch (e) { problems.push(`rekta.js cannot be imported without a DOM (server rendering): ${String(e.stderr || e.message).split('\n').find((l) => /Error/.test(l)) || e.message}`); }
  // The classic script must parse as one, with every export on window.Rekta.
  try { new Function(toGlobal(js)); } catch (e) { problems.push(`rekta.global.js does not parse: ${e.message}`); }
  // The colour rules ship as a module of their own (rekta.color.js) for a product that checks or derives its colours;
  // its declaration names exactly what it exports.
  {
    const color = readFileSync(join(root, 'scripts', 'lib', 'color.mjs'), 'utf8'), dts = readFileSync(join(root, 'scripts', 'lib', 'color.d.ts'), 'utf8');
    try { new Function(toGlobal(color, 'RektaColor')); } catch (e) { problems.push(`rekta.color.global.js does not parse: ${e.message}`); }
    const exported = new Set([...color.matchAll(/^export (?:function|const) (\w+)/gm)].map((m) => m[1]));
    const declared = new Set([...dts.matchAll(/^export declare (?:function|const) (\w+)/gm)].map((m) => m[1]));
    for (const n of exported) if (!declared.has(n)) problems.push(`scripts/lib/color.mjs exports ${n}, which scripts/lib/color.d.ts does not declare`);
    for (const n of declared) if (!exported.has(n)) problems.push(`scripts/lib/color.d.ts declares ${n}, which scripts/lib/color.mjs does not export`);
  }
  return problems;
}

// A product's own values, checked against the same rules as Rekta's (docs/data.md): the domain colour codes it sets
// (--rk-series-N, per theme) must hold 3:1 against the ground and surface, stay 0.09 apart under red-green colour
// blindness (tritan reported), be set in both themes, and never colour text. Its accent (--rk-accent with
// --rk-on-accent, per theme) holds the accent rules (docs/colour.md): 3:1 on bg and surface, on-accent 4.5:1 on it,
// apart from status; under more contrast on-accent 7:1, where a value set in the contrast selectors must hold it and
// one that is not set there is warned about. A product that changes --rk-pivot-wide is warned when no container query
// repeats the value: the wide facets' first paint would use another. A font loaded
// from another server fails: a family of the product's ships with the app.
//   node scripts/build.mjs --check-product product.css
export function checkProduct(css, file = 'product CSS') {
  const problems = [], notes = [], warnings = [], t = buildTokensJson(loadTokens(), 'check'), codes = { light: {}, dark: {} };
  const sets = new Map();   // accent sets by name: '' is the product's own, any other a set of its own ([data-accent="NAME"] on an element)
  const wides = new Set(), queries = new Set();
  const ruled = new Map();   // the accent declarations apart by what brings them: the system's setting (@media) or a selector alone
  // A value shows in every theme over its own too (the black ground, dusk's variant): a fault it has in several is said
  // once, with the first theme's numbers and the others named; a warning names no theme and is said once.
  const faults = new Map();
  const fault = (into, theme, text) => {
    const key = `${into === problems ? 'problem' : 'warning'} ${text.replace(/\d+\.\d+/g, '')}`, f = faults.get(key);
    if (f) f.also.push(theme); else faults.set(key, { into, theme, text, also: [] });
  };
  // Walk the rules: a declaration is dark when a selector or @media around it says dark.
  const stack = [];
  const themeOf = (ctx) => /prefers-color-scheme:\s*dark|(?<!:not\()\[data-theme=["']?dark["']?\]/.test(ctx) && !/(?<!:not\()\[data-theme=["']?light["']?\]/.test(ctx) ? 'dark' : 'light';   // from the theme selectors only: a class or a set's name says nothing of the theme
  let buf = '';
  for (const ch of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
    if (ch === '{') {
      const at = /^@container\s+[\w-]+\s*\(\s*min-width\s*:\s*([^)]+?)\s*\)/.exec(buf.trim());
      if (at) queries.add(at[1]);
      stack.push(buf.trim()); buf = '';
    }
    else if (ch === '}') { scan(buf); buf = ''; stack.pop(); }
    else if (ch === ';') { scan(buf); buf = ''; }
    else buf += ch;
  }
  function scan(decl) {
    const m = /^\s*--rk-series-(\d+)\s*:\s*(.+?)\s*$/.exec(decl);
    if (m) {
      const theme = themeOf(stack.join(' '));
      codes[theme][+m[1]] = m[2];
    }
    const a = /^\s*--rk-(accent|on-accent|accent-veil)\s*:\s*(.+?)\s*$/.exec(decl);
    if (a) {
      const ctx = stack.join(' '), last = stack[stack.length - 1] || '';
      const theme = themeOf(ctx);
      const more = /prefers-contrast:\s*more|data-contrast=["']?more/.test(ctx), name = (/\[data-accent=["']?([\w-]+)/.exec(last) || [])[1] || '';
      if (!sets.has(name)) sets.set(name, Object.fromEntries(Object.keys(TEXT).map((k) => [k, {}])));
      const key = more ? CONTRAST[theme] : theme, world = /@media[^{]*prefers-(color-scheme|contrast)/.test(ctx) ? 'system' : 'attribute';
      sets.get(name)[key][a[1]] = a[2];
      if (!ruled.has(name)) ruled.set(name, { system: {}, attribute: {} });
      (ruled.get(name)[world][key] ||= {})[a[1]] = a[2];
    }
    if (/^\s*(color|-webkit-text-fill-color)\s*:.*var\(--rk-series-/.test(decl)) problems.push(`${file}: text drawn in a series colour (${decl.trim()}); codes are for small marks only`);
    const w = /^\s*--rk-pivot-wide\s*:\s*(.+?)\s*$/.exec(decl);
    if (w) wides.add(w[1]);
    // A family of the product's ships with the app (docs/typography.md, The family): never from another server.
    const remote = /url\(\s*['"]?(?:https?:)?\/\//;
    if ((/^\s*src\s*:/.test(decl) && remote.test(decl) && stack.some((x) => /^@font-face\b/.test(x))) || (/^\s*@import\b/.test(decl) && /(?:https?:)?\/\/[^'")\s]*font/i.test(decl))) {
      problems.push(`${file}: a font from another server (${decl.trim().slice(0, 80)}); the family ships with the app (docs/typography.md)`);
    }
    if (/^\s*--rk-font-sans\s*:/.test(decl)) notes.push(`${file}: a family of the product's (${decl.trim().slice(0, 80)}): measure the text budgets again with it (docs/typography.md)`);
  }
  for (const theme of ['light', 'dark']) {
    const set = codes[theme], ns = Object.keys(set).map(Number).sort((x, y) => x - y);
    const other = codes[theme === 'light' ? 'dark' : 'light'];
    for (const n of Object.keys(other)) if (!(n in set)) problems.push(`${file}: --rk-series-${n} is set for ${theme === 'light' ? 'dark' : 'light'} but not for ${theme}`);
    for (const n of ns) {
      if (n < 1 || n > 8) problems.push(`${file}: --rk-series-${n} is outside 1 to 8`);
      let col; try { col = parse(set[n]); } catch { problems.push(`${file}: ${theme} --rk-series-${n} is not a colour the check reads (hex or rgb): ${set[n]}`); continue; }
      const hex = toHex8(col);
      // A value set for light or dark shows in every theme over it too: the black ground, dusk's variant.
      for (const shown of shownIn(theme)) for (const bg of ['bg', 'surface']) { const r = contrast(hex, t.themes[shown][bg]); if (r < 3) fault(problems, shown, `--rk-series-${n} ${set[n]} on ${bg} is ${r.toFixed(2)}:1, needs 3:1`); }
    }
    for (let i = 0; i < ns.length; i += 1) for (let j = i + 1; j < ns.length; j += 1) {
      let a, b; try { a = toHex8(parse(set[ns[i]])); b = toHex8(parse(set[ns[j]])); } catch { continue; }
      for (const kind of ['protan', 'deutan']) { const d = distance(a, b, kind); if (d < 0.09) problems.push(`${file}: ${theme} --rk-series-${ns[i]} and -${ns[j]} are ${d.toFixed(3)} apart under ${kind}, need 0.09`); }
      const d = distance(a, b, 'tritan'); if (d < 0.09) notes.push(`${file}: ${theme} --rk-series-${ns[i]} and -${ns[j]} are ${d.toFixed(3)} apart under tritan`);
    }
  }
  // The accents: a theme a set leaves alone keeps ink, which holds every rule; each named set is held to them on its own.
  let accentCount = 0;
  // The words on an accent never read worse under its veil; with none set it is the one for words that are ink.
  function warnVeil(label, pairName, set, [accent, on]) {
    const role = set ? (/^var\(--rk-(hover|hover-fill)\)$/.exec(set) || [])[1] : 'hover-fill';
    if (!role) { problems.push(`${file}: ${label}: --rk-accent-veil is var(--rk-hover) or var(--rk-hover-fill), not ${set}`); return; }
    for (const shown of shownIn(pairName)) {
      const theme = t.themes[shown], rest = contrast(on, accent), under = contrast(on, over(theme[role], accent));
      if (accent !== theme['text-primary'] && under < rest) fault(warnings, null, `under its veil the words on ${label} ${accent} fall from ${rest.toFixed(2)}:1 to ${under.toFixed(2)}:1: set --rk-accent-veil beside it (docs/platforms.md)`);
    }
  }
  function checkAccentSet(name, accents) {
    const label = name ? `accent "${name}"` : '--rk-accent';
    let lightVeil;   // a veil set for light holds in dark too, unless dark sets its own
    let carried = null;   // a set on an element carries its light pair, and its light contrast pair, into every theme that does not set its own
    for (const theme of ['light', 'dark']) {
      const carry = name && theme === 'dark' ? carried : null;
      const own = accents[theme], more = accents[CONTRAST[theme]];
      if (!own.accent && !own['on-accent'] && !more.accent && !more['on-accent'] && !carry) continue;
      const read = (v, fallback) => { if (v === undefined) return fallback; try { return toHex8(parse(v)); } catch { problems.push(`${file}: ${theme} ${label} value ${v} is not a colour the check reads (hex or rgb)`); return null; } };
      const base = carry && carry.pair ? carry.pair : [t.themes[theme].accent, t.themes[theme]['on-accent']], pair = [read(own.accent, base[0]), read(own['on-accent'], base[1])];
      accentCount += [...Object.keys(own), ...Object.keys(more)].filter((k) => k !== 'accent-veil').length;
      if (pair.includes(null)) continue;
      for (const shown of shownIn(theme)) for (const p of accentCheck(pair[0], pair[1], t.themes[shown], TEXT[theme]).problems) fault(problems, shown, `${label} ${pair[0]}: ${p}`);
      const set = !!(more.accent || more['on-accent'] || (carry && carry.hi));
      const hiBase = carry && carry.hi ? carry.hi : pair, hi = [read(more.accent, hiBase[0]), read(more['on-accent'], hiBase[1])];
      if (hi.includes(null)) continue;
      const veil = own['accent-veil'] || lightVeil, writes = (s) => !!(s.accent || s['on-accent']);
      if (theme === 'light') lightVeil = veil;
      const written = writes(own) || !!(carry && carry.pair);
      if (written) warnVeil(label, theme, veil, pair);
      if (written || writes(more) || (carry && carry.hi)) warnVeil(label, CONTRAST[theme], more['accent-veil'] || veil, hi);
      if (theme === 'light') carried = { pair: own.accent || own['on-accent'] ? pair : null, hi: set ? hi : null };
      for (const shown of shownIn(CONTRAST[theme])) for (const p of accentCheck(hi[0], hi[1], t.themes[shown], TEXT[CONTRAST[theme]]).problems) {
        if (set) fault(problems, shown, `${label} ${hi[0]}: ${p}`);
        else fault(warnings, null, `under more contrast the ${theme} ${label} ${hi[0]} keeps its value: ${p}; set it in the contrast selectors (docs/platforms.md), or derive one with node scripts/build.mjs --accent`);
      }
    }
  }
  for (const [name, accents] of sets) checkAccentSet(name, accents);
  // A page follows the system's setting or an attribute, never both at once: each way needs the veil on its own.
  // ponytail: a rule without one takes the same way's nearer theme's, else the unconditional one, not the full cascade.
  function warnRuledVeils(name) {
    const worlds = ruled.get(name), colour = (v) => { try { return toHex8(parse(v)); } catch { return null; } };
    for (const world of Object.values(worlds)) for (const [key, own] of Object.entries(world)) {
      if (!own.accent && !own['on-accent']) continue;
      const theme = key.startsWith('dark') ? 'dark' : 'light', nearer = [key, CONTRAST.light, theme, 'light'];
      const veil = (key === theme ? [key] : nearer).map((k) => world[k]?.['accent-veil']).find(Boolean) || worlds.attribute.light?.['accent-veil'];
      const pair = ['accent', 'on-accent'].map((k) => colour(own[k] ?? sets.get(name)[key][k] ?? t.themes[theme][k]));
      if (!pair.includes(null)) warnVeil(name ? `accent "${name}"` : '--rk-accent', key, veil, pair);
    }
  }
  for (const name of ruled.keys()) warnRuledVeils(name);
  for (const { into, theme, text, also } of faults.values()) into.push(`${file}: ${theme ? `${theme} ` : ''}${text}${theme && also.length ? ` (also in ${also.join(', ')})` : ''}`);
  for (const w of wides) if (!/^0(px)?$/.test(w) && !queries.has(w)) warnings.push(`${file}: --rk-pivot-wide is ${w}, but no @container (min-width: ${w}) repeats it, so the wide facets' first paint keeps size.pivot-wide (docs/behaviour.md, pivot(): the first paint)`);
  return { problems, notes, warnings, count: Object.keys(codes.light).length + Object.keys(codes.dark).length, accents: accentCount };
}

// rekta.css as it ships. A container query cannot read a custom property, so the wide facets' first paint
// (@container rk-facets) takes size.pivot-wide's value here, from the token, never a copy by hand; 0 is never.
const FACETS_QUERY = '@container rk-facets (min-width: var(--rk-pivot-wide))';
export function componentsCss(tokens) {
  const css = readFileSync(join(root, 'src', 'css', 'rekta.css'), 'utf8'), v = tokens.size['pivot-wide'].$value;
  if (!css.includes(FACETS_QUERY)) throw new Error(`src/css/rekta.css lacks "${FACETS_QUERY}" for the wide facets' first paint`);
  return css.replace(FACETS_QUERY, `@container rk-facets ${v.value > 0 ? `(min-width: ${v.value}${v.unit})` : '(width < 0px)'}`);
}

// Icons: src/icons/*.svg (20 × 20, stroke 1.6, square ends) become one sprite of <symbol id="rk-i-NAME"> for the web
// and a JSON list of each icon's shapes for other platforms.
export function loadIcons() {
  const dir = join(root, 'src', 'icons'), icons = {};
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.svg')).sort()) {
    const svg = readFileSync(join(dir, f), 'utf8'), name = f.slice(0, -4);
    const viewBox = (/viewBox="([^"]+)"/.exec(svg) || [])[1];
    const shapes = [...svg.matchAll(/<(path|circle|rect|line|polyline)\b([^>]*?)\/>/g)].map(([, tag, attrs]) => ({ tag, attrs: Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v])) }));
    icons[name] = { viewBox, shapes, inner: svg.replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, '').trim() };
  }
  return icons;
}
function iconsSprite(icons) {
  return `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">${Object.entries(icons).map(([n, i]) => `<symbol id="rk-i-${n}" viewBox="${i.viewBox}" fill="none" stroke="currentColor" stroke-width="1.6">${i.inner}</symbol>`).join('')}</svg>\n`;
}

export function buildDist() {
  const tokens = loadTokens();
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  mkdirSync(join(dist, 'fonts'), { recursive: true });
  writeFileSync(join(dist, 'rekta.tokens.css'), buildTokensCss(tokens));
  writeFileSync(join(dist, 'rekta.tokens.json'), JSON.stringify(buildTokensJson(tokens, pkg.version), null, 2) + '\n');
  writeFileSync(join(dist, 'rekta.css'), `/* Rekta Design ${pkg.version} components. Load after rekta.tokens.css. */\n` + componentsCss(tokens));
  writeFileSync(join(dist, 'rekta.fonts.css'), fontsCss());
  for (const f of readdirSync(join(root, 'site', 'fonts', 'figtree'))) copyFileSync(join(root, 'site', 'fonts', 'figtree', f), join(dist, 'fonts', f));
  const esm = readFileSync(join(root, 'src', 'js', 'rekta.js'), 'utf8').replace(/^export const version = '[^']*';/m, `export const version = '${pkg.version}';`);
  writeFileSync(join(dist, 'rekta.js'), esm);
  writeFileSync(join(dist, 'rekta.global.js'), toGlobal(esm));
  copyFileSync(join(root, 'src', 'js', 'rekta.d.ts'), join(dist, 'rekta.d.ts'));
  const color = readFileSync(join(root, 'scripts', 'lib', 'color.mjs'), 'utf8');
  writeFileSync(join(dist, 'rekta.color.js'), color);
  writeFileSync(join(dist, 'rekta.color.global.js'), toGlobal(color, 'RektaColor', 'Rekta Design colour rules', 'scripts/lib/color.mjs'));
  copyFileSync(join(root, 'scripts', 'lib', 'color.d.ts'), join(dist, 'rekta.color.d.ts'));
  // Catalogues in other languages: as a module (export const de), and as a classic script (window.RektaStrings.de).
  for (const f of readdirSync(join(root, 'src', 'js')).filter((x) => /^strings\.[\w-]+\.js$/.test(x))) {
    const text = readFileSync(join(root, 'src', 'js', f), 'utf8'), lang = f.split('.')[1];
    writeFileSync(join(dist, `rekta.${f}`), text);
    if (existsSync(join(root, 'src', 'js', `strings.${lang}.d.ts`))) copyFileSync(join(root, 'src', 'js', `strings.${lang}.d.ts`), join(dist, `rekta.strings.${lang}.d.ts`));
    writeFileSync(join(dist, `rekta.strings.${lang}.global.js`), text.replace(new RegExp(`^export const ${lang.replace('-', '_')} = `, 'm'), `(window.RektaStrings = window.RektaStrings || {}).${lang.replace('-', '_')} = `));
  }
  const icons = loadIcons();
  writeFileSync(join(dist, 'rekta.icons.svg'), iconsSprite(icons));
  writeFileSync(join(dist, 'rekta.icons.json'), JSON.stringify({ name: 'Rekta Design icons', version: pkg.version, grid: 20, strokeWidth: 1.6, lineCap: 'butt', lineJoin: 'miter', color: 'text colour (currentColor); a filled shape says fill', icons: Object.fromEntries(Object.entries(icons).map(([n, i]) => [n, i.shapes])) }, null, 1) + '\n');
  for (const [file, text] of Object.entries(coreFiles(tokens, pkg.version, icons))) writeFileSync(join(root, 'core', 'src', file), text);
  return pkg.version;
}

// The generated C sources of rekta-core, by file name.
function coreFiles(tokens, version, icons) {
  const { out, problems } = coreTokens(buildTokensJson(tokens, version));
  if (problems.length) throw new Error(problems.join('\n'));
  return { 'rk_tokens.h': out, 'rk_icons.h': coreIcons(icons), 'rk_fonts.h': coreFonts(join(root, 'core', 'fonts')) };
}

// A rule gives its own reason (docs/principles.md), never another design system's, and so do the README and the site in
// every language. NOTICE alone credits what was taken; the changelog keeps its history, and this file names the systems to find them.
const FOREIGN_NAMES = ['metro', 'porsche', 'fluent design', 'material design', 'human interface guidelines'];
// A name of two words is found across a line break too: the docs are wrapped.
const FOREIGN_SYSTEM = new RegExp(`\\b(?:${FOREIGN_NAMES.map((n) => n.replace(/ /g, '\\s+')).join('|')})\\b`, 'gi');
const ORIGIN_FILES = new Set(['NOTICE', 'CHANGELOG.md', 'scripts/build.mjs']);
const ORIGIN_SAID = 'NOTICE, CHANGELOG.md and scripts/build.mjs';

// files: { path: text }. One problem per place that names another design system outside the origin files.
export function foreignReasons(files) {
  const problems = [];
  for (const [file, text] of Object.entries(files)) {
    if (ORIGIN_FILES.has(file)) continue;
    for (const m of text.matchAll(FOREIGN_SYSTEM)) {
      problems.push(`${file}:${text.slice(0, m.index).split('\n').length} names ${m[0].replace(/\s+/g, ' ')}: outside ${ORIGIN_SAID} a rule gives its own reason (docs/principles.md)`);
    }
  }
  return problems;
}

// The text files git tracks or would add in dir (ignored ones, such as builds and private notes, are left out). A
// repository inside the checkout comes from git as a directory and is not read.
function sourceTexts(dir = root) {
  const files = {};
  for (const file of execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: dir }).toString().split('\0')) {
    if (!file || !statSync(join(dir, file), { throwIfNoEntry: false })?.isFile()) continue;
    const bytes = readFileSync(join(dir, file));
    if (!bytes.includes(0)) files[file] = bytes.toString('utf8');
  }
  return files;
}

// The own-reasons check, checked: every name is found alone, in any case and across a line break, the origin files are
// left out, and a small repository made for it gives its tracked and its untracked file and skips a repository inside.
function foreignReasonsSelfTest() {
  const problems = [];
  // Written out again, not read from FOREIGN_NAMES: a name lost from the pattern is still planted.
  for (const name of ['metro', 'porsche', 'fluent design', 'material design', 'human interface guidelines']) {
    for (const said of [name, name.toUpperCase(), name.replace(/ /g, '\n')]) {
      const found = foreignReasons({ 'docs/x.md': `a\nchosen the ${said} way` });
      if (found.length !== 1 || !found[0].startsWith('docs/x.md:2 ')) problems.push(`foreignReasons does not find ${JSON.stringify(said)} planted in docs/x.md:2: ${found.join(' | ') || 'none'}`);
    }
  }
  const origin = foreignReasons(Object.fromEntries(['NOTICE', 'CHANGELOG.md', 'scripts/build.mjs'].map((f) => [f, 'metro'])));
  if (origin.length) problems.push(`foreignReasons reports an origin file: ${origin.join(' | ')}`);
  const dir = mkdtempSync(join(tmpdir(), 'rekta-check-'));
  try {
    const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: 'ignore' });
    git(dir, 'init', '-q');
    writeFileSync(join(dir, 'tracked.md'), 'a'); git(dir, 'add', 'tracked.md');
    writeFileSync(join(dir, 'untracked.md'), 'b');
    mkdirSync(join(dir, 'inner')); git(join(dir, 'inner'), 'init', '-q'); writeFileSync(join(dir, 'inner', 'c.md'), 'c');
    const got = Object.keys(sourceTexts(dir)).sort().join(' ');
    if (got !== 'tracked.md untracked.md') problems.push(`sourceTexts reads "${got}" from a repository with tracked.md, untracked.md and a repository inside; it reads the tracked and the untracked file`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  return problems;
}

// The role check, checked: a base theme without a role gets the sentence naming it, not a failure to resolve the theme.
// Every text file of the repository can hold a value.
function valueSources() {
  return Object.fromEntries(Object.entries(sourceTexts()).filter(([f]) => !MAY_NAME_BORROWED.includes(f)));
}
// The checks of Rekta's own values, tried: each broken value is named, once per theme that shows it.
function ownValuesSelfTest(json) {
  const problems = [], only = { light: THEMES.light };
  const broken = [
    ['ease-landing', (j) => { j.motion['ease-landing'] = [0.2, 0.9, 0.2, 1]; }], ['ease-base', (j) => { j.motion['ease-base'] = [0.3, 0.1, 0.2, 1]; }],
    ['ease-out', (j) => { j.motion['ease-out'] = [0.4, 0, 0.6, 0.4]; }], ['hover is', (j) => { j.themes.light.hover = '#1f1a142e'; }],
    ['hover-fill is', (j) => { j.themes.light['hover-fill'] = '#1f1a141a'; }], ['disabled', (j) => { j.themes.light.disabled = '#807d78'; }],
    ['behind', (j) => { j.themes.light.behind = '#1f1a1499'; }], ['status-error-full', (j) => { j.themes.light['status-error-full'] = '#a00030'; }],
    ['the durations', (j) => { j.motion['duration-part'] = 450; }], ['duration-greet', (j) => { j.motion['duration-greet'] = 80; }],
    ['arrive-distance', (j) => { j.motion['arrive-distance'] = 28; }], ['spacing', (j) => { j.spacing['space-m'] = 15; }], ['sideways-scroll-min', (j) => { j.breakpoint['bp-sideways-scroll-min'] = 800; }],
  ];
  for (const [name, change] of broken) {
    const j = structuredClone(json);
    change(j);
    if (!ruleProblems(j, only).some((p) => p.includes(name))) problems.push(`--check does not hold ${name} to its rule`);
  }
  if (!accentVeilProblems(json.accents, json.themes, ALL_TEXT, () => 'hover-fill').length) problems.push('--check takes the ground\'s veil on every accent fill');
  // A grey that just holds at rest loses the turned-over button's words under a veil of the ground.
  const grey = { grey: { light: { accent: '#747474', 'on-accent': '#ffffff' } } };
  if (!accentVeilProblems(grey, json.themes, { light: 4.5 }, () => 'hover-fill').some((p) => p.includes('primary button'))) problems.push('--check does not measure the primary button on the accent surface');
  problems.push(...borrowedSelfTest(valueSources()));
  return problems;
}
function rolesSelfTest(tokens) {
  const without = structuredClone(tokens);
  delete without.color.dark.glass;
  try {
    const got = check(without);
    return got.includes('color.dark lacks the role glass') ? [] : [`check() of the tokens without color.dark.glass does not say "color.dark lacks the role glass": ${got.join(' | ') || 'none'}`];
  } catch (e) { return [`check() of the tokens without color.dark.glass fails with "${e.message}" instead of naming the role`]; }
}
// The surface check, checked: a line drawn by a shadow, an outline or a fill, and a corner rounded by a longhand, each
// planted in a copy of the stylesheet, is reported once.
function surfacesSelfTest(css) {
  const planted = ['.rk-rows > li { border-top: 1px solid var(--rk-line) }', '.rk-sheet { box-shadow: 0 1px 0 var(--rk-line) }', '@media (min-width: 1px) { .rk-sec + .rk-sec { box-shadow: inset 0 1px 0 var(--rk-line) } }',
    '.rk-appbar { outline: 1px solid var(--rk-line) }', '.rk-appbar { box-shadow: inset 0 1px 0 var(--rk-line) }',
    "@media (prefers-contrast: more) { .rk-appbar { box-shadow: inset 0 1px 0 var(--rk-line) } }", '.rk-split-handle::before { background: var(--rk-line) }', '.rk-sheet { border-bottom-left-radius: 8px }'];
  const before = stylesheetSurfaces(css).length;
  return planted.filter((p) => stylesheetSurfaces(`${css}\n${p}`).length !== before + 1).map((p) => `stylesheetSurfaces does not report ${p} planted in rekta.css`);
}

// A heading's anchor as a page of headings links to it: lower case, punctuation dropped, spaces to hyphens; a second
// heading of the same words takes -1, a third -2.
function headingAnchors(text) {
  const seen = new Map(), out = new Set();
  for (const m of text.replace(/^(```|~~~)[\s\S]*?^\1/gm, '').matchAll(/^#{1,6}\s+(.+?)\s*$/gm)) {
    const slug = m[1].replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
    const n = seen.get(slug) || 0;
    seen.set(slug, n + 1);
    out.add(n ? `${slug}-${n}` : slug);
  }
  return out;
}
// files: { path: text }. One problem per link from a Markdown file to a heading (file.md#heading, or #heading in the
// same file) that is not there: a heading renamed takes its links with it.
export function brokenAnchors(files) {
  const problems = [], anchors = new Map();
  const of = (file) => { if (!anchors.has(file)) anchors.set(file, files[file] === undefined ? null : headingAnchors(files[file])); return anchors.get(file); };
  for (const [file, text] of Object.entries(files)) {
    for (const m of text.matchAll(/\]\(\s*([^)\s#]*)#([^)\s]+)\s*\)/g)) {
      if (/^[a-z][\w+.-]*:/i.test(m[1]) || (m[1] && !m[1].endsWith('.md'))) continue;
      const target = m[1] ? posix.normalize(posix.join(posix.dirname(file), m[1])) : file, known = of(target);
      const at = `${file}:${text.slice(0, m.index).split('\n').length}`;
      if (!known) problems.push(`${at} links to ${m[1]}, which is not among the files read`);
      else if (!known.has(m[2].toLowerCase())) problems.push(`${at} links to ${m[1]}#${m[2]}, and ${target} has no such heading`);
    }
  }
  return problems;
}

export function checkAll() {
  const tokens = loadTokens(), roles = colourRoles(tokens);
  // The checks after check() resolve the themes too.
  if (roles.length) return roles;
  const problems = check(tokens), icons = loadIcons();
  const gone = fontMetricsProblems(tokens, "core/fonts/x.ttf"), cut = fontMetricsProblems(tokens, "x.ttf", () => Buffer.alloc(8));
  if (gone.length !== 1 || cut.length !== 1) problems.push(`fontMetricsProblems must say a missing or truncated font as one problem, not throw: ${[...gone, ...cut].join(" | ")}`);
  problems.push(...fontMetricsProblems(tokens), ...rolesSelfTest(tokens), ...surfacesSelfTest(readFileSync(join(root, 'src', 'css', 'rekta.css'), 'utf8')));
  try {
    const texts = sourceTexts();
    for (const known of ['README.md', 'docs/principles.md', 'src/css/rekta.css']) if (texts[known] === undefined) problems.push(`the own-reasons check does not read ${known}: git ls-files lists ${Object.keys(texts).length} files`);
    problems.push(...foreignReasons(texts), ...foreignReasonsSelfTest());
    const pages = Object.fromEntries(Object.entries(texts).filter(([f]) => f === 'README.md' || /^docs\/[^/]+\.md$/.test(f)));
    for (const known of ['README.md', 'docs/principles.md', 'docs/typography.md', 'docs/layout.md']) if (pages[known] === undefined) problems.push(`the link check does not read ${known}: it reads ${Object.keys(pages).length} pages`);
    problems.push(...brokenAnchors(pages));
    const gone = brokenAnchors({ 'docs/a.md': '# One\n[x](b.md#two-words) [y](#one) [z](b.md#gone)\n[w](c.md#one)', 'docs/b.md': '## Two words\n## Two words' });
    if (gone.length !== 2 || !gone[0].startsWith('docs/a.md:2 links to b.md#gone') || !gone[1].startsWith('docs/a.md:3 links to c.md')) problems.push(`brokenAnchors does not find exactly the two planted links: ${gone.join(' | ') || 'none'}`);
  } catch (e) { problems.push(`the own-reasons and the link check read the files with git ls-files; run --check in a git checkout, with git on the path (${e.message.split('\n')[0]})`); }
  for (const [n, i] of Object.entries(icons)) {
    if (i.viewBox !== '0 0 20 20') problems.push(`icon ${n} is not on the 20px grid (viewBox ${i.viewBox})`);
    if (!i.shapes.length) problems.push(`icon ${n} has no shapes`);
  }
  // One version everywhere: package.json, rekta.js, rekta-core, the flake and the newest released changelog heading.
  try {
    const want = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
    const read = (file) => readFileSync(join(root, file), 'utf8');
    const h = read('core/include/rekta.h'), part = (n) => (new RegExp(`#define RK_VERSION_${n} (\\d+)`).exec(h) || [])[1];
    const found = {
      'src/js/rekta.js': (/^export const version = '([^']+)';/m.exec(read('src/js/rekta.js')) || [])[1],
      'core/include/rekta.h': `${part('MAJOR')}.${part('MINOR')}.${part('PATCH')}`,
      'flake.nix': (/version = "([^"]+)";/.exec(read('flake.nix')) || [])[1],
      'CHANGELOG.md': (/^## (\d+\.\d+\.\d+)/m.exec(read('CHANGELOG.md')) || [])[1],
    };
    for (const [file, v] of Object.entries(found)) if (v !== want) problems.push(`${file} says version ${v}, package.json ${want}`);
  } catch (e) { problems.push(`the version check: ${e.message}`); }
  try {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    for (const [file, text] of Object.entries(coreFiles(tokens, pkg.version, icons))) {
      let now = '';
      try { now = readFileSync(join(root, 'core', 'src', file), 'utf8'); } catch { /* missing */ }
      if (now !== text) problems.push(`core/src/${file} is out of date: run node scripts/build.mjs`);
    }
  } catch (e) { problems.push(`the C target: ${e.message}`); }
  // The showcase sets a domain colour code as a product would: it is held to the same rules.
  const site = checkProduct(readFileSync(join(root, 'site', 'site.css'), 'utf8'), 'site/site.css');
  problems.push(...site.problems, ...site.warnings.filter((w) => w.includes('veil'))); notes.push(...site.notes);
  // Rekta's own ways to an accent of one's own set its veil: --accent and the example of docs/platforms.md.
  const own = buildTokensJson(tokens, 'check').themes, example = /```css\n(\/\* after rekta[\s\S]*?)```/.exec(readFileSync(join(root, 'docs', 'platforms.md'), 'utf8'));
  const ways = { '--accent': derivedAccentCss('#5d7587', deriveAccent('#5d7587', own).themes, own), 'docs/platforms.md': example ? example[1] : '' };
  for (const [way, text] of Object.entries(ways)) {
    const r = checkProduct(text, way);
    if (!r.accents || r.problems.length || r.warnings.some((w) => w.includes('veil'))) problems.push(`the accent of ${way} does not hold under its veil: ${[...r.problems, ...r.warnings].join(' | ') || 'no accent read'}`);
  }
  if (!checkProduct(':root { --rk-accent: #714d4b; --rk-on-accent: #faf8f4; }', 'a product').warnings.some((w) => w.includes('--rk-accent-veil'))) problems.push('--check-product does not warn of an accent whose words lose under the veil');
  // The veil written in the attribute rules alone does not reach a page that follows the system, nor the reverse.
  const bare = '--rk-accent: #97a5af; --rk-on-accent: #1b1916;', veiled = `${bare} --rk-accent-veil: var(--rk-hover);`, light = ':root { --rk-accent: #7b8892; --rk-on-accent: #1f1a14; --rk-accent-veil: var(--rk-hover-fill); }';
  for (const [way, system, attribute] of [['@media', bare, veiled], ['attribute', veiled, bare]]) {
    const r = checkProduct(`${light} @media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ${system} } } :root[data-theme="dark"] { ${attribute} }`, 'a product');
    if (!r.warnings.some((w) => w.includes('--rk-accent-veil'))) problems.push(`--check-product does not see an accent in the ${way} rule without its veil`);
  }
  // A product's fault is said once, however many themes its value shows in, naming them: this CSS has three faults (a
  // light code too faint on bg and on surface, a dark on-accent too faint) and two warnings (each accent under more
  // contrast), in light and dark as on black and in dusk.
  const once = checkProduct(':root { --rk-accent: #647687; --rk-on-accent: #ffffff; --rk-accent-veil: var(--rk-hover); --rk-series-1: #b0b8c0; } :root[data-theme="dark"] { --rk-accent: #6d7f90; --rk-on-accent: #555555; --rk-series-1: #6d7f90; }', 'a product');
  if (once.problems.length !== 3 || once.warnings.length !== 2 || !once.problems.some((x) => x.endsWith('(also in black, dusk-dark, dusk-black)'))) problems.push(`--check-product does not say each fault once, naming its themes (3 faults, 2 warnings): ${[...once.problems, ...once.warnings].join(' | ')}`);
  // An accent set of its own (a picture's, [data-accent="NAME"] on an element) is held to the rules on its own: a faulty
  // "b" is said by its name and never taken for the good "a" or the product's own.
  const named = checkProduct(':root { --rk-accent: #714d4b; --rk-on-accent: #faf8f4; } :root .screen[data-accent="a"] { --rk-accent: #714d4b; --rk-on-accent: #faf8f4; } :root[data-theme="dark"] .screen[data-accent="a"] { --rk-accent: #bb9390; --rk-on-accent: #1b1916; } :root .screen[data-accent="b"] { --rk-accent: #8a4d4b; --rk-on-accent: #faf8f4; } :root[data-theme="dark"] .screen[data-accent="b"] { --rk-accent: #bb9390; --rk-on-accent: #1b1916; }', 'a product');
  if (!named.problems.length || named.problems.some((x) => !x.includes('accent "b"'))) problems.push(`--check-product does not hold each named accent set to the rules on its own (only "b" is faulty): ${named.problems.join(' | ') || 'no fault said'}`);
  // A set on an element carries its own pair into the theme it leaves alone, and its name says nothing of the theme.
  const carry = (name) => checkProduct(`:root .screen[data-accent="${name}"] { --rk-accent: #714d4b; --rk-on-accent: #faf8f4; }`, 'a product').problems;
  const classed = checkProduct(':root .screen.darkroom[data-accent="x"] { --rk-accent: #c8928e; --rk-on-accent: #faf8f4; } :root[data-theme="dark"] .screen.darkroom[data-accent="x"] { --rk-accent: #bb9390; --rk-on-accent: #1b1916; }', 'a product').problems;
  if (!classed.some((p) => p.startsWith('a product: light ')) || classed.some((p) => p.startsWith('a product: dark '))) problems.push(`--check-product reads the theme from a class (.darkroom) of the selector, not from the theme selectors alone: ${classed.join(' | ') || 'no fault said'}`);
  const onlyHi = checkProduct(':root[data-contrast="more"] .screen[data-accent="x"] { --rk-accent: #6f4c4a; --rk-on-accent: #faf8f4; }', 'a product');
  if (!onlyHi.problems.some((p) => p.startsWith('a product: dark-contrast ')) || onlyHi.problems.some((p) => p.startsWith('a product: dark ')) || onlyHi.warnings.some((w) => !w.includes('--rk-accent-veil'))) problems.push(`--check-product does not say a fault of a set that writes only a contrast pair where it shows (dark with more contrast), as a fault: ${[...onlyHi.problems, ...onlyHi.warnings].join(' | ') || 'no fault said'}`);
  if (!carry('x').some((p) => p.startsWith('a product: dark ')) || carry('x').length !== carry('dark-x').length) problems.push(`--check-product does not measure a named set's light pair in the dark theme it carries into, or reads the theme from the set's name: ${carry('x').join(' | ') || 'no fault said'} / ${carry('dark-x').join(' | ') || 'no fault said'}`);
  return problems;
}

// The CSS of a derived accent, with the veil each pair takes: the ground's ink where the words are the ground.
function derivedAccentCss(hex, pairs, themes) {
  const d = (theme) => `--rk-accent: ${pairs[theme].accent}; --rk-on-accent: ${pairs[theme]['on-accent']}; --rk-accent-veil: var(--rk-${pairs[theme]['on-accent'] === themes[theme].bg ? 'hover' : 'hover-fill'});`;
  return `/* after rekta.tokens.css and rekta.css: an accent derived from ${hex} */
:root { ${d('light')} }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ${d('dark')} } }
:root[data-theme="dark"] { ${d('dark')} }
@media (prefers-contrast: more) { :root:not([data-contrast="normal"]) { ${d('light-contrast')} } }
:root[data-contrast="more"] { ${d('light-contrast')} }
@media (prefers-contrast: more) and (prefers-color-scheme: dark) { :root:not([data-contrast="normal"]):not([data-theme="light"]) { ${d('dark-contrast')} } }
@media (prefers-contrast: more) { :root:not([data-contrast="normal"])[data-theme="dark"] { ${d('dark-contrast')} } }
@media (prefers-color-scheme: dark) { :root[data-contrast="more"]:not([data-theme="light"]) { ${d('dark-contrast')} } }
:root[data-contrast="more"][data-theme="dark"] { ${d('dark-contrast')} }`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const productAt = process.argv.indexOf('--check-product'), accentAt = process.argv.indexOf('--accent');
  if (accentAt > 0) {
    // One colour in, an accent for every theme out (docs/colour.md, Deriving an accent): the CSS to paste after the
    // Rekta stylesheets, with the selectors of docs/platforms.md, or why the colour cannot be one.
    const seed = process.argv[accentAt + 1];
    let hex;
    try { hex = toHex8(parse(seed)); } catch { console.error('usage: node scripts/build.mjs --accent COLOUR (hex or rgb)'); process.exit(2); }
    const t = buildTokensJson(loadTokens(), 'check'), r = deriveAccent(hex, t.themes);
    for (const [theme, why] of Object.entries(r.problems)) console.error(`✗ ${hex} in ${theme}: ${why.join('; ')}`);
    if (!r.ok) process.exit(1);
    // A pair shows in every theme over its own too (the black ground, dusk's variant), and holds there as well.
    const far = Object.entries(r.themes).flatMap(([theme, p]) => shownIn(theme).flatMap((shown) => accentCheck(p.accent, p['on-accent'], t.themes[shown], TEXT[theme]).problems.map((x) => `✗ ${hex} in ${shown}: ${x}`)));
    if (far.length) { console.error(far.join('\n')); process.exit(1); }
    for (const [theme, p] of Object.entries(r.themes)) {
      const a = apartFromStatus(p.accent, t.themes[theme]).nearest;
      console.log(`/* ${theme}: ${p.accent} with ${p['on-accent']}, ${contrast(p.accent, t.themes[theme].bg).toFixed(2)}:1 on bg, text ${contrast(p.accent, p['on-accent']).toFixed(2)}:1, ${a.normal.distance.toFixed(3)} from status-${a.normal.status}-${a.normal.form} (protan ${a.protan.distance.toFixed(3)}, deutan ${a.deutan.distance.toFixed(3)}) */`);
    }
    console.log(derivedAccentCss(hex, r.themes, t.themes));
  } else if (productAt > 0) {
    const file = process.argv[productAt + 1];
    if (!file) { console.error('usage: node scripts/build.mjs --check-product product.css'); process.exit(2); }
    const r = checkProduct(readFileSync(file, 'utf8'), file);
    for (const n of r.notes) console.log(`  i ${n}`);
    for (const n of r.warnings) console.log(`  ! ${n}`);
    if (r.problems.length) { console.error(r.problems.map((p) => `✗ ${p}`).join('\n')); process.exit(1); }
    console.log(r.count ? `✓ ${file}: ${r.count} domain colour values pass: 3:1 on the ground, apart under colour blindness, both themes, no text` : `✓ ${file}: no domain colour values (--rk-series-N) to check`);
    console.log(r.accents ? `✓ ${file}: ${r.accents} accent values pass: 3:1 on the ground, text on it, apart from status` : `✓ ${file}: no accent (--rk-accent) to check`);
  } else if (process.argv.includes('--check')) {
    const problems = checkAll();
    if (problems.length) { console.error(problems.map((p) => `✗ ${p}`).join('\n')); process.exit(1); }
    console.log('✓ tokens and stylesheet pass: contrast (7:1 for more contrast), text on glass over white and black and over the showcase\'s picture, text in see-through windows, status marks, colour-blind separation, named accents and content fills apart from status, every --rk- read in CSS and JS is defined, every length in rekta.css a fixed measure with its rule or a token written out, the type scale, the 26 colour roles, one radius, one height for controls and rows, hairlines only where they structure data, every icon on the grid, the sound family no longer than a second, never clipping and as docs/sound.md says, one version everywhere, every rule with its own reason (no other design system named outside README.md, NOTICE, CHANGELOG.md and scripts/build.mjs), every link to a heading in README.md and docs/ resolves');
    // A note that holds in several themes alike (dusk shares its statuses with light and dark) is said once.
    const once = new Map();
    for (const n of notes) { const [, theme, what] = /^([\w-]+): (.*)$/.exec(n) || [, '', n]; once.set(what, [...(once.get(what) || []), theme].filter(Boolean)); }
    for (const [what, themes] of once) console.log(`  i ${themes.length ? `${themes.join(', ')}: ` : ''}${what}`);
  } else {
    console.log(`✓ dist/ written (Rekta Design ${buildDist()})`);
  }
}
