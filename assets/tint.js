/* Coloured opening: see tint.css. Colour stays until the bottom of the first text section is above the
   middle of the screen, and comes back on the way up. */
(function () {
  var body = document.body;
  var mark = document.querySelector('main .txt:not(.fact)');
  if (!mark) return;
  var bars = [].slice.call(document.querySelectorAll('meta[name="theme-color"]'));
  var usual = bars.map(function (m) { return m.content; });
  var tint = body.style.getPropertyValue('--tint').trim();
  var queued = false, was = null, timer, strip;
  // once the fade has finished, swap in a new strip and theme-color tag so Safari reads the colour again
  function refresh() {
    if (strip) strip.remove();
    strip = document.createElement('div');
    strip.className = 'tint-strip';
    strip.setAttribute('aria-hidden', 'true');
    body.appendChild(strip);
    bars.forEach(function (m) { document.head.appendChild(m); });
  }
  function check() {
    queued = false;
    var on = mark.getBoundingClientRect().bottom > window.innerHeight * 0.5;
    body.classList.toggle('tint-on', on);
    bars.forEach(function (m, i) { m.content = on ? tint : usual[i]; });
    if (on !== was) {
      was = on;
      clearTimeout(timer);
      timer = setTimeout(refresh, 750);
    }
  }
  function queue() {
    if (!queued) { queued = true; window.requestAnimationFrame(check); }
  }
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  window.addEventListener('load', queue);
  check();
  window.requestAnimationFrame(function () {
    window.requestAnimationFrame(function () { body.classList.add('tint-ready'); });
  });
})();
