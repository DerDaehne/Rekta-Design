// The rules Rekta's values follow (docs/colour.md, docs/motion.md, docs/layout.md), computed again from the resolved
// tokens, and the values Rekta once took from other systems, which must not come back.

import { contrast, luminance, oklch, over, parse, toHex8 } from './color.mjs';

// Curves: how far a thing has come (0 to 1) at a share of its time.
const RUN = 7;      // a run-out shrinks what is left to about a third in each seventh of the time
const DECAY = Math.exp(-RUN);
const MOTION = {
  'ease-landing': { says: '1 − e^(−7t)', at: (t) => (1 - Math.exp(-RUN * t)) / (1 - DECAY), within: 0.008 },
  'ease-base': { says: '1 − (1 + 7t) · e^(−7t)', at: (t) => (1 - (1 + RUN * t) * Math.exp(-RUN * t)) / (1 - (1 + RUN) * DECAY), within: 0.012 },
  'ease-out': { says: 't²', at: (t) => t * t, within: 0.001 },
};
export function curveAt([x1, y1, x2, y2], x) {
  const cubic = (a, b, u) => 3 * (1 - u) ** 2 * u * a + 3 * (1 - u) * u * u * b + u ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i += 1) { const mid = (lo + hi) / 2; if (cubic(x1, x2, mid) < x) lo = mid; else hi = mid; }
  return cubic(y1, y2, lo);
}
function curveProblems(motion) {
  return Object.entries(MOTION).flatMap(([name, rule]) => {
    const off = Math.max(...Array.from({ length: 99 }, (_, i) => Math.abs(curveAt(motion[name], (i + 1) / 100) - rule.at((i + 1) / 100))));
    return off <= rule.within ? [] : [`${name} is ${(off * 100).toFixed(1)}% off its rule ${rule.says}, allowed ${rule.within * 100}% (docs/motion.md)`];
  });
}

const veil = (css, a) => toHex8({ ...parse(css), a });
const inked = (theme) => luminance(theme['text-primary']) < luminance(theme.bg);

// Ink mixed into the ground, in steps of a hundredth of a per cent, until 3:1 is left on ground and surface.
function disabledOf(theme) {
  const ink = parse(theme['text-primary']);
  for (let a = 0; a <= 1; a += 0.0001) {
    const c = over(toHex8({ ...ink, a: 1 }), theme.bg), mixed = mix(c, theme.bg, a);
    if (Math.min(contrast(mixed, theme.bg), contrast(mixed, theme.surface)) >= 3) return mixed;
  }
  return theme['text-primary'];
}
function mix(top, under, a) {
  const t = parse(top), u = parse(under), at = (k) => t[k] * a + u[k] * (1 - a);
  return toHex8({ r: at('r'), g: at('g'), b: at('b'), a: 1 });
}
const channelsApart = (a, b) => { const p = parse(a), q = parse(b); return Math.max(...['r', 'g', 'b'].map((k) => Math.round(Math.abs(p[k] - q[k]) * 255))); };

function veilProblems(name, c, onBlack) {
  const problems = [], want = (role, value, says) => { if (c[role] !== value) problems.push(`${name}: ${role} is ${c[role]}, its rule gives ${value}: ${says} (docs/colour.md)`); };
  want('hover', veil(c['text-primary'], 0.1), '10% of text-primary');
  want('hover-fill', veil(c.bg, 0.1), '10% of bg');
  want('behind', veil(inked(c) ? c['text-primary'] : c.surface, 0.7), '70% of text-primary in a light theme, of surface in a dark one');
  for (const g of ['bg', 'surface']) {
    const r = contrast(over(c.behind, c['text-primary']), over(c.behind, c[g]));
    if (r >= 3) problems.push(`${name}: words on ${g} behind a sheet keep ${r.toFixed(2)}:1, they fall under 3:1`);
    if (contrast(c.disabled, c[g]) < 3) problems.push(`${name}: disabled on ${g} is ${contrast(c.disabled, c[g]).toFixed(2)}:1, needs 3:1`);
  }
  // On black the disabled grey stays the one of the theme below.
  if (!onBlack && channelsApart(c.disabled, disabledOf(c)) > 1) problems.push(`${name}: disabled is ${c.disabled}, its rule gives ${disabledOf(c)}: text-primary mixed into bg until 3:1 is left on bg and surface (docs/colour.md)`);
  for (const fill of Object.keys(c).filter((n) => /^status-.*-tile$|^content-/.test(n) && c[n] !== c.surface)) {
    const rest = contrast(c['text-primary'], c[fill]), under = contrast(c['text-primary'], over(c['hover-fill'], c[fill]));
    if (under < rest) problems.push(`${name}: the veil on ${fill} takes its words from ${rest.toFixed(2)}:1 to ${under.toFixed(2)}:1, it never may`);
  }
  return problems;
}

