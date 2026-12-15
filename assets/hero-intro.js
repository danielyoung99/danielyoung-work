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
    if (go) return deal();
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

  // The project's pictures are gathered in the middle of the screen, the clicked one on top. Deal them down into
  // their places in the case study's own order, then bring in the words.
  function deal() {
    var cards = [].slice.call(document.querySelectorAll('main .gal .ph'));
    var name = function (src) { return decodeURI((src || '').split('?')[0].split('/').pop()); };
    var chosen = cards.filter(function (c) {
      var m = c.querySelector('video, img');
      return m && name(m.getAttribute('poster') || m.getAttribute('src')) === name(go.src);
    })[0];
    if (!chosen) return drop();
    var figures = [].slice.call(document.querySelectorAll('main .gal'));
    figures.forEach(function (f, i) {
      f.style.cssText += ';transition:none;opacity:1;transform:none;position:relative;z-index:' + (figures.length - i);
      f.classList.add('on');
    });
    chosen.closest('.gal').style.zIndex = figures.length + 1;
    var waiting = cards.slice(0, 4).concat(chosen).map(function (c) {
      var img = c.querySelector('img');
      if (!img) return null;
      img.loading = 'eager';
      return img.decode ? img.decode().catch(function () {}) : null;
    });
    cards.forEach(function (c) { var img = c.querySelector('img'); if (img) img.loading = 'eager'; });
    var limit = new Promise(function (done) { setTimeout(done, 700); });
    Promise.race([Promise.all(waiting), limit]).then(function () {
      var vw = root.clientWidth, vh = window.innerHeight, total = 0;
      root.style.overflow = 'hidden'; // until the pictures have landed
      cards.forEach(function (card, i) {
        var r = card.getBoundingClientRect(), top = card === chosen;
        // scale to the gathered size: the clicked one exactly, the others small enough to hide beneath it
        var s = Math.min(go.w / r.width, go.h / r.height);
        var sx = top ? go.w / r.width : s, sy = top ? go.h / r.height : s;
        var dx = vw / 2 - (r.left + r.width / 2), dy = go.y + go.h / 2 - (r.top + r.height / 2);
        // pictures that live further down the page only need to travel out of the bottom of the screen
        var end = r.top > vh * 1.15 ? vh * 1.15 - r.top : 0;
        var delay = 250 + Math.min(i, 8) * 90;
        total = Math.max(total, delay + 1100);
        card.style.position = 'relative';
        card.style.zIndex = top ? cards.length + 1 : cards.length - i;
        card.animate([
          { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')' },
          { transform: 'translate(0px,' + end + 'px) scale(1)' }
        ], { duration: 1100, delay: delay, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'backwards' });
      });
      function fade(selector, delay, rise) {
        [].forEach.call(document.querySelectorAll(selector), function (el) {
          el.animate([{ opacity: 0, transform: 'translateY(' + rise + 'px)' }, { opacity: 1, transform: 'none' }],
            { duration: 800, delay: delay, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
        });
      }
      fade('.hero h1', 1400, 60); // the headline arrives once the pictures have moved out of its way
      fade('.hero .client', 1750, 14);
      fade('.hero .madeat', 1850, 14);
      fade('.top', 1950, 0);
      fade('main .txt, main .quote', total - 500, 14);
      root.classList.remove('intro');
      root.classList.remove('from-explore');
      setTimeout(function () {
        root.style.overflow = '';
        figures.forEach(function (f) { f.style.position = ''; f.style.zIndex = ''; });
        cards.forEach(function (c) { c.style.position = ''; c.style.zIndex = ''; });
      }, total);
    });
  }
})();
