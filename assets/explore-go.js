/* Page transition from the Explore grid. The picture you click moves to the middle; a pile of that project's opening
   pictures is built under it, the opening picture at the bottom. The case study then opens on the same pile and
   hero-intro.js deals it out, top picture first, down into the case study's own order.
   Everything that moves is a fixed picture animated with transform only, and nothing starts until the pictures have
   decoded, so there is nothing to repaint or load mid-move (this matters most on Safari). */
(function () {
  var grid = document.querySelector('.mosaic');
  if (!grid || !window.fetch || !document.body.animate) return;
  var still = window.matchMedia('(prefers-reduced-motion:reduce)');
  var MOVE = 600, GATHER = 450, PILE = 8, running = null;

  function srcOf(tile) {
    var v = tile.querySelector('video'), i = tile.querySelector('img');
    return v ? v.poster : i ? (i.currentSrc || i.src) : '';
  }
  function name(src) { return decodeURI((src || '').split('?')[0].split('/').pop()); }
  function wait(ms) { return new Promise(function (done) { setTimeout(done, ms); }); }
  function ready(img) { return img.decode ? img.decode().catch(function () {}) : Promise.resolve(); }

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
    var href = tile.href, path = tile.pathname, key = name(first);

    var from = tile.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight;
    // the largest size, centred, that fits the middle of the screen without changing the picture's shape
    var ratio = from.width / from.height;
    var bw = Math.min(vw * (vw < 700 ? 0.88 : 0.6), vh * 0.66 * ratio), bh = bw / ratio;
    var own = { x: (vw - bw) / 2, y: (vh - bh) / 2, w: bw, h: bh };

    // a picture laid out at `box`, which can be flown in from `rect` by transform alone
    function layer(src, box, z) {
      var pic = document.createElement('img');
      pic.className = 'go-layer';
      pic.alt = '';
      pic.src = src;
      pic.style.cssText = 'position:fixed;object-fit:cover;max-width:none;pointer-events:none;will-change:transform;z-index:' + z +
        ';left:' + box.x + 'px;top:' + box.y + 'px;width:' + box.w + 'px;height:' + box.h + 'px';
      document.body.appendChild(pic);
      return pic;
    }
    function from_(rect, box) {
      return 'translate(' + (rect.left + rect.width / 2 - box.x - box.w / 2) + 'px,' + (rect.top + rect.height / 2 - box.y - box.h / 2) + 'px) scale(' +
        (rect.width / box.w) + ',' + (rect.height / box.h) + ')';
    }
    function fly(pic, rect, box, opts) {
      return pic.animate([{ transform: from_(rect, box) }, { transform: 'none' }], Object.assign({ easing: 'cubic-bezier(.7,0,.2,1)', fill: 'backwards' }, opts));
    }

    var back = document.createElement('div');
    back.className = 'go-layer';
    back.style.cssText = 'position:fixed;inset:0;z-index:100;background:var(--bg);transition:background-color .5s ease';
    document.body.appendChild(back);
    document.documentElement.style.overflow = 'hidden';
    back.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'ease' });

    // the clicked picture moves to the middle straight away, and stays on top of the pile
    var mine = layer(first, own, 120);
    ready(mine);
    fly(mine, from, own, { duration: MOVE });

    // read the case study page: its pictures in order, and its opening colour
    var page = fetch(href).then(function (r) { return r.text(); }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      if (!doc.querySelector('link[href*="hero-glyphic"]')) return null;
      var list = [].map.call(doc.querySelectorAll('main .gal .ph'), function (c) {
        var m = c.querySelector('video, img');
        return m ? name(m.getAttribute('poster') || m.getAttribute('src')) : '';
      }).filter(Boolean);
      var tinted = doc.body.classList.contains('tint-on') && doc.body.style.getPropertyValue('--tint');
      return list.length ? { list: list, tint: tinted || '' } : null;
    }).catch(function () { return null; });

    Promise.all([wait(MOVE), Promise.race([page, wait(2500)])]).then(function (r) {
      var info = r[1];
      if (run.cancelled) return;
      if (!info) { window.location.href = href; return; }
      if (info.tint) back.style.backgroundColor = info.tint;

      // the pile: the clicked picture on top, then the opening pictures from the last back to the first
      var tiles = {};
      [].forEach.call(grid.querySelectorAll('.tile'), function (t) { if (t.pathname === path) tiles[name(srcOf(t))] = t; });
      var set = info.list.slice(0, PILE);
      var others = set.filter(function (n) { return n !== key && tiles[n]; });
      var loaded = others.map(function (n) {
        var im = new Image();
        im.src = srcOf(tiles[n]);
        return ready(im);
      });
      Promise.race([Promise.all(loaded), wait(700)]).then(function () {
        if (run.cancelled) return;
        // built bottom first: the opening picture goes down first, so it ends at the bottom of the pile
        var step = 55, k = 0;
        others.forEach(function (n) {
          var t = tiles[n], rect = t.getBoundingClientRect();
          var s = Math.min(own.w / rect.width, own.h / rect.height), w = rect.width * s, h = rect.height * s;
          var box = { x: own.x + (own.w - w) / 2, y: own.y + (own.h - h) / 2, w: w, h: h };
          if (rect.bottom < 0 || rect.top > vh) rect = { left: rect.left, top: rect.top < 0 ? -rect.height : vh, width: rect.width, height: rect.height };
          var pic = layer(srcOf(t), box, 101 + set.indexOf(n));
          fly(pic, rect, box, { duration: GATHER, delay: k++ * step });
        });
        try {
          sessionStorage.setItem('dy-go', JSON.stringify({ path: path, src: first, x: own.x, y: own.y, w: own.w, h: own.h, t: Date.now() }));
        } catch (err) {}
        wait(k * step + GATHER + 150).then(function () { if (!run.cancelled) window.location.href = href; });
      });
    });
  });
})();
