/* Interactive videos (a case study image marked "interactive"): still until the visitor asks.
   Mouse: plays while the cursor is over it, and resets when it leaves. Touch: tap to play, tap again to stop.
   Keyboard: Enter or Space. Plays even with reduced motion on, because the visitor asked for it. */
(function () {
  function setup(box) {
    var v = box.querySelector('video');
    if (!v) return;
    v.muted = true;
    function start() {
      var p = v.play();
      if (p) p.catch(function () {});
      box.classList.add('is-playing');
      box.setAttribute('aria-pressed', 'true');
    }
    function stop() {
      v.pause();
      try { v.currentTime = 0; } catch (e) {}
      box.classList.remove('is-playing');
      box.setAttribute('aria-pressed', 'false');
    }
    function toggle() { if (box.classList.contains('is-playing')) stop(); else start(); }

    var lastType = 'mouse';
    box.addEventListener('pointerdown', function (e) { lastType = e.pointerType || 'mouse'; });
    box.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') start(); });
    box.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') stop(); });
    box.addEventListener('click', function (e) { if (lastType !== 'mouse') toggle(); });
    box.addEventListener('keydown', function (e) {
      lastType = 'key';
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
    });
    box.addEventListener('blur', function () { if (box.classList.contains('is-playing') && lastType === 'key') stop(); });

    // Stop when scrolled away, so it is still again when the visitor comes back
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (!en.isIntersecting && box.classList.contains('is-playing')) stop(); });
      }, { threshold: 0.15 }).observe(box);
    }
  }
  function start() { [].forEach.call(document.querySelectorAll('.ph.ix'), setup); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
