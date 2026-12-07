/* Sand Pattern Lab — page logic. Needs js/plate.js (global `Plate`). Plain script, no dependencies.
 *
 * The plate is pushed at one point by a steady tone. Its motion is the sum of all natural shapes, each weighted by
 * how close the tone is to that shape's own frequency (forced response with damping):
 *     w(x) = sum_k  shape_k(speaker) · shape_k(x) / (W_k² − W² + 2i·zeta·W_k·W)
 * Sand grains hop at random where |w| is large and rest where it is small, so they gather on the still lines.
 */
(function () {
  'use strict';
  var PL = window.Plate, $ = function (id) { return document.getElementById(id); };
  var G = 241, GC = 120, Q = 121, NR = 400;                       // field grid, its centre index, quadrant grid, radial table
  var S = 720, MARGIN = 20, HALF = (S - 2 * MARGIN) / 2;          // canvas pixels
  var RANGE = { round: [3, 420, 700], square: [8, 1500, 2400] };  // frequency number W: slider low, slider high, highest shape kept in the sum
  var SUN = '#ffd866', MAXG = 80000;
  var st = { shape: 'round', mat: 'aluminium', sizeCm: 24, thickMm: 1, f: 0, zeta: 0.0108, dx: 0, dy: 0.97, speed: 1, strength: 1, push: 'auto', heat: false, vol: 0.5, sweep: false };
  var plate = null, cache = {}, res = [], wt = null;
  var amp = new Float32Array(G * G), gain = 1, fieldRms = 0, rmsRef = 1, dirty = true, chartDirty = true, baseDirty = true;
  var sx = new Float32Array(MAXG), sy = new Float32Array(MAXG), nGr = 40000;
  var cv = $('plate'), ctx = cv.getContext('2d'), img = ctx.createImageData(S, S), base = new Uint8ClampedArray(S * S * 4);

  // ------------------------------------------------------------------ helpers
  var NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  function noteName(f) {
    var m = 69 + 12 * Math.log2(f / 440), r = Math.round(m), cents = Math.round((m - r) * 100);
    return NOTE[((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1) + (cents ? (cents > 0 ? ' +' : ' −') + Math.abs(cents) + '¢' : '');
  }
  function hz(f) { return f < 1000 ? f.toFixed(1) : Math.round(f).toLocaleString('en-US'); }
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function fOf(W) { return W * plate.kHz; }

  // ------------------------------------------------------------------ plate set-up
  var cellIdx = null, cellR = null, cellC = null, cellS = null;   // round plate: grid cells that lie on (or just outside) the disc
  (function () {
    var idx = [], rr = [], cc = [], ss = [];
    for (var gy = 0; gy < G; gy++) for (var gx = 0; gx < G; gx++) {
      var x = (gx - GC) / GC, y = (gy - GC) / GC, r = Math.sqrt(x * x + y * y);
      if (r > 1.03) continue;
      idx.push(gy * G + gx); rr.push(Math.min(r, 1) * NR); cc.push(r > 0 ? x / r : 1); ss.push(r > 0 ? y / r : 0);
    }
    cellIdx = new Int32Array(idx); cellR = new Float32Array(rr); cellC = new Float32Array(cc); cellS = new Float32Array(ss);
  })();

  function getModes(shape, nu) {
    var c = cache[shape]; if (c && c.nu === nu) return c;
    var o = { shape: shape, nu: nu };
    if (shape === 'round') {
      o.modes = PL.circleModes(nu, RANGE.round[2], NR); o.area = Math.PI; o.mMax = 0;
      o.modes.forEach(function (m) { if (m.m > o.mMax) o.mMax = m.m; });
      o.pre = new Float32Array((o.mMax + 1) * (NR + 1)); o.pim = new Float32Array((o.mMax + 1) * (NR + 1)); o.mUsed = new Uint8Array(o.mMax + 1);
    } else {
      o.modes = PL.squareModes(nu, 30, RANGE.square[2]); o.area = 4;
      o.quads = o.modes.map(function (m) { return PL.squareModeQuadrant(m, Q); });
      o.acc = []; for (var k = 0; k < 8; k++) o.acc.push(new Float32Array(Q * Q));
    }
    cache[shape] = o; return o;
  }
  function setup() {
    var mat = PL.MATERIALS[st.mat];
    plate = getModes(st.shape, mat.nu);
    var L = st.shape === 'round' ? st.sizeCm / 200 : st.sizeCm / 100;       // radius or side, metres
    plate.kHz = PL.hzPerW(mat, L, st.thickMm / 1000);
    plate.fLo = RANGE[st.shape][0] * plate.kHz; plate.fHi = RANGE[st.shape][1] * plate.kHz;
    res = [];
    plate.modes.forEach(function (m, k) {
      if (m.rigid || m.W < RANGE[st.shape][0] || m.W > RANGE[st.shape][1]) return;
      var last = res[res.length - 1];
      if (st.shape === 'square' && last && Math.abs(last.W - m.W) < 1e-6 * m.W) { last.ks.push(k); return; }
      res.push({ W: m.W, ks: [k], m: m.m, n: m.n, px: m.px, py: m.py, s: 0 });
    });
    wt = new Float64Array(plate.modes.length);
    $('sizeName').textContent = st.shape === 'round' ? 'Width across' : 'Side length';
    $('drvCorner').style.display = st.shape === 'square' ? '' : 'none';
    clampDriver();
    weights(); buildPresets(); buildTable();
    baseDirty = true;
    setFreq(st.f || fOf(st.shape === 'round' ? res[4].W : res[3].W));
    $('tableNote').textContent = res.length + ' resonances between ' + hz(plate.fLo) + ' and ' + hz(plate.fHi) + ' Hz for this plate. Click a row to play it. '
      + (st.shape === 'round' ? 'A picture with m lines through the centre shows 2 × m rays.' : 'Some square-plate resonances come as a pair of two shapes with the same frequency.');
  }
  function clampDriver() {
    if (st.shape === 'round') { var r = Math.sqrt(st.dx * st.dx + st.dy * st.dy); if (r > 0.985) { st.dx *= 0.985 / r; st.dy *= 0.985 / r; } }
    else { st.dx = Math.max(-0.985, Math.min(0.985, st.dx)); st.dy = Math.max(-0.985, Math.min(0.985, st.dy)); }
  }
  // how strongly the speaker, where it stands, pushes each natural shape
  function weights() {
    var k, mds = plate.modes;
    if (st.shape === 'round') {
      var r0 = Math.sqrt(st.dx * st.dx + st.dy * st.dy) * NR, i0 = Math.min(NR - 1, Math.floor(r0)), fr = r0 - i0;
      for (k = 0; k < mds.length; k++) wt[k] = mds[k].R[i0] * (1 - fr) + mds[k].R[i0 + 1] * fr;
    } else for (k = 0; k < mds.length; k++) wt[k] = PL.squareModeAt(mds[k], st.dx, st.dy);
    var mx = 0;
    res.forEach(function (r) { var s = 0; r.ks.forEach(function (q) { s += wt[q] * wt[q]; }); r.s = Math.sqrt(s); if (r.s > mx) mx = r.s; });
    res.forEach(function (r) { r.s /= mx || 1; });
    var pk = res.filter(function (r) { return r.s > 0.05; }).map(function (r) { return r.W * r.W * Math.sqrt(msq(r.W) / plate.area); }).sort(function (a, b) { return a - b; });
    rmsRef = pk.length ? pk[pk.length >> 1] : 1;                    // typical shaking (acceleration) at a resonance
    dirty = true; chartDirty = true;
  }
  // mean-square motion of the whole plate for a push of fixed strength at frequency number W
  function msq(W) {
    var s = 0, z2 = 4 * st.zeta * st.zeta, W2 = W * W, mds = plate.modes;
    for (var k = 0; k < mds.length; k++) {
      var w = wt[k]; if (!w) continue;
      var Wk = mds[k].W, a = Wk * Wk - W2;
      s += w * w / (a * a + z2 * Wk * Wk * W2);
    }
    return s;
  }

  // ------------------------------------------------------------------ the shaking field
  function field() {
    var W = st.f / plate.kHz, W2 = W * W, z2 = 2 * st.zeta, mds = plate.modes, k, i, j, a, den, hr, hi, sum = 0, cnt = 0;
    if (st.shape === 'round') {
      var n1 = NR + 1, M = plate.mMax, pre = plate.pre, pim = plate.pim, used = plate.mUsed;
      pre.fill(0); pim.fill(0); used.fill(0);
      for (k = 0; k < mds.length; k++) {
        var w = wt[k]; if (Math.abs(w) < 1e-9) continue;
        var Wk = mds[k].W, b = z2 * Wk * W; a = Wk * Wk - W2; den = a * a + b * b; hr = w * a / den; hi = -w * b / den;
        var off = mds[k].m * n1, R = mds[k].R; used[mds[k].m] = 1;
        for (i = 0; i < n1; i++) { pre[off + i] += hr * R[i]; pim[off + i] += hi * R[i]; }
      }
      var r0 = Math.sqrt(st.dx * st.dx + st.dy * st.dy), c0 = r0 > 1e-6 ? st.dx / r0 : 1, s0 = r0 > 1e-6 ? st.dy / r0 : 0;
      for (j = 0; j < cellIdx.length; j++) {
        var ri = cellR[j], i0 = ri | 0; if (i0 >= NR) i0 = NR - 1;
        var fr = ri - i0, g0 = 1 - fr, cd = cellC[j] * c0 + cellS[j] * s0, T0 = 1, T1 = cd, T;
        var sr = pre[i0] * g0 + pre[i0 + 1] * fr, si = pim[i0] * g0 + pim[i0 + 1] * fr;
        for (var m = 1; m <= M; m++) {
          if (m === 1) T = cd; else { T = 2 * cd * T1 - T0; T0 = T1; T1 = T; }
          if (!used[m]) continue;
          var o = m * n1 + i0;
          sr += T * (pre[o] * g0 + pre[o + 1] * fr); si += T * (pim[o] * g0 + pim[o + 1] * fr);
        }
        var v = Math.sqrt(sr * sr + si * si); amp[cellIdx[j]] = v;
        if (ri < NR) { sum += v * v; cnt++; }
      }
    } else {
      var acc = plate.acc, QQ = Q * Q; for (k = 0; k < 8; k++) acc[k].fill(0);
      for (k = 0; k < mds.length; k++) {
        var ws = wt[k]; if (Math.abs(ws) < 1e-9) continue;
        var Wq = mds[k].W, bq = z2 * Wq * W; a = Wq * Wq - W2; den = a * a + bq * bq; hr = ws * a / den; hi = -ws * bq / den;
        var cl = mds[k].px * 2 + mds[k].py, ar = acc[cl], ai = acc[4 + cl], qd = plate.quads[k];
        for (i = 0; i < QQ; i++) { ar[i] += hr * qd[i]; ai[i] += hi * qd[i]; }
      }
      for (var gy = 0; gy < G; gy++) {
        var qy = gy < GC ? GC - gy : gy - GC, sgy = gy < GC ? -1 : 1;
        for (var gx = 0; gx < G; gx++) {
          var qx = gx < GC ? GC - gx : gx - GC, sgx = gx < GC ? -1 : 1, q = qy * Q + qx;
          var re = acc[0][q] + sgy * acc[1][q] + sgx * acc[2][q] + sgx * sgy * acc[3][q];
          var im = acc[4][q] + sgy * acc[5][q] + sgx * acc[6][q] + sgx * sgy * acc[7][q];
          var vv = Math.sqrt(re * re + im * im); amp[gy * G + gx] = vv; sum += vv * vv; cnt++;
        }
      }
    }
    fieldRms = Math.sqrt(sum / cnt) || 1e-30;
    // Sand is thrown by the plate's acceleration (movement × frequency²), so with a fixed push that is what is compared.
    gain = st.push === 'auto' ? 1 / fieldRms : W2 / rmsRef;
    dirty = false; if (st.heat) baseDirty = true;
  }

  // ------------------------------------------------------------------ sand
  function scatter() {
    for (var i = 0; i < MAXG; i++) {
      var x, y; do { x = Math.random() * 2 - 1; y = Math.random() * 2 - 1; } while (st.shape === 'round' && x * x + y * y > 1);
      sx[i] = x; sy[i] = y;
    }
  }
  function stepSand() {
    var round = st.shape === 'round', k = 0.02 * st.speed, g1 = G - 1, gn = gain, thr = 0.13 / st.strength;   // grains rest where the plate moves less than thr
    for (var i = 0; i < nGr; i++) {
      var x = sx[i], y = sy[i], u = (x + 1) * 0.5 * g1, v = (y + 1) * 0.5 * g1;
      var iu = u | 0, iv = v | 0; if (iu >= g1) iu = g1 - 1; if (iv >= g1) iv = g1 - 1;
      var fu = u - iu, fv = v - iv, o = iv * G + iu;
      var a = ((amp[o] * (1 - fu) + amp[o + 1] * fu) * (1 - fv) + (amp[o + G] * (1 - fu) + amp[o + G + 1] * fu) * fv) * gn;
      if (a < thr) continue;
      if (a > 3) a = 3;
      // one hop: longer where the plate shakes harder; hop lengths vary a lot (a few long ones carry grains into the still zones)
      var e = -Math.log(Math.random() + 0.018), th = 6.2831853 * Math.random(), hop = k * (0.04 + a) * e;
      x += hop * Math.cos(th); y += hop * Math.sin(th);
      if (round) { var r2 = x * x + y * y; if (r2 > 0.996) { var sc = 0.996 / Math.sqrt(r2); x *= sc * sc; y *= sc * sc; } }
      else { if (x > 0.998) x = 1.996 - x; else if (x < -0.998) x = -1.996 - x; if (y > 0.998) y = 1.996 - y; else if (y < -0.998) y = -1.996 - y; }
      sx[i] = x; sy[i] = y;
    }
  }

  // ------------------------------------------------------------------ drawing the plate
  function buildBase() {
    var round = st.shape === 'round', heat = st.heat, g1 = G - 1, o = 0;
    for (var py = 0; py < S; py++) for (var px = 0; px < S; px++, o += 4) {
      var x = (px + 0.5 - MARGIN) / HALF - 1, y = (py + 0.5 - MARGIN) / HALF - 1;
      var inside = round ? x * x + y * y <= 1 : (x >= -1 && x <= 1 && y >= -1 && y <= 1);
      if (!inside) { base[o] = 5; base[o + 1] = 7; base[o + 2] = 13; base[o + 3] = 255; continue; }
      var t = 0;
      if (heat) {
        var u = (x + 1) * 0.5 * g1, v = (y + 1) * 0.5 * g1, iu = Math.min(g1 - 1, u | 0), iv = Math.min(g1 - 1, v | 0), fu = u - iu, fv = v - iv, q = iv * G + iu;
        t = ((amp[q] * (1 - fu) + amp[q + 1] * fu) * (1 - fv) + (amp[q + G] * (1 - fu) + amp[q + G + 1] * fu) * fv) * gain / 2.6;
        if (t > 1) t = 1;
      }
      base[o] = 17 + 22 * t; base[o + 1] = 22 + 84 * t; base[o + 2] = 32 + 150 * t; base[o + 3] = 255;
    }
    baseDirty = false;
  }
  function draw() {
    if (baseDirty) buildBase();
    var d = img.data; d.set(base);
    for (var i = 0; i < nGr; i++) {
      var px = (MARGIN + (sx[i] + 1) * HALF) | 0, py = (MARGIN + (sy[i] + 1) * HALF) | 0, o = (py * S + px) * 4;
      d[o] += 104; d[o + 1] += 92; d[o + 2] += 62;                     // grain
      d[o + 4] += 46; d[o + 5] += 40; d[o + 6] += 27;                  // soft edge to the right and below
      o += S * 4; d[o] += 46; d[o + 1] += 40; d[o + 2] += 27;
    }
    ctx.putImageData(img, 0, 0);
    ctx.strokeStyle = '#3a4760'; ctx.lineWidth = 1.5; ctx.beginPath();
    if (st.shape === 'round') ctx.arc(S / 2, S / 2, HALF + 1, 0, 7); else ctx.rect(MARGIN - 1, MARGIN - 1, 2 * HALF + 2, 2 * HALF + 2);
    ctx.stroke();
    var dx = MARGIN + (st.dx + 1) * HALF, dy = MARGIN + (st.dy + 1) * HALF;
    ctx.strokeStyle = '#05070d'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(dx, dy, 9, 0, 7); ctx.stroke();
    ctx.strokeStyle = SUN; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(dx, dy, 9, 0, 7); ctx.stroke();
    ctx.fillStyle = SUN; ctx.beginPath(); ctx.arc(dx, dy, 2.2, 0, 7); ctx.fill();
  }

  // ------------------------------------------------------------------ frequency
  function nearest() { var b = null, bd = Infinity; res.forEach(function (r) { var d = Math.abs(Math.log(fOf(r.W) / st.f)); if (d < bd) { bd = d; b = r; } }); return b; }
  function describe(r) {
    if (st.shape === 'round') {
      var parts = [];
      if (r.m) parts.push(r.m + (r.m === 1 ? ' line' : ' lines') + ' through the centre (' + 2 * r.m + ' rays)');
      if (r.n) parts.push(r.n + (r.n === 1 ? ' ring' : ' rings'));
      return parts.join(' + ');
    }
    if (r.ks.length > 1) return 'pair of two shapes, each opposite across one centre line';
    return (r.px ? 'opposite' : 'mirror-same') + ' left–right, ' + (r.py ? 'opposite' : 'mirror-same') + ' up–down';
  }
  function reach(s) { return s > 0.5 ? 'strongly' : s > 0.15 ? 'moderately' : s > 0.03 ? 'weakly' : 'not at all'; }
  function setFreq(f, from) {
    st.f = Math.max(plate.fLo, Math.min(plate.fHi, f)); dirty = true;
    if (from !== 'slider') $('fSlider').value = Math.round(1000 * Math.log(st.f / plate.fLo) / Math.log(plate.fHi / plate.fLo));
    if (from !== 'box') $('freq').value = st.f < 1000 ? st.f.toFixed(1) : st.f.toFixed(0);
    $('note').textContent = noteName(st.f);
    tune();
    var r = nearest(), fr = fOf(r.W), df = st.f - fr, rows = $('resBody').children;
    for (var i = 0; i < rows.length; i++) rows[i].classList.toggle('hi', res[i] === r);
    var st1 = $('status'); st1.textContent = '';
    st1.appendChild(el('b', Math.abs(df) < 0.05 * Math.max(1, fr * 0.001) ? 'On a resonance: ' : 'Nearest resonance: '));
    st1.appendChild(document.createTextNode(hz(fr) + ' Hz' + (Math.abs(df) >= 0.05 ? ' (' + hz(Math.abs(df)) + ' Hz ' + (df > 0 ? 'below' : 'above') + ' the tone)' : '') + ' — ' + describe(r) + '. The speaker reaches it ' + reach(r.s) + '.'));
  }
  function stepRes(dir) {
    var ok = res.filter(function (r) { return r.s > 0.03; }), tol = st.f * 2e-4, pick = null;
    if (dir > 0) { for (var i = 0; i < ok.length; i++) if (fOf(ok[i].W) > st.f + tol) { pick = ok[i]; break; } }
    else for (var j = ok.length - 1; j >= 0; j--) if (fOf(ok[j].W) < st.f - tol) { pick = ok[j]; break; }
    if (pick) setFreq(fOf(pick.W));
  }

  // ------------------------------------------------------------------ sound
  var AC = null, osc = null, og = null, soundOn = false;
  function tune() {
    if (!AC || !osc) return;
    osc.frequency.setTargetAtTime(st.f, AC.currentTime, 0.015);
    og.gain.setTargetAtTime(soundOn ? 0.22 * st.vol * (st.f > 700 ? Math.sqrt(700 / st.f) : 1) : 0, AC.currentTime, 0.03);
  }
  function setSound(on) {
    soundOn = on;
    if (on && !AC) {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      osc = AC.createOscillator(); osc.type = 'sine'; og = AC.createGain(); og.gain.value = 0;
      osc.connect(og); og.connect(AC.destination); osc.frequency.value = st.f; osc.start();
    }
    if (AC && AC.state === 'suspended') AC.resume();
    tune();
    $('sound').textContent = on ? '🔊 Sound on' : '🔈 Sound off'; $('sound').classList.toggle('on', on);
  }

  // ------------------------------------------------------------------ response chart
  var curve = null, CH = 190, CL = 14, CR = 12, CT = 10, CB = 34, hoverF = null;
  function drawChart() {
    var c = $('resp'), w = c.clientWidth, dpr = window.devicePixelRatio || 1; if (!w) return;
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(CH * dpr); c.style.height = CH + 'px'; chartDirty = true; }
    var g = c.getContext('2d'), pw = w - CL - CR, ph = CH - CT - CB, n = Math.max(50, Math.floor(pw)), i;
    var lf = Math.log(plate.fHi / plate.fLo), xOf = function (f) { return CL + pw * Math.log(f / plate.fLo) / lf; };
    if (chartDirty || !curve || curve.length !== n + 1) {
      curve = new Float32Array(n + 1);
      for (i = 0; i <= n; i++) { var Wc = RANGE[st.shape][0] * Math.exp(lf * i / n); curve[i] = 0.5 * Math.log10(Wc * Wc * Wc * Wc * msq(Wc) + 1e-300); }   // acceleration
      chartDirty = false;
    }
    var lo = Infinity, hi = -Infinity; for (i = 0; i <= n; i++) { if (curve[i] < lo) lo = curve[i]; if (curve[i] > hi) hi = curve[i]; }
    lo = Math.floor(lo - 0.05); hi = Math.ceil(hi + 0.05);
    var yOf = function (v) { return CT + ph * (hi - v) / (hi - lo); };
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, CH); g.font = '11.5px "Segoe UI",Arial,sans-serif';
    g.strokeStyle = '#1b2331'; g.lineWidth = 1; g.fillStyle = '#8a96aa'; g.textAlign = 'center'; g.textBaseline = 'top';
    for (var d = lo; d <= hi; d++) { g.beginPath(); g.moveTo(CL, yOf(d) + 0.5); g.lineTo(CL + pw, yOf(d) + 0.5); g.stroke(); }
    [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].forEach(function (f) {
      if (f < plate.fLo || f > plate.fHi) return; var x = Math.round(xOf(f)) + 0.5;
      g.beginPath(); g.moveTo(x, CT); g.lineTo(x, CT + ph); g.stroke(); g.fillText((f >= 1000 ? f / 1000 + ' kHz' : f + ' Hz'), x, CT + ph + 16);
    });
    res.forEach(function (r) {                                         // one mark per resonance
      var x = xOf(fOf(r.W)); g.strokeStyle = r.s > 0.03 ? '#b4bdcc' : '#3a4760'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, CT + ph + 2); g.lineTo(x, CT + ph + (r.s > 0.03 ? 11 : 7)); g.stroke();
    });
    g.strokeStyle = '#6cb6ff'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath();
    for (i = 0; i <= n; i++) { var X = CL + pw * i / n, Y = yOf(curve[i]); if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }
    g.stroke();
    var xf = xOf(st.f); g.strokeStyle = SUN; g.lineWidth = 2; g.beginPath(); g.moveTo(xf, CT); g.lineTo(xf, CT + ph + 11); g.stroke();
    if (hoverF) { var xh = xOf(hoverF); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1; g.beginPath(); g.moveTo(xh, CT); g.lineTo(xh, CT + ph); g.stroke(); }
    drawChart.fAt = function (clientX) {
      var rc = c.getBoundingClientRect(), u = (clientX - rc.left - CL) / pw; u = Math.max(0, Math.min(1, u)); return plate.fLo * Math.exp(lf * u);
    };
  }

  // ------------------------------------------------------------------ table and presets
  function buildTable() {
    var tb = $('resBody'); tb.textContent = '';
    res.forEach(function (r) {
      var tr = el('tr'), f = fOf(r.W);
      tr.appendChild(el('td', hz(f) + ' Hz')); tr.appendChild(el('td', noteName(f))); tr.appendChild(el('td', describe(r)));
      var td = el('td'), bar = el('span', null, 'bar'), fill = el('b'); bar.appendChild(fill); td.appendChild(bar); td.appendChild(el('span')); tr.appendChild(td);
      tr.addEventListener('click', function () { setFreq(fOf(r.W)); });
      tb.appendChild(tr);
    });
    fillStrength();
  }
  function fillStrength() {
    var rows = $('resBody').children;
    for (var i = 0; i < rows.length; i++) {
      var td = rows[i].lastChild; td.firstChild.firstChild.style.width = Math.round(100 * res[i].s) + '%';
      td.lastChild.textContent = reach(res[i].s);
    }
  }
  function findRound(m, n) { for (var i = 0; i < res.length; i++) if (res[i].m === m && res[i].n === n) return res[i]; return null; }
  function chip(box, label, title, fn, color) {
    var c = el('span', null, 'chip'); if (color) { var sw = el('i'); sw.style.background = color; c.appendChild(sw); }
    c.appendChild(document.createTextNode(label)); if (title) c.title = title; c.addEventListener('click', fn); box.appendChild(c);
  }
  function drive(x, y) { st.dx = x; st.dy = y; clampDriver(); weights(); fillStrength(); }
  function buildPresets() {
    var box = $('presets'); box.textContent = '';
    $('presetHint').style.display = st.shape === 'round' ? '' : 'none';
    if (st.shape === 'round') {
      [[0, 1, '1 ring'], [0, 2, '2 rings'], [0, 3, '3 rings']].forEach(function (p) {
        chip(box, p[2], 'Speaker at the centre', function () { drive(0, 0); setFreq(fOf(findRound(p[0], p[1]).W)); });
      });
      [[2, 0], [3, 0], [5, 0], [6, 0], [8, 0], [11, 0]].forEach(function (p) {
        chip(box, 2 * p[0] + ' rays', p[0] + ' lines through the centre. Speaker at the edge.', function () { drive(0, 0.97); setFreq(fOf(findRound(p[0], 0).W)); });
      });
      [[3, 1, '6 rays + 1 ring'], [4, 2, '8 rays + 2 rings']].forEach(function (p) {
        chip(box, p[2], 'Speaker at the edge', function () { drive(0, 0.97); setFreq(fOf(findRound(p[0], p[1]).W)); });
      });
    } else {
      var saved = [st.dx, st.dy]; st.dx = 0; st.dy = 0; weights();
      var list = res.filter(function (r) { return r.s > 0.05; }).slice(0, 12).map(function (r) { return r.W; });
      st.dx = saved[0]; st.dy = saved[1]; weights();
      list.forEach(function (W, i) { chip(box, 'Centre ' + (i + 1) + ' · ' + hz(fOf(W)) + ' Hz', 'Speaker at the centre', function () { drive(0, 0); setFreq(fOf(W)); }); });
    }
  }
  // Planet tones: the planet's real orbital frequency, doubled until it can be heard (same rule as the wave map)
  var PLANETS = [['Mercury', 87.969, '#9085e9'], ['Venus', 224.701, '#e66767'], ['Earth', 365.256, '#3987e5'], ['Mars', 686.980, '#d95926'], ['Jupiter', 4332.59, '#199e70'],
    ['Saturn', 10759.22, '#c98500'], ['Uranus', 30688.5, '#d55181'], ['Neptune', 60182, '#0ca30c'], ['Pluto', 90560, '#898781']];
  function buildPlanets() {
    var box = $('planets');
    PLANETS.forEach(function (p, j) {
      var f0 = 1 / (p[1] * 86400), f = f0 * Math.pow(2, Math.ceil(Math.log2((j < 4 ? 220 : 110) / f0)));
      chip(box, p[0] + ' · ' + f.toFixed(1) + ' Hz', 'One orbit every ' + p[1] + ' days, raised by whole octaves into hearing range', function () { setFreq(f); }, p[2]);
    });
  }

  // ------------------------------------------------------------------ wiring
  function reshape() {
    $('status').textContent = st.shape === 'square' && !(cache.square && cache.square.nu === PL.MATERIALS[st.mat].nu) ? 'Working out the plate\'s natural shapes…' : $('status').textContent;
    setTimeout(function () { setup(); scatter(); }, 20);
  }
  function wire() {
    var ms = $('mat'); Object.keys(PL.MATERIALS).forEach(function (k) { var o = el('option', PL.MATERIALS[k].name); o.value = k; ms.appendChild(o); });
    ms.value = st.mat;
    $('fSlider').oninput = function () { setFreq(plate.fLo * Math.pow(plate.fHi / plate.fLo, +this.value / 1000), 'slider'); };
    $('freq').oninput = function () { var v = +this.value; if (v > 0) setFreq(v, 'box'); };
    $('freq').onchange = function () { setFreq(st.f); };
    $('prevRes').onclick = function () { stepRes(-1); }; $('nextRes').onclick = function () { stepRes(1); };
    $('sweep').onclick = function () { st.sweep = !st.sweep; this.classList.toggle('on', st.sweep); this.textContent = st.sweep ? '■ Stop sweep' : '↗ Sweep upward'; };
    $('sound').onclick = function () { setSound(!soundOn); };
    $('vol').oninput = function () { st.vol = +this.value / 100; tune(); };
    $('shape').onchange = function () { st.shape = this.value; st.f = 0; st.dx = 0; st.dy = st.shape === 'round' ? 0.97 : 0; reshape(); };
    ms.onchange = function () { st.mat = this.value; reshape(); };
    $('size').onchange = function () { st.sizeCm = Math.max(5, Math.min(100, +this.value || 24)); this.value = st.sizeCm; setup(); };
    $('thick').onchange = function () { st.thickMm = Math.max(0.2, Math.min(10, +this.value || 1)); this.value = st.thickMm; setup(); };
    $('drvCentre').onclick = function () { drive(0, 0); setFreq(st.f); };
    $('drvEdge').onclick = function () { drive(0, 0.97); setFreq(st.f); };
    $('drvCorner').onclick = function () { drive(0.97, 0.97); setFreq(st.f); };
    $('scatter').onclick = scatter;
    $('grains').onchange = function () { nGr = +this.value; };
    $('speed').oninput = function () { st.speed = +this.value / 100; };
    $('strength').oninput = function () { st.strength = Math.pow(10, (+this.value - 50) / 50); };
    $('push').onchange = function () { st.push = this.value; dirty = true; };
    var damp = function () { st.zeta = 0.002 * Math.pow(50, +$('damp').value / 100); $('dampLbl').textContent = (100 * st.zeta).toFixed(1) + ' %'; };
    $('damp').oninput = function () { damp(); weights(); }; damp();
    $('heat').onchange = function () { st.heat = this.checked; baseDirty = true; };

    var dragging = false;
    function toPlate(e) { var rc = cv.getBoundingClientRect(); return [((e.clientX - rc.left) / rc.width * S - MARGIN) / HALF - 1, ((e.clientY - rc.top) / rc.height * S - MARGIN) / HALF - 1]; }
    function moveDriver(e) { var p = toPlate(e); st.dx = p[0]; st.dy = p[1]; clampDriver(); weights(); }
    cv.addEventListener('pointerdown', function (e) { dragging = true; cv.setPointerCapture(e.pointerId); moveDriver(e); });
    cv.addEventListener('pointermove', function (e) { if (dragging) moveDriver(e); });
    cv.addEventListener('pointerup', function () { if (dragging) { dragging = false; fillStrength(); setFreq(st.f); } });

    var rc = $('resp'), tip = $('respTip'), rdrag = false;
    rc.addEventListener('pointerdown', function (e) { rdrag = true; rc.setPointerCapture(e.pointerId); setFreq(drawChart.fAt(e.clientX)); });
    rc.addEventListener('pointermove', function (e) {
      if (!drawChart.fAt) return; hoverF = drawChart.fAt(e.clientX); if (rdrag) setFreq(hoverF);
      var box = rc.parentNode.getBoundingClientRect(); tip.style.display = 'block'; tip.textContent = hz(hoverF) + ' Hz · ' + noteName(hoverF);
      tip.style.left = Math.min(box.width - 150, e.clientX - box.left + 12) + 'px'; tip.style.top = '10px';
    });
    rc.addEventListener('pointerup', function () { rdrag = false; });
    rc.addEventListener('pointerleave', function () { hoverF = null; tip.style.display = 'none'; });
    window.addEventListener('resize', function () { chartDirty = true; });
  }

  // ------------------------------------------------------------------ main loop
  var lastTs = 0;
  function loop(ts) {
    var dt = Math.min(0.1, (ts - lastTs) / 1000); lastTs = ts;
    if (plate) {
      if (st.sweep) {
        var f = st.f * Math.pow(2, dt / 20);                          // one octave every 20 seconds
        if (f >= plate.fHi) { f = plate.fHi; st.sweep = false; $('sweep').classList.remove('on'); $('sweep').textContent = '↗ Sweep upward'; }
        setFreq(f);
      }
      if (dirty) field();
      for (var n = Math.max(1, Math.min(6, Math.round(dt * 120))); n > 0; n--) stepSand();   // about 120 hops a second at any frame rate
      draw(); drawChart();
    }
    requestAnimationFrame(loop);
  }

  wire(); buildPlanets(); setup(); scatter();
  requestAnimationFrame(loop);

  window.SandLab = { st: st, get plate() { return plate; }, get res() { return res; }, get gain() { return gain; }, get rms() { return fieldRms; }, amp: amp, sx: sx, sy: sy,
    get audio() { return AC ? AC.state : 'none'; }, setFreq: setFreq, drive: drive, scatter: scatter, field: field, stepSand: stepSand, findRound: findRound, msq: msq, G: G, get grains() { return nGr; } };
})();
