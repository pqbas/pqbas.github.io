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

  /* Riemann zeta, shared by the landing map and the post landscapes.
     Euler–Maclaurin summation, accurate to ~1e-7 on the region drawn here. */
  var BERN = [1/6, -1/30, 1/42, -1/30, 5/66, -691/2730, 7/6, -3617/510];
  var FACT = [2, 24, 720, 40320, 3628800, 479001600, 87178291200, 20922789888000];
  function zeta(sig, t, out) {
    var N = Math.max(12, Math.ceil(Math.abs(t) / 4) + 8), re = 0, im = 0, n, l, m;
    for (n = 1; n < N; n++) { l = Math.log(n); m = Math.exp(-sig * l); re += m * Math.cos(t * l); im -= m * Math.sin(t * l); }
    l = Math.log(N); m = Math.exp(-sig * l);
    var cr = m * Math.cos(t * l), ci = -m * Math.sin(t * l), ar = N * cr, ai = N * ci, dr = sig - 1, dd = dr * dr + t * t;
    if (dd < 1e-12) dd = 1e-12;
    re += (ar * dr + ai * t) / dd + cr / 2; im += (ai * dr - ar * t) / dd + ci / 2;
    var pr = sig, pi = t, pw = 1 / N;
    for (var k = 0; k < 8; k++) {
      var c = BERN[k] / FACT[k] * pw;
      re += c * (pr * cr - pi * ci); im += c * (pr * ci + pi * cr);
      for (var j = 1; j <= 2; j++) { var a = sig + 2 * k + j, nr = pr * a - pi * t; pi = pr * t + pi * a; pr = nr; }
      pw /= N * N;
    }
    out[0] = re; out[1] = im; return out;
  }

  // log zeta as [log|zeta|, arg zeta]. For sigma < 0 the functional equation
  // zeta(s) = 2^s pi^(s-1) sin(pi s / 2) Gamma(1 - s) zeta(1 - s) keeps it accurate far to the left.
  function clog(re, im, out) { out[0] = 0.5 * Math.log(re * re + im * im); out[1] = Math.atan2(im, re); return out; }
  function lgammaC(x, y, out) { // complex log Gamma, recurrence up to Re z >= 10 then Stirling
    var sr = 0, si = 0, tmp = [0, 0];
    while (x < 10) { clog(x, y, tmp); sr += tmp[0]; si += tmp[1]; x += 1; }
    clog(x, y, tmp);
    var lr = tmp[0], li = tmp[1], d = x * x + y * y, ir = x / d, ii = -y / d; // 1/z
    var i2r = ir * ir - ii * ii, i2i = 2 * ir * ii, i3r = i2r * ir - i2i * ii, i3i = i2r * ii + i2i * ir;
    var i5r = i3r * i2r - i3i * i2i, i5i = i3r * i2i + i3i * i2r;
    var re = (x - 0.5) * lr - y * li - x + 0.5 * Math.log(TAU) + ir / 12 - i3r / 360 + i5r / 1260;
    var im = (x - 0.5) * li + y * lr - y + ii / 12 - i3i / 360 + i5i / 1260;
    out[0] = re - sr; out[1] = im - si; return out;
  }
  function zetaLog(sig, t, out) {
    var z = [0, 0];
    if (sig >= 0) { zeta(sig, t, z); return clog(z[0], z[1], out); }
    var a = [0, 0], g = [0, 0];
    zeta(1 - sig, -t, z); clog(z[0], z[1], a);
    lgammaC(1 - sig, -t, g);
    var x = Math.PI * sig / 2, y = Math.PI * t / 2, ay = Math.abs(y), lsr, lsi;
    if (ay > 20) { // log sin for large |y|: sin(x+iy) ~ (i/2) e^{-i(x+iy)} or -(i/2) e^{i(x+iy)}
      lsr = ay - Math.LN2; lsi = y > 0 ? Math.PI / 2 - x : x - Math.PI / 2;
    } else { var sr = Math.sin(x) * Math.cosh(y), si = Math.cos(x) * Math.sinh(y), q = [0, 0]; clog(sr, si, q); lsr = q[0]; lsi = q[1]; }
    out[0] = sig * Math.LN2 + (sig - 1) * Math.log(Math.PI) + lsr + g[0] + a[0];
    out[1] = t * Math.LN2 + t * Math.log(Math.PI) + lsi + g[1] + a[1];
    return out;
  }
  function hardyZ(t, tmp) { // Z(t) = e^{i theta(t)} zeta(1/2 + it) is real; its sign changes are the zeros
    zeta(0.5, t, tmp);
    var th = t / 2 * Math.log(t / TAU) - t / 2 - Math.PI / 8 + 1 / (48 * t) + 7 / (5760 * t * t * t);
    return tmp[0] * Math.cos(th) - tmp[1] * Math.sin(th);
  }
  function zerosIn(t0, t1, step) {
    var tmp = [0, 0], out = [], pt = null, pz = 0;
    for (var t = Math.max(10, t0); t <= t1; t += step) {
      var z = hardyZ(t, tmp);
      if (pt !== null && (z > 0) !== (pz > 0)) {
        var A = pt, B = t, fa = pz;
        for (var i = 0; i < 30; i++) { var mid = (A + B) / 2, fm = hardyZ(mid, tmp); if ((fm > 0) === (fa > 0)) { A = mid; fa = fm; } else B = mid; }
        out.push((A + B) / 2);
      }
      pt = t; pz = z;
    }
    return out;
  }

  /* Post pages: the |zeta(sigma + it)| landscape as a perspective wireframe. Height is soft clipped
     so the pole at s = 1 stays a spike, the critical line sigma = 1/2 is in the accent, and it dips
     to the floor at every nontrivial zero. data-t0 / data-t1 pick the stretch of the strip. */
  var LS0 = -1, LS1 = 3;
  function landGrid(item, ns, nt) {
    var t0 = number(item.cv, 't0', 10), t1 = number(item.cv, 't1', 40), h = new Float32Array(ns * nt), tmp = [0, 0];
    for (var i = 0; i < ns; i++) {
      var sig = LS0 + (LS1 - LS0) * i / (ns - 1);
      for (var j = 0; j < nt; j++) {
        zeta(sig, t0 + (t1 - t0) * j / (nt - 1), tmp);
        h[i * nt + j] = 3 * Math.tanh(Math.hypot(tmp[0], tmp[1]) / 3);
      }
    }
    return { ns: ns, nt: nt, h: h, t0: t0, t1: t1, zeros: zerosIn(t0, t1, 0.05) };
  }
  function landFrame(c, W, H, t, ink, item) {
    var mobile = mobileMq.matches, ns = mobile ? 25 : 41, nt = mobile ? 141 : 261;
    if (!item.grid || item.grid.ns !== ns) item.grid = landGrid(item, ns, nt);
    var G = item.grid, g = G.h, dark = document.documentElement.getAttribute('data-theme') !== 'paper';
    var accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#4f8dff';
    var yaw = 0.42 + 0.07 * Math.sin(t * 0.03), pitch = 0.62 + 0.03 * Math.sin(t * 0.021);
    var scale = mobile ? W * 0.62 : Math.min(W * 0.36, H * 1.15), cx = W * 0.5, cy = H * (mobile ? 0.42 : 0.38);
    var XS = 2.8, ZS = 1.15, HS = 0.17, FL = 0.3;
    function P(i, j) {
      var q = projectPoint(((j / (nt - 1)) - 0.5) * XS, FL - g[i * nt + j] * HS, ((i / (ns - 1)) - 0.5) * ZS, yaw, pitch);
      return [cx + q[0] * scale, cy + q[1] * scale];
    }
    var base = (dark ? 0.3 : 0.26) * (mobile ? 0.8 : 1), i, j, p;
    c.strokeStyle = ink.color; c.lineWidth = 0.5;
    for (i = 0; i < ns; i++) {
      c.beginPath();
      for (j = 0; j < nt; j++) { p = P(i, j); if (j) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }
      c.globalAlpha = base * (0.45 + 0.55 * i / (ns - 1)); c.stroke();
    }
    c.globalAlpha = base * 0.55; c.beginPath();
    for (j = 0; j < nt; j += 3) for (i = 0; i < ns; i++) { p = P(i, j); if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }
    c.stroke();
    var ic = Math.round((0.5 - LS0) / (LS1 - LS0) * (ns - 1));
    c.strokeStyle = accent; c.lineWidth = 0.9; c.globalAlpha = dark ? 0.6 : 0.5; c.beginPath();
    for (j = 0; j < nt; j++) { p = P(ic, j); if (j) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }
    c.stroke();
    c.fillStyle = accent; c.font = '10px "IBM Plex Mono", ui-monospace, monospace';
    for (var k = 0; k < G.zeros.length; k++) {
      var u = (G.zeros[k] - G.t0) / (G.t1 - G.t0);
      var q = projectPoint((u - 0.5) * XS, FL, ((0.5 - LS0) / (LS1 - LS0) - 0.5) * ZS, yaw, pitch), px = cx + q[0] * scale, py = cy + q[1] * scale;
      c.globalAlpha = dark ? 0.85 : 0.75; c.beginPath(); c.arc(px, py, 1.8, 0, TAU); c.fill();
      if (!mobile) { c.globalAlpha = dark ? 0.4 : 0.38; c.fillText(G.zeros[k].toFixed(3), px - 14, py + 15); }
    }
  }

  /* Landing: the critical strip seen from above. Level curves of log|zeta| and phase lines of
     arg zeta (where they meet, a zero), contoured with marching squares in lazily computed chunks
     of t. The view travels up the strip, t growing, as the page scrolls. */
  var Z_S0 = -15, Z_S1 = 4, Z_H = 0.05, Z_CH = 6, Z_COLS = Math.round((Z_S1 - Z_S0) / Z_H) + 1;
  var Z_PHASES = 8, Z_LMIN = -2.6, Z_LMAX = 3.2, Z_LSTEP = 0.4;
  // marching squares: edge pairs per case (corner bits 0 = 1, 1 = 2, 2 = 4, 3 = 8; edges 0 top, 1 right, 2 bottom, 3 left)
  var ZETA_MS = [[], [3, 0], [0, 1], [3, 1], [1, 2], [3, 0, 1, 2], [0, 2], [3, 2], [2, 3], [2, 0], [0, 1, 2, 3], [2, 1], [1, 3], [1, 0], [0, 3], []];

  function zetaChunk(ci) {
    var rows = Math.round(Z_CH / Z_H) + 1, t0 = ci * Z_CH, cols = Z_COLS, tmp = [0, 0], r, c, p;
    var L = new Float32Array(rows * cols), PH = new Float32Array(rows * cols);
    for (r = 0; r < rows; r++) {
      var t = t0 + r * Z_H;
      for (c = 0; c < cols; c++) {
        zetaLog(Z_S0 + c * Z_H, t, tmp);
        L[r * cols + c] = isFinite(tmp[0]) ? tmp[0] : -30;
        PH[r * cols + c] = tmp[1];
      }
    }
    var mod = [], ph = [], cs = [], sn = [];
    for (p = 0; p < Z_PHASES; p++) { cs.push(Math.cos(p * Math.PI / Z_PHASES)); sn.push(Math.sin(p * Math.PI / Z_PHASES)); }
    function seg(arr, v0, v1, v2, v3, lv, x, y) {
      var b = (v0 > lv ? 1 : 0) | (v1 > lv ? 2 : 0) | (v2 > lv ? 4 : 0) | (v3 > lv ? 8 : 0);
      if (b === 0 || b === 15) return;
      var T = ZETA_MS[b];
      for (var i = 0; i < T.length; i++) {
        var k = T[i], ex, ey;
        if (k === 0) { ex = x + (lv - v0) / (v1 - v0); ey = y; }
        else if (k === 1) { ex = x + 1; ey = y + (lv - v1) / (v2 - v1); }
        else if (k === 2) { ex = x + (lv - v3) / (v2 - v3); ey = y + 1; }
        else { ex = x; ey = y + (lv - v0) / (v3 - v0); }
        arr.push(Z_S0 + ex * Z_H, t0 + ey * Z_H);
      }
    }
    for (r = 0; r < rows - 1; r++) {
      for (c = 0; c < cols - 1; c++) {
        var i0 = r * cols + c, i1 = i0 + 1, i3 = i0 + cols, i2 = i3 + 1;
        var a0 = L[i0], a1 = L[i1], a2 = L[i2], a3 = L[i3];
        var lo = Math.max(Z_LMIN, Math.min(a0, a1, a2, a3)), hi = Math.min(Z_LMAX, Math.max(a0, a1, a2, a3));
        for (var n = Math.ceil(lo / Z_LSTEP); n * Z_LSTEP <= hi; n++) seg(mod, a0, a1, a2, a3, n * Z_LSTEP, c, r);
        var q0 = PH[i0], q1 = PH[i1], q2 = PH[i2], q3 = PH[i3];
        for (p = 0; p < Z_PHASES; p++) { // sin(arg - theta_p) = 0: the phase lines at theta_p and theta_p + pi
          var f0 = Math.sin(q0) * cs[p] - Math.cos(q0) * sn[p], f1 = Math.sin(q1) * cs[p] - Math.cos(q1) * sn[p];
          var f2 = Math.sin(q2) * cs[p] - Math.cos(q2) * sn[p], f3 = Math.sin(q3) * cs[p] - Math.cos(q3) * sn[p];
          seg(ph, f0, f1, f2, f3, 0, c, r);
        }
      }
    }
    return { mod: new Float32Array(mod), ph: new Float32Array(ph), zeros: zerosIn(t0, t0 + Z_CH - 1e-9, 0.05) };
  }

  function initZetaMap() {
    var cv = document.querySelector('canvas.zeta-bg');
    if (!cv) return;
    var chunks = {}, queue = [], busy = false, raf = 0, view = null;
    var idle = window.requestIdleCallback || function (fn) { return setTimeout(fn, 30); };
    function layout() {
      var W = window.innerWidth, H = window.innerHeight, mobile = mobileMq.matches;
      return { W: W, H: H, mobile: mobile, u: mobile ? W / 6.5 : Math.max(60, W / 16), cx: W * (mobile ? 0.96 : 1.02), k: mobile ? 0.5 : 0.6 };
    }
    function tTop(v) { return -1.2 + (window.scrollY || 0) * v.k / v.u; } // scroll-linked only, so it also runs with reduced motion
    function need(ci) { if (ci >= -1 && !chunks[ci] && queue.indexOf(ci) < 0) { queue.push(ci); pump(); } }
    function pump() {
      if (busy || !queue.length) return;
      busy = true;
      idle(function () { var ci = queue.shift(); chunks[ci] = zetaChunk(ci); busy = false; schedule(); pump(); }, { timeout: 120 });
    }
    function schedule() { if (!raf) raf = requestAnimationFrame(draw); }
    function draw() {
      raf = 0;
      var v = view || (view = layout()), dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (cv.width !== Math.round(v.W * dpr) || cv.height !== Math.round(v.H * dpr)) { cv.width = Math.round(v.W * dpr); cv.height = Math.round(v.H * dpr); }
      var c = cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, v.W, v.H); c.lineCap = 'round';
      var css = getComputedStyle(document.documentElement), dark = document.documentElement.getAttribute('data-theme') !== 'paper';
      var ink = css.getPropertyValue('--ink').trim() || '#888', accent = css.getPropertyValue('--accent').trim() || '#4f8dff';
      var top = tTop(v), u = v.u, ox = v.cx - 0.5 * u, fade = v.mobile ? 0.75 : 1;
      var c0 = Math.floor(top / Z_CH), c1 = Math.floor((top + v.H / u) / Z_CH), ci;
      for (ci = c0; ci <= c1 + 1; ci++) need(ci);
      c.lineWidth = 0.5; c.strokeStyle = ink;
      function layer(key, alpha) {
        c.globalAlpha = alpha * fade; c.beginPath();
        for (var ci = c0; ci <= c1; ci++) {
          var ch = chunks[ci]; if (!ch) continue;
          var a = ch[key];
          for (var i = 0; i < a.length; i += 4) { c.moveTo(ox + a[i] * u, (a[i + 1] - top) * u); c.lineTo(ox + a[i + 2] * u, (a[i + 3] - top) * u); }
        }
        c.stroke();
      }
      layer("ph", 0.21 * (dark ? 1.4 : 1.15));
      layer("mod", 0.05 * (dark ? 1.4 : 1.15));
      c.globalAlpha = (dark ? 0.25 : 0.22) * fade; c.strokeStyle = accent; c.setLineDash([2, 6]);
      c.beginPath(); c.moveTo(v.cx, 0); c.lineTo(v.cx, v.H); c.stroke(); c.setLineDash([]);
      c.globalAlpha = 1;
    }
    window.addEventListener('scroll', schedule, { passive: true });
    var rt;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { view = null; schedule(); }, 150); });
    document.addEventListener('themechange', schedule);
    schedule();
  }

  var renderers = { klein: kleinFrame, lens: lensFrame, zetaland: landFrame };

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
      if (!item.still && now - last < (item.interval || 40)) { item.raf = requestAnimationFrame(frame); return; }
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
      if (renderers[name]) items.push({ cv: cv, name: name, seed: parseInt(cv.getAttribute('data-seed') || '1', 10), interval: parseFloat(cv.getAttribute('data-interval')) || 40, raf: 0 });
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

  initZetaMap();
  init();
})();
