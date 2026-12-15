/* Coloured opening and ending: see tint.css. The header takes the colour while it is over the hero or the opening
   picture. The whole page takes it once the closing testimonial is well on screen, and keeps it to the end. */
(function () {
  var body = document.body;
  var opening = document.querySelector('main > .gal.bleed') || document.querySelector('main .hero');
  var header = document.querySelector('.top');
  if (!opening || !header) return;
  var quotes = document.querySelectorAll('main .quote');
  var end = quotes[quotes.length - 1];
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
    var over = opening.getBoundingClientRect().bottom > header.offsetHeight;
    var on = !!end && end.getBoundingClientRect().top < window.innerHeight * 0.3;
    body.classList.toggle('on-hero', over);
    body.classList.toggle('tint-on', on);
    bars.forEach(function (m, i) { m.content = over || on ? tint : usual[i]; });
    var state = over + ' ' + on;
    if (state !== was) {
      was = state;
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
