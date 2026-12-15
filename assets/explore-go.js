/* Page transition from the Explore grid: the picture you click moves to the middle, then all of that project's
   pictures are gathered into a pile there, in reverse order, so the opening picture lands on top. The case study then
   opens and hero-intro.js deals the pile out, opening picture first, down into the case study's own order. */
(function () {
  var grid = document.querySelector('.mosaic');
  if (!grid || !window.fetch || !document.body.animate) return;
  var still = window.matchMedia('(prefers-reduced-motion:reduce)');
  var MOVE = 600, GATHER = 450, running = null;

  function srcOf(tile) {
    var v = tile.querySelector('video'), i = tile.querySelector('img');
    return v ? v.poster : i ? (i.currentSrc || i.src) : '';
  }
  function name(src) { return decodeURI((src || '').split('?')[0].split('/').pop()); }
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
    function rectBox(r) { return { x: r.left, y: r.top, w: r.width, h: r.height }; }

    var back = document.createElement('div');
    back.className = 'go-layer';
    back.style.cssText = 'position:fixed;inset:0;z-index:100;background:var(--bg);transition:background-color .5s ease';
    document.body.appendChild(back);
    document.documentElement.style.overflow = 'hidden';
    back.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'ease' });

    function picture(src, z) {
      var pic = document.createElement('img');
      pic.className = 'go-layer';
      pic.alt = '';
      pic.src = src;
      pic.style.cssText = 'position:fixed;object-fit:cover;max-width:none;z-index:' + z;
      document.body.appendChild(pic);
      return pic;
    }

    // the clicked picture moves to the middle straight away
    var own = fit(from.width / from.height), mine = picture(first, 110);
    Object.assign(mine.style, px(own));
    var arrive = mine.animate([px(rectBox(from)), px(own)], { duration: MOVE, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'backwards' });

    // read the case study page: its pictures in order, and its opening colour
    var page = fetch(href).then(function (r) { return r.text(); }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      if (!doc.querySelector('link[href*="hero-glyphic"]')) return null;
      var list = [].map.call(doc.querySelectorAll('main .gal .ph'), function (c) {
        var m = c.querySelector('video, img');
        return m ? { src: new URL(m.getAttribute('poster') || m.getAttribute('src'), href).pathname,
                     ratio: (+m.getAttribute('width') || 3) / (+m.getAttribute('height') || 2) } : null;
      }).filter(Boolean);
      var tinted = doc.body.classList.contains('tint-on') && doc.body.style.getPropertyValue('--tint');
      return list.length ? { list: list, tint: tinted || '' } : null;
    }).catch(function () { return null; });

    Promise.all([wait(MOVE), Promise.race([page, wait(2500)])]).then(function (r) {
      var info = r[1];
      if (run.cancelled) return;
      if (!info) { window.location.href = href; return; }
      if (info.tint) back.style.backgroundColor = info.tint;

      // the pile sits in the opening picture's shape; every picture is fitted inside it
      var list = info.list, top = fit(list[0].ratio), tiles = {};
      [].forEach.call(grid.querySelectorAll('.tile'), function (t) { if (t.pathname === path) tiles[name(srcOf(t))] = t; });
      var fitted = function (w, h) { var s = Math.min(top.w / w, top.h / h); return { x: top.x + (top.w - w * s) / 2, y: top.y + (top.h - h * s) / 2, w: w * s, h: h * s }; };

      // the clicked picture settles into its own place in the pile
      var key = name(first), at = list.map(function (l) { return name(l.src); }).indexOf(key);
      var rank = function (i) { return 100 - i; }; // the opening picture is highest
      var seat = fitted(own.w, own.h);
      mine.style.zIndex = rank(at < 0 ? list.length : at);
      Object.assign(mine.style, px(seat));
      mine.animate([px(own), px(seat)], { duration: GATHER, easing: 'cubic-bezier(.7,0,.2,1)' });

      // gather the rest, last picture first, so the opening picture is the last to land
      var step = Math.min(60, 900 / list.length), n = 0;
      for (var i = list.length - 1; i >= 0; i--) {
        if (i === at) continue;
        var tl = tiles[name(list[i].src)], pic = picture(tl ? srcOf(tl) : list[i].src, rank(i));
        var box = fitted(list[i].ratio * 1000, 1000), start;
        if (tl) {
          var rr = tl.getBoundingClientRect();
          start = rr.bottom < 0 ? { x: rr.left, y: -rr.height, w: rr.width, h: rr.height }
                : rr.top > vh ? { x: rr.left, y: vh, w: rr.width, h: rr.height } : rectBox(rr);
        } else start = { x: box.x, y: vh, w: box.w, h: box.h };
        Object.assign(pic.style, px(box));
        pic.animate([px(start), px(box)], { duration: GATHER, delay: n++ * step, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'backwards' });
      }

      wait(n * step + GATHER + 200).then(function () {
        if (run.cancelled) return;
        try {
          sessionStorage.setItem('dy-go', JSON.stringify({ path: path, src: list[0].src, x: top.x, y: top.y, w: top.w, h: top.h, t: Date.now() }));
        } catch (err) {}
        window.location.href = href;
      });
    });
  });
})();
