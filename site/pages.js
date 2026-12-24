/* Rekta Design, the pages to read: the film, the values of the theme on screen, and three small live examples. */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const root = document.documentElement, tx = window.siteText;
  if (root.lang === 'de') Rekta.start({ locale: 'de', strings: RektaStrings.de }); else Rekta.start();

  // Values as they are in the theme on screen.
  function paintValues() {
    for (const el of $$('[data-value]')) {
      const value = getComputedStyle(root).getPropertyValue(`--rk-${el.dataset.value}`).trim(), swatch = $('i', el.parentElement);
      el.textContent = value;
      if (swatch) swatch.style.background = value;
    }
  }
  paintValues();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintValues);

  // The film: silent and once when it comes into view, loaded only then; under reduced motion it waits for a press.
  function film(figure) {
    const video = $('video', figure), play = $('[data-play]', figure), sound = $('[data-sound]', figure);
    let started = false;
    const word = () => (!video.paused ? tx`pause` : video.currentTime > 0 && !video.ended ? tx`go on` : started ? tx`play again` : tx`play the film`);
    const paint = () => { play.textContent = word(); sound.textContent = video.muted ? tx`sound on` : tx`sound off`; };
    const go = () => { started = true; video.play().catch(paint); };
    play.addEventListener('click', () => { if (video.paused) go(); else video.pause(); });
    sound.addEventListener('click', () => { video.muted = !video.muted; if (!video.muted && video.paused) go(); });
    video.addEventListener('ended', () => { video.load(); paint(); });      // back to the still picture
    for (const name of ['play', 'pause', 'volumechange', 'loadeddata', 'emptied']) video.addEventListener(name, paint);
    paint();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    new IntersectionObserver((seen, watch) => {
      if (!seen.some((e) => e.isIntersecting)) return;
      watch.disconnect();
      if (!started) go();
    }, { threshold: 0.6 }).observe(video);
  }
  $$('.film').forEach(film);

  // Sound (docs/sound.md): a figure built from the recipe on a press, never before.
  const recipe = $('#sound-data') && JSON.parse($('#sound-data').textContent);
  let audio = null, soundsUntil = 0;
  function note(at, frequency) {
    const { partials, peak, floor, attack, decay } = recipe, envelope = audio.createGain(), end = at + decay / 1000;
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
  async function hear(event) {
    audio ??= new AudioContext();
    await audio.resume();
    if (audio.currentTime < soundsUntil) return;                            // a figure sounds to its end
    const now = audio.currentTime + 0.02, { notes } = recipe.figures[event];
    soundsUntil = now + (notes.at(-1)[0] + recipe.decay) / 1000;
    for (const [start, tone] of notes) note(now + start / 1000, recipe.base * tone);
  }
  $$('[data-tone]').forEach((b) => b.addEventListener('click', () => hear(b.dataset.tone)));

  // A finished build moves its number.
  $$('[data-build]').forEach((b) => b.addEventListener('click', () => {
    const tile = $('#builds'), count = $('b', tile);
    Rekta.tileUpdate(tile, () => { count.textContent = +count.textContent + 1; });
  }));
  // A row that arrives.
  const LINES = [tx`The first ship leaves at ten.`, tx`The cabin is booked.`, tx`Snow until Friday.`, tx`Pack the tea.`];
  let next = 0;
  $$('[data-arrive]').forEach((b) => b.addEventListener('click', () => {
    const list = $('#arrivals'), li = document.createElement('li');
    li.textContent = LINES[next++ % LINES.length];
    list.prepend(li);
    Rekta.enter(li);
    if (list.children.length > 4) list.lastElementChild.remove();
  }));
})();
