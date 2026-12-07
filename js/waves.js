// Planet wave map: every orbit drawn as a wave around the Sun's path through the Milky Way.
// Positions come from the same N-body engine as the simulator (physics.js + JPL data).
(function () {
  'use strict';
  var P = Physics, DATA = SOLAR_DATA, AU = P.AU_KM, MI = P.MILE_KM, GAL = P.GAL;
  var $ = function (id) { return document.getElementById(id); };
  var INK = '#e4e9f2', INK2 = '#b4bdcc', MUTED = '#8a96aa', GRID = '#1b2331', SUN = '#ffd866', SURFACE = '#0a0e17';

  // Colours: validated categorical set for a dark surface (fixed per planet, never re-assigned).
  var PL = [
    { slot: 1, name: 'Mercury', color: '#9085e9', on: true },
    { slot: 2, name: 'Venus', color: '#e66767', on: true },
    { slot: 3, name: 'Earth', color: '#3987e5', on: true },
    { slot: 5, name: 'Mars', color: '#d95926', on: true },
    { slot: 6, name: 'Jupiter', color: '#199e70', on: true },
    { slot: 7, name: 'Saturn', color: '#c98500', on: true },
    { slot: 8, name: 'Uranus', color: '#d55181', on: true },
    { slot: 9, name: 'Neptune', color: '#0ca30c', on: true },
    { slot: 10, name: 'Pluto', color: '#898781', on: false, dash: [6, 4] }
  ];

  // Wave axes: vh = direction the Sun travels; e1 = sideways, inside the plane of the planets' orbits.
  var vh = GAL.dirMotion, e1 = (function () { var x = -vh[1], y = vh[0], l = Math.hypot(x, y); return [x / l, y / l, 0]; })();

  var D = null, jobId = 0, uA = 0, uB = 1, hi = 2, hoverU = null, layout = 'lanes', trueShape = false;
  var dpr = Math.min(2, window.devicePixelRatio || 1);

  // ------------------------------------------------------------------ formatting
  function sig(x, n) { return isFinite(x) ? Number(x.toPrecision(n || 4)).toString() : '—'; }
  function fx(x, d) { return isFinite(x) ? x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—'; }
  function fmtAUs(au) { var a = Math.abs(au); if (a < 5e-4) au = 0; return a >= 1000 ? fx(au, 0) : a >= 100 ? fx(au, 1) : a >= 10 ? fx(au, 2) : fx(au, 3); }
  function fmtPeriod(d) { return d < 800 ? fx(d, 2) + ' days' : fx(d / 365.25, 3) + ' years'; }
  function dateStr(jd, short) { var s = P.formatJd(jd, false); return short ? s.slice(0, 4) : s; }
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }

  // ------------------------------------------------------------------ compute
  function compute() {
    var id = ++jobId, years = +$('span').value, spanDays = years * 365.25;
    var v = $('start').value.split('-').map(Number);
    if (v.length !== 3 || !(v[0] >= 1750 && v[0] <= 2250)) { $('progress').textContent = 'choose a year from 1750 to 2250'; return; }
    var t0 = P.dateToJd(v[0], v[1], v[2]);
    $('progress').textContent = 'computing…';
    setTimeout(function () {
      if (id !== jobId) return;
      var s = P.loadReal(DATA, t0, { gr: true }), long = years > 40, cap = long ? 0.2 : 0.04;
      if (long) P.merge(s, 3, 4);                       // Earth + Moon as one body for long spans
      P.accel(s);
      var N = Math.min(60000, Math.max(800, Math.round(spanDays / 0.25))) + 1, dtS = spanDays / (N - 1);
      var d = { t0: t0, spanDays: spanDays, years: years, N: N, dtS: dtS, long: long, side: [], along: [], dist: [], st: [] };
      PL.forEach(function (pl, j) {
        d.side[j] = new Float32Array(N); d.along[j] = new Float32Array(N); d.dist[j] = new Float32Array(N);
        var a = 3 * pl.slot;
        d.st[j] = { osc: P.elements(s.x[a] - s.x[0], s.x[a + 1] - s.x[1], s.x[a + 2] - s.x[2], s.v[a] - s.v[0], s.v[a + 1] - s.v[1], s.v[a + 2] - s.v[2], s.gm[0] + s.gm[pl.slot]), mu: s.gm[0] + s.gm[pl.slot] };
      });
      var pX = new Float64Array(s.x.length), pV = new Float64Array(s.v.length), pT = s.t, k = 0, o = new Float64Array(6), so = new Float64Array(6);
      pX.set(s.x); pV.set(s.v);
      (function chunk() {
        if (id !== jobId) return;
        var st = performance.now();
        while (k < N && performance.now() - st < 16) {
          var tk = t0 + k * dtS;
          if (s.t >= tk || k === N - 1 && s.t >= t0 + spanDays - 1e-9) {
            P.interp(pT, pX, pV, s.t, s.x, s.v, Math.min(tk, s.t), 0, so);
            for (var j = 0; j < PL.length; j++) {
              P.interp(pT, pX, pV, s.t, s.x, s.v, Math.min(tk, s.t), PL[j].slot, o);
              var x = o[0] - so[0], y = o[1] - so[1], z = o[2] - so[2];
              d.side[j][k] = x * e1[0] + y * e1[1] + z * e1[2];
              d.along[j][k] = x * vh[0] + y * vh[1] + z * vh[2];
              d.dist[j][k] = Math.hypot(x, y, z);
            }
            k++; continue;
          }
          pT = s.t; pX.set(s.x); pV.set(s.v);
          P.step(s, P.chooseDt(s, cap, 0.012));
        }
        $('progress').textContent = 'computing… ' + Math.round(k / N * 100) + '%';
        if (k < N) return setTimeout(chunk, 0);
        analyse(d); D = d; uA = 0; uB = 1; hoverU = null;
        $('progress').textContent = '';
        buildTables(); soundDataChanged(); drawAll();
      })();
    }, 20);
  }

  function analyse(d) {
    PL.forEach(function (pl, j) {
      var s = d.side[j], r = d.dist[j], N = d.N, st = d.st[j], mx = 0, mi = 0, first = -1, last = -1, n = 0, rmin = Infinity, rmax = 0, i;
      st.crests = []; st.c0 = -1; st.c1 = -1;
      for (i = 0; i < N; i++) {
        var a = Math.abs(s[i]); if (a > mx) { mx = a; mi = i; }
        if (r[i] < rmin) rmin = r[i]; if (r[i] > rmax) rmax = r[i];
        if (i && s[i - 1] < 0 && s[i] >= 0) { var tc = i - 1 + (-s[i - 1]) / (s[i] - s[i - 1]); if (first < 0) first = tc; last = tc; n++; if (n === 1) st.c0 = tc; if (n === 2) st.c1 = tc; }

      }
      st.troughs = [];
      (function () {                                     // crest / trough = extreme of each lobe above / below the Sun line
        var sign = 0, best = 0, bi = -1;
        function close() {
          if (bi > 0 && bi < N - 1) {
            var dn = s[bi - 1] - 2 * s[bi] + s[bi + 1], off = dn !== 0 ? 0.5 * (s[bi - 1] - s[bi + 1]) / dn : 0;
            (sign > 0 ? st.crests : st.troughs).push((bi + Math.max(-0.5, Math.min(0.5, off))) * d.dtS);
          }
        }
        for (var q = 0; q < N; q++) {
          var sg = s[q] > 0 ? 1 : -1;
          if (sg !== sign) { if (sign) close(); sign = sg; best = 0; bi = -1; }
          if (Math.abs(s[q]) > best) { best = Math.abs(s[q]); bi = q; }
        }
        close();
      })();
      if (mi > 0 && mi < N - 1) {                        // refine the peak between samples
        var y0 = Math.abs(s[mi - 1]), y1 = Math.abs(s[mi]), y2 = Math.abs(s[mi + 1]), den = y0 - 2 * y1 + y2;
        if (den < 0) mx = y1 - (y0 - y2) * (y0 - y2) / (8 * den);
      }
      st.measured = n >= 2;
      st.period = st.measured ? (last - first) / (n - 1) * d.dtS : st.osc.period;
      st.a = st.measured ? Math.cbrt(st.mu * st.period * st.period / (4 * Math.PI * Math.PI)) : st.osc.a;
      st.full = d.spanDays >= st.period;
      st.rmin = st.full ? rmin : st.osc.peri; st.rmax = st.full ? rmax : st.osc.apo;
      st.amp = st.full ? mx : NaN;
      st.laneAmp = Math.max(mx, st.full ? 0 : st.osc.apo);
      var e = st.osc.e;
      st.speed = 2 * Math.PI * st.a / st.period * (1 - e * e / 4 - 3 * e * e * e * e / 64) * AU / 86400;
      st.freqYr = 365.25 / st.period; st.nHz = 1e9 / (st.period * 86400);
      st.lambda = GAL.auPerDay * st.period;
    });
  }

  // ------------------------------------------------------------------ drawing helpers
  var mxp = 0, myp = 0;                                  // output of the current map function
  function setup(c, cssH) {
    var W = c.parentNode.clientWidth - 12;
    c.style.height = cssH + 'px'; c.width = Math.round(W * dpr); c.height = Math.round(cssH * dpr);
    var g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, cssH);
    g.lineJoin = 'round'; g.lineCap = 'round';
    return { g: g, W: W, H: cssH };
  }
  function visible() { var out = []; PL.forEach(function (pl, j) { if (pl.on) out.push(j); }); return out; }
  function uOf(j, i) {
    var u = (i / (D.N - 1) - uA) / (uB - uA);
    if (trueShape) u += D.along[j][i] / (GAL.auPerDay * D.spanDays * (uB - uA));
    return u;
  }
  function range() { return [Math.max(0, Math.floor(uA * (D.N - 1)) - 2), Math.min(D.N - 1, Math.ceil(uB * (D.N - 1)) + 2)]; }
  // Draw one wave. map(u, offsetPx) sets mxp/myp. Dense waves are drawn as a min-max envelope.
  function drawWave(g, j, map, k, cols) {
    var r = range(), i0 = r[0], i1 = r[1], n = i1 - i0 + 1, s = D.side[j], i, pen = false;
    g.beginPath();
    if (n <= 3 * cols || trueShape) {
      var stp = Math.max(1, Math.floor(n / (8 * cols)));
      for (i = i0; i <= i1; i += stp) {
        var u = uOf(j, i);
        if (u < -0.002 || u > 1.002) { pen = false; continue; }
        map(u, s[i] * k); if (pen) g.lineTo(mxp, myp); else { g.moveTo(mxp, myp); pen = true; }
      }
    } else {
      for (var c = 0; c < cols; c++) {
        var ia = i0 + Math.floor(c * n / cols), ib = Math.min(i1, i0 + Math.floor((c + 1) * n / cols)), lo = Infinity, hiV = -Infinity;
        for (i = ia; i <= ib; i++) { if (s[i] < lo) lo = s[i]; if (s[i] > hiV) hiV = s[i]; }
        var uc = Math.min(1, Math.max(0, ((ia + ib) / 2 / (D.N - 1) - uA) / (uB - uA)));
        map(uc, lo * k); if (pen) g.lineTo(mxp, myp); else { g.moveTo(mxp, myp); pen = true; }
        map(uc, hiV * k); g.lineTo(mxp, myp);
      }
    }
    g.strokeStyle = PL[j].color; g.lineWidth = 2; g.setLineDash(PL[j].dash || []); g.stroke(); g.setLineDash([]);
  }
  function ticks() {                                     // nice time ticks inside the view, in years since start
    var yA = uA * D.years, yB = uB * D.years, span = yB - yA, steps = [0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 25, 50], st = 50, k;
    for (k = 0; k < steps.length; k++) if (span / steps[k] <= 9) { st = steps[k]; break; }
    var out = [];
    for (var y = Math.ceil(yA / st - 1e-9) * st; y <= yB + 1e-9; y += st) out.push({ y: y, u: (y / D.years - uA) / (uB - uA), date: P.formatJd(D.t0 + y * 365.25, false), au: y * GAL.auPerYear, step: st });
    return out;
  }
  function tickDate(t) { return t.step >= 1 ? t.date.slice(0, 4) : t.step >= 0.08 ? t.date.slice(0, 7) : t.date; }
  function idxAt(u) { return Math.max(0, Math.min(D.N - 1, Math.round((uA + u * (uB - uA)) * (D.N - 1)))); }
  function hoverIndex() { return hoverU == null ? -1 : idxAt(hoverU); }
  function marks() {                                     // vertical markers: pointer (white) and music playhead (yellow)
    var out = [];
    if (hoverU != null) out.push({ u: hoverU, i: idxAt(hoverU), color: 'rgba(255,255,255,.5)', w: 1 });
    if (snd.playing) { var u = (snd.tPlay / D.spanDays - uA) / (uB - uA); if (u >= 0 && u <= 1) out.push({ u: u, i: idxAt(u), color: SUN, w: 2 }); }
    return out;
  }
  function box(g, text, x, y, align) {                   // label box like the reference picture
    g.font = '600 12px "Segoe UI",Arial'; var w = g.measureText(text).width + 14, h = 22;
    var x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    g.fillStyle = '#39415a'; g.beginPath(); g.roundRect(x0, y - h / 2, w, h, 3); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(text, x0 + 7, y + 0.5); g.textBaseline = 'alphabetic';
  }
  function arrow(g, x0, y0, x1, y1) {
    var a = Math.atan2(y1 - y0, x1 - x0), h = 6;
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    [[x1, y1, a], [x0, y0, a + Math.PI]].forEach(function (p) {
      g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0] - h * Math.cos(p[2] - 0.5), p[1] - h * Math.sin(p[2] - 0.5)); g.lineTo(p[0] - h * Math.cos(p[2] + 0.5), p[1] - h * Math.sin(p[2] + 0.5)); g.fill();
    });
  }

  // ------------------------------------------------------------------ chart 2: straight centre line
  var SG = { left: 150, right: 104, top: 44, bottom: 42, plotW: 0 };
  function drawStraight() {
    var V = visible(), m = Math.max(1, V.length), lanes = layout === 'lanes';
    var laneH = lanes ? 64 : 440, plotH = lanes ? m * laneH : laneH, c = setup($('straight'), SG.top + plotH + SG.bottom), g = c.g;
    var L = SG.left, plotW = c.W - SG.left - SG.right; SG.plotW = plotW;
    var T = ticks(), k, yc;
    // time grid + axes
    g.font = '11.5px "Segoe UI",Arial'; g.lineWidth = 1;
    T.forEach(function (t) {
      var x = L + t.u * plotW; g.strokeStyle = GRID; g.beginPath(); g.moveTo(x, SG.top); g.lineTo(x, SG.top + plotH); g.stroke();
      g.fillStyle = MUTED; g.textAlign = 'center';
      g.fillText(tickDate(t), x, SG.top + plotH + 16); g.fillText(fmtAUs(t.au) + ' AU', x, SG.top - 8);
    });
    g.fillStyle = INK2; g.textAlign = 'left';
    g.fillText('Distance the Sun has travelled through the Milky Way →', L, 14);
    g.fillText('Date →', L, SG.top + plotH + 34);
    g.save(); g.beginPath(); g.rect(L, SG.top, plotW, plotH); g.clip();
    var maxAmp = 0; V.forEach(function (j) { maxAmp = Math.max(maxAmp, D.st[j].laneAmp); });
    var geo = {};
    V.forEach(function (j, n) {
      yc = lanes ? SG.top + (n + 0.5) * laneH : SG.top + plotH / 2;
      k = lanes ? (laneH / 2 - 9) / D.st[j].laneAmp : (plotH / 2 - 12) / maxAmp;
      geo[j] = { yc: yc, k: k };
      if (lanes || n === 0) {                            // the Sun = centre line
        g.strokeStyle = SUN; g.globalAlpha = 0.55; g.lineWidth = 1; g.setLineDash([5, 4]);
        g.beginPath(); g.moveTo(L, yc); g.lineTo(L + plotW, yc); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      }
      (function (yc0) { drawWave(g, j, function (u, off) { mxp = L + u * plotW; myp = yc0 - off; }, k, Math.round(plotW)); })(yc);
    });
    if (geo[hi]) annotate(g, hi, geo[hi], L, plotW);
    // crosshair
    marks().forEach(function (mk) {
      var ih = mk.i, xh = L + mk.u * plotW; g.strokeStyle = mk.color; g.lineWidth = mk.w; g.beginPath(); g.moveTo(xh, SG.top); g.lineTo(xh, SG.top + plotH); g.stroke();
      V.forEach(function (j) {
        var x = L + uOf(j, ih) * plotW, y = geo[j].yc - D.side[j][ih] * geo[j].k;
        g.fillStyle = SURFACE; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.fillStyle = PL[j].color; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
      });
    });
    g.restore();
    // lane furniture (text in ink, colour only on the swatch)
    g.textBaseline = 'middle';
    if (lanes) {
      V.forEach(function (j, n) {
        var y = SG.top + (n + 0.5) * laneH, st = D.st[j];
        if (n) { g.strokeStyle = GRID; g.lineWidth = 1; g.beginPath(); g.moveTo(0, SG.top + n * laneH); g.lineTo(c.W, SG.top + n * laneH); g.stroke(); }
        g.strokeStyle = PL[j].color; g.lineWidth = 3; g.setLineDash(PL[j].dash || []); g.beginPath(); g.moveTo(10, y - 8); g.lineTo(28, y - 8); g.stroke(); g.setLineDash([]);
        g.fillStyle = j === hi ? '#fff' : INK; g.font = (j === hi ? '600 ' : '') + '13px "Segoe UI",Arial'; g.textAlign = 'left'; g.fillText(PL[j].name, 36, y - 8);
        g.fillStyle = MUTED; g.font = '11.5px "Segoe UI",Arial'; g.fillText(sig(st.freqYr, 3) + ' orbits / year', 10, y + 10);
        g.textAlign = 'left'; g.fillStyle = INK2; g.fillText('± ' + fmtAUs(st.laneAmp) + ' AU', L + plotW + 10, y - 8);
        g.fillStyle = MUTED; g.fillText('λ ' + fmtAUs(st.lambda) + ' AU', L + plotW + 10, y + 10);
      });
    } else {
      var stp = niceStep(maxAmp / 3); g.font = '11.5px "Segoe UI",Arial';
      for (var a = -Math.floor(maxAmp / stp) * stp; a <= maxAmp + 1e-9; a += stp) {
        var y2 = SG.top + plotH / 2 - a * (plotH / 2 - 12) / maxAmp;
        g.strokeStyle = GRID; g.lineWidth = 1; g.beginPath(); g.moveTo(L, y2); g.lineTo(L + plotW, y2); g.stroke();
        g.fillStyle = MUTED; g.textAlign = 'right'; g.fillText(Math.abs(a) < 1e-9 ? 'Sun  0' : sig(a, 3) + ' AU', L - 8, y2);
      }
      g.save(); g.translate(16, SG.top + plotH / 2); g.rotate(-Math.PI / 2); g.fillStyle = INK2; g.textAlign = 'center'; g.fillText('Sideways distance from the Sun', 0, 0); g.restore();
      if (V.length <= 4) V.forEach(function (j) {        // few series: label them directly
        var r = range(), i = Math.min(r[1], Math.round(uB * (D.N - 1)));
        g.fillStyle = INK; g.textAlign = 'left'; g.fillText(PL[j].name, L + plotW + 8, geo[j].yc - D.side[j][i] * geo[j].k);
      });
    }
    g.textBaseline = 'alphabetic';
    g.fillStyle = SUN; g.font = '11.5px "Segoe UI",Arial'; g.textAlign = 'right'; g.fillText('dashed line = the Sun', L + plotW, 14);
  }
  function niceStep(t) { var e = Math.pow(10, Math.floor(Math.log10(t))), f = t / e; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * e; }
  // Mark amplitude and wavelength on the highlighted planet, like the reference picture.
  function annotate(g, j, geo, L, plotW) {
    var r = range(), s = D.side[j], st = D.st[j], i;
    var inView = function (days) { var k = Math.round(days / D.dtS); return k > r[0] && k < r[1] ? k : -1; };
    var peaks = st.crests.map(inView).filter(function (k) { return k >= 0; }), troughs = st.troughs.map(inView).filter(function (k) { return k >= 0; });
    var X = function (i) { return L + uOf(j, i) * plotW; }, Y = function (i) { return geo.yc - s[i] * geo.k; };
    var pk = peaks.filter(function (i) { var x = X(i); return x > L + 30 && x < L + plotW - 150; })[0];
    var clear = L;                                       // keep the two labels from covering each other
    if (pk != null && geo.yc - Y(pk) > 16) {
      var aTxt = 'Amplitude ' + fmtAUs(s[pk]) + ' AU';
      arrow(g, X(pk), geo.yc, X(pk), Y(pk) + 1);
      box(g, aTxt, X(pk) + 10, (geo.yc + Y(pk)) / 2, 'left');
      clear = X(pk) + 30 + g.measureText(aTxt).width;
    }
    var pick = -1;
    for (i = 0; i + 1 < troughs.length; i++) {
      var xa = X(troughs[i]), xb = X(troughs[i + 1]);
      if (xb - xa < 40 || xa < L + 6 || xb > L + plotW - 230) continue;
      if (pick < 0) pick = i;
      if (xa > clear) { pick = i; break; }
    }
    if (pick >= 0) {
      var ta = troughs[pick], tb = troughs[pick + 1], yy = Math.max(Y(ta), Y(tb)) - 1;
      arrow(g, X(ta), yy, X(tb), yy);
      box(g, 'Wavelength ' + fmtAUs((tb - ta) * D.dtS * GAL.auPerDay) + ' AU  =  one orbit, ' + fmtPeriod((tb - ta) * D.dtS), X(tb) + 10, yy - 2, 'left');
    }
  }

  // ------------------------------------------------------------------ chart 1: centre line curved with the galactic orbit
  function bendInfo() {
    var yrs = (uB - uA) * D.years, tTrue = 2 * Math.PI * yrs / (GAL.periodMyr * 1e6), tMax = 2 * Math.PI * 0.94, f = +$('bend').value / 100;
    var th = Math.max(tTrue, tMax * f * f);            // slider at 0 = true bend
    return { theta: th, trueTheta: tTrue, years: yrs, f: f };
  }
  function drawCurved() {
    var c = setup($('curved'), 600), g = c.g, V = visible(), m = Math.max(1, V.length), lanes = layout === 'lanes', b = bendInfo(), th = b.theta;
    var padX = 96, padT = 54, padB = 46, Wav = c.W - 2 * padX, Hav = c.H - padT - padB;
    var laneH = lanes ? Math.max(20, Math.min(46, 0.5 * Hav / m)) : Math.min(120, Hav * 0.22) * 2, B = lanes ? m * laneH : laneH;
    // largest radius that still fits the canvas
    function size(Rc) {
      var Ro = Rc + B / 2, Ri = Math.max(0, Rc - B / 2), half = th / 2;
      return [2 * Ro * (half >= Math.PI / 2 ? 1 : Math.sin(half)), Ro - (half <= Math.PI / 2 ? Ri : Ro) * Math.cos(half)];
    }
    var lo = B / 2 + 26, hiR = 1e13;
    for (var it = 0; it < 90; it++) { var mid = Math.sqrt(lo * hiR), sz = size(mid); if (sz[0] <= Wav && sz[1] <= Hav) lo = mid; else hiR = mid; }
    var Rc = lo, Ro = Rc + B / 2, sz2 = size(Rc), cx = padX + Wav / 2, cyc = padT + Math.max(0, (Hav - sz2[1]) / 2) + Ro;
    function mapper(R) { return function (u, off) { var a = (u - 0.5) * th, r = R + off; mxp = cx + r * Math.sin(a); myp = cyc - r * Math.cos(a); }; }
    var T = ticks(), outer = mapper(Ro + 4), inner = mapper(Rc - B / 2 - 4), lab = mapper(Ro + 18);
    // time grid (radial lines) and labels
    g.font = '11.5px "Segoe UI",Arial'; g.lineWidth = 1;
    T.forEach(function (t, n) {
      if (th > 5.2 && n === T.length - 1 && t.u > 0.97) return;
      outer(t.u, 0); var x0 = mxp, y0 = myp; inner(t.u, 0);
      g.strokeStyle = GRID; g.beginPath(); g.moveTo(x0, y0); g.lineTo(mxp, myp); g.stroke();
      lab(t.u, 0); g.fillStyle = MUTED; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(tickDate(t), mxp, myp);
    });
    g.textBaseline = 'alphabetic';
    var maxAmp = 0; V.forEach(function (j) { maxAmp = Math.max(maxAmp, D.st[j].laneAmp); });
    var geo = {};
    V.forEach(function (j, n) {
      var R = lanes ? Ro - (n + 0.5) * laneH : Rc, k = lanes ? (laneH / 2 - 4) / D.st[j].laneAmp : (B / 2 - 6) / maxAmp, mp = mapper(R);
      geo[j] = { map: mp, k: k };
      if (lanes || n === 0) {                            // the Sun's path
        g.strokeStyle = SUN; g.globalAlpha = 0.6; g.lineWidth = 1; g.setLineDash([5, 4]); g.beginPath();
        for (var q = 0; q <= 240; q++) { mp(q / 240, 0); if (q) g.lineTo(mxp, myp); else g.moveTo(mxp, myp); }
        g.stroke(); g.setLineDash([]);
        mp(1, 0); var ex = mxp, ey = myp, ta = 0.5 * th;       // arrowhead: direction of travel
        g.fillStyle = SUN; g.beginPath(); g.moveTo(ex + 9 * Math.cos(ta), ey + 9 * Math.sin(ta));
        g.lineTo(ex - 4 * Math.sin(ta), ey + 4 * Math.cos(ta)); g.lineTo(ex + 4 * Math.sin(ta), ey - 4 * Math.cos(ta)); g.fill(); g.globalAlpha = 1;
      }
      drawWave(g, j, mp, k, Math.max(200, Math.min(4000, Math.round(R * th))));
      if (lanes) {                                       // lane name, written along the path before its start
        mp(0, 0); var a0 = -0.5 * th, flip = Math.cos(a0) < 0;
        g.save(); g.translate(mxp, myp); g.rotate(flip ? a0 + Math.PI : a0);
        g.font = (j === hi ? '600 ' : '') + '12px "Segoe UI",Arial'; g.fillStyle = INK; g.textBaseline = 'middle';
        g.textAlign = flip ? 'left' : 'right'; g.fillText(PL[j].name, flip ? 10 : -10, 0); g.restore();
      }
    });
    g.textBaseline = 'alphabetic';
    marks().forEach(function (mk) {
      var ih = mk.i; outer(mk.u, 0); var hx = mxp, hy = myp; inner(mk.u, 0);
      g.strokeStyle = mk.color; g.lineWidth = mk.w; g.beginPath(); g.moveTo(hx, hy); g.lineTo(mxp, myp); g.stroke();
      V.forEach(function (j) {
        geo[j].map(uOf(j, ih), D.side[j][ih] * geo[j].k);
        g.fillStyle = SURFACE; g.beginPath(); g.arc(mxp, myp, 6, 0, 7); g.fill(); g.fillStyle = PL[j].color; g.beginPath(); g.arc(mxp, myp, 4, 0, 7); g.fill();
      });
    });
    // where the centre of the galaxy is
    g.font = '12px "Segoe UI",Arial'; g.textAlign = 'center';
    if (cyc < c.H - 40 && Rc - B / 2 > 60) {
      var gl = g.createRadialGradient(cx, cyc, 0, cx, cyc, 26); gl.addColorStop(0, 'rgba(255,236,190,.9)'); gl.addColorStop(1, 'rgba(255,236,190,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(cx, cyc, 26, 0, 7); g.fill();
      g.fillStyle = INK2; g.fillText('centre of the Milky Way', cx, cyc + 38); g.fillStyle = MUTED; g.fillText('(direction only — not to scale)', cx, cyc + 54);
    } else {
      g.fillStyle = INK2; g.fillText('↓  towards the centre of the Milky Way, ' + GAL.R0ly.toLocaleString('en-US') + ' light-years away', cx, c.H - 14);
    }
    g.fillStyle = SUN; g.textAlign = 'left'; g.fillText('dashed line = the Sun’s path · arrowhead = direction of travel (' + sig(GAL.speed, 4) + ' km/s)', 12, 18);
    g.fillStyle = MUTED; g.textAlign = 'right'; g.fillText(P.formatJd(D.t0 + uA * D.spanDays, false) + '  →  ' + P.formatJd(D.t0 + uB * D.spanDays, false), c.W - 12, c.W < 900 ? 36 : 18);
    // bend label
    var deg = function (r) { var d = r * 180 / Math.PI; return d >= 0.1 ? sig(d, 3) : d.toFixed(Math.min(12, 2 - Math.floor(Math.log10(d)))); };
    var mag = th / b.trueTheta, yrsTxt = sig(b.years, 3) + (b.years === 1 ? ' year' : ' years');
    $('bendLbl').textContent = b.f === 0
      ? 'True scale: the Sun’s path bends only ' + deg(b.trueTheta) + '° in ' + yrsTxt + ', so it looks straight.'
      : 'Shown: ' + deg(th) + '° of the Sun’s lap around the galaxy.  True bend in ' + yrsTxt + ': ' + deg(b.trueTheta) + '°  —  magnified ' + (mag >= 1e6 ? sig(mag / 1e6, 3) + ' million' : Math.round(mag).toLocaleString('en-US')) + ' times.';
  }

  // ------------------------------------------------------------------ chart 3: frequency scale
  function drawSpectrum() {
    var c = setup($('spectrum'), 120), g = c.g, L = 30, R = c.W - 30, lo = Math.log10(0.003), hiL = Math.log10(6), y0 = 86;
    var X = function (f) { return L + (Math.log10(f) - lo) / (hiL - lo) * (R - L); };
    g.strokeStyle = '#3a4760'; g.lineWidth = 1; g.beginPath(); g.moveTo(L, y0); g.lineTo(R, y0); g.stroke();
    g.font = '11.5px "Segoe UI",Arial'; g.textAlign = 'center';
    [0.01, 0.1, 1].forEach(function (f) {
      g.strokeStyle = '#3a4760'; g.beginPath(); g.moveTo(X(f), y0); g.lineTo(X(f), y0 + 6); g.stroke();
      g.fillStyle = MUTED; g.fillText(f + ' orbit' + (f === 1 ? '' : 's') + ' / year', X(f), y0 + 20);
    });
    g.fillStyle = MUTED; g.textAlign = 'left'; g.fillText('slower', L, y0 + 30); g.textAlign = 'right'; g.fillText('faster', R, y0 + 30);
    PL.forEach(function (pl, j) {
      var st = D.st[j], x = X(st.freqYr), up = j % 2 ? 40 : 62;
      g.globalAlpha = pl.on ? 1 : 0.4;
      g.strokeStyle = pl.color; g.lineWidth = 2; g.setLineDash(pl.dash || []); g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 - up + 8); g.stroke(); g.setLineDash([]);
      g.fillStyle = SURFACE; g.beginPath(); g.arc(x, y0, 6, 0, 7); g.fill(); g.fillStyle = pl.color; g.beginPath(); g.arc(x, y0, 4, 0, 7); g.fill();
      g.fillStyle = j === hi ? '#fff' : INK; g.textAlign = 'center'; g.font = (j === hi ? '600 ' : '') + '12px "Segoe UI",Arial'; g.fillText(pl.name, x, y0 - up - 8);
      g.fillStyle = MUTED; g.font = '11px Consolas,monospace'; g.fillText(sig(st.freqYr, 3), x, y0 - up + 5);
      g.globalAlpha = 1;
    });
  }

  // ------------------------------------------------------------------ tables
  function buildTables() {
    var t = $('tbl'); t.textContent = '';
    var head = ['Planet', 'Average distance from Sun (AU)', '(million km)', '(million miles)', 'Closest – farthest (AU)', 'One orbit takes', 'Frequency (orbits per year)', 'Frequency (nanohertz)', 'Average speed (km/s)', 'Wavelength (AU)', 'Wavelength (billion km)', 'Wavelength (billion miles)', 'Amplitude on the chart (AU)'];
    var thead = el('thead'), hr = el('tr'); head.forEach(function (h) { hr.appendChild(el('th', h)); }); thead.appendChild(hr); t.appendChild(thead);
    var tb = el('tbody'), anyEst = false;
    PL.forEach(function (pl, j) {
      var st = D.st[j], tr = el('tr'), star = st.measured ? '' : ' *'; if (!st.measured || !st.full) anyEst = true;
      if (j === hi) tr.className = 'hi';
      var td0 = el('td'), sw = el('i'); sw.style.borderTopColor = pl.color; if (pl.dash) sw.style.borderTopStyle = 'dashed'; td0.appendChild(sw); td0.appendChild(document.createTextNode(pl.name)); tr.appendChild(td0);
      [fx(st.a, 4) + star, fx(st.a * AU / 1e6, 2), fx(st.a * AU / MI / 1e6, 2), fx(st.rmin, 3) + ' – ' + fx(st.rmax, 3) + (st.full ? '' : ' *'), fmtPeriod(st.period) + star,
        sig(st.freqYr, 5), fx(st.nHz, 3), fx(st.speed, 2), fmtAUs(st.lambda), fx(st.lambda * AU / 1e9, 3), fx(st.lambda * AU / MI / 1e9, 3), st.full ? fx(st.amp, 4) : '—'
      ].forEach(function (v) { tr.appendChild(el('td', v)); });
      tr.addEventListener('click', function () { hi = j; if (!pl.on) { pl.on = true; } syncChips(); buildTables(); drawAll(); });
      tb.appendChild(tr);
    });
    t.appendChild(tb);
    $('tableNote').textContent = 'Measured from the simulation between ' + dateStr(D.t0) + ' and ' + dateStr(D.t0 + D.spanDays) + '. Wavelength = distance the Sun travels through the galaxy during one orbit (' + sig(GAL.auPerYear, 4) + ' AU per year).' +
      (anyEst ? ' * = the time shown is shorter than two orbits of this planet, so the value comes from its current orbit rather than from counting full waves. Choose a longer time to measure it.' : '');
    // neighbours
    var r = $('ratios'); r.textContent = '';
    var h2 = el('tr'); ['Pair', 'Frequency ratio', 'Close to', 'Mismatch'].forEach(function (h) { h2.appendChild(el('th', h)); }); var th2 = el('thead'); th2.appendChild(h2); r.appendChild(th2);
    var b2 = el('tbody');
    for (var j = 0; j + 1 < PL.length; j++) {
      var ratio = D.st[j].freqYr / D.st[j + 1].freqYr, best = null;
      for (var q = 1; q <= 12 && !best; q++) { var p = Math.round(ratio * q), err = Math.abs(p / q - ratio) / ratio; if (err < 0.012) best = { p: p, q: q, err: err }; }
      if (!best) { var p1 = Math.round(ratio); best = { p: p1, q: 1, err: Math.abs(p1 - ratio) / ratio }; }     // loose match: nearest whole number
      var tr2 = el('tr'); tr2.style.cursor = 'default';
      [PL[j].name + ' : ' + PL[j + 1].name, fx(ratio, 4), best ? best.p + ' : ' + best.q : '—', best ? fx(best.err * 100, 2) + '%' : '—'].forEach(function (v) { tr2.appendChild(el('td', v)); });
      b2.appendChild(tr2);
    }
    r.appendChild(b2);
  }

  // ------------------------------------------------------------------ interaction
  function syncChips() {
    var box0 = $('chips'); box0.textContent = '';
    PL.forEach(function (pl, j) {
      var c = el('span', null, 'chip' + (pl.on ? ' on' : '') + (j === hi ? ' hi' : '')), sw = el('i');
      sw.style.borderTopColor = pl.color; if (pl.dash) sw.style.borderTopStyle = 'dashed';
      c.appendChild(sw); c.appendChild(document.createTextNode(pl.name));
      c.title = 'Click to show or hide. Double-click to mark its amplitude and wavelength.';
      c.addEventListener('click', function () { pl.on = !pl.on; if (!visible().length) pl.on = true; syncChips(); drawAll(); });
      c.addEventListener('dblclick', function () { pl.on = true; hi = j; syncChips(); if (D) { buildTables(); drawAll(); } });
      box0.appendChild(c);
    });
  }
  var raf = 0;
  function drawAll() { if (!D || raf) return; raf = requestAnimationFrame(function () { raf = 0; drawCurved(); drawStraight(); drawSpectrum(); }); }
  function zoom(factor, uc) {
    var w = uB - uA, nw = Math.min(1, Math.max(40 / (D.N - 1), w * factor)), fr = uA + uc * w;
    uA = Math.min(1 - nw, Math.max(0, fr - uc * nw)); uB = uA + nw; drawAll();
  }
  function showTip(e) {
    var tip = $('tip'), ih = hoverIndex(); if (ih < 0) { tip.style.display = 'none'; return; }
    var days = ih * D.dtS, au = days * GAL.auPerDay;
    tip.textContent = '';
    tip.appendChild(el('div', P.formatJd(D.t0 + days, false) + '  ·  ' + sig(days / 365.25, 4) + ' years after start', 'hd'));
    tip.appendChild(el('div', 'Sun has travelled ' + fmtAUs(au) + ' AU  =  ' + fx(au * AU / 1e9, 2) + ' billion km  =  ' + fx(au * AU / MI / 1e9, 2) + ' billion miles', 'hd'));
    var hd = el('div', null, 'cols'); ['', '', 'sideways (AU)', 'from Sun (AU)'].forEach(function (s) { hd.appendChild(el('span', s)); }); tip.appendChild(hd);
    visible().forEach(function (j) {
      var r = el('div', null, 'r'), sw = el('i'); sw.style.borderTopColor = PL[j].color; if (PL[j].dash) sw.style.borderTopStyle = 'dashed';
      r.appendChild(sw); r.appendChild(el('span', PL[j].name)); r.appendChild(el('b', fx(D.side[j][ih], 3))); r.appendChild(el('b', fx(D.dist[j][ih], 3)));
      tip.appendChild(r);
    });
    tip.style.display = 'block';
    var card = $('straight').parentNode.getBoundingClientRect(), x = e.clientX - card.left + 16, y = e.clientY - card.top + 12;
    if (x + tip.offsetWidth > card.width - 6) x = e.clientX - card.left - tip.offsetWidth - 16;
    if (y + tip.offsetHeight > card.height - 6) y = Math.max(6, card.height - tip.offsetHeight - 6);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  function wire() {
    var cv = $('straight'), drag = null;
    function uAt(e) { var r = cv.getBoundingClientRect(); return (e.clientX - r.left - SG.left) / SG.plotW; }
    cv.addEventListener('pointerdown', function (e) { cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, moved: false }; });
    cv.addEventListener('pointermove', function (e) {
      if (!D) return;
      if (drag) {
        var du = -(e.clientX - drag.x) / SG.plotW * (uB - uA); drag.x = e.clientX; if (Math.abs(du) > 0) drag.moved = true;
        var w = uB - uA; uA = Math.min(1 - w, Math.max(0, uA + du)); uB = uA + w; hoverU = null; $('tip').style.display = 'none'; drawAll(); return;
      }
      var u = uAt(e); hoverU = u >= 0 && u <= 1 ? u : null; showTip(e); drawAll();
    });
    cv.addEventListener('pointerup', function (e) {
      if (drag && !drag.moved && snd.playing && D) { var u = uAt(e); if (u >= 0 && u <= 1) seek((uA + u * (uB - uA)) * D.spanDays); }   // click = move the playhead
      drag = null;
    });
    cv.addEventListener('pointerleave', function () { hoverU = null; $('tip').style.display = 'none'; drawAll(); });
    cv.addEventListener('dblclick', function () { uA = 0; uB = 1; drawAll(); });
    cv.addEventListener('wheel', function (e) {
      if (!D || !(e.ctrlKey || e.shiftKey)) return;      // plain wheel keeps scrolling the page
      e.preventDefault(); zoom(Math.exp((e.deltaY || e.deltaX) * 0.0015), Math.min(1, Math.max(0, uAt(e))));
    }, { passive: false });
    $('zoomIn').onclick = function () { if (D) zoom(0.5, 0.5); };
    $('zoomOut').onclick = function () { if (D) zoom(2, 0.5); };
    $('resetZoom').onclick = function () { uA = 0; uB = 1; drawAll(); };
    $('span').onchange = compute; $('start').onchange = compute;
    $('layout').onchange = function () { layout = $('layout').value; drawAll(); };
    $('trueShape').onchange = function () { trueShape = $('trueShape').checked; drawAll(); };
    $('bend').oninput = drawAll;
    window.addEventListener('resize', drawAll);
  }

  // ------------------------------------------------------------------ sound
  // A planet's wave repeats once per orbit (nanohertz). To hear it, the wave is sped up by doubling its
  // frequency a whole number of times (each doubling = one octave up, same musical note).
  // The tone's colour comes from the real shape of the wave, not from an ideal sine.
  var AC = null, master = null, analyser = null, tones = {}, pwaves = {};
  var snd = { mode: 'octave', oct: 36, tempo: 1, playing: false, tPlay: 0, tSched: 0, clock: 0, vol: 0.7, notes: 0 };
  var NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  function audio() {
    if (!AC) {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain(); master.gain.value = snd.vol;
      var comp = AC.createDynamicsCompressor(); analyser = AC.createAnalyser(); analyser.fftSize = 2048;
      master.connect(comp); comp.connect(analyser); analyser.connect(AC.destination);
    }
    if (AC.state === 'suspended') AC.resume();
    return AC;
  }
  function pitch(j) {
    var hz = D.st[j].nHz * 1e-9, n = snd.mode === 'true' ? snd.oct : Math.ceil(Math.log2((j < 4 ? 220 : 110) / hz));
    return { f: hz * Math.pow(2, n), n: n };
  }
  function noteName(f) {
    var m = 69 + 12 * Math.log2(f / 440), r = Math.round(m), cents = Math.round((m - r) * 100);
    return NOTE[((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1) + (cents ? (cents > 0 ? ' +' : ' −') + Math.abs(cents) + '¢' : '');
  }
  function audible(f) { return f >= 20 && f <= 16000; }
  function loud(f) { return f > 700 ? Math.sqrt(700 / f) : 1; }
  // One cycle of the planet's wave: measured from the simulation when a full wave exists, else from its orbit.
  function cycle(j) {
    var st = D.st[j], n = 256, out = new Float32Array(n), k;
    if (st.c1 > st.c0 && st.c0 >= 0) {
      var s = D.side[j];
      for (k = 0; k < n; k++) { var x = st.c0 + (st.c1 - st.c0) * k / n, i = Math.floor(x), fr = x - i; out[k] = s[i] * (1 - fr) + s[Math.min(i + 1, D.N - 1)] * fr; }
    } else {
      var el0 = st.osc, e = Math.min(0.99, el0.e), a = el0.a, b = a * Math.sqrt(1 - e * e);
      var cO = Math.cos(el0.node), sO = Math.sin(el0.node), ci = Math.cos(el0.inc), si = Math.sin(el0.inc), cw = Math.cos(el0.argp), sw = Math.sin(el0.argp);
      var Pv = [cO * cw - sO * sw * ci, sO * cw + cO * sw * ci, sw * si], Qv = [-cO * sw - sO * cw * ci, -sO * sw + cO * cw * ci, cw * si];
      var pe = Pv[0] * e1[0] + Pv[1] * e1[1] + Pv[2] * e1[2], qe = Qv[0] * e1[0] + Qv[1] * e1[1] + Qv[2] * e1[2];
      for (k = 0; k < n; k++) {
        var M = 2 * Math.PI * k / n, E = M;
        for (var it = 0; it < 12; it++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));   // Kepler's equation
        out[k] = a * (Math.cos(E) - e) * pe + b * Math.sin(E) * qe;
      }
    }
    return out;
  }
  function harmonics(j, H) {                             // Fourier parts of one cycle: [real, imag]
    var c = cycle(j), n = c.length, re = new Float32Array(H + 1), im = new Float32Array(H + 1);
    for (var h = 1; h <= H; h++) {
      var a = 0, b = 0;
      for (var k = 0; k < n; k++) { var ph = 2 * Math.PI * h * k / n; a += c[k] * Math.cos(ph); b += c[k] * Math.sin(ph); }
      re[h] = 2 * a / n; im[h] = 2 * b / n;
    }
    return [re, im];
  }
  function pwave(j) {
    if (pwaves[j]) return pwaves[j];
    var hm = harmonics(j, 24);
    return (pwaves[j] = audio().createPeriodicWave(hm[0], hm[1]));
  }
  function clampF(f) { return Math.max(1, Math.min(AC.sampleRate / 2 - 100, f)); }
  function oscFor(j, f) { var o = AC.createOscillator(); o.setPeriodicWave(pwave(j)); o.frequency.value = clampF(f); return o; }
  // Continuous tone of one planet
  function toneOn(j) {
    if (tones[j] || !D) return; var ac = audio(), p = pitch(j), o = oscFor(j, p.f), g = ac.createGain();
    g.gain.value = 0; g.gain.setTargetAtTime(0.16 * loud(p.f), ac.currentTime, 0.05);
    o.connect(g); g.connect(master); o.start(); tones[j] = { osc: o, g: g };
  }
  function toneOff(j) {
    var t = tones[j]; if (!t) return;
    t.g.gain.setTargetAtTime(0, AC.currentTime, 0.06); t.osc.stop(AC.currentTime + 0.6); delete tones[j];
  }
  function retune() {
    for (var k in tones) {
      var p = pitch(+k), t = tones[k]; t.osc.setPeriodicWave(pwave(+k));
      t.osc.frequency.setTargetAtTime(clampF(p.f), AC.currentTime, 0.03); t.g.gain.setTargetAtTime(0.16 * loud(p.f), AC.currentTime, 0.05);
    }
  }
  // One short note, used by the music: played each time the planet's wave reaches a crest
  function pluck(j, when, dur) {
    var p = pitch(j); if (!audible(p.f)) return;
    var o = oscFor(j, p.f), g = AC.createGain(), peak = 0.3 * loud(p.f), out = g;
    g.gain.setValueAtTime(0.0001, when); g.gain.linearRampToValueAtTime(peak, when + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, when + dur);
    if (AC.createStereoPanner) { var pan = AC.createStereoPanner(); pan.pan.value = -0.7 + 1.4 * j / (PL.length - 1); g.connect(pan); out = pan; }
    o.connect(g); out.connect(master); o.start(when); o.stop(when + dur + 0.05);
    snd.notes++;
  }
  function lowerBound(a, x) { var lo = 0, hiI = a.length; while (lo < hiI) { var m = (lo + hiI) >> 1; if (a[m] <= x) lo = m + 1; else hiI = m; } return lo; }
  function seek(t) { snd.tPlay = t; snd.tSched = t - 1e-9; if (AC) snd.clock = AC.currentTime; }
  function tick() {
    if (!snd.playing || !D) return;
    var now = AC.currentTime, rate = snd.tempo * 365.25, a = uA * D.spanDays, b = uB * D.spanDays;   // rate: simulated days per second
    snd.tPlay += (now - snd.clock) * rate; snd.clock = now;
    if (!(snd.tPlay >= a && snd.tPlay < b)) seek(a);                                              // loop over the time on screen
    var horizon = Math.min(b, snd.tPlay + rate * 0.12);
    visible().forEach(function (j) {
      var cr = D.st[j].crests, dur = Math.max(0.07, Math.min(1.4, 0.9 * D.st[j].period / rate));
      for (var k = lowerBound(cr, snd.tSched); k < cr.length && cr[k] <= horizon; k++) pluck(j, now + Math.max(0, (cr[k] - snd.tPlay) / rate), dur);
    });
    snd.tSched = horizon;
    drawAll(); requestAnimationFrame(tick);
  }
  function setMusic(on) {
    if (on && !D) return;
    snd.playing = on; $('musPlay').textContent = on ? '⏸ Stop the music' : '▶ Play the waves as music';
    if (on) { audio(); seek(snd.tPlay >= uA * D.spanDays && snd.tPlay < uB * D.spanDays ? snd.tPlay : uA * D.spanDays); tick(); } else drawAll();
  }
  function toneChips() {
    var box0 = $('toneChips'); box0.textContent = ''; if (!D) return;
    PL.forEach(function (pl, j) {
      var p = pitch(j), ok = audible(p.f), c = el('span', null, 'chip' + (tones[j] ? ' on hi' : '')), sw = el('i');
      sw.style.borderTopColor = pl.color; if (pl.dash) sw.style.borderTopStyle = 'dashed'; sw.style.opacity = 1;
      c.appendChild(sw);
      c.appendChild(document.createTextNode((tones[j] ? '■ ' : '▶ ') + pl.name + ' · ' + (p.f >= 100 ? fx(p.f, 1) : sig(p.f, 3)) + ' Hz' + (ok ? ' · ' + noteName(p.f) : p.f < 20 ? ' · too low to hear' : ' · too high to hear')));
      c.title = pl.name + ': real frequency ' + fx(D.st[j].nHz, 3) + ' nanohertz, doubled ' + p.n + ' times';
      c.addEventListener('click', function () { if (tones[j]) toneOff(j); else toneOn(j); toneChips(); });
      box0.appendChild(c);
    });
    var yearMs = 365.25 * 86400 / Math.pow(2, snd.oct) * 1000;
    $('sndNote').textContent = snd.mode === 'true'
      ? 'True ratios: every planet is sped up by the same amount (frequency doubled ' + snd.oct + ' times, about ' + sig(Math.pow(2, snd.oct) / 1e9, 3) + ' billion times faster), so one Earth year lasts ' + sig(yearMs, 3) + ' ms. The pitch steps between planets are their real frequency ratios. Tones below 20 Hz cannot be heard.'
      : 'Octave-shifted: each tone is the planet’s real orbital frequency doubled a whole number of times (' + PL.map(function (pl, j) { return pl.name + ' ' + pitch(j).n; }).join(', ') + '). Doubling keeps the musical note and only raises the octave. The four inner planets are placed one octave above the outer ones.';
  }
  function soundDataChanged() { pwaves = {}; if (AC) retune(); snd.tPlay = 0; snd.tSched = -1; toneChips(); }
  function wireSound() {
    var tempoLbl = function () { snd.tempo = 0.2 * Math.pow(50, +$('tempo').value / 100); $('tempoLbl').textContent = sig(snd.tempo, 2) + ' Earth years per second'; };
    var octLbl = function () { snd.oct = +$('oct').value; $('octLbl').textContent = 'doubled ' + snd.oct + ' times'; };
    $('musPlay').onclick = function () { setMusic(!snd.playing); };
    $('tempo').oninput = tempoLbl; tempoLbl(); octLbl();
    $('pitchMode').onchange = function () { snd.mode = $('pitchMode').value; $('octRow').style.display = snd.mode === 'true' ? '' : 'none'; if (AC) retune(); toneChips(); };
    $('oct').oninput = function () { octLbl(); if (AC) retune(); toneChips(); };
    $('vol').oninput = function () { snd.vol = +$('vol').value / 100; if (master) master.gain.setTargetAtTime(snd.vol, AC.currentTime, 0.03); };
    $('allTones').onclick = function () { if (!D) return; visible().forEach(toneOn); toneChips(); };
    $('silence').onclick = function () { Object.keys(tones).forEach(function (k) { toneOff(+k); }); setMusic(false); toneChips(); };
  }

  var now = P.jdToDate(Date.now() / 86400000 + 2440587.5), z = function (n) { return (n < 10 ? '0' : '') + n; };
  $('start').value = now.year + '-' + z(now.month) + '-' + z(now.day);
  syncChips(); wire(); wireSound(); compute();
  window.WaveMap = { get data() { return D; }, PL: PL, redraw: drawAll, zoom: zoom, snd: snd, pitch: pitch, harmonics: harmonics, get audio() { return { ctx: AC, analyser: analyser, tones: Object.keys(tones) }; } };
})();
