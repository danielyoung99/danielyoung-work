/* Entrance for a "hero: glyphic" study: the headline rises in alone at the middle of the screen, glides up into
   place, then the header, client, "Made at" and opening picture follow. Skipped with reduced motion, or when the
   page opens part way down. */
(function () {
  var root = document.documentElement;
  var go = window.dyGo; // set when arriving from the Explore grid (see explore-go.js)
  function seed() { var s = document.getElementById('go-seed'); if (s) s.remove(); } // the picture drawn from the first frame
  // nothing scrolls while pictures move (no overflow toggling: that would add or remove a scrollbar and shift the page)
  var stop = function (e) { e.preventDefault(); };
  var stopKeys = function (e) { if ([' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'].indexOf(e.key) >= 0) e.preventDefault(); };
  function lock() {
    window.addEventListener('wheel', stop, { passive: false });
    window.addEventListener('touchmove', stop, { passive: false });
    window.addEventListener('keydown', stopKeys);
  }
  function unlock() {
    window.removeEventListener('wheel', stop);
    window.removeEventListener('touchmove', stop);
    window.removeEventListener('keydown', stopKeys);
  }
  // the words come in after the pictures have cleared the middle of the screen
  function words(selector, delay, rise) {
    [].forEach.call(document.querySelectorAll(selector), function (el) {
      el.animate([{ opacity: 0, transform: 'translateY(' + rise + 'px)' }, { opacity: 1, transform: 'none' }],
        { duration: 800, delay: delay, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
    });
  }
  if (!root.classList.contains('intro')) return seed();
  var h1 = document.querySelector('.hero h1');
  function show() { root.classList.remove('intro'); if (!go) seed(); }
  function drop() { go = null; show(); }
  if (!h1 || !h1.animate) return drop();
  var font = document.fonts ? document.fonts.load('1em "Faculty Glyphic"') : Promise.resolve();
  var wait = new Promise(function (done) { setTimeout(done, 800); });
  Promise.race([font, wait]).catch(function () {}).then(function () {
    if (window.scrollY > 20) return drop();
    if (go) return go.kind === 'about' ? glide() : deal();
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

  // The clicked picture is in the middle of the screen with the project's other pictures piled under it, the opening
  // picture at the bottom. Deal the pile off the top, down into the case study's places: the clicked picture first,
  // then the last picture of the set back up to the opening picture, so the page fills from the bottom to the top.
  // The pile is made of fixed copies moved by transform alone. The real pictures are put in place underneath the copies
  // first and the copies are only taken away once those have painted, so there is never a frame with nothing there.
  function deal() {
    var vh = window.innerHeight;
    var cards = [].slice.call(document.querySelectorAll('main .gal .ph'));
    var figures = [].slice.call(document.querySelectorAll('main .gal'));
    var name = function (src) { return decodeURI((src || '').split('?')[0].split('/').pop()); };
    var mediaOf = function (c) { return c.querySelector('video, img'); };
    var srcOf = function (c) { var m = mediaOf(c); return m && (m.getAttribute('poster') || m.currentSrc || m.getAttribute('src')); };
    var key = name(go.src);
    var top = cards.filter(function (c) { return name(srcOf(c)) === key; })[0];
    var set = cards.slice(0, 8);
    if (!top) return drop();
    if (set.indexOf(top) < 0) set.push(top);
    // top of the pile first: the clicked picture, then the last of the set back to the opening picture
    var order = [top].concat(set.filter(function (c) { return c !== top; }).reverse());

    // hold the real pictures back (invisible, but still laid out) until the pile has been dealt. Their reveal transition
    // is switched off for good here, so putting them back later is instant.
    figures.forEach(function (f) { f.classList.add('on'); f.style.transition = 'none'; f.style.opacity = '0'; });

    // pictures that will be on screen need to be loaded and decoded before anything moves
    var decoded = cards.filter(function (c) { return c.getBoundingClientRect().top < vh; }).map(function (c) {
      var img = c.querySelector('img');
      if (!img) return null;
      img.loading = 'eager';
      return img.decode ? img.decode().catch(function () {}) : null;
    });
    var layers = order.map(function (c, k) {
      var pic = document.createElement('img');
      pic.alt = '';
      pic.decoding = 'sync';
      pic.src = srcOf(c);
      pic.className = 'go-layer';
      return { c: c, pic: pic, k: k, ready: pic.decode ? pic.decode().catch(function () {}) : null };
    });
    var limit = new Promise(function (done) { setTimeout(done, 800); });

    Promise.race([Promise.all(decoded.concat(layers.map(function (l) { return l.ready; }))), limit]).then(function () {
      lock();
      var step = Math.min(110, 900 / layers.length), DUR = 950, DELAY = 250, total = 0;
      layers.forEach(function (l) {
        // measured now, with everything loaded, from the picture itself (some are narrower than the box that holds them)
        var m = mediaOf(l.c), r = m.getBoundingClientRect(), cs = getComputedStyle(m);
        l.pic.style.cssText = 'position:fixed;max-width:none;pointer-events:none;will-change:transform;z-index:' + (60 - l.k) +
          ';object-fit:' + cs.objectFit + ';object-position:' + cs.objectPosition +
          ';left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
        document.body.appendChild(l.pic);
        // the pile: centred on the picture that was clicked, each fitted inside its box so none peeks out
        var s = l.c === top ? go.w / r.width : Math.min(go.w / r.width, go.h / r.height);
        var dx = go.x + go.w / 2 - (r.left + r.width / 2), dy = go.y + go.h / 2 - (r.top + r.height / 2);
        // pictures that live further down the page only need to travel out of the bottom of the screen
        var end = r.top > vh * 1.1 ? vh * 1.1 - r.top : 0;
        var start = 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')';
        l.pic.style.transform = start;
        var delay = DELAY + l.k * step;
        total = Math.max(total, delay + DUR);
        l.pic.animate([{ transform: start }, { transform: 'translate(0px,' + end + 'px)' }],
          { duration: DUR, delay: delay, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'forwards' });
      });
      // the copy of the clicked picture now sits exactly over the one drawn from the first frame, which can go
      setTimeout(seed, 150);

      // the headline comes in once the last picture has left the middle of the screen
      var at = total - 350;
      words('.hero h1', at, 60);
      words('.hero .client', at + 350, 14);
      words('.hero .madeat', at + 450, 14);
      words('.top', at + 550, 0);
      root.classList.remove('intro');

      setTimeout(function () {
        // 1. the real pictures appear, instantly, underneath the copies
        figures.forEach(function (f) { f.style.opacity = '1'; });
        // 2. a moment later, once they have painted, the copies go
        setTimeout(function () {
          layers.forEach(function (l) { l.pic.remove(); });
          unlock();
          // 3. and the inline overrides are cleared; nothing changes, the page already says the same
          setTimeout(function () { figures.forEach(function (f) { f.style.opacity = ''; f.style.transition = ''; }); }, 60);
        }, 140);
      }, total + 40);
    });
  }

  // Arriving from the About link: the photo is in the middle of the screen (drawn from the first frame). It glides up into
  // the opening, then the headline comes in. Same hand-over as deal(): the real picture appears under the copy first.
  function glide() {
    var fig = document.querySelector('.cover'), img = fig && fig.querySelector('img');
    if (!img) return drop();
    fig.style.opacity = '0';
    var limit = new Promise(function (done) { setTimeout(done, 800); });
    var copy = document.createElement('img');
    copy.alt = '';
    copy.decoding = 'sync';
    copy.className = 'go-layer';
    copy.src = img.currentSrc || img.src;
    Promise.race([Promise.all([img.decode ? img.decode().catch(function () {}) : null, copy.decode ? copy.decode().catch(function () {}) : null]), limit]).then(function () {
      lock();
      var r = img.getBoundingClientRect(), DUR = 1150, DELAY = 250;
      copy.style.cssText = 'position:fixed;max-width:none;pointer-events:none;will-change:transform;z-index:60;object-fit:cover;' +
        'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
      document.body.appendChild(copy);
      var start = 'translate(' + (go.x + go.w / 2 - (r.left + r.width / 2)) + 'px,' + (go.y + go.h / 2 - (r.top + r.height / 2)) + 'px) scale(' +
        (go.w / r.width) + ',' + (go.h / r.height) + ')';
      copy.style.transform = start;
      copy.animate([{ transform: start }, { transform: 'none' }], { duration: DUR, delay: DELAY, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'forwards' });
      setTimeout(seed, 150);
      var at = DELAY + DUR - 450;
      words('.hero h1', at, 60);
      words('.hero .madeat', at + 350, 14);
      words('.top', at + 450, 0);
      root.classList.remove('intro');
      setTimeout(function () {
        fig.style.opacity = '1';
        setTimeout(function () {
          copy.remove();
          unlock();
          setTimeout(function () { fig.style.opacity = ''; }, 60);
        }, 140);
      }, DELAY + DUR + 40);
    });
  }
})();
