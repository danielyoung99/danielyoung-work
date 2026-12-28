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

/* Case study and home grid videos: play while on screen. With reduced motion on, the still image stays.
   In Low Power Mode, Safari refuses to start any video by itself, even a silent one. It does still animate pictures, and it
   accepts an .mp4 as a picture, so a refused video gets its .mp4 laid over it as an <img>. The <video> stays underneath
   because the page transitions read its still. Other browsers can't show an .mp4 that way: there, the first tap or key
   press starts the videos. */
(function () {
  var refused = []; // videos waiting for a tap
  function asPicture(v) {
    if (v.stoodIn) return;
    v.stoodIn = true;
    var mp4 = v.querySelector('source[type="video/mp4"]');
    var src = v.getAttribute('data-low-power') || (mp4 && mp4.src); // a copy made to step through smoothly (see _build.py)
    if (!src) { refused.push(v); return; }
    var pic = new Image();
    pic.alt = ''; // the video underneath has the description
    pic.className = 'ld'; // case study pictures are hidden until they have this (see case.html)
    pic.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover';
    pic.onload = function () {
      if (!v.paused) return;
      v.parentNode.style.position = 'relative';
      v.parentNode.insertBefore(pic, v.nextSibling);
    };
    pic.onerror = function () { refused.push(v); };
    pic.src = src;
  }
  function play(v) {
    var playing = v.play();
    if (playing) playing.catch(function (err) { if (err.name === 'NotAllowedError') asPicture(v); });
  }
  function tapped() {
    refused.splice(0).forEach(function (v) {
      var playing = v.play(); // has to be called during the tap to be allowed
      if (playing) playing.catch(function () {});
      if (!v.onScreen) v.pause();
    });
  }
  document.addEventListener('click', tapped);
  document.addEventListener('keydown', tapped);
  function start() {
    if (!window.IntersectionObserver || window.matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        e.target.onScreen = e.isIntersecting;
        if (e.isIntersecting) play(e.target); else e.target.pause();
      });
    }, { threshold: 0.35 });
    [].forEach.call(document.querySelectorAll('.ph video, .tile video'), function (v) {
      v.muted = true;
      // The home grid moves tiles between columns on resize, which pauses a video: start it again
      v.addEventListener('pause', function () { if (v.onScreen) play(v); });
      seen.observe(v);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
