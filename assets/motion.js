/* Parallax: see motion.css. As a card travels up the screen, its picture lags slightly behind the frame. */
(function () {
  var still = window.matchMedia('(prefers-reduced-motion:reduce)');
  var TRAVEL = 2.5; // how far the picture slides each way, as a % of its own height (keep under 2.8, to match the 106% height in motion.css)
  function start() {
    var frames = [].slice.call(document.querySelectorAll('.work .ph, .lcard .cimg, .pimg:not(.tile)'));
    if (!frames.length) return;
    var queued = false;
    function draw() {
      queued = false;
      if (still.matches) return;
      var vh = window.innerHeight;
      frames.forEach(function (f) {
        var r = f.getBoundingClientRect();
        if (!r.height || r.bottom < -50 || r.top > vh + 50) return;
        // -1 as the frame enters at the bottom of the screen's travel, +1 as it leaves at the top
        var p = (vh / 2 - (r.top + r.height / 2)) / ((vh + r.height) / 2);
        p = Math.max(-1, Math.min(1, p));
        var img = f.querySelector('img');
        if (img) img.style.setProperty('--py', (p * TRAVEL).toFixed(3) + '%');
      });
    }
    function queue() {
      if (!queued) { queued = true; window.requestAnimationFrame(draw); }
    }
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    window.addEventListener('load', queue);
    draw();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

/* Case study and home grid videos: play while on screen. With reduced motion on, the still image stays. */
(function () {
  function play(v) {
    var playing = v.play();
    if (playing) playing.catch(function () {});
  }
  function start() {
    if (!window.IntersectionObserver || window.matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        e.target.onScreen = e.isIntersecting;
        if (e.isIntersecting) play(e.target); else e.target.pause();
      });
    }, { threshold: 0.35 });
    [].forEach.call(document.querySelectorAll('.ph:not(.ix) video, .tile video'), function (v) {
      v.muted = true;
      // The home grid moves tiles between columns on resize, which pauses a video: start it again
      v.addEventListener('pause', function () { if (v.onScreen) play(v); });
      seen.observe(v);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
