/* Page transition from the Explore grid: the picture you click moves to the middle and the rest of that project's
   pictures gather underneath it. The case study then opens and hero-intro.js deals them down into place. */
(function () {
  var grid = document.querySelector('.mosaic');
  if (!grid || !window.fetch || !document.body.animate) return;
  var still = window.matchMedia('(prefers-reduced-motion:reduce)');
  var still = window.matchMedia('(prefers-reduced-motion:reduce)');
  var MOVE = 600, running = null;

  function srcOf(tile) {
    var v = tile.querySelector('video'), i = tile.querySelector('img');
    return v ? v.poster : i ? (i.currentSrc || i.src) : '';
  }
  function wait(ms) { return new Promise(function (done) { setTimeout(done, ms); }); }

  function clear() {
    if (running) running.cancelled = true;
    running = null;
    [].forEach.call(document.querySelectorAll('.go-layer'), function (n) { n.remove(); });
    document.documentElement.style.overflow = '';
  }
  window.addEventListener('pageshow', clear); // coming back with the Back button
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape') clear(); });

  grid.addEventListener('click', function (e) {
    var tile = e.target.closest('.tile');
    if (!tile || still.matches || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var first = srcOf(tile);
    if (!first) return;
    e.preventDefault();
    if (running) return;
    var run = running = { cancelled: false };
    var href = tile.href, path = tile.pathname;

    var from = tile.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight;
    // the largest size, centred, that fits the middle of the screen without changing the picture's shape
    function fit(ratio) {
      var w = Math.min(vw * (vw < 700 ? 0.88 : 0.6), vh * 0.66 * ratio), h = w / ratio;
      return { x: (vw - w) / 2, y: (vh - h) / 2, w: w, h: h };
    }
    function px(b) { return { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' }; }
    var to = fit(from.width / from.height);

    var back = document.createElement('div');
    back.className = 'go-layer';
    back.style.cssText = 'position:fixed;inset:0;z-index:100;background:var(--bg);transition:background-color .5s ease';
    document.body.appendChild(back);
    document.documentElement.style.overflow = 'hidden';
    back.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'ease' });

    // a copy of a tile's picture that flies from the grid to the middle
    function fly(src, rect, box, z, delay) {
      var pic = document.createElement('img');
      pic.className = 'go-layer';
      pic.alt = '';
      pic.src = src;
      pic.style.cssText = 'position:fixed;object-fit:cover;max-width:none;z-index:' + z;
      Object.assign(pic.style, px(box));
      document.body.appendChild(pic);
      pic.animate([px({ x: rect.left, y: rect.top, w: rect.width, h: rect.height }), px(box)],
        { duration: MOVE, delay: delay, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'backwards' });
    }
    // gather up the project's other pictures: each ends up hidden under the one that was clicked
    var n = 0;
    [].forEach.call(grid.querySelectorAll('.tile'), function (t) {
      if (t === tile || t.pathname !== path) return;
      var r = t.getBoundingClientRect(), src = srcOf(t);
      if (!src) return;
      if (r.bottom < 0 || r.top > vh) { new Image().src = src; return; }
      var s = Math.min(to.w / r.width, to.h / r.height), w = r.width * s, h = r.height * s;
      fly(src, r, { x: (vw - w) / 2, y: (vh - h) / 2, w: w, h: h }, 101, Math.min(n++, 6) * 30);
    });
    fly(first, from, to, 102, 0);

    // read the case study page first, so it is ready and so we know its opening colour
    var page = fetch(href).then(function (r) { return r.text(); }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      if (!doc.querySelector('link[href*="hero-glyphic"]')) return null;
      var tinted = doc.body.classList.contains('tint-on') && doc.body.style.getPropertyValue('--tint');
      return { tint: tinted || '' };
    }).catch(function () { return null; });

    Promise.all([wait(MOVE + 250), Promise.race([page, wait(2000)])]).then(function (r) {
      var info = r[1];
      if (run.cancelled) return;
      if (!info) { window.location.href = href; return; }
      if (info.tint) back.style.backgroundColor = info.tint;
      try {
        sessionStorage.setItem('dy-go', JSON.stringify({ path: path, src: first, x: to.x, y: to.y, w: to.w, h: to.h, t: Date.now() }));
      } catch (err) {}
      window.location.href = href;
    });
  });
})();
