/* Entrance for a "hero: glyphic" study: the headline rises in alone at the middle of the screen, glides up into
   place, then the header, client, "Made at" and opening picture follow. Skipped with reduced motion, or when the
   page opens part way down. */
(function () {
  var root = document.documentElement;
  if (!root.classList.contains('intro')) return;
  var h1 = document.querySelector('.hero h1');
  function show() { root.classList.remove('intro'); }
  if (!h1 || !h1.animate) return show();
  var font = document.fonts ? document.fonts.load('1em "Faculty Glyphic"') : Promise.resolve();
  var wait = new Promise(function (done) { setTimeout(done, 800); });
  Promise.race([font, wait]).catch(function () {}).then(function () {
    if (window.scrollY > 20) return show();
    var r = h1.getBoundingClientRect();
    var down = Math.max(0, window.innerHeight / 2 - (r.top + r.height / 2));
    var at = function (y) { return 'translateY(' + y + 'px)'; };
    h1.animate([
      { opacity: 0, transform: at(down + 40), easing: 'cubic-bezier(.2,.7,.2,1)' },
      { opacity: 1, transform: at(down), offset: 0.35 },
      { opacity: 1, transform: at(down), offset: 0.5, easing: 'cubic-bezier(.75,0,.2,1)' },
      { opacity: 1, transform: at(0) }
    ], { duration: 2300, fill: 'backwards' });
    var cover = document.createElement('div');
    cover.className = 'intro-cover';
    cover.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cover);
    var full = window.innerHeight + 'px';
    var hero = h1.parentNode.getBoundingClientRect().bottom + 'px';
    cover.animate([
      { height: full },
      { height: full, offset: 0.5, easing: 'cubic-bezier(.75,0,.2,1)' },
      { height: hero }
    ], { duration: 2300, fill: 'forwards' }).onfinish = function () { cover.remove(); };
    function follow(selector, delay, rise) {
      var el = document.querySelector(selector);
      if (!el) return;
      el.animate([{ opacity: 0, transform: at(rise) }, { opacity: 1, transform: at(0) }],
        { duration: 900, delay: delay, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
    }
    follow('.gal.bleed', 1750, 120);
    follow('.hero .client', 2000, 14);
    follow('.hero .madeat', 2100, 14);
    var top = document.querySelector('.top');
    if (top) top.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 2100, fill: 'backwards' });
    show();
  });
})();