// One hue per status (OKLCH), in every theme and form. The success tile of a dark theme under more contrast leans to
// blue on purpose: at 7:1 only that keeps it apart from warning and error.
const HUE = { error: 29, warning: 98, success: 168, info: 260 };
function hueProblems(name, c, pair) {
  return Object.entries(HUE).flatMap(([status, hue]) => ['full', 'tile'].flatMap((form) => {
    if (status === 'success' && form === 'tile' && pair === 'dark-contrast') return [];
    const h = oklch(c[`status-${status}-${form}`])[2];
    return Math.abs(h - hue) <= 3 ? [] : [`${name}: status-${status}-${form} has the hue ${h.toFixed(0)}°, ${status}'s is ${hue}° (docs/colour.md)`];
  }));
}

// Numbers kept on purpose, common ones among them, each by a rule of its own.
const KEPT = [
  ['the durations grow by 50, 100, 150 and 200 ms', (t) => [t.motion['duration-press'], t.motion['duration-quick'], t.motion['duration-small'], t.motion['duration-part'], t.motion['duration-whole']].join() === '100,150,250,400,600'],
  ['duration-greet is half of duration-quick', (t) => t.motion['duration-greet'] * 2 === t.motion['duration-quick']],
  ['arrive-distance is space-l', (t) => t.motion['arrive-distance'] === t.spacing['space-l']],
  ['spacing doubles from 4 while it parts things, and space-xl is space-l and space-m together', (t) => ['xs', 's', 'm', 'l'].every((k, i) => t.spacing[`space-${k}`] === 4 * 2 ** i) && t.spacing['space-xl'] === t.spacing['space-l'] + t.spacing['space-m']],
  ['sideways-scroll-min is four tiles with their gaps, a margin on both sides and 40px of the next section', (t) => t.breakpoint['bp-sideways-scroll-min'] === 4 * t.size['tile-unit'] + 3 * t.spacing['space-s'] + 2 * t.spacing['space-xl'] + 40],
];

// json: the resolved tokens. themes: { name: { pair, over } } (over: the theme a black ground lies over).
export function ruleProblems(json, themes) {
  return [...curveProblems(json.motion),
    ...Object.entries(themes).flatMap(([name, { pair, over: below }]) => [...veilProblems(name, json.themes[name], !!below), ...hueProblems(name, json.themes[name], pair)]),
    ...KEPT.filter(([, holds]) => !holds(json)).map(([says]) => `a kept number lost its rule: ${says} (docs/motion.md, docs/layout.md)`)];
}

// Values that stood in Rekta and were another system's, or derived from one. Colours as #rrggbb, whatever their alpha.
const BORROWED_COLOURS = ['#2762ec', '#178bff', '#f7cb47', '#949598', '#7e7f82', '#010205', '#0e0e12', '#fbfcff', '#00aba9', '#f472d0',
  '#7da1f4', '#244592', '#a37e00', '#f8d866', '#6e5900', '#aa0013', '#cb6267', '#ff4d49', '#76171f', '#83a7fa', '#ed8a89', '#664d06', '#690615'];
const BORROWED_CURVES = ['0.25,0.1,0.25,1', '0,0,0.2,1', '0.4,0,0.5,1', '0.1,0.9,0.2,1', '0.42,0,0.58,1'];
const COLOUR = /#[0-9a-f]{8}\b|#[0-9a-f]{6}\b|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*(?:,\s*[\d.]+\s*)?\)/gi;
const CURVE = /(?:cubic-bezier\(|[[{])\s*(-?[\d.]+f?(?:\s*,\s*-?[\d.]+f?){3})\s*[)\]}]/g;

// files: { path: text }. A borrowed value in any of them, with its file and line.
export function borrowedProblems(files) {
  const problems = [];
  for (const [file, text] of Object.entries(files)) {
    const line = (at) => text.slice(0, at).split('\n').length, say = (at, what) => problems.push(`${file}:${line(at)} has ${what}, a value once taken from another system: Rekta's values come from its own rules (docs/principles.md)`);
    for (const m of text.matchAll(COLOUR)) if (BORROWED_COLOURS.includes(toHex8({ ...parse(m[0]), a: 1 }))) say(m.index, m[0]);
    for (const m of text.matchAll(CURVE)) if (BORROWED_CURVES.includes(m[1].split(',').map((n) => parseFloat(n)).join())) say(m.index, m[0]);
  }
  return problems;
}
