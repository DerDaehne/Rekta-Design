/* Runs in <head>, before first paint: the remembered language, theme, density, motion and accent, so nothing flashes. */
(function () {
  'use strict';
  // The language someone chose by its link leads from then on, to the same page; without a choice nobody is sent anywhere.
  // A link inside the site is followed as it stands: a middle click or "open in new tab" stores no choice.
  var LANGUAGE = 'rekta-site-language', spoken = document.documentElement.lang;
  var site = document.currentScript.src.replace(/[^/]*$/, ''), page = location.href.slice(site.length), chosen = null;
  try { chosen = localStorage.getItem(LANGUAGE); } catch (e) { /* this visit only */ }
  if (site && location.href.indexOf(site) === 0 && (chosen === 'de' || chosen === 'en') && chosen !== spoken && document.referrer.indexOf(site) !== 0) location.replace(site + (chosen === 'de' ? 'de/' + page : page.replace(/^de\//, '')));
  document.addEventListener('click', function (e) {
    var link = e.target.closest('a[hreflang]');
    if (!link) return;
    try { localStorage.setItem(LANGUAGE, link.hreflang); } catch (error) { /* this visit only */ }
    link.search = location.search;
    link.hash = location.hash;
  }, true);
  // What a script shows, in the page's language: siteText`Copied ${n} names.` looks up "Copied {0} names." (site/de.mjs).
  var words = window.siteWords || {};
  window.siteText = function (parts) {
    var values = arguments, text = parts.reduce(function (before, part, i) { return before + '{' + (i - 1) + '}' + part; });
    return (Object.prototype.hasOwnProperty.call(words, text) ? words[text] : text).replace(/\{(\d)\}/g, function (all, n) { return values[+n + 1]; });
  };
  Rekta.prefs.restore();
  // An accent the visitor made in the forms section: its own small stylesheet, a pair per theme and contrast set,
  // under the name "custom" (prefs: accent), as a product styles a name of its own.
  window.siteAccent = function (a) {
    var el = document.getElementById('site-accent'), r = ':root[data-accent="custom"]';
    if (!a) { if (el) el.remove(); if (Rekta.prefs.get('accent') === 'custom') Rekta.prefs.set('accent', 'product', { remember: false }); return; }
    if (!el) { el = document.createElement('style'); el.id = 'site-accent'; document.head.appendChild(el); }
    var p = function (t) { return '--rk-accent: ' + a.pairs[t].accent + '; --rk-on-accent: ' + a.pairs[t]['on-accent'] + '; --rk-accent-veil: var(--rk-' + (a.pairs[t]['accent-veil'] || 'hover-fill') + ');'; };
    el.textContent = r + ' { ' + p('light') + ' }\n'
      + '@media (prefers-color-scheme: dark) { ' + r + ':not([data-theme="light"]) { ' + p('dark') + ' } }\n'
      + r + '[data-theme="dark"] { ' + p('dark') + ' }\n'
      + '@media (prefers-contrast: more) { ' + r + ':not([data-contrast="normal"]) { ' + p('light-contrast') + ' } }\n'
      + r + '[data-contrast="more"] { ' + p('light-contrast') + ' }\n'
      + '@media (prefers-contrast: more) and (prefers-color-scheme: dark) { ' + r + ':not([data-contrast="normal"]):not([data-theme="light"]) { ' + p('dark-contrast') + ' } }\n'
      + '@media (prefers-contrast: more) { ' + r + ':not([data-contrast="normal"])[data-theme="dark"] { ' + p('dark-contrast') + ' } }\n'
      + '@media (prefers-color-scheme: dark) { ' + r + '[data-contrast="more"]:not([data-theme="light"]) { ' + p('dark-contrast') + ' } }\n'
      + r + '[data-contrast="more"][data-theme="dark"] { ' + p('dark-contrast') + ' }';
  };
  try {
    var mine = JSON.parse(localStorage.getItem('rekta-site-accent-def') || 'null');
    if (mine && mine.pairs) window.siteAccent(mine);
    else if (Rekta.prefs.get('accent') === 'custom') Rekta.prefs.set('accent', 'product', { remember: false });
  } catch (e) { /* this visit only */ }
}());
