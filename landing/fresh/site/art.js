(function () {
  'use strict';

  var reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');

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
    for (i = 0; i < 256; i++) { var a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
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

  function themeColors() {
    var cs = getComputedStyle(document.documentElement);
    function read(name, fallback) { return (cs.getPropertyValue(name) || '').trim() || fallback; }
    return { ink: read('--ink', '#111'), accent: read('--accent', '#1f4ed8'), paper: read('--paper', '#fff'), soft: read('--soft', '#666'), tag: read('--tag-ink', '#fff') };
  }

  function polyline(pts, o) {
    return { t: o.t, f: function (c, col) {
      var alpha = o.a == null ? 1 : o.a;
      c.globalAlpha = alpha;
      c.strokeStyle = col[o.c || 'ink'];
      c.lineWidth = o.w || 1;
      c.setLineDash(o.dash || []);
      c.beginPath();
      c.moveTo(pts[0], pts[1]);
      for (var i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
      if (o.close) c.closePath();
      if (o.fill) { c.globalAlpha = o.fillA || 0.1; c.fillStyle = col[o.fill]; c.fill(); c.globalAlpha = alpha; }
      c.stroke();
    } };
  }

  function segments(segs, o) {
    return { t: o.t, f: function (c, col) {
      c.globalAlpha = o.a; c.strokeStyle = col.ink; c.lineWidth = o.w; c.setLineDash([]);
      c.beginPath();
      for (var i = 0; i < segs.length; i += 4) { c.moveTo(segs[i], segs[i + 1]); c.lineTo(segs[i + 2], segs[i + 3]); }
      c.stroke();
    } };
  }

  function dot(x, y, rad, o) {
    return { t: o.t, f: function (c, col) {
      c.globalAlpha = o.a == null ? 1 : o.a;
      c.fillStyle = col[o.c || 'ink'];
      if (rad < 1.2) { c.fillRect(x - rad, y - rad, rad * 2, rad * 2); return; }
      c.beginPath(); c.arc(x, y, rad, 0, Math.PI * 2); c.fill();
    } };
  }

  function circle(x, y, rad, o) {
    return { t: o.t, f: function (c, col) {
      c.globalAlpha = o.a == null ? 1 : o.a;
      c.strokeStyle = col[o.c || 'ink']; c.lineWidth = o.w || 1; c.setLineDash([]);
      c.beginPath(); c.arc(x, y, rad, 0, Math.PI * 2); c.stroke();
    } };
  }

  function detectionBox(x, y, w, h, text, o) {
    return { t: o.t, f: function (c, col) {
      var fs = o.fs || 10;
      c.globalAlpha = 1; c.setLineDash([]);
      c.strokeStyle = col.accent; c.lineWidth = o.w || 1.25;
      c.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w), Math.round(h));
      if (!text) return;
      c.font = '500 ' + fs + 'px "IBM Plex Mono", ui-monospace, Menlo, monospace';
      var tw = c.measureText(text).width, lh = fs + 5;
      c.fillStyle = col.accent;
      c.fillRect(Math.round(x), Math.round(y) - lh + 1, tw + 7, lh);
      c.fillStyle = col.tag; c.textBaseline = 'middle';
      c.fillText(text, Math.round(x) + 3.5, Math.round(y) - lh / 2 + 1.5);
    } };
  }

  function label(x, y, s, o) {
    return { t: o.t, f: function (c, col) {
      c.globalAlpha = 1;
      c.font = (o.fs || 10) + 'px "IBM Plex Mono", ui-monospace, Menlo, monospace';
      c.fillStyle = col.soft; c.textBaseline = 'alphabetic';
      c.fillText(s, x, y);
    } };
  }

  function vertexHandle(x, y, t) {
    return { t: t, f: function (c, col) {
      c.globalAlpha = 1; c.fillStyle = col.paper; c.strokeStyle = col.accent; c.lineWidth = 1.2; c.setLineDash([]);
      c.fillRect(x - 3, y - 3, 6, 6); c.strokeRect(x - 3, y - 3, 6, 6);
    } };
  }

  function hatchedDisc(nd, t) {
    return { t: t, f: function (c, col) {
      c.globalAlpha = 1; c.setLineDash([]);
      c.fillStyle = col.paper; c.beginPath(); c.arc(nd.x, nd.y, nd.rad, 0, Math.PI * 2); c.fill();
      c.strokeStyle = col.ink; c.lineWidth = 0.9; c.globalAlpha = 0.8; c.stroke();
      if (!nd.hatch) return;
      c.save(); c.beginPath(); c.arc(nd.x, nd.y, nd.rad, 0, Math.PI * 2); c.clip();
      c.globalAlpha = 0.6; c.lineWidth = 0.6; c.beginPath();
      for (var k = -nd.rad * 2; k < nd.rad * 2; k += 2.2) { c.moveTo(nd.x + k - nd.rad, nd.y + nd.rad); c.lineTo(nd.x + k + nd.rad, nd.y - nd.rad); }
      c.stroke(); c.restore();
    } };
  }

  var pieces = {};

  pieces.field = function (W, H, r, noise) {
    var ops = [], rows = Math.max(4, Math.round(H / 46)), gap = H / rows;
    var lane = Math.floor((rows - 1) / 2);
    var robotX = W * (0.62 + r() * 0.16);
    var berries = [];
    function rowY(i, x) { return (i + 0.5) * gap + gap * 0.18 * noise(x * 0.0035, i * 1.7); }
    for (var i = 0; i < rows; i++) {
      for (var k = -2; k <= 2; k++) {
        var bed = [];
        for (var x = -10; x <= W + 10; x += 8) bed.push(x, rowY(i, x) + k * gap * 0.07 + 1.2 * noise(x * 0.03, i * 9 + k));
        ops.push(polyline(bed, { t: 0.02 * i + 0.01 * (k + 2), a: k === 0 ? 0.28 : 0.12, w: 0.7 }));
      }
      var bushX = -5;
      while (bushX < W + 5) {
        var bushW = 10 + r() * 26, density = 0.5 + 0.5 * (noise(bushX * 0.01, i * 3.1) + 0.7);
        var strokes = Math.round(6 + density * 14), scanT = 0.12 + 0.55 * (bushX / W);
        for (var s = 0; s < strokes; s++) {
          var sx = bushX + r() * bushW, sy = rowY(i, sx) + (r() - 0.5) * gap * 0.55;
          var leaf = [sx, sy], ang = r() * Math.PI * 2, len = 2 + r() * 5;
          for (var q = 0; q < 4; q++) { ang += (r() - 0.5) * 1.8; sx += Math.cos(ang) * len; sy += Math.sin(ang) * len * 0.7; leaf.push(sx, sy); }
          ops.push(polyline(leaf, { t: scanT, a: 0.16 + 0.22 * r(), w: 0.6 }));
        }
        var fruitCount = r() < 0.4 ? 1 + Math.floor(r() * 2) : 0;
        for (var b = 0; b < fruitCount; b++) {
          var bx = bushX + r() * bushW, by = rowY(i, bx) + (r() - 0.5) * gap * 0.4, br = 1 + r() * 1.3;
          berries.push({ x: bx, y: by, r: br, row: i });
          ops.push(dot(bx, by, br, { t: scanT + 0.02, a: 0.6 }));
        }
        bushX += bushW * (0.7 + r() * 0.6);
      }
    }
    function laneY(x) { return (lane + 1) * gap + gap * 0.08 * noise(x * 0.004, 77); }
    for (var tx = 0; tx < robotX - 14; tx += 7) ops.push(dot(tx, laneY(tx), 0.8, { t: 0.35 + 0.6 * (tx / robotX), c: 'accent', a: 0.9 }));
    var ry = laneY(robotX);
    ops.push(polyline([robotX - 9, ry - 7, robotX + 9, ry - 7, robotX + 9, ry + 7, robotX - 9, ry + 7], { t: 0.96, c: 'accent', w: 1.5, close: true, fill: 'accent', fillA: 0.18 }));
    ops.push(polyline([robotX + 9, ry, robotX + 17, ry], { t: 0.96, c: 'accent', w: 1.5 }));
    ops.push(polyline([robotX, ry - 7, robotX + 26, ry - gap * 0.75, robotX - 26, ry - gap * 0.75], { t: 0.97, c: 'accent', a: 0.55, w: 0.8, dash: [2, 3], close: true }));
    var trackId = 1;
    berries.sort(function (a, b) { return a.x - b.x; });
    berries.forEach(function (be) {
      var besideLane = be.row === lane || be.row === lane + 1;
      if (!besideLane || be.x > robotX - 20 || r() > 0.4) return;
      var size = 7 + be.r * 3;
      ops.push(detectionBox(be.x - size / 2, be.y - size / 2, size, size, r() < 0.18 ? 'id ' + trackId : '', { t: 0.36 + 0.6 * (be.x / robotX), w: 1 }));
      trackId++;
    });
    return ops;
  };

  pieces.tracks = function (W, H, r, noise) {
    var ops = [], countX = W * (0.6 + r() * 0.1), N = Math.min(160, Math.round(W * H / 2000)), trackId = 1, countedYs = [];
    for (var i = 0; i < N; i++) {
      var y = r() * H, x = -10 + r() * W * 0.5, end = Math.min(x + W * (0.25 + r() * 0.9), W + 10), pts = [], crossY = null;
      var drift = (r() - 0.5) * 0.6;
      for (var px = x; px < end; px += 4) {
        var py = y + 14 * fbm(noise, px * 0.008, i * 0.37) + drift * (px - x) * 0.1;
        pts.push(px, py);
        if (crossY == null && px >= countX) crossY = py;
      }
      if (pts.length < 4) continue;
      var t0 = 0.05 + 0.6 * (i / N);
      ops.push(polyline(pts, { t: t0, a: 0.25 + r() * 0.35, w: 0.7 }));
      ops.push(dot(pts[pts.length - 2], pts[pts.length - 1], 1.6, { t: t0 + 0.01, a: 0.8 }));
      var tooClose = crossY != null && countedYs.some(function (cy) { return Math.abs(cy - crossY) < 13; });
      if (crossY != null && !tooClose) {
        countedYs.push(crossY);
        var showId = trackId % 4 === 2 && crossY > 22;
        ops.push(detectionBox(countX - 4, crossY - 4, 8, 8, showId ? String(trackId) : '', { t: 0.7 + 0.28 * (i / N), w: 1, fs: 9 }));
        trackId++;
      }
    }
    ops.push(polyline([countX, 0, countX, H], { t: 0.68, c: 'accent', w: 1, dash: [4, 4] }));
    return ops;
  };

  function marchingSquareSegments(field, cols, cell, iso, y) {
    var segs = [];
    for (var x = 0; x < cols - 1; x++) {
      var a = field[y * cols + x], b = field[y * cols + x + 1], c = field[(y + 1) * cols + x + 1], d = field[(y + 1) * cols + x];
      var idx = (a > iso ? 8 : 0) | (b > iso ? 4 : 0) | (c > iso ? 2 : 0) | (d > iso ? 1 : 0);
      if (idx === 0 || idx === 15) continue;
      var X0 = x * cell, Y0 = y * cell;
      var top = [X0 + cell * (iso - a) / (b - a), Y0], right = [X0 + cell, Y0 + cell * (iso - b) / (c - b)];
      var bot = [X0 + cell * (iso - d) / (c - d), Y0 + cell], left = [X0, Y0 + cell * (iso - a) / (d - a)];
      var edges = { 1: [left, bot], 2: [bot, right], 3: [left, right], 4: [top, right], 5: [left, top, bot, right], 6: [top, bot], 7: [left, top],
        8: [left, top], 9: [top, bot], 10: [left, bot, top, right], 11: [top, right], 12: [left, right], 13: [bot, right], 14: [left, bot] }[idx];
      for (var m = 0; m < edges.length; m += 2) segs.push(edges[m][0], edges[m][1], edges[m + 1][0], edges[m + 1][1]);
    }
    return segs;
  }

  pieces.contours = function (W, H, r, noise) {
    var ops = [], cell = Math.max(5, Math.round(Math.min(W, H) / 40)), cols = Math.ceil(W / cell) + 1, rws = Math.ceil(H / cell) + 1;
    var field = new Float32Array(cols * rws), sc = 0.006 * (300 / Math.max(W, 300)) + 0.004;
    for (var y = 0; y < rws; y++) for (var x = 0; x < cols; x++) field[y * cols + x] = fbm(noise, x * cell * sc, y * cell * sc);
    var levels = 11;
    for (var L = 0; L < levels; L++) {
      var iso = -0.75 + 1.5 * (L + 0.5) / levels;
      for (y = 0; y < rws - 1; y++) {
        var segs = marchingSquareSegments(field, cols, cell, iso, y);
        if (segs.length) ops.push(segments(segs, { t: 0.04 + 0.6 * (y / rws), a: L % 3 === 0 ? 0.45 : 0.2, w: 0.7 }));
      }
    }
    var cx = W * (0.35 + r() * 0.3), cy = H * (0.4 + r() * 0.2), R = Math.min(W, H) * 0.2, V = 11, poly = [];
    for (var v = 0; v < V; v++) {
      var th = v / V * Math.PI * 2, rr = R * (1 + 0.45 * noise(Math.cos(th) * 1.3 + 5, Math.sin(th) * 1.3 + 5));
      poly.push(cx + Math.cos(th) * rr * 1.15, cy + Math.sin(th) * rr * 0.85);
    }
    ops.push(polyline(poly, { t: 0.8, c: 'accent', w: 1.4, close: true, fill: 'accent', fillA: 0.12 }));
    var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    for (v = 0; v < poly.length; v += 2) {
      ops.push(vertexHandle(poly[v], poly[v + 1], 0.82 + 0.1 * (v / poly.length)));
      minX = Math.min(minX, poly[v]); maxX = Math.max(maxX, poly[v]); minY = Math.min(minY, poly[v + 1]); maxY = Math.max(maxY, poly[v + 1]);
    }
    ops.push(detectionBox(minX - 6, minY - 6, maxX - minX + 12, maxY - minY + 12, 'ripe', { t: 0.95, w: 1 }));
    return ops;
  };

  pieces.graph = function (W, H, r) {
    var ops = [], C = W > 600 ? 7 : 5, R = H > 260 ? 5 : 4, mx = W * 0.08, my = H * 0.16;
    var dx = (W - 2 * mx) / (C - 1), dy = (H - 2 * my) / (R - 1), nodes = [];
    for (var i = 0; i < C; i++) for (var j = 0; j < R; j++) {
      nodes.push({ x: mx + i * dx + (r() - 0.5) * dx * 0.2, y: my + j * dy + (r() - 0.5) * dy * 0.25, c: i, hatch: r() < 0.45, rad: 5 + r() * 5 });
    }
    function node(col, row) { return nodes[col * R + row]; }
    function elbow(a, b, o) { var mid = (a.x + b.x) / 2; return polyline([a.x, a.y, mid, a.y, mid, b.y, b.x, b.y], o); }
    var bankLeft = mx + dx * (Math.floor(C / 2) - 0.5), pad = my * 0.45;
    ops.push(polyline([bankLeft, pad, W - mx * 0.45, pad, W - mx * 0.45, H - pad, bankLeft, H - pad], { t: 0.02, a: 0.55, w: 0.8, dash: [3, 4], close: true }));
    ops.push(label(bankLeft + 6, pad + 13, 'bank', { t: 0.03 }));
    ops.push(label(mx * 0.45, pad + 13, 'chat', { t: 0.03 }));
    for (i = 0; i < C - 1; i++) for (j = 0; j < R; j++) {
      var next = Math.max(0, Math.min(R - 1, j + Math.round((r() - 0.5) * 2.4)));
      ops.push(elbow(node(i, j), node(i + 1, next), { t: 0.1 + 0.5 * (i / C), a: 0.35, w: 0.8 }));
      if (r() < 0.35) ops.push(elbow(node(i, j), node(i + 1, Math.floor(r() * R)), { t: 0.12 + 0.5 * (i / C), a: 0.18, w: 0.7 }));
    }
    nodes.forEach(function (nd) { ops.push(hatchedDisc(nd, 0.05 + 0.6 * (nd.c / C))); });
    var row = Math.floor(r() * R), path = [];
    for (i = 0; i < C; i++) { path.push(node(i, row)); row = Math.max(0, Math.min(R - 1, row + (r() < 0.5 ? -1 : 1) * (r() < 0.6 ? 1 : 0))); }
    for (i = 0; i < C - 1; i++) ops.push(elbow(path[i], path[i + 1], { t: 0.7 + 0.25 * (i / C), c: 'accent', w: 1.6 }));
    var gate = path[Math.floor(C / 2)], last = path[C - 1];
    ops.push(detectionBox(gate.x - 9, gate.y - 9, 18, 18, 'click', { t: 0.9, w: 1.2 }));
    ops.push(detectionBox(last.x - 9, last.y - 9, 18, 18, '', { t: 0.97, w: 1.2 }));
    return ops;
  };

  pieces.points = function (W, H, r, noise) {
    var ops = [], N = Math.round(W * H / 7), cx = W / 2, cy = H * 0.55, rx = W * 0.42, ry = H * 0.42, pts = [];
    for (var i = 0; i < N; i++) {
      var x = r() * W, y = r() * H, ex = (x - cx) / rx, ey = (y - cy) / ry;
      var density = Math.max(0, 1 - ex * ex - ey * ey) * (0.55 + fbm(noise, x * 0.012, y * 0.012));
      if (r() < density * 0.8 || r() < 0.01) pts.push(x, y);
    }
    var bands = 24, buckets = [];
    for (i = 0; i < bands; i++) buckets.push([]);
    for (i = 0; i < pts.length; i += 2) buckets[Math.min(bands - 1, Math.floor(pts[i] / W * bands))].push(pts[i], pts[i + 1]);
    buckets.forEach(function (bucket, bi) {
      ops.push({ t: 0.05 + 0.7 * (bi / bands), f: function (c, col) {
        c.globalAlpha = 0.7; c.fillStyle = col.ink;
        for (var k = 0; k < bucket.length; k += 2) c.fillRect(bucket[k], bucket[k + 1], 1.2, 1.2);
      } });
    });
    var ground = [];
    for (var gx = 0; gx <= W; gx += 6) ground.push(gx, H * 0.95 + 2 * noise(gx * 0.02, 3));
    ops.push(polyline(ground, { t: 0.02, a: 0.4, w: 0.8 }));
    var found = 3 + Math.floor(r() * 3);
    for (i = 0; i < found; i++) {
      var bx = cx + (r() - 0.5) * rx * 1.2, by = cy + (r() - 0.5) * ry * 1.1, s = 10 + r() * 10;
      ops.push(circle(bx, by, s * 0.28, { t: 0.8, a: 0.9, w: 1 }));
      ops.push(detectionBox(bx - s / 2, by - s / 2, s, s, i === 0 ? '0.' + (70 + Math.floor(r() * 29)) : '', { t: 0.82 + 0.15 * (i / found), w: 1 }));
    }
    return ops;
  };

  pieces.rows = function (W, H, r, noise) {
    var ops = [], L = 7;
    for (var i = 0; i < L; i++) {
      var pts = [], y0 = H * (i + 0.5) / L;
      for (var x = 0; x <= W; x += 6) pts.push(x, y0 + H * 0.06 * noise(x * 0.006, i * 2.3));
      ops.push(polyline(pts, { t: 0.1 * i, a: i === 3 ? 0.45 : 0.2, w: 0.7 }));
    }
    ops.push(detectionBox(W * (0.2 + r() * 0.6), H * 0.25, H * 0.5, H * 0.5, '', { t: 0.9, w: 1 }));
    return ops;
  };

  function draw(item, animate) {
    var rect = item.cv.getBoundingClientRect(), W = Math.round(rect.width), H = Math.round(rect.height);
    if (!W || !H) return;
    item.w = W; item.h = H;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    item.cv.width = W * dpr; item.cv.height = H * dpr;
    var c = item.cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    c.lineCap = 'round'; c.lineJoin = 'round';
    var ops = pieces[item.name](W, H, rng(item.seed), makeNoise(item.seed));
    ops.sort(function (a, b) { return a.t - b.t; });
    var col = themeColors();
    cancelAnimationFrame(item.raf);
    item.drawn = true;
    item.animating = false;
    if (!animate || reduceMq.matches) { ops.forEach(function (o) { o.f(c, col); }); return; }
    item.animating = true;
    var duration = item.name === 'field' ? 2600 : 1800, start = performance.now(), done = 0;
    (function step(now) {
      var p = Math.min(1, (now - start) / duration), until = Math.ceil((1 - (1 - p) * (1 - p)) * ops.length);
      for (; done < until; done++) ops[done].f(c, col);
      if (p < 1) item.raf = requestAnimationFrame(step); else item.animating = false;
    })(start);
  }

  function init() {
    var items = [];
    document.querySelectorAll('canvas[data-art]').forEach(function (cv) {
      var name = cv.getAttribute('data-art');
      if (pieces[name]) items.push({ cv: cv, name: name, seed: parseInt(cv.getAttribute('data-seed') || '1', 10), drawn: false, raf: 0, w: 0, h: 0 });
    });
    function itemFor(el) { return items.filter(function (x) { return x.cv === el; })[0]; }

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          io.unobserve(e.target);
          var it = itemFor(e.target);
          if (it && !it.drawn) draw(it, true);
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

    function redrawStill() { items.forEach(function (it) { if (it.drawn && !it.animating) draw(it, false); }); }
    document.addEventListener('themechange', function () { items.forEach(function (it) { if (it.drawn) draw(it, false); }); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(redrawStill);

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
