/* Page transition from the Explore grid: the picture you click moves to the middle, flicks quickly through the case
   study's pictures, then the case study opens and hero-intro.js brings in the headline. */
(function () {
  var grid = document.querySelector('.mosaic');
  if (!grid || !window.fetch || !document.body.animate) return;
  var still = window.matchMedia('(prefers-reduced-motion:reduce)');
  var FLICK = 100, MOVE = 550, running = null;

  function srcOf(tile) {
    var v = tile.querySelector('video'), i = tile.querySelector('img');
    return v ? v.poster : i ? (i.currentSrc || i.src) : '';
  }
  function load(src) { var i = new Image(); i.src = src; return i; }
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
    var ratio = from.width / from.height;
    var w = Math.min(vw * (vw < 700 ? 0.88 : 0.56), vh * 0.66 * ratio), h = w / ratio;
    var to = { x: (vw - w) / 2, y: (vh - h) / 2, w: w, h: h };

    var back = document.createElement('div'), pic = document.createElement('img');
    back.className = pic.className = 'go-layer';
    back.style.cssText = 'position:fixed;inset:0;z-index:100;background:var(--bg);transition:background-color .5s ease';
    pic.alt = '';
    pic.src = first;
    pic.style.cssText = 'position:fixed;z-index:101;object-fit:cover;max-width:none;left:' + to.x + 'px;top:' + to.y + 'px;width:' + w + 'px;height:' + h + 'px';
    document.body.appendChild(back);
    document.body.appendChild(pic);
    document.documentElement.style.overflow = 'hidden';
    back.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'ease' });
    pic.animate([
      { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px' },
      { left: to.x + 'px', top: to.y + 'px', width: w + 'px', height: h + 'px' }
    ], { duration: MOVE, easing: 'cubic-bezier(.7,0,.2,1)' });

    var others = [].filter.call(grid.querySelectorAll('.tile'), function (t) { return t !== tile && t.pathname === path; })
      .map(srcOf).filter(Boolean).map(load);

    // read the case study page for its opening picture (the last frame) and its opening colour
    var page = fetch(href).then(function (r) { return r.text(); }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      if (!doc.querySelector('link[href*="hero-glyphic"]')) return null;
      var m = doc.querySelector('.gal.bleed video, .gal.bleed img');
      var src = m && (m.getAttribute('poster') || m.getAttribute('src'));
      var tinted = doc.body.classList.contains('tint-on') && doc.body.style.getPropertyValue('--tint');
      return src ? { src: new URL(src, href).href, tint: tinted || '' } : null;
    }).catch(function () { return null; });

    Promise.all([wait(MOVE), Promise.race([page, wait(1500)])]).then(function (r) {
      var info = r[1], last = info ? load(info.src) : null, k = 0;
      if (run.cancelled) return;
      if (info && info.tint) back.style.backgroundColor = info.tint;
      (function flick() {
        if (run.cancelled) return;
        while (k < others.length && !(others[k].complete && others[k].naturalWidth)) k++; // skip any still loading
        if (k < others.length) {
          pic.src = others[k++].src;
          return setTimeout(flick, FLICK);
        }
        if (!info) { window.location.href = href; return; }
        (last.decode ? last.decode() : Promise.resolve()).catch(function () {}).then(function () {
          if (run.cancelled) return;
          pic.src = info.src;
          try {
            sessionStorage.setItem('dy-go', JSON.stringify({ path: path, src: info.src, x: to.x, y: to.y, w: w, h: h, t: Date.now() }));
          } catch (err) {}
          setTimeout(function () { window.location.href = href; }, 180);
        });
      })();
    });
  });
})();
