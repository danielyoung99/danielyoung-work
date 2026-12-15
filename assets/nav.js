/* Mobile menu: see nav.css. Builds a Menu button and a full-screen overlay from the header links. */
(function () {
  var MARK = "<svg viewBox=\"14 -795 3745 815\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M311 -222V-377L150 -615Q121 -658 89 -698Q57 -738 20 -775H170Q184 -742 209.5 -701Q235 -660 281 -591L364 -472L443 -590Q474 -637 494 -669.5Q514 -702 527 -727Q540 -752 550 -775H705Q668 -737 636.5 -697Q605 -657 575 -615L411 -373V-222Q411 -166 413.5 -110Q416 -54 429 0H293Q306 -54 308.5 -110Q311 -166 311 -222Z\"/><path d=\"M1083 14Q997 14 925 -16.5Q853 -47 800.5 -102Q748 -157 719 -230Q690 -303 690 -388Q690 -473 719 -546Q748 -619 800.5 -673.5Q853 -728 925 -758.5Q997 -789 1083 -789Q1169 -789 1241 -759Q1313 -729 1366 -674.5Q1419 -620 1448 -547Q1477 -474 1477 -388Q1477 -303 1448 -230Q1419 -157 1366 -102Q1313 -47 1241 -16.5Q1169 14 1083 14ZM1082 -66Q1147 -66 1200 -92Q1253 -118 1291 -162.5Q1329 -207 1349 -265.5Q1369 -324 1369 -388Q1369 -453 1349 -511Q1329 -569 1291 -613.5Q1253 -658 1200 -683.5Q1147 -709 1082 -709Q1017 -709 964.5 -683.5Q912 -658 875 -613Q838 -568 818 -510.5Q798 -453 798 -388Q798 -324 818 -265.5Q838 -207 875 -162.5Q912 -118 964.5 -92Q1017 -66 1082 -66Z\"/><path d=\"M1683 -775Q1670 -721 1667.5 -665Q1665 -609 1665 -553V-343Q1665 -265 1679 -202.5Q1693 -140 1734 -103.5Q1775 -67 1854 -67Q1934 -67 1974.5 -103.5Q2015 -140 2029 -202.5Q2043 -265 2043 -343V-553Q2043 -609 2040.5 -665Q2038 -721 2025 -775H2161Q2148 -721 2145.5 -665Q2143 -609 2143 -553V-343Q2143 -232 2113.5 -152Q2084 -72 2020 -29Q1956 14 1854 14Q1752 14 1688.5 -29Q1625 -72 1595 -152Q1565 -232 1565 -343V-553Q1565 -609 1562.5 -665Q1560 -721 1547 -775Z\"/><path d=\"M2427 -775 2843 -130V-554Q2843 -610 2840.5 -666Q2838 -722 2825 -776H2956Q2943 -722 2940.5 -666Q2938 -610 2938 -554V-223Q2938 -167 2940.5 -110.5Q2943 -54 2956 0H2812L2399 -640V-222Q2399 -166 2401.5 -110Q2404 -54 2417 0H2286Q2299 -54 2301.5 -110Q2304 -166 2304 -222V-553Q2304 -609 2301.5 -665Q2299 -721 2286 -775Z\"/><path d=\"M3753 -70Q3684 -25 3613 -5.5Q3542 14 3464 14Q3375 14 3301 -16.5Q3227 -47 3173.5 -102Q3120 -157 3090.5 -230Q3061 -303 3061 -388Q3061 -473 3089.5 -546Q3118 -619 3170.5 -673.5Q3223 -728 3294.5 -758.5Q3366 -789 3453 -789Q3552 -789 3614 -770Q3676 -751 3725 -713L3741 -568H3738Q3698 -629 3630.5 -669Q3563 -709 3453 -709Q3367 -709 3303 -665Q3239 -621 3204 -548.5Q3169 -476 3169 -388Q3169 -322 3191 -264Q3213 -206 3254 -161.5Q3295 -117 3351 -91.5Q3407 -66 3475 -66Q3528 -66 3575 -79Q3622 -92 3653 -112V-331Q3608 -330 3564 -327Q3520 -324 3476 -313V-412H3753Z\"/></svg>";
  var root = document.documentElement;
  root.classList.add('nav-js');
  document.addEventListener('DOMContentLoaded', function () {
    var top = document.querySelector('.top');
    var nav = top && top.querySelector('nav');
    if (!nav) return;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'menu-btn';
    btn.textContent = 'Menu';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'site-menu');
    top.appendChild(btn);

    var home = top.querySelector('a');
    var links = [].slice.call(nav.querySelectorAll('a')).map(function (a) {
      return '<li><a href="' + a.getAttribute('href') + '"' + (a.hasAttribute('aria-current') ? ' aria-current="page"' : '') + '>' + a.textContent + '</a></li>';
    }).join('');
    var more = [].slice.call(document.querySelectorAll('.foot a')).filter(function (a) {
      return a.textContent.trim() !== 'All work';
    }).map(function (a) {
      var ext = /^https?:/.test(a.getAttribute('href'));
      return '<a href="' + a.getAttribute('href') + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + a.textContent + '</a>';
    }).join('');

    var menu = document.createElement('div');
    menu.className = 'menu';
    menu.id = 'site-menu';
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-modal', 'true');
    menu.setAttribute('aria-label', 'Menu');
    menu.innerHTML =
      '<div class="menu-bar"><a class="menu-mk" href="' + home.getAttribute('href') + '" aria-label="Daniel Young, home">' + MARK + '</a>' +
      '<button type="button" class="menu-close">Close</button></div>' +
      '<ul class="menu-links">' + links + '</ul>' +
      '<div class="menu-more">' + more + '</div>';
    document.body.appendChild(menu);

    var close = menu.querySelector('.menu-close');
    var mq = window.matchMedia('(max-width:760px)');
    function open() {
      menu.setAttribute('data-open', '');
      root.classList.add('menu-open');
      btn.setAttribute('aria-expanded', 'true');
      close.focus();
    }
    function shut(refocus) {
      if (!menu.hasAttribute('data-open')) return;
      menu.removeAttribute('data-open');
      root.classList.remove('menu-open');
      btn.setAttribute('aria-expanded', 'false');
      if (refocus) btn.focus();
    }
    btn.addEventListener('click', open);
    close.addEventListener('click', function () { shut(true); });
    menu.addEventListener('click', function (e) {
      if (e.target.closest('a')) shut(false);
    });
    document.addEventListener('keydown', function (e) {
      if (!menu.hasAttribute('data-open')) return;
      if (e.key === 'Escape') { shut(true); return; }
      if (e.key === 'Tab') { // keep focus inside the menu
        var f = [].slice.call(menu.querySelectorAll('a,button'));
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    (mq.addEventListener ? mq.addEventListener.bind(mq, 'change') : mq.addListener.bind(mq))(function () { if (!mq.matches) shut(false); });
  });
})();

/* Case study header: show "Client + line" while scrolling down, YOUNG again as soon as you scroll up. */
(function () {
  function init() {
    var line = document.querySelector('.mk-bar > .mk-line');
    if (!line) return;
    var root = document.documentElement, on = false, anchor = Math.max(0, window.pageYOffset), ticking = false, lastW = window.innerWidth;
    function limit() { return Math.min(320, window.innerHeight * 0.4); }
    function set(v) { if (v !== on) { on = v; root.classList.toggle('mk-title', v); } }
    // when the full sentence won't fit (phones), show just the study name
    function fit() {
      line.classList.remove('short');
      if (line.scrollWidth > line.clientWidth + 1) line.classList.add('short');
    }
    fit();
    // phones fire resize as the address bar slides: only re-measure when the width changes
    window.addEventListener('resize', function () { if (window.innerWidth !== lastW) { lastW = window.innerWidth; fit(); } });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    function update() {
      ticking = false;
      var y = Math.max(0, window.pageYOffset);
      if (y < limit()) { set(false); anchor = y; return; }
      // follow the furthest point reached in the current direction, flip after a small reversal
      if (on) {
        if (y > anchor) anchor = y;
        else if (anchor - y > 8) { set(false); anchor = y; }
      } else {
        if (y < anchor) anchor = y;
        else if (y - anchor > 8) { set(true); anchor = y; }
      }
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

/* Page transition to About: the photo appears in the middle of the screen, then the About page opens on it and glides it
   up into the opening (hero-intro.js). Everything that moves is a fixed picture animated with transform and opacity only. */
(function () {
  var SRC = '/assets/img/about/hero-1280.webp', RATIO = 2000 / 1336, running = false;
  var still = window.matchMedia('(prefers-reduced-motion:reduce)');
  function wait(ms) { return new Promise(function (done) { setTimeout(done, ms); }); }
  function stop(e) { e.preventDefault(); }
  function stopKeys(e) { if ([' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'].indexOf(e.key) >= 0) e.preventDefault(); }
  function clear() {
    running = false;
    [].forEach.call(document.querySelectorAll('.go-about'), function (n) { n.remove(); });
    window.removeEventListener('wheel', stop);
    window.removeEventListener('touchmove', stop);
    window.removeEventListener('keydown', stopKeys);
  }
  window.addEventListener('pageshow', clear); // coming back with the Back button
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a');
    if (!a || running || still.matches || !document.body || !document.body.animate) return;
    if (a.origin !== location.origin || a.pathname !== '/about/' || location.pathname === '/about/') return;
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank') return;
    e.preventDefault();
    running = true;
    var vw = document.documentElement.clientWidth, vh = window.innerHeight;
    var bw = Math.min(vw * (vw < 700 ? 0.88 : 0.6), vh * 0.66 * RATIO), bh = bw / RATIO;
    var box = { x: (vw - bw) / 2, y: (vh - bh) / 2, w: bw, h: bh };
    var bg = getComputedStyle(document.body).backgroundColor;
    var back = document.createElement('div');
    back.className = 'go-about';
    back.style.cssText = 'position:fixed;inset:0;z-index:1000;background:' + (bg && bg !== 'rgba(0, 0, 0, 0)' ? bg : 'var(--bg)');
    document.body.appendChild(back);
    back.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'ease' });
    window.addEventListener('wheel', stop, { passive: false });
    window.addEventListener('touchmove', stop, { passive: false });
    window.addEventListener('keydown', stopKeys);
    var pic = new Image();
    pic.className = 'go-about';
    pic.alt = '';
    pic.decoding = 'sync';
    pic.src = SRC;
    pic.style.cssText = 'position:fixed;z-index:1001;object-fit:cover;pointer-events:none;will-change:transform,opacity;left:' + box.x + 'px;top:' + box.y + 'px;width:' + box.w + 'px;height:' + box.h + 'px';
    // the photo is only shown once it has decoded, so it never appears half drawn
    Promise.race([pic.decode ? pic.decode().catch(function () {}) : Promise.resolve(), wait(700)]).then(function () {
      document.body.appendChild(pic);
      pic.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 550, delay: 150, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
      try {
        sessionStorage.setItem('dy-go', JSON.stringify({ path: '/about/', kind: 'about', src: SRC, x: box.x, y: box.y, w: box.w, h: box.h, t: Date.now() }));
      } catch (err) {}
      wait(850).then(function () { window.location.href = a.href; });
    });
  });
})();
