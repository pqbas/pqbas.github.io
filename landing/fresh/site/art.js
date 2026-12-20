(function () {
  'use strict';

  var reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var mobileMq = window.matchMedia('(max-width: 700px)');
  var TAU = Math.PI * 2;

  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function number(el, name, fallback) {
    var mobileValue = mobileMq.matches ? el.getAttribute('data-' + name + '-m') : null;
    var value = parseFloat(mobileValue != null ? mobileValue : el.getAttribute('data-' + name));
    return isNaN(value) ? fallback : value;
  }

  function lineStyle(el) {
    var cs = getComputedStyle(document.documentElement);
    var dark = document.documentElement.getAttribute('data-theme') !== 'paper';
    var onBand = el.getAttribute('data-ink') === 'band';
    var color = cs.getPropertyValue(onBand ? '--band-ink' : '--ink').trim() || '#111';
    return { color: color, alpha: onBand ? 1.25 : dark ? 1.4 : 1.15 };
  }

  function projectPoint(x, y, z, yaw, pitch) {
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    var X = x * cy - z * sy, Z = x * sy + z * cy;
    var Y = y * cp - Z * sp, D = y * sp + Z * cp;
    var f = 4 / (4 + D);
    return [X * f, Y * f, D];
  }

  function kleinFrame(c, W, H, t, ink, item) {
    var U = mobileMq.matches ? 140 : 240, V = mobileMq.matches ? 64 : 90, a = 2.2;
    var cx = W * number(item.cv, 'cx', 0.6), cy = H * number(item.cv, 'cy', 0.5), s = H * number(item.cv, 'r', 0.45);
    var yaw = (item.seed % 13) * 0.4 + t * 0.06, pitch = 0.9 + 0.18 * Math.sin(t * 0.11);
    c.strokeStyle = ink.color; c.lineWidth = 0.5;
    for (var i = 0; i < U; i++) {
      var u = i / U * TAU, depth = 0, cu = Math.cos(u), su = Math.sin(u), ch = Math.cos(u / 2), sh = Math.sin(u / 2);
      c.beginPath();
      for (var j = 0; j <= V; j++) {
        var v = j / V * TAU, sv = Math.sin(v), s2v = Math.sin(2 * v), ring = a + ch * sv - sh * s2v;
        var P = projectPoint(ring * cu / 3, (sh * sv + ch * s2v) / 3, ring * su / 3, yaw, pitch);
        var px = cx + P[0] * s, py = cy + P[1] * s;
        if (j === 0) c.moveTo(px, py); else c.lineTo(px, py);
        depth += P[2];
      }
      c.globalAlpha = Math.min(1, Math.max(0.05, Math.min(0.42, 0.2 - depth / V * 0.2)) * ink.alpha);
      c.stroke();
    }
  }

  function lensFrame(c, W, H, t, ink, item) {
    var r = rng(item.seed), masses = [];
    for (var m = 0; m < 3; m++) masses.push({ x: W * (0.3 + r() * 0.4), y: H * (0.3 + r() * 0.4), s: H * (0.12 + r() * 0.1), p: r() * TAU });
    var lines = Math.round(H / 3), step = 3;
    c.strokeStyle = ink.color; c.lineWidth = 0.5; c.globalAlpha = Math.min(1, 0.42 * ink.alpha);
    c.beginPath();
    for (var i = 0; i < lines; i++) {
      var y0 = (i + 0.5) * H / lines;
      for (var x = 0; x <= W; x += step) {
        var y = y0, px = x;
        for (var k = 0; k < masses.length; k++) {
          var ms = masses[k], mx = ms.x + Math.cos(t * 0.3 + ms.p) * 20, my = ms.y + Math.sin(t * 0.23 + ms.p * 1.3) * 10;
          var dx = px - mx, dy = y - my, s2 = ms.s * ms.s, push = s2 / (dx * dx + dy * dy + s2 * 0.35);
          y += dy * push * 0.9;
          px += dx * push * 0.15;
        }
        if (x === 0) c.moveTo(px, y); else c.lineTo(px, y);
      }
    }
    c.stroke();
  }

  var renderers = { klein: kleinFrame, lens: lensFrame };

  function start(item) {
    var rect = item.cv.getBoundingClientRect(), W = Math.round(rect.width), H = Math.round(rect.height);
    if (!W || !H) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    item.cv.width = W * dpr; item.cv.height = H * dpr;
    var c = item.cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.lineCap = 'round'; c.lineJoin = 'round';
    var ink = lineStyle(item.cv), render = renderers[item.name], begin = performance.now() - (item.elapsed || 0), last = 0;
    item.still = reduceMq.matches;
    cancelAnimationFrame(item.raf);
    item.running = true;
    function frame(now) {
      if (!item.still && now - last < 40) { item.raf = requestAnimationFrame(frame); return; }
      last = now;
      item.elapsed = now - begin;
      c.clearRect(0, 0, W, H);
      render(c, W, H, item.still ? 0 : item.elapsed / 1000, ink, item);
      if (!item.still && item.visible && !document.hidden) item.raf = requestAnimationFrame(frame);
      else item.running = false;
    }
    item.raf = requestAnimationFrame(frame);
  }

  function init() {
    var items = [];
    document.querySelectorAll('canvas[data-art]').forEach(function (cv) {
      var name = cv.getAttribute('data-art');
      if (renderers[name]) items.push({ cv: cv, name: name, seed: parseInt(cv.getAttribute('data-seed') || '1', 10), raf: 0 });
    });
    if (!items.length) return;
    function redrawAll() { items.forEach(function (it) { if (it.visible || it.still) start(it); }); }

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var it = items.filter(function (x) { return x.cv === e.target; })[0];
          if (!it) return;
          it.visible = e.isIntersecting;
          if (it.visible && !it.running) start(it);
        });
      });
      items.forEach(function (it) { io.observe(it.cv); });
    } else {
      items.forEach(function (it) { it.visible = true; start(it); });
    }

    var resizeTimer;
    window.addEventListener('resize', function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(redrawAll, 150); });
    document.addEventListener('themechange', redrawAll);
    document.addEventListener('visibilitychange', function () {
      items.forEach(function (it) { if (it.visible && !document.hidden && !it.running) start(it); });
    });
  }

  init();
})();
