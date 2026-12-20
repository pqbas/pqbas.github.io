(function () {
  'use strict';

  var reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');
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

  function makeNoise(seed) {
    var r = rng(seed ^ 0x9e3779b9), perm = new Uint8Array(512), gx = new Float32Array(256), gy = new Float32Array(256);
    var p = [], i, j, t;
    for (i = 0; i < 256; i++) p[i] = i;
    for (i = 255; i > 0; i--) { j = (r() * (i + 1)) | 0; t = p[i]; p[i] = p[j]; p[j] = t; }
    for (i = 0; i < 512; i++) perm[i] = p[i & 255];
    for (i = 0; i < 256; i++) { var a = r() * TAU; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    function fade(v) { return v * v * v * (v * (v * 6 - 15) + 10); }
    function grad(ix, iy, dx, dy) { var h = perm[perm[ix] + iy]; return gx[h] * dx + gy[h] * dy; }
    return function (x, y) {
      var X = Math.floor(x), Y = Math.floor(y), xf = x - X, yf = y - Y;
      X &= 255; Y &= 255;
      var u = fade(xf), v = fade(yf);
      var g00 = grad(X, Y, xf, yf), g10 = grad(X + 1, Y, xf - 1, yf);
      var g01 = grad(X, Y + 1, xf, yf - 1), g11 = grad(X + 1, Y + 1, xf - 1, yf - 1);
      var top = g00 + u * (g10 - g00), bottom = g01 + u * (g11 - g01);
      return top + v * (bottom - top);
    };
  }

  function fbm(noise, x, y) { return noise(x, y) + 0.5 * noise(x * 2.03, y * 2.03) + 0.25 * noise(x * 4.1, y * 4.1); }
  function smoothstep(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function wrapAngle(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }

  function inkColor() {
    var value = getComputedStyle(document.documentElement).getPropertyValue('--ink');
    var dark = document.documentElement.getAttribute('data-theme') !== 'paper';
    return { color: (value || '').trim() || '#111', alpha: dark ? 0.72 : 1 };
  }

  function terrainShape(W, H, r, shape) {
    if (shape === 'band') {
      return { cx: W / 2, cy: H / 2, rx: W * 0.5, ry: H * 0.34, hole: -1, rim: 0, spread: 1 };
    }
    var rx = Math.min(W * (0.26 + r() * 0.08), H * 1.5);
    return {
      cx: W * (0.42 + r() * 0.16), cy: H * (0.46 + r() * 0.08),
      rx: rx, ry: Math.min(rx * (0.42 + r() * 0.16), H * 0.42),
      hole: 0.2 + r() * 0.1, rim: 0.4 + r() * 0.12, spread: 0.3 + r() * 0.15
    };
  }

  function makeDensity(W, H, noise, shape, g) {
    var mass = 4 / Math.max(W, H), riverScale = 4.5 / Math.max(W, H);
    return function (x, y) {
      var u = (x - g.cx) / g.rx, v = (y - g.cy) / g.ry, core;
      if (shape === 'band') {
        core = Math.exp(-v * v * 1.6) * smoothstep(1.05, 0.55, Math.abs(u));
      } else {
        var d = Math.sqrt(u * u + v * v) + 0.26 * fbm(noise, u * 1.3 + 4, v * 1.3 + 4);
        if (d < g.hole) return 0;
        var outer = Math.max(0, d - g.rim);
        core = smoothstep(g.hole, g.hole + 0.07, d) * Math.exp(-(outer * outer) / (g.spread * g.spread * 0.5));
      }
      var texture = Math.max(0, Math.min(1.6, 0.55 + 1.1 * fbm(noise, x * mass, y * mass)));
      var river = smoothstep(0.012, 0.05, Math.abs(noise(x * riverScale + 11, y * riverScale * 1.7 + 5))) * smoothstep(0.006, 0.03, Math.abs(noise(x * riverScale * 2.3 + 31, y * riverScale * 2.3 + 17)));
      return core * texture * river;
    };
  }

  function sampleStart(W, H, r, density) {
    for (var tries = 0; tries < 40; tries++) {
      var x = r() * W, y = r() * H, d = density(x, y);
      if (r() < d) return { x: x, y: y, d: d };
    }
    return null;
  }

  function walkTrail(start, steps, r, noise, density, flowScale, wisp) {
    var x = start.x, y = start.y, pts = [x, y];
    var ang = r() * TAU, turn = 0, curl = (wisp || r() < 0.35 ? 0.12 + r() * 0.18 : 0.03) * (r() < 0.5 ? -1 : 1), step = wisp ? 1.5 : 1;
    for (var s = 0; s < steps; s++) {
      var flow = noise(x * flowScale, y * flowScale) * TAU * 1.5;
      turn = turn * 0.9 + (r() - 0.5) * 0.4;
      ang += wrapAngle(flow - ang) * 0.06 + turn + curl;
      x += Math.cos(ang) * step;
      y += Math.sin(ang) * step * 0.8;
      var d = density(x, y);
      if (!wisp && (d < 0.03 || r() > 0.6 + d * 2)) break;
      if (wisp && d === 0 && r() < 0.3) break;
      pts.push(x, y);
    }
    return pts;
  }

  function trailOp(pts, alpha, t) {
    return { t: t, f: function (c, ink) {
      c.globalAlpha = alpha * ink.alpha;
      c.strokeStyle = ink.color;
      c.beginPath();
      c.moveTo(pts[0], pts[1]);
      for (var i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
      c.stroke();
    } };
  }

  function terrain(W, H, r, noise, shape) {
    var g = terrainShape(W, H, r, shape), density = makeDensity(W, H, noise, shape, g);
    var cap = W < 600 ? 2600 : 9000, count = Math.min(cap, Math.round(W * H / 22));
    var flowScale = 2.2 / Math.max(W, H), ops = [];
    for (var i = 0; i < count; i++) {
      var wisp = r() < 0.1, start;
      if (wisp) {
        var a = r() * TAU, rr = 0.8 + r() * 0.7;
        start = { x: g.cx + Math.cos(a) * g.rx * rr, y: g.cy + Math.sin(a) * g.ry * rr, d: 0 };
      } else {
        start = sampleStart(W, H, r, density);
      }
      if (!start) continue;
      var pts = walkTrail(start, Math.round((wisp ? 160 : 60) + r() * 160), r, noise, density, flowScale, wisp);
      if (pts.length < 6) continue;
      ops.push(trailOp(pts, wisp ? 0.06 + r() * 0.06 : 0.035 + 0.085 * Math.min(1, start.d), r()));
    }
    return ops;
  }

  function projectPoint(x, y, z, yaw, pitch) {
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    var X = x * cy - z * sy, Z = x * sy + z * cy;
    var Y = y * cp - Z * sp, D = y * sp + Z * cp;
    var f = 4 / (4 + D);
    return [X * f, Y * f, D];
  }

  function kleinFrame(c, W, H, t, ink, seed) {
    var mobile = W < 700, U = mobile ? 130 : 240, V = mobile ? 60 : 90, a = 2.2;
    var cx = W * (mobile ? 0.62 : 0.6), cy = H * 0.5, s = Math.min(H * 0.5, W * (mobile ? 0.62 : 0.34));
    var yaw = (seed % 13) * 0.4 + t * 0.06, pitch = 0.9 + 0.18 * Math.sin(t * 0.11);
    c.strokeStyle = ink.color; c.lineWidth = 0.45;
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
      c.globalAlpha = Math.max(0.03, Math.min(0.3, 0.15 - depth / V * 0.16)) * ink.alpha;
      c.stroke();
    }
  }

  function startAnimated(item, c, W, H) {
    var ink = inkColor(), start = performance.now() - (item.elapsed || 0), last = 0;
    ink.alpha *= 0.85;
    function frame(now) {
      if (!item.still && now - last < 40) { item.raf = requestAnimationFrame(frame); return; }
      last = now;
      item.elapsed = now - start;
      c.clearRect(0, 0, W, H);
      kleinFrame(c, W, H, item.still ? 0 : item.elapsed / 1000, ink, item.seed);
      if (!item.still && item.visible && !document.hidden) item.raf = requestAnimationFrame(frame);
      else item.running = false;
    }
    cancelAnimationFrame(item.raf);
    item.still = reduceMq.matches;
    item.running = true;
    item.raf = requestAnimationFrame(frame);
  }

  function draw(item, animate) {
    var rect = item.cv.getBoundingClientRect(), W = Math.round(rect.width), H = Math.round(rect.height);
    if (!W || !H) return;
    item.w = W; item.h = H;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    item.cv.width = W * dpr; item.cv.height = H * dpr;
    var c = item.cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 0.55;
    if (item.shape === 'klein') { item.drawn = true; startAnimated(item, c, W, H); return; }
    var ops = terrain(W, H, rng(item.seed), makeNoise(item.seed), item.shape);
    ops.sort(function (a, b) { return a.t - b.t; });
    var ink = inkColor();
    cancelAnimationFrame(item.raf);
    item.drawn = true;
    if (!animate || reduceMq.matches) { ops.forEach(function (o) { o.f(c, ink); }); return; }
    var duration = 2400, start = performance.now(), done = 0;
    (function step(now) {
      var p = Math.min(1, (now - start) / duration), until = Math.ceil((1 - (1 - p) * (1 - p)) * ops.length);
      for (; done < until; done++) ops[done].f(c, ink);
      if (p < 1) item.raf = requestAnimationFrame(step);
    })(start);
  }

  function init() {
    var items = [];
    document.querySelectorAll('canvas[data-art]').forEach(function (cv) {
      items.push({ cv: cv, shape: cv.getAttribute('data-art'), seed: parseInt(cv.getAttribute('data-seed') || '1', 10), drawn: false, raf: 0, w: 0, h: 0 });
    });
    function itemFor(el) { return items.filter(function (x) { return x.cv === el; })[0]; }

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var it = itemFor(e.target);
          if (!it) return;
          if (it.shape === 'klein') {
            it.visible = e.isIntersecting;
            if (it.visible && !it.running) draw(it, true);
            return;
          }
          if (!e.isIntersecting) return;
          io.unobserve(e.target);
          if (!it.drawn) draw(it, true);
        });
      }, { rootMargin: '0px 0px -5% 0px' });
      items.forEach(function (it) { io.observe(it.cv); });
    } else {
      items.forEach(function (it) { draw(it, false); });
    }

    var resizeTimer;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        items.forEach(function (it) {
          if (!it.drawn) return;
          var rc = it.cv.getBoundingClientRect();
          if (Math.round(rc.width) !== it.w || Math.round(rc.height) !== it.h) draw(it, false);
        });
      }, 150);
    });

    document.addEventListener('visibilitychange', function () {
      items.forEach(function (it) { if (it.shape === 'klein' && it.visible && !document.hidden && !it.running) draw(it, true); });
    });
    document.addEventListener('themechange', function () { items.forEach(function (it) { if (it.drawn) draw(it, false); }); });

    document.querySelectorAll('[data-reseed]').forEach(function (btn) {
      var it = items.filter(function (x) { return x.cv.id === btn.getAttribute('data-reseed'); })[0];
      if (!it) return;
      var out = document.querySelector('[data-seed-out="' + it.cv.id + '"]');
      btn.addEventListener('click', function () {
        it.seed = Math.floor(Math.random() * 9000) + 1000;
        if (out) out.textContent = it.seed;
        draw(it, true);
      });
    });
  }

  init();
})();
