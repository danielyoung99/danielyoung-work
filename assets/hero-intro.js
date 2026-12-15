/* Entrance for a "hero: glyphic" study: the headline rises in alone at the middle of the screen, glides up into
   place, then the header, client, "Made at" and opening picture follow. Skipped with reduced motion, or when the
   page opens part way down. */
(function () {
  var root = document.documentElement;
  var go = window.dyGo; // set when arriving from the Explore grid (see explore-go.js)
  if (!root.classList.contains('intro')) return root.classList.remove('from-explore');
  var h1 = document.querySelector('.hero h1');
  function show() { root.classList.remove('intro'); if (!go) root.classList.remove('from-explore'); }
  function drop() { go = null; show(); }
  if (!h1 || !h1.animate) return drop();
  var font = document.fonts ? document.fonts.load('1em "Faculty Glyphic"') : Promise.resolve();
  var wait = new Promise(function (done) { setTimeout(done, 800); });
  Promise.race([font, wait]).catch(function () {}).then(function () {
    if (window.scrollY > 20) return drop();
    if (go) return arrive();
    var r = h1.getBoundingClientRect();
    var down = Math.max(0, window.innerHeight / 2 - (r.top + r.height / 2));
    var at = function (y) { return 'translateY(' + y + 'px)'; };
    h1.animate([
      { opacity: 0, transform: at(down + 40), easing: 'cubic-bezier(.2,.7,.2,1)' },
      { opacity: 1, transform: at(down), offset: 0.35 },
      { opacity: 1, transform: at(down), offset: 0.5, easing: 'cubic-bezier(.75,0,.2,1)' },
      { opacity: 1, transform: at(0) }
    ], { duration: 2300, fill: 'backwards' });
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

  // The picture is already in the middle of the screen: it settles into the opening picture's place while the
  // headline appears, holds, and slides up.
  function arrive() {
    var gal = document.querySelector('.gal.bleed'), target = gal && gal.querySelector('img, video');
    if (!target) return drop();
    gal.style.transition = 'none';
    gal.classList.add('on');
    var pic = document.createElement('img');
    pic.alt = '';
    pic.src = go.src;
    pic.style.cssText = 'position:fixed;z-index:40;object-fit:cover;max-width:none;left:' + go.x + 'px;top:' + go.y + 'px;width:' + go.w + 'px;height:' + go.h + 'px';
    document.body.appendChild(pic);
    var ready = pic.decode ? pic.decode().catch(function () {}) : Promise.resolve();
    ready.then(function () {
      root.classList.remove('from-explore');
      var to = target.getBoundingClientRect(), r = h1.getBoundingClientRect();
      var down = Math.max(0, window.innerHeight / 2 - (r.top + r.height / 2));
      var at = function (y) { return 'translateY(' + y + 'px)'; };
      var move = pic.animate([
        { left: go.x + 'px', top: go.y + 'px', width: go.w + 'px', height: go.h + 'px' },
        { left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: to.height + 'px' }
      ], { duration: 800, easing: 'cubic-bezier(.75,0,.2,1)', fill: 'forwards' });
      h1.animate([
        { opacity: 0, transform: at(down + 40), offset: 0 },
        { opacity: 0, transform: at(down + 40), offset: 0.2, easing: 'cubic-bezier(.2,.7,.2,1)' },
        { opacity: 1, transform: at(down), offset: 0.42 },
        { opacity: 1, transform: at(down), offset: 0.55, easing: 'cubic-bezier(.75,0,.2,1)' },
        { opacity: 1, transform: at(0), offset: 1 }
      ], { duration: 2400, fill: 'backwards' });
      ['.hero .client', '.hero .madeat', '.top'].forEach(function (selector, n) {
        var el = document.querySelector(selector);
        if (el) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 2050 + n * 100, fill: 'backwards' });
      });
      root.classList.remove('intro');
      move.onfinish = function () { pic.remove(); };
    });
  }
})();
