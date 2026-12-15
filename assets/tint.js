/* Coloured opening: see tint.css. Colour stays until the bottom of the first text section is above the
   middle of the screen, and comes back on the way up. It also returns once the closing testimonial is well on
   screen, and stays to the end of the page. */
(function () {
  var body = document.body;
  var mark = document.querySelector('main .txt:not(.fact)');
  if (!mark) return;
  // "tint-top: off": the colour is only there for the entrance and the closing testimonial
  var plainTop = body.getAttribute('data-tint-top') === 'off';
  var entering = plainTop && document.documentElement.classList.contains('intro');
  var quotes = document.querySelectorAll('main .quote');
  var end = quotes[quotes.length - 1];
  var bars = [].slice.call(document.querySelectorAll('meta[name="theme-color"]'));
  var usual = bars.map(function (m) { return m.content; });
  var tint = body.style.getPropertyValue('--tint').trim();
  var queued = false, was = null, strip;
  // swap in a new strip, already in the new colour, and theme-color tags, so Safari reads it as the fade starts
  function refresh(on) {
    var dark = window.matchMedia('(prefers-color-scheme:dark)').matches;
    if (strip) strip.remove();
    strip = document.createElement('div');
    strip.className = 'tint-strip';
    strip.setAttribute('aria-hidden', 'true');
    strip.style.backgroundColor = on ? tint : usual[dark && usual.length > 1 ? 1 : 0];
    body.appendChild(strip);
    var header = document.querySelector('.top');
    if (header) header.style.backgroundColor = strip.style.backgroundColor;
    bars.forEach(function (m) { document.head.appendChild(m); });
  }
  function check() {
    queued = false;
    var h = window.innerHeight;
    var top = plainTop ? entering : mark.getBoundingClientRect().bottom > h * 0.5;
    var on = top || (!!end && end.getBoundingClientRect().top < h * 0.3);
    body.classList.toggle('tint-on', on);
    bars.forEach(function (m, i) { m.content = on ? tint : usual[i]; });
    if (on !== was) {
      was = on;
      // during the slower fade out of the entrance, move the status bar half way through
      if (body.classList.contains('tint-settling')) setTimeout(function () { refresh(was); }, 350);
      else refresh(on);
    }
  }
  function queue() {
    if (!queued) { queued = true; window.requestAnimationFrame(check); }
  }
  function settle() {
    if (!entering) return;
    entering = false;
    body.classList.add('tint-settling');
    check();
    setTimeout(function () { body.classList.remove('tint-settling'); }, 900);
  }
  document.addEventListener('intro-settle', settle);
  if (entering) setTimeout(settle, 5000); // in case the entrance never reports
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  window.addEventListener('load', queue);
  check();
  window.requestAnimationFrame(function () {
    window.requestAnimationFrame(function () { body.classList.add('tint-ready'); });
  });
})();
